import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  FileSpreadsheet,
  Sparkles,
} from 'lucide-react';
import type { AuthUser, UserRole } from '../types/auth';
import type { SchoolSettings } from '../types/settings';
import type {
  AttendanceStudentEntry,
  MonthlyAttendanceResponse,
  MonthlySchoolDaysMode,
} from '../types/attendance';
import type { TeacherListItem } from '../types/teacher';
import {
  downloadMonthlyAttendanceExcel,
  getExtracurricularOverview,
  getMonthlyAttendance,
  saveHomeroomAssignment,
  saveMonthlyAttendanceChanges,
} from '../lib/attendanceApi';
import { listTeachers } from '../lib/teacherApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { AbsenSiswaIcon } from './MenuIcons';
import { DapodikAttendanceGrid } from './attendance/DapodikAttendanceGrid';
import { ExtracurricularAttendanceTab } from './attendance/ExtracurricularAttendanceTab';
import { PeriodRecapTab } from './attendance/PeriodRecapTab';

export type AttendanceSubmenuId =
  | 'KELAS'
  | 'EKSTRAKURIKULER'
  | 'REKAP_BULANAN'
  | 'REKAP_SEMESTER'
  | 'REKAP_TAHUNAN';

const SUBMENU_ITEMS: Array<{
  id: AttendanceSubmenuId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'KELAS', label: 'Absensi Kelas / Rombel', icon: ClipboardList },
  { id: 'EKSTRAKURIKULER', label: 'Absensi Ekstrakurikuler', icon: Sparkles },
  { id: 'REKAP_BULANAN', label: 'Rekap Absensi Bulanan', icon: CalendarDays },
  { id: 'REKAP_SEMESTER', label: 'Rekap Absensi Semester', icon: CalendarRange },
  { id: 'REKAP_TAHUNAN', label: 'Rekap Absensi Tahunan', icon: FileSpreadsheet },
];

function getTodayJakartaIso(): string {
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
    // Fallback
  }
  return new Date().toISOString().slice(0, 10);
}

interface AttendancePageProps {
  userRole: UserRole;
  assignedClass?: string;
  initialSubmenu?: AttendanceSubmenuId;
  canManageAllTargets?: boolean;
  settings?: SchoolSettings;
  currentUser?: AuthUser | null;
  onOpenProfil?: () => void;
  onBack: () => void;
}

export const AttendancePage: React.FC<AttendancePageProps> = ({
  userRole,
  assignedClass = '',
  initialSubmenu,
  canManageAllTargets,
  settings,
  onOpenProfil,
  onBack,
}) => {
  const isGuru = userRole === 'GURU';
  const allowManageAll = canManageAllTargets ?? !isGuru;
  const todayIso = getTodayJakartaIso();
  const [activeSubmenu, setActiveSubmenu] = useState<AttendanceSubmenuId>(
    initialSubmenu ??
      (isGuru && !assignedClass ? 'EKSTRAKURIKULER' : 'KELAS')
  );
  const [month, setMonth] = useState(() => todayIso.slice(0, 7));
  const [schoolDaysMode, setSchoolDaysMode] = useState<MonthlySchoolDaysMode>('5');
  const [selectedRombel, setSelectedRombel] = useState(assignedClass || '');

  useEffect(() => {
    if (initialSubmenu) {
      setActiveSubmenu(initialSubmenu);
    }
  }, [initialSubmenu]);

  const [classMonthlyData, setClassMonthlyData] =
    useState<MonthlyAttendanceResponse | null>(null);
  const [loadingClass, setLoadingClass] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [hasSupervisedEkskul, setHasSupervisedEkskul] = useState(false);

  const defaultAcademicYear =
    settings?.identity.academicYear ||
    classMonthlyData?.context.academicYear ||
    '2026/2027';
  const defaultSemester =
    settings?.identity.semester ||
    classMonthlyData?.context.semester ||
    'Ganjil';

  const loadTeachersList = useCallback(async () => {
    try {
      const res = await listTeachers();
      setTeachers(res.teachers || []);
    } catch {
      setTeachers([]);
    }
  }, []);

  const loadClassMonthly = useCallback(async () => {
    if (isGuru && !assignedClass) {
      setClassMonthlyData(null);
      return;
    }
    setLoadingClass(true);
    setClassError(null);
    try {
      const data = await getMonthlyAttendance({
        rombel: isGuru ? assignedClass : selectedRombel || undefined,
        month,
        schoolDays: schoolDaysMode,
      });
      setClassMonthlyData(data);
      if (data.selectedRombel && data.selectedRombel !== selectedRombel) {
        setSelectedRombel(data.selectedRombel);
      }
    } catch (err) {
      setClassError(
        err instanceof Error ? err.message : 'Gagal memuat absensi kelas.'
      );
    } finally {
      setLoadingClass(false);
    }
  }, [isGuru, assignedClass, selectedRombel, month, schoolDaysMode]);

  useEffect(() => {
    void loadTeachersList();
    getExtracurricularOverview()
      .then((res) => {
        setHasSupervisedEkskul(res.activities.length > 0);
      })
      .catch(() => undefined);
  }, [loadTeachersList]);

  useEffect(() => {
    if (activeSubmenu === 'KELAS') {
      void loadClassMonthly();
    }
  }, [activeSubmenu, loadClassMonthly]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        if (activeSubmenu === 'KELAS') {
          void loadClassMonthly();
        }
      },
      { intervalMs: 45_000 }
    );
  }, [activeSubmenu, loadClassMonthly]);

  const teacherWithoutClassOnly =
    isGuru && !assignedClass && !hasSupervisedEkskul;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="print-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
            aria-label="Kembali ke Menu Utama"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <AbsenSiswaIcon className="w-10 h-10 shrink-0" />
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#17325C]">
                Absensi Siswa &amp; Ekstrakurikuler
              </h1>
              <p className="text-xs text-slate-500">
                Format Daftar Hadir Dapodik · TA {defaultAcademicYear} · Semester{' '}
                {defaultSemester}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Submenu Navigation */}
      <nav
        aria-label="Submenu Absensi Siswa"
        className="print-hidden rounded-2xl bg-white border border-slate-200/90 p-2 shadow-xs overflow-x-auto"
      >
        <div className="flex items-center gap-1.5 min-w-max">
          {SUBMENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSubmenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSubmenu(item.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1D63D8] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Submenu Content */}
      {activeSubmenu === 'KELAS' && (
        <>
          {isGuru && !assignedClass ? (
            <div className="rounded-2xl bg-white border border-amber-200 p-6 space-y-3">
              <div className="flex items-start gap-2.5 text-amber-900">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-extrabold">
                    {teacherWithoutClassOnly
                      ? 'Anda belum ditugaskan sebagai Wali Kelas maupun Pembina Ekskul'
                      : 'Anda belum ditugaskan sebagai Wali Kelas rombel'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {hasSupervisedEkskul
                      ? 'Silakan pilih tab Absensi Ekstrakurikuler untuk mengisi kehadiran kegiatan yang Anda bina, atau pilih kelas Wali Kelas di menu Profil.'
                      : 'Pilih kelas tugas Anda melalui halaman Profil atau hubungi Operator sekolah untuk pemetaan Wali Kelas / Pembina.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenProfil && (
                  <button
                    type="button"
                    onClick={onOpenProfil}
                    className="min-h-[38px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Buka Profil Guru
                  </button>
                )}
                {hasSupervisedEkskul && (
                  <button
                    type="button"
                    onClick={() => setActiveSubmenu('EKSTRAKURIKULER')}
                    className="min-h-[38px] rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-4 py-1.5 text-xs font-bold text-amber-900 cursor-pointer"
                  >
                    Buka Absensi Ekstrakurikuler
                  </button>
                )}
              </div>
            </div>
          ) : (
            <DapodikAttendanceGrid
              mode="CLASS"
              data={classMonthlyData}
              loading={loadingClass}
              errorMsg={classError}
              month={month}
              onMonthChange={setMonth}
              schoolDaysMode={schoolDaysMode}
              onSchoolDaysModeChange={setSchoolDaysMode}
              selectedTargetId={
                classMonthlyData?.selectedRombel || selectedRombel
              }
              onTargetChange={(nextRombel) => setSelectedRombel(nextRombel)}
              targetOptions={(classMonthlyData?.rombels || []).map((r) => ({
                id: r,
                label: r,
              }))}
              canManageAllTargets={allowManageAll}
              teachers={teachers}
              onSaveHomeroom={saveHomeroomAssignment}
              onSaveChanges={async (
                changes: Array<{
                  date: string;
                  entries: Record<string, AttendanceStudentEntry>;
                }>
              ) => {
                const targetRombel =
                  classMonthlyData?.selectedRombel ||
                  selectedRombel ||
                  assignedClass;
                if (!targetRombel) return;
                await saveMonthlyAttendanceChanges({
                  rombel: targetRombel,
                  changes,
                });
              }}
              onRefresh={loadClassMonthly}
              onDownloadExcel={async () => {
                const targetRombel =
                  classMonthlyData?.selectedRombel ||
                  selectedRombel ||
                  assignedClass;
                if (!targetRombel) {
                  throw new Error('Pilih kelas/rombel terlebih dahulu.');
                }
                await downloadMonthlyAttendanceExcel({
                  rombel: targetRombel,
                  month,
                  schoolDays: schoolDaysMode,
                  includeRecap: true,
                });
              }}
            />
          )}
        </>
      )}

      {activeSubmenu === 'EKSTRAKURIKULER' && (
        <ExtracurricularAttendanceTab
          month={month}
          onMonthChange={setMonth}
          schoolDaysMode={schoolDaysMode}
          onSchoolDaysModeChange={setSchoolDaysMode}
        />
      )}

      {activeSubmenu === 'REKAP_BULANAN' && (
        <PeriodRecapTab
          mode="BULANAN_REKAP"
          month={month}
          onMonthChange={setMonth}
          schoolDaysMode={schoolDaysMode}
          onSchoolDaysModeChange={setSchoolDaysMode}
          defaultAcademicYear={defaultAcademicYear}
          defaultSemester={defaultSemester}
          assignedClass={assignedClass}
          userRole={isGuru ? 'GURU' : 'OPERATOR'}
        />
      )}

      {activeSubmenu === 'REKAP_SEMESTER' && (
        <PeriodRecapTab
          mode="SEMESTER"
          month={month}
          onMonthChange={setMonth}
          schoolDaysMode={schoolDaysMode}
          onSchoolDaysModeChange={setSchoolDaysMode}
          defaultAcademicYear={defaultAcademicYear}
          defaultSemester={defaultSemester}
          assignedClass={assignedClass}
          userRole={isGuru ? 'GURU' : 'OPERATOR'}
        />
      )}

      {activeSubmenu === 'REKAP_TAHUNAN' && (
        <PeriodRecapTab
          mode="TAHUNAN"
          month={month}
          onMonthChange={setMonth}
          schoolDaysMode={schoolDaysMode}
          onSchoolDaysModeChange={setSchoolDaysMode}
          defaultAcademicYear={defaultAcademicYear}
          defaultSemester={defaultSemester}
          assignedClass={assignedClass}
          userRole={isGuru ? 'GURU' : 'OPERATOR'}
        />
      )}
    </div>
  );
};
