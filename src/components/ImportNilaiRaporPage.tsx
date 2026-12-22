import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_LEGER_CONFIG,
  type LegerConfig,
  type LegerEkskulConfigItem,
  type LegerSubjectConfigItem,
  type RaporImportBatchRecord,
  type RaporImportConflictMode,
  type RaporImportPreviewResponse,
  type RaporImportPreviewRow,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import {
  commitLegerImport,
  deleteRaporImportBatch,
  downloadLegerTemplate,
  downloadRaporImportReport,
  fetchLegerConfig,
  fetchRaporList,
  getRaporImportBatch,
  listRaporImportHistory,
  previewLegerImport,
  rollbackRaporImport,
  saveLegerConfig,
} from '../lib/academicApi';
import { getExtracurricularOverview } from '../lib/attendanceApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { SubmenuTabs } from './SubmenuTabs';
import { ModalShell } from './ModalShell';
import { LegerSemuaKelasPanel } from './LegerSemuaKelasPanel';

type ImportTabId = 'leger' | 'import' | 'riwayat' | 'pengaturan';

interface QueuedImportFile {
  id: string;
  file: File;
  status: 'PENDING' | 'PARSING' | 'READY' | 'FAILED' | 'COMMITTED';
  preview: RaporImportPreviewResponse | null;
  rows: RaporImportPreviewRow[];
  errorMsg: string | null;
  commitSummary?: string;
}

interface ImportNilaiRaporPageProps {
  onBack: () => void;
  canEdit?: boolean;
  isGuru?: boolean;
  assignedClass?: string;
  initialTab?: ImportTabId;
}

const VALID_EKSKUL_SET = new Set(['', 'SB', 'B', 'C', 'K']);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function validateInlineRow(
  row: RaporImportPreviewRow,
  subjects: LegerSubjectConfigItem[],
  ekskuls: LegerEkskulConfigItem[],
  minScore: number,
  maxScore: number
): RaporImportPreviewRow {
  const baseIssues = row.issues.filter(
    (i) =>
      !i.field.startsWith('score:') &&
      !i.field.startsWith('att:') &&
      !i.field.startsWith('ekskul:')
  );
  const nextIssues = [...baseIssues];
  const nextScores: Record<string, number | null> = {};

  for (const s of subjects) {
    const raw = (row.rawScores?.[s.key] ?? row.scores[s.key] ?? '').toString().trim();
    if (!raw || raw === '-' || raw === '—') {
      nextScores[s.key] = null;
      continue;
    }
    const norm = raw.replace(',', '.');
    if (!/^-?\d+(?:\.\d+)?$/.test(norm)) {
      nextScores[s.key] = null;
      nextIssues.push({
        field: `score:${s.key}`,
        severity: 'ERROR',
        message: `${s.code} (${s.label}): "${raw}" bukan angka.`,
      });
    } else {
      const num = Math.round(Number(norm) * 10) / 10;
      nextScores[s.key] = num;
      if (num < minScore || num > maxScore) {
        nextIssues.push({
          field: `score:${s.key}`,
          severity: 'ERROR',
          message: `${s.code} (${s.label}): Nilai ${num} di luar rentang (${minScore}–${maxScore}).`,
        });
      }
    }
  }

  const nextAtt = { ...row.attendance };
  (['sakit', 'izin', 'alpa'] as const).forEach((f) => {
    const raw = (row.rawAttendance?.[f] ?? row.attendance[f] ?? '').toString().trim();
    if (!raw || raw === '-') {
      nextAtt[f] = null;
      return;
    }
    if (!/^\d+$/.test(raw) || Number(raw) > 366) {
      nextIssues.push({
        field: `att:${f}`,
        severity: 'ERROR',
        message: `Ketidakhadiran ${f}: "${raw}" tidak valid.`,
      });
    } else {
      nextAtt[f] = Number(raw);
    }
  });

  const nextEks: Record<string, string> = {};
  for (const e of ekskuls) {
    const up = String(row.extracurriculars[e.key] || '').trim().toUpperCase();
    nextEks[e.key] = up;
    if (!VALID_EKSKUL_SET.has(up)) {
      nextIssues.push({
        field: `ekskul:${e.key}`,
        severity: 'ERROR',
        message: `Ekskul ${e.label}: gunakan SB, B, C, atau K.`,
      });
    }
  }

  const hasErr = nextIssues.some((i) => i.severity === 'ERROR');
  const hasWarn = nextIssues.some((i) => i.severity === 'WARNING');
  return {
    ...row,
    scores: nextScores,
    attendance: nextAtt,
    extracurriculars: nextEks,
    issues: nextIssues,
    status: hasErr ? 'ERROR' : hasWarn ? 'WARNING' : 'VALID',
  };
}

function summarizeRows(rows: RaporImportPreviewRow[]) {
  let matchedCount = 0;
  let unmatchedCount = 0;
  let validCount = 0;
  let warningCount = 0;
  let errorCount = 0;
  let existingInDbCount = 0;
  let duplicateInFileCount = 0;
  let totalScoresToImport = 0;

  for (const r of rows) {
    if (r.matchedStudentId) matchedCount++;
    else unmatchedCount++;
    if (r.existingInDb) existingInDbCount++;
    if (r.duplicateInFile) duplicateInFileCount++;

    if (r.status === 'ERROR') errorCount++;
    else if (r.status === 'WARNING') warningCount++;
    else validCount++;

    if (r.status !== 'ERROR' && r.matchedStudentId) {
      totalScoresToImport += Object.values(r.scores).filter((v) => v !== null).length;
    }
  }

  return {
    totalRows: rows.length,
    matchedCount,
    unmatchedCount,
    validCount,
    warningCount,
    errorCount,
    duplicateInFileCount,
    existingInDbCount,
    totalScoresToImport,
  };
}

export const ImportNilaiRaporPage: React.FC<ImportNilaiRaporPageProps> = ({
  onBack,
  canEdit = true,
  isGuru = false,
  assignedClass = '',
  initialTab = 'leger',
}) => {
  const [activeTab, setActiveTab] = useState<ImportTabId>(initialTab);
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [backendAcademicYears, setBackendAcademicYears] = useState<string[]>([]);
  const [extraAcademicYears, setExtraAcademicYears] = useState<string[]>([]);
  const [addingImportYear, setAddingImportYear] = useState(false);
  const [newImportYearInput, setNewImportYearInput] = useState('');
  const [historyYearFilter, setHistoryYearFilter] = useState('ALL');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [schoolName, setSchoolName] = useState('');
  const [selectedRombel, setSelectedRombel] = useState(assignedClass || '');
  const [rombels, setRombels] = useState<string[]>([]);
  const [config, setConfig] = useState<LegerConfig>(DEFAULT_LEGER_CONFIG);
  const [configDraft, setConfigDraft] = useState<LegerConfig>(DEFAULT_LEGER_CONFIG);
  const [legerRefreshToken, setLegerRefreshToken] = useState(0);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Multi-file Queue & Preview state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<QueuedImportFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState<'contoh' | 'kosong' | null>(null);
  const [previewingAll, setPreviewingAll] = useState(false);
  const [previewProgress, setPreviewProgress] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VALID' | 'WARNING' | 'ERROR'>('ALL');

  // Confirm & Batch Commit modal
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [conflictMode, setConflictMode] = useState<RaporImportConflictMode>('UPDATE_EXISTING');
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitProgress, setCommitProgress] = useState('');

  // History state
  const [history, setHistory] = useState<
    Array<Omit<RaporImportBatchRecord, 'previousSnapshots'>>
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [detailBatch, setDetailBatch] = useState<{
    batch: Omit<RaporImportBatchRecord, 'previousSnapshots'>;
    config: LegerConfig;
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<Omit<
    RaporImportBatchRecord,
    'previousSnapshots'
  > | null>(null);
  const [rollingBack, setRollingBack] = useState(false);
  const [deleteHistoryTarget, setDeleteHistoryTarget] = useState<Omit<
    RaporImportBatchRecord,
    'previousSnapshots'
  > | null>(null);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) {
          setAcademicYear(s.identity.academicYear.trim());
        }
        if (s.identity.semester) setSemester(s.identity.semester);
        if (s.identity.schoolName?.trim()) {
          setSchoolName(s.identity.schoolName.trim());
        }
      })
      .catch(() => {});

    fetchLegerConfig()
      .then((cfg) => {
        setConfig(cfg);
        setConfigDraft(JSON.parse(JSON.stringify(cfg)));
      })
      .catch(() => {});

    fetchRaporList({ rombel: isGuru && assignedClass ? assignedClass : 'ALL' })
      .then((res) => {
        setRombels(res.rombels || []);
        if (res.availableAcademicYears && res.availableAcademicYears.length > 0) {
          setBackendAcademicYears(res.availableAcademicYears);
        }
        if (isGuru && assignedClass) {
          setSelectedRombel(assignedClass);
        }
      })
      .catch(() => {});
  }, [isGuru, assignedClass]);

  const availableAcademicYears = useMemo(() => {
    const set = new Set<string>();
    const add = (val?: string) => {
      const t = (val || '').trim();
      if (/^\d{4}\/\d{4}$/.test(t)) set.add(t);
    };
    add(academicYear);
    for (const y of backendAcademicYears) add(y);
    for (const y of extraAcademicYears) add(y);
    for (const h of history) add(h.academicYear);
    if (set.size === 0) set.add('2026/2027');
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'id', { numeric: true }));
  }, [academicYear, backendAcademicYears, extraAcademicYears, history]);

  const handleAddAcademicYear = useCallback((year: string) => {
    const v = year.trim();
    if (!/^\d{4}\/\d{4}$/.test(v)) return;
    setExtraAcademicYears((prev) => (prev.includes(v) ? prev : [v, ...prev]));
    setAcademicYear(v);
    setNotice(`Tahun Pelajaran ${v} ditambahkan. Silakan import atau lihat leger untuk tahun ini.`);
  }, []);

  const handleAcademicYearsLoaded = useCallback((years: string[]) => {
    setBackendAcademicYears((prev) => {
      const merged = new Set([...prev, ...years]);
      if (merged.size === prev.length) return prev;
      return Array.from(merged).sort((a, b) => b.localeCompare(a, 'id', { numeric: true }));
    });
  }, []);

  const filteredHistory = useMemo(() => {
    if (historyYearFilter === 'ALL') return history;
    return history.filter((b) => b.academicYear === historyYearFilter);
  }, [history, historyYearFilter]);

  const getNextAcademicYearValue = useCallback(() => {
    let maxStart = new Date().getFullYear();
    for (const y of availableAcademicYears) {
      const n = Number(y.slice(0, 4));
      if (Number.isFinite(n) && n > maxStart) maxStart = n;
    }
    return `${maxStart + 1}/${maxStart + 2}`;
  }, [availableAcademicYears]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const items = await listRaporImportHistory();
      setHistory(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat import.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Cross-file duplicate student detector across ALL READY files in queue
  const crossFileDupIds = useMemo(() => {
    const seen = new Map<string, Set<string>>();
    for (const q of queue) {
      if (q.status !== 'READY') continue;
      for (const r of q.rows) {
        if (!r.matchedStudentId) continue;
        const set = seen.get(r.matchedStudentId) || new Set<string>();
        set.add(q.id);
        seen.set(r.matchedStudentId, set);
      }
    }
    const dupSet = new Set<string>();
    for (const [sid, fileIds] of seen.entries()) {
      if (fileIds.size > 1) dupSet.add(sid);
    }
    return dupSet;
  }, [queue]);

  const activeItem = useMemo(
    () => queue.find((q) => q.id === activeFileId) || queue.find((q) => q.preview) || null,
    [queue, activeFileId]
  );

  const activeSubjects = useMemo(
    () => activeItem?.preview?.subjectColumns || config.subjects.filter((s) => s.enabled),
    [activeItem, config]
  );
  const activeEkskuls = useMemo(
    () => activeItem?.preview?.ekskulColumns || config.extracurriculars.filter((e) => e.enabled),
    [activeItem, config]
  );

  // Combined KPIs across all READY files
  const combinedSummary = useMemo(() => {
    const readyItems = queue.filter((q) => q.status === 'READY');
    let totalRows = 0;
    let matchedCount = 0;
    let unmatchedCount = 0;
    let validCount = 0;
    let warningCount = 0;
    let errorCount = 0;
    let existingInDbCount = 0;
    let duplicateInFileCount = 0;
    let totalScoresToImport = 0;

    for (const q of readyItems) {
      const s = summarizeRows(q.rows);
      totalRows += s.totalRows;
      matchedCount += s.matchedCount;
      unmatchedCount += s.unmatchedCount;
      validCount += s.validCount;
      warningCount += s.warningCount;
      errorCount += s.errorCount;
      existingInDbCount += s.existingInDbCount;
      duplicateInFileCount += s.duplicateInFileCount;
      totalScoresToImport += s.totalScoresToImport;
    }

    return {
      totalFiles: queue.length,
      readyFiles: readyItems.length,
      failedFiles: queue.filter((q) => q.status === 'FAILED').length,
      totalRows,
      matchedCount,
      unmatchedCount,
      validCount,
      warningCount,
      errorCount,
      existingInDbCount,
      duplicateInFileCount,
      totalScoresToImport,
      crossFileDuplicateCount: crossFileDupIds.size,
    };
  }, [queue, crossFileDupIds]);

  const activeFileSummary = useMemo(
    () => (activeItem ? summarizeRows(activeItem.rows) : null),
    [activeItem]
  );

  const filteredActiveRows = useMemo(() => {
    if (!activeItem) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeItem.rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.namaSiswa.toLowerCase().includes(q) ||
        (r.matchedStudentName || '').toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q)
      );
    });
  }, [activeItem, searchQuery, statusFilter]);

  const handleDownloadTemplate = async (examples: boolean) => {
    setError(null);
    setNotice(null);
    setDownloadingTpl(examples ? 'contoh' : 'kosong');
    try {
      await downloadLegerTemplate({
        academicYear: academicYear.trim() || '2026/2027',
        semester,
        rombel: selectedRombel,
        examples,
      });
      setNotice(
        `Template Excel (${examples ? 'dengan contoh baris' : 'kosong'}) berhasil diunduh.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh template Excel.');
    } finally {
      setDownloadingTpl(null);
    }
  };

  const handleAddFiles = (fileList: FileList | File[] | null) => {
    setError(null);
    setNotice(null);
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    const rejected: string[] = [];
    const added: QueuedImportFile[] = [];

    for (const file of arr) {
      const ext = file.name.toLowerCase().split('.').pop() || '';
      if (!['xlsx', 'xls', 'csv'].includes(ext)) {
        rejected.push(`${file.name} (format tidak didukung)`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        rejected.push(`${file.name} (>10 MB)`);
        continue;
      }
      added.push({
        id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        status: 'PENDING',
        preview: null,
        rows: [],
        errorMsg: null,
      });
    }

    if (rejected.length > 0) {
      setError(`Sebagian file dilewati: ${rejected.join(', ')}.`);
    }
    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
      if (!activeFileId) setActiveFileId(added[0].id);
      setNotice(
        `${added.length} file ditambahkan ke antrean. Klik "Preview Semua File" untuk memvalidasi.`
      );
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveQueuedFile = (id: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== id));
    if (activeFileId === id) setActiveFileId(null);
  };

  const handlePreviewAll = async () => {
    const targets = queue.filter((q) => q.status === 'PENDING' || q.status === 'FAILED');
    if (targets.length === 0 && queue.length === 0) {
      setError('Tambahkan minimal 1 file Excel (.xlsx, .xls, atau .csv) terlebih dahulu.');
      return;
    }
    const toProcess = targets.length > 0 ? targets : queue.filter((q) => q.status !== 'COMMITTED');
    if (toProcess.length === 0) return;

    setPreviewingAll(true);
    setError(null);
    setNotice(null);

    const targetRombelForPreview =
      isGuru && assignedClass
        ? assignedClass
        : queue.length > 1
          ? '' // Multi-file mode: auto-detect class per student from DB!
          : selectedRombel;

    let firstReadyId: string | null = null;
    let okFiles = 0;
    let failFiles = 0;

    for (let i = 0; i < toProcess.length; i++) {
      const item = toProcess[i];
      setPreviewProgress(`Membaca file ${i + 1}/${toProcess.length}: ${item.file.name}...`);
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'PARSING', errorMsg: null } : q))
      );

      try {
        const fileBase64 = await fileToBase64(item.file);
        const res = await previewLegerImport({
          fileName: item.file.name,
          fileBase64,
          academicYear: academicYear.trim() || '2026/2027',
          semester,
          rombel: targetRombelForPreview,
        });
        if (res.summary.totalRows === 0) {
          failFiles++;
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'FAILED',
                    preview: res,
                    rows: [],
                    errorMsg:
                      res.warnings[0] ||
                      'Tidak ditemukan baris data siswa dalam file ini.',
                  }
                : q
            )
          );
        } else {
          okFiles++;
          if (!firstReadyId) firstReadyId = item.id;
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'READY',
                    preview: res,
                    rows: res.rows,
                    errorMsg: null,
                  }
                : q
            )
          );
        }
      } catch (err) {
        failFiles++;
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'FAILED',
                  errorMsg:
                    err instanceof Error ? err.message : 'Gagal membaca file Excel.',
                }
              : q
          )
        );
      }
    }

    setPreviewingAll(false);
    setPreviewProgress('');
    if (firstReadyId) setActiveFileId(firstReadyId);
    setSearchQuery('');
    setStatusFilter('ALL');
    setNotice(
      `Selesai membaca ${toProcess.length} file: ${okFiles} file siap ditinjau${
        failFiles > 0 ? `, ${failFiles} file gagal dibaca` : ''
      }. Periksa baris kuning/merah lalu klik "Proses Import".`
    );
  };

  const handleInlineScoreChange = (
    fileId: string,
    rowIndex: number,
    subjectKey: string,
    val: string
  ) => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== fileId) return q;
        const subjects = q.preview?.subjectColumns || config.subjects.filter((s) => s.enabled);
        const ekskuls =
          q.preview?.ekskulColumns || config.extracurriculars.filter((e) => e.enabled);
        return {
          ...q,
          rows: q.rows.map((row) => {
            if (row.rowIndex !== rowIndex) return row;
            const nextRaw = { ...(row.rawScores || {}), [subjectKey]: val };
            return validateInlineRow(
              { ...row, rawScores: nextRaw },
              subjects,
              ekskuls,
              config.minScore,
              config.maxScore
            );
          }),
        };
      })
    );
  };

  const handleInlineAttendanceChange = (
    fileId: string,
    rowIndex: number,
    field: 'sakit' | 'izin' | 'alpa',
    val: string
  ) => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== fileId) return q;
        const subjects = q.preview?.subjectColumns || config.subjects.filter((s) => s.enabled);
        const ekskuls =
          q.preview?.ekskulColumns || config.extracurriculars.filter((e) => e.enabled);
        return {
          ...q,
          rows: q.rows.map((row) => {
            if (row.rowIndex !== rowIndex) return row;
            const nextRawAtt = {
              sakit: row.rawAttendance?.sakit ?? (row.attendance.sakit ?? '').toString(),
              izin: row.rawAttendance?.izin ?? (row.attendance.izin ?? '').toString(),
              alpa: row.rawAttendance?.alpa ?? (row.attendance.alpa ?? '').toString(),
              [field]: val,
            };
            return validateInlineRow(
              { ...row, rawAttendance: nextRawAtt },
              subjects,
              ekskuls,
              config.minScore,
              config.maxScore
            );
          }),
        };
      })
    );
  };

  const handleInlineEkskulChange = (
    fileId: string,
    rowIndex: number,
    ekskulKey: string,
    val: string
  ) => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== fileId) return q;
        const subjects = q.preview?.subjectColumns || config.subjects.filter((s) => s.enabled);
        const ekskuls =
          q.preview?.ekskulColumns || config.extracurriculars.filter((e) => e.enabled);
        return {
          ...q,
          rows: q.rows.map((row) => {
            if (row.rowIndex !== rowIndex) return row;
            const nextEks = { ...row.extracurriculars, [ekskulKey]: val.toUpperCase() };
            return validateInlineRow(
              { ...row, extracurriculars: nextEks },
              subjects,
              ekskuls,
              config.minScore,
              config.maxScore
            );
          }),
        };
      })
    );
  };

  const handleClearQueue = () => {
    setQueue([]);
    setActiveFileId(null);
    setConfirmOpen(false);
    setConfirmOverwriteChecked(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setNotice('Antrean import dibersihkan. Tidak ada data baru yang disimpan.');
  };

  const openConfirmModal = () => {
    setConfirmOverwriteChecked(false);
    setConflictMode(
      combinedSummary.existingInDbCount > 0 ? 'UPDATE_EXISTING' : 'ADD_NEW'
    );
    setConfirmOpen(true);
  };

  const handleCommitAll = async () => {
    const readyItems = queue.filter((q) => q.status === 'READY' && q.preview);
    if (readyItems.length === 0) return;
    if (
      combinedSummary.existingInDbCount > 0 &&
      conflictMode === 'UPDATE_EXISTING' &&
      !confirmOverwriteChecked
    ) {
      return;
    }

    setCommitting(true);
    setError(null);
    setNotice(null);

    let totalAdded = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    let filesCommitted = 0;
    const errors: string[] = [];

    for (let i = 0; i < readyItems.length; i++) {
      const item = readyItems[i];
      setCommitProgress(`Menyimpan file ${i + 1}/${readyItems.length}: ${item.file.name}...`);
      const subjects = item.preview?.subjectColumns || config.subjects.filter((s) => s.enabled);

      const payloadRows = item.rows.map((row) => {
        const scoresToSend: Record<string, string | number | null> = {};
        for (const s of subjects) {
          const raw = row.rawScores?.[s.key];
          scoresToSend[s.key] = raw !== undefined ? raw : row.scores[s.key];
        }
        return {
          rowIndex: row.rowIndex,
          excelRowNumber: row.excelRowNumber,
          namaSiswa: row.namaSiswa,
          nisn: row.nisn,
          nis: row.nis,
          scores: scoresToSend,
          attendance: {
            sakit: row.rawAttendance?.sakit ?? row.attendance.sakit,
            izin: row.rawAttendance?.izin ?? row.attendance.izin,
            alpa: row.rawAttendance?.alpa ?? row.attendance.alpa,
          },
          extracurriculars: row.extracurriculars,
        };
      });

      const targetRombelForFile =
        isGuru && assignedClass
          ? assignedClass
          : readyItems.length > 1
            ? item.preview?.detectedRombel || ''
            : selectedRombel || item.preview?.detectedRombel || '';

      const ekskulsToSend =
        item.preview?.ekskulColumns || config.extracurriculars.filter((e) => e.enabled);
      try {
        const res = await commitLegerImport({
          fileName: item.file.name,
          academicYear: academicYear.trim() || '2026/2027',
          semester,
          rombel: targetRombelForFile,
          conflictMode,
          ekskulColumns: ekskulsToSend,
          rows: payloadRows,
        });
        if (res.config) {
          setConfig(res.config);
          setConfigDraft(res.config);
        }
        totalAdded += res.batch.addedCount;
        totalUpdated += res.batch.updatedCount;
        totalSkipped += res.batch.skippedCount;
        totalFailed += res.batch.failedCount;
        filesCommitted++;
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'COMMITTED',
                  commitSummary: `+${res.batch.addedCount} baru, ~${res.batch.updatedCount} update, ${res.batch.failedCount} gagal`,
                }
              : q
          )
        );
      } catch (err) {
        errors.push(
          `${item.file.name}: ${err instanceof Error ? err.message : 'Gagal disimpan'}`
        );
      }
    }

    setCommitting(false);
    setCommitProgress('');
    setConfirmOpen(false);
    await loadHistory();
    setLegerRefreshToken((t) => t + 1);

    if (errors.length > 0) {
      setError(`Sebagian file gagal disimpan: ${errors.join(' | ')}`);
    }
    if (filesCommitted > 0) {
      setNotice(
        `Import selesai (${filesCommitted} file): ${totalAdded} ditambah, ${totalUpdated} diperbarui, ${totalSkipped} dilewati, ${totalFailed} gagal/invalid. Leger nilai sudah siap dilihat!`
      );
      setActiveTab('leger');
    }
  };

  const handleOpenBatchDetail = async (id: string) => {
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await getRaporImportBatch(id);
      setDetailBatch(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail hasil import.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDownloadReport = async (id: string) => {
    setError(null);
    try {
      await downloadRaporImportReport(id);
      setNotice('Laporan hasil import Excel berhasil diunduh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh laporan hasil import.');
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    setError(null);
    try {
      const res = await rollbackRaporImport(rollbackTarget.id);
      setNotice(res.message);
      setRollbackTarget(null);
      await loadHistory();
      setLegerRefreshToken((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan import.');
    } finally {
      setRollingBack(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveLegerConfig(configDraft);
      setConfig(saved);
      setConfigDraft(JSON.parse(JSON.stringify(saved)));
      setNotice('Pengaturan mata pelajaran, ekskul, dan rentang nilai berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] px-4 py-3.5 shadow-[0_2px_10px_rgba(24,39,31,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#1B3429] hover:bg-[#EAF1E8] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-[#1B3429] tracking-tight truncate">
              Leger Nilai &amp; e-Rapor
            </h1>
            <p className="text-xs text-[#52635A] truncate">
              Rekap nilai seluruh kelas, impor leger Excel, dan sinkronisasi otomatis ke data induk siswa
            </p>
          </div>
        </div>
        {activeTab !== 'leger' && (
          <button
            type="button"
            onClick={() => setActiveTab('leger')}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Table2 className="w-4 h-4" />
            <span>Lihat Leger Semua Kelas</span>
          </button>
        )}
      </div>

      {/* Submenu Tabs */}
      <div className="print:hidden">
        <SubmenuTabs<ImportTabId>
          ariaLabel="Navigasi Leger Nilai dan e-Rapor"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: 'leger',
              label: 'Leger Semua Kelas',
              icon: <Table2 className="w-3.5 h-3.5" />,
            },
            {
              id: 'import',
              label: 'Impor Leger Excel',
              count: queue.length > 0 ? queue.length : undefined,
              icon: <Upload className="w-3.5 h-3.5" />,
            },
            {
              id: 'riwayat',
              label: 'Riwayat Impor',
              count: history.length,
              icon: <History className="w-3.5 h-3.5" />,
            },
            {
              id: 'pengaturan',
              label: 'Pengaturan Mapel & Ekskul',
              icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            },
          ]}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-start justify-between gap-2 print:hidden">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-start justify-between gap-2 print:hidden">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: LEGER SEMUA KELAS */}
      {activeTab === 'leger' && (
        <LegerSemuaKelasPanel
          academicYear={academicYear}
          availableAcademicYears={availableAcademicYears}
          semester={semester}
          schoolName={schoolName}
          config={config}
          canEdit={canEdit}
          isGuru={isGuru}
          assignedClass={assignedClass}
          refreshToken={legerRefreshToken}
          onAcademicYearChange={setAcademicYear}
          onAddAcademicYear={handleAddAcademicYear}
          onAcademicYearsLoaded={handleAcademicYearsLoaded}
          onSemesterChange={setSemester}
          onOpenImport={() => setActiveTab('import')}
          onLegerDeleted={() => {
            void loadHistory();
          }}
        />
      )}

      {/* TAB 2: MULTI-FILE IMPORT */}
      {activeTab === 'import' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 text-xs text-[#32463B]">
                <p className="font-extrabold text-[#1B3429] text-sm">
                  Import Banyak File Leger Rapor Sekaligus
                </p>
                <p>
                  Pilih satu atau beberapa file Excel (.xlsx, .xls, .csv) dari banyak kelas
                  sekaligus. Setiap nama anak disinkronkan otomatis ke database siswa — jika nama
                  tidak ada atau berbeda, baris ditandai <span className="font-bold text-rose-700">INVALID (Merah)</span> atau{' '}
                  <span className="font-bold text-amber-700">Peringatan (Kuning)</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={downloadingTpl !== null}
                  onClick={() => void handleDownloadTemplate(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {downloadingTpl === 'contoh' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Template Contoh (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingTpl !== null}
                  onClick={() => void handleDownloadTemplate(false)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#2F5597]/40 bg-white hover:bg-blue-50 text-[#2F5597] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {downloadingTpl === 'kosong' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Template Kosong (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* Period & Class selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E4EAE0] text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                  Tahun Pelajaran
                </label>
                {addingImportYear ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={newImportYearInput}
                      onChange={(e) => setNewImportYearInput(e.target.value)}
                      placeholder="2027/2028"
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#2F5597] bg-white text-[#1B3429] font-semibold tabular-nums"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const v = newImportYearInput.trim();
                          if (/^\d{4}\/\d{4}$/.test(v)) {
                            handleAddAcademicYear(v);
                            setAddingImportYear(false);
                            setNewImportYearInput('');
                          } else {
                            setError('Format tahun pelajaran harus YYYY/YYYY, contoh: 2027/2028.');
                          }
                        } else if (e.key === 'Escape') {
                          setAddingImportYear(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const v = newImportYearInput.trim();
                        if (/^\d{4}\/\d{4}$/.test(v)) {
                          handleAddAcademicYear(v);
                          setAddingImportYear(false);
                          setNewImportYearInput('');
                          setError(null);
                        } else {
                          setError('Format tahun pelajaran harus YYYY/YYYY, contoh: 2027/2028.');
                        }
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[#1F6347] text-white font-bold cursor-pointer"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingImportYear(false)}
                      className="min-h-[40px] px-2 rounded-xl border border-[#D4DCD0] bg-white text-slate-500 cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white text-[#1B3429] font-semibold tabular-nums"
                    >
                      {availableAcademicYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setNewImportYearInput(getNextAcademicYearValue());
                        setAddingImportYear(true);
                      }}
                      title="Tambah Tahun Pelajaran Baru"
                      className="min-h-[40px] px-3 shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#EAF1E8] text-[#1F6347] font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline">Tahun</span>
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                  Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value as SchoolSemester)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white text-[#1B3429] font-semibold"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                  Kelas Target (Opsional untuk Multi-File)
                </label>
                <select
                  value={isGuru && assignedClass ? assignedClass : selectedRombel}
                  disabled={isGuru && Boolean(assignedClass)}
                  onChange={(e) => setSelectedRombel(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white text-[#1B3429] font-semibold disabled:bg-[#F3F5EF]"
                >
                  {!isGuru && <option value="">Otomatis / Multi-Kelas</option>}
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Multi-file Dropzone */}
            {canEdit ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleAddFiles(e.dataTransfer.files);
                }}
                className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#1F6347] bg-[#EAF1E8]'
                    : 'border-[#C4CFC0] bg-white'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => handleAddFiles(e.target.files)}
                />
                <FileSpreadsheet className="w-9 h-9 text-[#2F5597] mx-auto mb-2" />
                <p className="text-sm font-bold text-[#1B3429]">
                  Seret & lepaskan banyak file Excel Leger di sini
                </p>
                <p className="text-xs text-[#52635A] mt-0.5">
                  Bisa pilih banyak file kelas sekaligus (.xlsx, .xls, .csv — maks 10 MB/file)
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                  <button
                    type="button"
                    disabled={previewingAll || committing}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Pilih File (Bisa Banyak)</span>
                  </button>
                  {queue.length > 0 && (
                    <button
                      type="button"
                      disabled={previewingAll || committing}
                      onClick={() => void handlePreviewAll()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {previewingAll ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                      <span>
                        {previewingAll
                          ? previewProgress || 'Memproses...'
                          : `Preview Semua File (${queue.length})`}
                      </span>
                    </button>
                  )}
                  {queue.length > 0 && (
                    <button
                      type="button"
                      disabled={previewingAll || committing}
                      onClick={handleClearQueue}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#52635A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Bersihkan</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                Akun Anda hanya memiliki akses lihat (read-only) untuk modul Import Nilai Rapor.
              </div>
            )}

            {/* File Queue List */}
            {queue.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#1B3429]">
                    Antrean File ({queue.length} file)
                  </span>
                  {combinedSummary.readyFiles > 0 && (
                    <span className="text-[#52635A] tabular-nums">
                      Total siap impor:{' '}
                      <span className="font-bold text-[#1F6347]">
                        {combinedSummary.matchedCount}/{combinedSummary.totalRows} siswa
                      </span>{' '}
                      ({combinedSummary.totalScoresToImport} nilai)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {queue.map((item) => {
                    const s = item.status === 'READY' ? summarizeRows(item.rows) : null;
                    const isActive = activeItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => item.preview && setActiveFileId(item.id)}
                        className={`rounded-xl border p-3 text-xs transition-colors flex flex-col justify-between gap-2 ${
                          item.preview ? 'cursor-pointer' : ''
                        } ${
                          isActive
                            ? 'border-[#2F5597] bg-blue-50/50 ring-1 ring-[#2F5597]/30'
                            : item.status === 'FAILED'
                              ? 'border-rose-200 bg-rose-50/60'
                              : item.status === 'COMMITTED'
                                ? 'border-emerald-200 bg-emerald-50/60'
                                : 'border-[#D4DCD0] bg-white hover:bg-[#F7FAF5]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[#1B3429] truncate">
                              {item.file.name}
                            </div>
                            <div className="text-[11px] text-[#52635A] tabular-nums">
                              {formatFileSize(item.file.size)}
                              {item.preview?.detectedRombel
                                ? ` · Kelas: ${item.preview.detectedRombel}`
                                : ''}
                            </div>
                          </div>
                          {!committing && !previewingAll && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveQueuedFile(item.id);
                              }}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          {item.status === 'PENDING' && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              Menunggu Preview
                            </span>
                          )}
                          {item.status === 'PARSING' && (
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 inline-flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" /> Membaca...
                            </span>
                          )}
                          {item.status === 'FAILED' && (
                            <span className="text-rose-700">
                              {item.errorMsg || 'Gagal dibaca'}
                            </span>
                          )}
                          {item.status === 'COMMITTED' && (
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white">
                              Tersimpan ({item.commitSummary})
                            </span>
                          )}
                          {s && (
                            <>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                {s.validCount} Hijau
                              </span>
                              {s.warningCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  {s.warningCount} Kuning
                                </span>
                              )}
                              {s.errorCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                  {s.errorCount} Merah
                                </span>
                              )}
                              <span className="text-slate-500 font-normal ml-auto tabular-nums">
                                {s.totalRows} siswa
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* COMBINED SUMMARY & PROCESS ALL BUTTON */}
          {combinedSummary.readyFiles > 0 && (
            <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E4EAE0]">
                <div className="text-xs">
                  <div className="font-extrabold text-sm text-[#1B3429]">
                    Ringkasan Gabungan ({combinedSummary.readyFiles} File Siap)
                  </div>
                  <div className="text-[#52635A]">
                    Pastikan semua nama anak sudah cocok dengan database. Baris Merah (INVALID) otomatis dilewati saat menyimpan.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={combinedSummary.matchedCount === 0 || committing || previewingAll}
                  onClick={openConfirmModal}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    Proses Import{' '}
                    {combinedSummary.readyFiles > 1
                      ? `Semua (${combinedSummary.readyFiles} File)`
                      : 'Sekarang'}
                  </span>
                </button>
              </div>

              {combinedSummary.crossFileDuplicateCount > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>
                    Perhatian: {combinedSummary.crossFileDuplicateCount} siswa muncul di lebih dari 1 file sekaligus dalam antrean ini. Periksa kembali file kelas yang duplikat!
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="rounded-xl bg-white border border-[#D4DCD0] p-3">
                  <div className="text-[11px] font-semibold text-[#52635A]">Total Siswa</div>
                  <div className="text-lg font-extrabold text-[#1B3429] tabular-nums">
                    {combinedSummary.totalRows}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#D4DCD0] p-3">
                  <div className="text-[11px] font-semibold text-[#52635A]">Cocok DB</div>
                  <div className="text-lg font-extrabold text-[#1F6347] tabular-nums">
                    {combinedSummary.matchedCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#D4DCD0] p-3">
                  <div className="text-[11px] font-semibold text-[#52635A]">Nama Tidak Ada</div>
                  <div className="text-lg font-extrabold text-rose-600 tabular-nums">
                    {combinedSummary.unmatchedCount}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3">
                  <div className="text-[11px] font-semibold text-emerald-800">Valid (Hijau)</div>
                  <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                    {combinedSummary.validCount}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3">
                  <div className="text-[11px] font-semibold text-amber-800">Peringatan (Kuning)</div>
                  <div className="text-lg font-extrabold text-amber-700 tabular-nums">
                    {combinedSummary.warningCount}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3">
                  <div className="text-[11px] font-semibold text-rose-800">Invalid (Merah)</div>
                  <div className="text-lg font-extrabold text-rose-700 tabular-nums">
                    {combinedSummary.errorCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIVE FILE PREVIEW TABLE */}
          {activeItem && activeItem.preview && activeFileSummary && (
            <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E4EAE0]">
                <div className="text-xs space-y-0.5">
                  <div className="font-extrabold text-sm text-[#1B3429]">
                    Pratinjau File: {activeItem.file.name}
                  </div>
                  <div className="text-[#52635A]">
                    Sheet: <span className="font-semibold">{activeItem.preview.sheetName}</span>
                    {activeItem.preview.detectedRombel
                      ? ` · Kelas terdeteksi: ${activeItem.preview.detectedRombel}`
                      : ''}
                    {activeItem.preview.detectedAcademicYear
                      ? ` · TA file: ${activeItem.preview.detectedAcademicYear} ${activeItem.preview.detectedSemester}`
                      : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#52635A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama / NISN / NIS..."
                      className="min-h-[36px] pl-8 pr-3 py-1 rounded-xl border border-[#D4DCD0] bg-white text-xs w-48"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'ALL' | 'VALID' | 'WARNING' | 'ERROR')
                    }
                    className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white text-xs font-semibold"
                  >
                    <option value="ALL">Semua ({activeFileSummary.totalRows})</option>
                    <option value="VALID">Hijau / Valid ({activeFileSummary.validCount})</option>
                    <option value="WARNING">Kuning / Peringatan ({activeFileSummary.warningCount})</option>
                    <option value="ERROR">Merah / Invalid ({activeFileSummary.errorCount})</option>
                  </select>
                </div>
              </div>

              {activeItem.preview.newEkskulColumns &&
                activeItem.preview.newEkskulColumns.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1D63D8]" />
                    <span>
                      <strong>Jenis ekstrakurikuler baru terdeteksi:</strong>{' '}
                      {activeItem.preview.newEkskulColumns.map((e) => e.label).join(', ')}.
                      Akan otomatis ditambahkan ke Pengaturan Ekstrakurikuler, Template Excel, Leger, dan menu terkait saat import disimpan.
                    </span>
                  </div>
                )}

              {activeItem.preview.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                  {activeItem.preview.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#3B6EB5] text-white font-bold text-center">
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-2 w-14">
                        Status
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-1.5 py-2 w-9">
                        NO
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-slate-400/70 px-2.5 py-2 min-w-[200px] text-left sticky left-0 z-10 bg-[#3B6EB5]"
                      >
                        NAMA SISWA (Sinkron DB)
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-2 min-w-[98px]">
                        NISN
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-2 min-w-[90px]">
                        NIS
                      </th>
                      {activeSubjects.length > 0 && (
                        <th
                          colSpan={activeSubjects.length}
                          className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]"
                        >
                          MATA PELAJARAN
                        </th>
                      )}
                      <th colSpan={3} className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]">
                        Ketidakhadiran
                      </th>
                      {activeEkskuls.length > 0 && (
                        <th
                          colSpan={activeEkskuls.length}
                          className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]"
                        >
                          Ekstra Kurikuler
                        </th>
                      )}
                      <th rowSpan={2} className="border border-slate-400/70 px-2.5 py-2 min-w-[230px] text-left">
                        Keterangan Validasi & Sinkronisasi
                      </th>
                    </tr>
                    <tr className="bg-[#4F81BD] text-white font-bold text-center">
                      {activeSubjects.map((s) => (
                        <th
                          key={s.key}
                          title={s.label}
                          className="border border-slate-400/70 px-1.5 py-1.5 min-w-[50px]"
                        >
                          {s.code}
                        </th>
                      ))}
                      <th className="border border-slate-400/70 px-1 py-1.5 min-w-[44px]">Sakit</th>
                      <th className="border border-slate-400/70 px-1 py-1.5 min-w-[44px]">Izin</th>
                      <th className="border border-slate-400/70 px-1 py-1.5 min-w-[44px]">Alpa</th>
                      {activeEkskuls.map((e) => (
                        <th key={e.key} className="border border-slate-400/70 px-1.5 py-1.5 min-w-[64px]">
                          {e.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActiveRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9 + activeSubjects.length + activeEkskuls.length}
                          className="py-6 text-center text-slate-500"
                        >
                          Tidak ada baris yang cocok dengan pencarian/filter.
                        </td>
                      </tr>
                    ) : (
                      filteredActiveRows.map((row) => {
                        const isCrossDup = Boolean(
                          row.matchedStudentId && crossFileDupIds.has(row.matchedStudentId)
                        );
                        const rowBg =
                          row.status === 'ERROR' || isCrossDup
                            ? 'bg-rose-50/80'
                            : row.status === 'WARNING'
                              ? 'bg-amber-50/75'
                              : 'bg-white hover:bg-emerald-50/40';
                        const statusColor =
                          row.status === 'ERROR' || isCrossDup
                            ? 'bg-rose-600 text-white'
                            : row.status === 'WARNING'
                              ? 'bg-amber-500 text-white'
                              : 'bg-emerald-600 text-white';
                        const statusLabel =
                          row.status === 'ERROR' || isCrossDup
                            ? 'Invalid'
                            : row.status === 'WARNING'
                              ? 'Peringatan'
                              : 'Valid';

                        return (
                          <tr key={`${row.rowIndex}-${row.excelRowNumber}`} className={rowBg}>
                            <td className="border border-slate-200 px-1.5 py-1 text-center">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${statusColor}`}
                              >
                                {statusLabel}
                              </span>
                            </td>
                            <td className="border border-slate-200 px-1.5 py-1 text-center tabular-nums text-slate-600">
                              {row.no || row.rowIndex}
                            </td>
                            <td
                              className={`border border-slate-200 px-2 py-1 font-semibold text-slate-900 sticky left-0 z-10 ${rowBg}`}
                            >
                              <div>{row.namaSiswa || '-'}</div>
                              {row.matchedStudentName ? (
                                <div className="text-[10px] font-normal text-emerald-800">
                                  DB: {row.matchedStudentName} ({row.matchedStudentRombel || '-'})
                                </div>
                              ) : (
                                <div className="text-[10px] font-bold text-rose-700">
                                  Tidak ada di database!
                                </div>
                              )}
                            </td>
                            <td className="border border-slate-200 px-1.5 py-1 text-center font-mono tabular-nums text-slate-800">
                              {row.nisn || '-'}
                            </td>
                            <td className="border border-slate-200 px-1.5 py-1 text-center font-mono tabular-nums text-slate-800">
                              {row.nis || '-'}
                            </td>
                            {activeSubjects.map((s) => {
                              const hasCellErr = row.issues.some(
                                (i) => i.field === `score:${s.key}` && i.severity === 'ERROR'
                              );
                              const displayVal =
                                row.rawScores?.[s.key] !== undefined
                                  ? row.rawScores[s.key]
                                  : row.scores[s.key] ?? '';
                              return (
                                <td
                                  key={s.key}
                                  className={`border border-slate-200 p-0.5 ${
                                    hasCellErr ? 'bg-rose-200/70' : ''
                                  }`}
                                >
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={displayVal}
                                    onChange={(e) =>
                                      handleInlineScoreChange(
                                        activeItem.id,
                                        row.rowIndex,
                                        s.key,
                                        e.target.value
                                      )
                                    }
                                    className="w-full min-w-[42px] px-1 py-1 text-center tabular-nums bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1F6347] rounded"
                                  />
                                </td>
                              );
                            })}
                            {(['sakit', 'izin', 'alpa'] as const).map((field) => {
                              const hasAttErr = row.issues.some(
                                (i) => i.field === `att:${field}` && i.severity === 'ERROR'
                              );
                              const val =
                                row.rawAttendance?.[field] !== undefined
                                  ? row.rawAttendance[field]
                                  : row.attendance[field] ?? '';
                              return (
                                <td
                                  key={field}
                                  className={`border border-slate-200 p-0.5 ${
                                    hasAttErr ? 'bg-rose-200/70' : ''
                                  }`}
                                >
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={val}
                                    onChange={(e) =>
                                      handleInlineAttendanceChange(
                                        activeItem.id,
                                        row.rowIndex,
                                        field,
                                        e.target.value
                                      )
                                    }
                                    className="w-full min-w-[36px] px-1 py-1 text-center tabular-nums bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1F6347] rounded"
                                  />
                                </td>
                              );
                            })}
                            {activeEkskuls.map((e) => {
                              const hasEksErr = row.issues.some(
                                (i) => i.field === `ekskul:${e.key}` && i.severity === 'ERROR'
                              );
                              return (
                                <td
                                  key={e.key}
                                  className={`border border-slate-200 p-0.5 ${
                                    hasEksErr ? 'bg-rose-200/70' : ''
                                  }`}
                                >
                                  <input
                                    type="text"
                                    value={row.extracurriculars[e.key] || ''}
                                    maxLength={2}
                                    placeholder="-"
                                    onChange={(ev) =>
                                      handleInlineEkskulChange(
                                        activeItem.id,
                                        row.rowIndex,
                                        e.key,
                                        ev.target.value
                                      )
                                    }
                                    className="w-full min-w-[44px] px-1 py-1 text-center uppercase font-bold bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1F6347] rounded"
                                  />
                                </td>
                              );
                            })}
                            <td className="border border-slate-200 px-2 py-1 text-slate-700">
                              {isCrossDup && (
                                <div className="text-rose-700 font-bold mb-0.5">
                                  • Duplikat dengan file lain dalam antrean!
                                </div>
                              )}
                              {row.issues.length === 0 && !isCrossDup ? (
                                <span className="text-emerald-700 font-semibold">
                                  Siap diimpor & tersinkron ke DB
                                </span>
                              ) : (
                                <ul className="space-y-0.5">
                                  {row.issues.map((iss, idx) => (
                                    <li
                                      key={idx}
                                      className={
                                        iss.severity === 'ERROR'
                                          ? 'text-rose-700 font-semibold'
                                          : 'text-amber-800'
                                      }
                                    >
                                      • {iss.message}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RIWAYAT IMPORT */}
      {activeTab === 'riwayat' && (
        <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4EAE0] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#1B3429]">
              Riwayat Import Nilai Rapor
            </h2>
            <div className="flex items-center gap-2">
              <select
                value={historyYearFilter}
                onChange={(e) => setHistoryYearFilter(e.target.value)}
                aria-label="Filter tahun pelajaran riwayat import"
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white text-xs font-semibold tabular-nums text-[#1B3429]"
              >
                <option value="ALL">Semua Tahun ({history.length})</option>
                {availableAcademicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    TA {yr} ({history.filter((b) => b.academicYear === yr).length})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void loadHistory()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#32463B] hover:bg-[#EAF1E8] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Muat Ulang</span>
              </button>
            </div>
          </div>
          {loadingHistory ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#52635A]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat riwayat import...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-8 h-8 text-[#9EB0A2] mx-auto" />
              <p className="text-sm font-bold text-[#1B3429]">Belum ada riwayat import</p>
              <p className="text-xs text-[#52635A]">
                Setiap proses import file Excel leger rapor akan tercatat lengkap di sini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D4DCD0] bg-[#F3F5EF] text-[11px] font-bold text-[#32463B]">
                    <th className="py-2.5 px-3">Tanggal & Jam</th>
                    <th className="py-2.5 px-3">Nama File</th>
                    <th className="py-2.5 px-3">TA / Semester</th>
                    <th className="py-2.5 px-3">Kelas</th>
                    <th className="py-2.5 px-3 text-center">Siswa</th>
                    <th className="py-2.5 px-3 text-center">Berhasil</th>
                    <th className="py-2.5 px-3 text-center">Gagal</th>
                    <th className="py-2.5 px-3">Pengguna</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAE0] bg-white">
                  {filteredHistory.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FAFBF8]">
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[#52635A]">
                        {formatDateTime(b.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#1B3429] max-w-[220px] truncate">
                        {b.fileName}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                        {b.academicYear} · {b.semester}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold">
                        {b.rombel}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-semibold">
                        {b.totalStudents}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-bold text-emerald-700">
                        {b.successCount}
                        <span className="text-[10px] font-normal text-[#52635A] block">
                          +{b.addedCount} / ~{b.updatedCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-bold text-rose-600">
                        {b.failedCount}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#32463B]">
                        {b.actorName}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                            b.status === 'DIBATALKAN'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {b.status === 'DIBATALKAN' ? 'DIBATALKAN' : 'SELESAI'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenBatchDetail(b.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DCD0] text-[11px] font-bold text-[#1B3429] hover:bg-[#EAF1E8] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadReport(b.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#2F5597]/40 text-[11px] font-bold text-[#2F5597] hover:bg-blue-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Laporan</span>
                          </button>
                          {canEdit && b.status === 'SELESAI' && (
                            <button
                              type="button"
                              onClick={() => setRollbackTarget(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 text-[11px] font-bold text-amber-800 hover:bg-amber-50 cursor-pointer"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              <span>Batalkan</span>
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setDeleteHistoryTarget(b)}
                              title={`Hapus riwayat ${b.fileName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PENGATURAN MAPEL & EKSKUL */}
      {activeTab === 'pengaturan' && (
        <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E4EAE0]">
            <div>
              <h2 className="text-sm font-extrabold text-[#1B3429]">
                Pengaturan Kolom Leger Nilai Rapor
              </h2>
              <p className="text-[#52635A]">
                Sesuaikan kode dan nama mata pelajaran, ekstrakurikuler, serta rentang nilai
                sesuai kurikulum sekolah.
              </p>
            </div>
            {canEdit && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setConfigDraft(JSON.parse(JSON.stringify(DEFAULT_LEGER_CONFIG)))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] hover:bg-slate-50 cursor-pointer"
                >
                  Reset Standar
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingConfig ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Simpan Pengaturan</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
            <div>
              <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                Rentang Nilai Minimum
              </label>
              <input
                type="number"
                min={0}
                max={99}
                disabled={!canEdit}
                value={configDraft.minScore}
                onChange={(e) =>
                  setConfigDraft((prev) => ({
                    ...prev,
                    minScore: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                Rentang Nilai Maksimum
              </label>
              <input
                type="number"
                min={1}
                max={100}
                disabled={!canEdit}
                value={configDraft.maxScore}
                onChange={(e) =>
                  setConfigDraft((prev) => ({
                    ...prev,
                    maxScore: Math.min(100, Number(e.target.value) || 100),
                  }))
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[#1B3429]">
                Daftar Mata Pelajaran ({configDraft.subjects.length})
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      subjects: [
                        ...prev.subjects,
                        {
                          key: `MAPEL_${Date.now().toString().slice(-4)}`,
                          code: 'MP',
                          label: 'Mata Pelajaran Baru',
                          enabled: true,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1F6347]/40 bg-white font-bold text-[#1F6347] hover:bg-[#EAF1E8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Mapel</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#D4DCD0] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F3F5EF] border-b border-[#D4DCD0] text-[11px] font-bold text-[#32463B]">
                    <th className="py-2 px-3 w-12 text-center">Aktif</th>
                    <th className="py-2 px-3 w-28">Kode Excel</th>
                    <th className="py-2 px-3">Nama Mata Pelajaran</th>
                    <th className="py-2 px-3 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAE0]">
                  {configDraft.subjects.map((s, idx) => (
                    <tr key={s.key}>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={s.enabled}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              subjects: prev.subjects.map((it, i) =>
                                i === idx ? { ...it, enabled: e.target.checked } : it
                              ),
                            }))
                          }
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={s.code}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              subjects: prev.subjects.map((it, i) =>
                                i === idx ? { ...it, code: e.target.value.toUpperCase() } : it
                              ),
                            }))
                          }
                          className="w-full px-2 py-1 rounded-lg border border-[#D4DCD0] font-bold uppercase"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={s.label}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              subjects: prev.subjects.map((it, i) =>
                                i === idx ? { ...it, label: e.target.value } : it
                              ),
                            }))
                          }
                          className="w-full px-2 py-1 rounded-lg border border-[#D4DCD0]"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfigDraft((prev) => ({
                                ...prev,
                                subjects: prev.subjects.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[#1B3429]">
                Daftar Ekstrakurikuler ({configDraft.extracurriculars.length})
              </h3>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setError(null);
                      try {
                        const ov = await getExtracurricularOverview();
                        const activities = ov.activities || [];
                        if (activities.length === 0) {
                          setNotice('Belum ada kegiatan terdaftar di menu Ekstrakurikuler.');
                          return;
                        }
                        let added = 0;
                        setConfigDraft((prev) => {
                          const existingNorm = new Set(
                            prev.extracurriculars.map((e) => e.label.trim().toLowerCase())
                          );
                          const takenKeys = new Set(
                            prev.extracurriculars.map((e) => e.key.toUpperCase())
                          );
                          const next = [...prev.extracurriculars];
                          for (const act of activities) {
                            const label = act.name.trim();
                            if (!label || existingNorm.has(label.toLowerCase())) continue;
                            let base =
                              label
                                .toUpperCase()
                                .replace(/[^A-Z0-9]+/g, '_')
                                .replace(/^_+|_+$/g, '')
                                .slice(0, 40) || 'EKSKUL';
                            let key = base;
                            let idx = 2;
                            while (takenKeys.has(key)) {
                              key = `${base.slice(0, 36)}_${idx++}`;
                            }
                            takenKeys.add(key);
                            existingNorm.add(label.toLowerCase());
                            next.push({ key, label, enabled: true });
                            added++;
                          }
                          return { ...prev, extracurriculars: next };
                        });
                        setNotice(
                          added > 0
                            ? `${added} jenis ekstrakurikuler baru ditambahkan dari menu Ekstrakurikuler. Klik "Simpan Pengaturan" untuk menyimpan.`
                            : 'Semua jenis ekstrakurikuler dari menu Ekstrakurikuler sudah ada di daftar ini.'
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'Gagal membaca daftar dari menu Ekstrakurikuler.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 font-bold text-[#1D63D8] hover:bg-blue-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Sinkron dari Menu Ekskul</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        extracurriculars: [
                          ...prev.extracurriculars,
                          {
                            key: `EKSKUL_${Date.now().toString().slice(-4)}`,
                            label: 'Ekskul Baru',
                            enabled: true,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1F6347]/40 bg-white font-bold text-[#1F6347] hover:bg-[#EAF1E8] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Ekskul</span>
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#D4DCD0] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F3F5EF] border-b border-[#D4DCD0] text-[11px] font-bold text-[#32463B]">
                    <th className="py-2 px-3 w-12 text-center">Aktif</th>
                    <th className="py-2 px-3">Nama Ekstrakurikuler</th>
                    <th className="py-2 px-3 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAE0]">
                  {configDraft.extracurriculars.map((ex, idx) => (
                    <tr key={ex.key}>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={ex.enabled}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              extracurriculars: prev.extracurriculars.map((it, i) =>
                                i === idx ? { ...it, enabled: e.target.checked } : it
                              ),
                            }))
                          }
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ex.label}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              extracurriculars: prev.extracurriculars.map((it, i) =>
                                i === idx ? { ...it, label: e.target.value } : it
                              ),
                            }))
                          }
                          className="w-full px-2 py-1 rounded-lg border border-[#D4DCD0]"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfigDraft((prev) => ({
                                ...prev,
                                extracurriculars: prev.extracurriculars.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Multi-File Commit Modal */}
      <ModalShell
        isOpen={confirmOpen}
        onClose={() => !committing && setConfirmOpen(false)}
        title="Konfirmasi Proses Import Leger"
        subtitle={`${combinedSummary.readyFiles} file · ${academicYear} ${semester}`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl bg-[#F3F5EF] border border-[#D4DCD0] p-3 space-y-1">
            <div>
              Total file siap diproses:{' '}
              <span className="font-extrabold">{combinedSummary.readyFiles} file</span>
            </div>
            <div>
              Siswa cocok database:{' '}
              <span className="font-extrabold text-emerald-700">
                {combinedSummary.matchedCount}
              </span>{' '}
              dari {combinedSummary.totalRows} baris
            </div>
            {combinedSummary.errorCount > 0 && (
              <div className="text-rose-700 font-semibold">
                {combinedSummary.errorCount} baris INVALID / nama tidak ada di DB tetap dimasukkan ke Leger dengan tanda merah agar bisa dicek (silahkan update database).
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-bold text-[#1B3429]">
              Pilihan Jika Nilai Siswa Sudah Tersimpan:
            </div>
            {(
              [
                {
                  id: 'ADD_NEW',
                  title: 'Tambahkan data baru saja',
                  desc: 'Hanya menyimpan siswa yang belum memiliki nilai pada semester ini.',
                },
                {
                  id: 'UPDATE_EXISTING',
                  title: 'Perbarui nilai yang sudah ada',
                  desc: 'Memperbarui nilai mapel, sakit/izin/alpa, dan ekskul dari file (kolom kosong tidak menimpa nilai lama).',
                },
                {
                  id: 'SKIP_EXISTING',
                  title: 'Lewati data yang sudah ada',
                  desc: 'Melewati siswa yang nilainya sudah tersimpan di database.',
                },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer ${
                  conflictMode === opt.id
                    ? 'border-[#1F6347] bg-[#EAF1E8]'
                    : 'border-[#D4DCD0] bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="conflictMode"
                  checked={conflictMode === opt.id}
                  onChange={() => setConflictMode(opt.id)}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-[#1B3429]">{opt.title}</div>
                  <div className="text-[11px] text-[#52635A]">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {combinedSummary.existingInDbCount > 0 && conflictMode === 'UPDATE_EXISTING' && (
            <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmOverwriteChecked}
                onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Saya mengonfirmasi pembaruan data nilai untuk{' '}
                <span className="font-extrabold">{combinedSummary.existingInDbCount}</span> siswa
                yang sudah tersimpan sebelumnya.
              </span>
            </label>
          )}

          {committing && commitProgress && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2.5 flex items-center gap-2 text-blue-900 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{commitProgress}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4EAE0]">
            <button
              type="button"
              disabled={committing}
              onClick={() => setConfirmOpen(false)}
              className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] cursor-pointer"
            >
              Batalkan
            </button>
            <button
              type="button"
              disabled={
                committing ||
                (combinedSummary.existingInDbCount > 0 &&
                  conflictMode === 'UPDATE_EXISTING' &&
                  !confirmOverwriteChecked)
              }
              onClick={() => void handleCommitAll()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white font-extrabold cursor-pointer disabled:opacity-50"
            >
              {committing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Simpan ke Database</span>
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Detail Batch Modal (shows Sakit, Izin, Alpa & all Ekskul!) */}
      <ModalShell
        isOpen={Boolean(detailBatch) || loadingDetail}
        onClose={() => !loadingDetail && setDetailBatch(null)}
        title={detailBatch ? `Hasil Import: ${detailBatch.batch.fileName}` : 'Memuat Detail...'}
        subtitle={
          detailBatch
            ? `${detailBatch.batch.academicYear} ${detailBatch.batch.semester} · Kelas ${detailBatch.batch.rombel} · ${detailBatch.batch.actorName}`
            : ''
        }
        maxWidthClass="max-w-5xl"
      >
        {loadingDetail ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#52635A]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat detail import...</span>
          </div>
        ) : (
          detailBatch && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
                    Ditambah: {detailBatch.batch.addedCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 font-bold">
                    Diperbarui: {detailBatch.batch.updatedCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold">
                    Dilewati: {detailBatch.batch.skippedCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold">
                    Gagal: {detailBatch.batch.failedCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadReport(detailBatch.batch.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2F5597] text-white font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Laporan (.xlsx)</span>
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#3B6EB5] text-white font-bold text-center">
                      <th rowSpan={2} className="border border-slate-400/70 px-1.5 py-1.5">
                        NO
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-1.5 text-left min-w-[170px]">
                        NAMA SISWA
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-1.5">
                        KELAS
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-1.5">
                        HASIL
                      </th>
                      <th
                        colSpan={detailBatch.config.subjects.filter((s) => s.enabled).length}
                        className="border border-slate-400/70 px-2 py-1 bg-[#2F5597]"
                      >
                        MATA PELAJARAN
                      </th>
                      <th colSpan={3} className="border border-slate-400/70 px-2 py-1 bg-[#2F5597]">
                        Ketidakhadiran
                      </th>
                      <th
                        colSpan={detailBatch.config.extracurriculars.filter((e) => e.enabled).length}
                        className="border border-slate-400/70 px-2 py-1 bg-[#2F5597]"
                      >
                        Ekstra Kurikuler
                      </th>
                      <th rowSpan={2} className="border border-slate-400/70 px-2 py-1.5 text-left min-w-[180px]">
                        Keterangan
                      </th>
                    </tr>
                    <tr className="bg-[#4F81BD] text-white font-bold text-center">
                      {detailBatch.config.subjects
                        .filter((s) => s.enabled)
                        .map((s) => (
                          <th key={s.key} className="border border-slate-400/70 px-1.5 py-1">
                            {s.code}
                          </th>
                        ))}
                      <th className="border border-slate-400/70 px-1.5 py-1">Sakit</th>
                      <th className="border border-slate-400/70 px-1.5 py-1">Izin</th>
                      <th className="border border-slate-400/70 px-1.5 py-1">Alpa</th>
                      {detailBatch.config.extracurriculars
                        .filter((e) => e.enabled)
                        .map((e) => (
                          <th key={e.key} className="border border-slate-400/70 px-1.5 py-1">
                            {e.label}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detailBatch.batch.results.map((r) => (
                      <tr key={`${r.rowIndex}-${r.excelRowNumber}`} className="hover:bg-slate-50">
                        <td className="border border-slate-200 px-1.5 py-1 text-center tabular-nums">
                          {r.rowIndex}
                        </td>
                        <td className="border border-slate-200 px-2 py-1 font-semibold">
                          {r.namaSiswa || '-'}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 text-center">
                          {r.rombel || '-'}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 text-center font-bold">
                          <span
                            className={
                              r.outcome === 'ADDED'
                                ? 'text-emerald-700'
                                : r.outcome === 'UPDATED'
                                  ? 'text-blue-700'
                                  : r.outcome === 'SKIPPED'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                            }
                          >
                            {r.outcome === 'ADDED'
                              ? 'Ditambah'
                              : r.outcome === 'UPDATED'
                                ? 'Update'
                                : r.outcome === 'SKIPPED'
                                  ? 'Dilewati'
                                  : 'Gagal'}
                          </span>
                        </td>
                        {detailBatch.config.subjects
                          .filter((s) => s.enabled)
                          .map((s) => (
                            <td
                              key={s.key}
                              className="border border-slate-200 px-1 py-1 text-center tabular-nums"
                            >
                              {r.scores[s.key] ?? ''}
                            </td>
                          ))}
                        <td className="border border-slate-200 px-1 py-1 text-center tabular-nums">
                          {r.attendance?.sakit ?? ''}
                        </td>
                        <td className="border border-slate-200 px-1 py-1 text-center tabular-nums">
                          {r.attendance?.izin ?? ''}
                        </td>
                        <td className="border border-slate-200 px-1 py-1 text-center tabular-nums">
                          {r.attendance?.alpa ?? ''}
                        </td>
                        {detailBatch.config.extracurriculars
                          .filter((e) => e.enabled)
                          .map((e) => (
                            <td
                              key={e.key}
                              className="border border-slate-200 px-1 py-1 text-center font-bold"
                            >
                              {r.extracurriculars[e.key] || ''}
                            </td>
                          ))}
                        <td className="border border-slate-200 px-2 py-1 text-slate-600">
                          {r.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        )}
      </ModalShell>

      {/* Rollback Confirm Modal */}
      <ModalShell
        isOpen={Boolean(rollbackTarget)}
        onClose={() => !rollingBack && setRollbackTarget(null)}
        title="Batalkan Hasil Import"
        subtitle={rollbackTarget?.fileName || ''}
        maxWidthClass="max-w-md"
      >
        {rollbackTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-[#32463B]">
              Data nilai yang diimpor dari <span className="font-bold">{rollbackTarget.fileName}</span>{' '}
              akan dikembalikan ke kondisi sebelumnya tanpa merusak data lain.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setRollbackTarget(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => void handleConfirmRollback()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                {rollingBack ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Undo2 className="w-4 h-4" />
                )}
                <span>Ya, Batalkan Import</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Delete History Confirm Modal */}
      <ModalShell
        isOpen={Boolean(deleteHistoryTarget)}
        onClose={() => !deletingHistory && setDeleteHistoryTarget(null)}
        title="Hapus Riwayat Import"
        subtitle={deleteHistoryTarget?.fileName || ''}
        maxWidthClass="max-w-md"
      >
        {deleteHistoryTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-[#32463B]">
              Catatan riwayat import <span className="font-bold">{deleteHistoryTarget.fileName}</span>{' '}
              (Kelas {deleteHistoryTarget.rombel}, TA {deleteHistoryTarget.academicYear}{' '}
              {deleteHistoryTarget.semester}) akan dihapus dari daftar riwayat.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingHistory}
                onClick={() => setDeleteHistoryTarget(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingHistory}
                onClick={() => {
                  void (async () => {
                    setDeletingHistory(true);
                    setError(null);
                    try {
                      await deleteRaporImportBatch(deleteHistoryTarget.id);
                      setNotice(`Riwayat import "${deleteHistoryTarget.fileName}" berhasil dihapus.`);
                      setDeleteHistoryTarget(null);
                      await loadHistory();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Gagal menghapus riwayat import.');
                    } finally {
                      setDeletingHistory(false);
                    }
                  })();
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                {deletingHistory ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>Ya, Hapus Riwayat</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
