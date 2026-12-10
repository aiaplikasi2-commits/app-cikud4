import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings as SettingsIcon,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '../types/auth';
import type { SchoolSettings } from '../types/settings';
import {
  DEFAULT_NIPD_CONFIG,
  type NipdConfig,
  type StudentMutationInputPayload,
  type StudentMutationRecord,
  type StudentMutationSummary,
  type StudentMutationType,
} from '../types/mutation';
import {
  createManualMutation,
  deleteMutationRecord,
  downloadMutationsExcel,
  fetchMutations,
  previewNextNipd,
  restoreStudentFromMutation,
  saveNipdConfig,
  updateMutationRecord,
} from '../lib/mutationApi';
import { fetchValidationReport, previewStandardNipd } from '../lib/nipdValidationApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { generateMutationPdf } from '../lib/mutationPdf';
import {
  formatCityTitleCase,
  formatIndonesianFullDate,
  generateDefaultLetterNumber,
  getTodayIsoDate,
  syncStandardLetterNumberDate,
} from '../lib/letterHelpers';
import { resolveAssetUrl } from '../lib/authApi';
import { formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface StudentMutationPageProps {
  userRole: UserRole;
  settings: SchoolSettings;
  onBack: () => void;
  onNavigateStudents?: () => void;
  onNavigateLetters?: () => void;
  onNavigateNipdValidation?: () => void;
  onNavigateNoNipd?: () => void;
}

type MutationTab = 'ALL' | 'MASUK' | 'KELUAR' | 'NIPD';

const EMPTY_SUMMARY: StudentMutationSummary = {
  totalAll: 0,
  totalMasuk: 0,
  totalKeluar: 0,
  filteredCount: 0,
  filteredMasuk: 0,
  filteredKeluar: 0,
};

function formatBirthInfo(place: string, dateIso: string): string {
  const p = (place || '').trim();
  const d = formatIndonesianFullDate(dateIso);
  if (p && d) return `${p}, ${d}`;
  return p || d || '—';
}

function formatGenderShort(jk: string): string {
  const clean = (jk || '').trim().toUpperCase();
  if (clean === 'L' || clean.includes('LAKI')) return 'L';
  if (clean === 'P' || clean.includes('PEREMPUAN')) return 'P';
  return jk || '—';
}

function buildEmptyMutationForm(
  type: StudentMutationType = 'MASUK',
  defaultAcademicYear = ''
): StudentMutationInputPayload {
  return {
    mutationType: type,
    studentId: null,
    studentName: '',
    nisn: '',
    nipd: '',
    autoGenerateNipd: true,
    birthPlace: '',
    birthDate: '',
    gender: 'Laki - Laki',
    originSchool: '',
    destinationSchool: '',
    mutationDate: getTodayIsoDate(),
    academicYear: defaultAcademicYear,
    targetClass: '',
    letterId: null,
    letterNumber: '',
    reasonOrNote: '',
  };
}

export const StudentMutationPage: React.FC<StudentMutationPageProps> = ({
  userRole,
  settings,
  onBack,
  onNavigateStudents,
  onNavigateLetters,
  onNavigateNipdValidation,
  onNavigateNoNipd,
}) => {
  const isOperator = userRole === 'OPERATOR';

  const [activeTab, setActiveTab] = useState<MutationTab>('ALL');
  const [items, setItems] = useState<StudentMutationRecord[]>([]);
  const [summary, setSummary] = useState<StudentMutationSummary>(EMPTY_SUMMARY);
  const [academicYears, setAcademicYears] = useState<string[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [academicYearFilter, setAcademicYearFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // NIPD Config state
  const [nipdConfig, setNipdConfig] = useState<NipdConfig>(DEFAULT_NIPD_CONFIG);
  const [nipdPreview, setNipdPreview] = useState('');
  const [nipdPreviewLimitReached, setNipdPreviewLimitReached] = useState(false);
  const [nipdValidationStats, setNipdValidationStats] = useState<{
    totalStudents: number;
    validCount: number;
    emptyNipdCount: number;
    invalidFormatCount: number;
    duplicateNipdCount: number;
    invalidCount: number;
    noNipdMenuCount: number;
  } | null>(null);
  const [savingNipd, setSavingNipd] = useState(false);

  // Feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<StudentMutationRecord | null>(
    null
  );
  const [formState, setFormState] = useState<StudentMutationInputPayload>(() =>
    buildEmptyMutationForm('MASUK', settings.identity.academicYear || '')
  );
  const [savingForm, setSavingForm] = useState(false);
  const [generatingModalNipd, setGeneratingModalNipd] = useState(false);

  // Restore student modal
  const [restoreTarget, setRestoreTarget] =
    useState<StudentMutationRecord | null>(null);
  const [restoreRombel, setRestoreRombel] = useState('');
  const [restoring, setRestoring] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] =
    useState<StudentMutationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadList = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const effectiveType =
          activeTab === 'MASUK' || activeTab === 'KELUAR' ? activeTab : 'ALL';
        const res = await fetchMutations({
          type: effectiveType,
          startDate,
          endDate,
          academicYear: academicYearFilter,
          targetClass: classFilter,
          search: searchQuery,
        });
        setItems(res.items);
        setSummary(res.summary);
        setAcademicYears(res.academicYears);
        setClasses(res.classes);
        setNipdConfig(res.config);
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal memuat data Rekap Siswa Keluar Masuk.'
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [activeTab, startDate, endDate, academicYearFilter, classFilter, searchQuery]
  );

  const loadNipdStatus = useCallback(() => {
    if (!isOperator) return;
    previewStandardNipd({
      academicYear: settings.identity.academicYear || '',
      targetClass: 'Kelas 1',
    })
      .then((res) => {
        setNipdPreview(res.nipd);
        setNipdPreviewLimitReached(res.limitReached);
      })
      .catch(() => {
        // Ignore transient preview error
      });

    fetchValidationReport()
      .then((rep) => {
        const noNipdMenuCount = rep.rows.filter(
          (r) =>
            !r.nipd.trim() ||
            r.issues.some(
              (i) =>
                i.category === 'NIPD_KOSONG' ||
                i.category === 'FORMAT_NIPD_TIDAK_VALID' ||
                i.category === 'NIPD_GANDA' ||
                i.category === 'NOMOR_URUT_BENTROK'
            )
        ).length;
        setNipdValidationStats({
          totalStudents: rep.totalStudents,
          validCount: rep.summary.validCount,
          emptyNipdCount: rep.summary.emptyNipdCount,
          invalidFormatCount: rep.summary.invalidFormatCount,
          duplicateNipdCount: rep.summary.duplicateNipdCount,
          invalidCount: rep.summary.invalidCount,
          noNipdMenuCount,
        });
      })
      .catch(() => {
        // Ignore transient validation status error
      });
  }, [isOperator, settings.identity.academicYear]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList(false);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  useEffect(() => {
    loadNipdStatus();
  }, [loadNipdStatus, activeTab]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        void loadList(true);
        loadNipdStatus();
      },
      { intervalMs: 25_000 }
    );
  }, [loadList, loadNipdStatus]);

  const masukItems = useMemo(
    () => items.filter((i) => i.mutationType === 'MASUK'),
    [items]
  );
  const keluarItems = useMemo(
    () => items.filter((i) => i.mutationType === 'KELUAR'),
    [items]
  );

  const filterLabel = useMemo(() => {
    const parts: string[] = [];
    if (activeTab === 'MASUK') parts.push('Jenis: Siswa Masuk');
    if (activeTab === 'KELUAR') parts.push('Jenis: Siswa Keluar');
    if (academicYearFilter !== 'ALL') parts.push(`TA ${academicYearFilter}`);
    if (classFilter !== 'ALL') parts.push(`Kelas ${classFilter}`);
    if (startDate || endDate) {
      parts.push(`Periode ${startDate || '...'} s.d. ${endDate || '...'}`);
    }
    if (searchQuery.trim()) parts.push(`Pencarian: "${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' | ') : 'Semua Periode';
  }, [activeTab, academicYearFilter, classFilter, startDate, endDate, searchQuery]);

  const hasActiveFilters =
    academicYearFilter !== 'ALL' ||
    classFilter !== 'ALL' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    Boolean(searchQuery.trim());

  const handleResetFilters = () => {
    setSearchQuery('');
    setAcademicYearFilter('ALL');
    setClassFilter('ALL');
    setStartDate('');
    setEndDate('');
  };

  const handleOpenAddModal = (defaultType: StudentMutationType) => {
    setEditingRecord(null);
    const today = getTodayIsoDate();
    const usedNumbers = items.map((item) => item.letterNumber).filter(Boolean);
    const blank = buildEmptyMutationForm(
      defaultType,
      settings.identity.academicYear || ''
    );
    blank.letterNumber = generateDefaultLetterNumber(
      items.length + 1,
      settings.identity.schoolName,
      today,
      usedNumbers
    );
    setFormState(blank);
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handleOpenEditModal = (rec: StudentMutationRecord) => {
    setEditingRecord(rec);
    setFormState({
      mutationType: rec.mutationType,
      studentId: rec.studentId,
      studentName: rec.studentName,
      nisn: rec.nisn,
      nipd: rec.nipd,
      autoGenerateNipd: false,
      birthPlace: rec.birthPlace,
      birthDate: rec.birthDate,
      gender: rec.gender || 'Laki - Laki',
      originSchool: rec.originSchool,
      destinationSchool: rec.destinationSchool,
      mutationDate: rec.mutationDate || getTodayIsoDate(),
      academicYear: rec.academicYear || settings.identity.academicYear || '',
      targetClass: rec.targetClass,
      letterId: rec.letterId,
      letterNumber: rec.letterNumber,
      reasonOrNote: rec.reasonOrNote,
    });
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handlePreviewModalNipd = async () => {
    setGeneratingModalNipd(true);
    setErrorMsg(null);
    try {
      const res = await previewNextNipd({
        targetClass: formState.targetClass || 'Kelas 1',
        academicYear: formState.academicYear || settings.identity.academicYear || '',
        entryDate: formState.mutationDate,
      });
      if (res.limitReached) {
        setErrorMsg(
          res.warning || 'Nomor urut NIPD pada kombinasi tahun dan kelas ini telah mencapai batas 9999.'
        );
        return;
      }
      setFormState((prev) => ({ ...prev, nipd: res.nipd }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat pratinjau NIPD.'
      );
    } finally {
      setGeneratingModalNipd(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.studentName.trim()) {
      setErrorMsg('Nama lengkap siswa wajib diisi.');
      return;
    }
    setSavingForm(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (editingRecord) {
        await updateMutationRecord(editingRecord.id, formState);
        setSuccessMsg(
          `Catatan mutasi "${formState.studentName}" berhasil diperbarui.`
        );
      } else {
        await createManualMutation(formState);
        setSuccessMsg(
          `Catatan mutasi "${formState.studentName}" berhasil ditambahkan.`
        );
      }
      setFormOpen(false);
      await loadList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data mutasi siswa.'
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget) return;
    setRestoring(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const restored = await restoreStudentFromMutation(
        restoreTarget.id,
        restoreRombel
      );
      setSuccessMsg(
        `Siswa "${restored.nama}" berhasil diaktifkan kembali di Data Siswa (${restored.rombelSaatIni || 'Aktif'}).`
      );
      setRestoreTarget(null);
      await loadList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengaktifkan kembali siswa.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteMutationRecord(deleteTarget.id);
      setSuccessMsg(
        `Catatan mutasi "${deleteTarget.studentName}" berhasil dihapus.`
      );
      setDeleteTarget(null);
      await loadList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus catatan mutasi.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveNipdSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNipd(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await saveNipdConfig(nipdConfig);
      setNipdConfig(res.config);
      setNipdPreview(res.nextPreview);
      setSuccessMsg(
        `Pengaturan NIPD berhasil disimpan. NIPD berikutnya: ${res.nextPreview}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan NIPD.'
      );
    } finally {
      setSavingNipd(false);
    }
  };

  const handleDownloadPdf = () => {
    try {
      generateMutationPdf({
        settings,
        items,
        summary,
        filterLabel,
        activeTab: activeTab === 'MASUK' || activeTab === 'KELUAR' ? activeTab : 'ALL',
      });
      setSuccessMsg('Laporan PDF mutasi siswa berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat file PDF mutasi.'
      );
    }
  };

  const handleDownloadExcel = async () => {
    setExportingExcel(true);
    setErrorMsg(null);
    try {
      await downloadMutationsExcel({
        type: activeTab === 'MASUK' || activeTab === 'KELUAR' ? activeTab : 'ALL',
        startDate,
        endDate,
        academicYear: academicYearFilter,
        targetClass: classFilter,
        search: searchQuery,
      });
      setSuccessMsg('Laporan Excel mutasi siswa berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh Excel mutasi.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const handleShareWhatsApp = () => {
    const previewRows = items.slice(0, 12).map((item, idx) => {
      const jenis = item.mutationType === 'MASUK' ? 'MASUK' : 'KELUAR';
      const tgl = formatIndonesianFullDate(item.mutationDate) || item.mutationDate || '-';
      const sekolah =
        item.mutationType === 'MASUK' ? item.originSchool : item.destinationSchool;
      return `${idx + 1}. [${jenis}] ${item.studentName} | NIPD: ${item.nipd || '-'} | Kelas: ${item.targetClass || '-'} | ${tgl}${sekolah ? ` (${sekolah})` : ''}`;
    });

    const message = formatWhatsAppReport({
      title: 'REKAP MUTASI SISWA KELUAR MASUK',
      schoolName: settings.identity.schoolName,
      subtitle: `Filter: ${filterLabel}`,
      lines: [
        `Total Mutasi: ${summary.totalAll} (Masuk: ${summary.totalMasuk}, Keluar: ${summary.totalKeluar})`,
        `Sesuai Filter: ${items.length} data (Masuk: ${masukItems.length}, Keluar: ${keluarItems.length})`,
        '',
        previewRows.length > 0
          ? '*Daftar Mutasi Terbaru:*'
          : 'Belum ada data mutasi pada filter ini.',
        ...previewRows,
        items.length > 12 ? `... dan ${items.length - 12} data lainnya.` : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });

    setSharePayload({
      title: 'Bagikan Rekap Mutasi Siswa ke WhatsApp',
      subtitle: `${items.length} data mutasi (${filterLabel})`,
      message,
      downloadFilename: `rekap-mutasi-siswa-${getTodayIsoDate()}`,
    });
  };

  const showMasukSection = activeTab === 'ALL' || activeTab === 'MASUK';
  const showKeluarSection = activeTab === 'ALL' || activeTab === 'KELUAR';
  const kopUrl = resolveAssetUrl(settings.files.kop?.url);

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Utama */}
      <div className="print-hidden relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F766E] via-[#0D5C75] to-[#0B3B60] border border-teal-300/40 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(11,59,96,0.42)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white/92 hover:bg-white text-[#0B3B60] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
              Rekap Siswa Keluar Masuk
            </h1>
            <p className="text-xs text-teal-100 mt-0.5 truncate">
              Mutasi siswa masuk, keluar, arsip &amp; penomoran NIPD
            </p>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {onNavigateStudents && (
            <button
              type="button"
              onClick={onNavigateStudents}
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              Data Siswa
            </button>
          )}
          {isOperator && onNavigateNoNipd && (
            <button
              type="button"
              onClick={onNavigateNoNipd}
              className={`h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap ${
                (nipdValidationStats?.emptyNipdCount || 0) > 0
                  ? 'bg-amber-500 hover:bg-amber-600 border-amber-200/60'
                  : 'bg-white/15 hover:bg-white/25 border-white/30'
              }`}
            >
              <AlertCircle className="w-4 h-4" />
              Tanpa NIPD
              {(nipdValidationStats?.emptyNipdCount || 0) > 0
                ? ` (${nipdValidationStats?.emptyNipdCount})`
                : ''}
            </button>
          )}
          {isOperator && onNavigateNipdValidation && (
            <button
              type="button"
              onClick={onNavigateNipdValidation}
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <SettingsIcon className="w-4 h-4" />
              Cek NIPD
            </button>
          )}
          {isOperator && onNavigateLetters && (
            <button
              type="button"
              onClick={onNavigateLetters}
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              Buat Surat
            </button>
          )}
          {isOperator && activeTab !== 'NIPD' && (
            <button
              type="button"
              onClick={() =>
                handleOpenAddModal(activeTab === 'KELUAR' ? 'KELUAR' : 'MASUK')
              }
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-teal-50 px-3.5 text-xs sm:text-sm font-bold text-[#0B3B60] shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Mutasi
            </button>
          )}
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
            aria-label="Tutup"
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
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Rekap Statistik */}
      <div className="print-hidden grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Mutasi
          </p>
          <p className="text-2xl font-extrabold text-[#17325C] mt-1 tabular-nums">
            {summary.totalAll}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-emerald-200 p-3.5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Siswa Masuk
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {summary.totalMasuk}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-amber-200 p-3.5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Siswa Keluar
          </p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
            {summary.totalKeluar}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-sky-200 p-3.5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Sesuai Filter
          </p>
          <p className="text-2xl font-extrabold text-sky-800 mt-1 tabular-nums">
            {summary.filteredCount}
          </p>
        </div>
      </div>

      {/* Tab Navigasi & Tombol Ekspor */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1">
          {(
            [
              { id: 'ALL', label: `Semua (${summary.totalAll})` },
              { id: 'MASUK', label: `Siswa Masuk (${summary.totalMasuk})` },
              { id: 'KELUAR', label: `Siswa Keluar (${summary.totalKeluar})` },
              ...(isOperator
                ? [{ id: 'NIPD' as const, label: 'Pengaturan NIPD' }]
                : []),
            ] as Array<{ id: MutationTab; label: string }>
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0B3B60] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.id === 'NIPD' && <SettingsIcon className="w-3.5 h-3.5" />}
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab !== 'NIPD' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Unduh PDF
            </button>
            <button
              type="button"
              disabled={exportingExcel}
              onClick={() => {
                void handleDownloadExcel();
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {exportingExcel ? 'Mengunduh...' : 'Unduh Excel'}
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              Bagikan WA
            </button>
          </div>
        )}
      </div>

      {activeTab === 'NIPD' && isOperator ? (
        /* Tab Integrasi Penomoran NIPD Standar TTTT-KK-NNNN */
        <section className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#17325C]">
                Penomoran NIPD Otomatis (TTTT-KK-NNNN)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onNavigateNoNipd && (
                <button
                  type="button"
                  onClick={onNavigateNoNipd}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <AlertCircle className="w-4 h-4" />
                  Buka Tanpa NIPD
                  {nipdValidationStats ? ` (${nipdValidationStats.noNipdMenuCount})` : ''}
                </button>
              )}
              {onNavigateNipdValidation && (
                <button
                  type="button"
                  onClick={onNavigateNipdValidation}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3.5 text-xs font-bold text-[#1D63D8] cursor-pointer whitespace-nowrap"
                >
                  <SettingsIcon className="w-4 h-4" />
                  NIPD &amp; Validasi
                </button>
              )}
            </div>
          </div>

          {nipdValidationStats && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-bold uppercase text-slate-500">Total Siswa</p>
                <p className="mt-1 text-xl font-extrabold text-[#17325C] tabular-nums">
                  {nipdValidationStats.totalStudents}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="text-[11px] font-bold uppercase text-emerald-700">NIPD Valid</p>
                <p className="mt-1 text-xl font-extrabold text-emerald-800 tabular-nums">
                  {nipdValidationStats.validCount}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3">
                <p className="text-[11px] font-bold uppercase text-amber-800">Tanpa NIPD</p>
                <p className="mt-1 text-xl font-extrabold text-amber-900 tabular-nums">
                  {nipdValidationStats.emptyNipdCount}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/75 p-3">
                <p className="text-[11px] font-bold uppercase text-rose-700">Bukan Awalan TA</p>
                <p className="mt-1 text-xl font-extrabold text-rose-800 tabular-nums">
                  {nipdValidationStats.invalidFormatCount}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/75 p-3">
                <p className="text-[11px] font-bold uppercase text-rose-700">NIPD Ganda</p>
                <p className="mt-1 text-xl font-extrabold text-rose-800 tabular-nums">
                  {nipdValidationStats.duplicateNipdCount}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="block text-[11px] font-bold text-blue-800 uppercase tracking-wide">
                Pratinjau Nomor NIPD Kelas Awal Berikutnya (TA {settings.identity.academicYear || 'Berjalan'})
              </span>
              <span className="font-mono text-2xl font-extrabold text-[#17325C] tabular-nums">
                {nipdPreviewLimitReached
                  ? 'BATAS 9999 TERCAPAI'
                  : nipdPreview || '2627-01-0001'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onNavigateStudents && (
                <button
                  type="button"
                  onClick={onNavigateStudents}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <Users className="w-4 h-4" />
                  Data Siswa
                </button>
              )}
              {onNavigateLetters && (
                <button
                  type="button"
                  onClick={onNavigateLetters}
                  className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  Surat Diterima
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveNipdSettings} className="space-y-4">
            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={nipdConfig.autoGenerateOnAccept}
                onChange={(e) =>
                  setNipdConfig((p) => ({
                    ...p,
                    autoGenerateOnAccept: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-[#1D63D8]"
              />
              Otomatis buat NIPD permanen (TTTT-KK-NNNN) saat membuat Surat Keterangan Diterima atau Mutasi Masuk
            </label>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingNipd}
                className="h-10 w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-5 text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingNipd ? 'Menyimpan...' : 'Simpan Pengaturan NIPD'}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          {/* Filter Bar */}
          <section className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative sm:col-span-2 lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa, NISN, NIPD, sekolah, atau no. surat..."
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <select
                aria-label="Filter tahun ajaran"
                value={academicYearFilter}
                onChange={(e) => setAcademicYearFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="ALL">Semua Tahun Ajaran</option>
                {academicYears.map((y) => (
                  <option key={y} value={y}>
                    TA {y}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter kelas atau rombel"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="ALL">Semua Kelas / Rombel</option>
                {classes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Tanggal mulai"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="date"
                  aria-label="Tanggal akhir"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                <span className="truncate">Filter aktif: {filterLabel}</span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="font-bold text-[#1D63D8] hover:underline shrink-0 cursor-pointer"
                >
                  Reset Filter
                </button>
              </div>
            )}
          </section>

          {/* Header Cetak Resmi (Print-Only) */}
          <div className="hidden print:block mb-4 text-black">
            {kopUrl ? (
              <img
                src={kopUrl}
                alt="Kop Surat Sekolah"
                className="w-full max-h-[120px] object-contain mx-auto mb-3"
              />
            ) : (
              <div className="text-center border-b-2 border-black pb-2 mb-3">
                {settings.identity.department && (
                  <p className="text-xs font-bold uppercase">
                    {settings.identity.department}
                  </p>
                )}
                <p className="text-base font-extrabold uppercase">
                  {settings.identity.schoolName || 'SEKOLAH'}
                </p>
                {settings.identity.address && (
                  <p className="text-[11px]">{settings.identity.address}</p>
                )}
              </div>
            )}
            <div className="text-center mb-3">
              <h2 className="text-sm font-bold uppercase underline">
                LAPORAN REKAPITULASI SISWA KELUAR MASUK
              </h2>
              <p className="text-xs mt-0.5">
                {filterLabel} · Masuk: {masukItems.length} · Keluar:{' '}
                {keluarItems.length}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="print-hidden bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Memuat data mutasi siswa...
            </div>
          ) : (
            <div className="space-y-5">
              {/* BAGIAN A: SISWA MASUK */}
              {showMasukSection && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h2 className="text-sm sm:text-base font-extrabold text-emerald-800 flex items-center gap-2">
                      <ArrowDownLeft className="w-4 h-4 shrink-0" />
                      A. Siswa Masuk ({masukItems.length})
                    </h2>
                  </div>

                  {masukItems.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs sm:text-sm text-slate-500">
                      Belum ada data siswa masuk yang sesuai.
                    </div>
                  ) : (
                    <>
                      {/* Tabel Desktop & Print */}
                      <div className="hidden md:block print:block bg-white rounded-2xl border border-slate-200/90 print:border-black print:rounded-none shadow-xs overflow-hidden">
                        <div className="overflow-x-auto print:overflow-visible">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-emerald-50/90 print:bg-slate-100 border-b border-emerald-200 print:border-black text-[11px] font-bold text-emerald-900 print:text-black">
                                <th className="px-2.5 py-2.5 text-center">No</th>
                                <th className="px-2.5 py-2.5">Nama Lengkap Siswa</th>
                                <th className="px-2.5 py-2.5">NISN</th>
                                <th className="px-2.5 py-2.5">NIPD</th>
                                <th className="px-2.5 py-2.5">Tempat &amp; Tgl Lahir</th>
                                <th className="px-2.5 py-2.5 text-center">JK</th>
                                <th className="px-2.5 py-2.5">Asal Sekolah Sebelumnya</th>
                                <th className="px-2.5 py-2.5">Tgl Diterima</th>
                                <th className="px-2.5 py-2.5">No. Surat Diterima</th>
                                <th className="px-2.5 py-2.5">Kelas / Rombel</th>
                                <th className="px-2.5 py-2.5">Keterangan</th>
                                {isOperator && (
                                  <th className="print-hidden px-2.5 py-2.5 text-right">
                                    Aksi
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 print:divide-slate-400">
                              {masukItems.map((item, idx) => (
                                <tr
                                  key={item.id}
                                  className="hover:bg-slate-50/70 transition-colors"
                                >
                                  <td className="px-2.5 py-2.5 text-center font-semibold text-slate-600 tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-bold text-slate-900">
                                    {item.studentName}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono text-slate-700 tabular-nums">
                                    {item.nisn || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono font-semibold text-[#17325C] tabular-nums">
                                    {item.nipd || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-700">
                                    {formatBirthInfo(item.birthPlace, item.birthDate)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-center font-semibold text-slate-700">
                                    {formatGenderShort(item.gender)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-700">
                                    {item.originSchool || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-700 whitespace-nowrap">
                                    {formatIndonesianFullDate(item.mutationDate) ||
                                      item.mutationDate ||
                                      '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono text-[11px] text-slate-700">
                                    {item.letterNumber || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-bold text-emerald-800">
                                    {item.targetClass || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-600">
                                    {item.reasonOrNote || '—'}
                                  </td>
                                  {isOperator && (
                                    <td className="print-hidden px-2.5 py-2.5">
                                      <div className="flex items-center justify-end gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditModal(item)}
                                          className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                                          aria-label={`Edit ${item.studentName}`}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteTarget(item)}
                                          className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                          aria-label={`Hapus ${item.studentName}`}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Kartu Mobile */}
                      <div className="md:hidden print:hidden space-y-2.5">
                        {masukItems.map((item, idx) => (
                          <article
                            key={item.id}
                            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-emerald-700">
                                  #{idx + 1} · Siswa Masuk · {item.targetClass || '—'}
                                </p>
                                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                  {item.studentName}
                                </h3>
                              </div>
                              <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800 shrink-0">
                                {formatGenderShort(item.gender)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                              <div>
                                <span className="text-slate-500 block">NISN / NIPD</span>
                                <span className="font-mono font-semibold text-slate-800">
                                  {item.nisn || '—'} / {item.nipd || '—'}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block">Tgl Diterima</span>
                                <span className="font-semibold text-slate-800">
                                  {formatIndonesianFullDate(item.mutationDate) || '—'}
                                </span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500 block">
                                  Asal Sekolah &amp; TTL
                                </span>
                                <span className="font-medium text-slate-800">
                                  {item.originSchool || '—'} ·{' '}
                                  {formatBirthInfo(item.birthPlace, item.birthDate)}
                                </span>
                              </div>
                              {item.letterNumber && (
                                <div className="col-span-2">
                                  <span className="text-slate-500 block">No. Surat</span>
                                  <span className="font-mono text-slate-800">
                                    {item.letterNumber}
                                  </span>
                                </div>
                              )}
                            </div>

                            {isOperator && (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(item)}
                                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-blue-700 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                                  aria-label={`Hapus ${item.studentName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}

              {/* BAGIAN B: SISWA KELUAR */}
              {showKeluarSection && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h2 className="text-sm sm:text-base font-extrabold text-amber-800 flex items-center gap-2">
                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                      B. Siswa Keluar ({keluarItems.length})
                    </h2>
                  </div>

                  {keluarItems.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs sm:text-sm text-slate-500">
                      Belum ada data siswa keluar yang sesuai.
                    </div>
                  ) : (
                    <>
                      {/* Tabel Desktop & Print */}
                      <div className="hidden md:block print:block bg-white rounded-2xl border border-slate-200/90 print:border-black print:rounded-none shadow-xs overflow-hidden">
                        <div className="overflow-x-auto print:overflow-visible">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-amber-50/90 print:bg-slate-100 border-b border-amber-200 print:border-black text-[11px] font-bold text-amber-900 print:text-black">
                                <th className="px-2.5 py-2.5 text-center">No</th>
                                <th className="px-2.5 py-2.5">Nama Lengkap Siswa</th>
                                <th className="px-2.5 py-2.5">NISN</th>
                                <th className="px-2.5 py-2.5">NIPD</th>
                                <th className="px-2.5 py-2.5">Kelas / Rombel Terakhir</th>
                                <th className="px-2.5 py-2.5">Tanggal Keluar</th>
                                <th className="px-2.5 py-2.5">Sekolah Tujuan</th>
                                <th className="px-2.5 py-2.5">No. Surat Keluar</th>
                                <th className="px-2.5 py-2.5">Alasan / Keterangan Mutasi</th>
                                {isOperator && (
                                  <th className="print-hidden px-2.5 py-2.5 text-right">
                                    Aksi
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 print:divide-slate-400">
                              {keluarItems.map((item, idx) => (
                                <tr
                                  key={item.id}
                                  className="hover:bg-slate-50/70 transition-colors"
                                >
                                  <td className="px-2.5 py-2.5 text-center font-semibold text-slate-600 tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-bold text-slate-900">
                                    {item.studentName}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono text-slate-700 tabular-nums">
                                    {item.nisn || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono font-semibold text-[#17325C] tabular-nums">
                                    {item.nipd || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-bold text-slate-800">
                                    {item.targetClass || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-700 whitespace-nowrap">
                                    {formatIndonesianFullDate(item.mutationDate) ||
                                      item.mutationDate ||
                                      '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-semibold text-amber-900">
                                    {item.destinationSchool || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 font-mono text-[11px] text-slate-700">
                                    {item.letterNumber || '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-slate-600">
                                    {item.reasonOrNote || '—'}
                                  </td>
                                  {isOperator && (
                                    <td className="print-hidden px-2.5 py-2.5">
                                      <div className="flex items-center justify-end gap-1">
                                        {item.studentId && (
                                          <button
                                            type="button"
                                            title="Aktifkan kembali ke Data Siswa"
                                            onClick={() => {
                                              setRestoreTarget(item);
                                              setRestoreRombel(item.targetClass || '');
                                            }}
                                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-800 cursor-pointer whitespace-nowrap"
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                            Aktifkan
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditModal(item)}
                                          className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                                          aria-label={`Edit ${item.studentName}`}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteTarget(item)}
                                          className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                          aria-label={`Hapus ${item.studentName}`}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Kartu Mobile */}
                      <div className="md:hidden print:hidden space-y-2.5">
                        {keluarItems.map((item, idx) => (
                          <article
                            key={item.id}
                            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-amber-800">
                                  #{idx + 1} · Siswa Keluar · {item.targetClass || '—'}
                                </p>
                                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                  {item.studentName}
                                </h3>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                              <div>
                                <span className="text-slate-500 block">NISN / NIPD</span>
                                <span className="font-mono font-semibold text-slate-800">
                                  {item.nisn || '—'} / {item.nipd || '—'}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block">Tgl Keluar</span>
                                <span className="font-semibold text-slate-800">
                                  {formatIndonesianFullDate(item.mutationDate) || '—'}
                                </span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500 block">
                                  Sekolah Tujuan &amp; Alasan
                                </span>
                                <span className="font-medium text-slate-800">
                                  {item.destinationSchool || '—'}
                                  {item.reasonOrNote ? ` (${item.reasonOrNote})` : ''}
                                </span>
                              </div>
                              {item.letterNumber && (
                                <div className="col-span-2">
                                  <span className="text-slate-500 block">No. Surat</span>
                                  <span className="font-mono text-slate-800">
                                    {item.letterNumber}
                                  </span>
                                </div>
                              )}
                            </div>

                            {isOperator && (
                              <div className="flex items-center gap-2 pt-1">
                                {item.studentId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRestoreTarget(item);
                                      setRestoreRombel(item.targetClass || '');
                                    }}
                                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Aktifkan
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(item)}
                                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3.5 py-2 text-xs font-bold text-blue-700 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                                  aria-label={`Hapus ${item.studentName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>
          )}

          {/* Blok Tanda Tangan Cetak Resmi */}
          <div className="hidden print:flex justify-end mt-8 pr-6 text-xs text-black">
            <div className="w-60 text-left leading-relaxed">
              <p>
                {formatCityTitleCase(settings.identity.city || 'Bekasi')},{' '}
                {formatIndonesianFullDate(getTodayIsoDate())}
              </p>
              <p>{settings.principal.position || 'Kepala Sekolah'}</p>
              <div className="h-16" />
              <p className="font-bold underline">
                {settings.principal.name || '........................................'}
              </p>
              <p>NIP. {settings.principal.nip || '—'}</p>
            </div>
          </div>
        </>
      )}

      {/* Modal Tambah / Edit Mutasi */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        disableClose={savingForm}
        title={editingRecord ? 'Edit Data Mutasi Siswa' : 'Tambah Data Mutasi Siswa'}
        titleId="modal-mutation-form-title"
        maxWidthClass="max-w-2xl"
        overlayClassName="print-hidden"
        onSubmit={handleSaveForm}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={savingForm}
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="min-h-[44px] rounded-xl bg-[#0B3B60] hover:bg-[#082E4C] disabled:opacity-60 px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {savingForm ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Jenis Mutasi *
            </label>
            <select
              value={formState.mutationType}
              onChange={(e) =>
                setFormState((p) => ({
                  ...p,
                  mutationType: e.target.value as StudentMutationType,
                }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="MASUK">Siswa Masuk</option>
              <option value="KELUAR">Siswa Keluar</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tanggal Mutasi *
            </label>
            <input
              type="date"
              value={formState.mutationDate || ''}
              onChange={(e) => {
                const nextDate = e.target.value;
                setFormState((p) => ({
                  ...p,
                  mutationDate: nextDate,
                  letterNumber: editingRecord
                    ? p.letterNumber
                    : syncStandardLetterNumberDate(
                        p.letterNumber || '',
                        nextDate,
                        settings.identity.schoolName
                      ),
                }));
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Lengkap Siswa *
            </label>
            <input
              type="text"
              required
              value={formState.studentName}
              onChange={(e) =>
                setFormState((p) => ({ ...p, studentName: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              NISN
            </label>
            <input
              type="text"
              value={formState.nisn || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, nisn: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-700">
                NIPD
              </label>
              {formState.mutationType === 'MASUK' && (
                <button
                  type="button"
                  disabled={generatingModalNipd}
                  onClick={() => {
                    void handlePreviewModalNipd();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63D8] hover:underline cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${generatingModalNipd ? 'animate-spin' : ''}`}
                  />
                  Buat NIPD
                </button>
              )}
            </div>
            <input
              type="text"
              value={formState.nipd || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, nipd: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tempat Lahir
            </label>
            <input
              type="text"
              value={formState.birthPlace || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, birthPlace: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tanggal Lahir
            </label>
            <input
              type="date"
              value={formState.birthDate || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, birthDate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Jenis Kelamin
            </label>
            <select
              value={formState.gender || 'Laki - Laki'}
              onChange={(e) =>
                setFormState((p) => ({ ...p, gender: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Laki - Laki">Laki - Laki</option>
              <option value="Perempuan">Perempuan</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {formState.mutationType === 'MASUK'
                ? 'Kelas / Rombel Tujuan'
                : 'Kelas / Rombel Terakhir'}
            </label>
            <input
              type="text"
              value={formState.targetClass || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, targetClass: e.target.value }))
              }
              placeholder="Contoh: IV A"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {formState.mutationType === 'MASUK'
                ? 'Asal Sekolah Sebelumnya'
                : 'Sekolah Tujuan'}
            </label>
            <input
              type="text"
              value={
                formState.mutationType === 'MASUK'
                  ? formState.originSchool || ''
                  : formState.destinationSchool || ''
              }
              onChange={(e) =>
                setFormState((p) =>
                  formState.mutationType === 'MASUK'
                    ? { ...p, originSchool: e.target.value }
                    : { ...p, destinationSchool: e.target.value }
                )
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-700">
                Nomor Surat Mutasi
              </label>
              <button
                type="button"
                onClick={() => {
                  const usedNumbers = items
                    .filter((item) => item.id !== editingRecord?.id)
                    .map((item) => item.letterNumber)
                    .filter(Boolean);
                  const generated = generateDefaultLetterNumber(
                    items.length + 1,
                    settings.identity.schoolName,
                    formState.mutationDate || getTodayIsoDate(),
                    usedNumbers
                  );
                  setFormState((p) => ({ ...p, letterNumber: generated }));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63D8] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Otomatis
              </button>
            </div>
            <input
              type="text"
              value={formState.letterNumber || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, letterNumber: e.target.value }))
              }
              placeholder="421.2/001/SDN.CU04/XII/2026"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tahun Ajaran
            </label>
            <input
              type="text"
              value={formState.academicYear || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, academicYear: e.target.value }))
              }
              placeholder="2026/2027"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Alasan / Keterangan
            </label>
            <input
              type="text"
              value={formState.reasonOrNote || ''}
              onChange={(e) =>
                setFormState((p) => ({ ...p, reasonOrNote: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>
      </ModalShell>

      {/* Modal Aktifkan Kembali Siswa Keluar */}
      <ModalShell
        isOpen={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        disableClose={restoring}
        title="Aktifkan Kembali Siswa"
        titleId="modal-restore-student-title"
        maxWidthClass="max-w-md"
        overlayClassName="print-hidden"
        onSubmit={handleConfirmRestore}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={restoring}
              onClick={() => setRestoreTarget(null)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={restoring}
              className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {restoring ? 'Mengaktifkan...' : 'Aktifkan Siswa'}
            </button>
          </div>
        }
      >
        {restoreTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 leading-relaxed">
              Kembalikan siswa <strong>{restoreTarget.studentName}</strong> ke daftar
              aktif Data Siswa?
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kelas / Rombel Tujuan
              </label>
              <input
                type="text"
                value={restoreRombel}
                onChange={(e) => setRestoreRombel(e.target.value)}
                placeholder="Contoh: IV A"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal Hapus Catatan Mutasi */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        disableClose={deleting}
        title="Hapus Catatan Mutasi"
        titleId="modal-delete-mutation-title"
        maxWidthClass="max-w-md"
        overlayClassName="print-hidden"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                void handleConfirmDelete();
              }}
              className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-slate-700 leading-relaxed">
            Hapus catatan mutasi untuk <strong>{deleteTarget.studentName}</strong>?
            (Arsip siswa di database tetap aman.)
          </p>
        )}
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
