import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { SchoolHeader } from './components/SchoolHeader';
import {
  getMenusForAllowedIds,
  MenuGrid,
  MenuItem,
  SchoolSummaryStrip,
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
import { PpdbPage } from './components/PpdbPage';
import { PrestasiPembinaanPage } from './components/PrestasiPembinaanPage';
import { AlumniPage } from './components/AlumniPage';
import { PembagianTugasPage } from './components/PembagianTugasPage';
import { PerangkatPembelajaranPage } from './components/PerangkatPembelajaranPage';
import { JadwalPelajaranPage } from './components/JadwalPelajaranPage';
import { ERaporPage } from './components/ERaporPage';
import { KalenderPendidikanPage } from './components/KalenderPendidikanPage';
import { HakAksesPage } from './components/HakAksesPage';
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
  StaffRole,
} from './types/auth';
import type { SchoolDashboardSummary } from './types/dashboardInfo';
import {
  ALL_MENU_IDS,
  DEFAULT_ROLE_PERMISSION_PROFILES,
  type AppMenuId,
  type RolePermissionProfile,
} from './types/rolePermissions';
import type { StudentRecord } from './types/student';
import type { TeacherRecord } from './types/teacher';
import { fetchAuthStatus, logoutUser } from './lib/authApi';
import { fetchSchoolDashboardSummary } from './lib/dashboardInfoApi';
import { subscribeAppDataUpdated } from './lib/liveSync';
import { fetchAdminUnreadCount } from './lib/notificationApi';
import { loadSchoolSettings } from './lib/settingsStorage';
import { PWAPromptBanner } from './components/PWAPromptBanner';

type StaffView = 'beranda' | AppMenuId;

const ALL_MENU_ID_SET = new Set<string>(ALL_MENU_IDS);

const EMPTY_PUBLIC_SCHOOL: PublicSchoolInfo = {
  schoolName: '',
  city: '',
  department: '',
  address: '',
  logoUrl: null,
  logoPemdaUrl: null,
};

function isStaffRole(role: AuthUser['role']): role is StaffRole {
  return (
    role === 'OPERATOR' ||
    role === 'ADMIN_SISTEM' ||
    role === 'KEPALA_SEKOLAH' ||
    role === 'TATA_USAHA' ||
    role === 'GURU'
  );
}

function parseStaffViewFromPath(pathname: string): StaffView {
  const clean = (pathname.replace(/\/+$/, '') || '/').replace(/^\//, '');
  if (clean && ALL_MENU_ID_SET.has(clean)) {
    return clean as AppMenuId;
  }
  return 'beranda';
}

function getPathForStaffView(view: StaffView): string {
  if (view === 'beranda') return '/';
  return `/${view}`;
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [rolePermissions, setRolePermissions] =
    useState<RolePermissionProfile | null>(null);
  const [publicSchool, setPublicSchool] =
    useState<PublicSchoolInfo>(EMPTY_PUBLIC_SCHOOL);
  const [schoolSummary, setSchoolSummary] =
    useState<SchoolDashboardSummary | null>(null);

  const [staffView, setStaffView] = useState<StaffView>(() =>
    parseStaffViewFromPath(window.location.pathname)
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

  const effectiveProfile = useMemo<RolePermissionProfile | null>(() => {
    if (!currentUser || !isStaffRole(currentUser.role)) return null;
    return (
      rolePermissions ||
      DEFAULT_ROLE_PERMISSION_PROFILES[currentUser.role]
    );
  }, [currentUser, rolePermissions]);

  const allowedMenuSet = useMemo(
    () => new Set<string>(effectiveProfile?.allowedMenus || []),
    [effectiveProfile]
  );

  const visibleMenuItems = useMemo<MenuItem[]>(() => {
    if (!effectiveProfile) return [];
    return getMenusForAllowedIds(effectiveProfile.allowedMenus);
  }, [effectiveProfile]);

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
      setRolePermissions(status.permissions ?? null);
      setLoginNotice(null);
    } catch (err) {
      if (!preserveOnTransientError) {
        setCurrentUser(null);
        setRolePermissions(null);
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

  const refreshSummary = useCallback(async () => {
    try {
      const data = await fetchSchoolDashboardSummary();
      setSchoolSummary(data);
    } catch {
      // Summary strip hides gracefully if unavailable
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
          setLoginNotice(
            'Silakan login terlebih dahulu untuk mengakses halaman tersebut.'
          );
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

      // Unified 5-role Staff Navigation (OPERATOR, ADMIN_SISTEM, KEPALA_SEKOLAH, TATA_USAHA, GURU)
      if (
        cleanPath === '/login' ||
        cleanPath === '/dashboard-informasi' ||
        cleanPath === '/portal-siswa'
      ) {
        setStaffView('beranda');
        navigateUrl('/', true);
        return;
      }

      const requestedView = parseStaffViewFromPath(pathname);
      if (requestedView !== 'beranda' && !allowedMenuSet.has(requestedView)) {
        setAccessDeniedNote(
          'Akses ditolak. Menu ini tidak diaktifkan untuk peran akun Anda.'
        );
        setStaffView('beranda');
        navigateUrl('/', true);
        return;
      }

      setStaffView(requestedView);
    };

    applyRouteRules();

    const handlePopState = () => {
      applyRouteRules();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authLoading, currentUser, allowedMenuSet, navigateUrl]);

  // Load settings, dashboard summary & notification badge for authenticated staff
  useEffect(() => {
    if (!currentUser || !isStaffRole(currentUser.role)) {
      setSettings(EMPTY_SCHOOL_SETTINGS);
      setSchoolSummary(null);
      setUnreadNotifCount(0);
      return;
    }

    let mounted = true;
    loadSchoolSettings()
      .then((loaded) => {
        if (mounted && loaded.identity.schoolName) {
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
        // Keep existing public school info if restricted
      });

    void refreshSummary();

    if (
      allowedMenuSet.has('notifikasi-admin') ||
      effectiveProfile?.canApproveDocuments
    ) {
      fetchAdminUnreadCount()
        .then((count) => {
          if (mounted) setUnreadNotifCount(count);
        })
        .catch(() => {});
    } else {
      setUnreadNotifCount(0);
    }

    return () => {
      mounted = false;
    };
  }, [currentUser, allowedMenuSet, effectiveProfile, refreshSummary]);

  // Auto-refresh staff dashboard summary, auth status, and notifications on live sync
  useEffect(() => {
    if (!currentUser || !isStaffRole(currentUser.role)) {
      return;
    }

    const syncHomeData = () => {
      setHomeRefreshSignal((prev) => prev + 1);
      void refreshAuth(true);
      void refreshSummary();
      loadSchoolSettings()
        .then((loaded) => {
          if (loaded.identity.schoolName) {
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
        .catch(() => {});
      if (
        allowedMenuSet.has('notifikasi-admin') ||
        effectiveProfile?.canApproveDocuments
      ) {
        void refreshUnreadNotifications();
      }
    };

    return subscribeAppDataUpdated(syncHomeData, {
      intervalMs: 25_000,
    });
  }, [
    currentUser,
    allowedMenuSet,
    effectiveProfile,
    refreshAuth,
    refreshSummary,
    refreshUnreadNotifications,
  ]);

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
    setStaffView('beranda');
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
      setRolePermissions(null);
      setSchoolSummary(null);
      setSettings(EMPTY_SCHOOL_SETTINGS);
      setUnreadNotifCount(0);
      setStaffView('beranda');
      setSelectedMenuId(null);
      setAccessDeniedNote(null);
      setLoginNotice(null);
      setActiveTab('beranda');
      navigateUrl('/login', true);
      setLoggingOut(false);
    }
  };

  const returnToBeranda = useCallback(() => {
    setStaffView('beranda');
    setActiveTab('beranda');
    setSelectedMenuId(null);
    navigateUrl('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigateUrl]);

  const openStaffMenuById = useCallback(
    (menuId: AppMenuId) => {
      if (!currentUser || !isStaffRole(currentUser.role)) return;
      if (!allowedMenuSet.has(menuId)) {
        setAccessDeniedNote(
          'Menu ini belum diaktifkan untuk peran akun Anda.'
        );
        return;
      }
      setAccessDeniedNote(null);
      setActiveTab('beranda');
      setSelectedMenuId(menuId);
      setStaffView(menuId);
      navigateUrl(getPathForStaffView(menuId));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentUser, allowedMenuSet, navigateUrl]
  );

  const handleSelectStaffMenu = useCallback(
    (menu: MenuItem) => {
      openStaffMenuById(menu.id);
    },
    [openStaffMenuById]
  );

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      setActiveTab(tab);
      setSelectedMenuId(null);
      setStaffView('beranda');
      navigateUrl('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (tab === 'beranda') {
        setHomeRefreshSignal((prev) => prev + 1);
        void refreshSummary();
      }
      if (
        (tab === 'beranda' || tab === 'profil') &&
        (allowedMenuSet.has('notifikasi-admin') ||
          effectiveProfile?.canApproveDocuments)
      ) {
        void refreshUnreadNotifications();
      }
    },
    [
      allowedMenuSet,
      effectiveProfile,
      navigateUrl,
      refreshSummary,
      refreshUnreadNotifications,
    ]
  );

  const handleNavigateTarget = useCallback(
    (target: AppNavigationTarget) => {
      if (!currentUser) return;
      if (target === 'profil') {
        handleSelectTab('profil');
        return;
      }
      openStaffMenuById(target);
    },
    [currentUser, handleSelectTab, openStaffMenuById]
  );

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

  if (staffView === 'papan-pengumuman') {
    return (
      <AnnouncementBoardTvPage
        publicSchool={publicSchool}
        onBack={() => {
          if (allowedMenuSet.has('pengumuman')) {
            openStaffMenuById('pengumuman');
          } else {
            returnToBeranda();
          }
        }}
      />
    );
  }

  const isGuru = currentUser.role === 'GURU';
  const canManageSettings = Boolean(effectiveProfile?.canManageSettings);
  const canManageAccounts = Boolean(effectiveProfile?.canManageAccounts);
  const canManagePermissions = Boolean(effectiveProfile?.canManagePermissions);
  const canEditStudents = Boolean(effectiveProfile?.canEditStudents);
  const canEditAcademic = Boolean(effectiveProfile?.canEditAcademic);
  const canEditOffice = Boolean(effectiveProfile?.canEditOffice);
  const canApproveDocuments = Boolean(effectiveProfile?.canApproveDocuments);
  const canManageSchoolAcademic =
    !isGuru && (canEditAcademic || canEditOffice || canManageSettings);
  const canViewNotifications =
    allowedMenuSet.has('notifikasi-admin') || canApproveDocuments;

  const effectiveHeaderIdentity = settings.identity.schoolName
    ? settings.identity
    : {
        schoolName: publicSchool.schoolName,
        city: publicSchool.city,
        department: publicSchool.department,
        address: publicSchool.address || '',
        academicYear: '',
      };

  const effectiveLogoUrl = settings.files.logo?.url ?? publicSchool.logoUrl;
  const effectiveLogoPemdaUrl =
    settings.files.logoPemda?.url ?? publicSchool.logoPemdaUrl;

  const activeViewKey =
    staffView === 'beranda'
      ? `${currentUser.role}-tab-${activeTab}`
      : `${currentUser.role}-${staffView}`;

  const renderStaffView = () => {
    switch (staffView) {
      case 'pengaturan':
        return (
          <SettingsPage
            settings={settings}
            cloudSync={cloudSync}
            onCloudSyncChanged={setCloudSync}
            onSettingsChange={handleSettingsChange}
            onBack={returnToBeranda}
          />
        );

      case 'manajemen-akun-guru':
        return <TeacherAccountManagement onBack={returnToBeranda} />;

      case 'hak-akses':
        return (
          <HakAksesPage
            onBack={returnToBeranda}
            currentUserRole={currentUser.role as StaffRole}
            canManagePermissions={canManagePermissions}
            onPermissionsUpdated={() => {
              void refreshAuth(true);
            }}
          />
        );

      case 'siswa':
        return (
          <StudentListPage
            userRole={currentUser.role}
            assignedClass={currentUser.assignedClass || ''}
            canEdit={canEditStudents || isGuru}
            canManageMaster={canEditStudents}
            onOpenProfil={() => handleSelectTab('profil')}
            onCreateLetterForStudent={
              allowedMenuSet.has('surat')
                ? (student) => {
                    setLetterPreselectedStudent(student);
                    openStaffMenuById('surat');
                  }
                : undefined
            }
            onNavigateMutations={
              allowedMenuSet.has('mutasi-siswa')
                ? () => openStaffMenuById('mutasi-siswa')
                : undefined
            }
            onNavigateNipdValidation={
              allowedMenuSet.has('nipd-validasi')
                ? () => openStaffMenuById('nipd-validasi')
                : undefined
            }
            onNavigateNoNipd={
              allowedMenuSet.has('tanpa-nipd')
                ? () => openStaffMenuById('tanpa-nipd')
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'ppdb-spmb':
        return (
          <PpdbPage
            onBack={returnToBeranda}
            canEdit={canEditStudents}
            canEnroll={canEditStudents}
          />
        );

      case 'nipd-validasi':
      case 'tanpa-nipd':
        return (
          <NipdValidationPage
            academicYear={settings.identity.academicYear}
            schoolName={settings.identity.schoolName || publicSchool.schoolName}
            initialTab={staffView === 'tanpa-nipd' ? 'TANPA_NIPD' : 'VALIDASI'}
            onNavigateStudents={
              allowedMenuSet.has('siswa')
                ? () => openStaffMenuById('siswa')
                : undefined
            }
            onNavigateMutations={
              allowedMenuSet.has('mutasi-siswa')
                ? () => openStaffMenuById('mutasi-siswa')
                : undefined
            }
            onNavigateLetters={
              allowedMenuSet.has('surat')
                ? () => openStaffMenuById('surat')
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'mutasi-siswa':
        return (
          <StudentMutationPage
            userRole={canEditStudents ? 'OPERATOR' : currentUser.role}
            settings={settings}
            onNavigateStudents={
              allowedMenuSet.has('siswa')
                ? () => openStaffMenuById('siswa')
                : undefined
            }
            onNavigateLetters={
              allowedMenuSet.has('surat')
                ? () => openStaffMenuById('surat')
                : undefined
            }
            onNavigateNipdValidation={
              allowedMenuSet.has('nipd-validasi')
                ? () => openStaffMenuById('nipd-validasi')
                : undefined
            }
            onNavigateNoNipd={
              allowedMenuSet.has('tanpa-nipd')
                ? () => openStaffMenuById('tanpa-nipd')
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'absen-siswa':
      case 'rekap-absensi':
      case 'absensi-ekskul':
        return (
          <AttendancePage
            userRole={currentUser.role}
            assignedClass={currentUser.assignedClass || ''}
            canManageAllTargets={!isGuru}
            initialSubmenu={
              staffView === 'rekap-absensi'
                ? 'REKAP_BULANAN'
                : staffView === 'absensi-ekskul'
                  ? 'EKSTRAKURIKULER'
                  : undefined
            }
            settings={settings}
            currentUser={currentUser}
            onOpenProfil={() => handleSelectTab('profil')}
            onBack={returnToBeranda}
          />
        );

      case 'prestasi-pembinaan':
        return (
          <PrestasiPembinaanPage
            onBack={returnToBeranda}
            canEdit={canEditStudents || canEditAcademic}
          />
        );

      case 'alumni-kelulusan':
        return (
          <AlumniPage onBack={returnToBeranda} canEdit={canEditStudents} />
        );

      case 'guru':
      case 'tendik':
        return (
          <TeacherDataPage
            userRole={
              canEditOffice || canManageSettings ? 'OPERATOR' : currentUser.role
            }
            mode={staffView === 'tendik' ? 'tendik' : 'guru'}
            settings={settings}
            onCreateLetterForTeacher={
              allowedMenuSet.has('surat')
                ? (teacher) => {
                    setLetterPreselectedTeacher(teacher);
                    openStaffMenuById('surat');
                  }
                : undefined
            }
            onCreateSppdForTeacher={
              allowedMenuSet.has('sppd')
                ? (teacher) => {
                    setSppdPreselectedTeacher(teacher);
                    openStaffMenuById('sppd');
                  }
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'pembagian-tugas':
        return (
          <PembagianTugasPage
            onBack={returnToBeranda}
            canManage={canManageSchoolAcademic}
          />
        );

      case 'perangkat-pembelajaran':
        return (
          <PerangkatPembelajaranPage
            onBack={returnToBeranda}
            canEdit={canEditAcademic || canManageSettings}
            canApprove={canApproveDocuments}
            defaultTeacherId={currentUser.teacherRecordId ?? null}
          />
        );

      case 'jadwal-pelajaran':
        return (
          <JadwalPelajaranPage
            onBack={returnToBeranda}
            canManage={canManageSchoolAcademic}
          />
        );

      case 'e-rapor':
        return (
          <ERaporPage
            onBack={returnToBeranda}
            canEdit={canEditAcademic || canEditStudents}
          />
        );

      case 'agenda-harian':
        return (
          <AgendaHarianPage
            user={
              canEditOffice || canApproveDocuments
                ? { ...currentUser, role: 'OPERATOR' }
                : currentUser
            }
            schoolName={
              settings.identity.schoolName || publicSchool.schoolName
            }
            onBack={() => {
              returnToBeranda();
              if (canViewNotifications) void refreshUnreadNotifications();
            }}
          />
        );

      case 'surat':
        return (
          <LettersPage
            settings={settings}
            initialStudent={letterPreselectedStudent}
            onClearInitialStudent={() => setLetterPreselectedStudent(null)}
            initialTeacher={letterPreselectedTeacher}
            onClearInitialTeacher={() => setLetterPreselectedTeacher(null)}
            onNavigateSettings={() =>
              canManageSettings && openStaffMenuById('pengaturan')
            }
            onNavigateStudents={() => openStaffMenuById('siswa')}
            onNavigateMutations={
              allowedMenuSet.has('mutasi-siswa')
                ? () => openStaffMenuById('mutasi-siswa')
                : undefined
            }
            onNavigateNipdValidation={
              allowedMenuSet.has('nipd-validasi')
                ? () => openStaffMenuById('nipd-validasi')
                : undefined
            }
            onNavigateNoNipd={
              allowedMenuSet.has('tanpa-nipd')
                ? () => openStaffMenuById('tanpa-nipd')
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'sppd':
        return (
          <SppdPage
            userRole={canEditOffice ? 'OPERATOR' : 'GURU'}
            settings={settings}
            initialTeacher={sppdPreselectedTeacher}
            onClearInitialTeacher={() => setSppdPreselectedTeacher(null)}
            onNavigateTeachers={() => openStaffMenuById('guru')}
            onNavigateSettings={() =>
              canManageSettings && openStaffMenuById('pengaturan')
            }
            onBack={returnToBeranda}
          />
        );

      case 'proposal':
        return (
          <ProposalPage
            settings={settings}
            onNavigateSettings={() =>
              canManageSettings && openStaffMenuById('pengaturan')
            }
            onBack={returnToBeranda}
          />
        );

      case 'notulen-rapat':
        return (
          <NotulenPage
            settings={settings}
            onNavigateSettings={() =>
              canManageSettings && openStaffMenuById('pengaturan')
            }
            onNavigateTeachers={() => openStaffMenuById('guru')}
            onBack={returnToBeranda}
          />
        );

      case 'sarpras':
        return (
          <SarprasPage
            userRole={canEditOffice ? 'OPERATOR' : 'GURU'}
            onNavigateReports={
              allowedMenuSet.has('laporan')
                ? () => openStaffMenuById('laporan')
                : undefined
            }
            onBack={returnToBeranda}
          />
        );

      case 'layanan-arsip':
        return (
          <SchoolOpsPage
            userRole={canEditOffice ? 'OPERATOR' : 'GURU'}
            schoolName={settings.identity.schoolName}
            academicYear={settings.identity.academicYear}
            onBack={returnToBeranda}
          />
        );

      case 'kalender-pendidikan':
        return (
          <KalenderPendidikanPage
            onBack={returnToBeranda}
            canEdit={canEditOffice || canManageSettings || canEditAcademic}
          />
        );

      case 'pengumuman':
        return (
          <AnnouncementsPage
            userRole={
              canEditOffice || canManageSettings ? 'OPERATOR' : currentUser.role
            }
            onOpenTvBoard={() => openStaffMenuById('papan-pengumuman')}
            onBack={returnToBeranda}
          />
        );

      case 'link-terkait':
        return (
          <WorkLinksPage
            userRole={
              canEditOffice || canManageSettings ? 'OPERATOR' : currentUser.role
            }
            onBack={returnToBeranda}
          />
        );

      case 'laporan':
        return (
          <ReportsPage
            canEdit={canEditOffice || canManageSettings || canApproveDocuments}
            onBack={() => {
              returnToBeranda();
              if (canViewNotifications) void refreshUnreadNotifications();
            }}
          />
        );

      case 'notifikasi-admin':
        return (
          <AdminNotificationsPage
            onUnreadCountChange={setUnreadNotifCount}
            onNavigateTarget={(target) => handleNavigateTarget(target)}
            onBack={() => {
              returnToBeranda();
              if (canViewNotifications) void refreshUnreadNotifications();
            }}
          />
        );

      default:
        return null;
    }
  };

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
          {staffView !== 'beranda' ? (
            renderStaffView()
          ) : activeTab !== 'beranda' ? (
            <BottomTabViews
              tab={activeTab as BottomTabId}
              user={currentUser}
              school={publicSchool}
              settings={settings}
              unreadNotifCount={unreadNotifCount}
              canViewNotifications={canViewNotifications}
              onBackHome={() => handleSelectTab('beranda')}
              onNavigate={handleNavigateTarget}
              onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
              onPasswordChanged={(updatedUser) => setCurrentUser(updatedUser)}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          ) : (
            <div className="space-y-4 sm:space-y-5">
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

              {isGuru ? (
                <TeacherDashboard
                  user={currentUser}
                  school={publicSchool}
                  selectedMenuId={selectedMenuId}
                  refreshSignal={homeRefreshSignal}
                  menuItems={visibleMenuItems}
                  summary={schoolSummary}
                  allowedMenuIds={allowedMenuSet}
                  onNavigateMenu={openStaffMenuById}
                  onSelectMenu={handleSelectStaffMenu}
                  onOpenProfil={() => handleSelectTab('profil')}
                  onLogout={handleLogout}
                  loggingOut={loggingOut}
                />
              ) : (
                <>
                  <SchoolHeader
                    identity={effectiveHeaderIdentity}
                    logoUrl={effectiveLogoUrl}
                    logoPemdaUrl={effectiveLogoPemdaUrl}
                  />

                  {allowedMenuSet.has('agenda-harian') && (
                    <AgendaReminderBanner
                      refreshSignal={homeRefreshSignal}
                      onOpenAgenda={() => openStaffMenuById('agenda-harian')}
                    />
                  )}

                  <SchoolSummaryStrip
                    summary={schoolSummary}
                    allowedMenuIds={allowedMenuSet}
                    onNavigateMenu={openStaffMenuById}
                  />

                  <MenuGrid
                    items={visibleMenuItems}
                    selectedMenuId={selectedMenuId}
                    onSelectMenu={handleSelectStaffMenu}
                    grouped={true}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        canGoBack={staffView !== 'beranda' || activeTab !== 'beranda'}
        onBack={() => handleSelectTab('beranda')}
        menuItems={visibleMenuItems}
        selectedMenuId={selectedMenuId}
        onSelectMenu={handleSelectStaffMenu}
      />
      <PWAPromptBanner />
    </div>
  );
}
