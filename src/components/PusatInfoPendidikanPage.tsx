import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Filter,
  Globe,
  History,
  Info,
  Landmark,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import {
  OFFICIAL_INFO_CATEGORIES,
  OFFICIAL_INFO_CATEGORY_LABEL,
  OFFICIAL_INFO_STATUS_META,
  OFFICIAL_SEARCH_DISCLAIMER,
  PRIORITIZED_OFFICIAL_SOURCES,
  type OfficialEduInfoItem,
  type OfficialInfoCategory,
  type OfficialInfoSearchAnswer,
  type OfficialInfoStatePayload,
  type OfficialInfoStatus,
  type OfficialRefreshPhase,
  type OfficialRefreshProgressState,
  type OfficialSchedulerInterval,
} from '../types/officialEduInfo';
import {
  askOfficialEduInfo,
  fetchOfficialEduInfoState,
  markAllOfficialEduInfoRead,
  pollOfficialEduInfoProgress,
  startOfficialEduInfoRefresh,
  updateOfficialEduInfoItem,
  updateOfficialScheduler,
} from '../lib/officialEduInfoApi';
import { ModalShell } from './ModalShell';
import { subscribeAppDataUpdated } from '../lib/liveSync';

interface PusatInfoPendidikanPageProps {
  canConfigureScheduler?: boolean;
  onBack: () => void;
}

type InfoSubTab = 'ALL' | 'PIP' | 'BOS_ARKAS' | 'HISTORY';

const REFRESH_STEPS: Array<{ phase: OfficialRefreshPhase; label: string }> = [
  { phase: 'CONTACTING_SOURCES', label: 'Sedang menghubungi sumber resmi' },
  { phase: 'SEARCHING_INFO', label: 'Sedang mencari informasi' },
  { phase: 'CHECKING_DATES', label: 'Sedang memeriksa tanggal publikasi' },
  { phase: 'COMPARING_INFO', label: 'Sedang membandingkan informasi' },
  { phase: 'DONE', label: 'Selesai memperbarui' },
];

const PIP_SCOPE_LABEL: Record<string, string> = {
  NASIONAL: 'Ketentuan & Jadwal Nasional',
  DAERAH: 'Pengumuman Daerah / Tahapan',
  REKENING_INDIVIDU: 'Cek Rekening Individu (SIPINTAR)',
  UMUM: 'Informasi Kebijakan PIP',
};

const SCHEDULER_OPTIONS: Array<{
  value: OfficialSchedulerInterval;
  label: string;
}> = [
  { value: 'MANUAL', label: 'Manual saja (hanya saat tombol ditekan)' },
  { value: '6H', label: 'Otomatis setiap 6 jam' },
  { value: '12H', label: 'Otomatis setiap 12 jam' },
  { value: '24H', label: 'Otomatis harian (setiap 24 jam)' },
];

function toSafeHttpUrl(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatDateId(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  const parsed = Date.parse(val);
  if (Number.isNaN(parsed)) return val;
  return new Date(parsed).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildCopyText(item: OfficialEduInfoItem): string {
  const statusLabel = OFFICIAL_INFO_STATUS_META[item.status]?.label || item.status;
  const catLabel = OFFICIAL_INFO_CATEGORY_LABEL[item.category] || item.category;
  const lines = [
    `*${item.title}*`,
    `Kategori: ${catLabel} | Status: ${statusLabel}`,
    `Instansi: ${item.agency}`,
    item.regulationNumber ? `Nomor Peraturan/Surat: ${item.regulationNumber}` : '',
    `Tanggal Terbit: ${formatDateId(item.publishedDate)}${item.updatedDate ? ` | Diperbarui: ${formatDateId(item.updatedDate)}` : ''}`,
    '',
    item.aiSummary || item.originalExcerpt,
    '',
    `Sumber Resmi: ${item.officialUrl}`,
    item.pdfUrl ? `Dokumen PDF Resmi: ${item.pdfUrl}` : '',
  ].filter(Boolean);
  return lines.join('\n');
}

function getPhaseRank(phase: OfficialRefreshPhase): number {
  const idx = REFRESH_STEPS.findIndex((s) => s.phase === phase);
  return idx >= 0 ? idx : -1;
}

export const PusatInfoPendidikanPage: React.FC<PusatInfoPendidikanPageProps> = ({
  canConfigureScheduler = false,
  onBack,
}) => {
  const [state, setState] = useState<OfficialInfoStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<InfoSubTab>('ALL');
  const [progress, setProgress] = useState<OfficialRefreshProgressState | null>(null);
  const [refreshSubmitting, setRefreshSubmitting] = useState(false);

  // Filters
  const [filterText, setFilterText] = useState('');
  const [filterCategory, setFilterCategory] = useState<'ALL' | OfficialInfoCategory>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | OfficialInfoStatus>('ALL');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Natural language Q&A
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<OfficialInfoSearchAnswer | null>(null);

  // Modals & UI feedback
  const [selectedItem, setSelectedItem] = useState<OfficialEduInfoItem | null>(null);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [expandedRunIds, setExpandedRunIds] = useState<Record<string, boolean>>({});
  const [schedulerSaving, setSchedulerSaving] = useState(false);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadState = useCallback(async () => {
    try {
      const payload = await fetchOfficialEduInfoState();
      setState(payload);
      setProgress(payload.progress);
      setPageError(null);
      return payload;
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat Pusat Informasi Pendidikan Resmi.'
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const startPollingProgress = useCallback(() => {
    clearPolling();
    pollTimerRef.current = window.setInterval(() => {
      pollOfficialEduInfoProgress()
        .then((nextProgress) => {
          setProgress(nextProgress);
          if (!nextProgress.running) {
            clearPolling();
            void loadState();
          }
        })
        .catch(() => {
          clearPolling();
        });
    }, 700);
  }, [clearPolling, loadState]);

  useEffect(() => {
    let mounted = true;
    loadState().then((payload) => {
      if (!mounted || !payload) return;
      if (payload.progress?.running) {
        startPollingProgress();
      }
    });
    return () => {
      mounted = false;
      clearPolling();
    };
  }, [clearPolling, loadState, startPollingProgress]);

  useEffect(() => {
    const isRunning = Boolean(refreshSubmitting || progress?.running);
    return subscribeAppDataUpdated(
      () => {
        if (!isRunning) {
          void loadState();
        }
      },
      { refreshOnFocus: false, refreshOnVisible: false }
    );
  }, [loadState, refreshSubmitting, progress?.running]);

  const handleTriggerRefresh = async () => {
    setPageError(null);
    setNoticeText(null);
    setRefreshSubmitting(true);
    try {
      const res = await startOfficialEduInfoRefresh(true);
      if (res.progress) {
        setProgress(res.progress);
      }
      startPollingProgress();
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungi server untuk menyegarkan informasi resmi.'
      );
    } finally {
      setRefreshSubmitting(false);
    }
  };

  const handleAskQuestion = async (customQuestion?: string) => {
    const q = (customQuestion ?? questionInput).trim();
    if (q.length < 3) {
      setAskError('Tuliskan pertanyaan minimal 3 karakter.');
      return;
    }
    if (customQuestion) {
      setQuestionInput(customQuestion);
    }
    setAskError(null);
    setAsking(true);
    try {
      const answer = await askOfficialEduInfo(q);
      setAskResult(answer);
    } catch (err) {
      setAskError(
        err instanceof Error
          ? err.message
          : 'Gagal mencari jawaban dari sumber informasi resmi.'
      );
    } finally {
      setAsking(false);
    }
  };

  const handleToggleFlag = async (
    item: OfficialEduInfoItem,
    patch: { isRead?: boolean; isFavorite?: boolean }
  ) => {
    try {
      const res = await updateOfficialEduInfoItem(item.id, patch);
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          unreadNewCount: res.unreadNewCount,
          items: prev.items.map((it) => (it.id === item.id ? res.item : it)),
        };
      });
      if (selectedItem?.id === item.id) {
        setSelectedItem(res.item);
      }
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Gagal memperbarui status informasi.'
      );
    }
  };

  const handleOpenDetail = (item: OfficialEduInfoItem) => {
    setSelectedItem(item);
    if (!item.isRead) {
      void handleToggleFlag(item, { isRead: true });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllOfficialEduInfoRead();
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          unreadNewCount: 0,
          items: prev.items.map((it) => ({ ...it, isRead: true })),
        };
      });
      setNoticeText('Semua informasi baru/diperbarui telah ditandai dibaca.');
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Gagal menandai semua dibaca.'
      );
    }
  };

  const handleCopyItem = async (item: OfficialEduInfoItem) => {
    try {
      await navigator.clipboard.writeText(buildCopyText(item));
      setCopiedItemId(item.id);
      window.setTimeout(() => {
        setCopiedItemId((curr) => (curr === item.id ? null : curr));
      }, 2200);
    } catch {
      setPageError('Browser menolak akses salin otomatis ke clipboard.');
    }
  };

  const handleSchedulerChange = async (nextInterval: OfficialSchedulerInterval) => {
    setSchedulerSaving(true);
    setPageError(null);
    try {
      const updated = await updateOfficialScheduler({ interval: nextInterval });
      setState((prev) => (prev ? { ...prev, schedulerConfig: updated } : prev));
      setNoticeText('Jadwal pemeriksaan otomatis server berhasil diperbarui.');
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Gagal menyimpan jadwal otomatis.'
      );
    } finally {
      setSchedulerSaving(false);
    }
  };

  const handleToggleBrowserNotify = async () => {
    const current = Boolean(state?.schedulerConfig?.browserNotifyEnabled);
    const nextValue = !current;
    if (nextValue && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // Ignore permission cancellation
        }
      }
    }
    setSchedulerSaving(true);
    setPageError(null);
    try {
      const updated = await updateOfficialScheduler({
        browserNotifyEnabled: nextValue,
      });
      setState((prev) => (prev ? { ...prev, schedulerConfig: updated } : prev));
      setNoticeText(
        nextValue
          ? 'Notifikasi browser untuk info pendidikan baru diaktifkan.'
          : 'Notifikasi browser dinonaktifkan.'
      );
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Gagal memperbarui notifikasi browser.'
      );
    } finally {
      setSchedulerSaving(false);
    }
  };

  const allItems = state?.items || [];

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (filterStatus !== 'ALL' && item.status !== filterStatus) return false;
      if (onlyUnread && item.isRead) return false;
      if (onlyFavorites && !item.isFavorite) return false;
      if (q) {
        const hay = [
          item.title,
          item.agency,
          item.regulationNumber,
          item.aiSummary,
          item.originalExcerpt,
          item.sourceDomain,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, filterText, filterCategory, filterStatus, onlyUnread, onlyFavorites]);

  const pipItems = useMemo(
    () =>
      allItems.filter(
        (item) =>
          item.category === 'PIP' ||
          /\b(pip|sipintar|program indonesia pintar)\b/i.test(
            `${item.title} ${item.aiSummary}`
          )
      ),
    [allItems]
  );

  const bosArkasItems = useMemo(
    () =>
      allItems.filter(
        (item) =>
          item.category === 'BOS_BOSP' ||
          item.category === 'ARKAS' ||
          /\b(bos|bosp|arkas|rkas)\b/i.test(
            `${item.title} ${item.regulationNumber} ${item.aiSummary}`
          )
      ),
    [allItems]
  );

  const favoriteItems = useMemo(
    () => allItems.filter((item) => item.isFavorite),
    [allItems]
  );

  const latestBosJuknis = useMemo(() => {
    return (
      bosArkasItems.find(
        (item) =>
          (item.category === 'BOS_BOSP' &&
            item.status !== 'SUDAH_DIGANTI' &&
            item.status !== 'DICABUT') ||
          Boolean(item.comparisonSummary)
      ) ||
      bosArkasItems[0] ||
      null
    );
  }, [bosArkasItems]);

  const isRunning = Boolean(progress?.running);
  const unreadNewCount = state?.unreadNewCount ?? 0;

  const renderInfoCard = (item: OfficialEduInfoItem) => {
    const statusMeta = OFFICIAL_INFO_STATUS_META[item.status] || {
      label: item.status,
      toneClass: 'text-slate-600',
    };
    const safeUrl = toSafeHttpUrl(item.officialUrl);
    const safePdfUrl = toSafeHttpUrl(item.pdfUrl);
    const isUnreadHighlight =
      !item.isRead && (item.status === 'BARU' || item.status === 'DIPERBARUI');

    return (
      <article
        key={item.id}
        className={`rounded-2xl border bg-white p-4 shadow-xs transition-all space-y-3 ${
          isUnreadHighlight
            ? 'border-emerald-300 ring-1 ring-emerald-200/70'
            : 'border-slate-200/90'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold">
              <span className="text-[#1D63D8]">
                {OFFICIAL_INFO_CATEGORY_LABEL[item.category] || item.category}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className={statusMeta.toneClass}>{statusMeta.label}</span>
              {item.pipScope && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-amber-700">
                    {PIP_SCOPE_LABEL[item.pipScope] || item.pipScope}
                  </span>
                </>
              )}
              {isUnreadHighlight && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-emerald-700 font-extrabold">Belum Dibaca</span>
                </>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-extrabold text-[#17325C] leading-snug">
              {item.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={() =>
              void handleToggleFlag(item, { isFavorite: !item.isFavorite })
            }
            aria-label={
              item.isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'
            }
            title={item.isFavorite ? 'Tersimpan di Favorit' : 'Simpan Favorit'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              item.isFavorite
                ? 'border-amber-300 bg-amber-50 text-amber-600'
                : 'border-slate-200 bg-white text-slate-400 hover:text-amber-600 hover:bg-amber-50/50'
            }`}
          >
            <Star
              className="w-4 h-4"
              fill={item.isFavorite ? 'currentColor' : 'none'}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 bg-slate-50/80 rounded-xl border border-slate-200/70 px-3 py-2">
          <div className="truncate">
            <span className="font-semibold text-slate-700">Instansi:</span>{' '}
            {item.agency}
          </div>
          <div className="truncate tabular-nums">
            <span className="font-semibold text-slate-700">Nomor:</span>{' '}
            {item.regulationNumber || '-'}
          </div>
          <div className="tabular-nums">
            <span className="font-semibold text-slate-700">Terbit:</span>{' '}
            {formatDateId(item.publishedDate)}
          </div>
          <div className="tabular-nums">
            <span className="font-semibold text-slate-700">Diperbarui:</span>{' '}
            {item.updatedDate ? formatDateId(item.updatedDate) : '-'}
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed line-clamp-3">
          {item.aiSummary || item.originalExcerpt}
        </p>

        {item.status === 'SUDAH_DIGANTI' && item.replacedByNumber && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Digantikan oleh:{' '}
            <span className="font-bold">
              {item.replacedByNumber}
              {item.replacedByTitle ? ` — ${item.replacedByTitle}` : ''}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleOpenDetail(item)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Baca Selengkapnya</span>
          </button>

          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#17325C]"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Buka Sumber Resmi</span>
            </a>
          )}

          {safePdfUrl && (
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span>PDF Resmi</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopyItem(item)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
          >
            {copiedItemId === item.id ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-emerald-700">Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Salin Informasi</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFlag(item, { isRead: !item.isRead })}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 cursor-pointer ml-auto"
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{item.isRead ? 'Sudah Dibaca' : 'Tandai Dibaca'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Halaman */}
      <header className="rounded-2xl bg-gradient-to-br from-[#17325C] via-[#1B417A] to-[#1D63D8] text-white p-4 sm:p-5 shadow-[0_12px_30px_rgba(23,50,92,0.28)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali ke Beranda"
              className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-snug">
                Pusat Informasi Pendidikan Resmi
              </h1>
              <p className="text-xs text-sky-100 leading-snug mt-0.5">
                Informasi terbaru PIP, BOS/BOSP, ARKAS, Dapodik, Kurikulum &amp; Regulasi khusus dari sumber resmi pemerintah (.go.id &amp; BAN-PDM).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unreadNewCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <CheckCheck className="w-4 h-4 shrink-0" />
                <span>Tandai Dibaca ({unreadNewCount})</span>
              </button>
            )}

            <button
              type="button"
              disabled={isRunning || refreshSubmitting}
              onClick={() => void handleTriggerRefresh()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-65 px-4 py-2 text-xs sm:text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(16,185,129,0.35)] cursor-pointer transition-all active:scale-95"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${isRunning ? 'animate-spin' : ''}`}
              />
              <span>
                {isRunning
                  ? 'SEDANG MEMPERBARUI...'
                  : 'REFRESH INFORMASI TERBARU'}
              </span>
            </button>
          </div>
        </div>

        {/* Ringkasan sinkronisasi terakhir */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-sky-100/95 border-t border-white/15 pt-2.5 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
            Domain Wajib Resmi (.go.id &amp; ban-pdm.id)
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-200" />
            Terakhir diperiksa:{' '}
            {formatDateId(state?.schedulerConfig?.lastRunAt)}
          </span>
          <span className="inline-flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-sky-200" />
            Arsip tersimpan: {allItems.length} dokumen
          </span>
        </div>
      </header>

      {/* Indikator 5 Tahap Proses Refresh Live */}
      {progress && (progress.running || progress.phase === 'DONE' || progress.phase === 'ERROR') && (
        <section
          aria-live="polite"
          className={`rounded-2xl border p-3.5 sm:p-4 shadow-xs space-y-2.5 ${
            progress.phase === 'ERROR'
              ? 'bg-rose-50 border-rose-200'
              : progress.phase === 'DONE' && progress.errorMessage
                ? 'bg-amber-50/90 border-amber-200'
                : progress.phase === 'DONE'
                  ? 'bg-emerald-50/90 border-emerald-200'
                  : 'bg-white border-blue-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#17325C]">
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${
                  progress.running
                    ? 'animate-spin text-[#1D63D8]'
                    : progress.phase === 'ERROR'
                      ? 'text-rose-600'
                      : progress.phase === 'DONE' && progress.errorMessage
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                }`}
              />
              <span>{progress.phaseLabel}</span>
            </div>
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              {progress.checkedCount}/{progress.totalSources} portal resmi
              {progress.currentSource ? ` · ${progress.currentSource}` : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
            {REFRESH_STEPS.map((step, idx) => {
              const currentRank = getPhaseRank(progress.phase);
              const isCompleted =
                progress.phase === 'DONE' ||
                (currentRank > idx && progress.phase !== 'ERROR');
              const isCurrent =
                progress.running && progress.phase === step.phase;
              return (
                <div
                  key={step.phase}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5 ${
                    isCurrent
                      ? 'border-[#1D63D8] bg-blue-50 text-[#1D63D8]'
                      : isCompleted
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <span className="tabular-nums">{idx + 1}.</span>
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>

          {progress.errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-white/80 px-3 py-2 text-xs font-medium text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{progress.errorMessage}</span>
            </div>
          )}
        </section>
      )}

      {pageError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-rose-800 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{pageError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {noticeText && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-emerald-800 flex items-center justify-between gap-2">
          <span>{noticeText}</span>
          <button
            type="button"
            onClick={() => setNoticeText(null)}
            className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Navigasi Sub-Tab */}
      <nav
        aria-label="Tampilan Pusat Informasi"
        className="rounded-2xl bg-white border border-slate-200/90 p-2 shadow-xs overflow-x-auto"
      >
        <div className="flex items-center gap-1.5 min-w-max">
          {[
            {
              id: 'ALL' as const,
              label: `Semua & Tanya Jawab (${allItems.length})`,
              icon: <Globe className="w-4 h-4" />,
            },
            {
              id: 'PIP' as const,
              label: `Khusus PIP (${pipItems.length})`,
              icon: <Wallet className="w-4 h-4" />,
            },
            {
              id: 'BOS_ARKAS' as const,
              label: `Khusus BOS/BOSP & ARKAS (${bosArkasItems.length})`,
              icon: <Landmark className="w-4 h-4" />,
            },
            {
              id: 'HISTORY' as const,
              label: `Riwayat, Favorit (${favoriteItems.length}) & Otomatis`,
              icon: <History className="w-4 h-4" />,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#17325C] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs sm:text-sm text-slate-500">
          Memuat arsip informasi pendidikan resmi...
        </div>
      ) : null}

      {/* TAB 1: SEMUA INFORMASI & TANYA JAWAB */}
      {!loading && activeTab === 'ALL' && (
        <div className="space-y-4">
          {/* Pencarian Bahasa Sehari-hari + Jawaban Berbasis Sumber Resmi */}
          <section className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1D63D8] shrink-0" />
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Tanya Informasi Pendidikan Resmi (Bahasa Sehari-hari)
              </h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskQuestion();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="Contoh: Apakah PIP sudah cair? / Apa perubahan juknis BOS terbaru? / Batas sinkron Dapodik?"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <button
                type="submit"
                disabled={asking}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>{asking ? 'Mencari di .go.id...' : 'Tanya Sumber Resmi'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-slate-500">Contoh tanya:</span>
              {[
                'Apakah PIP sudah cair?',
                'Juknis BOS/BOSP terbaru',
                'Batas sinkronisasi Dapodik',
                'Aturan tunjangan sertifikasi guru terbaru',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void handleAskQuestion(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 px-2.5 py-1 font-semibold text-slate-700 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            {askError && (
              <p className="text-xs font-semibold text-rose-700">{askError}</p>
            )}

            {askResult && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#17325C]">
                    Hasil Pencarian Resmi: &ldquo;{askResult.question}&rdquo;
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {formatDateId(askResult.answeredAt)}
                  </span>
                </div>

                {askResult.pipDisambiguationNote && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Pembeda Informasi PIP (Nasional vs Daerah vs Rekening Siswa)</span>
                    </div>
                    <p className="leading-relaxed">{askResult.pipDisambiguationNote}</p>
                  </div>
                )}

                <div className="rounded-xl border border-blue-200 bg-white p-3 space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#1D63D8]">
                    Ringkasan AI (Disusun Hanya dari Dokumen Resmi)
                  </div>
                  <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                    {askResult.aiSummary}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                    Kutipan &amp; Tautan Dokumen Resmi ({askResult.citations.length})
                  </div>
                  {askResult.citations.length === 0 ? (
                    <p className="text-xs text-slate-600 italic">
                      Belum ditemukan dokumen resmi terverifikasi untuk pertanyaan ini. Coba tekan REFRESH INFORMASI TERBARU atau periksa portal sumber resmi langsung.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {askResult.citations.map((cit, idx) => {
                        const citUrl = toSafeHttpUrl(cit.officialUrl);
                        const citPdf = toSafeHttpUrl(cit.pdfUrl);
                        const st = OFFICIAL_INFO_STATUS_META[cit.status];
                        return (
                          <div
                            key={`${cit.officialUrl}-${idx}`}
                            className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                          >
                            <div className="text-[11px] font-bold flex flex-wrap items-center gap-x-2">
                              <span className="text-[#1D63D8]">
                                {OFFICIAL_INFO_CATEGORY_LABEL[cit.category]}
                              </span>
                              <span className={st?.toneClass || 'text-slate-600'}>
                                · {st?.label || cit.status}
                              </span>
                            </div>
                            <p className="text-xs font-extrabold text-[#17325C]">
                              {cit.title}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {cit.agency}
                              {cit.regulationNumber ? ` · ${cit.regulationNumber}` : ''}
                              {cit.publishedDate ? ` · ${formatDateId(cit.publishedDate)}` : ''}
                            </p>
                            <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                              {cit.excerpt}
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {citUrl && (
                                <a
                                  href={citUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63D8] hover:underline"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Buka Sumber ({cit.sourceDomain})</span>
                                </a>
                              )}
                              {citPdf && (
                                <a
                                  href={citPdf}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 hover:underline"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                  <span>PDF Resmi</span>
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {askResult.disclaimer || OFFICIAL_SEARCH_DISCLAIMER}
                </p>
              </div>
            )}
          </section>

          {/* Filter Arsip Informasi (15 Kategori & Status) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5 relative">
                <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Saring judul, nomor surat, atau instansi..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <select
                  aria-label="Filter Kategori Informasi"
                  value={filterCategory}
                  onChange={(e) =>
                    setFilterCategory(e.target.value as 'ALL' | OfficialInfoCategory)
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="ALL">Semua Kategori (15 Kategori)</option>
                  {OFFICIAL_INFO_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter Status Informasi"
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as 'ALL' | OfficialInfoStatus)
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  {Object.entries(OFFICIAL_INFO_STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnread}
                  onChange={(e) => setOnlyUnread(e.target.checked)}
                  className="rounded border-slate-300 text-[#1D63D8]"
                />
                <span>Belum dibaca saja</span>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyFavorites}
                  onChange={(e) => setOnlyFavorites(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
                <span>Favorit saya saja</span>
              </label>

              <span className="ml-auto text-slate-500 font-semibold tabular-nums">
                Menampilkan {filteredItems.length} dari {allItems.length} dokumen
              </span>
            </div>
          </section>

          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
              <Globe className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#17325C]">
                  {allItems.length === 0
                    ? 'Belum ada arsip informasi resmi tersimpan'
                    : 'Tidak ada informasi yang cocok dengan filter'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {allItems.length === 0
                    ? 'Tekan tombol REFRESH INFORMASI TERBARU di atas untuk menghubungi portal resmi pemerintah (.go.id) secara langsung.'
                    : 'Ubah kata kunci pencarian, kategori, atau status untuk melihat arsip lainnya.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredItems.map(renderInfoCard)}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KHUSUS PIP */}
      {!loading && activeTab === 'PIP' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-amber-950">
                  Ketentuan Penting Membaca Informasi Pencairan PIP
                </h2>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Informasi PIP selalu dibedakan menjadi 3 hal: (1) <strong>Jadwal &amp; Ketentuan Nasional</strong> dari Kemendikdasmen/Puslapdik, (2) <strong>Pengumuman Daerah atau Tahap SK Pemberian/Nominasi</strong>, dan (3) <strong>Status Rekening Individu Siswa</strong> yang hanya dapat dipastikan langsung oleh sekolah/wali murid di portal SIPINTAR (<code>pip.kemendikdasmen.go.id</code>). Aplikasi tidak akan mengklaim PIP sudah cair merata secara nasional tanpa SK resmi.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href="https://pip.kemendikdasmen.go.id"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#17325C] hover:bg-[#1D63D8] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka SIPINTAR (pip.kemendikdasmen.go.id)</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('ALL');
                  void handleAskQuestion('Bagaimana aturan pencairan dan jadwal PIP terbaru?');
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-white hover:bg-amber-100 px-3.5 py-1.5 text-xs font-bold text-amber-950 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Cek Tanya Jawab PIP Terbaru</span>
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                title: '1. Kebijakan & Kriteria Penerima PIP',
                desc: 'Peserta didik pemegang KIP, terdaftar DTKS/P3KE, yatim/piatu, terdampak bencana, atau usulan dinas/sekolah melalui Dapodik yang ditandai layak PIP.',
              },
              {
                title: '2. Aturan Aktivasi Rekening SimPel',
                desc: 'Siswa pada SK Nominasi wajib mengaktifkan rekening SimPel di bank penyalur (BRI/BNI/BSI sesuai jenjang) sebelum batas tanggal aktivasi resmi agar masuk SK Pemberian.',
              },
              {
                title: '3. Jadwal & Mekanisme Penyaluran',
                desc: 'Penyaluran dilakukan bertahap (Termin I, II, III) langsung ke rekening siswa setelah SK Pemberian terbit oleh Puslapdik/Kemendikdasmen.',
              },
              {
                title: '4. Aturan Penggunaan Dana PIP',
                desc: 'Dana hanya digunakan untuk kebutuhan personal pendidikan peserta didik (seragam, alat tulis, buku, biaya transportasi/ujian sekolah) dan dilarang dipotong pihak mana pun.',
              },
            ].map((guide) => (
              <div
                key={guide.title}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1 shadow-xs"
              >
                <h3 className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                  {guide.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {guide.desc}
                </p>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Dokumen &amp; Pengumuman Resmi PIP Tersimpan ({pipItems.length})
            </h3>
            {pipItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Belum ada dokumen PIP tersimpan. Tekan REFRESH INFORMASI TERBARU untuk mengambil informasi resmi dari Kemendikdasmen &amp; SIPINTAR.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {pipItems.map(renderInfoCard)}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: KHUSUS BOS/BOSP & ARKAS */}
      {!loading && activeTab === 'BOS_ARKAS' && (
        <div className="space-y-4">
          {latestBosJuknis ? (
            <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-700">
                    Sorotan Juknis BOS/BOSP &amp; ARKAS Terbaru
                  </div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                    {latestBosJuknis.title}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {latestBosJuknis.agency} ·{' '}
                    {latestBosJuknis.regulationNumber || 'Nomor menyusul'} · Terbit{' '}
                    {formatDateId(latestBosJuknis.publishedDate)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  {toSafeHttpUrl(latestBosJuknis.officialUrl) && (
                    <a
                      href={toSafeHttpUrl(latestBosJuknis.officialUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Sumber JDIH/Resmi</span>
                    </a>
                  )}
                  {toSafeHttpUrl(latestBosJuknis.pdfUrl) && (
                    <a
                      href={toSafeHttpUrl(latestBosJuknis.pdfUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Unduh PDF Juknis</span>
                    </a>
                  )}
                </div>
              </div>

              {latestBosJuknis.comparisonSummary && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-1">
                  <div className="text-xs font-extrabold text-[#17325C]">
                    Perbandingan Perubahan Aturan Lama vs Baru
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {latestBosJuknis.comparisonSummary}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-[#17325C]">
                    Komponen Penggunaan Dana BOSP
                  </div>
                  {latestBosJuknis.bosComponents &&
                  latestBosJuknis.bosComponents.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                      {latestBosJuknis.bosComponents.map((comp, i) => (
                        <li key={i}>{comp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Lihat rincian komponen penggunaan dana pada naskah resmi juknis dan Pusat Informasi ARKAS.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-[#17325C]">
                    Batas Pelaporan &amp; ARKAS
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {latestBosJuknis.bosReportingDeadline ||
                      'Pelaporan realisasi BOSP Tahap 1 dan Tahap 2 wajib diinput melalui ARKAS sesuai jadwal PMK & Kemendikdasmen sebagai syarat penyaluran tahap berikutnya.'}
                  </p>
                  <div className="pt-1">
                    <a
                      href="https://pusatinformasi.arkas.kemdikbud.go.id"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63D8] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka Pusat Informasi ARKAS</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Belum ada Juknis BOS/BOSP atau ARKAS tersimpan. Tekan REFRESH INFORMASI TERBARU untuk memeriksa JDIH Kemendikdasmen, Kemenkeu, dan Pusat Informasi ARKAS.
            </div>
          )}

          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Regulasi, Surat Edaran &amp; Info BOS/BOSP/ARKAS ({bosArkasItems.length})
            </h3>
            <div className="grid grid-cols-1 gap-3">
              {bosArkasItems.map(renderInfoCard)}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: RIWAYAT, FAVORIT & PENJADWALAN OTOMATIS */}
      {!loading && activeTab === 'HISTORY' && (
        <div className="space-y-4">
          {/* Penjadwalan Pemeriksaan Otomatis */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1D63D8] shrink-0" />
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Pemeriksaan Otomatis &amp; Notifikasi Browser
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <label className="block text-xs font-bold text-[#17325C]">
                  Jadwal Pemeriksaan Otomatis Server
                </label>
                <select
                  value={state?.schedulerConfig?.interval || 'MANUAL'}
                  disabled={!canConfigureScheduler || schedulerSaving}
                  onChange={(e) =>
                    void handleSchedulerChange(
                      e.target.value as OfficialSchedulerInterval
                    )
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 disabled:opacity-60"
                >
                  {SCHEDULER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  Terakhir jalan: {formatDateId(state?.schedulerConfig?.lastRunAt)} ·
                  Jadwal berikutnya: {formatDateId(state?.schedulerConfig?.nextRunAt)}
                </p>
                {!canConfigureScheduler && (
                  <p className="text-[11px] text-slate-500">
                    Interval server hanya dapat diubah oleh Operator / Kepala Sekolah / Tata Usaha.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="text-xs font-bold text-[#17325C]">
                  Notifikasi Info Baru
                </div>
                <button
                  type="button"
                  disabled={schedulerSaving}
                  onClick={() => void handleToggleBrowserNotify()}
                  className={`min-h-[40px] w-full inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    state?.schedulerConfig?.browserNotifyEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>
                    {state?.schedulerConfig?.browserNotifyEnabled
                      ? 'Notifikasi Browser Aktif (Klik untuk Nonaktifkan)'
                      : 'Aktifkan Notifikasi Browser Saat Ada Info Baru'}
                  </span>
                </button>
                <p className="text-[11px] text-slate-600">
                  Peringatan informasi baru juga otomatis tampil di Beranda sekolah saat ada pembaruan yang belum dibaca.
                </p>
              </div>
            </div>
          </section>

          {/* Arsip Favorit */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Arsip Favorit Tersimpan ({favoriteItems.length})
            </h3>
            {favoriteItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
                Belum ada informasi yang ditandai bintang favorit. Klik ikon bintang pada kartu informasi untuk menyimpannya di sini secara permanen.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {favoriteItems.map(renderInfoCard)}
              </div>
            )}
          </section>

          {/* Riwayat Refresh & Status Diagnostik Tiap Situs */}
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Riwayat Pembaruan &amp; Status Portal Resmi ({state?.refreshRuns?.length || 0})
            </h3>
            {!state?.refreshRuns || state.refreshRuns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
                Belum ada riwayat pemeriksaan sumber resmi.
              </div>
            ) : (
              <div className="space-y-2.5">
                {state.refreshRuns.map((run) => {
                  const expanded = Boolean(expandedRunIds[run.id]);
                  return (
                    <div
                      key={run.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs font-extrabold">
                            <span
                              className={
                                run.status === 'BERHASIL'
                                  ? 'text-emerald-700'
                                  : run.status === 'SEBAGIAN'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                              }
                            >
                              {run.status}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-[#17325C]">
                              {run.trigger === 'SCHEDULER' ? 'Otomatis' : 'Manual'} ({run.triggeredBy})
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600 tabular-nums">
                              {formatDateId(run.finishedAt || run.startedAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 tabular-nums">
                            Portal OK: {run.okSourceCount}/{run.checkedSourceCount} · Gagal:{' '}
                            {run.failedSourceCount} · Baru: {run.newCount} · Diperbarui:{' '}
                            {run.updatedCount} · Tetap: {run.unchangedCount}
                          </p>
                          {run.errorSummary && (
                            <p className="text-[11px] text-amber-800">{run.errorSummary}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRunIds((prev) => ({
                              ...prev,
                              [run.id]: !prev[run.id],
                            }))
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
                        >
                          <span>Detail {run.sourceChecks.length} Portal</span>
                          {expanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {expanded && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 text-xs">
                          {run.sourceChecks.map((sc) => (
                            <div
                              key={sc.sourceId}
                              className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800 truncate">
                                  {sc.sourceName}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {sc.status === 'OK'
                                    ? `HTTP ${sc.httpStatus} · ${sc.itemsFound} entri`
                                    : sc.errorMessage || `HTTP ${sc.httpStatus || 0}`}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-extrabold shrink-0 ${
                                  sc.status === 'OK' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {sc.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Katalog Sumber Resmi Pemerintah */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Daftar Sumber Resmi Prioritas (.go.id &amp; BAN-PDM)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PRIORITIZED_OFFICIAL_SOURCES.map((src) => {
                const href = toSafeHttpUrl(src.baseUrl);
                return (
                  <a
                    key={src.id}
                    href={href || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border border-slate-200 hover:border-[#1D63D8] bg-slate-50/60 hover:bg-blue-50/40 p-2.5 flex items-start justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#17325C] truncate">
                        {src.priority}. {src.name}
                      </div>
                      <div className="text-[11px] text-[#1D63D8] truncate">
                        {src.host}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {src.focusTopics.join(' · ')}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  </a>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Modal Detail Baca Selengkapnya */}
      <ModalShell
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title || 'Detail Informasi Resmi'}
        subtitle={
          selectedItem
            ? `${selectedItem.agency} · ${OFFICIAL_INFO_CATEGORY_LABEL[selectedItem.category]}`
            : undefined
        }
        titleId="official-edu-info-detail-title"
        maxWidthClass="max-w-3xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
        }
        footer={
          selectedItem ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {toSafeHttpUrl(selectedItem.officialUrl) && (
                  <a
                    href={toSafeHttpUrl(selectedItem.officialUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Sumber Resmi</span>
                  </a>
                )}
                {toSafeHttpUrl(selectedItem.pdfUrl) && (
                  <a
                    href={toSafeHttpUrl(selectedItem.pdfUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-1.5 text-xs font-bold text-rose-800"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Unduh/Buka PDF</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyItem(selectedItem)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedItemId === selectedItem.id ? 'Tersalin' : 'Salin'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          ) : undefined
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Status Informasi: </span>
                <span
                  className={`font-extrabold ${
                    OFFICIAL_INFO_STATUS_META[selectedItem.status]?.toneClass ||
                    'text-slate-700'
                  }`}
                >
                  {OFFICIAL_INFO_STATUS_META[selectedItem.status]?.label ||
                    selectedItem.status}
                </span>
              </div>
              <div className="tabular-nums">
                <span className="font-semibold text-slate-500">Nomor Aturan: </span>
                <span className="font-bold text-slate-800">
                  {selectedItem.regulationNumber || '-'}
                </span>
              </div>
              <div className="tabular-nums">
                <span className="font-semibold text-slate-500">Tanggal Terbit: </span>
                <span className="font-bold text-slate-800">
                  {formatDateId(selectedItem.publishedDate)}
                </span>
              </div>
              <div className="tabular-nums">
                <span className="font-semibold text-slate-500">Diperbarui: </span>
                <span className="font-bold text-slate-800">
                  {selectedItem.updatedDate ? formatDateId(selectedItem.updatedDate) : '-'}
                </span>
              </div>
              <div className="sm:col-span-2 truncate">
                <span className="font-semibold text-slate-500">Domain Resmi: </span>
                <span className="font-bold text-[#1D63D8]">
                  {selectedItem.sourceDomain}
                </span>
              </div>
            </div>

            {selectedItem.statusReason && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <span className="font-bold text-[#17325C]">Catatan Verifikasi: </span>
                {selectedItem.statusReason}
              </div>
            )}

            {(selectedItem.replacedByNumber || selectedItem.replacedRegulationNumber) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                {selectedItem.replacedRegulationNumber && (
                  <p>
                    Aturan ini menggantikan:{' '}
                    <strong>
                      {selectedItem.replacedRegulationNumber}
                      {selectedItem.replacedRegulationTitle
                        ? ` (${selectedItem.replacedRegulationTitle})`
                        : ''}
                    </strong>
                  </p>
                )}
                {selectedItem.replacedByNumber && (
                  <p>
                    Aturan ini telah diganti oleh:{' '}
                    <strong>
                      {selectedItem.replacedByNumber}
                      {selectedItem.replacedByTitle
                        ? ` (${selectedItem.replacedByTitle})`
                        : ''}
                    </strong>
                  </p>
                )}
              </div>
            )}

            {/* Kutipan Dokumen Resmi Asli */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                Kutipan / Fakta Dokumen Resmi
              </div>
              <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {selectedItem.originalExcerpt ||
                  'Kutipan langsung tidak tersedia; silakan baca naskah asli melalui tautan sumber resmi.'}
              </p>
            </div>

            {/* Ringkasan AI */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#1D63D8]">
                Ringkasan AI (Disusun dari Sumber Resmi)
              </div>
              <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {selectedItem.aiSummary || 'Ringkasan belum tersedia.'}
              </p>
            </div>

            {selectedItem.comparisonSummary && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-indigo-800">
                  Perbandingan Perubahan dengan Ketentuan Sebelumnya
                </div>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                  {selectedItem.comparisonSummary}
                </p>
              </div>
            )}

            {selectedItem.bosComponents && selectedItem.bosComponents.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <div className="text-xs font-extrabold text-[#17325C]">
                  Komponen Dana Terkait BOS/BOSP
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                  {selectedItem.bosComponents.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedItem.historyLog && selectedItem.historyLog.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#17325C] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>Riwayat Perubahan Arsip</span>
                </div>
                <div className="space-y-1.5">
                  {selectedItem.historyLog.map((entry, idx) => (
                    <div
                      key={`${entry.at}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 flex items-start justify-between gap-2"
                    >
                      <span>{entry.summary}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                        {formatDateId(entry.at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              {OFFICIAL_SEARCH_DISCLAIMER}
            </p>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
