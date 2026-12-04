import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutGrid,
  Loader2,
  LogOut,
  Megaphone,
  Pause,
  Play,
  RotateCw,
  WifiOff,
} from 'lucide-react';
import type { PublicSchoolInfo } from '../types/auth';
import type { DashboardAnnouncementItem } from '../types/announcement';
import type { DashboardInfoPayload } from '../types/dashboardInfo';
import { resolveAssetUrl } from '../lib/authApi';
import { fetchDashboardInfo } from '../lib/dashboardInfoApi';
import { fetchAnnouncementAttachmentBlobUrl } from '../lib/announcementApi';
import { AutoScrollContainer } from './AutoScrollContainer';

interface AnnouncementBoardTvPageProps {
  publicSchool: PublicSchoolInfo;
  onOpenInfoDashboard?: () => void;
  onBack?: () => void;
  onLogout?: () => void;
  loggingOut?: boolean;
}

const POLL_INTERVAL_MS = 15_000;
const SPOTLIGHT_ROTATE_MS = 12_000;
const SCREEN_ROTATION_STORAGE_KEY = 'dashboard_screen_rotation_deg';
const DEFAULT_SCHOOL_LOGO_URL = '/assets/aistudio/logo_1128ead8.png';

type ScreenRotationDeg = 0 | 90 | 180 | 270;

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

const INDONESIAN_MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function readSavedRotation(): ScreenRotationDeg {
  try {
    const raw = Number.parseInt(
      window.localStorage.getItem(SCREEN_ROTATION_STORAGE_KEY) || '0',
      10
    );
    if (raw === 90 || raw === 180 || raw === 270) return raw;
  } catch {
    // Ignore storage error
  }
  return 0;
}

function getJakartaTodayIso(dateObj: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback
  }
  return dateObj.toISOString().slice(0, 10);
}

function formatShortDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const monthIdx = Number.parseInt(m[2], 10) - 1;
  const monthLabel = INDONESIAN_MONTHS_SHORT[monthIdx];
  if (!monthLabel) return isoDate;
  return `${m[3]} ${monthLabel} ${m[1]}`;
}

function formatLongIndonesianDate(dateObj: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      const utc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
      const dayName = INDONESIAN_DAYS[utc.getUTCDay()] || '';
      const monthName = INDONESIAN_MONTHS_LONG[Number(m) - 1] || m;
      return `${dayName}, ${d} ${monthName} ${y}`;
    }
  } catch {
    // Fallback below
  }
  return dateObj.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatJakartaClock(dateObj: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dateObj);
    return `${parts} WIB`;
  } catch {
    return dateObj.toTimeString().slice(0, 8);
  }
}

export const AnnouncementBoardTvPage: React.FC<AnnouncementBoardTvPageProps> = ({
  publicSchool,
  onOpenInfoDashboard,
  onBack,
  onLogout,
  loggingOut = false,
}) => {
  const [data, setData] = useState<DashboardInfoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [logoError, setLogoError] = useState(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [spotlightHasOverflow, setSpotlightHasOverflow] = useState(false);
  const [rotationDeg, setRotationDeg] = useState<ScreenRotationDeg>(() =>
    readSavedRotation()
  );

  // Authenticated attachment blob preview for active spotlight item
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentMime, setAttachmentMime] = useState('');
  const [attachmentLoading, setAttachmentLoading] = useState(false);
  const attachmentUrlRef = useRef<string | null>(null);

  const loadBoardData = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const payload = await fetchDashboardInfo();
      setData(payload);
      setSyncError(null);
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Koneksi sinkronisasi terganggu. Mencoba memuat ulang otomatis.'
      );
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBoardData(true);
    const timer = window.setInterval(() => {
      void loadBoardData(false);
    }, POLL_INTERVAL_MS);

    const onRefresh = () => {
      void loadBoardData(false);
    };
    window.addEventListener('focus', onRefresh);
    window.addEventListener('online', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener('online', onRefresh);
    };
  }, [loadBoardData]);

  useEffect(() => {
    const clock = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(clock);
  }, []);

  const todayIso = getJakartaTodayIso(now);

  // Guard client-side expiration in Asia/Jakarta in addition to server filter
  const activeAnnouncements: DashboardAnnouncementItem[] = useMemo(() => {
    const list = data?.announcements ?? [];
    return list.filter((item) => {
      if (item.startDate && todayIso < item.startDate) return false;
      if (item.endDate && todayIso > item.endDate) return false;
      return true;
    });
  }, [data?.announcements, todayIso]);

  useEffect(() => {
    if (activeAnnouncements.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= activeAnnouncements.length) {
      setActiveIndex(0);
    }
  }, [activeAnnouncements.length, activeIndex]);

  useEffect(() => {
    if (!autoPlay || activeAnnouncements.length <= 1 || spotlightHasOverflow) {
      return;
    }
    const rotate = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % activeAnnouncements.length);
    }, SPOTLIGHT_ROTATE_MS);
    return () => window.clearInterval(rotate);
  }, [autoPlay, activeAnnouncements.length, spotlightHasOverflow]);

  const currentItem =
    activeAnnouncements.length > 0
      ? activeAnnouncements[activeIndex % activeAnnouncements.length]
      : null;

  const currentAttachmentKey = currentItem?.attachment
    ? `${currentItem.id}:${currentItem.attachment.fileId}`
    : '';

  useEffect(() => {
    let cancelled = false;
    if (attachmentUrlRef.current) {
      URL.revokeObjectURL(attachmentUrlRef.current);
      attachmentUrlRef.current = null;
    }
    setAttachmentUrl(null);
    setAttachmentMime('');

    if (!currentItem || !currentItem.attachment) {
      setAttachmentLoading(false);
      return;
    }

    setAttachmentLoading(true);
    void fetchAnnouncementAttachmentBlobUrl(currentItem.id)
      .then(({ blobUrl, mimeType }) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        attachmentUrlRef.current = blobUrl;
        setAttachmentUrl(blobUrl);
        setAttachmentMime(mimeType);
      })
      .catch(() => {
        if (!cancelled) {
          setAttachmentUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAttachmentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentAttachmentKey, currentItem?.id]);

  useEffect(() => {
    return () => {
      if (attachmentUrlRef.current) {
        URL.revokeObjectURL(attachmentUrlRef.current);
        attachmentUrlRef.current = null;
      }
    };
  }, []);

  const handleCycleRotation = () => {
    setRotationDeg((prev) => {
      const next: ScreenRotationDeg =
        prev === 0 ? 90 : prev === 90 ? 180 : prev === 180 ? 270 : 0;
      try {
        window.localStorage.setItem(SCREEN_ROTATION_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const effectiveSchool = data?.school ?? publicSchool;
  const schoolName = (effectiveSchool.schoolName || '').trim();
  const logoSrc =
    resolveAssetUrl(effectiveSchool.logoUrl) || DEFAULT_SCHOOL_LOGO_URL;

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  const isQuarterTurn = rotationDeg === 90 || rotationDeg === 270;
  const containerRotationClass =
    rotationDeg === 90
      ? 'fixed top-1/2 left-1/2 w-dvh h-dvw -translate-x-1/2 -translate-y-1/2 rotate-90 overflow-hidden'
      : rotationDeg === 270
        ? 'fixed top-1/2 left-1/2 w-dvh h-dvw -translate-x-1/2 -translate-y-1/2 -rotate-90 overflow-hidden'
        : rotationDeg === 180
          ? 'fixed inset-0 w-dvw h-dvh rotate-180 overflow-x-hidden overflow-y-auto lg:overflow-hidden'
          : 'min-h-dvh lg:h-dvh lg:w-screen lg:overflow-hidden';

  return (
    <div className="min-h-dvh w-screen bg-[#061124]">
      <div
        className={`${containerRotationClass} bg-[#061124] text-white flex flex-col select-none`}
      >
        {/* Institutional Merah-Putih Top Ribbon for Prabowo TV / Wall Display */}
        <div aria-hidden="true" className="shrink-0 w-full">
          <div className="h-1.5 bg-[#CE1126]" />
          <div className="h-1 bg-white" />
        </div>

        {/* High-Contrast Header */}
        <header
          className={`shrink-0 bg-[#0A1D3D] border-b border-white/15 ${
            isQuarterTurn
              ? 'px-5 py-3 flex-row items-center'
              : 'px-4 sm:px-6 lg:px-8 py-3 flex-col sm:flex-row sm:items-center'
          } flex justify-between gap-3`}
        >
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 lg:w-14 lg:h-14 rounded-xl bg-white border border-white/80 flex items-center justify-center shrink-0 overflow-hidden p-1">
              {!logoError ? (
                <img
                  src={logoSrc}
                  alt={schoolName ? `Logo ${schoolName}` : 'Logo Sekolah'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Building2 className="w-7 h-7 text-[#0A1D3D]" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] text-rose-300 truncate">
                Papan Pengumuman Resmi Sekolah
              </div>
              <h1 className="text-lg sm:text-2xl lg:text-[26px] font-black tracking-tight text-white truncate">
                {schoolName ? schoolName.toUpperCase() : 'DASHBOARD PAPAN PENGUMUMAN'}
              </h1>
            </div>
          </div>

          <div
            className={`flex items-center ${
              isQuarterTurn
                ? 'justify-end gap-3'
                : 'justify-between sm:justify-end gap-2.5 sm:gap-4'
            } shrink-0 flex-wrap`}
          >
            <div className="text-left sm:text-right leading-tight">
              <div className="text-xs sm:text-sm font-semibold text-sky-200">
                {formatLongIndonesianDate(now)}
              </div>
              <div className="text-lg sm:text-xl lg:text-2xl font-black text-white tabular-nums tracking-tight">
                {formatJakartaClock(now)}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Kembali</span>
                </button>
              )}

              {onOpenInfoDashboard && (
                <button
                  type="button"
                  onClick={onOpenInfoDashboard}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-sky-300/40 bg-sky-500/20 hover:bg-sky-500/35 px-3 py-2 text-xs font-bold text-sky-100 transition-colors cursor-pointer shrink-0"
                >
                  <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Dashboard Info</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCycleRotation}
                title={`Putar layar tampilan (saat ini ${rotationDeg}°)`}
                className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  rotationDeg !== 0
                    ? 'bg-sky-400 hover:bg-sky-300 border-sky-300 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 border-white/20 text-sky-100'
                }`}
              >
                <RotateCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{rotationDeg === 0 ? 'Putar' : `${rotationDeg}°`}</span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-[#CE1126] hover:bg-[#B20E20] border border-rose-400/40 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{loggingOut ? 'Keluar...' : 'Logout'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {syncError && (
          <div
            role="alert"
            className="shrink-0 bg-amber-400 text-slate-950 px-5 py-1.5 flex items-center gap-2 text-xs font-bold"
          >
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{syncError}</span>
          </div>
        )}

        {/* Main 16:9 High-Readability Content Area */}
        <main className="flex-1 min-h-0 p-4 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
          {loading && !data ? (
            <div className="lg:col-span-12 rounded-2xl bg-white/95 text-slate-800 flex flex-col items-center justify-center p-10 gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-[#0A1D3D]" />
              <p className="text-base sm:text-lg font-bold">
                Menghubungkan ke Papan Pengumuman Sekolah...
              </p>
            </div>
          ) : activeAnnouncements.length === 0 || !currentItem ? (
            <div className="lg:col-span-12 rounded-2xl bg-white text-slate-900 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Megaphone className="w-9 h-9" aria-hidden="true" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0A1D3D]">
                Belum Ada Pengumuman Aktif Saat Ini
              </h2>
              <p className="text-base sm:text-lg text-slate-600 max-w-xl">
                Pengumuman yang dipublikasikan oleh Operator sekolah akan tampil
                otomatis di layar ini sesuai jadwal tayangnya.
              </p>
            </div>
          ) : (
            <>
              {/* Left 8 Cols: Active Spotlight Announcement */}
              <section
                aria-label="Sorotan Pengumuman Aktif"
                className={`${
                  isQuarterTurn
                    ? 'col-span-8 overflow-hidden'
                    : 'lg:col-span-8 lg:overflow-hidden'
                } rounded-2xl bg-white text-slate-900 shadow-lg flex flex-col min-h-0`}
              >
                {/* Spotlight Top Status Bar */}
                <div
                  className={`shrink-0 px-6 py-4 border-b flex items-center justify-between gap-4 ${
                    currentItem.priority === 'PENTING'
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-bold text-slate-700">
                    {currentItem.priority === 'PENTING' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#CE1126] px-3 py-1 text-xs sm:text-sm font-black uppercase tracking-wide text-white">
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        PENTING
                      </span>
                    )}
                    <span className="uppercase tracking-wide text-[#0A1D3D]">
                      {currentItem.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-600">
                      <Calendar className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      Berlaku {formatShortDate(currentItem.startDate)} s.d.{' '}
                      {formatShortDate(currentItem.endDate)}
                    </span>
                  </div>

                  <div className="text-xs sm:text-sm font-extrabold text-slate-500 tabular-nums shrink-0">
                    {activeIndex + 1} / {activeAnnouncements.length}
                  </div>
                </div>

                {/* Spotlight Content Body */}
                <AutoScrollContainer
                  speedPxPerSec={20}
                  topPauseMs={3500}
                  bottomPauseMs={4000}
                  resetKey={currentItem.id}
                  onOverflowChange={setSpotlightHasOverflow}
                  onCycleComplete={() => {
                    if (autoPlay && activeAnnouncements.length > 1) {
                      setActiveIndex((prev) => (prev + 1) % activeAnnouncements.length);
                    }
                  }}
                  className="flex-1 min-h-0 p-6 sm:p-8"
                >
                  <div
                    className={`grid gap-6 ${
                      currentItem.attachment
                        ? 'grid-cols-1 xl:grid-cols-12 items-start'
                        : 'grid-cols-1'
                    }`}
                  >
                    <div
                      className={`${
                        currentItem.attachment ? 'xl:col-span-7' : ''
                      } space-y-4`}
                    >
                      <h2 className="text-2xl sm:text-3xl xl:text-[36px] font-black text-[#0A1D3D] leading-tight [text-wrap:balance] break-words">
                        {currentItem.title}
                      </h2>

                      <div className="text-base sm:text-xl xl:text-[22px] text-slate-800 leading-relaxed whitespace-pre-line break-words font-medium">
                        {currentItem.content}
                      </div>

                      <div className="pt-2 text-xs sm:text-sm font-semibold text-slate-500">
                        Diterbitkan oleh {currentItem.createdByName || 'Operator Sekolah'} ·{' '}
                        {formatShortDate(currentItem.createdDate)}
                      </div>
                    </div>

                    {currentItem.attachment && (
                      <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col items-center justify-center min-h-[220px]">
                        {attachmentLoading ? (
                          <div className="flex flex-col items-center gap-2 text-slate-500 py-8">
                            <Loader2 className="w-7 h-7 animate-spin text-[#0A1D3D]" />
                            <span className="text-xs font-semibold">
                              Memuat lampiran...
                            </span>
                          </div>
                        ) : attachmentUrl ? (
                          attachmentMime === 'application/pdf' ? (
                            <div className="w-full space-y-2">
                              <iframe
                                src={attachmentUrl}
                                title={currentItem.attachment.originalName}
                                className="w-full h-[300px] xl:h-[360px] rounded-lg border border-slate-200 bg-white"
                              />
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 break-words">
                                <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                                <span className="break-words">
                                  {currentItem.attachment.originalName}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={attachmentUrl}
                              alt={currentItem.title}
                              referrerPolicy="no-referrer"
                              className="max-h-[380px] w-full object-contain rounded-lg"
                            />
                          )
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-slate-600 py-8 text-center">
                            <FileText className="w-8 h-8 text-slate-400" />
                            <span className="text-xs font-bold break-words">
                              {currentItem.attachment.originalName}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </AutoScrollContainer>

                {/* Spotlight Playback Controls */}
                {activeAnnouncements.length > 1 && (
                  <div className="shrink-0 px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex(
                            (prev) =>
                              (prev - 1 + activeAnnouncements.length) %
                              activeAnnouncements.length
                          )
                        }
                        aria-label="Pengumuman sebelumnya"
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoPlay((p) => !p)}
                        className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        {autoPlay ? (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            <span>Putar Otomatis</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex(
                            (prev) => (prev + 1) % activeAnnouncements.length
                          )
                        }
                        aria-label="Pengumuman berikutnya"
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="text-xs font-semibold text-slate-500 hidden sm:block">
                      Berganti otomatis setiap 12 detik
                    </div>
                  </div>
                )}
              </section>

              {/* Right 4 Cols: Active Queue */}
              <aside
                aria-label="Daftar Pengumuman Aktif"
                className={`${
                  isQuarterTurn
                    ? 'col-span-4 overflow-hidden'
                    : 'lg:col-span-4 lg:overflow-hidden'
                } rounded-2xl bg-[#0D2144] border border-white/15 flex flex-col min-h-0`}
              >
                <div className="shrink-0 px-5 py-4 border-b border-white/15 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Megaphone
                      className="w-5 h-5 text-rose-400 shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                      Daftar Pengumuman
                    </h2>
                  </div>
                  <span className="rounded-lg bg-[#CE1126] px-2.5 py-1 text-xs font-black text-white tabular-nums shrink-0">
                    {activeAnnouncements.length} Aktif
                  </span>
                </div>

                <AutoScrollContainer
                  speedPxPerSec={16}
                  className="flex-1 min-h-0 p-3.5"
                >
                  <div className="space-y-2.5">
                    {activeAnnouncements.map((item, idx) => {
                      const isCurrent = idx === activeIndex % activeAnnouncements.length;
                      const isImportant = item.priority === 'PENTING';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveIndex(idx);
                            setAutoPlay(false);
                          }}
                          className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                            isCurrent
                              ? 'bg-white text-slate-900 border-white shadow-md'
                              : 'bg-[#122B57] text-white border-white/15 hover:bg-[#17356A]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-extrabold uppercase tracking-wide ${
                                isImportant
                                  ? isCurrent
                                    ? 'text-[#CE1126]'
                                    : 'text-rose-300'
                                  : isCurrent
                                    ? 'text-slate-500'
                                    : 'text-sky-200'
                              }`}
                            >
                              {isImportant ? `PENTING · ${item.category}` : item.category}
                            </span>
                            <span
                              className={`text-[11px] font-semibold tabular-nums ${
                                isCurrent ? 'text-slate-500' : 'text-sky-200/80'
                              }`}
                            >
                              s.d. {formatShortDate(item.endDate)}
                            </span>
                          </div>

                          <div className="text-sm sm:text-base font-extrabold leading-snug break-words">
                            {item.title}
                          </div>

                          <p
                            className={`text-xs leading-relaxed whitespace-pre-line break-words ${
                              isCurrent ? 'text-slate-600' : 'text-slate-200/85'
                            }`}
                          >
                            {item.content}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </AutoScrollContainer>
              </aside>
            </>
          )}
        </main>
      </div>
    </div>
  );
};
