import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  FileWarning,
  History,
  Info,
  Layers,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  UserX,
  Wrench,
  X,
} from 'lucide-react';
import {
  deriveEntryClassCode,
  isValidNipdAcademicYearPrefix,
  parseAcademicYearCode,
  type IdentifierConflictResult,
  type NipdEntryMode,
  type NipdStudentValidationRow,
  type NipdValidationReport,
  type NipdValidationStatus,
} from '../types/nipdValidation';
import {
  checkIdentifiers,
  fetchValidationReport,
  generateBatchNipd,
  generateSingleNipd,
  previewStandardNipd,
  repairNipdIssue,
  runValidationScan,
  type StandardNipdPreviewResponse,
} from '../lib/nipdValidationApi';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { AppGuideContent } from './AppGuidePanel';
import { ModalShell } from './ModalShell';
import { NipdValidasiIcon, TanpaNipdIcon } from './MenuIcons';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface NipdValidationPageProps {
  academicYear?: string;
  schoolName?: string;
  initialTab?: MainTab;
  onBack: () => void;
  onNavigateStudents?: () => void;
  onNavigateMutations?: () => void;
  onNavigateLetters?: () => void;
}

type MainTab = 'VALIDASI' | 'TANPA_NIPD' | 'LEDGER_AUDIT' | 'PANDUAN';
type StatusFilter = 'SEMUA' | NipdValidationStatus | 'NIPD_GANDA';
type GeneratorTab = 'SISWA_BARU' | 'SISWA_PINDAHAN' | 'MASSAL';
type RepairMode = 'AUTO_NEW_NIPD' | 'MANUAL_NIPD' | 'UPDATE_NISN';

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function StatusBadge({ status }: { status: NipdValidationStatus }) {
  if (status === 'INVALID') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700">
        <ShieldAlert className="w-3 h-3 shrink-0" />
        INVALID
      </span>
    );
  }
  if (status === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        WARNING
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      VALID
    </span>
  );
}

export const NipdValidationPage: React.FC<NipdValidationPageProps> = ({
  academicYear = '',
  schoolName = '',
  initialTab = 'VALIDASI',
  onBack,
  onNavigateStudents,
  onNavigateMutations,
  onNavigateLetters,
}) => {
  const [report, setReport] = useState<NipdValidationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>(initialTab);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('SEMUA');
  const [searchQuery, setSearchQuery] = useState('');

  // Tanpa NIPD dedicated workspace states
  const [noNipdStatusFilter, setNoNipdStatusFilter] = useState<'AKTIF' | 'NON_AKTIF' | 'SEMUA'>('AKTIF');
  const [noNipdCategoryFilter, setNoNipdCategoryFilter] = useState<
    'SEMUA' | 'KOSONG' | 'FORMAT_TAHUN' | 'GANDA'
  >('SEMUA');
  const [noNipdRombelFilter, setNoNipdRombelFilter] = useState('ALL');
  const [noNipdSearch, setNoNipdSearch] = useState('');
  const [noNipdDefaultYearCode, setNoNipdDefaultYearCode] = useState(() =>
    parseAcademicYearCode(academicYear)
  );
  const [noNipdOverrides, setNoNipdOverrides] = useState<
    Record<string, { yearCode?: string; classCode?: string }>
  >({});
  const [selectedNoNipdIds, setSelectedNoNipdIds] = useState<Set<string>>(() => new Set());
  const [issuingStudentId, setIssuingStudentId] = useState<string | null>(null);
  const [issuingSelected, setIssuingSelected] = useState(false);

  // Detail modal
  const [detailRow, setDetailRow] = useState<NipdStudentValidationRow | null>(null);

  // Repair modal
  const [repairRow, setRepairRow] = useState<NipdStudentValidationRow | null>(null);
  const [repairMode, setRepairMode] = useState<RepairMode>('AUTO_NEW_NIPD');
  const [repairManualNipd, setRepairManualNipd] = useState('');
  const [repairNewNisn, setRepairNewNisn] = useState('');
  const [repairYearCode, setRepairYearCode] = useState('');
  const [repairClassCode, setRepairClassCode] = useState('');
  const [repairReason, setRepairReason] = useState('');
  const [repairPreview, setRepairPreview] =
    useState<StandardNipdPreviewResponse | null>(null);
  const [repairing, setRepairing] = useState(false);

  // Generator modal
  const [genOpen, setGenOpen] = useState(false);
  const [genTab, setGenTab] = useState<GeneratorTab>('SISWA_BARU');
  const [genNama, setGenNama] = useState('');
  const [genNisn, setGenNisn] = useState('');
  const [genJk, setGenJk] = useState('');
  const [genTempatLahir, setGenTempatLahir] = useState('');
  const [genTanggalLahir, setGenTanggalLahir] = useState('');
  const [genTargetClass, setGenTargetClass] = useState('Kelas 1');
  const [genAcademicYear, setGenAcademicYear] = useState(academicYear);
  const [genEntryDate, setGenEntryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [genYearCode, setGenYearCode] = useState(() =>
    parseAcademicYearCode(academicYear)
  );
  const [genClassCode, setGenClassCode] = useState('01');
  const [genOriginSchool, setGenOriginSchool] = useState('');
  const [genParentName, setGenParentName] = useState('');
  const [genAlamat, setGenAlamat] = useState('');
  const [genPreview, setGenPreview] = useState<StandardNipdPreviewResponse | null>(null);
  const [genPreviewLoading, setGenPreviewLoading] = useState(false);
  const [genConflict, setGenConflict] = useState<IdentifierConflictResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const loadReport = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const data = await fetchValidationReport();
      setReport(data);
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat laporan validasi NIPD.'
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void loadReport(false);
    return subscribeAppDataUpdated(() => void loadReport(true), {
      intervalMs: 25_000,
    });
  }, [loadReport]);

  useEffect(() => {
    if (academicYear && !genAcademicYear) {
      setGenAcademicYear(academicYear);
      setGenYearCode(parseAcademicYearCode(academicYear));
    }
  }, [academicYear, genAcademicYear]);

  useEffect(() => {
    if (report?.defaultYearCode && !noNipdDefaultYearCode) {
      setNoNipdDefaultYearCode(report.defaultYearCode);
    }
  }, [report?.defaultYearCode, noNipdDefaultYearCode]);

  const handleRunScan = async () => {
    setScanning(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const data = await runValidationScan();
      setReport(data);
      setSuccessMsg(
        `Pemeriksaan selesai: ${data.summary.validCount} VALID, ${data.summary.warningCount} WARNING, ${data.summary.invalidCount} INVALID.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memeriksa seluruh data siswa.'
      );
    } finally {
      setScanning(false);
    }
  };

  // Live NIPD preview inside generator modal
  useEffect(() => {
    if (!genOpen || genTab === 'MASSAL') return;
    let active = true;
    setGenPreviewLoading(true);
    const timer = window.setTimeout(() => {
      previewStandardNipd({
        academicYear: genAcademicYear || report?.defaultAcademicYear || '',
        yearCode: genYearCode,
        rombelOrClass: genTargetClass,
        classCode: genClassCode,
        entryDate: genEntryDate,
      })
        .then((res) => {
          if (active) setGenPreview(res);
        })
        .catch(() => {
          if (active) setGenPreview(null);
        })
        .finally(() => {
          if (active) setGenPreviewLoading(false);
        });
    }, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    genOpen,
    genTab,
    genAcademicYear,
    genYearCode,
    genTargetClass,
    genClassCode,
    genEntryDate,
    report?.defaultAcademicYear,
  ]);

  // Live NISN / identity conflict check inside generator modal
  useEffect(() => {
    if (!genOpen || genTab === 'MASSAL') {
      setGenConflict(null);
      return;
    }
    if (!genNisn.trim() && !(genNama.trim() && genTanggalLahir.trim())) {
      setGenConflict(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      checkIdentifiers({
        nisn: genNisn.trim(),
        nama: genNama.trim(),
        tanggalLahir: genTanggalLahir.trim(),
      })
        .then((res) => {
          if (active) setGenConflict(res);
        })
        .catch(() => {
          if (active) setGenConflict(null);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [genOpen, genTab, genNisn, genNama, genTanggalLahir]);

  // Live preview inside repair modal when AUTO_NEW_NIPD
  useEffect(() => {
    if (!repairRow || repairMode !== 'AUTO_NEW_NIPD') {
      setRepairPreview(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      previewStandardNipd({
        academicYear: report?.defaultAcademicYear || academicYear || '',
        yearCode: repairYearCode,
        classCode: repairClassCode,
        rombelOrClass: repairRow.rombelSaatIni,
      })
        .then((res) => {
          if (active) setRepairPreview(res);
        })
        .catch(() => {
          if (active) setRepairPreview(null);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    repairRow,
    repairMode,
    repairYearCode,
    repairClassCode,
    report?.defaultAcademicYear,
    academicYear,
  ]);

  const openGeneratorModal = (initialTab: GeneratorTab = 'SISWA_BARU') => {
    const defAcademic = academicYear || report?.defaultAcademicYear || '';
    setGenTab(initialTab);
    setGenNama('');
    setGenNisn('');
    setGenJk('');
    setGenTempatLahir('');
    setGenTanggalLahir('');
    setGenTargetClass('Kelas 1');
    setGenAcademicYear(defAcademic);
    setGenEntryDate(new Date().toISOString().slice(0, 10));
    setGenYearCode(parseAcademicYearCode(defAcademic));
    setGenClassCode('01');
    setGenOriginSchool('');
    setGenParentName('');
    setGenAlamat('');
    setGenConflict(null);
    setErrorMsg(null);
    setGenOpen(true);
  };

  const openRepairModal = (row: NipdStudentValidationRow) => {
    const hasNisnDup = row.issues.some((i) => i.category === 'NISN_GANDA');
    const hasNipdIssue = row.issues.some(
      (i) =>
        i.category === 'NIPD_GANDA' ||
        i.category === 'NIPD_KOSONG' ||
        i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
        i.category === 'NOMOR_URUT_BENTROK'
    );
    const defaultMode: RepairMode =
      !hasNipdIssue && hasNisnDup ? 'UPDATE_NISN' : 'AUTO_NEW_NIPD';

    setRepairRow(row);
    setRepairMode(defaultMode);
    setRepairManualNipd(row.nipd || '');
    setRepairNewNisn(row.nisn || '');
    setRepairYearCode(
      row.parsedNipd?.yearCode ||
        report?.defaultYearCode ||
        parseAcademicYearCode(academicYear)
    );
    setRepairClassCode(
      row.parsedNipd?.classCode || deriveEntryClassCode(row.rombelSaatIni)
    );
    setRepairReason('');
    setErrorMsg(null);
  };

  const handleSubmitGenerator = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (genTab === 'MASSAL') {
      setGenerating(true);
      try {
        const res = await generateBatchNipd({
          academicYear: genAcademicYear || report?.defaultAcademicYear || '',
          yearCode: genYearCode,
        });
        setGenOpen(false);
        setSuccessMsg(
          `Pembuatan NIPD massal selesai: ${res.generatedCount} siswa berhasil mendapat NIPD permanen${
            res.skippedCount > 0 ? `, ${res.skippedCount} dilewati` : ''
          }.`
        );
        await loadReport();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal membuat NIPD massal.'
        );
      } finally {
        setGenerating(false);
      }
      return;
    }

    const mode: NipdEntryMode =
      genTab === 'SISWA_PINDAHAN' ? 'SISWA_PINDAHAN' : 'SISWA_BARU';
    if (!genNama.trim()) {
      setErrorMsg('Nama lengkap siswa wajib diisi.');
      return;
    }
    if (!genNisn.trim()) {
      setErrorMsg('NISN wajib diisi untuk pengecekan pendaftaran siswa.');
      return;
    }
    if (mode === 'SISWA_PINDAHAN' && !genOriginSchool.trim()) {
      setErrorMsg('Nama sekolah asal wajib diisi untuk siswa pindahan.');
      return;
    }
    if (genPreview?.limitReached) {
      setErrorMsg(
        genPreview.warning ||
          'Nomor urut NIPD pada kombinasi ini sudah mencapai batas maksimal 999.'
      );
      return;
    }

    setGenerating(true);
    try {
      const res = await generateSingleNipd({
        mode,
        nama: genNama.trim(),
        nisn: genNisn.trim(),
        jk: genJk,
        tempatLahir: genTempatLahir.trim(),
        tanggalLahir: genTanggalLahir,
        targetClass: genTargetClass.trim(),
        originSchool: genOriginSchool.trim(),
        parentName: genParentName.trim(),
        alamat: genAlamat.trim(),
        academicYear: genAcademicYear.trim(),
        entryDate: genEntryDate,
        yearCode: genYearCode.trim(),
        classCode: genClassCode.trim(),
      });
      setGenOpen(false);
      setSuccessMsg(res.message);
      await loadReport();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan NIPD otomatis.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairRow) return;
    if (repairReason.trim().length < 5) {
      setErrorMsg('Alasan perbaikan wajib diisi minimal 5 karakter untuk catatan audit.');
      return;
    }
    if (repairMode === 'AUTO_NEW_NIPD' && repairPreview?.limitReached) {
      setErrorMsg(
        repairPreview.warning || 'Kapasitas nomor urut 999 untuk kombinasi ini sudah penuh.'
      );
      return;
    }

    setRepairing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await repairNipdIssue({
        studentId: repairRow.studentId,
        repairMode,
        reason: repairReason.trim(),
        newNipd: repairMode === 'MANUAL_NIPD' ? repairManualNipd.trim() : undefined,
        newNisn: repairMode === 'UPDATE_NISN' ? repairNewNisn.trim() : undefined,
        yearCode: repairMode === 'AUTO_NEW_NIPD' ? repairYearCode.trim() : undefined,
        classCode: repairMode === 'AUTO_NEW_NIPD' ? repairClassCode.trim() : undefined,
      });
      setRepairRow(null);
      setSuccessMsg(
        `Perbaikan data "${res.student.nama}" berhasil disimpan & tercatat di log audit.`
      );
      await loadReport();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan perbaikan data siswa.'
      );
    } finally {
      setRepairing(false);
    }
  };

  const filteredRows = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.rows.filter((row) => {
      if (statusFilter === 'NIPD_GANDA') {
        const hasDup = row.issues.some(
          (i) => i.category === 'NIPD_GANDA' || i.category === 'NOMOR_URUT_BENTROK'
        );
        if (!hasDup) return false;
      } else if (statusFilter !== 'SEMUA' && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.nama.toLowerCase().includes(q) ||
        row.nisn.toLowerCase().includes(q) ||
        row.nipd.toLowerCase().includes(q) ||
        row.rombelSaatIni.toLowerCase().includes(q)
      );
    });
  }, [report, statusFilter, searchQuery]);

  const rowById = useMemo(() => {
    const map = new Map<string, NipdStudentValidationRow>();
    if (report) {
      for (const r of report.rows) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [report]);

  const allWithoutNipd = useMemo(() => {
    if (!report) return [];
    return report.rows.filter((r) => {
      if (!r.nipd.trim()) return true;
      return r.issues.some(
        (i) =>
          i.category === 'NIPD_KOSONG' ||
          i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
          i.category === 'NIPD_GANDA' ||
          i.category === 'NOMOR_URUT_BENTROK'
      );
    });
  }, [report]);

  const noNipdBreakdown = useMemo(() => {
    let emptyCount = 0;
    let invalidFormatCount = 0;
    let duplicateCount = 0;
    for (const r of allWithoutNipd) {
      if (!r.nipd.trim()) {
        emptyCount++;
      }
      if (r.issues.some((i) => i.category === 'FORMAT_NIPD_TIDAK_VALID')) {
        invalidFormatCount++;
      }
      if (
        r.issues.some(
          (i) => i.category === 'NIPD_GANDA' || i.category === 'NOMOR_URUT_BENTROK'
        )
      ) {
        duplicateCount++;
      }
    }
    return { emptyCount, invalidFormatCount, duplicateCount };
  }, [allWithoutNipd]);

  const activeWithoutNipd = useMemo(
    () => allWithoutNipd.filter((r) => r.statusMutasi === 'AKTIF'),
    [allWithoutNipd]
  );

  const nonActiveWithoutNipd = useMemo(
    () => allWithoutNipd.filter((r) => r.statusMutasi !== 'AKTIF'),
    [allWithoutNipd]
  );

  const noNipdRombelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allWithoutNipd) {
      set.add(r.rombelSaatIni || '(Tanpa Rombel)');
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allWithoutNipd]);

  const noNipdFilteredRows = useMemo(() => {
    const q = noNipdSearch.trim().toLowerCase();
    return allWithoutNipd.filter((row) => {
      if (noNipdStatusFilter === 'AKTIF' && row.statusMutasi !== 'AKTIF') {
        return false;
      }
      if (noNipdStatusFilter === 'NON_AKTIF' && row.statusMutasi === 'AKTIF') {
        return false;
      }
      if (noNipdCategoryFilter === 'KOSONG' && row.nipd.trim()) {
        return false;
      }
      if (
        noNipdCategoryFilter === 'FORMAT_TAHUN' &&
        !row.issues.some((i) => i.category === 'FORMAT_NIPD_TIDAK_VALID')
      ) {
        return false;
      }
      if (
        noNipdCategoryFilter === 'GANDA' &&
        !row.issues.some(
          (i) => i.category === 'NIPD_GANDA' || i.category === 'NOMOR_URUT_BENTROK'
        )
      ) {
        return false;
      }
      if (
        noNipdRombelFilter !== 'ALL' &&
        (row.rombelSaatIni || '(Tanpa Rombel)') !== noNipdRombelFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.nama.toLowerCase().includes(q) ||
        row.nisn.toLowerCase().includes(q) ||
        row.nipd.toLowerCase().includes(q) ||
        row.rombelSaatIni.toLowerCase().includes(q)
      );
    });
  }, [
    allWithoutNipd,
    noNipdStatusFilter,
    noNipdCategoryFilter,
    noNipdRombelFilter,
    noNipdSearch,
  ]);

  const predictedNipdByStudentId = useMemo(() => {
    const map = new Map<
      string,
      {
        yearCode: string;
        classCode: string;
        predictedNipd: string;
        limitReached: boolean;
        invalidYearCode: boolean;
      }
    >();
    if (!report) return map;

    const comboHighest = new Map<string, number>();
    for (const stat of report.comboStats) {
      if (isValidNipdAcademicYearPrefix(stat.yearCode)) {
        comboHighest.set(stat.comboKey, stat.highestSequence);
      }
    }
    for (const r of report.rows) {
      if (r.parsedNipd?.valid) {
        const key = `${r.parsedNipd.yearCode}-${r.parsedNipd.classCode}`;
        const prev = comboHighest.get(key) || 0;
        if (r.parsedNipd.sequenceNumber > prev) {
          comboHighest.set(key, r.parsedNipd.sequenceNumber);
        }
      }
    }
    for (const entry of report.ledger) {
      if (
        isValidNipdAcademicYearPrefix(entry.yearCode) &&
        entry.sequenceNumber > 0
      ) {
        const key = `${entry.yearCode}-${entry.classCode}`;
        const prev = comboHighest.get(key) || 0;
        if (entry.sequenceNumber > prev) {
          comboHighest.set(key, entry.sequenceNumber);
        }
      }
    }

    const fallbackYear =
      noNipdDefaultYearCode.replace(/\D/g, '').slice(0, 4) ||
      report.defaultYearCode ||
      parseAcademicYearCode(academicYear);
    const baseYear = fallbackYear.padStart(4, '0').slice(0, 4);

    for (const row of noNipdFilteredRows) {
      const ov = noNipdOverrides[row.studentId];
      const rawYear = (ov?.yearCode ?? baseYear).replace(/\D/g, '').slice(0, 4);
      const yc = (rawYear || baseYear).padStart(4, '0').slice(0, 4);
      const fallbackClass = deriveEntryClassCode(row.rombelSaatIni);
      const rawClass = (ov?.classCode ?? fallbackClass).replace(/\D/g, '').slice(0, 2);
      const cc = (rawClass || fallbackClass).padStart(2, '0').slice(0, 2);
      const invalidYearCode = !isValidNipdAcademicYearPrefix(yc);
      const comboKey = `${yc}-${cc}`;
      let nextSeq = (comboHighest.get(comboKey) || 0) + 1;
      const limitReached = nextSeq > 999;
      if (!limitReached && !invalidYearCode) {
        comboHighest.set(comboKey, nextSeq);
      }
      if (invalidYearCode) {
        nextSeq = 1;
      }
      map.set(row.studentId, {
        yearCode: yc,
        classCode: cc,
        predictedNipd: invalidYearCode
          ? 'KODE TA INVALID'
          : limitReached
            ? 'PENUH (999)'
            : `${yc}-${cc}-${String(nextSeq).padStart(3, '0')}`,
        limitReached,
        invalidYearCode,
      });
    }

    return map;
  }, [report, noNipdFilteredRows, noNipdOverrides, noNipdDefaultYearCode, academicYear]);

  const handleToggleSelectNoNipd = (studentId: string) => {
    setSelectedNoNipdIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleToggleSelectAllFilteredNoNipd = () => {
    const activeIds = noNipdFilteredRows
      .filter((r) => r.statusMutasi === 'AKTIF')
      .map((r) => r.studentId);
    if (activeIds.length === 0) return;
    const allSelected = activeIds.every((id) => selectedNoNipdIds.has(id));
    setSelectedNoNipdIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of activeIds) next.delete(id);
      } else {
        for (const id of activeIds) next.add(id);
      }
      return next;
    });
  };

  const handleIssueSingleExistingNipd = async (row: NipdStudentValidationRow) => {
    const predicted = predictedNipdByStudentId.get(row.studentId);
    if (predicted?.invalidYearCode) {
      setErrorMsg(
        `Kode tahun "${predicted.yearCode}" bukan kode tahun ajaran yang valid. Gunakan 4 digit tahun ajaran seperti 2122, 2223, ..., 2627.`
      );
      return;
    }
    if (predicted?.limitReached) {
      setErrorMsg(
        `Nomor urut NIPD untuk kombinasi ${predicted.yearCode}-${predicted.classCode} sudah mencapai batas 999.`
      );
      return;
    }
    setIssuingStudentId(row.studentId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await generateSingleNipd({
        mode: 'LENGKAPI_EKSISTING',
        studentId: row.studentId,
        targetClass: row.rombelSaatIni,
        academicYear: report?.defaultAcademicYear || academicYear,
        yearCode: predicted?.yearCode,
        classCode: predicted?.classCode,
      });
      setSelectedNoNipdIds((prev) => {
        const next = new Set(prev);
        next.delete(row.studentId);
        return next;
      });
      setSuccessMsg(res.message);
      await loadReport(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Gagal membuat NIPD untuk ${row.nama}.`
      );
    } finally {
      setIssuingStudentId(null);
    }
  };

  const handleIssueBatchFromNoNipd = async (ids?: string[]) => {
    const cleanYear = noNipdDefaultYearCode.replace(/\D/g, '').slice(0, 4);
    if (cleanYear && !isValidNipdAcademicYearPrefix(cleanYear)) {
      setErrorMsg(
        `Kode tahun default "${cleanYear}" tidak valid. Gunakan 4 digit awalan tahun ajaran (contoh: 2526, 2627).`
      );
      return;
    }
    if (ids && ids.length === 0) {
      setErrorMsg('Pilih minimal satu siswa aktif terlebih dahulu.');
      return;
    }
    if (!ids && activeWithoutNipd.length === 0) {
      setErrorMsg('Tidak ada siswa aktif dengan NIPD kosong, invalid, atau ganda.');
      return;
    }
    setIssuingSelected(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await generateBatchNipd({
        academicYear: report?.defaultAcademicYear || academicYear,
        yearCode: cleanYear.length === 4 ? cleanYear : report?.defaultYearCode,
        studentIds: ids && ids.length > 0 ? ids : undefined,
      });
      setSelectedNoNipdIds((prev) => {
        const next = new Set(prev);
        for (const g of res.generated) next.delete(g.studentId);
        return next;
      });
      setSuccessMsg(
        `Berhasil menertibkan ${res.generatedCount} NIPD baru secara otomatis${
          res.skippedCount > 0 ? `, ${res.skippedCount} dilewati` : ''
        }.`
      );
      await loadReport(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menerbitkan NIPD secara massal.'
      );
    } finally {
      setIssuingSelected(false);
    }
  };

  const handleDownloadNoNipdExcel = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    downloadWorkbookXlsx({
      filename: `siswa-tanpa-nipd-bermasalah-${todayIso}.xlsx`,
      sheets: [
        {
          name: 'Tanpa NIPD & Invalid',
          title: 'DAFTAR SISWA TANPA NIPD / NIPD INVALID / NIPD GANDA',
          subtitle: `${schoolName || 'Sekolah'} · TA ${report?.defaultAcademicYear || academicYear || '-'} · ${noNipdFilteredRows.length} siswa`,
          headers: [
            'No',
            'Nama Siswa',
            'NISN',
            'NIPD Saat Ini',
            'Kendala NIPD',
            'Rombel / Kelas',
            'Status Mutasi',
            'Kode Tahun (TTTT)',
            'Kode Kelas (KK)',
            'Pratinjau NIPD Baru',
          ],
          rows: noNipdFilteredRows.map((row, idx) => {
            const pred = predictedNipdByStudentId.get(row.studentId);
            const issueText =
              row.issues
                .filter(
                  (i) =>
                    i.category === 'NIPD_KOSONG' ||
                    i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
                    i.category === 'NIPD_GANDA' ||
                    i.category === 'NOMOR_URUT_BENTROK'
                )
                .map((i) => i.title)
                .join(', ') || 'Tidak Punya NIPD';
            return [
              idx + 1,
              row.nama,
              row.nisn || '-',
              row.nipd || 'KOSONG',
              issueText,
              row.rombelSaatIni || '-',
              row.statusMutasi,
              pred?.yearCode || '-',
              pred?.classCode || '-',
              pred?.predictedNipd || '-',
            ];
          }),
        },
      ],
    });
    setSuccessMsg(`Daftar ${noNipdFilteredRows.length} siswa tanpa/bermasalah NIPD berhasil diunduh (.xlsx).`);
  };

  const handleShareNoNipdWa = () => {
    const sampleLines = noNipdFilteredRows.slice(0, 15).map((row, idx) => {
      const pred = predictedNipdByStudentId.get(row.studentId);
      const issueTitle =
        row.issues.find(
          (i) =>
            i.category === 'NIPD_KOSONG' ||
            i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
            i.category === 'NIPD_GANDA'
        )?.title || 'Tanpa NIPD';
      return `${idx + 1}. ${row.nama} (${row.rombelSaatIni || '-'}) | NIPD: ${row.nipd || 'KOSONG'} [${issueTitle}] -> Baru: ${pred?.predictedNipd || '-'}`;
    });
    const message = formatWhatsAppReport({
      title: 'DAFTAR SISWA TANPA NIPD, INVALID & GANDA',
      schoolName,
      subtitle: `TA ${report?.defaultAcademicYear || academicYear || '-'} · Total: ${allWithoutNipd.length} (Aktif: ${activeWithoutNipd.length})`,
      lines: [
        `Kosong: ${noNipdBreakdown.emptyCount} | Non-TA/Format Invalid: ${noNipdBreakdown.invalidFormatCount} | Ganda: ${noNipdBreakdown.duplicateCount}`,
        sampleLines.length > 0 ? '\n*Daftar Siswa:*' : 'Semua siswa memiliki NIPD valid dan tunggal.',
        ...sampleLines,
        noNipdFilteredRows.length > 15
          ? `... dan ${noNipdFilteredRows.length - 15} siswa lainnya.`
          : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });
    setSharePayload({
      title: 'Bagikan Daftar Tanpa & Penertiban NIPD ke WhatsApp',
      subtitle: `${noNipdFilteredRows.length} siswa sesuai filter`,
      message,
      downloadFilename: `siswa-tanpa-nipd-${new Date().toISOString().slice(0, 10)}`,
    });
  };

  const handleDownloadExcel = () => {
    if (!report) {
      setErrorMsg('Data validasi NIPD belum tersedia untuk diunduh.');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const dupRows: Array<Array<string | number>> = [
      ...report.duplicateNipdGroups.map((g) => [
        'NIPD Ganda',
        g.identifier,
        g.students.length,
        g.students
          .map((s) => `${s.nama}${s.rombelSaatIni ? ` (${s.rombelSaatIni})` : ''}`)
          .join(' dan '),
      ]),
      ...report.duplicateNisnGroups.map((g) => [
        'NISN Ganda',
        g.identifier,
        g.students.length,
        g.students
          .map((s) => `${s.nama}${s.rombelSaatIni ? ` (${s.rombelSaatIni})` : ''}`)
          .join(' dan '),
      ]),
    ];

    downloadWorkbookXlsx({
      filename: `validasi-nipd-siswa-${todayIso}.xlsx`,
      sheets: [
        {
          name: 'Ringkasan Validasi',
          title: 'REKAP VALIDASI NIPD & DATA PESERTA DIDIK',
          subtitle: `${schoolName || 'Sekolah'} · TA ${report.defaultAcademicYear || academicYear || '-'}`,
          headers: ['Indikator Validasi', 'Jumlah / Nilai'],
          rows: [
            ['Total Siswa', report.totalStudents],
            ['Siswa Aktif', report.activeStudents],
            ['VALID (Siap & Tunggal)', report.summary.validCount],
            ['WARNING (Perlu Pemeriksaan)', report.summary.warningCount],
            ['INVALID (Wajib Perbaikan)', report.summary.invalidCount],
            ['NIPD Ganda', report.summary.duplicateNipdCount],
            ['NISN Ganda', report.summary.duplicateNisnCount],
            ['Tanpa NIPD (Invalid)', report.summary.emptyNipdCount],
            ['Format NIPD Tidak Valid', report.summary.invalidFormatCount],
            ['Terakhir Diperiksa', formatDateTimeId(report.lastValidatedAt)],
          ],
        },
        {
          name: 'Hasil Validasi Siswa',
          title: 'HASIL PEMERIKSAAN NIPD PER SISWA',
          subtitle: `Filter aktif: ${statusFilter} · ${filteredRows.length} siswa`,
          headers: [
            'No',
            'Nama Siswa',
            'Rombel',
            'Status Mutasi',
            'NISN',
            'NIPD',
            'Status Validasi',
            'Temuan Pemeriksaan',
          ],
          rows: filteredRows.map((row, idx) => [
            idx + 1,
            row.nama,
            row.rombelSaatIni || '-',
            row.statusMutasi,
            row.nisn || '-',
            row.nipd || '-',
            row.status,
            row.issues.length > 0
              ? row.issues.map((i) => `${i.title}: ${i.description}`).join('; ')
              : 'Data valid & tidak ada duplikasi',
          ]),
        },
        {
          name: 'NIPD & NISN Ganda',
          title: 'DAFTAR IDENTITAS GANDA / KEMBAR',
          subtitle: `Total Kelompok Duplikat: ${dupRows.length}`,
          headers: ['Jenis Duplikasi', 'Nomor Kembar', 'Jumlah Siswa', 'Siswa Terkait'],
          rows:
            dupRows.length > 0
              ? dupRows
              : [['Tidak ada NIPD maupun NISN ganda', '-', 0, '-']],
        },
        {
          name: 'Log Audit NIPD',
          title: 'RIWAYAT AUDIT PENERBITAN & PERBAIKAN NIPD',
          headers: ['Waktu', 'Nama Siswa', 'NISN', 'NIPD Sebelumnya', 'NIPD Baru', 'Aksi', 'Alasan', 'Oleh'],
          rows: report.audits.map((a) => [
            formatDateTimeId(a.createdAt),
            a.studentName,
            a.nisn || '-',
            a.previousNipd || '-',
            a.newNipd || '-',
            a.action,
            a.reason,
            a.approvedBy,
          ]),
        },
      ],
    });
    setSuccessMsg('Laporan validasi NIPD berhasil diunduh (.xlsx).');
  };

  const handleShareWhatsApp = () => {
    if (!report) {
      setErrorMsg('Data validasi NIPD belum tersedia untuk dibagikan.');
      return;
    }
    const dupLines = report.duplicateNipdGroups.slice(0, 8).map((grp) => {
      const namesJoined = grp.students
        .map((st) => `${st.nama}${st.rombelSaatIni ? ` (${st.rombelSaatIni})` : ''}`)
        .join(' dan ');
      return `• NIPD ${grp.identifier}: ${namesJoined} punya NIPD sama`;
    });
    const invalidSample = report.rows
      .filter((r) => r.status === 'INVALID')
      .slice(0, 8)
      .map(
        (r, idx) =>
          `${idx + 1}. ${r.nama} (${r.rombelSaatIni || '-'}) | NIPD: ${r.nipd || 'KOSONG'} — ${r.issues[0]?.title || 'INVALID'}`
      );

    const message = formatWhatsAppReport({
      title: 'LAPORAN VALIDASI NIPD & DATA SISWA',
      schoolName,
      subtitle: `TA ${report.defaultAcademicYear || academicYear || '-'} · Total ${report.totalStudents} siswa`,
      lines: [
        `VALID: ${report.summary.validCount}`,
        `WARNING: ${report.summary.warningCount}`,
        `INVALID: ${report.summary.invalidCount}`,
        `Tanpa NIPD: ${report.summary.emptyNipdCount} | NIPD Ganda: ${report.summary.duplicateNipdCount} | NISN Ganda: ${report.summary.duplicateNisnCount}`,
        dupLines.length > 0 ? '\n*Daftar NIPD Ganda:*' : '',
        ...dupLines,
        invalidSample.length > 0 ? '\n*Prioritas Perbaikan (INVALID):*' : '',
        ...invalidSample,
        report.summary.invalidCount > 8
          ? `... dan ${report.summary.invalidCount - 8} data INVALID lainnya.`
          : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });

    setSharePayload({
      title: 'Bagikan Laporan Validasi NIPD ke WhatsApp',
      subtitle: `VALID: ${report.summary.validCount} · WARNING: ${report.summary.warningCount} · INVALID: ${report.summary.invalidCount}`,
      message,
      downloadFilename: `validasi-nipd-${new Date().toISOString().slice(0, 10)}`,
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Print Only */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h1 className="text-lg font-extrabold text-slate-900">
          {activeTab === 'TANPA_NIPD'
            ? 'DAFTAR SISWA BELUM MEMILIKI NIPD'
            : 'LAPORAN VALIDASI NIPD & DATA PESERTA DIDIK'}
        </h1>
        <p className="text-xs text-slate-700 mt-0.5">
          {schoolName || 'Sekolah'} • Tahun Pelajaran:{' '}
          {report?.defaultAcademicYear || academicYear || '-'} • Dicetak:{' '}
          {formatDateTimeId(new Date().toISOString())}
        </p>
        {report && (
          <p className="text-xs font-semibold text-slate-800 mt-1">
            Total Siswa: {report.totalStudents} | Tanpa NIPD: {allWithoutNipd.length} | VALID:{' '}
            {report.summary.validCount} | WARNING: {report.summary.warningCount} | INVALID:{' '}
            {report.summary.invalidCount}
          </p>
        )}
      </div>

      {/* Header Layar */}
      <div
        className={`print-hidden relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3 ${
          activeTab === 'TANPA_NIPD'
            ? 'bg-gradient-to-br from-[#FBBF24] via-[#EA580C] to-[#9A3412] border-[#FDE68A]/80 shadow-[0_10px_24px_-6px_rgba(154,52,18,0.42)]'
            : 'bg-gradient-to-br from-[#60A5FA] via-[#2563EB] to-[#1E3A8A] border-[#93C5FD]/80 shadow-[0_10px_24px_-6px_rgba(30,58,138,0.42)]'
        }`}
      >
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/92 hover:bg-white text-[#1E3A8A] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {activeTab === 'TANPA_NIPD' ? (
            <TanpaNipdIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          ) : (
            <NipdValidasiIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.35)] leading-tight truncate">
              {activeTab === 'TANPA_NIPD'
                ? 'Menu Tanpa NIPD & Penertiban NIPD'
                : 'NIPD & Validasi Data Siswa'}
            </h1>
            <p className="text-xs text-blue-50 mt-0.5 font-medium truncate">
              {activeTab === 'TANPA_NIPD'
                ? `Kosong: ${noNipdBreakdown.emptyCount} • Non-TA/Format Invalid: ${noNipdBreakdown.invalidFormatCount} • Ganda: ${noNipdBreakdown.duplicateCount}`
                : `Diperiksa: ${formatDateTimeId(report?.lastValidatedAt)}`}
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 w-full">
          {onNavigateStudents && (
            <button
              type="button"
              onClick={onNavigateStudents}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              Siswa
            </button>
          )}
          {onNavigateMutations && (
            <button
              type="button"
              onClick={onNavigateMutations}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              Mutasi
            </button>
          )}
          {onNavigateLetters && (
            <button
              type="button"
              onClick={onNavigateLetters}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              Surat
            </button>
          )}
          <button
            type="button"
            disabled={scanning || loading}
            onClick={handleRunScan}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 border border-white/25 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Proses...' : 'Periksa'}
          </button>
          <button
            type="button"
            onClick={() => openGeneratorModal('SISWA_BARU')}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-blue-50 px-2.5 text-xs font-bold text-[#1E3A8A] shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Buat NIPD
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={activeTab === 'TANPA_NIPD' ? handleDownloadNoNipdExcel : handleDownloadExcel}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-50 border border-white/30 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Unduh
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={activeTab === 'TANPA_NIPD' ? handleShareNoNipdWa : handleShareWhatsApp}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/90 hover:bg-emerald-600 disabled:opacity-50 border border-emerald-300/40 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            Kirim WA
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-2.5 text-xs font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            Cetak
          </button>
        </div>
      </div>

      {/* Notifikasi */}
      {successMsg && (
        <div
          role="status"
          className="print-hidden flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs sm:text-sm text-rose-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-700 hover:text-rose-900 cursor-pointer"
            aria-label="Tutup pesan error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Ringkasan Validasi Ala Dapodik */}
      {report && (
        <div className="print-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Siswa
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#17325C] tabular-nums">
              {report.totalStudents}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Aktif: {report.activeStudents}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              VALID
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800 tabular-nums">
              {report.summary.validCount}
            </p>
            <p className="text-[11px] text-emerald-700 mt-0.5">Siap & Tunggal</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              INVALID
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-800 tabular-nums">
              {report.summary.invalidCount}
            </p>
            <p className="text-[11px] text-rose-700 mt-0.5">Wajib Perbaikan</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              WARNING
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900 tabular-nums">
              {report.summary.warningCount}
            </p>
            <p className="text-[11px] text-amber-800 mt-0.5">Perlu Pemeriksaan</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ganda NIPD/NISN
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-700 tabular-nums">
              {report.summary.duplicateNipdCount + report.summary.duplicateNisnCount}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              NIPD: {report.summary.duplicateNipdCount} • NISN:{' '}
              {report.summary.duplicateNisnCount}
            </p>
          </div>
          <div
            className={`rounded-2xl border p-3.5 ${
              allWithoutNipd.length > 0
                ? 'border-rose-200 bg-rose-50/50'
                : 'border-slate-200 bg-white'
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bermasalah NIPD
            </p>
            <p
              className={`mt-1 text-2xl font-extrabold tabular-nums ${
                allWithoutNipd.length > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {allWithoutNipd.length}
            </p>
            {activeWithoutNipd.length > 0 ? (
              <button
                type="button"
                onClick={() => setActiveTab('TANPA_NIPD')}
                className="text-[11px] font-bold text-[#1D63D8] hover:underline mt-0.5 cursor-pointer"
              >
                Kelola Tanpa NIPD ({activeWithoutNipd.length})
              </button>
            ) : (
              <p className="text-[11px] text-emerald-700 mt-0.5">Semua Valid</p>
            )}
          </div>
        </div>
      )}

      {/* Tab Utama */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 p-2 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('VALIDASI')}
            className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'VALIDASI'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            Validasi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('TANPA_NIPD')}
            className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'TANPA_NIPD'
                ? 'bg-amber-600 text-white'
                : allWithoutNipd.length > 0
                  ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <UserX className="w-3.5 h-3.5 shrink-0" />
            Tanpa NIPD ({allWithoutNipd.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LEDGER_AUDIT')}
            className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'LEDGER_AUDIT'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            Buku Induk
          </button>
        </div>

        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setActiveTab('PANDUAN')}
            className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'PANDUAN'
                ? 'bg-[#1D63D8] text-white'
                : 'border border-blue-200 bg-blue-50 text-[#1D63D8] hover:bg-blue-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            Panduan Aplikasi
          </button>
        </div>
      </div>

      {activeTab === 'PANDUAN' ? (
        <AppGuideContent />
      ) : loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memeriksa data siswa dan validasi NIPD...
        </div>
      ) : !report ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-sm text-rose-700">
          Laporan validasi tidak dapat dimuat.
        </div>
      ) : activeTab === 'TANPA_NIPD' ? (
        <div className="space-y-4">
          {/* Ringkasan Khusus Tanpa NIPD, Non-Tahun Ajaran & Ganda */}
          <div className="print-hidden grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Total Perlu Penertiban
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums">
                {allWithoutNipd.length}
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Aktif: {activeWithoutNipd.length} • Non-Aktif: {nonActiveWithoutNipd.length}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                NIPD Kosong
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-800 tabular-nums">
                {noNipdBreakdown.emptyCount}
              </p>
              <p className="text-[11px] text-rose-700 mt-0.5">
                Belum punya nomor induk
              </p>
            </div>
            <div className="rounded-2xl border border-orange-200 bg-orange-50/75 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-800">
                Non-TA / Format Invalid
              </p>
              <p className="mt-1 text-2xl font-extrabold text-orange-900 tabular-nums">
                {noNipdBreakdown.invalidFormatCount}
              </p>
              <p className="text-[11px] text-orange-800 mt-0.5">
                Bukan awalan TA / bukan 9 digit
              </p>
            </div>
            <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                NIPD Ganda
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-900 tabular-nums">
                {noNipdBreakdown.duplicateCount}
              </p>
              <p className="text-[11px] text-rose-800 mt-0.5">
                Terpilih: {selectedNoNipdIds.size} siswa
              </p>
            </div>
          </div>

          {/* Kontrol Filter & Penerbitan Massal Tanpa NIPD */}
          <div className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-100">
              {(
                [
                  { id: 'SEMUA', label: 'Semua Bermasalah', count: allWithoutNipd.length },
                  { id: 'KOSONG', label: 'NIPD Kosong', count: noNipdBreakdown.emptyCount },
                  {
                    id: 'FORMAT_TAHUN',
                    label: 'Non-TA / Format Invalid',
                    count: noNipdBreakdown.invalidFormatCount,
                  },
                  { id: 'GANDA', label: 'NIPD Ganda', count: noNipdBreakdown.duplicateCount },
                ] as const
              ).map((cat) => {
                const active = noNipdCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNoNipdCategoryFilter(cat.id)}
                    className={`h-9 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#17325C] border-[#17325C] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label} ({cat.count})
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={noNipdSearch}
                  onChange={(e) => setNoNipdSearch(e.target.value)}
                  placeholder="Cari nama, NISN, NIPD, rombel..."
                  className="w-full h-10 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <select
                value={noNipdStatusFilter}
                onChange={(e) =>
                  setNoNipdStatusFilter(e.target.value as 'AKTIF' | 'NON_AKTIF' | 'SEMUA')
                }
                aria-label="Filter Status Mutasi"
                className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-700"
              >
                <option value="AKTIF">Siswa Aktif ({activeWithoutNipd.length})</option>
                <option value="NON_AKTIF">Non-Aktif / Keluar / Lulus ({nonActiveWithoutNipd.length})</option>
                <option value="SEMUA">Semua Status ({allWithoutNipd.length})</option>
              </select>

              <select
                value={noNipdRombelFilter}
                onChange={(e) => setNoNipdRombelFilter(e.target.value)}
                aria-label="Filter Rombel"
                className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-700"
              >
                <option value="ALL">Semua Rombel / Kelas</option>
                {noNipdRombelOptions.map((rb) => (
                  <option key={rb} value={rb}>
                    {rb}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="no-nipd-default-year"
                  className="text-xs font-bold text-slate-600 whitespace-nowrap"
                >
                  Tahun (TTTT):
                </label>
                <input
                  id="no-nipd-default-year"
                  type="text"
                  maxLength={4}
                  value={noNipdDefaultYearCode}
                  onChange={(e) =>
                    setNoNipdDefaultYearCode(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="2627"
                  className={`w-full h-10 rounded-xl border px-3 font-mono text-sm font-bold ${
                    noNipdDefaultYearCode.length === 4 &&
                    !isValidNipdAcademicYearPrefix(noNipdDefaultYearCode)
                      ? 'border-rose-400 bg-rose-50 text-rose-700'
                      : 'border-slate-300 bg-white text-[#17325C]'
                  }`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-600">
                Ubah <strong>TTTT</strong> (contoh: <span className="font-mono">2122</span>, <span className="font-mono">2627</span>) atau <strong>KK</strong> jika perlu sebelum klik <strong>Terbit NIPD</strong>. Untuk NIPD ganda, 1 siswa tertua dapat dipertahankan dan pasangannya diterbitkan nomor baru.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={issuingSelected || selectedNoNipdIds.size === 0}
                  onClick={() => handleIssueBatchFromNoNipd(Array.from(selectedNoNipdIds))}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 px-3.5 text-xs font-bold text-[#1D63D8] cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  Terbitkan Terpilih ({selectedNoNipdIds.size})
                </button>
                <button
                  type="button"
                  disabled={issuingSelected || activeWithoutNipd.length === 0}
                  onClick={() => handleIssueBatchFromNoNipd()}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {issuingSelected
                    ? 'Memproses...'
                    : `Terbitkan Semua Aktif (${activeWithoutNipd.length})`}
                </button>
              </div>
            </div>
          </div>

          {noNipdFilteredRows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-extrabold text-emerald-800">
                {allWithoutNipd.length === 0
                  ? 'Semua peserta didik memiliki NIPD 9 digit berawalan tahun ajaran yang valid & tunggal.'
                  : 'Tidak ada siswa bermasalah NIPD yang cocok dengan filter saat ini.'}
              </p>
              <p className="text-xs text-slate-500">
                Siswa tanpa NIPD, NIPD bukan awalan tahun ajaran, panjang selain 9 digit, dan NIPD ganda otomatis masuk ke menu ini.
              </p>
            </div>
          ) : (
            <>
              {/* Tabel Desktop & Print Tanpa NIPD */}
              <div className="hidden md:block print:block bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-3 py-3 w-10 print-hidden">
                          <input
                            type="checkbox"
                            aria-label="Pilih semua siswa aktif bermasalah NIPD"
                            checked={
                              noNipdFilteredRows.some((r) => r.statusMutasi === 'AKTIF') &&
                              noNipdFilteredRows
                                .filter((r) => r.statusMutasi === 'AKTIF')
                                .every((r) => selectedNoNipdIds.has(r.studentId))
                            }
                            onChange={handleToggleSelectAllFilteredNoNipd}
                            className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                          />
                        </th>
                        <th className="px-3 py-3">Nama Siswa</th>
                        <th className="px-3 py-3">Rombel / Status</th>
                        <th className="px-3 py-3">NISN</th>
                        <th className="px-3 py-3">NIPD Saat Ini &amp; Status</th>
                        <th className="px-3 py-3 print-hidden">Kode TTTT</th>
                        <th className="px-3 py-3 print-hidden">Kode KK</th>
                        <th className="px-3 py-3">Pratinjau NIPD Baru</th>
                        <th className="px-3 py-3 text-right print-hidden">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {noNipdFilteredRows.map((row) => {
                        const isAktif = row.statusMutasi === 'AKTIF';
                        const pred = predictedNipdByStudentId.get(row.studentId);
                        const ov = noNipdOverrides[row.studentId];
                        const yearVal = ov?.yearCode ?? (pred?.yearCode || '');
                        const classVal = ov?.classCode ?? (pred?.classCode || '');
                        const isBusy = issuingStudentId === row.studentId;
                        const nipdIssues = row.issues.filter(
                          (i) =>
                            i.category === 'NIPD_KOSONG' ||
                            i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
                            i.category === 'NIPD_GANDA' ||
                            i.category === 'NOMOR_URUT_BENTROK'
                        );
                        return (
                          <tr key={row.studentId} className="hover:bg-amber-50/40">
                            <td className="px-3 py-3 print-hidden">
                              <input
                                type="checkbox"
                                disabled={!isAktif}
                                checked={selectedNoNipdIds.has(row.studentId)}
                                onChange={() => handleToggleSelectNoNipd(row.studentId)}
                                aria-label={`Pilih ${row.nama}`}
                                className="w-4 h-4 rounded border-slate-300 text-amber-600 cursor-pointer disabled:opacity-40"
                              />
                            </td>
                            <td className="px-3 py-3 font-bold text-slate-900">
                              {row.nama}
                            </td>
                            <td className="px-3 py-3">
                              <span className="font-semibold text-[#17325C]">
                                {row.rombelSaatIni || '-'}
                              </span>
                              <span className="block text-[11px] text-slate-500">
                                {row.statusMutasi}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono text-xs text-slate-700">
                              {row.nisn || <span className="text-rose-600 font-sans font-semibold">Kosong</span>}
                            </td>
                            <td className="px-3 py-3 space-y-1">
                              <span className="inline-block font-mono text-xs font-bold text-rose-700">
                                {row.nipd || 'KOSONG'}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {nipdIssues.slice(0, 2).map((iss, idx) => (
                                  <span
                                    key={`${iss.category}-${idx}`}
                                    title={iss.description}
                                    className="inline-flex rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                                  >
                                    {iss.title}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-3 py-3 print-hidden">
                              <input
                                type="text"
                                maxLength={4}
                                value={yearVal}
                                onChange={(e) => {
                                  const v = e.target.value.replace(/\D/g, '');
                                  setNoNipdOverrides((prev) => ({
                                    ...prev,
                                    [row.studentId]: {
                                      ...prev[row.studentId],
                                      yearCode: v,
                                    },
                                  }));
                                }}
                                aria-label={`Kode tahun masuk untuk ${row.nama}`}
                                className={`w-20 rounded-lg border px-2 py-1 font-mono text-xs font-bold ${
                                  pred?.invalidYearCode
                                    ? 'border-rose-400 bg-rose-50 text-rose-700'
                                    : 'border-slate-300 bg-white text-slate-800'
                                }`}
                              />
                            </td>
                            <td className="px-3 py-3 print-hidden">
                              <input
                                type="text"
                                maxLength={2}
                                value={classVal}
                                onChange={(e) => {
                                  const v = e.target.value.replace(/\D/g, '');
                                  setNoNipdOverrides((prev) => ({
                                    ...prev,
                                    [row.studentId]: {
                                      ...prev[row.studentId],
                                      classCode: v,
                                    },
                                  }));
                                }}
                                aria-label={`Kode kelas awal untuk ${row.nama}`}
                                className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-800"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-block rounded-lg border px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums ${
                                  pred?.limitReached || pred?.invalidYearCode
                                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                                    : 'border-blue-200 bg-blue-50 text-[#17325C]'
                                }`}
                              >
                                {pred?.predictedNipd || '-'}
                              </span>
                            </td>
                            <td className="px-3 py-3 print-hidden">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    isBusy ||
                                    Boolean(pred?.limitReached) ||
                                    Boolean(pred?.invalidYearCode)
                                  }
                                  onClick={() => void handleIssueSingleExistingNipd(row)}
                                  className="h-9 inline-flex items-center gap-1 rounded-lg bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  {isBusy ? 'Menyimpan...' : 'Buat NIPD'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRepairModal(row)}
                                  className="h-9 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                                >
                                  <Wrench className="w-3.5 h-3.5" />
                                  Manual
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Kartu Mobile Tanpa NIPD */}
              <div className="md:hidden print:hidden space-y-3">
                {noNipdFilteredRows.map((row) => {
                  const isAktif = row.statusMutasi === 'AKTIF';
                  const pred = predictedNipdByStudentId.get(row.studentId);
                  const ov = noNipdOverrides[row.studentId];
                  const yearVal = ov?.yearCode ?? (pred?.yearCode || '');
                  const classVal = ov?.classCode ?? (pred?.classCode || '');
                  const isBusy = issuingStudentId === row.studentId;
                  const mainIssue = row.issues.find(
                    (i) =>
                      i.category === 'NIPD_KOSONG' ||
                      i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
                      i.category === 'NIPD_GANDA' ||
                      i.category === 'NOMOR_URUT_BENTROK'
                  );
                  return (
                    <article
                      key={row.studentId}
                      className="rounded-2xl border border-amber-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!isAktif}
                            checked={selectedNoNipdIds.has(row.studentId)}
                            onChange={() => handleToggleSelectNoNipd(row.studentId)}
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-amber-600"
                          />
                          <div className="min-w-0">
                            <h2 className="text-sm font-bold text-slate-900 truncate">
                              {row.nama}
                            </h2>
                            <p className="text-xs font-semibold text-[#1D63D8]">
                              {row.rombelSaatIni || 'Rombel belum diisi'} ({row.statusMutasi})
                            </p>
                          </div>
                        </label>
                        <span className="shrink-0 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                          {mainIssue?.title || 'BELUM ADA NIPD'}
                        </span>
                      </div>

                      {row.nipd && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-800 space-y-0.5">
                          <p>
                            NIPD saat ini: <strong className="font-mono">{row.nipd}</strong>
                          </p>
                          {mainIssue?.description && (
                            <p className="text-[11px]">{mainIssue.description}</p>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div>
                          <span className="text-slate-500 block">NISN</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {row.nisn || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Kode TTTT</span>
                          <input
                            type="text"
                            maxLength={4}
                            value={yearVal}
                            onChange={(e) => {
                              const v = e.target.value.replace(/\D/g, '');
                              setNoNipdOverrides((prev) => ({
                                ...prev,
                                [row.studentId]: { ...prev[row.studentId], yearCode: v },
                              }));
                            }}
                            className={`mt-0.5 w-full rounded-lg border px-2 py-1 font-mono text-xs font-bold ${
                              pred?.invalidYearCode
                                ? 'border-rose-400 bg-rose-50 text-rose-700'
                                : 'border-slate-300 bg-white'
                            }`}
                          />
                        </div>
                        <div>
                          <span className="text-slate-500 block">Kode KK</span>
                          <input
                            type="text"
                            maxLength={2}
                            value={classVal}
                            onChange={(e) => {
                              const v = e.target.value.replace(/\D/g, '');
                              setNoNipdOverrides((prev) => ({
                                ...prev,
                                [row.studentId]: { ...prev[row.studentId], classCode: v },
                              }));
                            }}
                            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3 py-2 text-xs">
                        <span className="font-semibold text-blue-900">Pratinjau NIPD Baru:</span>
                        <span
                          className={`font-mono font-extrabold tabular-nums ${
                            pred?.invalidYearCode || pred?.limitReached
                              ? 'text-rose-700'
                              : 'text-[#17325C]'
                          }`}
                        >
                          {pred?.predictedNipd || '-'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            Boolean(pred?.limitReached) ||
                            Boolean(pred?.invalidYearCode)
                          }
                          onClick={() => void handleIssueSingleExistingNipd(row)}
                          className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {isBusy ? 'Menyimpan...' : 'Buat NIPD'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openRepairModal(row)}
                          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Manual
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : activeTab === 'VALIDASI' ? (
        <>
          {/* Penanda Pasangan Siswa Ber-NIPD Ganda / NISN Ganda */}
          {(report.duplicateNipdGroups.length > 0 ||
            report.duplicateNisnGroups.length > 0) && (
            <section
              role="alert"
              className="rounded-2xl border-2 border-rose-300 bg-rose-50/90 p-4 shadow-xs space-y-3"
            >
              {report.duplicateNipdGroups.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-rose-800">
                      <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" />
                      <h2 className="text-xs sm:text-sm font-extrabold">
                        Peringatan NIPD Ganda ({report.duplicateNipdGroups.length} Nomor Kembar)
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('NIPD_GANDA')}
                      className="print-hidden rounded-lg border border-rose-300 bg-white hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 cursor-pointer"
                    >
                      Tampilkan Hanya NIPD Ganda
                    </button>
                  </div>
                  <div className="space-y-2">
                    {report.duplicateNipdGroups.map((grp) => {
                      const namesJoined = grp.students
                        .map(
                          (st) =>
                            `${st.nama}${st.rombelSaatIni ? ` (${st.rombelSaatIni})` : ''}`
                        )
                        .join(' dan ');
                      return (
                        <div
                          key={`dup-nipd-${grp.identifier}`}
                          className="rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="text-xs text-slate-800">
                            <span className="inline-block rounded-md bg-rose-100 text-rose-800 font-mono font-extrabold px-2 py-0.5 mr-2">
                              NIPD: {grp.identifier}
                            </span>
                            <span className="font-semibold">
                              {namesJoined} punya NIPD sama.
                            </span>
                          </div>
                          <div className="print-hidden flex flex-wrap items-center gap-1.5 shrink-0">
                            {grp.students.map((st) => {
                              const targetRow = rowById.get(st.studentId);
                              if (!targetRow) return null;
                              return (
                                <button
                                  key={st.studentId}
                                  type="button"
                                  onClick={() => openRepairModal(targetRow)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 cursor-pointer"
                                >
                                  <Wrench className="w-3 h-3" />
                                  Perbaiki {st.nama.split(' ')[0]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {report.duplicateNisnGroups.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-rose-200/80">
                  <div className="flex items-center gap-2 text-rose-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    <h2 className="text-xs sm:text-sm font-extrabold">
                      Peringatan NISN Ganda ({report.duplicateNisnGroups.length} Nomor Kembar)
                    </h2>
                  </div>
                  <div className="space-y-2">
                    {report.duplicateNisnGroups.map((grp) => {
                      const namesJoined = grp.students
                        .map(
                          (st) =>
                            `${st.nama}${st.rombelSaatIni ? ` (${st.rombelSaatIni})` : ''}`
                        )
                        .join(' dan ');
                      return (
                        <div
                          key={`dup-nisn-${grp.identifier}`}
                          className="rounded-xl border border-rose-200 bg-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800"
                        >
                          <div>
                            <span className="inline-block rounded-md bg-amber-100 text-amber-900 font-mono font-extrabold px-2 py-0.5 mr-2">
                              NISN: {grp.identifier}
                            </span>
                            <span className="font-semibold">
                              {namesJoined} punya NISN sama.
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Filter & Pencarian */}
          <div className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col md:flex-row gap-3 md:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, NISN, NIPD, atau kelas..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['SEMUA', 'INVALID', 'NIPD_GANDA', 'WARNING', 'VALID'] as StatusFilter[]
              ).map((st) => {
                const active = statusFilter === st;
                const count =
                  st === 'SEMUA'
                    ? report.rows.length
                    : st === 'INVALID'
                      ? report.summary.invalidCount
                      : st === 'NIPD_GANDA'
                        ? report.summary.duplicateNipdCount
                        : st === 'WARNING'
                          ? report.summary.warningCount
                          : report.summary.validCount;
                const label = st === 'NIPD_GANDA' ? 'NIPD Ganda' : st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? st === 'NIPD_GANDA'
                          ? 'bg-rose-700 border-rose-700 text-white'
                          : 'bg-[#17325C] border-[#17325C] text-white'
                        : st === 'NIPD_GANDA' && count > 0
                          ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {report.totalStudents === 0
                  ? 'Belum ada data siswa.'
                  : 'Tidak ada data yang cocok.'}
              </p>
            </div>
          ) : (
            <>
              {/* Tabel Desktop & Print */}
              <div className="hidden md:block print:block bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-4 py-3">Nama Siswa</th>
                        <th className="px-4 py-3">Rombel / Status</th>
                        <th className="px-4 py-3">NISN</th>
                        <th className="px-4 py-3">NIPD</th>
                        <th className="px-4 py-3">Status Validasi</th>
                        <th className="px-4 py-3">Temuan Pemeriksaan</th>
                        <th className="px-4 py-3 text-right print-hidden">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {filteredRows.map((row) => {
                        const hasDupNipd = row.issues.some(
                          (i) => i.category === 'NIPD_GANDA'
                        );
                        return (
                          <tr
                            key={row.studentId}
                            className={
                              hasDupNipd
                                ? 'bg-rose-50/60 hover:bg-rose-50'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="px-4 py-3 font-bold text-slate-900">
                              <span>{row.nama}</span>
                              {hasDupNipd && (
                                <span className="ml-2 inline-flex items-center rounded bg-rose-100 border border-rose-200 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                                  NIPD GANDA
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              <span className="font-semibold text-[#17325C]">
                                {row.rombelSaatIni || '-'}
                              </span>
                              <span className="block text-[11px] text-slate-500">
                                {row.statusMutasi}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-700">
                              {row.nisn || '-'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                              {row.nipd || '-'}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={row.status} />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700 max-w-md">
                              {row.issues.length === 0 ? (
                                <span className="text-emerald-700 font-medium">
                                  Data valid & tidak ada duplikasi
                                </span>
                              ) : (
                                <ul className="space-y-1">
                                  {row.issues.slice(0, 3).map((iss, idx) => (
                                    <li key={`${iss.category}-${idx}`}>
                                      <span
                                        className={`font-bold ${
                                          iss.severity === 'INVALID'
                                            ? 'text-rose-700'
                                            : 'text-amber-800'
                                        }`}
                                      >
                                        • {iss.title}
                                      </span>
                                      {iss.description && (
                                        <span className="block text-[11px] text-slate-600 pl-2.5">
                                          {iss.description}
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                  {row.issues.length > 3 && (
                                    <li className="text-[11px] text-slate-500">
                                      +{row.issues.length - 3} temuan lainnya
                                    </li>
                                  )}
                                </ul>
                              )}
                            </td>
                            <td className="px-4 py-3 print-hidden">
                              <div className="flex items-center justify-end gap-1.5">
                                {row.issues.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setDetailRow(row)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                                  >
                                    <Info className="w-3.5 h-3.5" />
                                    Detail
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openRepairModal(row)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  <Wrench className="w-3.5 h-3.5" />
                                  Perbaiki
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Kartu Mobile */}
              <div className="md:hidden print:hidden space-y-3">
                {filteredRows.map((row) => {
                  const hasDupNipd = row.issues.some(
                    (i) => i.category === 'NIPD_GANDA'
                  );
                  return (
                    <article
                      key={row.studentId}
                      className={`rounded-2xl border p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-2.5 ${
                        hasDupNipd
                          ? 'border-rose-300 bg-rose-50/50'
                          : 'border-slate-200/90 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="text-sm font-bold text-slate-900 truncate">
                            {row.nama}
                          </h2>
                          <p className="text-xs font-semibold text-[#1D63D8]">
                            {row.rombelSaatIni || 'Rombel belum diisi'} ({row.statusMutasi})
                          </p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div>
                          <span className="text-slate-500 block">NISN</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {row.nisn || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">NIPD</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {row.nipd || '-'}
                          </span>
                        </div>
                      </div>

                      {row.issues.length > 0 && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs text-slate-800 space-y-1.5 ${
                            hasDupNipd
                              ? 'bg-rose-50 border-rose-200'
                              : 'bg-amber-50/70 border-amber-200'
                          }`}
                        >
                          {row.issues.map((iss, idx) => (
                            <div key={`${iss.category}-${idx}`}>
                              <p
                                className={`font-bold ${
                                  iss.severity === 'INVALID'
                                    ? 'text-rose-700'
                                    : 'text-amber-800'
                                }`}
                              >
                                • {iss.title}
                              </p>
                              <p className="text-[11px] text-slate-700 pl-2.5">
                                {iss.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-0.5">
                        {row.issues.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDetailRow(row)}
                            className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 text-xs font-semibold text-blue-700 cursor-pointer whitespace-nowrap"
                          >
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            Detail
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openRepairModal(row)}
                          className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                          Perbaiki
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {/* Kapasitas Kombinasi Tahun-Kelas */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1D63D8]" />
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Kapasitas Nomor Urut per Tahun & Kelas Awal (Maksimal 999)
              </h2>
            </div>
            {report.comboStats.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada NIPD berformat standar TTTT-KK-NNN yang diterbitkan.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {report.comboStats.map((stat) => {
                  const full = stat.remainingCapacity <= 0;
                  const low = !full && stat.remainingCapacity <= 20;
                  return (
                    <div
                      key={stat.comboKey}
                      className={`rounded-xl border p-3 ${
                        full
                          ? 'border-rose-200 bg-rose-50/70'
                          : low
                            ? 'border-amber-200 bg-amber-50/70'
                            : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-extrabold text-[#17325C]">
                          {stat.comboKey}-NNN
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            full
                              ? 'bg-rose-100 text-rose-700'
                              : low
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          Sisa {stat.remainingCapacity}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Urutan terakhir:{' '}
                        <strong className="font-mono">
                          {String(stat.highestSequence).padStart(3, '0')}
                        </strong>{' '}
                        • Total diterbitkan: {stat.totalIssued}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Buku Induk Ledger NIPD */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Riwayat Nomor NIPD Terdaftar ({report.ledger.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Nomor yang pernah dipakai tetap tercatat agar tidak dipakai ulang
              </span>
            </div>
            {report.ledger.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada riwayat penerbitan NIPD di ledger permanen.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-bold uppercase text-slate-600">
                      <th className="px-4 py-2.5">NIPD</th>
                      <th className="px-4 py-2.5">Nama Siswa</th>
                      <th className="px-4 py-2.5">NISN</th>
                      <th className="px-4 py-2.5">Jenis</th>
                      <th className="px-4 py-2.5">Kelas Awal</th>
                      <th className="px-4 py-2.5">Diterbitkan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.ledger.slice(0, 100).map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#17325C]">
                          {entry.nipd}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {entry.studentName || '-'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {entry.nisn || '-'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {entry.entryType}
                          {entry.originSchool ? ` (${entry.originSchool})` : ''}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {entry.targetClass || entry.classCode}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {entry.issuedBy} • {formatDateTimeId(entry.issuedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Log Audit Perubahan */}
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80">
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Log Audit Pembuatan & Perbaikan NIPD ({report.audits.length})
              </h2>
            </div>
            {report.audits.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada catatan audit perubahan NIPD/NISN.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-bold uppercase text-slate-600">
                      <th className="px-4 py-2.5">Waktu</th>
                      <th className="px-4 py-2.5">Siswa</th>
                      <th className="px-4 py-2.5">Aksi</th>
                      <th className="px-4 py-2.5">Perubahan</th>
                      <th className="px-4 py-2.5">Alasan Audit</th>
                      <th className="px-4 py-2.5">Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.audits.slice(0, 100).map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {formatDateTimeId(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {log.studentName}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-blue-700">
                          {log.action}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-700">
                          {log.previousNipd || '(kosong)'} →{' '}
                          <strong className="text-slate-900">{log.newNipd}</strong>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{log.reason}</td>
                        <td className="px-4 py-2.5 text-slate-600">{log.approvedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal Detail Masalah */}
      <ModalShell
        isOpen={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={`Detail Validasi: ${detailRow?.nama || ''}`}
        subtitle={`NISN: ${detailRow?.nisn || '-'} • NIPD: ${detailRow?.nipd || '-'}`}
        titleId="nipd-detail-modal-title"
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDetailRow(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Tutup
            </button>
            {detailRow && (
              <button
                type="button"
                onClick={() => {
                  const row = detailRow;
                  setDetailRow(null);
                  openRepairModal(row);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                Perbaiki Data Ini
              </button>
            )}
          </div>
        }
      >
        {detailRow && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <StatusBadge status={detailRow.status} />
              <span className="text-xs text-slate-500">
                Rombel: <strong>{detailRow.rombelSaatIni || '-'}</strong>
              </span>
            </div>
            {detailRow.issues.map((issue, idx) => (
              <div
                key={`${issue.category}-${idx}`}
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  issue.severity === 'INVALID'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileWarning
                    className={`w-4 h-4 shrink-0 ${
                      issue.severity === 'INVALID' ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  />
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    {issue.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {issue.description}
                </p>
                {issue.conflictingNames.length > 0 && (
                  <p className="text-[11px] font-semibold text-rose-700">
                    Siswa Terkait: {issue.conflictingNames.join(', ')}
                  </p>
                )}
                {issue.suggestedAction && (
                  <p className="text-[11px] text-slate-600">
                    Saran Perbaikan: <strong>{issue.suggestedAction}</strong>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </ModalShell>

      {/* Modal Perbaikan Khusus Operator (Audit Wajib) */}
      <ModalShell
        isOpen={Boolean(repairRow)}
        onClose={() => setRepairRow(null)}
        disableClose={repairing}
        title={`Perbaikan Data Siswa: ${repairRow?.nama || ''}`}
        subtitle="Setiap perubahan NIPD/NISN dicatat permanen dalam log audit sekolah."
        titleId="nipd-repair-modal-title"
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={repairing}
              onClick={() => setRepairRow(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="nipd-repair-form"
              disabled={repairing || (repairMode === 'AUTO_NEW_NIPD' && Boolean(repairPreview?.limitReached))}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              {repairing ? 'Menyimpan...' : 'Simpan Perbaikan'}
            </button>
          </div>
        }
      >
        {repairRow && (
          <form id="nipd-repair-form" onSubmit={handleSubmitRepair} className="space-y-3.5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p>
                NIPD Saat Ini:{' '}
                <strong className="font-mono text-slate-900">
                  {repairRow.nipd || '(kosong)'}
                </strong>
              </p>
              <p>
                NISN Saat Ini:{' '}
                <strong className="font-mono text-slate-900">
                  {repairRow.nisn || '(kosong)'}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Jenis Perbaikan
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['AUTO_NEW_NIPD', 'NIPD Otomatis Baru'],
                    ['MANUAL_NIPD', 'NIPD Manual TTTT-KK-NNN'],
                    ['UPDATE_NISN', 'Koreksi NISN'],
                  ] as Array<[RepairMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRepairMode(m)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold text-left transition-colors cursor-pointer ${
                      repairMode === m
                        ? 'border-[#1D63D8] bg-blue-50 text-[#1D63D8]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {repairMode === 'AUTO_NEW_NIPD' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kode Tahun (TTTT)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={repairYearCode}
                      onChange={(e) => setRepairYearCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="2627"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kode Kelas Awal (KK)
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={repairClassCode}
                      onChange={(e) => setRepairClassCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="01"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
                {repairPreview && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      repairPreview.limitReached
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {repairPreview.limitReached ? (
                      <p className="font-bold">{repairPreview.warning}</p>
                    ) : (
                      <p>
                        Pratinjau NIPD Baru:{' '}
                        <strong className="font-mono text-sm">{repairPreview.nipd}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : repairMode === 'MANUAL_NIPD' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIPD Baru (9 Digit: TTTT-KK-NNN atau TTTTKKNNN)
                </label>
                <input
                  type="text"
                  value={repairManualNipd}
                  onChange={(e) => setRepairManualNipd(e.target.value)}
                  placeholder="Contoh: 2627-01-001 atau 232401001"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NISN Baru
                </label>
                <input
                  type="text"
                  value={repairNewNisn}
                  onChange={(e) => setRepairNewNisn(e.target.value)}
                  placeholder="Masukkan NISN yang benar"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Perbaikan (Wajib untuk Audit) *
              </label>
              <textarea
                rows={2}
                value={repairReason}
                onChange={(e) => setRepairReason(e.target.value)}
                placeholder="Contoh: Memperbaiki NIPD ganda hasil input lama atau koreksi NISN sesuai kartu keluarga"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
              />
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Generator NIPD Otomatis */}
      <ModalShell
        isOpen={genOpen}
        onClose={() => setGenOpen(false)}
        disableClose={generating}
        title="Generator NIPD Otomatis"
        subtitle="Penomoran otomatis berurutan 001–999 dengan format permanen TTTT-KK-NNN."
        titleId="nipd-generator-modal-title"
        maxWidthClass="max-w-2xl"
        subHeader={
          <div className="px-4 sm:px-5 py-2 bg-white flex flex-wrap items-center gap-1.5">
            {(
              [
                ['SISWA_BARU', 'Siswa Baru'],
                ['SISWA_PINDAHAN', 'Siswa Pindahan'],
                ['MASSAL', `Lengkapi Tanpa NIPD (${activeWithoutNipd.length})`],
              ] as Array<[GeneratorTab, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setGenTab(t);
                  setErrorMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  genTab === t
                    ? 'bg-[#1D63D8] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() => setGenOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="nipd-generator-form"
              disabled={
                generating ||
                (genTab === 'MASSAL'
                  ? activeWithoutNipd.length === 0
                  : Boolean(genPreview?.limitReached))
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {generating
                ? 'Memproses...'
                : genTab === 'MASSAL'
                  ? 'Terbitkan NIPD Massal'
                  : 'Buat NIPD & Simpan Siswa'}
            </button>
          </div>
        }
      >
        <form id="nipd-generator-form" onSubmit={handleSubmitGenerator} className="space-y-4">
          {genTab === 'MASSAL' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-700 leading-relaxed">
                Sistem akan membuatkan NIPD permanen secara otomatis untuk seluruh{' '}
                <strong>{activeWithoutNipd.length}</strong> siswa aktif yang belum
                memiliki NIPD berdasarkan kelas masing-masing, tanpa mengubah siswa yang
                sudah memiliki NIPD.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Pelajaran
                  </label>
                  <input
                    type="text"
                    value={genAcademicYear}
                    onChange={(e) => {
                      setGenAcademicYear(e.target.value);
                      setGenYearCode(parseAcademicYearCode(e.target.value));
                    }}
                    placeholder="Contoh: 2026/2027"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Tahun Pelajaran (TTTT)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={genYearCode}
                    onChange={(e) => setGenYearCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="2627"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Peringatan jika NISN atau Identitas sudah terdaftar */}
              {genConflict?.hasConflict && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {genConflict.nisnMatches.length > 0
                        ? 'NISN Terdeteksi Sudah Pernah Terdaftar'
                        : 'Kemiripan Nama & Tanggal Lahir Terdeteksi'}
                    </span>
                  </div>
                  {genConflict.nisnMatches.map((m) => (
                    <p key={m.id}>
                      • <strong>{m.nama}</strong> (NIPD: <span className="font-mono">{m.nipd || '-'}</span>, Status: {m.statusMutasi}).{' '}
                      {genTab === 'SISWA_PINDAHAN' && m.statusMutasi === 'KELUAR'
                        ? 'Jika siswa ini kembali masuk, sistem akan mempertahankan NIPD internal lamanya secara otomatis.'
                        : 'Siswa aktif tidak boleh dibuatkan NIPD baru.'}
                    </p>
                  ))}
                  {genConflict.identityMatches.map((m) => (
                    <p key={m.id}>
                      • Identitas mirip: <strong>{m.nama}</strong> ({m.tanggalLahir}, NIPD:{' '}
                      <span className="font-mono">{m.nipd || '-'}</span>)
                    </p>
                  ))}
                </div>
              )}

              {/* Pratinjau Otomatis TTTT-KK-NNN */}
              <div
                className={`rounded-xl border p-3.5 ${
                  genPreview?.limitReached
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-blue-200 bg-blue-50/75 text-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Pratinjau NIPD Otomatis Berikutnya
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-extrabold text-[#17325C]">
                      {genPreviewLoading
                        ? 'Menghitung...'
                        : genPreview?.limitReached
                          ? 'BATAS 999 TERCAPAI'
                          : genPreview?.nipd || '-'}
                    </p>
                  </div>
                  <span className="rounded-lg bg-white border border-blue-200 px-2.5 py-1 text-[11px] font-bold text-[#1D63D8]">
                    Permanen • Tidak Berubah Saat Naik Kelas
                  </span>
                </div>
                {genPreview?.warning && (
                  <p className="mt-1.5 text-xs font-bold text-rose-700">
                    {genPreview.warning}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap Siswa *
                  </label>
                  <input
                    type="text"
                    required
                    value={genNama}
                    onChange={(e) => setGenNama(e.target.value)}
                    placeholder="Nama lengkap sesuai akta / ijazah"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NISN *
                  </label>
                  <input
                    type="text"
                    required
                    value={genNisn}
                    onChange={(e) => setGenNisn(e.target.value)}
                    placeholder="10 digit NISN"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Kelamin
                  </label>
                  <select
                    value={genJk}
                    onChange={(e) => setGenJk(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Pilih</option>
                    <option value="L">L (Laki-laki)</option>
                    <option value="P">P (Perempuan)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tempat Lahir
                  </label>
                  <input
                    type="text"
                    value={genTempatLahir}
                    onChange={(e) => setGenTempatLahir(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={genTanggalLahir}
                    onChange={(e) => setGenTanggalLahir(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kelas / Rombel Pertama Masuk *
                  </label>
                  <input
                    type="text"
                    value={genTargetClass}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGenTargetClass(val);
                      setGenClassCode(deriveEntryClassCode(val));
                    }}
                    placeholder="Contoh: Kelas 1A atau Kelas 4"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Pelajaran Masuk
                  </label>
                  <input
                    type="text"
                    value={genAcademicYear}
                    onChange={(e) => {
                      setGenAcademicYear(e.target.value);
                      setGenYearCode(parseAcademicYearCode(e.target.value, genEntryDate));
                    }}
                    placeholder="2026/2027"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Tahun (TTTT)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={genYearCode}
                    onChange={(e) => setGenYearCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Kelas Awal (KK)
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={genClassCode}
                    onChange={(e) => setGenClassCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>

                {genTab === 'SISWA_PINDAHAN' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Sekolah Asal *
                      </label>
                      <input
                        type="text"
                        required
                        value={genOriginSchool}
                        onChange={(e) => setGenOriginSchool(e.target.value)}
                        placeholder="Nama sekolah asal"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tanggal Masuk
                      </label>
                      <input
                        type="date"
                        value={genEntryDate}
                        onChange={(e) => setGenEntryDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Orang Tua / Wali
                  </label>
                  <input
                    type="text"
                    value={genParentName}
                    onChange={(e) => setGenParentName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alamat Singkat
                  </label>
                  <input
                    type="text"
                    value={genAlamat}
                    onChange={(e) => setGenAlamat(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}
        </form>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
