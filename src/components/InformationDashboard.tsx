import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  Loader2,
  LogOut,
  MapPin,
  RotateCw,
  Send,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { AuthUser, PublicSchoolInfo } from '../types/auth';
import type {
  DashboardAgendaItem,
  DashboardDinasItem,
  DashboardInfoPayload,
  DashboardMutasiItem,
  DinasReportStatus,
} from '../types/dashboardInfo';
import type { AgendaStatus } from '../types/agenda';
import { resolveAssetUrl } from '../lib/authApi';
import { fetchDashboardInfo } from '../lib/dashboardInfoApi';
import {
  isAudioContextSuspended,
  playDinasVoiceReminder,
  stopDinasVoiceReminder,
  unlockAudioOutput,
  type AgendaSpeechReminderInput,
} from '../lib/dinasVoiceReminder';

interface InformationDashboardProps {
  user: AuthUser;
  publicSchool: PublicSchoolInfo;
  onLogout: () => void;
  loggingOut: boolean;
}

const POLL_INTERVAL_MS = 15_000;
const PAGE_ROTATE_MS = 9_000;
const DINAS_VOICE_REMINDER_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const VOICE_PREF_STORAGE_KEY = 'dashboard_dinas_voice_enabled';
const SCREEN_ROTATION_STORAGE_KEY = 'dashboard_screen_rotation_deg';
const DEFAULT_SCHOOL_LOGO_URL = '/assets/aistudio/logo_1128ead8.png';

type ScreenRotationDeg = 0 | 90 | 180 | 270;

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

const AGENDA_PAGE_SIZE = 4;
const MUTASI_PAGE_SIZE = 5;
const DINAS_PAGE_SIZE = 5;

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
      weekday: 'short',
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

function getAgendaStatusMeta(status: AgendaStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'BERLANGSUNG':
      return {
        label: 'Berlangsung',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      };
    case 'SELESAI':
      return {
        label: 'Selesai',
        className: 'bg-slate-100 text-slate-700 border-slate-300',
      };
    case 'DIBATALKAN':
      return {
        label: 'Dibatalkan',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
      };
    default:
      return {
        label: 'Direncanakan',
        className: 'bg-sky-50 text-sky-800 border-sky-300',
      };
  }
}

function getDinasStatusMeta(status: DinasReportStatus): {
  label: string;
  className: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'SUDAH_DIKIRIM':
      return {
        label: 'Sudah Dikirim',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        Icon: Send,
      };
    case 'SUDAH_SELESAI':
      return {
        label: 'Sudah Selesai',
        className: 'bg-sky-50 text-sky-900 border-sky-300',
        Icon: CheckCircle2,
      };
    case 'SEDANG_DIKERJAKAN':
      return {
        label: 'Sedang Dikerjakan',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
        Icon: Clock,
      };
    default:
      return {
        label: 'Belum Dikerjakan',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
        Icon: FileWarning,
      };
  }
}

function paginateItems<T>(items: T[], page: number, pageSize: number): {
  slice: T[];
  totalPages: number;
  currentPage: number;
} {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = page % totalPages;
  const start = currentPage * pageSize;
  return {
    slice: items.slice(start, start + pageSize),
    totalPages,
    currentPage,
  };
}

export const InformationDashboard: React.FC<InformationDashboardProps> = ({
  publicSchool,
  onLogout,
  loggingOut,
}) => {
  const [data, setData] = useState<DashboardInfoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [logoError, setLogoError] = useState(false);

  const [agendaPage, setAgendaPage] = useState(0);
  const [mutasiPage, setMutasiPage] = useState(0);
  const [dinasPage, setDinasPage] = useState(0);

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(VOICE_PREF_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(() =>
    isAudioContextSuspended()
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const [lastReminderAt, setLastReminderAt] = useState<number | null>(null);
  const [rotationDeg, setRotationDeg] = useState<ScreenRotationDeg>(() =>
    readSavedRotation()
  );

  const lastReminderAtRef = useRef<number | null>(null);
  const isSpeakingRef = useRef(false);
  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;
  const unsentReportsRef = useRef<DashboardDinasItem[]>([]);
  const agendaRemindersRef = useRef<AgendaSpeechReminderInput>({
    today: [],
    tomorrow: [],
  });

  const loadDashboard = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const payload = await fetchDashboardInfo();
      setData(payload);
      setLastSyncedAt(new Date());
      setSyncError(null);
    } catch (err) {
      // Keep last known live data on screen during temporary network hiccups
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
    void loadDashboard(true);
    const pollTimer = window.setInterval(() => {
      void loadDashboard(false);
    }, POLL_INTERVAL_MS);

    const onFocusOrOnline = () => {
      void loadDashboard(false);
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    };
  }, [loadDashboard]);

  // Live 1-second digital signage clock
  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

  // Auto-rotate pages for long lists so TV stays strictly single-screen with zero scrollbars
  useEffect(() => {
    const rotateTimer = window.setInterval(() => {
      setAgendaPage((p) => p + 1);
      setMutasiPage((p) => p + 1);
      setDinasPage((p) => p + 1);
    }, PAGE_ROTATE_MS);
    return () => window.clearInterval(rotateTimer);
  }, []);

  const effectiveSchool = data?.school ?? publicSchool;
  const schoolName = (effectiveSchool.schoolName || '').trim();
  const marqueeTitle = schoolName
    ? `DASHBOARD INFORMASI SEKOLAH — ${schoolName.toUpperCase()}`
    : 'DASHBOARD INFORMASI SEKOLAH';
  const logoSrc =
    resolveAssetUrl(effectiveSchool.logoUrl) || DEFAULT_SCHOOL_LOGO_URL;

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  const agendasToday = data?.agendasToday ?? [];
  const agendasTomorrow = data?.agendasTomorrow ?? [];
  const mutasiStudents = data?.mutasiStudents ?? [];
  const dinasReports = data?.dinasReports ?? [];
  const warnings = data?.warnings;
  const stats = data?.stats;

  const agendaReminderItems = useMemo(() => {
    const todayActiveFirst = [...agendasToday].sort((a, b) => {
      const rank = (st: AgendaStatus) =>
        st === 'BERLANGSUNG' ? 0 : st === 'DIRENCANAKAN' ? 1 : 2;
      return rank(a.status) - rank(b.status);
    });
    return [
      ...todayActiveFirst.map((item) => ({
        item,
        dayType: 'HARI_INI' as const,
      })),
      ...agendasTomorrow.map((item) => ({
        item,
        dayType: 'BESOK' as const,
      })),
    ];
  }, [agendasToday, agendasTomorrow]);

  const activeAgendaSpeechCount = useMemo(
    () =>
      agendasToday.filter(
        (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
      ).length +
      agendasTomorrow.filter(
        (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
      ).length,
    [agendasToday, agendasTomorrow]
  );

  agendaRemindersRef.current = {
    today: agendasToday,
    tomorrow: agendasTomorrow,
  };

  const unsentReports = useMemo(
    () =>
      dinasReports.filter(
        (item) =>
          !item.isCompleted &&
          item.status !== 'SUDAH_SELESAI' &&
          item.status !== 'SUDAH_DIKIRIM'
      ),
    [dinasReports]
  );
  unsentReportsRef.current = unsentReports;

  const triggerVoiceReminder = useCallback(
    async (opts?: { isTest?: boolean }) => {
      const isTest = Boolean(opts?.isTest);
      const hasAnyAgendaReminder =
        agendaRemindersRef.current.today.some(
          (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
        ) ||
        agendaRemindersRef.current.tomorrow.some(
          (a) => a.status !== 'SELESAI' && a.status !== 'DIBATALKAN'
        );
      if (!isTest && !voiceEnabledRef.current) return;
      if (
        !isTest &&
        unsentReportsRef.current.length === 0 &&
        !hasAnyAgendaReminder
      ) {
        return;
      }
      if (isSpeakingRef.current && !isTest) return;

      isSpeakingRef.current = true;
      setIsSpeaking(true);
      try {
        await unlockAudioOutput();
        const result = await playDinasVoiceReminder(unsentReportsRef.current, {
          isTest,
          agendaReminders: agendaRemindersRef.current,
        });
        if (result.blockedByAutoplay) {
          setAutoplayBlocked(true);
          if (isTest && result.errorMessage) {
            setVoiceWarning(result.errorMessage);
          }
        } else {
          setAutoplayBlocked(false);
          if (result.voicePlayed) {
            setVoiceWarning(null);
          } else if (isTest && result.errorMessage) {
            setVoiceWarning(result.errorMessage);
          }
          if (
            unsentReportsRef.current.length > 0 ||
            hasAnyAgendaReminder ||
            isTest
          ) {
            const spokenNow = Date.now();
            lastReminderAtRef.current = spokenNow;
            setLastReminderAt(spokenNow);
          }
        }
      } finally {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      stopDinasVoiceReminder();
    };
  }, []);

  // Unlock browser audio cleanly on first gesture if TV booted directly into session
  useEffect(() => {
    if (!voiceEnabled || !autoplayBlocked) return;
    const handleUnlock = () => {
      void unlockAudioOutput().then((ok) => {
        if (ok) {
          setAutoplayBlocked(false);
          if (
            (unsentReportsRef.current.length > 0 ||
              activeAgendaSpeechCount > 0) &&
            (lastReminderAtRef.current === null ||
              Date.now() - lastReminderAtRef.current >=
                DINAS_VOICE_REMINDER_INTERVAL_MS)
          ) {
            void triggerVoiceReminder();
          }
        }
      });
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock);
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [voiceEnabled, autoplayBlocked, activeAgendaSpeechCount, triggerVoiceReminder]);

  // 30-minute automatic voice reminder scheduler for unsent Dinas reports & agenda reminders
  useEffect(() => {
    if (!voiceEnabled || !data) return;
    if (unsentReports.length === 0 && activeAgendaSpeechCount === 0) return;

    let initialTimer: number | null = null;
    if (lastReminderAtRef.current === null) {
      initialTimer = window.setTimeout(() => {
        if (
          voiceEnabledRef.current &&
          (unsentReportsRef.current.length > 0 || activeAgendaSpeechCount > 0) &&
          lastReminderAtRef.current === null
        ) {
          void triggerVoiceReminder();
        }
      }, 2000);
    }

    const scheduler = window.setInterval(() => {
      if (!voiceEnabledRef.current) return;
      if (unsentReportsRef.current.length === 0 && activeAgendaSpeechCount === 0)
        return;
      const last = lastReminderAtRef.current;
      if (
        last === null ||
        Date.now() - last >= DINAS_VOICE_REMINDER_INTERVAL_MS
      ) {
        void triggerVoiceReminder();
      }
    }, 10_000);

    return () => {
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.clearInterval(scheduler);
    };
  }, [
    voiceEnabled,
    data,
    unsentReports.length,
    activeAgendaSpeechCount,
    triggerVoiceReminder,
  ]);

  const handleToggleVoice = async () => {
    if (!voiceEnabled) {
      setVoiceEnabled(true);
      try {
        window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, 'true');
      } catch {
        // Ignore storage error
      }
      await unlockAudioOutput();
      setAutoplayBlocked(false);
      await triggerVoiceReminder({
        isTest: unsentReports.length === 0 && activeAgendaSpeechCount === 0,
      });
      return;
    }

    if (autoplayBlocked) {
      await unlockAudioOutput();
      setAutoplayBlocked(false);
      await triggerVoiceReminder({
        isTest: unsentReports.length === 0 && activeAgendaSpeechCount === 0,
      });
      return;
    }

    stopDinasVoiceReminder();
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    setVoiceEnabled(false);
    try {
      window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, 'false');
    } catch {
      // Ignore storage error
    }
  };

  const handleTestVoice = async () => {
    if (!voiceEnabled) {
      setVoiceEnabled(true);
      try {
        window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, 'true');
      } catch {
        // Ignore storage error
      }
    }
    await unlockAudioOutput();
    setAutoplayBlocked(false);
    await triggerVoiceReminder({ isTest: true });
  };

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

  const pagedAgenda = useMemo(
    () =>
      paginateItems<{
        item: DashboardAgendaItem;
        dayType: 'HARI_INI' | 'BESOK';
      }>(agendaReminderItems, agendaPage, AGENDA_PAGE_SIZE),
    [agendaReminderItems, agendaPage]
  );
  const pagedMutasi = useMemo(
    () => paginateItems<DashboardMutasiItem>(mutasiStudents, mutasiPage, MUTASI_PAGE_SIZE),
    [mutasiStudents, mutasiPage]
  );
  const pagedDinas = useMemo(
    () => paginateItems<DashboardDinasItem>(dinasReports, dinasPage, DINAS_PAGE_SIZE),
    [dinasReports, dinasPage]
  );

  const warningChips = useMemo(() => {
    if (!warnings || !warnings.hasWarnings) return [];
    const chips: string[] = [];
    if (warnings.overdueCount > 0) {
      chips.push(`${warnings.overdueCount} Terlambat`);
    }
    if (warnings.approachingDeadlineCount > 0) {
      chips.push(`${warnings.approachingDeadlineCount} Mendekati / Jatuh Tempo`);
    }
    if (warnings.notStartedCount > 0) {
      chips.push(`${warnings.notStartedCount} Belum Dikerjakan`);
    }
    if (warnings.inProgressCount > 0) {
      chips.push(`${warnings.inProgressCount} Sedang Dikerjakan`);
    }
    return chips;
  }, [warnings]);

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
    <div className="min-h-dvh w-screen bg-[#EEF3F9]">
    <div
      className={`${containerRotationClass} bg-[#EEF3F9] text-slate-900 flex flex-col select-none`}
    >
      {/* 1. HEADER UTAMA DENGAN MARQUEE KHUSUS JUDUL SAJA */}
      <header
        className={`shrink-0 bg-[#0D274D] text-white border-b border-[#1E3F73] ${
          isQuarterTurn ? 'px-5 py-2.5 flex-row items-center' : 'px-3 sm:px-5 lg:px-6 py-2.5 lg:py-3 flex-col sm:flex-row sm:items-center'
        } flex justify-between gap-2.5`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-xl bg-white border border-white/80 flex items-center justify-center shrink-0 overflow-hidden p-1">
            {!logoError ? (
              <img
                src={logoSrc}
                alt={schoolName ? `Logo ${schoolName}` : 'Logo Sekolah'}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <Building2 className="w-6 h-6 text-[#0D274D]" aria-hidden="true" />
            )}
          </div>

          {/* Satu-satunya elemen teks berjalan (Marquee Title Only) */}
          <div
            className="min-w-0 flex-1 overflow-hidden relative py-0.5"
            aria-label={marqueeTitle}
          >
            <div className="dashboard-marquee-track">
              <span className="text-lg sm:text-xl lg:text-2xl font-extrabold tracking-wide whitespace-nowrap pr-14 text-white">
                {marqueeTitle}
              </span>
              <span
                aria-hidden="true"
                className="text-lg sm:text-xl lg:text-2xl font-extrabold tracking-wide whitespace-nowrap pr-14 text-sky-200"
              >
                {marqueeTitle}
              </span>
            </div>
          </div>
        </div>

        <div
          className={`flex items-center ${
            isQuarterTurn ? 'justify-end gap-3' : 'justify-between sm:justify-end gap-2 sm:gap-3'
          } shrink-0 flex-wrap`}
        >
          <div className={`${isQuarterTurn ? 'text-right' : 'text-left sm:text-right'} leading-tight`}>
            <div className="text-xs sm:text-sm font-semibold text-sky-200">
              {formatLongIndonesianDate(now)}
            </div>
            <div className="text-base sm:text-lg lg:text-xl font-extrabold text-white tabular-nums tracking-tight">
              {formatJakartaClock(now)}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleVoice()}
              title={
                !voiceEnabled
                  ? 'Aktifkan pengingat suara 30 menit'
                  : autoplayBlocked
                    ? 'Klik sekali untuk mengizinkan suara pengingat pada browser TV'
                    : 'Pengingat suara aktif setiap 30 menit (klik untuk matikan)'
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                !voiceEnabled
                  ? 'bg-white/8 hover:bg-white/15 border-white/20 text-slate-300'
                  : autoplayBlocked
                    ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                    : isSpeaking
                      ? 'bg-emerald-500 border-emerald-400 text-white'
                      : 'bg-white/12 hover:bg-white/20 border-white/25 text-white'
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {!voiceEnabled
                  ? 'Suara Mati'
                  : autoplayBlocked
                    ? 'Aktifkan Suara'
                    : isSpeaking
                      ? 'Mengingatkan...'
                      : 'Suara 30m'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestVoice()}
              disabled={isSpeaking}
              title="Uji suara pengingat sekarang"
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 border border-white/20 px-2.5 py-2 text-xs font-bold text-sky-100 transition-colors cursor-pointer shrink-0"
            >
              <span>Tes</span>
            </button>

            <button
              type="button"
              onClick={handleCycleRotation}
              title={`Putar layar tampilan Dashboard (saat ini ${rotationDeg}°)`}
              aria-label={`Putar layar tampilan Dashboard, saat ini ${rotationDeg} derajat`}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                rotationDeg !== 0
                  ? 'bg-sky-400 hover:bg-sky-300 border-sky-300 text-slate-950'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-sky-100'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{rotationDeg === 0 ? 'Putar' : `${rotationDeg}°`}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              title="Keluar dari Dashboard Informasi"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loggingOut ? 'Keluar...' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {voiceWarning && (
        <div
          role="status"
          className="shrink-0 bg-amber-50 border-b border-amber-200 px-3 sm:px-5 lg:px-6 py-2 flex items-center justify-between gap-2 text-xs text-amber-900 font-medium"
        >
          <span>{voiceWarning}</span>
          <button
            type="button"
            onClick={() => setVoiceWarning(null)}
            className="text-xs font-bold text-amber-900 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2. PERINGATAN / CATATAN KHUSUS DOKUMEN DINAS */}
      {warnings?.hasWarnings && (
        <section
          aria-label="Peringatan Dokumen Dinas"
          className={`shrink-0 bg-rose-50 border-b border-rose-200 px-3 sm:px-5 lg:px-6 py-2 flex ${
            isQuarterTurn
              ? 'flex-row items-center'
              : 'flex-col lg:flex-row lg:items-center'
          } justify-between gap-2`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-rose-900 shrink-0">
                Peringatan Laporan Dinas:
              </span>
              {warningChips.map((chip) => (
                <span
                  key={chip}
                  className="inline-flex items-center rounded-md bg-white border border-rose-300 px-2 py-0.5 text-xs font-bold text-rose-800 tabular-nums"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>

          {warnings.urgentItems.length > 0 && (
            <div
              className={`text-xs sm:text-[13px] font-semibold text-rose-900 truncate ${
                isQuarterTurn ? 'max-w-[44%]' : 'lg:max-w-[44%]'
              }`}
            >
              Perhatian:{' '}
              {warnings.urgentItems
                .slice(0, 2)
                .map((u) =>
                  u.deadlineDate
                    ? `${u.documentName} (${formatShortDate(u.deadlineDate)})`
                    : u.documentName
                )
                .join(' · ')}
              {warnings.urgentItems.length > 2
                ? ` (+${warnings.urgentItems.length - 2} lainnya)`
                : ''}
            </div>
          )}
        </section>
      )}

      {syncError && (
        <div
          role="alert"
          className="shrink-0 bg-amber-50 border-b border-amber-300 px-4 py-1.5 flex items-center gap-2 text-xs font-semibold text-amber-900"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span className="truncate">{syncError}</span>
        </div>
      )}

      {/* 2B. RINGKASAN GURU PIKET & KEHADIRAN PTK HARI INI */}
      {data?.staffSummary &&
        (data.staffSummary.totalStaff > 0 ||
          data.staffSummary.dutyOfficers.length > 0 ||
          Boolean(data.staffSummary.dutyNotes)) && (
          <section
            aria-label="Guru Piket dan Kehadiran PTK Hari Ini"
            className="shrink-0 bg-white/95 border-b border-slate-200 px-3 sm:px-5 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0D274D] shrink-0">
                <UserCheck className="w-3.5 h-3.5 text-[#1D63D8]" aria-hidden="true" />
                Guru Piket Hari Ini:
              </span>
              {data.staffSummary.dutyOfficers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {data.staffSummary.dutyOfficers.slice(0, 4).map((officer, idx) => (
                    <span
                      key={`${officer.name}-${idx}`}
                      className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-bold text-[#17325C]"
                    >
                      {officer.name}
                      {officer.roleLabel ? ` (${officer.roleLabel})` : ''}
                    </span>
                  ))}
                  {data.staffSummary.dutyOfficers.length > 4 && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      +{data.staffSummary.dutyOfficers.length - 4} lainnya
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-slate-500 font-medium">
                  Belum dijadwalkan di menu Piket
                </span>
              )}
              {data.staffSummary.dutyNotes && (
                <span className="hidden xl:inline text-[11px] text-slate-600 truncate max-w-md">
                  · {data.staffSummary.dutyNotes}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0 font-bold tabular-nums text-slate-700">
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                PTK Hadir: {data.staffSummary.presentCount}/{data.staffSummary.totalStaff}
              </span>
              {data.staffSummary.recordedCount === 0 && (
                <span className="text-[11px] font-medium text-slate-500">
                  (Presensi hari ini belum direkap)
                </span>
              )}
            </div>
          </section>
        )}

      {/* 3. GRID UTAMA 3 PANEL (FIT 1 LAYAR TV 16:9 TANPA SCROLL) */}
      <main
        className={`flex-1 min-h-0 p-3 sm:p-4 lg:p-4 grid ${
          isQuarterTurn ? 'grid-cols-12' : 'grid-cols-1 lg:grid-cols-12'
        } gap-3.5 lg:gap-4`}
      >
        {loading && !data ? (
          <div
            className={`${
              isQuarterTurn ? 'col-span-12' : 'lg:col-span-12'
            } rounded-2xl bg-white border border-slate-200 flex flex-col items-center justify-center p-8 text-slate-600 gap-3`}
          >
            <Loader2 className="w-8 h-8 animate-spin text-[#0D274D]" />
            <p className="text-sm sm:text-base font-semibold">
              Menghubungkan ke database sekolah...
            </p>
          </div>
        ) : (
          <>
            {/* PANEL A: PENGINGAT AGENDA HARI INI & BESOK */}
            <section
              aria-label="Pengingat Agenda Hari Ini dan Besok"
              className={`${
                isQuarterTurn
                  ? 'col-span-4 overflow-hidden'
                  : 'lg:col-span-4 lg:overflow-hidden'
              } rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col min-h-0`}
            >
              <div className="shrink-0 px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-100/80 border border-blue-200 text-[#0D274D] flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                      PENGINGAT AGENDA
                    </h2>
                    <p className="text-xs font-medium text-slate-500 tabular-nums truncate">
                      Hari Ini: {stats?.agendaTodayCount ?? agendasToday.length} · Besok:{' '}
                      {stats?.agendaTomorrowCount ?? agendasTomorrow.length}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {pagedAgenda.totalPages > 1 && (
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      Hal {pagedAgenda.currentPage + 1}/{pagedAgenda.totalPages}
                    </span>
                  )}
                  <span className="rounded-lg bg-[#0D274D] px-2.5 py-1 text-xs font-extrabold text-white tabular-nums">
                    {stats?.agendaReminderCount ?? agendaReminderItems.length}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-2.5 justify-start">
                {agendaReminderItems.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                    <Calendar className="w-9 h-9 text-slate-300 mb-2" aria-hidden="true" />
                    <p className="text-base font-bold text-slate-700">
                      Tidak ada agenda hari ini maupun besok
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Pengingat agenda hari ini &amp; besok tampil otomatis saat dijadwalkan di menu Agenda.
                    </p>
                  </div>
                ) : (
                  pagedAgenda.slice.map(({ item, dayType }) => {
                    const statusMeta = getAgendaStatusMeta(item.status);
                    const isTomorrow = dayType === 'BESOK';
                    const timeLabel = item.startTime
                      ? item.endTime
                        ? `${item.startTime} – ${item.endTime}`
                        : `${item.startTime} WIB`
                      : 'Sepanjang Hari';
                    const detailLine = item.description || item.notes;

                    return (
                      <article
                        key={`${dayType}-${item.id}`}
                        className={`rounded-xl border px-3.5 py-2.5 flex flex-col gap-1.5 ${
                          isTomorrow
                            ? 'border-indigo-200/90 bg-indigo-50/35'
                            : item.status === 'BERLANGSUNG'
                              ? 'border-amber-300 bg-amber-50/45'
                              : 'border-slate-200/90 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
                                isTomorrow
                                  ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                  : 'bg-[#0D274D] text-white border-[#0D274D]'
                              }`}
                            >
                              {isTomorrow ? 'Besok' : 'Hari Ini'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold text-[#0D274D] tabular-nums truncate">
                              <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              {timeLabel}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <h3 className="text-[15px] xl:text-base font-extrabold text-slate-900 leading-snug line-clamp-2">
                          {item.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          {isTomorrow && (
                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-800 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              {formatShortDate(item.date)}
                            </span>
                          )}
                          {item.location && (
                            <span className="inline-flex items-center gap-1 truncate max-w-full">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {item.location}
                            </span>
                          )}
                          {item.picName && (
                            <span className="inline-flex items-center gap-1 truncate max-w-full">
                              <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              PJ: {item.picName}
                            </span>
                          )}
                        </div>

                        {detailLine && (
                          <p className="text-xs text-slate-600 line-clamp-1">
                            {detailLine}
                          </p>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>

            {/* PANEL B: INFORMASI SISWA MUTASI */}
            <section
              aria-label="Informasi Siswa Mutasi"
              className={`${
                isQuarterTurn
                  ? 'col-span-4 overflow-hidden'
                  : 'lg:col-span-4 lg:overflow-hidden'
              } rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col min-h-0`}
            >
              <div className="shrink-0 px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100/80 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                      INFORMASI SISWA MUTASI
                    </h2>
                    <p className="text-xs font-medium text-slate-500 tabular-nums truncate">
                      Masuk: {stats?.mutasiMasukCount ?? 0} · Keluar:{' '}
                      {stats?.mutasiKeluarCount ?? 0}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {pagedMutasi.totalPages > 1 && (
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      Hal {pagedMutasi.currentPage + 1}/{pagedMutasi.totalPages}
                    </span>
                  )}
                  <span className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-extrabold text-white tabular-nums">
                    {stats?.mutasiTotalCount ?? mutasiStudents.length}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-2.5 justify-start">
                {mutasiStudents.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                    <Users className="w-9 h-9 text-slate-300 mb-2" aria-hidden="true" />
                    <p className="text-base font-bold text-slate-700">
                      Belum ada data siswa mutasi
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Mutasi masuk dan mutasi keluar tersinkron otomatis dari data siswa &amp; surat mutasi sekolah.
                    </p>
                  </div>
                ) : (
                  pagedMutasi.slice.map((item) => {
                    const isMasuk = item.mutationType === 'MASUK';
                    return (
                      <article
                        key={item.id}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/40 px-3.5 py-2.5 flex flex-col gap-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[15px] xl:text-base font-extrabold text-slate-900 truncate">
                              {item.studentName}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600 tabular-nums">
                              <span className="font-semibold text-slate-700">
                                {item.className ? `Kelas ${item.className}` : 'Kelas -'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{formatShortDate(item.mutationDate)}</span>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                              isMasuk
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            {isMasuk ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            {isMasuk ? 'Mutasi Masuk' : 'Mutasi Keluar'}
                          </span>
                        </div>

                        {(item.originOrDestinationSchool || item.reasonOrNote) && (
                          <p className="text-xs text-slate-600 truncate">
                            {item.originOrDestinationSchool
                              ? isMasuk
                                ? `Asal: ${item.originOrDestinationSchool}`
                                : `Tujuan: ${item.originOrDestinationSchool}`
                              : item.reasonOrNote}
                          </p>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>

            {/* PANEL C: LAPORAN & DEADLINE PENGIRIMAN DINAS */}
            <section
              aria-label="Laporan dan Deadline Pengiriman Dinas"
              className={`${
                isQuarterTurn
                  ? 'col-span-4 overflow-hidden'
                  : 'lg:col-span-4 lg:overflow-hidden'
              } rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col min-h-0`}
            >
              <div className="shrink-0 px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100/80 border border-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                    <ClipboardList className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
                      LAPORAN &amp; DEADLINE DINAS
                    </h2>
                    <p className="text-[11px] sm:text-xs font-medium text-slate-600 tabular-nums truncate">
                      Belum: {stats?.dinasIncompleteCount ?? 0} · Terlambat:{' '}
                      {stats?.dinasOverdueCount ?? 0} · Mendekati:{' '}
                      {stats?.dinasApproachingCount ?? 0} · Selesai:{' '}
                      {stats?.dinasCompletedCount ?? 0}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {pagedDinas.totalPages > 1 && (
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      Hal {pagedDinas.currentPage + 1}/{pagedDinas.totalPages}
                    </span>
                  )}
                  <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-white tabular-nums">
                    {stats?.dinasTotalCount ?? dinasReports.length}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-2.5 justify-start">
                {dinasReports.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                    <ClipboardList className="w-9 h-9 text-slate-300 mb-2" aria-hidden="true" />
                    <p className="text-base font-bold text-slate-700">
                      Belum ada data laporan
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Laporan dari Menu Laporan, agenda Dinas, surat Dinas, dan pengajuan KGB jatuh tempo akan tampil otomatis di sini.
                    </p>
                  </div>
                ) : (
                  pagedDinas.slice.map((item) => {
                    const statusMeta = getDinasStatusMeta(item.status);
                    const StatusIcon = statusMeta.Icon;

                    let deadlineUrgency = '';
                    if (!item.isCompleted) {
                      if (item.isOverdue && item.daysRemaining !== null) {
                        deadlineUrgency = `Terlambat ${Math.abs(item.daysRemaining)} hari`;
                      } else if (
                        item.isApproachingDeadline &&
                        item.daysRemaining !== null
                      ) {
                        deadlineUrgency =
                          item.daysRemaining === 0
                            ? 'Selesaikan Hari Ini'
                            : `Jatuh Tempo H-${item.daysRemaining}`;
                      }
                    }

                    return (
                      <article
                        key={item.id}
                        className={`rounded-xl border px-3.5 py-2.5 flex flex-col gap-1.5 ${
                          item.isOverdue
                            ? 'border-rose-200 bg-rose-50/40'
                            : item.isApproachingDeadline
                              ? 'border-amber-200 bg-amber-50/40'
                              : item.isIncomplete
                                ? 'border-rose-100 bg-rose-50/20'
                                : 'border-slate-200/90 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[14px] xl:text-[15px] font-extrabold text-slate-900 leading-snug line-clamp-1">
                              {item.documentName}
                            </h3>
                            {item.recipient && (
                              <p className="text-[11px] sm:text-xs font-semibold text-[#0D274D] truncate">
                                Tujuan: {item.recipient}
                              </p>
                            )}
                          </div>
                          {deadlineUrgency && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shrink-0 tabular-nums ${
                                item.isOverdue
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-amber-500 text-slate-950'
                              }`}
                            >
                              {deadlineUrgency}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-slate-600 tabular-nums">
                            {item.deadlineDate
                              ? `Deadline: ${formatShortDate(item.deadlineDate)}`
                              : 'Tanpa batas waktu'}
                            {item.status === 'SUDAH_DIKIRIM' && item.sentDate
                              ? ` · Dikirim: ${formatShortDate(item.sentDate)}`
                              : ''}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${statusMeta.className}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                            {statusMeta.label}
                          </span>
                        </div>

                        {item.notes && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.notes}
                          </p>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* 4. FOOTER RINGKAS SINKRONISASI */}
      <footer className="shrink-0 bg-white border-t border-slate-200 px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="font-medium">
          Papan Informasi Sekolah (Tampilan Baca-Saja) · Terhubung langsung dengan data administrasi sekolah
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-slate-700 tabular-nums">
          {voiceEnabled && unsentReports.length > 0 && lastReminderAt !== null && (
            <span className="text-rose-700">
              Pengingat suara berikutnya:{' '}
              {formatJakartaClock(
                new Date(lastReminderAt + DINAS_VOICE_REMINDER_INTERVAL_MS)
              )}
            </span>
          )}
          <span>
            {lastSyncedAt
              ? `Pembaruan terakhir: ${formatJakartaClock(lastSyncedAt)}`
              : 'Menyiapkan data...'}
          </span>
        </div>
      </footer>
    </div>
    </div>
  );
};
