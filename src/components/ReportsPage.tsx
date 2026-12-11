import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileWarning,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  DashboardDinasItem,
  DinasReportInputPayload,
  DinasReportRecord,
  DinasReportStatus,
} from '../types/dashboardInfo';
import {
  createDinasReport,
  deleteDinasReport,
  listDinasReports,
  updateDinasReport,
} from '../lib/dashboardInfoApi';
import {
  fetchReportCenterCategory,
  type ReportCenterCategoryId,
  type ReportCenterResponse,
} from '../lib/reportsCenterApi';
import {
  playDinasVoiceReminder,
  stopDinasVoiceReminder,
  unlockAudioOutput,
} from '../lib/dinasVoiceReminder';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface ReportsPageProps {
  onBack: () => void;
  canEdit?: boolean;
}

type ReportsTopTab = 'DINAS' | 'PUSAT';

const REPORT_CENTER_CATEGORIES: Array<{
  id: ReportCenterCategoryId;
  label: string;
}> = [
  { id: 'kesiswaan', label: 'Kesiswaan' },
  { id: 'guru', label: 'Guru & Pengajaran' },
  { id: 'kepegawaian', label: 'Kepegawaian & KGB' },
  { id: 'tata-usaha', label: 'Tata Usaha & Persuratan' },
  { id: 'sarpras', label: 'Sarpras & Perpustakaan' },
];

type ReportFilterTab =
  | 'ALL'
  | 'APPROACHING'
  | 'INCOMPLETE'
  | 'OVERDUE'
  | 'COMPLETED';

const STATUS_OPTIONS: Array<{ value: DinasReportStatus; label: string }> = [
  { value: 'BELUM_DIKERJAKAN', label: 'Belum Dikerjakan' },
  { value: 'SEDANG_DIKERJAKAN', label: 'Sedang Dikerjakan' },
  { value: 'SUDAH_SELESAI', label: 'Sudah Selesai' },
  { value: 'SUDAH_DIKIRIM', label: 'Sudah Dikirim' },
];

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function getTodayJakartaIsoClient(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

function diffDaysIsoClient(fromIso: string, toIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso) || !/^\d{4}-\d{2}-\d{2}$/.test(toIso)) {
    return null;
  }
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function formatDateId(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return '-';
  const month = INDONESIAN_MONTHS_SHORT[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${m[3]} ${month} ${m[1]}`;
}

interface ComputedReportMeta {
  record: DinasReportRecord;
  daysRemaining: number | null;
  isCompleted: boolean;
  isIncomplete: boolean;
  isOverdue: boolean;
  isDueToday: boolean;
  isApproachingDeadline: boolean;
  warningText: string;
  warningTone: 'overdue' | 'today' | 'approaching' | 'stopped' | 'normal';
}

function computeReportMeta(
  record: DinasReportRecord,
  todayIso: string
): ComputedReportMeta {
  const isCompleted =
    record.status === 'SUDAH_SELESAI' || record.status === 'SUDAH_DIKIRIM';
  const isIncomplete = !isCompleted;
  const daysRemaining = record.deadlineDate
    ? diffDaysIsoClient(todayIso, record.deadlineDate)
    : null;

  const isOverdue =
    isIncomplete && daysRemaining !== null && daysRemaining < 0;
  const isDueToday = isIncomplete && daysRemaining === 0;
  const isApproachingDeadline =
    isIncomplete &&
    daysRemaining !== null &&
    daysRemaining >= 0 &&
    daysRemaining <= 7;

  let warningText = 'Tidak ada batas deadline';
  let warningTone: ComputedReportMeta['warningTone'] = 'normal';

  if (isCompleted) {
    warningText =
      record.status === 'SUDAH_DIKIRIM'
        ? 'Laporan sudah dikirim — peringatan selesai'
        : 'Laporan sudah selesai — peringatan deadline dihentikan';
    warningTone = 'stopped';
  } else if (isOverdue && daysRemaining !== null) {
    warningText = `Terlambat ${Math.abs(daysRemaining)} hari dari batas waktu`;
    warningTone = 'overdue';
  } else if (isDueToday) {
    warningText = 'Harus diselesaikan & dikirim hari ini';
    warningTone = 'today';
  } else if (isApproachingDeadline && daysRemaining !== null) {
    warningText = `Segera jatuh tempo (${daysRemaining} hari lagi)`;
    warningTone = 'approaching';
  } else if (daysRemaining !== null && daysRemaining > 7) {
    warningText = `Batas waktu ${daysRemaining} hari lagi`;
    warningTone = 'normal';
  }

  return {
    record,
    daysRemaining,
    isCompleted,
    isIncomplete,
    isOverdue,
    isDueToday,
    isApproachingDeadline,
    warningText,
    warningTone,
  };
}

function getStatusClasses(status: DinasReportStatus): string {
  switch (status) {
    case 'SUDAH_DIKIRIM':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'SUDAH_SELESAI':
      return 'bg-sky-50 text-sky-900 border-sky-200';
    case 'SEDANG_DIKERJAKAN':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    default:
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

interface ReportFormState {
  documentName: string;
  recipient: string;
  reportDate: string;
  deadlineDate: string;
  status: DinasReportStatus;
  sentDate: string;
  notes: string;
}

function createEmptyFormState(todayIso: string): ReportFormState {
  return {
    documentName: '',
    recipient: '',
    reportDate: todayIso,
    deadlineDate: '',
    status: 'BELUM_DIKERJAKAN',
    sentDate: '',
    notes: '',
  };
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  onBack,
  canEdit = true,
}) => {
  const todayIso = getTodayJakartaIsoClient();
  const [topTab, setTopTab] = useState<ReportsTopTab>('DINAS');
  const [centerCategory, setCenterCategory] =
    useState<ReportCenterCategoryId>('kesiswaan');
  const [centerData, setCenterData] = useState<ReportCenterResponse | null>(null);
  const [centerLoading, setCenterLoading] = useState(false);
  const [centerError, setCenterError] = useState<string | null>(null);

  const [reports, setReports] = useState<DinasReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ReportFilterTab>('ALL');
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DinasReportRecord | null>(
    null
  );
  const [formState, setFormState] = useState<ReportFormState>(() =>
    createEmptyFormState(todayIso)
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DinasReportRecord | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const loadCenterReport = useCallback(async (category: ReportCenterCategoryId) => {
    setCenterLoading(true);
    setCenterError(null);
    try {
      const data = await fetchReportCenterCategory(category);
      setCenterData(data);
    } catch (err) {
      setCenterError(
        err instanceof Error ? err.message : 'Gagal memuat pusat laporan.'
      );
    } finally {
      setCenterLoading(false);
    }
  }, []);

  useEffect(() => {
    if (topTab === 'PUSAT') {
      void loadCenterReport(centerCategory);
    }
  }, [topTab, centerCategory, loadCenterReport]);

  const loadReports = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const data = await listDinasReports();
      setReports(data);
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat daftar laporan.'
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadReports(false);
    const unsubscribe = subscribeAppDataUpdated(() => void loadReports(true), {
      intervalMs: 25_000,
    });
    return () => {
      unsubscribe();
      stopDinasVoiceReminder();
    };
  }, [loadReports]);

  const enrichedReports = useMemo(() => {
    return reports
      .map((rec) => computeReportMeta(rec, todayIso))
      .sort((a, b) => {
        const rank = (m: ComputedReportMeta) => {
          if (m.isOverdue) return 0;
          if (m.isDueToday) return 1;
          if (m.isApproachingDeadline) return 2;
          if (m.record.status === 'BELUM_DIKERJAKAN') return 3;
          if (m.record.status === 'SEDANG_DIKERJAKAN') return 4;
          if (m.record.status === 'SUDAH_SELESAI') return 5;
          return 6;
        };
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        if (a.record.deadlineDate && b.record.deadlineDate) {
          const cmp = a.record.deadlineDate.localeCompare(b.record.deadlineDate);
          if (cmp !== 0) return cmp;
        }
        return (
          Date.parse(b.record.updatedAt) - Date.parse(a.record.updatedAt)
        );
      });
  }, [reports, todayIso]);

  const summaryCounts = useMemo(() => {
    return {
      all: enrichedReports.length,
      approaching: enrichedReports.filter((m) => m.isApproachingDeadline).length,
      incomplete: enrichedReports.filter((m) => m.isIncomplete).length,
      overdue: enrichedReports.filter((m) => m.isOverdue).length,
      completed: enrichedReports.filter((m) => m.isCompleted).length,
    };
  }, [enrichedReports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedReports.filter((meta) => {
      if (activeFilter === 'APPROACHING' && !meta.isApproachingDeadline) {
        return false;
      }
      if (activeFilter === 'INCOMPLETE' && !meta.isIncomplete) {
        return false;
      }
      if (activeFilter === 'OVERDUE' && !meta.isOverdue) {
        return false;
      }
      if (activeFilter === 'COMPLETED' && !meta.isCompleted) {
        return false;
      }
      if (!q) return true;
      const rec = meta.record;
      return (
        rec.documentName.toLowerCase().includes(q) ||
        rec.recipient.toLowerCase().includes(q) ||
        rec.notes.toLowerCase().includes(q)
      );
    });
  }, [enrichedReports, activeFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormState(createEmptyFormState(todayIso));
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (rec: DinasReportRecord) => {
    setEditingRecord(rec);
    setFormState({
      documentName: rec.documentName,
      recipient: rec.recipient,
      reportDate: rec.reportDate || todayIso,
      deadlineDate: rec.deadlineDate,
      status: rec.status,
      sentDate: rec.sentDate,
      notes: rec.notes,
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setIsFormOpen(false);
    setEditingRecord(null);
    setFormError(null);
  };

  const handleStatusFieldChange = (nextStatus: DinasReportStatus) => {
    setFormState((prev) => ({
      ...prev,
      status: nextStatus,
      sentDate:
        nextStatus === 'SUDAH_DIKIRIM' ? prev.sentDate || todayIso : '',
    }));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.documentName.trim()) {
      setFormError('Nama laporan / nama dokumen wajib diisi.');
      return;
    }
    if (!formState.recipient.trim()) {
      setFormError('Tujuan pengiriman (instansi / pihak tujuan) wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: DinasReportInputPayload = {
      documentName: formState.documentName.trim(),
      recipient: formState.recipient.trim(),
      reportDate: formState.reportDate.trim() || todayIso,
      deadlineDate: formState.deadlineDate.trim(),
      status: formState.status,
      sentDate:
        formState.status === 'SUDAH_DIKIRIM'
          ? formState.sentDate.trim() || todayIso
          : formState.sentDate.trim(),
      notes: formState.notes.trim(),
    };

    try {
      if (editingRecord) {
        const updated = await updateDinasReport(editingRecord.id, payload);
        setReports((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        setSuccessMsg(
          `Laporan "${updated.documentName}" diperbarui dan tersinkron ke Dashboard Informasi.`
        );
      } else {
        const created = await createDinasReport(payload);
        setReports((prev) => [created, ...prev]);
        setSuccessMsg(
          `Laporan "${created.documentName}" ditambahkan dan langsung tampil di Dashboard Informasi.`
        );
      }
      setIsFormOpen(false);
      setEditingRecord(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data laporan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    record: DinasReportRecord,
    nextStatus: DinasReportStatus
  ) => {
    setUpdatingStatusId(record.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await updateDinasReport(record.id, {
        status: nextStatus,
        sentDate:
          nextStatus === 'SUDAH_DIKIRIM'
            ? record.sentDate || todayIso
            : '',
      });
      setReports((prev) =>
        prev.map((item) => (item.id === record.id ? updated : item))
      );
      setSuccessMsg(
        nextStatus === 'SUDAH_SELESAI' || nextStatus === 'SUDAH_DIKIRIM'
          ? `Status "${record.documentName}" diperbarui. Peringatan deadline dihentikan.`
          : `Status "${record.documentName}" diperbarui.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah status laporan.'
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteDinasReport(deleteTarget.id);
      setReports((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setSuccessMsg(`Laporan "${deleteTarget.documentName}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus laporan.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleTestVoiceReminder = async () => {
    if (isTestingVoice) return;
    setIsTestingVoice(true);
    setErrorMsg(null);
    try {
      await unlockAudioOutput();
      const unsentItems: DashboardDinasItem[] = enrichedReports
        .filter(
          (m) =>
            !m.isCompleted &&
            m.record.status !== 'SUDAH_SELESAI' &&
            m.record.status !== 'SUDAH_DIKIRIM'
        )
        .map((m) => ({
          id: m.record.id,
          documentName: m.record.documentName,
          recipient: m.record.recipient || 'Dinas Pendidikan',
          reportDate: m.record.reportDate,
          deadlineDate: m.record.deadlineDate,
          status: m.record.status,
          notes: m.record.notes,
          sentDate: m.record.sentDate,
          sourceType: 'MANUAL_DINAS',
          isNotStarted: m.record.status === 'BELUM_DIKERJAKAN',
          isIncomplete: m.isIncomplete,
          isCompleted: m.isCompleted,
          isUnsent: m.isIncomplete,
          isOverdue: m.isOverdue,
          isApproachingDeadline: m.isApproachingDeadline,
          daysRemaining: m.daysRemaining,
          updatedAt: m.record.updatedAt,
        }));
      const result = await playDinasVoiceReminder(unsentItems, { isTest: true });
      if (result.voicePlayed) {
        setSuccessMsg('Tes suara pengingat berhasil diputar.');
      } else {
        setErrorMsg(
          result.errorMessage ||
            'Bel berbunyi, tetapi suara pembacaan tidak dapat diputar di browser ini.'
        );
      }
    } finally {
      setIsTestingVoice(false);
    }
  };

  const handleDownloadExcel = () => {
    downloadWorkbookXlsx({
      filename: `laporan-dinas-${todayIso}.xlsx`,
      sheets: [
        {
          name: 'Laporan Dinas',
          title: 'DAFTAR LAPORAN & DEADLINE DINAS',
          subtitle: `Total: ${summaryCounts.all} | Terlambat: ${summaryCounts.overdue} | Mendekati: ${summaryCounts.approaching} | Selesai/Dikirim: ${summaryCounts.completed}`,
          headers: [
            'No',
            'Nama Laporan / Dokumen',
            'Tujuan Pengiriman',
            'Tanggal Dibuat',
            'Tanggal Deadline',
            'Tanggal Pengiriman',
            'Status',
            'Keterangan Deadline',
            'Catatan',
          ],
          rows: filteredReports.map((meta, idx) => {
            const r = meta.record;
            const statusLabel =
              STATUS_OPTIONS.find((opt) => opt.value === r.status)?.label || r.status;
            return [
              idx + 1,
              r.documentName,
              r.recipient || '-',
              r.reportDate || '-',
              r.deadlineDate || '-',
              r.sentDate || '-',
              statusLabel,
              meta.warningText,
              r.notes || '-',
            ];
          }),
        },
      ],
    });
    setSuccessMsg('Daftar laporan dinas berhasil diunduh (.xlsx).');
  };

  const handleShareWhatsApp = () => {
    const itemLines = filteredReports.slice(0, 12).map((meta, idx) => {
      const r = meta.record;
      const statusLabel =
        STATUS_OPTIONS.find((opt) => opt.value === r.status)?.label || r.status;
      const dl = r.deadlineDate ? formatDateId(r.deadlineDate) : 'Tanpa deadline';
      return `${idx + 1}. *${r.documentName}* (${statusLabel})\n   Tujuan: ${r.recipient || '-'} · Deadline: ${dl}\n   Info: ${meta.warningText}`;
    });

    const message = formatWhatsAppReport({
      title: 'LAPORAN & DEADLINE PENGIRIMAN DINAS',
      subtitle: `Total: ${summaryCounts.all} | Terlambat: ${summaryCounts.overdue} | Mendekati: ${summaryCounts.approaching} | Belum Selesai: ${summaryCounts.incomplete}`,
      lines: [
        ...(itemLines.length > 0
          ? itemLines
          : ['Belum ada data laporan pada filter saat ini.']),
        filteredReports.length > 12
          ? `... dan ${filteredReports.length - 12} laporan lainnya.`
          : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });

    setSharePayload({
      title: 'Bagikan Daftar Laporan Dinas ke WhatsApp',
      subtitle: `${filteredReports.length} laporan terfilter`,
      message,
      downloadFilename: `laporan-dinas-${todayIso}`,
    });
  };

  const handleDownloadCenterExcel = () => {
    if (!centerData) return;
    downloadWorkbookXlsx({
      filename: `pusat-laporan-${centerData.category}-${todayIso}.xlsx`,
      sheets: [
        {
          name: centerData.category.toUpperCase().slice(0, 31),
          title: centerData.title.toUpperCase(),
          subtitle: `${centerData.schoolName || 'Sekolah'} · Tahun Pelajaran ${centerData.academicYear || '-'}`,
          headers: centerData.columns,
          rows: centerData.rows.map((row) => {
            const vals = Object.values(row);
            return centerData.columns.map((col, cIdx) => {
              const val = row[col] !== undefined ? row[col] : vals[cIdx];
              return val === undefined || val === null || val === '' ? '-' : val;
            });
          }),
        },
      ],
    });
    setSuccessMsg(`Laporan "${centerData.title}" berhasil diunduh (.xlsx).`);
  };

  return (
    <div className="py-5 sm:py-7 space-y-5">
      {/* Header */}
      <div className="print-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
            aria-label="Kembali ke Menu Utama"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#17325C]">
            Pusat Laporan &amp; Deadline Dinas
          </h1>
        </div>

        {topTab === 'DINAS' ? (
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-2.5 text-xs font-bold text-[#17325C] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#17325C] shrink-0" />
              <span>Unduh</span>
            </button>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 text-xs font-bold text-emerald-800 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Kirim WA</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestVoiceReminder()}
              disabled={isTestingVoice}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-2.5 text-xs font-bold text-[#17325C] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#1D63D8] shrink-0" />
              <span>{isTestingVoice ? 'Putar...' : 'Uji Suara'}</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-2.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Tambah</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!centerData || centerLoading}
              onClick={handleDownloadCenterExcel}
              className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 text-xs font-bold text-[#17325C] shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Unduh Excel</span>
            </button>
            <button
              type="button"
              disabled={!centerData || centerLoading}
              onClick={() => window.print()}
              className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-50 px-3.5 text-xs font-bold text-white shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak / PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* Tab Utama Laporan */}
      <div className="print-hidden inline-flex rounded-2xl bg-white border border-slate-200 p-1.5 shadow-xs gap-1">
        <button
          type="button"
          onClick={() => setTopTab('DINAS')}
          className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            topTab === 'DINAS'
              ? 'bg-[#1D63D8] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Monitor Deadline Dinas
        </button>
        <button
          type="button"
          onClick={() => setTopTab('PUSAT')}
          className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            topTab === 'PUSAT'
              ? 'bg-[#1D63D8] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Pusat Laporan Terpadu
        </button>
      </div>

      {topTab === 'PUSAT' ? (
        <div className="space-y-4">
          <div className="print-hidden rounded-2xl bg-white border border-slate-200/90 p-2 shadow-xs overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              {REPORT_CENTER_CATEGORIES.map((cat) => {
                const active = centerCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCenterCategory(cat.id)}
                    className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#17325C] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {centerError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{centerError}</span>
            </div>
          )}

          {centerLoading ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
              <span className="text-sm font-medium">Menyiapkan rekap laporan terpadu...</span>
            </div>
          ) : centerData ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#17325C]">
                      {centerData.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {centerData.schoolName} · Tahun Pelajaran {centerData.academicYear}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    Total Baris: {centerData.rows.length}
                  </span>
                </div>

                {Object.keys(centerData.summary || {}).length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {Object.entries(centerData.summary).map(([key, val]) => (
                      <div
                        key={key}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                      >
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">
                          {key.replace(/([A-Z])/g, ' $1').trim()}
                        </div>
                        <div className="mt-0.5 text-lg font-extrabold text-[#17325C] tabular-nums">
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {centerData.rows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center text-sm font-semibold text-slate-600">
                    Belum ada data pada kategori laporan ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          {centerData.columns.map((col) => (
                            <th key={col} className="px-3.5 py-2.5 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {centerData.rows.map((row, idx) => {
                          const vals = Object.values(row);
                          return (
                            <tr key={idx} className="hover:bg-slate-50/70">
                              {centerData.columns.map((col, cIdx) => {
                                const rawVal =
                                  row[col] !== undefined ? row[col] : vals[cIdx];
                                return (
                                  <td
                                    key={col}
                                    className="px-3.5 py-2.5 text-slate-800 tabular-nums whitespace-nowrap"
                                  >
                                    {rawVal !== undefined &&
                                    rawVal !== null &&
                                    rawVal !== ''
                                      ? String(rawVal)
                                      : '-'}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <>

      {/* Ringkasan Status & Filter Cepat */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          {
            key: 'ALL' as const,
            label: 'Semua Laporan',
            count: summaryCounts.all,
            tone: 'border-slate-200 bg-white text-slate-900',
            activeTone: 'border-[#1D63D8] bg-blue-50/70 text-[#17325C] ring-2 ring-[#1D63D8]/20',
          },
          {
            key: 'APPROACHING' as const,
            label: 'Mendekati Deadline',
            count: summaryCounts.approaching,
            tone: 'border-slate-200 bg-white text-amber-800',
            activeTone: 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-500/20',
          },
          {
            key: 'INCOMPLETE' as const,
            label: 'Belum Selesai',
            count: summaryCounts.incomplete,
            tone: 'border-slate-200 bg-white text-slate-900',
            activeTone: 'border-indigo-500 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-500/20',
          },
          {
            key: 'OVERDUE' as const,
            label: 'Terlambat',
            count: summaryCounts.overdue,
            tone: 'border-slate-200 bg-white text-rose-700',
            activeTone: 'border-rose-500 bg-rose-50 text-rose-950 ring-2 ring-rose-500/20',
          },
          {
            key: 'COMPLETED' as const,
            label: 'Selesai / Dikirim',
            count: summaryCounts.completed,
            tone: 'border-slate-200 bg-white text-emerald-700',
            activeTone: 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20',
          },
        ].map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveFilter(tab.key)}
              className={`min-h-[68px] rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                isActive ? tab.activeTone : `${tab.tone} hover:bg-slate-50`
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {tab.label}
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums">
                {tab.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bilah Pencarian & Sinkronisasi */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari laporan atau tujuan..."
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
        </div>

        {/* Daftar Laporan */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
            <span className="text-sm font-medium">Memuat data laporan...</span>
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center space-y-2">
            <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              {reports.length === 0
                ? 'Belum ada laporan'
                : 'Tidak ada laporan yang cocok'}
            </p>
            {reports.length === 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Laporan Pertama
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((meta) => {
              const item = meta.record;
              const isBusy = updatingStatusId === item.id;
              const borderClass =
                meta.warningTone === 'overdue'
                  ? 'border-rose-200 bg-rose-50/25'
                  : meta.warningTone === 'today' ||
                      meta.warningTone === 'approaching'
                    ? 'border-amber-200 bg-amber-50/25'
                    : 'border-slate-200 bg-white';

              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 transition-colors ${borderClass}`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                            {item.documentName}
                          </h2>
                          <p className="text-xs sm:text-sm font-semibold text-[#17325C] mt-0.5">
                            Tujuan: {item.recipient || 'Belum diisi'}
                          </p>
                        </div>
                      </div>

                      {/* Bar Peringatan Deadline */}
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                          meta.warningTone === 'overdue'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : meta.warningTone === 'today'
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : meta.warningTone === 'approaching'
                                ? 'bg-amber-50 text-amber-900 border-amber-300'
                                : meta.warningTone === 'stopped'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {meta.warningTone === 'overdue' ||
                        meta.warningTone === 'today' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : meta.warningTone === 'approaching' ? (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        ) : meta.warningTone === 'stopped' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{meta.warningText}</span>
                      </div>

                      {/* Detail Tanggal & Catatan */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs text-slate-600 tabular-nums">
                        <div>
                          <span className="text-slate-500">Tanggal Dibuat: </span>
                          <strong className="text-slate-800">
                            {formatDateId(item.reportDate)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Tanggal Deadline: </span>
                          <strong
                            className={
                              meta.isOverdue
                                ? 'text-rose-700'
                                : meta.isApproachingDeadline
                                  ? 'text-amber-800'
                                  : 'text-slate-800'
                            }
                          >
                            {item.deadlineDate
                              ? formatDateId(item.deadlineDate)
                              : 'Tidak ditentukan'}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Tanggal Pengiriman: </span>
                          <strong className="text-slate-800">
                            {item.sentDate
                              ? formatDateId(item.sentDate)
                              : item.status === 'SUDAH_DIKIRIM'
                                ? 'Hari ini'
                                : '-'}
                          </strong>
                        </div>
                      </div>

                      {item.notes && (
                        <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                          <span className="font-semibold text-slate-700">Catatan: </span>
                          {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Aksi Status & Edit/Hapus */}
                    {canEdit && (
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 pt-1 lg:pt-0">
                        <select
                          aria-label={`Ubah status ${item.documentName}`}
                          value={item.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleQuickStatusChange(
                              item,
                              e.target.value as DinasReportStatus
                            )
                          }
                          className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer focus:outline-none disabled:opacity-60 ${getStatusClasses(
                            item.status
                          )}`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.documentName}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="sm:hidden lg:inline">Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Hapus ${item.documentName}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal Tambah / Edit Laporan */}
      <ModalShell
        isOpen={isFormOpen}
        onClose={closeFormModal}
        maxWidthClass="max-w-xl"
        titleId="report-form-modal-title"
        title={editingRecord ? 'Edit Data Laporan' : 'Tambah Laporan Baru'}
        subtitle="Data tersimpan ke database online dan langsung sinkron ke Dashboard Informasi."
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center shrink-0">
            {editingRecord ? (
              <Pencil className="w-4 h-4" />
            ) : (
              <Plus className="w-5 h-5" />
            )}
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              form="report-crud-form"
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving
                ? 'Menyimpan...'
                : editingRecord
                  ? 'Simpan Perubahan'
                  : 'Simpan Laporan'}
            </button>
          </div>
        }
      >
        <form id="report-crud-form" onSubmit={handleSubmitForm} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="report-document-name"
              className="block text-xs font-bold text-slate-700"
            >
              Nama Laporan / Nama Dokumen <span className="text-rose-600">*</span>
            </label>
            <input
              id="report-document-name"
              type="text"
              required
              value={formState.documentName}
              onChange={(e) =>
                setFormState((p) => ({ ...p, documentName: e.target.value }))
              }
              placeholder="Contoh: Laporan Bulanan Sekolah / Rekap Absensi Bulanan"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="report-recipient"
              className="block text-xs font-bold text-slate-700"
            >
              Tujuan Pengiriman (Instansi / Pihak Tujuan){' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              id="report-recipient"
              type="text"
              required
              value={formState.recipient}
              onChange={(e) =>
                setFormState((p) => ({ ...p, recipient: e.target.value }))
              }
              placeholder="Contoh: Dinas Pendidikan / Korwil Pendidikan / Pengawas Sekolah"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="report-created-date"
                className="block text-xs font-bold text-slate-700"
              >
                Tanggal Dibuat
              </label>
              <input
                id="report-created-date"
                type="date"
                value={formState.reportDate}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, reportDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-deadline-date"
                className="block text-xs font-bold text-slate-700"
              >
                Tanggal Deadline / Batas Pengiriman
              </label>
              <input
                id="report-deadline-date"
                type="date"
                value={formState.deadlineDate}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, deadlineDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-status"
                className="block text-xs font-bold text-slate-700"
              >
                Status Laporan
              </label>
              <select
                id="report-status"
                value={formState.status}
                onChange={(e) =>
                  handleStatusFieldChange(e.target.value as DinasReportStatus)
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="report-sent-date"
                className="block text-xs font-bold text-slate-700"
              >
                Tanggal Pengiriman{' '}
                <span className="font-normal text-slate-400">(jika sudah dikirim)</span>
              </label>
              <input
                id="report-sent-date"
                type="date"
                value={formState.sentDate}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, sentDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="report-notes"
              className="block text-xs font-bold text-slate-700"
            >
              Catatan / Keterangan
            </label>
            <textarea
              id="report-notes"
              rows={3}
              value={formState.notes}
              onChange={(e) =>
                setFormState((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="Contoh: Lampirkan tanda terima berkas dan tanda tangan Kepala Sekolah."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Konfirmasi Hapus */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidthClass="max-w-md"
        titleId="report-delete-modal-title"
        title="Hapus Data Laporan"
        subtitle="Tindakan ini akan menghapus laporan dari daftar dan Dashboard Informasi."
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
            <FileWarning className="w-5 h-5" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {deleting ? 'Menghapus...' : 'Hapus Laporan'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700">
          Apakah Anda yakin ingin menghapus laporan{' '}
          <strong className="text-slate-900">
            {deleteTarget?.documentName}
          </strong>
          ?
        </p>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
