export type AttendanceStatus = 'H' | 'S' | 'I' | 'A' | '';

export type AttendanceKetColumnMode = 'STATUS_KET' | 'NOTE_ONLY' | 'KOSONG';

export type MonthlySchoolDaysMode = '5' | '6' | '7';

export type MonthlyCellStatus = 'H' | 'S' | 'I' | 'A' | 'LIBUR' | '';

export type AttendanceSemester = 'Ganjil' | 'Genap';

export type AttendancePaperSize = 'A4' | 'F4';

export type AttendanceTargetType = 'CLASS' | 'EXTRACURRICULAR';

export interface AttendanceStudentEntry {
  status: AttendanceStatus;
  note: string;
}

export interface ClassHomeroomAssignment {
  rombel: string;
  teacherId: string | null;
  teacherName: string;
  teacherNip: string;
  updatedAt?: string;
}

export interface AttendanceSheetRecord {
  id: string;
  date: string;
  rombel: string;
  waliKelasId: string | null;
  waliKelasName: string;
  waliKelasNip: string;
  entries: Record<string, AttendanceStudentEntry>;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExtracurricularActivity {
  id: string;
  name: string;
  category: string;
  schedule: string;
  location: string;
  description: string;
  pembinaTeacherId: string | null;
  pembinaName: string;
  pembinaNip: string;
  memberStudentIds: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExtracurricularSheetRecord {
  id: string;
  ekskulId: string;
  ekskulName: string;
  date: string;
  pembinaTeacherId: string | null;
  pembinaName: string;
  pembinaNip: string;
  entries: Record<string, AttendanceStudentEntry>;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceAuditAction =
  | 'SAVE_DAILY'
  | 'PATCH_MONTHLY'
  | 'BULK_INPUT'
  | 'IMPORT_EXCEL'
  | 'ASSIGN_HOMEROOM'
  | 'MANAGE_EKSKUL'
  | 'DELETE_SHEET'
  | 'UPDATE_LEGER_CONFIG'
  | 'IMPORT_NILAI_RAPOR'
  | 'ROLLBACK_IMPORT_RAPOR'
  | 'HAPUS_LEGER_RAPOR';

export interface AttendanceAuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  targetType: AttendanceTargetType;
  targetId: string;
  targetName: string;
  date: string;
  action: AttendanceAuditAction;
  details: string;
  affectedCount: number;
}

export interface AttendanceStorePayload {
  homerooms: Record<string, ClassHomeroomAssignment>;
  sheets: AttendanceSheetRecord[];
  ekskulSheets?: ExtracurricularSheetRecord[];
  audits?: AttendanceAuditLogEntry[];
}

export interface AttendanceStudentRow {
  id: string;
  noUrut: number;
  nisn: string;
  nipd: string;
  nama: string;
  jk: string;
  rombelSaatIni: string;
  status: AttendanceStatus;
  note: string;
}

export interface AttendanceContextInfo {
  schoolName: string;
  city: string;
  department: string;
  academicYear: string;
  semester: AttendanceSemester;
  paperSize: AttendancePaperSize;
  principalName: string;
  principalPosition: string;
  principalNip: string;
  logoUrl: string | null;
  kopUrl: string | null;
}

export interface AttendanceSheetResponse {
  context: AttendanceContextInfo;
  rombels: string[];
  selectedRombel: string;
  date: string;
  sheetId: string | null;
  waliKelas: ClassHomeroomAssignment;
  students: AttendanceStudentRow[];
  summary: {
    total: number;
    male: number;
    female: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    unmarked: number;
  };
  savedDatesForRombel: Array<{
    id: string;
    date: string;
    updatedAt: string;
    updatedBy: string;
  }>;
}

export interface SaveAttendancePayload {
  date: string;
  rombel: string;
  waliKelasId: string | null;
  waliKelasName: string;
  waliKelasNip: string;
  entries: Record<string, AttendanceStudentEntry>;
}

export interface MonthlyDayInfo {
  day: number;
  date: string;
  weekday: number; // 0 = Minggu .. 6 = Sabtu
  weekdayShort: string; // Min, Sen, Sel, Rab, Kam, Jum, Sab
  isHoliday: boolean;
  hasSavedSheet: boolean;
}

export interface MonthlyStudentTotals {
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  belum: number;
  recorded: number;
  percentage: number;
}

export interface MonthlyAttendanceStudentRow {
  id: string;
  noUrut: number;
  nisn: string;
  nipd: string;
  nama: string;
  jk: string;
  rombelSaatIni: string;
  statuses: Record<string, MonthlyCellStatus>; // keyed by ISO date 'YYYY-MM-DD'
  notes: Record<string, string>; // keyed by ISO date 'YYYY-MM-DD'
  totals: MonthlyStudentTotals;
}

export interface MonthlyAttendanceResponse {
  context: AttendanceContextInfo;
  targetType?: AttendanceTargetType;
  rombels: string[];
  selectedRombel: string;
  month: string; // 'YYYY-MM'
  schoolDaysMode: MonthlySchoolDaysMode;
  waliKelas: ClassHomeroomAssignment;
  ekskul?: ExtracurricularActivity | null;
  days: MonthlyDayInfo[];
  students: MonthlyAttendanceStudentRow[];
  summary: {
    totalStudents: number;
    male: number;
    female: number;
    activeDaysCount: number;
    totalHadir: number;
    totalSakit: number;
    totalIzin: number;
    totalAlpa: number;
    totalBelum: number;
    attendanceRate: number;
  };
}

export interface SaveMonthlyAttendanceChangesPayload {
  rombel: string;
  ekskulId?: string;
  changes: Array<{
    date: string;
    entries: Record<string, AttendanceStudentEntry>;
  }>;
}

export interface BulkAttendancePayload {
  targetType: AttendanceTargetType;
  rombel?: string;
  ekskulId?: string;
  dates: string[];
  studentIds?: string[];
  status: AttendanceStatus;
  note?: string;
  overwriteExisting?: boolean;
}

export interface ExtracurricularTeacherOption {
  id: string;
  nama: string;
  nip: string;
  jabatan: string;
}

export interface ExtracurricularStudentOption {
  id: string;
  nisn: string;
  nipd: string;
  nama: string;
  jk: string;
  rombelSaatIni: string;
}

export interface ExtracurricularOverviewResponse {
  context: AttendanceContextInfo;
  activities: ExtracurricularActivity[];
  supervisedOnly: boolean;
  canManageMaster: boolean;
  teachers: ExtracurricularTeacherOption[];
  students: ExtracurricularStudentOption[];
}

export interface ExtracurricularUpsertPayload {
  name: string;
  category: string;
  schedule: string;
  location: string;
  description: string;
  pembinaTeacherId: string | null;
  pembinaName: string;
  pembinaNip: string;
  memberStudentIds: string[];
  active: boolean;
}

export interface EkskulFromLegerSampleStudent {
  id: string;
  nama: string;
  rombel: string;
  predicate: string;
}

export interface EkskulFromLegerItem {
  key: string;
  name: string;
  suggestedCategory: string;
  legerStudentCount: number;
  unlinkedCount: number;
  predicateCounts: Record<string, number>;
  existingActivityId: string | null;
  existingActivityName: string | null;
  existingMemberCount: number;
  newStudentsCount: number;
  removedStudentsCount: number;
  mergedMemberCount: number;
  sampleStudents: EkskulFromLegerSampleStudent[];
}

export interface EkskulFromLegerPeriodOption {
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  entryCount: number;
}

export interface EkskulFromLegerPreviewResponse {
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  availableAcademicYears: string[];
  availablePeriods: EkskulFromLegerPeriodOption[];
  totalRaporEntries: number;
  items: EkskulFromLegerItem[];
}

export interface EkskulFromLegerSyncPayload {
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  selectedKeys: string[];
  mode: 'MERGE' | 'REPLACE';
}

export interface EkskulFromLegerSyncResponse {
  ok: boolean;
  createdCount: number;
  updatedCount: number;
  totalMembersSynced: number;
  results: Array<{
    key: string;
    name: string;
    action: 'CREATED' | 'UPDATED' | 'SKIPPED';
    memberCount: number;
    addedCount: number;
  }>;
}

export interface RecapMonthCell {
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  belum: number;
  recorded: number;
  percentage: number;
}

export interface RecapStudentRow {
  id: string;
  noUrut: number;
  nisn: string;
  nipd: string;
  nama: string;
  jk: string;
  rombelSaatIni: string;
  monthlyBreakdown: Record<string, RecapMonthCell>;
  semester1?: RecapMonthCell;
  semester2?: RecapMonthCell;
  totals: MonthlyStudentTotals;
}

export interface RecapTargetOption {
  id: string;
  label: string;
  targetType: AttendanceTargetType;
  leaderName: string;
  leaderNip: string;
}

export interface PeriodAttendanceRecapResponse {
  periodKind: 'SEMESTER' | 'ANNUAL';
  context: AttendanceContextInfo;
  targetType: AttendanceTargetType;
  availableTargets: RecapTargetOption[];
  selectedTargetId: string;
  selectedTargetLabel: string;
  leaderLabel: string;
  leaderName: string;
  leaderNip: string;
  academicYear: string;
  semester: AttendanceSemester;
  months: Array<{
    month: string;
    label: string;
    shortLabel: string;
    semester: AttendanceSemester;
  }>;
  students: RecapStudentRow[];
  summary: {
    totalStudents: number;
    male: number;
    female: number;
    totalHadir: number;
    totalSakit: number;
    totalIzin: number;
    totalAlpa: number;
    totalBelum: number;
    attendanceRate: number;
  };
}

export interface AttendanceImportPreviewSheet {
  sheetName: string;
  detectedType: AttendanceTargetType;
  targetName: string;
  month: string;
  leaderName: string;
  matchedTargetExists: boolean;
  matchedTargetId: string | null;
  totalRows: number;
  matchedStudentsCount: number;
  unmatchedNames: string[];
  entriesCount: number;
  sampleEntries: Array<{
    studentId: string;
    studentName: string;
    date: string;
    status: AttendanceStatus;
  }>;
}

export interface AttendanceImportPreviewResponse {
  previewId: string;
  filename: string;
  totalSheets: number;
  totalMatchedRecords: number;
  sheets: AttendanceImportPreviewSheet[];
}

export interface StudentAttendanceFullSummary {
  totals: {
    H: number;
    S: number;
    I: number;
    A: number;
    totalRecorded: number;
    percentage: number;
  };
  records: Array<{
    date: string;
    rombel: string;
    targetType: AttendanceTargetType;
    targetName: string;
    status: AttendanceStatus;
    note: string;
  }>;
  extracurriculars: Array<{
    id: string;
    name: string;
    category: string;
    schedule: string;
    pembinaName: string;
    H: number;
    S: number;
    I: number;
    A: number;
    recorded: number;
    percentage: number;
  }>;
}
