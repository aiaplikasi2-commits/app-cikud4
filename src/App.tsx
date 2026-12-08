import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { SchoolHeader } from './components/SchoolHeader';
import {
  GURU_MENU_ITEMS,
  MenuGrid,
  MenuItem,
  OPERATOR_MENU_ITEMS,
} from './components/MenuGrid';
import { BottomNav, NavTabId } from './components/BottomNav';
import { SettingsPage } from './components/SettingsPage';
import { LoginPage } from './components/LoginPage';
import { ForcePasswordChangeScreen } from './components/ForcePasswordChangeScreen';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TeacherAccountManagement } from './components/TeacherAccountManagement';
import { TeacherDataPage } from './components/TeacherDataPage';
import { StudentListPage } from './components/StudentListPage';
import { LettersPage } from './components/LettersPage';
import { AttendancePage } from './components/AttendancePage';
import { AgendaHarianPage } from './components/AgendaHarianPage';
import { AgendaReminderBanner } from './components/AgendaReminderBanner';
import { ReportsPage } from './components/ReportsPage';
import { AdminNotificationsPage } from './components/AdminNotificationsPage';
import { InformationDashboard } from './components/InformationDashboard';
import { FinancePage } from './components/FinancePage';
import { SarprasPage } from './components/SarprasPage';
import { SchoolOpsPage } from './components/SchoolOpsPage';
import { SppdPage } from './components/SppdPage';
import { StudentMutationPage } from './components/StudentMutationPage';
import { AnnouncementsPage } from './components/AnnouncementsPage';
import { AnnouncementBoardTvPage } from './components/AnnouncementBoardTvPage';
import { WorkLinksPage } from './components/WorkLinksPage';
import { NipdValidationPage } from './components/NipdValidationPage';
import { ProposalPage } from './components/ProposalPage';
import { NotulenPage } from './components/NotulenPage';
import { StudentDashboard } from './components/StudentDashboard';
import {
  AppNavigationTarget,
  BottomTabId,
  BottomTabViews,
} from './components/BottomTabViews';
import { EMPTY_SCHOOL_SETTINGS, SchoolSettings } from './types/settings';
import type {
  AuthUser,
  CloudSyncStatus,
  PublicSchoolInfo,
} from './types/auth';
import type { StudentRecord } from './types/student';
import type { TeacherRecord } from './types/teacher';
import { fetchAuthStatus, logoutUser } from './lib/authApi';
import { subscribeAppDataUpdated } from './lib/liveSync';
import { fetchAdminUnreadCount } from './lib/notificationApi';
import { loadSchoolSettings } from './lib/settingsStorage';
import { PWAPromptBanner } from './components/PWAPromptBanner';

type OperatorView =
  | 'beranda'
  | 'pengaturan'
  | 'manajemen-akun-guru'
  | 'siswa'
  | 'nipd-validasi'
  | 'tanpa-nipd'
  | 'mutasi-siswa'
  | 'pengumuman'
  | 'papan-pengumuman'
  | 'absen-siswa'
  | 'guru'
  | 'tendik'
  | 'surat'
  | 'sppd'
  | 'proposal'
  | 'notulen-rapat'
  | 'agenda-harian'
  | 'laporan'
  | 'keuangan'
  | 'sarpras'
  | 'layanan-arsip'
  | 'link-terkait'
  | 'notifikasi-admin';
type GuruView =
  | 'beranda'
  | 'siswa'
  | 'guru'
  | 'absen-siswa'
  | 'layanan-arsip'
  | 'link-terkait';

const EMPTY_PUBLIC_SCHOOL: PublicSchoolInfo = {
  schoolName: '',
  city: '',
  department: '',
  address: '',
  logoUrl: null,
  logoPemdaUrl: null,
};

function parseOperatorViewFromPath(pathname: string): OperatorView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/pengaturan') return 'pengaturan';
  if (clean === '/manajemen-akun-guru') return 'manajemen-akun-guru';
  if (clean === '/siswa') return 'siswa';
  if (clean === '/nipd-validasi') return 'nipd-validasi';
  if (clean === '/tanpa-nipd') return 'tanpa-nipd';
  if (clean === '/mutasi-siswa') return 'mutasi-siswa';
  if (clean === '/pengumuman') return 'pengumuman';
  if (clean === '/papan-pengumuman') return 'papan-pengumuman';
  if (clean === '/absen-siswa') return 'absen-siswa';
  if (clean === '/guru') return 'guru';
  if (clean === '/tendik') return 'tendik';
  if (clean === '/surat') return 'surat';
  if (clean === '/sppd') return 'sppd';
  if (clean === '/proposal') return 'proposal';
  if (clean === '/notulen-rapat') return 'notulen-rapat';
  if (clean === '/agenda-harian') return 'agenda-harian';
  if (clean === '/laporan') return 'laporan';
  if (clean === '/keuangan') return 'keuangan';
  if (clean === '/sarpras') return 'sarpras';
  if (clean === '/layanan-arsip') return 'layanan-arsip';
  if (clean === '/link-terkait') return 'link-terkait';
  if (clean === '/notifikasi-admin') return 'notifikasi-admin';
  return 'beranda';
}

function parseGuruViewFromPath(pathname: string): GuruView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/siswa') return 'siswa';
  if (clean === '/guru') return 'guru';
  if (clean === '/absen-siswa') return 'absen-siswa';
  if (clean === '/layanan-arsip') return 'layanan-arsip';
  if (clean === '/link-terkait') return 'link-terkait';
  return 'beranda';
}

function isAllowedGuruPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return (
    clean === '/' ||
    clean === '/login' ||
    clean === '/reset-password' ||
    clean === '/siswa' ||
    clean === '/guru' ||
    clean === '/absen-siswa' ||
    clean === '/layanan-arsip' ||
    clean === '/link-terkait'
  );
}

function getPathForOperatorView(view: OperatorView): string {
  if (view === 'pengaturan') return '/pengaturan';
  if (view === 'manajemen-akun-guru') return '/manajemen-akun-guru';
  if (view === 'siswa') return '/siswa';
  if (view === 'nipd-validasi') return '/nipd-validasi';
  if (view === 'tanpa-nipd') return '/tanpa-nipd';
  if (view === 'mutasi-siswa') return '/mutasi-siswa';
  if (view === 'pengumuman') return '/pengumuman';
  if (view === 'papan-pengumuman') return '/papan-pengumuman';
  if (view === 'absen-siswa') return '/absen-siswa';
  if (view === 'guru') return '/guru';
  if (view === 'tendik') return '/tendik';
  if (view === 'surat') return '/surat';
  if (view === 'sppd') return '/sppd';
  if (view === 'proposal') return '/proposal';
  if (view === 'notulen-rapat') return '/notulen-rapat';
  if (view === 'agenda-harian') return '/agenda-harian';
  if (view === 'laporan') return '/laporan';
  if (view === 'keuangan') return '/keuangan';
  if (view === 'sarpras') return '/sarpras';
  if (view === 'layanan-arsip') return '/layanan-arsip';
  if (view === 'link-terkait') return '/link-terkait';
  if (view === 'notifikasi-admin') return '/notifikasi-admin';
  return '/';
}

function isProtectedOperatorPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return (
    clean === '/pengaturan' ||
    clean === '/manajemen-akun-guru' ||
    clean === '/nipd-validasi' ||
    clean === '/tanpa-nipd' ||
    clean === '/tendik' ||
    clean === '/surat' ||
    clean === '/sppd' ||
    clean === '/proposal' ||
    clean === '/notulen-rapat' ||
    clean === '/laporan' ||
    clean === '/keuangan' ||
    clean === '/papan-pengumuman' ||
    clean === '/notifikasi-admin'
  );
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [publicSchool, setPublicSchool] =
    useState<PublicSchoolInfo>(EMPTY_PUBLIC_SCHOOL);

  const [operatorView, setOperatorView] = useState<OperatorView>(() =>
    parseOperatorViewFromPath(window.location.pathname)
  );
  const [guruView, setGuruView] = useState<GuruView>(() =>
    parseGuruViewFromPath(window.location.pathname)
  );
  const [dashboardTvBoard, setDashboardTvBoard] = useState<boolean>(
    () => (window.location.pathname.replace(/\/+$/, '') || '/') === '/papan-pengumuman'
  );
  const [activeTab, setActiveTab] = useState<NavTabId>('beranda');
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [accessDeniedNote, setAccessDeniedNote] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const clean = window.location.pathname.replace(/\/+$/, '') || '/';
    if (clean === '/reset-password') {
      return new URLSearchParams(window.location.search).get('token');
    }
    return null;
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [settings, setSettings] = useState<SchoolSettings>(EMPTY_SCHOOL_SETTINGS);
  const [letterPreselectedStudent, setLetterPreselectedStudent] =
    useState<StudentRecord | null>(null);
  const [letterPreselectedTeacher, setLetterPreselectedTeacher] =
    useState<TeacherRecord | null>(null);
  const [sppdPreselectedTeacher, setSppdPreselectedTeacher] =
    useState<TeacherRecord | null>(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [cloudSync, setCloudSync] = useState<CloudSyncStatus | undefined>(
    undefined
  );
  const [homeRefreshSignal, setHomeRefreshSignal] = useState(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const navigateUrl = useCallback((path: string, replace = false) => {
    if (window.location.pathname === path) return;
    if (replace) {
      window.history.replaceState(null, '', path);
    } else {
      window.history.pushState(null, '', path);
    }
  }, []);

  const refreshAuth = useCallback(async (preserveOnTransientError = false) => {
    try {
      const status = await fetchAuthStatus();
      setNeedsInitialSetup(status.needsInitialSetup);
      setPublicSchool(status.school);
      setCloudSync(status.cloudSync);
      setCurrentUser(status.user);
      setLoginNotice(null);
    } catch (err) {
      if (!preserveOnTransientError) {
        setCurrentUser(null);
        setLoginNotice(
          err instanceof Error
            ? err.message
            : 'Tidak dapat terhubung ke server autentikasi.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const refreshUnreadNotifications = useCallback(async () => {
    try {
      const count = await fetchAdminUnreadCount();
      setUnreadNotifCount(count);
    } catch {
      // Ignore transient error when fetching unread badge count
    }
  }, []);

  // Enforce RBAC and URL consistency on auth state change and browser history navigation
  useEffect(() => {
    if (authLoading) return;

    const applyRouteRules = () => {
      const pathname = window.location.pathname;
      const cleanPath = pathname.replace(/\/+$/, '') || '/';
      if (!currentUser) {
        if (cleanPath === '/reset-password') {
          const tokenFromQuery = new URLSearchParams(window.location.search).get(
            'token'
          );
          setResetToken(tokenFromQuery);
          return;
        }
        setResetToken(null);
        if (cleanPath !== '/login' && cleanPath !== '/') {
          setLoginNotice('Silakan login terlebih dahulu untuk mengakses halaman tersebut.');
        }
        navigateUrl('/login', true);
        return;
      }

      if (currentUser.role === 'DASHBOARD_INFO') {
        if (cleanPath === '/papan-pengumuman') {
          setDashboardTvBoard(true);
        } else {
          setDashboardTvBoard(false);
          if (cleanPath !== '/dashboard-informasi') {
            navigateUrl('/dashboard-informasi', true);
          }
        }
        return;
      }

      if (currentUser.role === 'SISWA') {
        if (cleanPath !== '/portal-siswa') {
          navigateUrl('/portal-siswa', true);
        }
        return;
      }

      if (currentUser.role === 'GURU') {
        if (isProtectedOperatorPath(pathname) || !isAllowedGuruPath(pathname)) {
          setAccessDeniedNote(
            'Akses ditolak. Halaman ini tidak tersedia untuk akun Guru.'
          );
          setGuruView('beranda');
          navigateUrl('/', true);
          return;
        }
        if (pathname === '/login' || cleanPath === '/portal-siswa') {
          setGuruView('beranda');
          navigateUrl('/', true);
          return;
        }
        setGuruView(parseGuruViewFromPath(pathname));
        return;
      }

      // OPERATOR
      if (
        pathname === '/login' ||
        cleanPath === '/dashboard-informasi' ||
        cleanPath === '/portal-siswa'
      ) {
        setOperatorView('beranda');
        navigateUrl('/', true);
      } else {
        setOperatorView(parseOperatorViewFromPath(pathname));
      }
    };

    applyRouteRules();

    const handlePopState = () => {
      applyRouteRules();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authLoading, currentUser, navigateUrl]);

  // Load full settings & unread notification count when authenticated as OPERATOR
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'OPERATOR') {
      setSettings(EMPTY_SCHOOL_SETTINGS);
      setUnreadNotifCount(0);
      return;
    }
    let mounted = true;
    loadSchoolSettings()
      .then((loaded) => {
        if (mounted) {
          setSettings(loaded);
          setPublicSchool({
            schoolName: loaded.identity.schoolName,
            city: loaded.identity.city,
            department: loaded.identity.department,
            address: loaded.identity.address,
            logoUrl: loaded.files.logo?.url ?? null,
            logoPemdaUrl: loaded.files.logoPemda?.url ?? null,
          });
        }
      })
      .catch(() => {
        // Keep defaults if loading fails
      });
    fetchAdminUnreadCount()
      .then((count) => {
        if (mounted) {
          setUnreadNotifCount(count);
        }
      })
      .catch(() => {
        // Ignore transient unread count failure
      });
    return () => {
      mounted = false;
    };
  }, [currentUser]);

  // Auto-refresh beranda Operator/Guru, identitas sekolah, dan notifikasi saat ada info baru
  useEffect(() => {
    if (
      !currentUser ||
      (currentUser.role !== 'OPERATOR' && currentUser.role !== 'GURU')
    ) {
      return;
    }

    const syncHomeData = () => {
      setHomeRefreshSignal((prev) => prev + 1);
      void refreshAuth(true);
      if (currentUser.role === 'OPERATOR') {
        loadSchoolSettings()
          .then((loaded) => {
            setSettings(loaded);
            setPublicSchool({
              schoolName: loaded.identity.schoolName,
              city: loaded.identity.city,
              department: loaded.identity.department,
              address: loaded.identity.address,
              logoUrl: loaded.files.logo?.url ?? null,
              logoPemdaUrl: loaded.files.logoPemda?.url ?? null,
            });
          })
          .catch(() => {
            // Keep existing settings on transient refresh failure
          });
        void refreshUnreadNotifications();
      }
    };

    return subscribeAppDataUpdated(syncHomeData, {
      intervalMs: 25_000,
    });
  }, [currentUser, refreshAuth, refreshUnreadNotifications]);

  const handleSettingsChange = (next: SchoolSettings) => {
    setSettings(next);
    setPublicSchool({
      schoolName: next.identity.schoolName,
      city: next.identity.city,
      department: next.identity.department,
      address: next.identity.address,
      logoUrl: next.files.logo?.url ?? null,
      logoPemdaUrl: next.files.logoPemda?.url ?? null,
    });
  };

  const handleAuthenticated = (user: AuthUser) => {
    setCurrentUser(user);
    setNeedsInitialSetup(false);
    setLoginNotice(null);
    setAccessDeniedNote(null);
    setSelectedMenuId(null);
    setActiveTab('beranda');
    setOperatorView('beranda');
    setGuruView('beranda');
    navigateUrl(
      user.role === 'DASHBOARD_INFO'
        ? '/dashboard-informasi'
        : user.role === 'SISWA'
          ? '/portal-siswa'
          : '/',
      true
    );
    void refreshAuth(true);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setCurrentUser(null);
      setSettings(EMPTY_SCHOOL_SETTINGS);
      setUnreadNotifCount(0);
      setOperatorView('beranda');
      setGuruView('beranda');
      setSelectedMenuId(null);
      setAccessDeniedNote(null);
      setLoginNotice(null);
      setActiveTab('beranda');
      navigateUrl('/login', true);
      setLoggingOut(false);
    }
  };

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      setActiveTab(tab);
      setSelectedMenuId(null);
      setOperatorView('beranda');
      setGuruView('beranda');
      navigateUrl('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (tab === 'beranda') {
        setHomeRefreshSignal((prev) => prev + 1);
      }
      if ((tab === 'beranda' || tab === 'profil') && currentUser?.role === 'OPERATOR') {
        void refreshUnreadNotifications();
      }
    },
    [currentUser?.role, navigateUrl, refreshUnreadNotifications]
  );

  const handleNavigateTarget = useCallback(
    (target: AppNavigationTarget) => {
      if (!currentUser) return;
      if (target === 'profil') {
        handleSelectTab('profil');
        return;
      }
      if (
        currentUser.role === 'GURU' &&
        target !== 'siswa' &&
        target !== 'guru' &&
        target !== 'absen-siswa' &&
        target !== 'layanan-arsip' &&
        target !== 'link-terkait'
      ) {
        return;
      }
      setActiveTab('beranda');
      setSelectedMenuId(target);
      if (currentUser.role === 'GURU') {
        setGuruView(target as GuruView);
        navigateUrl(`/${target}`);
      } else {
        setOperatorView(target);
        navigateUrl(getPathForOperatorView(target));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentUser, handleSelectTab, navigateUrl]
  );

  const handleSelectOperatorMenu = (menu: MenuItem) => {
    setActiveTab('beranda');
    setSelectedMenuId(menu.id);
    if (
      menu.id === 'pengaturan' ||
      menu.id === 'manajemen-akun-guru' ||
      menu.id === 'siswa' ||
      menu.id === 'nipd-validasi' ||
      menu.id === 'tanpa-nipd' ||
      menu.id === 'mutasi-siswa' ||
      menu.id === 'pengumuman' ||
      menu.id === 'papan-pengumuman' ||
      menu.id === 'absen-siswa' ||
      menu.id === 'guru' ||
      menu.id === 'tendik' ||
      menu.id === 'surat' ||
      menu.id === 'sppd' ||
      menu.id === 'proposal' ||
      menu.id === 'notulen-rapat' ||
      menu.id === 'agenda-harian' ||
      menu.id === 'laporan' ||
      menu.id === 'keuangan' ||
      menu.id === 'sarpras' ||
      menu.id === 'layanan-arsip' ||
      menu.id === 'link-terkait'
    ) {
      setOperatorView(menu.id);
      navigateUrl(getPathForOperatorView(menu.id));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectGuruMenu = (menu: MenuItem) => {
    setActiveTab('beranda');
    setSelectedMenuId(menu.id);
    if (
      menu.id === 'siswa' ||
      menu.id === 'guru' ||
      menu.id === 'absen-siswa' ||
      menu.id === 'layanan-arsip' ||
      menu.id === 'link-terkait'
    ) {
      setGuruView(menu.id);
      navigateUrl(`/${menu.id}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (authLoading) {
    return (
      <>
        <PWAPromptBanner />
        <div className="min-h-dvh bg-[#F4F7FC] flex items-center justify-center p-6">
          <div className="rounded-2xl bg-white border border-slate-200 px-6 py-5 shadow-xs text-center">
            <p className="text-sm font-semibold text-slate-700">
              Memuat Sistem Administrasi Sekolah...
            </p>
          </div>
        </div>
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <PWAPromptBanner />
        <LoginPage
          school={publicSchool}
          needsInitialSetup={needsInitialSetup}
          cloudSync={cloudSync}
          initialNotice={
            !isOnline
              ? 'Koneksi internet atau server terputus. Pastikan perangkat terhubung ke internet untuk login.'
              : loginNotice
          }
          resetToken={resetToken}
          onClearResetToken={() => {
            setResetToken(null);
            navigateUrl('/login', true);
          }}
          onRetryAuth={() => refreshAuth(false)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  if (currentUser.mustChangePassword) {
    return (
      <>
        <PWAPromptBanner />
        <ForcePasswordChangeScreen
          user={currentUser}
          school={publicSchool}
          onPasswordChanged={(updatedUser) => {
            setCurrentUser(updatedUser);
            navigateUrl('/', true);
          }}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
      </>
    );
  }

  if (currentUser.role === 'DASHBOARD_INFO') {
    if (dashboardTvBoard) {
      return (
        <AnnouncementBoardTvPage
          publicSchool={publicSchool}
          onOpenInfoDashboard={() => {
            setDashboardTvBoard(false);
            navigateUrl('/dashboard-informasi');
          }}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
      );
    }
    return (
      <InformationDashboard
        user={currentUser}
        publicSchool={publicSchool}
        onOpenAnnouncementBoard={() => {
          setDashboardTvBoard(true);
          navigateUrl('/papan-pengumuman');
        }}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />
    );
  }

  if (currentUser.role === 'SISWA') {
    return (
      <>
        <StudentDashboard
          user={currentUser}
          school={publicSchool}
          onPasswordChanged={(updatedUser) => setCurrentUser(updatedUser)}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
        <PWAPromptBanner />
      </>
    );
  }

  if (currentUser.role === 'OPERATOR' && operatorView === 'papan-pengumuman') {
    return (
      <AnnouncementBoardTvPage
        publicSchool={publicSchool}
        onBack={() => {
          setSelectedMenuId('pengumuman');
          setOperatorView('pengumuman');
          navigateUrl('/pengumuman');
        }}
      />
    );
  }

  const effectiveHeaderIdentity =
    currentUser.role === 'OPERATOR'
      ? settings.identity
      : {
          schoolName: publicSchool.schoolName,
          city: publicSchool.city,
          department: publicSchool.department,
          address: publicSchool.address || '',
          academicYear: '',
        };

  const effectiveLogoUrl =
    currentUser.role === 'OPERATOR'
      ? settings.files.logo?.url ?? publicSchool.logoUrl
      : publicSchool.logoUrl;

  const effectiveLogoPemdaUrl =
    currentUser.role === 'OPERATOR'
      ? settings.files.logoPemda?.url ?? publicSchool.logoPemdaUrl
      : publicSchool.logoPemdaUrl;

  const activeViewKey =
    currentUser.role === 'GURU'
      ? guruView === 'beranda'
        ? `guru-tab-${activeTab}`
        : `guru-${guruView}`
      : operatorView === 'beranda'
      ? `op-tab-${activeTab}`
      : `op-${operatorView}`;

  return (
    <div className="min-h-dvh app-ambient-bg text-slate-900 flex flex-col print:bg-white relative overflow-x-hidden">
      <main className="print-container-reset relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 sm:pb-28">
        {!isOnline && (
          <div
            role="alert"
            className="print-hidden mt-3 flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 font-medium shadow-xs"
          >
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Koneksi internet atau server terputus. Perubahan belum tersinkronisasi
              ke server.
            </span>
          </div>
        )}
        <div key={activeViewKey} className="page-enter">
        {currentUser.role === 'GURU' ? (
          guruView === 'siswa' ? (
            <StudentListPage
              userRole="GURU"
              assignedClass={currentUser.assignedClass || ''}
              onOpenProfil={() => handleSelectTab('profil')}
              onBack={() => {
                setGuruView('beranda');
                setActiveTab('beranda');
                setSelectedMenuId(null);
                navigateUrl('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : guruView === 'absen-siswa' ? (
            <AttendancePage
              userRole="GURU"
              assignedClass={currentUser.assignedClass || ''}
              onOpenProfil={() => handleSelectTab('profil')}
              onBack={() => {
                setGuruView('beranda');
                setActiveTab('beranda');
                setSelectedMenuId(null);
                navigateUrl('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : guruView === 'guru' ? (
            <TeacherDataPage
              userRole="GURU"
              onBack={() => {
                setGuruView('beranda');
                setActiveTab('beranda');
                setSelectedMenuId(null);
                navigateUrl('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : guruView === 'layanan-arsip' ? (
            <SchoolOpsPage
              userRole="GURU"
              onBack={() => {
                setGuruView('beranda');
                setActiveTab('beranda');
                setSelectedMenuId(null);
                navigateUrl('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : guruView === 'link-terkait' ? (
            <WorkLinksPage
              userRole="GURU"
              onBack={() => {
                setGuruView('beranda');
                setActiveTab('beranda');
                setSelectedMenuId(null);
                navigateUrl('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : activeTab !== 'beranda' ? (
            <BottomTabViews
              tab={activeTab as BottomTabId}
              user={currentUser}
              school={publicSchool}
              settings={settings}
              onBackHome={() => handleSelectTab('beranda')}
              onNavigate={handleNavigateTarget}
              onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
              onPasswordChanged={(updatedUser) => setCurrentUser(updatedUser)}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          ) : (
            <div className="space-y-4">
              {accessDeniedNote && (
                <div
                  role="alert"
                  className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 font-medium shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{accessDeniedNote}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccessDeniedNote(null)}
                    className="shrink-0 font-bold text-rose-700 hover:text-rose-900 px-2 py-1 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              )}

              <TeacherDashboard
                user={currentUser}
                school={publicSchool}
                selectedMenuId={selectedMenuId}
                refreshSignal={homeRefreshSignal}
                onSelectMenu={handleSelectGuruMenu}
                onOpenProfil={() => handleSelectTab('profil')}
                onLogout={handleLogout}
                loggingOut={loggingOut}
              />
            </div>
          )
        ) : operatorView === 'pengaturan' ? (
          <SettingsPage
            settings={settings}
            cloudSync={cloudSync}
            onCloudSyncChanged={setCloudSync}
            onSettingsChange={handleSettingsChange}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'manajemen-akun-guru' ? (
          <TeacherAccountManagement
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'siswa' ? (
          <StudentListPage
            userRole="OPERATOR"
            onCreateLetterForStudent={(student) => {
              setLetterPreselectedStudent(student);
              setSelectedMenuId('surat');
              setOperatorView('surat');
              navigateUrl('/surat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateMutations={() => {
              setSelectedMenuId('mutasi-siswa');
              setOperatorView('mutasi-siswa');
              navigateUrl('/mutasi-siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNipdValidation={() => {
              setSelectedMenuId('nipd-validasi');
              setOperatorView('nipd-validasi');
              navigateUrl('/nipd-validasi');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNoNipd={() => {
              setSelectedMenuId('tanpa-nipd');
              setOperatorView('tanpa-nipd');
              navigateUrl('/tanpa-nipd');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'nipd-validasi' || operatorView === 'tanpa-nipd' ? (
          <NipdValidationPage
            academicYear={settings.identity.academicYear}
            schoolName={settings.identity.schoolName || publicSchool.schoolName}
            initialTab={operatorView === 'tanpa-nipd' ? 'TANPA_NIPD' : 'VALIDASI'}
            onNavigateStudents={() => {
              setSelectedMenuId('siswa');
              setOperatorView('siswa');
              navigateUrl('/siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateMutations={() => {
              setSelectedMenuId('mutasi-siswa');
              setOperatorView('mutasi-siswa');
              navigateUrl('/mutasi-siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateLetters={() => {
              setSelectedMenuId('surat');
              setOperatorView('surat');
              navigateUrl('/surat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'mutasi-siswa' ? (
          <StudentMutationPage
            userRole="OPERATOR"
            settings={settings}
            onNavigateStudents={() => {
              setSelectedMenuId('siswa');
              setOperatorView('siswa');
              navigateUrl('/siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateLetters={() => {
              setSelectedMenuId('surat');
              setOperatorView('surat');
              navigateUrl('/surat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNipdValidation={() => {
              setSelectedMenuId('nipd-validasi');
              setOperatorView('nipd-validasi');
              navigateUrl('/nipd-validasi');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNoNipd={() => {
              setSelectedMenuId('tanpa-nipd');
              setOperatorView('tanpa-nipd');
              navigateUrl('/tanpa-nipd');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'pengumuman' ? (
          <AnnouncementsPage
            userRole="OPERATOR"
            onOpenTvBoard={() => {
              setSelectedMenuId('papan-pengumuman');
              setOperatorView('papan-pengumuman');
              navigateUrl('/papan-pengumuman');
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'absen-siswa' ? (
          <AttendancePage
            userRole="OPERATOR"
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'guru' ? (
          <TeacherDataPage
            userRole="OPERATOR"
            mode="guru"
            settings={settings}
            onCreateLetterForTeacher={(teacher) => {
              setLetterPreselectedTeacher(teacher);
              setSelectedMenuId('surat');
              setOperatorView('surat');
              navigateUrl('/surat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCreateSppdForTeacher={(teacher) => {
              setSppdPreselectedTeacher(teacher);
              setSelectedMenuId('sppd');
              setOperatorView('sppd');
              navigateUrl('/sppd');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'tendik' ? (
          <TeacherDataPage
            userRole="OPERATOR"
            mode="tendik"
            settings={settings}
            onCreateLetterForTeacher={(teacher) => {
              setLetterPreselectedTeacher(teacher);
              setSelectedMenuId('surat');
              setOperatorView('surat');
              navigateUrl('/surat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCreateSppdForTeacher={(teacher) => {
              setSppdPreselectedTeacher(teacher);
              setSelectedMenuId('sppd');
              setOperatorView('sppd');
              navigateUrl('/sppd');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'surat' ? (
          <LettersPage
            settings={settings}
            initialStudent={letterPreselectedStudent}
            onClearInitialStudent={() => setLetterPreselectedStudent(null)}
            initialTeacher={letterPreselectedTeacher}
            onClearInitialTeacher={() => setLetterPreselectedTeacher(null)}
            onNavigateSettings={() => {
              setSelectedMenuId('pengaturan');
              setOperatorView('pengaturan');
              navigateUrl('/pengaturan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateStudents={() => {
              setSelectedMenuId('siswa');
              setOperatorView('siswa');
              navigateUrl('/siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateMutations={() => {
              setSelectedMenuId('mutasi-siswa');
              setOperatorView('mutasi-siswa');
              navigateUrl('/mutasi-siswa');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNipdValidation={() => {
              setSelectedMenuId('nipd-validasi');
              setOperatorView('nipd-validasi');
              navigateUrl('/nipd-validasi');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateNoNipd={() => {
              setSelectedMenuId('tanpa-nipd');
              setOperatorView('tanpa-nipd');
              navigateUrl('/tanpa-nipd');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'sppd' ? (
          <SppdPage
            userRole="OPERATOR"
            settings={settings}
            initialTeacher={sppdPreselectedTeacher}
            onClearInitialTeacher={() => setSppdPreselectedTeacher(null)}
            onNavigateTeachers={() => {
              setSelectedMenuId('guru');
              setOperatorView('guru');
              navigateUrl('/guru');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateSettings={() => {
              setSelectedMenuId('pengaturan');
              setOperatorView('pengaturan');
              navigateUrl('/pengaturan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'proposal' ? (
          <ProposalPage
            settings={settings}
            onNavigateSettings={() => {
              setSelectedMenuId('pengaturan');
              setOperatorView('pengaturan');
              navigateUrl('/pengaturan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'notulen-rapat' ? (
          <NotulenPage
            settings={settings}
            onNavigateSettings={() => {
              setSelectedMenuId('pengaturan');
              setOperatorView('pengaturan');
              navigateUrl('/pengaturan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateTeachers={() => {
              setSelectedMenuId('guru');
              setOperatorView('guru');
              navigateUrl('/guru');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'agenda-harian' ? (
          <AgendaHarianPage
            user={currentUser}
            schoolName={
              settings.identity.schoolName || publicSchool.schoolName
            }
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void refreshUnreadNotifications();
            }}
          />
        ) : operatorView === 'laporan' ? (
          <ReportsPage
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void refreshUnreadNotifications();
            }}
          />
        ) : operatorView === 'keuangan' ? (
          <FinancePage
            onNavigateReports={() => {
              setSelectedMenuId('laporan');
              setOperatorView('laporan');
              navigateUrl('/laporan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'sarpras' ? (
          <SarprasPage
            userRole="OPERATOR"
            onNavigateReports={() => {
              setSelectedMenuId('laporan');
              setOperatorView('laporan');
              navigateUrl('/laporan');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'layanan-arsip' ? (
          <SchoolOpsPage
            userRole="OPERATOR"
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'link-terkait' ? (
          <WorkLinksPage
            userRole="OPERATOR"
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : operatorView === 'notifikasi-admin' ? (
          <AdminNotificationsPage
            onUnreadCountChange={setUnreadNotifCount}
            onNavigateTarget={(target) => handleNavigateTarget(target)}
            onBack={() => {
              setOperatorView('beranda');
              setActiveTab('beranda');
              setSelectedMenuId(null);
              navigateUrl(getPathForOperatorView('beranda'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void refreshUnreadNotifications();
            }}
          />
        ) : activeTab !== 'beranda' ? (
          <BottomTabViews
            tab={activeTab as BottomTabId}
            user={currentUser}
            school={publicSchool}
            settings={settings}
            unreadNotifCount={unreadNotifCount}
            onBackHome={() => handleSelectTab('beranda')}
            onNavigate={handleNavigateTarget}
            onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
            onPasswordChanged={(updatedUser) => setCurrentUser(updatedUser)}
            onLogout={handleLogout}
            loggingOut={loggingOut}
          />
        ) : (
          <div className="space-y-4 sm:space-y-5">
            {/* Header Identitas Sekolah */}
            <SchoolHeader
              identity={effectiveHeaderIdentity}
              logoUrl={effectiveLogoUrl}
              logoPemdaUrl={effectiveLogoPemdaUrl}
            />

            {/* Pengingat Agenda Hari Ini & Besok */}
            <AgendaReminderBanner
              refreshSignal={homeRefreshSignal}
              onOpenAgenda={() => {
                setSelectedMenuId('agenda-harian');
                setOperatorView('agenda-harian');
                navigateUrl('/agenda-harian');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {/* Menu Utama Operator */}
            <MenuGrid
              items={OPERATOR_MENU_ITEMS}
              selectedMenuId={selectedMenuId}
              onSelectMenu={handleSelectOperatorMenu}
            />
          </div>
        )}
        </div>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        canGoBack={
          currentUser.role === 'GURU'
            ? guruView !== 'beranda' || activeTab !== 'beranda'
            : operatorView !== 'beranda' || activeTab !== 'beranda'
        }
        onBack={() => handleSelectTab('beranda')}
        menuItems={
          currentUser.role === 'GURU' ? GURU_MENU_ITEMS : OPERATOR_MENU_ITEMS
        }
        selectedMenuId={selectedMenuId}
        onSelectMenu={
          currentUser.role === 'GURU'
            ? handleSelectGuruMenu
            : handleSelectOperatorMenu
        }
      />
      <PWAPromptBanner />
    </div>
  );
}
