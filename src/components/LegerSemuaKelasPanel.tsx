import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  type LegerConfig,
  type RaporPromotionStatus,
  type RaporSubjectScore,
  type StudentRaporLiveRow,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import {
  deleteRaporEntriesBulk,
  deleteStudentRaporEntry,
  downloadLegerExcel,
  fetchRaporList,
  saveStudentRapor,
} from '../lib/academicApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { ModalShell } from './ModalShell';
import { RaporAttendanceSheetModal } from './RaporAttendanceSheetModal';

interface LegerSemuaKelasPanelProps {
  academicYear: string;
  availableAcademicYears: string[];
  semester: SchoolSemester;
  schoolName: string;
  config: LegerConfig;
  canEdit: boolean;
  isGuru: boolean;
  assignedClass: string;
  refreshToken: number;
  onAcademicYearChange: (ay: string) => void;
  onAddAcademicYear: (ay: string) => void;
  onAcademicYearsLoaded?: (years: string[]) => void;
  onSemesterChange: (sem: SchoolSemester) => void;
  onOpenImport: () => void;
  onLegerDeleted?: () => void;
}

const PROMOTION_LABELS: Record<RaporPromotionStatus, string> = {
  BELUM_DITETAPKAN: 'Belum Ditetapkan',
  NAIK_KELAS: 'Naik Kelas',
  TINGGAL_KELAS: 'Tinggal Kelas',
  LULUS: 'Lulus',
};

const EKSKUL_OPTIONS = [
  { value: '', label: '—' },
  { value: 'SB', label: 'SB (Sangat Baik)' },
  { value: 'B', label: 'B (Baik)' },
  { value: 'C', label: 'C (Cukup)' },
  { value: 'K', label: 'K (Kurang)' },
];

function computePredicate(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

function findSubjectEntry(
  subjects: RaporSubjectScore[] | undefined,
  subjKey: string,
  subjLabel: string
): RaporSubjectScore | undefined {
  if (!subjects || subjects.length === 0) return undefined;
  const sk = subjKey.toUpperCase();
  return subjects.find((x) => {
    const xk = (x.subjectKey || '').toUpperCase();
    if (xk) {
      if (xk === sk) return true;
      if (sk === 'PJODK' && xk === 'PJOK') return true;
      return false;
    }
    return x.subjectName.trim().toLowerCase() === subjLabel.trim().toLowerCase();
  });
}

function findEkskulPredicate(
  list: Array<{ key?: string; name: string; predicate: string }> | undefined,
  eksKey: string,
  eksLabel: string
): string {
  if (!list || list.length === 0) return '';
  const found = list.find(
    (x) =>
      (x.key && x.key.toUpperCase() === eksKey.toUpperCase()) ||
      x.name.trim().toLowerCase() === eksLabel.trim().toLowerCase()
  );
  return found?.predicate || '';
}

function hasAnyRaporData(row: StudentRaporLiveRow): boolean {
  if (!row.rapor) return false;
  if (row.rapor.subjects.some((s) => s.finalScore !== null)) return true;
  if ((row.rapor.extracurricularScores || []).some((e) => e.predicate)) return true;
  const att = row.rapor.attendanceSnapshot;
  if (att && (att.sakit !== null || att.izin !== null || att.alpa !== null)) return true;
  return false;
}

function getEkskulShortCode(key: string, label: string): string {
  const k = key.toUpperCase();
  const l = label.toLowerCase();
  if (k === 'PENCAK_SILAT' || l.includes('silat')) return 'PS';
  if (k === 'BADMINTON' || l.includes('badminton') || l.includes('bulu')) return 'BM';
  if (k === 'VOLLY' || l.includes('volly') || l.includes('voli')) return 'VL';
  if (k === 'FUTSAL' || l.includes('futsal')) return 'FT';
  if (k === 'PRAMUKA' || l.includes('pramuka')) return 'PR';
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return label.slice(0, 3).toUpperCase();
}

function getNextAcademicYear(years: string[], current: string): string {
  const candidates = [...years, current].filter((y) => /^\d{4}\/\d{4}$/.test(y.trim()));
  let maxStart = new Date().getFullYear();
  for (const c of candidates) {
    const start = Number(c.slice(0, 4));
    if (Number.isFinite(start) && start > maxStart) maxStart = start;
  }
  return `${maxStart + 1}/${maxStart + 2}`;
}

export const LegerSemuaKelasPanel: React.FC<LegerSemuaKelasPanelProps> = ({
  academicYear,
  availableAcademicYears,
  semester,
  schoolName,
  config,
  canEdit,
  isGuru,
  assignedClass,
  refreshToken,
  onAcademicYearChange,
  onAddAcademicYear,
  onAcademicYearsLoaded,
  onSemesterChange,
  onOpenImport,
  onLegerDeleted,
}) => {
  const [selectedRombel, setSelectedRombel] = useState<string>(
    isGuru && assignedClass ? assignedClass : 'ALL'
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'FILLED' | 'EMPTY' | 'INVALID'>('ALL');
  const [confirmDeleteInvalid, setConfirmDeleteInvalid] = useState(false);
  const [deletingInvalid, setDeletingInvalid] = useState(false);
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<{
    rombel: string; // 'ALL' or class name
    filledCount: number;
  } | null>(null);
  const [bulkIncludeHistory, setBulkIncludeHistory] = useState(true);
  const [bulkConfirmChecked, setBulkConfirmChecked] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'GROUPED' | 'FLAT'>('GROUPED');
  const [searchQuery, setSearchQuery] = useState('');
  const [addingYear, setAddingYear] = useState(false);
  const [newYearInput, setNewYearInput] = useState('');

  const [rows, setRows] = useState<StudentRaporLiveRow[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Student edit/detail modal state
  const [editingRow, setEditingRow] = useState<StudentRaporLiveRow | null>(null);
  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  const [attDraft, setAttDraft] = useState<{ sakit: string; izin: string; alpa: string }>({
    sakit: '',
    izin: '',
    alpa: '',
  });
  const [ekskulDraft, setEkskulDraft] = useState<Record<string, string>>({});
  const [kokurikulerNote, setKokurikulerNote] = useState('');
  const [homeroomNote, setHomeroomNote] = useState('');
  const [promotionStatus, setPromotionStatus] =
    useState<RaporPromotionStatus>('BELUM_DITETAPKAN');
  const [saving, setSaving] = useState(false);

  const enabledSubjects = useMemo(
    () => config.subjects.filter((s) => s.enabled),
    [config]
  );
  const enabledEkskuls = useMemo(() => {
    const map = new Map<string, { key: string; label: string; enabled: boolean }>();
    for (const e of config.extracurriculars.filter((item) => item.enabled)) {
      map.set(e.key.toUpperCase(), e);
    }
    for (const r of rows) {
      for (const ex of r.rapor?.extracurricularScores || []) {
        if (!ex.predicate || !String(ex.predicate).trim()) continue;
        const k = (ex.key || ex.name || '').trim().toUpperCase();
        if (!k || map.has(k)) continue;
        const existsByLabel = Array.from(map.values()).some(
          (item) => item.label.trim().toLowerCase() === (ex.name || ex.key || '').trim().toLowerCase()
        );
        if (!existsByLabel) {
          map.set(k, {
            key: ex.key || k,
            label: ex.name || ex.key || k,
            enabled: true,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [config, rows]);

  const loadLeger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRaporList({
        academicYear: academicYear.trim() || undefined,
        semester,
        rombel: isGuru && assignedClass ? assignedClass : selectedRombel || 'ALL',
      });
      setRows(res.rows);
      setRombels(res.rombels);
      if (res.availableAcademicYears && onAcademicYearsLoaded) {
        onAcademicYearsLoaded(res.availableAcademicYears);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat leger nilai siswa.'
      );
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, selectedRombel, isGuru, assignedClass, onAcademicYearsLoaded]);

  useEffect(() => {
    void loadLeger();
  }, [loadLeger, refreshToken]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        if (!editingRow && !saving) void loadLeger();
      },
      { refreshOnFocus: false, refreshOnVisible: false }
    );
  }, [loadLeger, editingRow, saving]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      const filled = hasAnyRaporData(r);
      const isInvalid = r.validationStatus === 'INVALID' || Boolean(r.isUnmatched);
      if (statusFilter === 'FILLED' && !filled) return false;
      if (statusFilter === 'EMPTY' && filled) return false;
      if (statusFilter === 'INVALID' && !isInvalid) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        (r.nisn || '').toLowerCase().includes(q) ||
        (r.nipd || '').toLowerCase().includes(q) ||
        (r.rombel || '').toLowerCase().includes(q) ||
        (r.validationMessage || '').toLowerCase().includes(q)
      );
    });
  }, [rows, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const filledSet = new Set<string>();
    let filledCount = 0;
    let invalidCount = 0;
    for (const r of rows) {
      if (r.validationStatus === 'INVALID' || r.isUnmatched) {
        invalidCount++;
      }
      if (hasAnyRaporData(r)) {
        filledCount++;
        if (r.rombel) filledSet.add(r.rombel);
      }
    }
    return {
      totalStudents: rows.length,
      filledCount,
      emptyCount: Math.max(0, rows.length - filledCount),
      invalidCount,
      classesFilled: filledSet.size,
      totalClasses: rombels.length,
    };
  }, [rows, rombels]);

  const handleDeleteInvalidRow = async () => {
    if (!editingRow) return;
    setDeletingInvalid(true);
    setError(null);
    setNotice(null);
    try {
      await deleteStudentRaporEntry({
        studentId: editingRow.studentId,
        academicYear: academicYear.trim() || '2026/2027',
        semester,
      });
      setNotice(`Nilai leger "${editingRow.studentName}" berhasil dihapus.`);
      setConfirmDeleteInvalid(false);
      setEditingRow(null);
      await loadLeger();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus nilai leger siswa.');
    } finally {
      setDeletingInvalid(false);
    }
  };

  const openBulkDeleteModal = (rombel: string, filledCount: number) => {
    setBulkIncludeHistory(true);
    setBulkConfirmChecked(false);
    setBulkDeleteTarget({ rombel, filledCount });
  };

  const handleConfirmBulkDelete = async () => {
    if (!bulkDeleteTarget || !bulkConfirmChecked) return;
    setBulkDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await deleteRaporEntriesBulk({
        academicYear: academicYear.trim() || '2026/2027',
        semester,
        rombel: bulkDeleteTarget.rombel,
        includeHistory: bulkIncludeHistory,
      });
      const scopeLabel =
        bulkDeleteTarget.rombel === 'ALL'
          ? `semua kelas TA ${academicYear} ${semester}`
          : `kelas ${bulkDeleteTarget.rombel} TA ${academicYear} ${semester}`;
      setNotice(
        `Berhasil menghapus ${res.deletedEntriesCount} data nilai leger (${scopeLabel})${
          res.deletedHistoryCount > 0
            ? ` beserta ${res.deletedHistoryCount} riwayat import`
            : ''
        }. Data induk siswa tetap aman.`
      );
      setBulkDeleteTarget(null);
      setBulkConfirmChecked(false);
      await loadLeger();
      onLegerDeleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data leger.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const groupedByClass = useMemo(() => {
    const map = new Map<string, StudentRaporLiveRow[]>();
    for (const r of filteredRows) {
      const key = r.rombel?.trim() || 'Tanpa Kelas';
      const list = map.get(key) || [];
      list.push(r);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], 'id', { numeric: true })
    );
  }, [filteredRows]);

  const handleExportExcel = async () => {
    setExporting(true);
    setError(null);
    setNotice(null);
    try {
      await downloadLegerExcel({
        academicYear: academicYear.trim() || '2026/2027',
        semester,
        rombel: isGuru && assignedClass ? assignedClass : selectedRombel || 'ALL',
      });
      setNotice(
        selectedRombel === 'ALL'
          ? 'File Excel Leger Semua Kelas berhasil diunduh (1 sheet gabungan + sheet per kelas).'
          : `File Excel Leger Kelas ${selectedRombel} berhasil diunduh.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor Excel leger.');
    } finally {
      setExporting(false);
    }
  };

  const openStudentModal = (row: StudentRaporLiveRow) => {
    setEditingRow(row);
    const nextScores: Record<string, string> = {};
    for (const s of enabledSubjects) {
      const found = findSubjectEntry(row.rapor?.subjects, s.key, s.label);
      nextScores[s.key] =
        found?.finalScore !== null && found?.finalScore !== undefined
          ? String(found.finalScore)
          : '';
    }
    setScoreDraft(nextScores);

    const snap = row.rapor?.attendanceSnapshot;
    setAttDraft({
      sakit: snap?.sakit !== null && snap?.sakit !== undefined ? String(snap.sakit) : '',
      izin: snap?.izin !== null && snap?.izin !== undefined ? String(snap.izin) : '',
      alpa: snap?.alpa !== null && snap?.alpa !== undefined ? String(snap.alpa) : '',
    });

    const nextEks: Record<string, string> = {};
    for (const e of enabledEkskuls) {
      nextEks[e.key] = findEkskulPredicate(
        row.rapor?.extracurricularScores,
        e.key,
        e.label
      );
    }
    setEkskulDraft(nextEks);
    setKokurikulerNote(row.rapor?.kokurikulerNote || '');
    setHomeroomNote(row.rapor?.homeroomNote || '');
    setPromotionStatus(row.rapor?.promotionStatus || 'BELUM_DITETAPKAN');
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // Preserve any existing subjects not in enabledSubjects
      const existingSubjects = editingRow.rapor?.subjects || [];
      const handledKeys = new Set(enabledSubjects.map((s) => s.key.toUpperCase()));
      const keptSubjects = existingSubjects.filter((s) => {
        const k = (s.subjectKey || '').toUpperCase();
        if (!k) return true;
        if (handledKeys.has(k)) return false;
        if (k === 'PJOK' && handledKeys.has('PJODK')) return false;
        return true;
      });

      const updatedSubjects: RaporSubjectScore[] = [...keptSubjects];
      for (const s of enabledSubjects) {
        const raw = (scoreDraft[s.key] || '').trim().replace(',', '.');
        if (!raw) continue;
        const num = Number(raw);
        if (!Number.isFinite(num) || num < config.minScore || num > config.maxScore) {
          throw new Error(
            `Nilai ${s.code} (${s.label}) harus angka antara ${config.minScore}–${config.maxScore}.`
          );
        }
        const rounded = Math.round(num * 10) / 10;
        const prev = findSubjectEntry(existingSubjects, s.key, s.label);
        updatedSubjects.push({
          subjectKey: s.key,
          subjectCode: s.code,
          subjectName: s.label,
          teacherId: prev?.teacherId || '',
          formativeScore: prev?.formativeScore ?? null,
          summativeScore: prev?.summativeScore ?? rounded,
          finalScore: rounded,
          predicate: computePredicate(rounded),
          competencyDesc: prev?.competencyDesc || '',
        });
      }

      const parseIntOrNull = (val: string): number | null => {
        const t = val.trim();
        if (!t) return null;
        if (!/^\d+$/.test(t)) return null;
        return Math.min(366, Math.max(0, Number(t)));
      };

      const updatedEkskuls = enabledEkskuls
        .map((ek) => ({
          key: ek.key,
          name: ek.label,
          predicate: (ekskulDraft[ek.key] || '').toUpperCase(),
        }))
        .filter((x) => x.predicate);

      await saveStudentRapor(editingRow.studentId, {
        academicYear: academicYear.trim() || '2026/2027',
        semester,
        rombel: editingRow.rombel,
        subjects: updatedSubjects,
        attendanceSnapshot: {
          sakit: parseIntOrNull(attDraft.sakit),
          izin: parseIntOrNull(attDraft.izin),
          alpa: parseIntOrNull(attDraft.alpa),
        },
        extracurricularScores: updatedEkskuls,
        kokurikulerNote,
        homeroomNote,
        promotionStatus,
      });

      setNotice(`Leger nilai ${editingRow.studentName} berhasil diperbarui.`);
      setEditingRow(null);
      await loadLeger();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan nilai rapor.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderLegerTable = (
    tableRows: StudentRaporLiveRow[],
    showClassCol: boolean,
    sectionTitle?: string
  ) => {
    const classFilledCount = tableRows.filter(hasAnyRaporData).length;
    return (
      <div
        key={sectionTitle || 'flat'}
        className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs break-inside-avoid"
      >
        {sectionTitle && (
          <div className="bg-gradient-to-r from-[#EEF3FA] to-[#F7F9FC] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-extrabold text-[#1E3A6D] tracking-tight">
              Kelas {sectionTitle}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="text-[11px] font-semibold text-slate-600 tabular-nums">
                {tableRows.length} siswa ·{' '}
                <span className="text-emerald-700 font-bold">
                  {classFilledCount} sudah ada nilai
                </span>
                {tableRows.length - classFilledCount > 0 && (
                  <span className="text-amber-700">
                    {' '}
                    · {tableRows.length - classFilledCount} belum terisi
                  </span>
                )}
              </div>
              {canEdit && classFilledCount > 0 && (
                <button
                  type="button"
                  onClick={() => openBulkDeleteModal(sectionTitle, classFilledCount)}
                  title={`Hapus semua nilai leger Kelas ${sectionTitle}`}
                  className="print:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Hapus Kelas {sectionTitle}</span>
                </button>
              )}
            </div>
          </div>
        )}
        <div className="overflow-x-auto lg:overflow-x-visible">
          <table className="w-full lg:table-fixed border-collapse text-[10px] xl:text-[11px]">
            <thead>
              <tr className="bg-[#3B6EB5] text-white font-bold text-center leading-tight">
                <th rowSpan={2} className="border border-slate-300/60 px-0.5 py-1.5 w-[28px]">
                  NO
                </th>
                {showClassCol && (
                  <th rowSpan={2} className="border border-slate-300/60 px-0.5 py-1.5 w-[44px]">
                    KLS
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="border border-slate-300/60 px-2 py-1.5 text-left w-[17%] min-w-[140px]"
                >
                  NAMA SISWA
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-300/60 px-1 py-1.5 w-[88px] leading-tight"
                >
                  <div>NISN</div>
                  <div className="text-[8.5px] font-medium text-blue-100">/ NIS</div>
                </th>
                {enabledSubjects.length > 0 && (
                  <th
                    colSpan={enabledSubjects.length}
                    className="border border-slate-300/60 px-1 py-1 bg-[#2F5597] tracking-wide"
                  >
                    MATA PELAJARAN
                  </th>
                )}
                <th
                  colSpan={3}
                  className="border border-slate-300/60 px-0.5 py-1 bg-[#2F5597] w-[84px]"
                >
                  Absen
                </th>
                {enabledEkskuls.length > 0 && (
                  <th
                    colSpan={enabledEkskuls.length}
                    className="border border-slate-300/60 px-0.5 py-1 bg-[#2F5597]"
                  >
                    Ekskul
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="border border-slate-300/60 px-0.5 py-1.5 w-[38px] bg-[#2F5597]"
                  title="Rata-rata nilai mata pelajaran"
                >
                  Rata²
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-300/60 px-0.5 py-1.5 w-[38px] print:hidden"
                >
                  Aksi
                </th>
              </tr>
              <tr className="bg-[#4F81BD] text-white font-bold text-center text-[9.5px] xl:text-[10px] leading-tight">
                {enabledSubjects.map((s) => (
                  <th
                    key={s.key}
                    title={s.label}
                    className="border border-slate-300/60 px-0.5 py-1 cursor-help break-words"
                  >
                    {s.code}
                  </th>
                ))}
                <th
                  title="Sakit"
                  className="border border-slate-300/60 px-0.5 py-1 w-[28px] cursor-help"
                >
                  S
                </th>
                <th
                  title="Izin"
                  className="border border-slate-300/60 px-0.5 py-1 w-[28px] cursor-help"
                >
                  I
                </th>
                <th
                  title="Alpa"
                  className="border border-slate-300/60 px-0.5 py-1 w-[28px] cursor-help"
                >
                  A
                </th>
                {enabledEkskuls.map((e) => (
                  <th
                    key={e.key}
                    title={e.label}
                    className="border border-slate-300/60 px-0.5 py-1 w-[32px] cursor-help"
                  >
                    {getEkskulShortCode(e.key, e.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((r, idx) => {
                const snap = r.rapor?.attendanceSnapshot;
                const sakit = snap?.sakit ?? r.attendanceSummary.sakit;
                const izin = snap?.izin ?? r.attendanceSummary.izin;
                const alpa = snap?.alpa ?? r.attendanceSummary.alpa;
                const filled = hasAnyRaporData(r);
                const isInvalid = r.validationStatus === 'INVALID' || Boolean(r.isUnmatched);
                const invalidMsg =
                  r.validationMessage ||
                  `Nama ${r.studentName} tidak ada dalam database, silahkan update database`;
                const validScores: number[] = [];
                const zebraBg = isInvalid
                  ? 'bg-rose-50/85 text-rose-950'
                  : !filled
                    ? 'bg-amber-50/35 text-slate-500'
                    : idx % 2 === 1
                      ? 'bg-slate-50/60'
                      : 'bg-white';
                return (
                  <tr
                    key={r.studentId}
                    title={isInvalid ? invalidMsg : undefined}
                    className={`${zebraBg} ${isInvalid ? 'hover:bg-rose-100/75' : 'hover:bg-blue-50/60'} transition-colors`}
                  >
                    <td
                      className={`border border-slate-200 px-0.5 py-1 text-center tabular-nums ${
                        isInvalid ? 'border-l-4 border-l-rose-500 text-rose-700 font-bold' : 'text-slate-600'
                      }`}
                    >
                      {idx + 1}
                    </td>
                    {showClassCol && (
                      <td className="border border-slate-200 px-0.5 py-1 text-center font-bold text-[#1E3A6D] whitespace-nowrap">
                        {r.rombel || '-'}
                      </td>
                    )}
                    <td
                      className={`border border-slate-200 px-1.5 py-1 font-semibold leading-tight ${
                        isInvalid
                          ? 'text-rose-900'
                          : filled
                            ? 'text-slate-900'
                            : 'text-slate-600'
                      }`}
                      title={isInvalid ? invalidMsg : r.studentName}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="truncate">{r.studentName}</span>
                        {isInvalid && (
                          <span className="shrink-0 inline-block px-1 py-0.2 rounded bg-rose-600 text-white text-[8px] font-extrabold tracking-wide leading-tight">
                            INVALID
                          </span>
                        )}
                      </div>
                      {isInvalid ? (
                        <div className="text-[8.5px] font-semibold text-rose-700 leading-tight mt-0.5">
                          Tidak ada di database · silahkan update database
                        </div>
                      ) : (
                        !filled && (
                          <div className="text-[8.5px] font-medium text-amber-700 print:hidden">
                            Belum diisi
                          </div>
                        )
                      )}
                    </td>
                    <td className="border border-slate-200 px-1 py-0.5 text-center font-mono leading-tight tabular-nums">
                      <div className="text-[9.5px] text-slate-800">{r.nisn || '-'}</div>
                      <div className="text-[8.5px] text-slate-500">{r.nipd || '-'}</div>
                    </td>
                    {enabledSubjects.map((s) => {
                      const found = findSubjectEntry(r.rapor?.subjects, s.key, s.label);
                      const sc = found?.finalScore ?? null;
                      if (sc !== null && Number.isFinite(sc)) validScores.push(sc);
                      return (
                        <td
                          key={s.key}
                          className={`border border-slate-200 px-0.5 py-1 text-center tabular-nums font-medium ${
                            sc !== null && sc < 70
                              ? 'text-rose-700 font-bold bg-rose-50/50'
                              : ''
                          }`}
                        >
                          {sc !== null ? sc : ''}
                        </td>
                      );
                    })}
                    <td className="border border-slate-200 px-0.5 py-1 text-center tabular-nums">
                      {sakit}
                    </td>
                    <td className="border border-slate-200 px-0.5 py-1 text-center tabular-nums">
                      {izin}
                    </td>
                    <td className="border border-slate-200 px-0.5 py-1 text-center tabular-nums">
                      {alpa}
                    </td>
                    {enabledEkskuls.map((e) => {
                      const pred = findEkskulPredicate(
                        r.rapor?.extracurricularScores,
                        e.key,
                        e.label
                      );
                      return (
                        <td
                          key={e.key}
                          className={`border border-slate-200 px-0.5 py-1 text-center font-bold ${
                            pred === 'SB'
                              ? 'text-emerald-700'
                              : pred === 'B'
                                ? 'text-blue-700'
                                : pred === 'C'
                                  ? 'text-amber-700'
                                  : pred === 'K'
                                    ? 'text-rose-700'
                                    : ''
                          }`}
                        >
                          {pred}
                        </td>
                      );
                    })}
                    <td className="border border-slate-200 px-0.5 py-1 text-center font-extrabold tabular-nums text-[#1E3A6D] bg-blue-50/30">
                      {validScores.length > 0
                        ? (
                            validScores.reduce((a, b) => a + b, 0) / validScores.length
                          ).toFixed(1)
                        : ''}
                    </td>
                    <td className="border border-slate-200 px-0.5 py-0.5 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => openStudentModal(r)}
                        title={canEdit ? `Edit nilai ${r.studentName}` : `Lihat nilai ${r.studentName}`}
                        aria-label={canEdit ? `Edit nilai ${r.studentName}` : `Lihat nilai ${r.studentName}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[#D4DCD0] bg-white hover:bg-[#EAF1E8] text-[#1B3429] cursor-pointer"
                      >
                        {canEdit ? (
                          <Edit3 className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div
        className={`grid grid-cols-2 ${
          stats.invalidCount > 0 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        } gap-2.5 text-xs print:hidden`}
      >
        <div className="rounded-xl bg-white border border-[#D4DCD0] p-3">
          <div className="text-[11px] font-semibold text-[#52635A]">Total Siswa di Leger</div>
          <div className="text-xl font-extrabold text-[#1B3429] tabular-nums">
            {stats.totalStudents}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold text-emerald-800">Sudah Ada Nilai</div>
          <div className="text-xl font-extrabold text-emerald-700 tabular-nums">
            {stats.filledCount}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3">
          <div className="text-[11px] font-semibold text-amber-800">Belum Ada Nilai</div>
          <div className="text-xl font-extrabold text-amber-700 tabular-nums">
            {stats.emptyCount}
          </div>
        </div>
        {stats.invalidCount > 0 && (
          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'INVALID' ? 'ALL' : 'INVALID'))
            }
            className={`text-left rounded-xl border p-3 cursor-pointer transition-colors ${
              statusFilter === 'INVALID'
                ? 'bg-rose-600 border-rose-700 text-white'
                : 'bg-rose-50 border-rose-300 hover:bg-rose-100'
            }`}
          >
            <div
              className={`text-[11px] font-semibold ${
                statusFilter === 'INVALID' ? 'text-rose-100' : 'text-rose-800'
              }`}
            >
              Invalid (Update DB)
            </div>
            <div
              className={`text-xl font-extrabold tabular-nums ${
                statusFilter === 'INVALID' ? 'text-white' : 'text-rose-700'
              }`}
            >
              {stats.invalidCount}
            </div>
          </button>
        )}
        <div className="rounded-xl bg-blue-50/80 border border-blue-200 p-3">
          <div className="text-[11px] font-semibold text-blue-900">Kelas Terisi</div>
          <div className="text-xl font-extrabold text-[#2F5597] tabular-nums">
            {stats.classesFilled}{' '}
            <span className="text-sm font-bold text-blue-700/70">/ {stats.totalClasses}</span>
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-3.5 space-y-3 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-[#52635A] mb-1">
              Tahun Pelajaran
            </label>
            {addingYear ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="2027/2028"
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#2F5597] bg-white font-semibold tabular-nums"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const v = newYearInput.trim();
                      if (/^\d{4}\/\d{4}$/.test(v)) {
                        onAddAcademicYear(v);
                        setAddingYear(false);
                        setNewYearInput('');
                      } else {
                        setError('Format tahun pelajaran harus YYYY/YYYY, contoh: 2027/2028.');
                      }
                    } else if (e.key === 'Escape') {
                      setAddingYear(false);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = newYearInput.trim();
                    if (/^\d{4}\/\d{4}$/.test(v)) {
                      onAddAcademicYear(v);
                      setAddingYear(false);
                      setNewYearInput('');
                      setError(null);
                    } else {
                      setError('Format tahun pelajaran harus YYYY/YYYY, contoh: 2027/2028.');
                    }
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#1F6347] text-white font-bold cursor-pointer"
                  title="Simpan tahun pelajaran baru"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setAddingYear(false)}
                  className="min-h-[38px] px-1.5 rounded-xl border border-[#D4DCD0] bg-white text-slate-500 cursor-pointer"
                  title="Batal"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <select
                  value={academicYear}
                  onChange={(e) => onAcademicYearChange(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold tabular-nums"
                >
                  {availableAcademicYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewYearInput(getNextAcademicYear(availableAcademicYears, academicYear));
                      setAddingYear(true);
                    }}
                    title="Tambah Tahun Pelajaran Baru"
                    aria-label="Tambah Tahun Pelajaran Baru"
                    className="min-h-[38px] px-2.5 shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#EAF1E8] text-[#1F6347] font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52635A] mb-1">
              Semester
            </label>
            <select
              value={semester}
              onChange={(e) => onSemesterChange(e.target.value as SchoolSemester)}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52635A] mb-1">
              Pilih Kelas
            </label>
            <select
              value={isGuru && assignedClass ? assignedClass : selectedRombel}
              disabled={isGuru && Boolean(assignedClass)}
              onChange={(e) => setSelectedRombel(e.target.value)}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold disabled:bg-[#F3F5EF]"
            >
              {!isGuru && <option value="ALL">Semua Kelas ({rombels.length})</option>}
              {rombels.map((r) => (
                <option key={r} value={r}>
                  Kelas {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52635A] mb-1">
              Status Nilai
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'FILLED' | 'EMPTY' | 'INVALID')
              }
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold"
            >
              <option value="ALL">Semua Siswa</option>
              <option value="FILLED">Sudah Ada Nilai ({stats.filledCount})</option>
              <option value="EMPTY">Belum Ada Nilai ({stats.emptyCount})</option>
              {stats.invalidCount > 0 && (
                <option value="INVALID">Invalid / Belum di DB ({stats.invalidCount})</option>
              )}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#52635A] mb-1">
              Cari Siswa / NISN / NIS
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#52635A] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama / NISN / Kelas..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4EAE0]">
          <div className="flex flex-wrap items-center gap-2">
            {selectedRombel === 'ALL' && !isGuru && (
              <div className="inline-flex rounded-xl border border-[#D4DCD0] bg-white p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setLayoutMode('GROUPED')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    layoutMode === 'GROUPED'
                      ? 'bg-[#2F5597] text-white'
                      : 'text-[#52635A] hover:text-[#1B3429]'
                  }`}
                >
                  Per Kelas
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('FLAT')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    layoutMode === 'FLAT'
                      ? 'bg-[#2F5597] text-white'
                      : 'text-[#52635A] hover:text-[#1B3429]'
                  }`}
                >
                  Tabel Gabungan
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => void loadLeger()}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#32463B] hover:bg-[#EAF1E8] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Muat Ulang</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={exporting || rows.length === 0}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {selectedRombel === 'ALL'
                  ? 'Download Excel Semua Kelas'
                  : `Download Excel Kelas ${selectedRombel}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#EAF1E8] text-[#1B3429] text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Leger</span>
            </button>
            <button
              type="button"
              onClick={() => setAttendanceModalOpen(true)}
              disabled={rows.length === 0}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#1F6347]/40 bg-[#EAF3EC] hover:bg-[#DCEBDD] text-[#1B3429] text-xs font-bold cursor-pointer disabled:opacity-50"
              title="Buat daftar hadir pengambilan rapor siap cetak dengan kolom tanda tangan rapi"
            >
              <ClipboardCheck className="w-4 h-4 text-[#1F6347]" />
              <span>Daftar Hadir Rapor</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={onOpenImport}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Import Excel</span>
              </button>
            )}
            {canEdit && stats.filledCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  openBulkDeleteModal(
                    isGuru && assignedClass ? assignedClass : selectedRombel || 'ALL',
                    stats.filledCount
                  )
                }
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {!isGuru && selectedRombel === 'ALL'
                    ? 'Hapus Semua Leger'
                    : `Hapus Leger ${isGuru && assignedClass ? assignedClass : selectedRombel}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Print Heading & Compact Abbreviation Legend */}
      <div className="rounded-xl bg-[#F4F7FB] border border-[#D4DCE8] px-3 py-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2 text-[11px] text-slate-800">
        <div>
          <div className="font-extrabold text-xs sm:text-sm text-[#1E3A6D] uppercase tracking-tight">
            LEGER NILAI RAPOR SISWA TAHUN PELAJARAN {academicYear} {semester.toUpperCase()}
          </div>
          <div className="text-[11px] text-slate-600">
            SEKOLAH: <span className="font-bold text-slate-900">{schoolName || 'SD NEGERI'}</span> · KELAS:{' '}
            <span className="font-bold text-slate-900">
              {isGuru && assignedClass
                ? assignedClass
                : selectedRombel === 'ALL'
                  ? 'SEMUA KELAS'
                  : selectedRombel}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600">
          <span>
            <strong className="text-[#1E3A6D]">Absen:</strong> S=Sakit, I=Izin, A=Alpa
          </span>
          {enabledEkskuls.length > 0 && (
            <span>
              <strong className="text-[#1E3A6D]">Ekskul:</strong>{' '}
              {enabledEkskuls.map((e) => `${getEkskulShortCode(e.key, e.label)}=${e.label}`).join(', ')}
            </span>
          )}
          <span className="text-slate-500">
            (SB=Sangat Baik · B=Baik · C=Cukup · K=Kurang)
          </span>
        </div>
      </div>

      {/* Leger Table(s) */}
      {loading ? (
        <div className="rounded-2xl bg-white border border-[#D4DCD0] p-10 flex items-center justify-center gap-2 text-xs text-[#52635A]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat leger nilai semua kelas...</span>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#D4DCD0] p-10 text-center space-y-2">
          <Table2 className="w-9 h-9 text-[#9EB0A2] mx-auto" />
          <p className="text-sm font-bold text-[#1B3429]">
            Tidak ada data leger yang cocok
          </p>
          <p className="text-xs text-[#52635A]">
            {rows.length === 0
              ? 'Belum ada siswa aktif di database.'
              : 'Ubah filter kelas, status nilai, atau kata kunci pencarian.'}
          </p>
          {canEdit && stats.filledCount === 0 && (
            <button
              type="button"
              onClick={onOpenImport}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F5597] text-white text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Import File Leger Sekarang</span>
            </button>
          )}
        </div>
      ) : selectedRombel === 'ALL' && !isGuru && layoutMode === 'GROUPED' ? (
        <div className="space-y-4">
          {groupedByClass.map(([rombelName, groupRows]) =>
            renderLegerTable(groupRows, false, rombelName)
          )}
        </div>
      ) : (
        renderLegerTable(filteredRows, selectedRombel === 'ALL' && !isGuru)
      )}

      {/* Modal Edit / Detail Leger Siswa */}
      <ModalShell
        isOpen={Boolean(editingRow)}
        onClose={() => {
          if (!saving && !deletingInvalid) {
            setConfirmDeleteInvalid(false);
            setEditingRow(null);
          }
        }}
        title={
          editingRow
            ? `${editingRow.validationStatus === 'INVALID' || editingRow.isUnmatched ? '[INVALID] ' : ''}Nilai Rapor: ${editingRow.studentName}`
            : 'Nilai Rapor'
        }
        subtitle={
          editingRow
            ? `Kelas ${editingRow.rombel} · NISN: ${editingRow.nisn || '-'} · NIS: ${editingRow.nipd || '-'} · TA ${academicYear} ${semester}`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {editingRow && (
          <form onSubmit={handleSaveStudent} className="space-y-4 text-xs">
            {(editingRow.validationStatus === 'INVALID' || editingRow.isUnmatched) && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div className="space-y-0.5">
                  <div className="font-extrabold">Status: INVALID (Belum Tersambung ke Database Siswa)</div>
                  <div className="font-medium">
                    {editingRow.validationMessage ||
                      `Nama ${editingRow.studentName} tidak ada dalam database, silahkan update database.`}
                  </div>
                  <div className="text-[11px] text-rose-700">
                    Setelah siswa ditambahkan atau diperbaiki di menu Data Induk Siswa, nilai ini akan otomatis tersinkronisasi.
                  </div>
                </div>
              </div>
            )}
            <div>
              <h3 className="font-extrabold text-[#1B3429] mb-2">
                Nilai Mata Pelajaran ({config.minScore}–{config.maxScore})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {enabledSubjects.map((s) => (
                  <div key={s.key} className="rounded-xl border border-[#D4DCD0] bg-white p-2">
                    <label
                      className="block text-[10px] font-extrabold text-[#2F5597] truncate"
                      title={s.label}
                    >
                      {s.code}
                    </label>
                    <div className="text-[9px] text-[#52635A] truncate mb-1">{s.label}</div>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={!canEdit}
                      value={scoreDraft[s.key] ?? ''}
                      onChange={(e) =>
                        setScoreDraft((prev) => ({ ...prev, [s.key]: e.target.value }))
                      }
                      placeholder="-"
                      className="w-full px-2 py-1 rounded-lg border border-[#D4DCD0] text-center font-bold tabular-nums disabled:bg-slate-50"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="font-extrabold text-[#1B3429] mb-2">Ketidakhadiran (Hari)</h3>
                <div className="grid grid-cols-3 gap-2">
                  {(['sakit', 'izin', 'alpa'] as const).map((f) => (
                    <div key={f} className="rounded-xl border border-[#D4DCD0] bg-white p-2">
                      <label className="block text-[10px] font-bold text-[#52635A] capitalize mb-1">
                        {f}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={attDraft[f]}
                        onChange={(e) =>
                          setAttDraft((prev) => ({ ...prev, [f]: e.target.value }))
                        }
                        placeholder="0"
                        className="w-full px-2 py-1 rounded-lg border border-[#D4DCD0] text-center font-bold tabular-nums disabled:bg-slate-50"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-extrabold text-[#1B3429] mb-2">Status Kenaikan / Kelulusan</h3>
                <select
                  disabled={!canEdit}
                  value={promotionStatus}
                  onChange={(e) =>
                    setPromotionStatus(e.target.value as RaporPromotionStatus)
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold disabled:bg-slate-50"
                >
                  {(Object.keys(PROMOTION_LABELS) as RaporPromotionStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {PROMOTION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <h3 className="font-extrabold text-[#1B3429] mb-2">Ekstra Kurikuler</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {enabledEkskuls.map((ek) => (
                  <div key={ek.key} className="rounded-xl border border-[#D4DCD0] bg-white p-2">
                    <label className="block text-[10px] font-bold text-[#52635A] truncate mb-1">
                      {ek.label}
                    </label>
                    <select
                      disabled={!canEdit}
                      value={ekskulDraft[ek.key] ?? ''}
                      onChange={(e) =>
                        setEkskulDraft((prev) => ({ ...prev, [ek.key]: e.target.value }))
                      }
                      className="w-full px-1.5 py-1 rounded-lg border border-[#D4DCD0] text-xs font-bold disabled:bg-slate-50"
                    >
                      {EKSKUL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                  Catatan Kokurikuler
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={kokurikulerNote}
                  onChange={(e) => setKokurikulerNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                  Catatan Wali Kelas
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={homeroomNote}
                  onChange={(e) => setHomeroomNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4EAE0]">
              <div>
                {canEdit &&
                  (editingRow.rapor !== null ||
                    editingRow.validationStatus === 'INVALID' ||
                    editingRow.isUnmatched) &&
                  (confirmDeleteInvalid ? (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-rose-700">
                        Hapus nilai leger siswa ini?
                      </span>
                      <button
                        type="button"
                        disabled={deletingInvalid}
                        onClick={() => void handleDeleteInvalidRow()}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {deletingInvalid ? 'Menghapus...' : 'Ya, Hapus'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingInvalid}
                        onClick={() => setConfirmDeleteInvalid(false)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D4DCD0] bg-white font-bold text-slate-600 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteInvalid(true)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {editingRow.validationStatus === 'INVALID' || editingRow.isUnmatched
                          ? 'Hapus Baris Invalid'
                          : 'Hapus Nilai Leger'}
                      </span>
                    </button>
                  ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={saving || deletingInvalid}
                  onClick={() => {
                    setConfirmDeleteInvalid(false);
                    setEditingRow(null);
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] cursor-pointer"
                >
                  Tutup
                </button>
              {canEdit && (
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Simpan Perubahan</span>
                </button>
              )}
              </div>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Konfirmasi Hapus Leger (1 Kelas / Semua Kelas) */}
      <ModalShell
        isOpen={Boolean(bulkDeleteTarget)}
        onClose={() => !bulkDeleting && setBulkDeleteTarget(null)}
        title={
          bulkDeleteTarget?.rombel === 'ALL'
            ? 'Hapus Semua Leger Nilai'
            : `Hapus Leger Kelas ${bulkDeleteTarget?.rombel || ''}`
        }
        subtitle={`TA ${academicYear} · Semester ${semester}`}
        maxWidthClass="max-w-md"
      >
        {bulkDeleteTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-1 text-rose-900">
              <div className="font-extrabold">
                {bulkDeleteTarget.rombel === 'ALL'
                  ? `Seluruh nilai leger (${bulkDeleteTarget.filledCount} siswa) di semua kelas TA ${academicYear} ${semester} akan dihapus.`
                  : `Seluruh nilai leger (${bulkDeleteTarget.filledCount} siswa) untuk Kelas ${bulkDeleteTarget.rombel} TA ${academicYear} ${semester} akan dihapus.`}
              </div>
              <div className="text-[11px] text-rose-700">
                Data Induk Siswa dan data absensi harian <strong>tidak</strong> akan terhapus. Leger tahun pelajaran lain juga tetap aman.
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-xl border border-[#D4DCD0] bg-[#FAFBF8] p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkIncludeHistory}
                onChange={(e) => setBulkIncludeHistory(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-[#32463B]">
                Ikut hapus catatan <strong>Riwayat Import</strong> untuk{' '}
                {bulkDeleteTarget.rombel === 'ALL'
                  ? `semua kelas TA ${academicYear} ${semester}`
                  : `Kelas ${bulkDeleteTarget.rombel} TA ${academicYear} ${semester}`}
                .
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-xl border border-rose-200 bg-white p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkConfirmChecked}
                onChange={(e) => setBulkConfirmChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span className="font-bold text-rose-800">
                Saya yakin ingin menghapus data leger ini.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4EAE0]">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setBulkDeleteTarget(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-bold text-[#52635A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={bulkDeleting || !bulkConfirmChecked}
                onClick={() => void handleConfirmBulkDelete()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {bulkDeleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>
                  {bulkDeleteTarget.rombel === 'ALL'
                    ? 'Ya, Hapus Semua Leger'
                    : `Ya, Hapus Kelas ${bulkDeleteTarget.rombel}`}
                </span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <RaporAttendanceSheetModal
        isOpen={attendanceModalOpen}
        onClose={() => setAttendanceModalOpen(false)}
        academicYear={academicYear}
        semester={semester}
        schoolName={schoolName}
        defaultRombel={isGuru && assignedClass ? assignedClass : selectedRombel || 'ALL'}
        rombels={rombels}
        rows={rows}
        isGuru={isGuru}
        assignedClass={assignedClass}
      />
    </div>
  );
};
