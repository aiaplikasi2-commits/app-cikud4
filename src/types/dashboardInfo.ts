import type { PublicSchoolInfo } from './auth';
import type { AgendaStatus } from './agenda';
import type { DashboardAnnouncementItem } from './announcement';

export type DinasReportStatus =
  | 'BELUM_DIKERJAKAN'
  | 'SEDANG_DIKERJAKAN'
  | 'SUDAH_SELESAI'
  | 'SUDAH_DIKIRIM';

export interface DinasReportRecord {
  id: string;
  documentName: string;
  recipient: string; // Tujuan pengiriman (instansi / pihak)
  reportDate: string; // Tanggal dibuat YYYY-MM-DD or ''
  deadlineDate: string; // Tanggal deadline YYYY-MM-DD or ''
  status: DinasReportStatus;
  notes: string;
  sentDate: string; // Tanggal pengiriman YYYY-MM-DD or ''
  createdAt: string;
  updatedAt: string;
}

export interface DinasReportInputPayload {
  documentName: string;
  recipient?: string;
  reportDate?: string;
  deadlineDate?: string;
  status?: DinasReportStatus;
  notes?: string;
  sentDate?: string;
}

export interface DashboardAgendaItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  category: string;
  location: string;
  picName: string;
  description: string;
  notes: string;
  status: AgendaStatus;
}

export type DashboardMutasiType = 'MASUK' | 'KELUAR';

export interface DashboardMutasiItem {
  id: string;
  studentId: string | null;
  studentName: string;
  className: string;
  mutationType: DashboardMutasiType;
  mutationDate: string; // YYYY-MM-DD or raw
  originOrDestinationSchool: string;
  reasonOrNote: string;
  letterNumber: string;
  updatedAt: string;
}

export type DashboardDinasSourceType = 'MANUAL_DINAS' | 'AGENDA' | 'SURAT' | 'KGB';

export interface DashboardDinasItem {
  id: string;
  documentName: string;
  recipient: string;
  reportDate: string; // YYYY-MM-DD or ''
  deadlineDate: string; // YYYY-MM-DD or ''
  status: DinasReportStatus;
  notes: string;
  sentDate: string; // YYYY-MM-DD or ''
  sourceType: DashboardDinasSourceType;
  isNotStarted: boolean;
  isIncomplete: boolean;
  isCompleted: boolean;
  isUnsent: boolean;
  isOverdue: boolean;
  isApproachingDeadline: boolean;
  daysRemaining: number | null;
  updatedAt: string;
}

export interface DashboardDinasWarningSummary {
  hasWarnings: boolean;
  notStartedCount: number;
  inProgressCount: number;
  unsentCount: number;
  approachingDeadlineCount: number;
  overdueCount: number;
  urgentItems: DashboardDinasItem[];
}

export interface DashboardInfoStats {
  agendaTodayCount: number;
  agendaTomorrowCount: number;
  agendaReminderCount: number;
  agendaOngoingCount: number;
  mutasiTotalCount: number;
  mutasiMasukCount: number;
  mutasiKeluarCount: number;
  announcementActiveCount: number;
  announcementImportantCount: number;
  dinasTotalCount: number;
  dinasPendingCount: number;
  dinasSentCount: number;
  dinasIncompleteCount: number;
  dinasCompletedCount: number;
  dinasOverdueCount: number;
  dinasApproachingCount: number;
}

export interface DashboardStaffSummary {
  totalStaff: number;
  recordedCount: number;
  presentCount: number;
  dutyOfficers: Array<{ name: string; roleLabel: string }>;
  dutyNotes: string;
}

export interface DashboardInfoPayload {
  school: PublicSchoolInfo;
  todayDate: string; // YYYY-MM-DD (Asia/Jakarta)
  tomorrowDate: string; // YYYY-MM-DD (Asia/Jakarta)
  serverTimeIso: string;
  agendasToday: DashboardAgendaItem[];
  agendasTomorrow: DashboardAgendaItem[];
  announcements: DashboardAnnouncementItem[];
  mutasiStudents: DashboardMutasiItem[];
  dinasReports: DashboardDinasItem[];
  warnings: DashboardDinasWarningSummary;
  stats: DashboardInfoStats;
  staffSummary?: DashboardStaffSummary;
}

export interface SchoolDashboardSummary {
  todayDate: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  counts: {
    activeStudents: number;
    maleStudents: number;
    femaleStudents: number;
    rombels: number;
    teachers: number;
    tendik: number;
    ppdbTotal: number;
    ppdbPending: number;
    nipdIssues: number;
    mutationsTotal: number;
    alumniTotal: number;
    achievementsTotal: number;
    assignmentsTotal: number;
    materialsPendingApproval: number;
    dinasUrgent: number;
    agendasToday: number;
    activeAnnouncements: number;
    unreadNotifications: number;
    raporCompleted: number;
  };
  upcomingCalendar: Array<{
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    category: string;
    isHoliday: boolean;
  }>;
  urgentDinasItems: DashboardDinasItem[];
}
