import React, { useEffect, useState } from 'react';
import { AlertCircle, BookOpen, LogOut, Sparkles } from 'lucide-react';
import type { AuthUser, PublicSchoolInfo } from '../types/auth';
import type { SchoolDashboardSummary } from '../types/dashboardInfo';
import type { AppMenuId } from '../types/rolePermissions';
import { getExtracurricularOverview } from '../lib/attendanceApi';
import {
  listLearningMaterials,
  listLessonSchedules,
  listTeacherPortfolios,
  listTeachingJournals,
} from '../lib/academicApi';
import { SchoolHeader } from './SchoolHeader';
import {
  GURU_MENU_ITEMS,
  MenuGrid,
  MenuItem,
  SchoolSummaryStrip,
} from './MenuGrid';
import { AdminAvatarIcon } from './MenuIcons';
import { AgendaReminderBanner } from './AgendaReminderBanner';
import { AppGuideModal } from './AppGuidePanel';

interface TeacherDashboardProps {
  user: AuthUser;
  school: PublicSchoolInfo;
  selectedMenuId: string | null;
  refreshSignal?: number;
  menuItems?: MenuItem[];
  summary?: SchoolDashboardSummary | null;
  allowedMenuIds?: Set<string>;
  onNavigateMenu?: (menuId: AppMenuId) => void;
  onSelectMenu: (menu: MenuItem) => void;
  onOpenProfil?: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  user,
  school,
  selectedMenuId,
  refreshSignal,
  menuItems,
  summary = null,
  allowedMenuIds,
  onNavigateMenu,
  onSelectMenu,
  onOpenProfil,
  onLogout,
  loggingOut = false,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const [supervisedEkskuls, setSupervisedEkskuls] = useState<string[]>([]);
  const [teacherStats, setTeacherStats] = useState<{
    todayScheduleCount: number;
    monthJournalCount: number;
    materialCount: number;
    materialApprovedCount: number;
    totalJp: number;
    portfolioCount: number;
  }>({
    todayScheduleCount: 0,
    monthJournalCount: 0,
    materialCount: 0,
    materialApprovedCount: 0,
    totalJp: 0,
    portfolioCount: 0,
  });
  const assignedClass = (user.assignedClass || '').trim();

  useEffect(() => {
    let mounted = true;
    getExtracurricularOverview()
      .then((res) => {
        if (mounted) {
          setSupervisedEkskuls(res.activities.map((a) => a.name));
        }
      })
      .catch(() => undefined);

    const ownIds = new Set(
      [user.teacherRecordId, user.id].filter((v): v is string => Boolean(v))
    );
    const todayJsDay = new Date().getDay(); // 0 Sun, 1 Mon..6 Sat
    const currentMonth = new Date().toISOString().slice(0, 7);
    const canCheck = (id: AppMenuId) => !allowedMenuIds || allowedMenuIds.has(id);

    Promise.all([
      canCheck('jadwal-pelajaran')
        ? listLessonSchedules().catch(() => [])
        : Promise.resolve([]),
      canCheck('jurnal-mengajar')
        ? listTeachingJournals({ month: currentMonth }).catch(() => [])
        : Promise.resolve([]),
      canCheck('perangkat-pembelajaran')
        ? listLearningMaterials().catch(() => [])
        : Promise.resolve([]),
      canCheck('portofolio-guru')
        ? listTeacherPortfolios().catch(() => [])
        : Promise.resolve([]),
    ]).then(([schedules, journals, materials, portfolios]) => {
      if (!mounted) return;
      const mySchedulesToday = schedules.filter(
        (s) => ownIds.has(s.teacherId) && s.dayOfWeek === todayJsDay
      ).length;
      const myMaterials = materials.filter((m) => ownIds.has(m.teacherId));
      const myApprovedMaterials = myMaterials.filter(
        (m) => m.approvalStatus === 'DISETUJUI'
      ).length;
      const myPortfolios = portfolios.filter((p) => ownIds.has(p.teacherId));
      const totalJp = myPortfolios.reduce((acc, p) => acc + (Number(p.jpHours) || 0), 0);
      setTeacherStats({
        todayScheduleCount: mySchedulesToday,
        monthJournalCount: journals.length,
        materialCount: myMaterials.length,
        materialApprovedCount: myApprovedMaterials,
        totalJp,
        portfolioCount: myPortfolios.length,
      });
    });

    return () => {
      mounted = false;
    };
  }, [refreshSignal, user.id, user.teacherRecordId, allowedMenuIds]);

  const hasPembina = supervisedEkskuls.length > 0;
  const activeMenuItems = menuItems && menuItems.length > 0 ? menuItems : GURU_MENU_ITEMS;
  const canOpen = (id: AppMenuId) => !allowedMenuIds || allowedMenuIds.has(id);

  const rawTeacherCards: Array<{
    id: AppMenuId;
    label: string;
    value: string | number;
    meta: string;
    tone: string;
  }> = [
    {
      id: 'jadwal-pelajaran',
      label: 'Jadwal Hari Ini',
      value: teacherStats.todayScheduleCount,
      meta: 'Jam mengajar saya',
      tone: 'border-sky-200 bg-sky-50/70 text-sky-900',
    },
    {
      id: 'jurnal-mengajar',
      label: 'Jurnal Bulan Ini',
      value: teacherStats.monthJournalCount,
      meta: 'Pertemuan tercatat',
      tone: 'border-teal-200 bg-teal-50/70 text-teal-900',
    },
    {
      id: 'perangkat-pembelajaran',
      label: 'Perangkat Ajar',
      value: teacherStats.materialCount,
      meta: `${teacherStats.materialApprovedCount} disetujui KS`,
      tone: 'border-purple-200 bg-purple-50/70 text-purple-900',
    },
    {
      id: 'portofolio-guru',
      label: 'Portofolio & JP',
      value: `${teacherStats.totalJp} JP`,
      meta: `${teacherStats.portfolioCount} kegiatan/karya`,
      tone: 'border-amber-200 bg-amber-50/70 text-amber-900',
    },
  ];
  const teacherCards = rawTeacherCards.filter((c) => canOpen(c.id));

  return (
    <div className="space-y-4 sm:space-y-5">
      <SchoolHeader
        identity={{
          schoolName: school.schoolName,
          city: school.city,
          department: school.department,
          address: school.address || '',
          academicYear: '',
        }}
        logoUrl={school.logoUrl}
        logoPemdaUrl={school.logoPemdaUrl}
      />

      {/* Bilah Identitas Guru */}
      <section
        aria-label="Informasi Akun Guru"
        className="rounded-2xl bg-white/92 backdrop-blur-md border border-white/90 shadow-[0_6px_24px_rgba(15,35,66,0.06)] p-3 sm:p-4 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <AdminAvatarIcon className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <h2 className="text-sm sm:text-base font-extrabold text-[#17325C] truncate">
                  {user.fullName}
                </h2>
                <span aria-hidden="true" className="text-slate-300 text-xs">
                  ·
                </span>
                <span
                  className={`text-xs font-bold whitespace-nowrap ${
                    assignedClass || hasPembina ? 'text-[#1D63D8]' : 'text-amber-700'
                  }`}
                >
                  {assignedClass
                    ? `Kelas ${assignedClass}`
                    : hasPembina
                      ? `Pembina: ${supervisedEkskuls.join(', ')}`
                      : 'Belum Pilih Kelas'}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
                <span>NIP: {user.nip || '-'}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{user.username}</span>
                {assignedClass && hasPembina && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                      <Sparkles className="w-3 h-3" />
                      Pembina {supervisedEkskuls.join(', ')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 text-xs font-bold text-[#1D63D8] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Panduan</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#FF5B4D] to-[#DC3026] hover:brightness-105 disabled:opacity-60 px-3 text-xs font-bold text-white shadow-[0_4px_14px_rgba(220,48,38,0.28)] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{loggingOut ? 'Keluar...' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {!assignedClass && !hasPembina && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="font-medium truncate">Kelas belum dipilih.</span>
            </div>
            {onOpenProfil && (
              <button
                type="button"
                onClick={onOpenProfil}
                className="rounded-lg border border-amber-300 bg-white hover:bg-amber-100 px-3 py-1.5 font-bold text-amber-900 cursor-pointer whitespace-nowrap min-h-[38px] shrink-0"
              >
                Pilih Kelas
              </button>
            )}
          </div>
        )}
      </section>

      {onNavigateMenu && teacherCards.length > 0 && (
        <section
          aria-label="Ringkasan Tugas Mengajar"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {teacherCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateMenu(card.id)}
              className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all hover:border-[#1D63D8]/50 hover:shadow-xs cursor-pointer ${card.tone}`}
            >
              <div className="text-[11px] font-bold opacity-80 truncate">
                {card.label}
              </div>
              <div className="mt-0.5 text-xl font-extrabold tabular-nums">
                {card.value}
              </div>
              <div className="mt-0.5 text-[11px] opacity-75 truncate tabular-nums">
                {card.meta}
              </div>
            </button>
          ))}
        </section>
      )}

      {summary && onNavigateMenu && (
        <SchoolSummaryStrip
          summary={summary}
          allowedMenuIds={allowedMenuIds}
          onNavigateMenu={onNavigateMenu}
        />
      )}

      {/* Pengingat Agenda Hari Ini & Besok (Informasi) */}
      <AgendaReminderBanner refreshSignal={refreshSignal} />

      {/* Menu Khusus Guru */}
      <MenuGrid
        items={activeMenuItems}
        grouped={true}
        selectedMenuId={selectedMenuId}
        onSelectMenu={onSelectMenu}
      />

      <AppGuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
};
