import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Download,
  Eye,
  FileClock,
  FileDown,
  FileSpreadsheet,
  Link2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { TeacherAccount, UserRole } from '../types/auth';
import type { TeacherListItem, TeacherRecord } from '../types/teacher';
import type { KgbOverviewResponse } from '../types/kgb';
import { EMPTY_SCHOOL_SETTINGS, type SchoolSettings } from '../types/settings';
import { listTeacherAccounts } from '../lib/authApi';
import {
  deleteTeacher,
  downloadTeacherTemplate,
  exportTeachersExcel,
  getTeacherDetail,
  linkTeacherAccount,
  listTeachers,
} from '../lib/teacherApi';
import {
  exportAllKgbExcel,
  fetchKgbOverview,
  updateKgbReminderConfig,
} from '../lib/kgbApi';
import { TeacherDetailModal } from './TeacherDetailModal';
import { TeacherFormModal } from './TeacherFormModal';
import { TeacherImportModal } from './TeacherImportModal';
import { TeacherKgbProfileModal } from './TeacherKgbProfileModal';
import { ModalShell } from './ModalShell';
import { KgbPrintReports, type KgbPrintRequest } from './KgbPrintReports';
import { GuruIcon, TendikIcon } from './MenuIcons';

interface TeacherDataPageProps {
  userRole: UserRole;
  mode?: 'guru' | 'tendik';
  settings?: SchoolSettings;
  onBack: () => void;
  onCreateLetterForTeacher?: (teacher: TeacherRecord) => void;
  onCreateSppdForTeacher?: (teacher: TeacherRecord) => void;
}

function isTendikRecord(jenisPtk: string): boolean {
  const clean = (jenisPtk || '').trim().toLowerCase();
  if (!clean) return false;
  return !clean.includes('guru');
}

function formatDateId(value?: string | null): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function formatMonthYearId(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const date = new Date(year, monthIdx, 1);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatRupiah(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export const TeacherDataPage: React.FC<TeacherDataPageProps> = ({
  userRole,
  mode = 'guru',
  settings = EMPTY_SCHOOL_SETTINGS,
  onBack,
  onCreateLetterForTeacher,
  onCreateSppdForTeacher,
}) => {
  const isOperator = userRole === 'OPERATOR';
  const isTendikMode = mode === 'tendik';
  const showKgbFeatures = isOperator && !isTendikMode;
  const roleTitle = isTendikMode ? 'Data Tendik' : 'Data Guru';

  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [totalAll, setTotalAll] = useState(0);
  const [employmentStatuses, setEmploymentStatuses] = useState<string[]>([]);
  const [ptkTypes, setPtkTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [kgbOverview, setKgbOverview] = useState<KgbOverviewResponse | null>(null);
  const [loadingKgb, setLoadingKgb] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEmploymentStatus, setSelectedEmploymentStatus] = useState('');
  const [selectedPtkType, setSelectedPtkType] = useState('');
  const [selectedGolongan, setSelectedGolongan] = useState('');
  const [selectedSkYear, setSelectedSkYear] = useState('');
  const [selectedTmtMonth, setSelectedTmtMonth] = useState('');
  const [onlyApproachingKgb, setOnlyApproachingKgb] = useState(false);

  const [reminderExpanded, setReminderExpanded] = useState(true);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [cycleMonthsInput, setCycleMonthsInput] = useState('24');
  const [reminderDaysInput, setReminderDaysInput] = useState('60');
  const [savingConfig, setSavingConfig] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingKgbExcel, setExportingKgbExcel] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [detailTeacher, setDetailTeacher] = useState<TeacherRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeacherListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // KGB Profile & Print state
  const [kgbProfileTeacherId, setKgbProfileTeacherId] = useState<string | null>(null);
  const [kgbProfileRefreshKey, setKgbProfileRefreshKey] = useState(0);
  const [printRequest, setPrintRequest] = useState<KgbPrintRequest | null>(null);

  // Link Login Account modal state (OPERATOR only)
  const [linkTarget, setLinkTarget] = useState<{
    id: string;
    nama: string;
    nip: string;
    linkedAccountId: string | null;
  } | null>(null);
  const [availableAccounts, setAvailableAccounts] = useState<TeacherAccount[]>([]);
  const [selectedLinkAccountId, setSelectedLinkAccountId] = useState<string>('');
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [linkingAccount, setLinkingAccount] = useState(false);

  const loadKgbOverview = useCallback(async () => {
    if (!showKgbFeatures) return;
    setLoadingKgb(true);
    try {
      const overview = await fetchKgbOverview();
      setKgbOverview(overview);
    } catch {
      // Keep page functional even if KGB overview fails temporarily
    } finally {
      setLoadingKgb(false);
    }
  }, [showKgbFeatures]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await listTeachers({
        search: searchQuery,
        statusKepegawaian: selectedEmploymentStatus,
        jenisPtk: selectedPtkType,
      });
      const rawTeachers = Array.isArray(res.teachers) ? res.teachers : [];
      const scopedTeachers = isTendikMode
        ? rawTeachers.filter((t) => isTendikRecord(t.jenisPtk))
        : rawTeachers;
      setTeachers(scopedTeachers);
      setTotalAll(
        isTendikMode
          ? scopedTeachers.length
          : typeof res.totalAll === 'number'
            ? res.totalAll
            : 0
      );
      setEmploymentStatuses(
        Array.isArray(res.employmentStatuses) ? res.employmentStatuses : []
      );
      setPtkTypes(Array.isArray(res.ptkTypes) ? res.ptkTypes : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar data guru.'
      );
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedEmploymentStatus, selectedPtkType, isTendikMode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchList();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchList]);

  useEffect(() => {
    loadKgbOverview();
  }, [loadKgbOverview]);

  const filteredTeachers = useMemo(() => {
    if (!showKgbFeatures) return teachers;
    const summaries = kgbOverview?.teacherSummaries || {};
    return teachers.filter((t) => {
      const sum = summaries[t.id];
      const effectiveGol =
        sum?.latestKgb?.golonganSesudah || t.pangkatGolongan || '';
      if (selectedGolongan && effectiveGol !== selectedGolongan) {
        return false;
      }
      if (selectedSkYear) {
        const yr = Number(selectedSkYear);
        if (!sum?.skYears?.includes(yr)) {
          return false;
        }
      }
      if (selectedTmtMonth) {
        const latestTmt = sum?.latestKgb?.tmtKgb || '';
        if (!latestTmt.startsWith(selectedTmtMonth)) {
          return false;
        }
      }
      if (onlyApproachingKgb) {
        if (
          sum?.reminderStatus !== 'MENDEKATI' &&
          sum?.reminderStatus !== 'JATUH_TEMPO'
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    teachers,
    showKgbFeatures,
    kgbOverview,
    selectedGolongan,
    selectedSkYear,
    selectedTmtMonth,
    onlyApproachingKgb,
  ]);

  const hasActiveFilter = Boolean(
    searchQuery.trim() ||
      selectedEmploymentStatus ||
      selectedPtkType ||
      selectedGolongan ||
      selectedSkYear ||
      selectedTmtMonth ||
      onlyApproachingKgb
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedEmploymentStatus('');
    setSelectedPtkType('');
    setSelectedGolongan('');
    setSelectedSkYear('');
    setSelectedTmtMonth('');
    setOnlyApproachingKgb(false);
  };

  const handleOpenDetail = async (id: string) => {
    setErrorMsg(null);
    try {
      const detail = await getTeacherDetail(id);
      setDetailTeacher(detail);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat detail profil guru.'
      );
    }
  };

  const handleOpenEdit = async (id: string) => {
    setErrorMsg(null);
    try {
      const detail = await getTeacherDetail(id);
      setDetailTeacher(null);
      setEditingTeacher(detail);
      setFormOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data guru untuk diedit.'
      );
    }
  };

  const handleOpenLinkModal = async (target: {
    id: string;
    nama: string;
    nip: string;
    linkedAccountId: string | null;
  }) => {
    setErrorMsg(null);
    setDetailTeacher(null);
    setLinkTarget(target);
    setSelectedLinkAccountId(target.linkedAccountId || '');
    setLoadingAccounts(true);
    try {
      const accounts = await listTeacherAccounts();
      setAvailableAccounts(accounts);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar akun login guru.'
      );
    } finally {
      setLoadingAccounts(false);
    }
  };

  const handleConfirmLinkAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTarget) return;
    setLinkingAccount(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await linkTeacherAccount(
        linkTarget.id,
        selectedLinkAccountId ? selectedLinkAccountId : null
      );
      setSuccessMsg(
        selectedLinkAccountId
          ? `Akun login berhasil dihubungkan dengan Data Guru "${linkTarget.nama}".`
          : `Tautan akun login untuk "${linkTarget.nama}" berhasil dilepas.`
      );
      setLinkTarget(null);
      fetchList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun login guru.'
      );
    } finally {
      setLinkingAccount(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteTeacher(deleteTarget.id);
      setSuccessMsg(`Data guru "${deleteTarget.nama}" berhasil dihapus.`);
      setDeleteTarget(null);
      await fetchList();
      await loadKgbOverview();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus data guru.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setErrorMsg(null);
    setDownloadingTemplate(true);
    try {
      await downloadTeacherTemplate();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengunduh template Excel Data Guru.'
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleExportExcel = async () => {
    setErrorMsg(null);
    setExportingExcel(true);
    try {
      await exportTeachersExcel();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengekspor data guru ke Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportKgbExcel = async () => {
    setErrorMsg(null);
    setExportingKgbExcel(true);
    try {
      await exportAllKgbExcel();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengekspor Data Guru & Riwayat KGB ke Excel.'
      );
    } finally {
      setExportingKgbExcel(false);
    }
  };

  const handleOpenConfigModal = () => {
    setCycleMonthsInput(String(kgbOverview?.config.cycleMonths ?? 24));
    setReminderDaysInput(String(kgbOverview?.config.reminderDaysBefore ?? 60));
    setConfigModalOpen(true);
  };

  const handleSaveReminderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cycle = Number.parseInt(cycleMonthsInput, 10);
    const days = Number.parseInt(reminderDaysInput, 10);
    if (!Number.isFinite(cycle) || cycle < 6 || cycle > 120) {
      setErrorMsg('Siklus periode KGB harus antara 6 sampai 120 bulan.');
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      setErrorMsg('Batas hari pengingat harus antara 1 sampai 365 hari sebelum KGB.');
      return;
    }
    setSavingConfig(true);
    setErrorMsg(null);
    try {
      await updateKgbReminderConfig({
        cycleMonths: cycle,
        reminderDaysBefore: days,
      });
      setConfigModalOpen(false);
      setSuccessMsg(
        `Pengaturan pengingat KGB diperbarui (siklus ${cycle} bulan, diingatkan ${days} hari sebelum jatuh tempo).`
      );
      await loadKgbOverview();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pengaturan pengingat KGB.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  if (printRequest) {
    return (
      <KgbPrintReports
        request={printRequest}
        settings={settings}
        onClose={() => setPrintRequest(null)}
      />
    );
  }

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Data Guru / Tendik */}
      <div
        className={`relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
          isTendikMode
            ? 'bg-gradient-to-br from-[#B188FC] via-[#7E46DC] to-[#5B27B5] border-[#CFAFFF]/75 shadow-[0_10px_24px_-6px_rgba(91,39,181,0.4)]'
            : 'bg-gradient-to-br from-[#35D57C] via-[#11A353] to-[#087338] border-[#6DE7A3]/75 shadow-[0_10px_24px_-6px_rgba(8,115,56,0.4)]'
        }`}
      >
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/92 hover:bg-white text-slate-800 shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {isTendikMode ? (
            <TendikIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          ) : (
            <GuruIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white drop-shadow-[0_1px_2px_rgba(10,20,30,0.35)] leading-tight truncate">
              {roleTitle}
            </h1>
            <p className="text-xs text-white/90 mt-0.5 flex items-center gap-1.5 font-medium">
              <Users className="w-3.5 h-3.5 text-white shrink-0" />
              <span className="tabular-nums">
                Total: <strong className="text-white">{totalAll}</strong>{' '}
                {isTendikMode ? 'tendik' : 'guru'}
                {!isTendikMode && isOperator ? ' · Administrasi & Riwayat SK KGB' : ''}
              </span>
            </p>
          </div>
        </div>

        {isOperator && (
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-50 px-3 py-2 text-xs sm:text-sm font-bold text-[#17325C] shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Import Excel
            </button>
            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/92 hover:bg-white disabled:opacity-60 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-emerald-700" />
              {downloadingTemplate ? 'Mengunduh...' : 'Template Excel'}
            </button>
            <button
              type="button"
              disabled={exportingExcel || totalAll === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/92 hover:bg-white disabled:opacity-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#1D63D8]" />
              {exportingExcel ? 'Mengekspor...' : 'Export Excel'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTeacher(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F2A4D] hover:bg-[#17325C] border border-white/20 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah
            </button>
          </div>
        )}
      </div>

      {/* Notifikasi */}
      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm text-emerald-800"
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
          className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs sm:text-sm text-rose-700"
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

      {/* Dashboard KPI & Laporan KGB (Mode Data Guru - Operator) */}
      {showKgbFeatures && (
        <section aria-label="Ringkasan Administrasi KGB Guru" className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Total Guru Terdaftar
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-extrabold text-[#17325C] tabular-nums">
                {loadingKgb && !kgbOverview
                  ? '...'
                  : kgbOverview?.summary.totalTeachers ?? totalAll}
              </span>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Sudah Memiliki KGB
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
                {loadingKgb && !kgbOverview
                  ? '...'
                  : kgbOverview?.summary.withKgbCount ?? 0}
              </span>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4">
              <span className="text-[11px] font-semibold text-slate-500 block">
                Belum Memiliki KGB
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-extrabold text-slate-700 tabular-nums">
                {loadingKgb && !kgbOverview
                  ? '...'
                  : kgbOverview?.summary.withoutKgbCount ?? 0}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setOnlyApproachingKgb((prev) => !prev)}
              className={`text-left rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer ${
                onlyApproachingKgb
                  ? 'bg-amber-50 border-amber-300'
                  : 'bg-white border-slate-200/90 hover:bg-slate-50'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 flex items-center justify-between gap-1">
                <span>Mendekati KGB Berikutnya</span>
                <span className="text-[10px] font-bold text-[#1D63D8]">
                  {onlyApproachingKgb ? 'Aktif' : 'Filter'}
                </span>
              </span>
              <span className="mt-1 block text-xl sm:text-2xl font-extrabold text-amber-700 tabular-nums">
                {loadingKgb && !kgbOverview
                  ? '...'
                  : kgbOverview?.summary.approachingCount ?? 0}
              </span>
            </button>
          </div>

          {/* Bar Laporan & Cetak Resmi KGB */}
          <div className="rounded-2xl bg-white border border-slate-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs text-slate-600">
              <strong className="text-[#17325C]">Laporan &amp; Cetak KGB:</strong>{' '}
              Unduh rekap seluruh guru atau cetak laporan formal A4.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredTeachers.length === 0}
                onClick={() =>
                  setPrintRequest({
                    kind: 'daftar-guru',
                    teachers: filteredTeachers,
                    teacherSummaries: kgbOverview?.teacherSummaries || {},
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                Cetak Daftar Guru
              </button>
              <button
                type="button"
                disabled={filteredTeachers.length === 0}
                onClick={() =>
                  setPrintRequest({
                    kind: 'rekap-gaji',
                    teachers: filteredTeachers,
                    teacherSummaries: kgbOverview?.teacherSummaries || {},
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-[#1D63D8] cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Rekap Gaji Terakhir
              </button>
              <button
                type="button"
                disabled={exportingKgbExcel || totalAll === 0}
                onClick={handleExportKgbExcel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {exportingKgbExcel ? 'Mengekspor...' : 'Export Guru & KGB (.xlsx)'}
              </button>
            </div>
          </div>

          {/* Pengingat KGB Berikutnya */}
          {kgbOverview && kgbOverview.reminders.length > 0 && (
            <div className="rounded-2xl bg-white border border-amber-200/90 overflow-hidden">
              <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-200/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-4 h-4 text-amber-700 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                      Pengingat KGB Berikutnya ({kgbOverview.reminders.length} guru)
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      Siklus {kgbOverview.config.cycleMonths} bulan · Pengingat muncul{' '}
                      {kgbOverview.config.reminderDaysBefore} hari sebelum jatuh tempo ·{' '}
                      Pengingat bersifat administratif; tidak mengubah gaji atau menerbitkan SK secara otomatis.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenConfigModal}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Atur Jadwal
                  </button>
                  <button
                    type="button"
                    onClick={() => setReminderExpanded((prev) => !prev)}
                    className="rounded-lg border border-amber-300 bg-white hover:bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 cursor-pointer whitespace-nowrap"
                  >
                    {reminderExpanded ? 'Sembunyikan' : 'Tampilkan'}
                  </button>
                </div>
              </div>

              {reminderExpanded && (
                <div className="divide-y divide-slate-100">
                  {kgbOverview.reminders.map((rem) => (
                    <div
                      key={rem.teacherId}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">{rem.nama}</div>
                        <div className="text-[11px] text-slate-600">
                          NIP: <span className="font-mono">{rem.nip || '—'}</span>
                          <span aria-hidden="true"> · </span>
                          SK Terakhir: {rem.latestSkNumber} (TMT {formatDateId(rem.latestTmtKgb)})
                          <span aria-hidden="true"> · </span>
                          Gaji Pokok:{' '}
                          <strong className="tabular-nums">
                            {formatRupiah(rem.latestGajiPokok)}
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-bold tabular-nums text-[#17325C]">
                            Est. {formatDateId(rem.nextKgbDate)}
                          </div>
                          <div
                            className={`text-[11px] font-bold tabular-nums ${
                              rem.reminderStatus === 'JATUH_TEMPO'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {rem.reminderStatus === 'JATUH_TEMPO'
                              ? rem.daysUntilNextKgb === 0
                                ? 'Jatuh tempo hari ini'
                                : `Lewat ${Math.abs(rem.daysUntilNextKgb)} hari`
                              : `${rem.daysUntilNextKgb} hari lagi`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setKgbProfileTeacherId(rem.teacherId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
                        >
                          <FileClock className="w-3.5 h-3.5" />
                          Riwayat KGB
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {kgbOverview && kgbOverview.reminders.length === 0 && (
            <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Tidak ada guru yang mendekati jadwal KGB dalam{' '}
                <strong>{kgbOverview.config.reminderDaysBefore} hari</strong> ke depan
                (siklus <strong>{kgbOverview.config.cycleMonths} bulan</strong>).
              </span>
              <button
                type="button"
                onClick={handleOpenConfigModal}
                className="inline-flex items-center gap-1 text-[#1D63D8] hover:underline font-bold cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Pengaturan Pengingat
              </button>
            </div>
          )}
        </section>
      )}

      {/* Kolom Pencarian & Filter */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru, NIP, NUPTK, jabatan, atau email..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            value={selectedEmploymentStatus}
            onChange={(e) => setSelectedEmploymentStatus(e.target.value)}
            aria-label="Filter Status Kepegawaian"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">Semua Status Kepegawaian</option>
            {employmentStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            value={selectedPtkType}
            onChange={(e) => setSelectedPtkType(e.target.value)}
            aria-label="Filter Jenis PTK"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">Semua Jenis PTK</option>
            {ptkTypes.map((ptk) => (
              <option key={ptk} value={ptk}>
                {ptk}
              </option>
            ))}
          </select>
        </div>

        {showKgbFeatures && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-100">
            <select
              value={selectedGolongan}
              onChange={(e) => setSelectedGolongan(e.target.value)}
              aria-label="Filter Pangkat / Golongan"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Semua Pangkat / Golongan</option>
              {(kgbOverview?.availableGolongan || []).map((gol) => (
                <option key={gol} value={gol}>
                  Gol. {gol}
                </option>
              ))}
            </select>

            <select
              value={selectedTmtMonth}
              onChange={(e) => setSelectedTmtMonth(e.target.value)}
              aria-label="Filter TMT KGB (Bulan/Tahun)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Semua TMT KGB (Bulan/Tahun)</option>
              {(kgbOverview?.tmtMonths || []).map((ym) => (
                <option key={ym} value={ym}>
                  TMT {formatMonthYearId(ym)}
                </option>
              ))}
            </select>

            <select
              value={selectedSkYear}
              onChange={(e) => setSelectedSkYear(e.target.value)}
              aria-label="Filter Tahun SK"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Semua Tahun SK</option>
              {(kgbOverview?.availableSkYears || []).map((yr) => (
                <option key={yr} value={String(yr)}>
                  Tahun SK {yr}
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* Daftar Guru */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memuat data guru dari server...
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {totalAll === 0
              ? isTendikMode
                ? 'Belum ada data Tendik.'
                : 'Belum ada data guru.'
              : 'Tidak ada data yang sesuai dengan pencarian/filter.'}
          </p>
        </div>
      ) : (
        <>
          {/* Tabel Web / Tablet */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3">Nama Guru &amp; Jabatan</th>
                    <th className="px-4 py-3">NIP &amp; NUPTK</th>
                    <th className="px-4 py-3">Kepegawaian</th>
                    {showKgbFeatures && <th className="px-4 py-3">Riwayat KGB Terakhir</th>}
                    <th className="px-4 py-3">Akun</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredTeachers.map((t, index) => {
                    const sum = showKgbFeatures
                      ? kgbOverview?.teacherSummaries[t.id]
                      : undefined;
                    const latestKgb = sum?.latestKgb || null;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                          {t.no || index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{t.nama}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {t.jabatan || t.jenisPtk || 'Guru'}
                            {t.assignedClass ? ` · Kelas ${t.assignedClass}` : ''}
                            {t.tugasTambahan ? ` · ${t.tugasTambahan}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                          <div>NIP: {t.nip || '-'}</div>
                          <div className="text-slate-500 mt-0.5">
                            NUPTK: {t.nuptk || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-[#17325C]">
                            {t.statusKepegawaian || '-'}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Gol: {latestKgb?.golonganSesudah || t.pangkatGolongan || '-'}
                          </div>
                        </td>
                        {showKgbFeatures && (
                          <td className="px-4 py-3 text-xs">
                            {latestKgb ? (
                              <div>
                                <div className="font-bold text-emerald-700 tabular-nums">
                                  {formatRupiah(latestKgb.gajiPokokSesudah)}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                  TMT {formatDateId(latestKgb.tmtKgb)} · {sum?.totalKgb} SK
                                </div>
                                {sum?.reminderStatus === 'JATUH_TEMPO' ? (
                                  <div className="text-[11px] font-bold text-rose-700">
                                    KGB Jatuh Tempo
                                  </div>
                                ) : sum?.reminderStatus === 'MENDEKATI' ? (
                                  <div className="text-[11px] font-bold text-amber-700 tabular-nums">
                                    KGB {sum.daysUntilNextKgb} hari lagi
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Belum ada SK KGB
                              </span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <div className="text-xs text-slate-700 truncate max-w-[150px]">
                            {t.email || '-'}
                          </div>
                          <div className="mt-1">
                            {t.linkedAccountId ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                <UserCheck className="w-3 h-3" />
                                {t.linkedAccountUsername || 'Terhubung'}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Belum ada akun
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {showKgbFeatures && (
                              <button
                                type="button"
                                onClick={() => setKgbProfileTeacherId(t.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
                              >
                                <FileClock className="w-3.5 h-3.5" />
                                Riwayat KGB
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Detail
                            </button>
                            {isOperator && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenLinkModal({
                                      id: t.id,
                                      nama: t.nama,
                                      nip: t.nip,
                                      linkedAccountId: t.linkedAccountId,
                                    })
                                  }
                                  title="Hubungkan dengan Akun Login Guru"
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 cursor-pointer"
                                >
                                  <Link2 className="w-3.5 h-3.5" />
                                  Akun
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(t.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(t)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                                  aria-label={`Hapus ${t.nama}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Kartu Android / Mobile */}
          <div className="md:hidden space-y-3">
            {filteredTeachers.map((t, index) => {
              const sum = showKgbFeatures
                ? kgbOverview?.teacherSummaries[t.id]
                : undefined;
              const latestKgb = sum?.latestKgb || null;
              return (
                <article
                  key={t.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-slate-400">
                        No. {t.no || index + 1}
                      </span>
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {t.nama}
                      </h2>
                      <p className="text-xs font-semibold text-[#1D63D8] mt-0.5">
                        {t.jabatan || t.jenisPtk || 'Guru'} · {t.statusKepegawaian || '-'}
                      </p>
                      {t.assignedClass && (
                        <span className="mt-1 inline-block text-[11px] font-semibold text-slate-600">
                          Kelas {t.assignedClass}
                        </span>
                      )}
                    </div>
                    {t.linkedAccountId ? (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <UserCheck className="w-3 h-3" />
                        {t.linkedAccountUsername || 'Terhubung'}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] text-slate-400">
                        Belum ada akun
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div>
                      <span className="text-slate-500 block">NIP</span>
                      <span className="font-mono font-semibold text-slate-800 break-all">
                        {t.nip || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Golongan</span>
                      <span className="font-semibold text-slate-800">
                        {latestKgb?.golonganSesudah || t.pangkatGolongan || '-'}
                      </span>
                    </div>
                    {showKgbFeatures ? (
                      <>
                        <div>
                          <span className="text-slate-500 block">Gaji Pokok Terakhir</span>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {latestKgb ? formatRupiah(latestKgb.gajiPokokSesudah) : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">TMT KGB Terakhir</span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {latestKgb ? formatDateId(latestKgb.tmtKgb) : 'Belum ada SK'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="text-slate-500 block">NUPTK</span>
                          <span className="font-mono font-semibold text-slate-800 break-all">
                            {t.nuptk || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Email</span>
                          <span className="font-medium text-slate-800 break-all">
                            {t.email || '-'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {showKgbFeatures && (
                      <button
                        type="button"
                        onClick={() => setKgbProfileTeacherId(t.id)}
                        className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700 cursor-pointer"
                      >
                        <FileClock className="w-3.5 h-3.5" />
                        Riwayat KGB
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(t.id)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Detail
                    </button>
                    {isOperator && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenLinkModal({
                              id: t.id,
                              nama: t.nama,
                              nip: t.nip,
                              linkedAccountId: t.linkedAccountId,
                            })
                          }
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-700 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Akun
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(t.id)}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(t)}
                          className="min-h-[38px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                          aria-label={`Hapus ${t.nama}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Import Excel Data Guru */}
      {importOpen && isOperator && (
        <TeacherImportModal
          onClose={() => setImportOpen(false)}
          onImportCompleted={() => {
            setImportOpen(false);
            setSuccessMsg('Import Data Guru dari file Excel berhasil diselesaikan.');
            fetchList();
            loadKgbOverview();
          }}
        />
      )}

      {/* Modal Tambah / Edit Data Guru */}
      {formOpen && isOperator && (
        <TeacherFormModal
          existingTeacher={editingTeacher}
          zIndexClass="z-[65]"
          onClose={() => {
            setFormOpen(false);
            setEditingTeacher(null);
          }}
          onSaved={(saved) => {
            setFormOpen(false);
            setEditingTeacher(null);
            setSuccessMsg(`Data guru "${saved.nama}" berhasil disimpan.`);
            setKgbProfileRefreshKey((k) => k + 1);
            fetchList();
            loadKgbOverview();
          }}
        />
      )}

      {/* Modal Detail Data Guru */}
      {detailTeacher && (
        <TeacherDetailModal
          teacher={detailTeacher}
          userRole={userRole}
          onClose={() => setDetailTeacher(null)}
          onEdit={
            isOperator
              ? () => {
                  const target = detailTeacher;
                  setDetailTeacher(null);
                  setEditingTeacher(target);
                  setFormOpen(true);
                }
              : undefined
          }
          onOpenLinkModal={
            isOperator
              ? () =>
                  handleOpenLinkModal({
                    id: detailTeacher.id,
                    nama: detailTeacher.nama,
                    nip: detailTeacher.nip,
                    linkedAccountId: detailTeacher.linkedAccountId,
                  })
              : undefined
          }
          onOpenKgbProfile={
            showKgbFeatures
              ? () => {
                  const tid = detailTeacher.id;
                  setDetailTeacher(null);
                  setKgbProfileTeacherId(tid);
                }
              : undefined
          }
          onCreateAssignmentLetter={
            isOperator && onCreateLetterForTeacher
              ? () => {
                  const target = detailTeacher;
                  setDetailTeacher(null);
                  onCreateLetterForTeacher(target);
                }
              : undefined
          }
          onCreateSppd={
            isOperator && onCreateSppdForTeacher
              ? () => {
                  const target = detailTeacher;
                  setDetailTeacher(null);
                  onCreateSppdForTeacher(target);
                }
              : undefined
          }
        />
      )}

      {/* Modal Profil & Riwayat SK KGB Guru */}
      {kgbProfileTeacherId && showKgbFeatures && (
        <TeacherKgbProfileModal
          key={`${kgbProfileTeacherId}-${kgbProfileRefreshKey}`}
          teacherId={kgbProfileTeacherId}
          onClose={() => setKgbProfileTeacherId(null)}
          onEditTeacherIdentity={(teacherObj) => {
            setEditingTeacher(teacherObj);
            setFormOpen(true);
          }}
          onPrintReport={(req) => {
            setPrintRequest(req);
          }}
          onKgbChanged={() => {
            loadKgbOverview();
          }}
        />
      )}

      {/* Modal Pengaturan Jadwal Pengingat KGB */}
      <ModalShell
        isOpen={Boolean(configModalOpen && showKgbFeatures)}
        onClose={() => setConfigModalOpen(false)}
        disableClose={savingConfig}
        title="Pengaturan Pengingat KGB"
        subtitle="Atur perkiraan siklus berkala dan kapan pengingat mulai ditampilkan."
        titleId="kgb-config-modal-title"
        maxWidthClass="max-w-md"
        onSubmit={handleSaveReminderConfig}
        bodyClassName="p-4 sm:p-5 space-y-3.5"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => setConfigModalOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[40px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Siklus Periode KGB (Bulan)
          </label>
          <input
            type="number"
            min={6}
            max={120}
            required
            value={cycleMonthsInput}
            onChange={(e) => setCycleMonthsInput(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <span className="mt-1 block text-[11px] text-slate-500">
            Umumnya setiap 24 bulan (2 tahun) dari TMT KGB terakhir.
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tampilkan Pengingat Sebelum Jatuh Tempo (Hari)
          </label>
          <input
            type="number"
            min={1}
            max={365}
            required
            value={reminderDaysInput}
            onChange={(e) => setReminderDaysInput(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </ModalShell>

      {/* Modal Hubungkan Akun Login Guru */}
      <ModalShell
        isOpen={Boolean(linkTarget && isOperator)}
        onClose={() => setLinkTarget(null)}
        disableClose={linkingAccount}
        zIndexClass="z-[65]"
        title="Hubungkan Akun Login Guru"
        subtitle={
          linkTarget ? (
            <>
              Guru: <strong>{linkTarget.nama}</strong> · NIP:{' '}
              <strong>{linkTarget.nip || '—'}</strong>
            </>
          ) : undefined
        }
        titleId="modal-link-teacher-account-title"
        maxWidthClass="max-w-md"
        onSubmit={handleConfirmLinkAccount}
        bodyClassName="p-4 sm:p-5 space-y-3.5"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={linkingAccount}
              onClick={() => setLinkTarget(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={linkingAccount || loadingAccounts}
              className="min-h-[40px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {linkingAccount ? 'Menyimpan...' : 'Simpan Tautan'}
            </button>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Pilih Akun Login Guru
          </label>
          {loadingAccounts ? (
            <p className="text-xs text-slate-500 py-2">
              Memuat daftar akun guru...
            </p>
          ) : (
            <select
              value={selectedLinkAccountId}
              onChange={(e) => setSelectedLinkAccountId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">-- Tidak Dihubungkan / Lepas Tautan --</option>
              {availableAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.fullName} (@{acc.username})
                  {acc.nip ? ` · NIP: ${acc.nip}` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <p className="text-[11px] text-slate-500 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
          Sistem memvalidasi kecocokan NIP jika Data Guru dan Akun Login sama-sama
          memiliki NIP. Jika guru belum memiliki akun, buat terlebih dahulu melalui{' '}
          <strong>Pengaturan → Manajemen Akun Guru → Tambah Akun Guru</strong>.
        </p>
      </ModalShell>

      {/* Modal Konfirmasi Hapus Data Guru */}
      <ModalShell
        isOpen={Boolean(deleteTarget && isOperator)}
        onClose={() => setDeleteTarget(null)}
        disableClose={deleting}
        title="Hapus Data Guru"
        titleId="modal-delete-teacher-record-title"
        maxWidthClass="max-w-md"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
            <Trash2 className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-slate-700 leading-relaxed">
            Hapus data <strong>{deleteTarget.nama}</strong> beserta seluruh riwayat SK KGB terkait?
          </p>
        )}
      </ModalShell>
    </div>
  );
};
