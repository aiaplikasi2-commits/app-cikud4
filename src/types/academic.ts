import type { SchoolSemester } from './settings';

export type TeachingRoleType =
  | 'GURU_KELAS'
  | 'GURU_MAPEL'
  | 'PEMBINA_EKSKUL'
  | 'TUGAS_TAMBAHAN';

export interface TeachingAssignmentInput {
  academicYear: string;
  semester: SchoolSemester;
  teacherId: string;
  roleType: TeachingRoleType;
  subjectName: string;
  rombel: string;
  weeklyHours: number;
  skNumber: string;
  notes: string;
}

export interface TeachingAssignmentRecord extends TeachingAssignmentInput {
  id: string;
  teacherNameSnapshot: string;
  teacherNipSnapshot: string;
  createdAt: string;
  updatedAt: string;
}

export type LearningMaterialType = 'TP_ATP' | 'MODUL_AJAR' | 'PROTA' | 'PROMES';

export type LearningMaterialStatus = 'DRAFT' | 'DIAJUKAN' | 'DISETUJUI' | 'REVISI';

export interface LearningMaterialInput {
  type: LearningMaterialType;
  academicYear: string;
  semester: SchoolSemester;
  teacherId: string;
  subjectName: string;
  phaseOrClass: string;
  title: string;
  summary: string;
  objectives: string;
  contentOutline: string;
  allocationHours: number;
  approvalStatus: LearningMaterialStatus;
  approvalNote: string;
}

export interface LearningMaterialRecord extends LearningMaterialInput {
  id: string;
  teacherNameSnapshot: string;
  approvedBy: string;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LessonScheduleInput {
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  dayOfWeek: number; // 1 = Senin .. 6 = Sabtu
  periodOrder: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherId: string;
  roomName: string;
}

export interface LessonScheduleRecord extends LessonScheduleInput {
  id: string;
  teacherNameSnapshot: string;
  createdAt: string;
  updatedAt: string;
}

export type RaporPromotionStatus =
  | 'NAIK_KELAS'
  | 'TINGGAL_KELAS'
  | 'LULUS'
  | 'BELUM_DITETAPKAN';

export interface RaporSubjectScore {
  subjectName: string;
  subjectCode?: string;
  subjectKey?: string;
  teacherId: string;
  formativeScore: number | null;
  summativeScore: number | null;
  finalScore: number | null;
  predicate: string;
  competencyDesc: string;
}

export interface RaporAttendanceSnapshot {
  sakit: number | null;
  izin: number | null;
  alpa: number | null;
}

export interface RaporExtracurricularScore {
  key?: string;
  name: string;
  predicate: string; // SB | B | C | K | ''
}

export interface StudentRaporRecord {
  id: string;
  studentId: string;
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  subjects: RaporSubjectScore[];
  attendanceSnapshot?: RaporAttendanceSnapshot;
  extracurricularScores?: RaporExtracurricularScore[];
  importBatchId?: string;
  validationStatus?: 'VALID' | 'INVALID';
  validationMessage?: string;
  unmatchedStudent?: {
    namaSiswa: string;
    nisn: string;
    nis: string;
    rombel: string;
  };
  kokurikulerNote: string;
  homeroomNote: string;
  promotionStatus: RaporPromotionStatus;
  updatedBy: string;
  updatedAt: string;
}

export interface StudentRaporLiveRow {
  studentId: string;
  studentName: string;
  nisn: string;
  nipd: string;
  jk: string;
  rombel: string;
  isUnmatched?: boolean;
  validationStatus?: 'VALID' | 'INVALID';
  validationMessage?: string;
  attendanceSummary: {
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
  };
  extracurriculars: Array<{
    name: string;
    category: string;
    presentCount: number;
  }>;
  rapor: StudentRaporRecord | null;
}

export type TeachingJournalStatus = 'TERCATAT' | 'DIVERIFIKASI_KS';

export interface TeachingJournalInput {
  academicYear: string;
  semester: SchoolSemester;
  date: string; // YYYY-MM-DD
  periodStart: number;
  periodEnd: number;
  rombel: string;
  subjectName: string;
  teacherId: string;
  topic: string;
  learningObjective: string;
  teachingMethod: string;
  hadirCount: number;
  sakitCount: number;
  izinCount: number;
  alpaCount: number;
  reflection: string;
  followUp: string;
  status: TeachingJournalStatus;
  supervisorNote: string;
}

export interface TeachingJournalRecord extends TeachingJournalInput {
  id: string;
  teacherNameSnapshot: string;
  verifiedBy: string;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DailyAssessmentCategory = 'FORMATIF' | 'SUMATIF';

export interface DailyAssessmentColumn {
  id: string;
  title: string;
  category: DailyAssessmentCategory;
  date: string;
}

export interface DailyGradebookInput {
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  subjectName: string;
  teacherId: string;
  kktp: number;
  columns: DailyAssessmentColumn[];
  scores: Record<string, Record<string, number | null>>;
}

export interface DailyGradebookRecord extends DailyGradebookInput {
  id: string;
  teacherNameSnapshot: string;
  lastSyncedRaporAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type QuestionBankType = 'PG' | 'ISIAN' | 'URAIAN' | 'PRAKTIK';
export type QuestionDifficulty = 'MUDAH' | 'SEDANG' | 'SUKAR';

export interface QuestionBankInput {
  academicYear: string;
  semester: SchoolSemester;
  subjectName: string;
  gradeOrPhase: string;
  topic: string;
  questionType: QuestionBankType;
  difficulty: QuestionDifficulty;
  questionText: string;
  options: string[];
  answerKey: string;
  scoringRubric: string;
  teacherId: string;
}

export interface QuestionBankRecord extends QuestionBankInput {
  id: string;
  teacherNameSnapshot: string;
  createdAt: string;
  updatedAt: string;
}

export type TeacherPortfolioCategory =
  | 'DIKLAT_PMM'
  | 'SUPERVISI'
  | 'KARYA_INOVASI'
  | 'SKP_PKG';

export type TeacherPortfolioStatus = 'TERCATAT' | 'DIVERIFIKASI';

export interface TeacherPortfolioInput {
  category: TeacherPortfolioCategory;
  academicYear: string;
  teacherId: string;
  title: string;
  organizer: string;
  eventDate: string;
  jpHours: number;
  certificateNumber: string;
  scoreOrPredicate: string;
  summary: string;
  status: TeacherPortfolioStatus;
  verifierNote: string;
}

export interface TeacherPortfolioRecord extends TeacherPortfolioInput {
  id: string;
  teacherNameSnapshot: string;
  verifiedBy: string;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LegerSubjectConfigItem {
  key: string;
  code: string;
  label: string;
  enabled: boolean;
}

export interface LegerEkskulConfigItem {
  key: string;
  label: string;
  enabled: boolean;
}

export interface LegerConfig {
  subjects: LegerSubjectConfigItem[];
  extracurriculars: LegerEkskulConfigItem[];
  minScore: number;
  maxScore: number;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_LEGER_CONFIG: LegerConfig = {
  subjects: [
    { key: 'PAIDBP', code: 'PAIDBP', label: 'PAI / Agama Islam', enabled: true },
    { key: 'PAKDBP', code: 'PAKDBP', label: 'Kristen', enabled: true },
    { key: 'PPDK', code: 'PPDK', label: 'PKn', enabled: true },
    { key: 'BI_IND', code: 'BI', label: 'Bahasa Indonesia', enabled: true },
    { key: 'MU', code: 'MU', label: 'Matematika', enabled: true },
    { key: 'IPADSI', code: 'IPADSI', label: 'IPAS', enabled: true },
    { key: 'PJODK', code: 'PJODK', label: 'Penjas', enabled: true },
    { key: 'SB', code: 'SB', label: 'Seni Budaya', enabled: true },
    { key: 'BI_ENG', code: 'BI', label: 'Bahasa Inggris', enabled: true },
    { key: 'BS', code: 'BS', label: 'Bahasa Sunda', enabled: true },
  ],
  extracurriculars: [
    { key: 'PENCAK_SILAT', label: 'Pencak Silat', enabled: true },
    { key: 'BADMINTON', label: 'Badminton', enabled: true },
    { key: 'VOLLY', label: 'Volly', enabled: true },
    { key: 'FUTSAL', label: 'Futsal', enabled: true },
    { key: 'PRAMUKA', label: 'Pramuka', enabled: true },
  ],
  minScore: 0,
  maxScore: 100,
};

export type RaporImportConflictMode = 'ADD_NEW' | 'UPDATE_EXISTING' | 'SKIP_EXISTING';

export type RaporImportRowStatus = 'VALID' | 'WARNING' | 'ERROR';

export interface RaporImportCellIssue {
  field: string;
  severity: 'WARNING' | 'ERROR';
  message: string;
}

export interface RaporImportPreviewRow {
  rowIndex: number; // 1-based sequence in file
  excelRowNumber: number;
  no: string;
  namaSiswa: string;
  nisn: string;
  nis: string;
  scores: Record<string, number | null>;
  rawScores?: Record<string, string>;
  attendance: RaporAttendanceSnapshot;
  rawAttendance?: { sakit: string; izin: string; alpa: string };
  extracurriculars: Record<string, string>; // key -> 'SB' | 'B' | 'C' | 'K' | ''
  matchedStudentId: string | null;
  matchedStudentName: string | null;
  matchedStudentNisn: string | null;
  matchedStudentNipd: string | null;
  matchedStudentRombel: string | null;
  matchMethod: 'NISN' | 'NISN_PADDED' | 'NIS' | 'NAME' | 'NONE';
  suggestedStudentName?: string | null;
  suggestedStudentRombel?: string | null;
  duplicateInFile: boolean;
  existingInDb: boolean;
  status: RaporImportRowStatus;
  issues: RaporImportCellIssue[];
}

export interface RaporImportPreviewSummary {
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  validCount: number;
  warningCount: number;
  errorCount: number;
  duplicateInFileCount: number;
  existingInDbCount: number;
  totalScoresToImport: number;
}

export interface RaporImportPreviewResponse {
  fileName: string;
  detectedTitle: string;
  detectedSchool: string;
  detectedRombel: string;
  detectedAcademicYear: string;
  detectedSemester: SchoolSemester | '';
  sheetName: string;
  headerRowCount: number;
  unmappedColumns: string[];
  subjectColumns: LegerSubjectConfigItem[];
  ekskulColumns: LegerEkskulConfigItem[];
  newEkskulColumns?: LegerEkskulConfigItem[];
  rows: RaporImportPreviewRow[];
  summary: RaporImportPreviewSummary;
  warnings: string[];
}

export type RaporImportRowOutcome = 'ADDED' | 'UPDATED' | 'SKIPPED' | 'FAILED';

export interface RaporImportResultRow {
  rowIndex: number;
  excelRowNumber: number;
  studentId: string | null;
  namaSiswa: string;
  nisn: string;
  nis: string;
  rombel: string;
  outcome: RaporImportRowOutcome;
  reason: string;
  scoreCount: number;
  scores: Record<string, number | null>;
  attendance: RaporAttendanceSnapshot;
  extracurriculars: Record<string, string>;
}

export interface RaporImportSnapshotEntry {
  studentId: string;
  academicYear: string;
  semester: SchoolSemester;
  previousRecord: StudentRaporRecord | null;
}

export interface RaporImportBatchRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  fileName: string;
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  conflictMode: RaporImportConflictMode;
  actorName: string;
  actorUsername: string;
  totalStudents: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  successCount: number;
  totalScoresImported: number;
  status: 'SELESAI' | 'DIBATALKAN';
  rolledBackAt?: string | null;
  rolledBackBy?: string | null;
  results: RaporImportResultRow[];
  previousSnapshots: RaporImportSnapshotEntry[];
}

export interface RaporImportCommitRequest {
  fileName: string;
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  conflictMode: RaporImportConflictMode;
  ekskulColumns?: LegerEkskulConfigItem[];
  rows: Array<{
    rowIndex: number;
    excelRowNumber: number;
    namaSiswa: string;
    nisn: string;
    nis: string;
    scores: Record<string, number | string | null>;
    attendance: {
      sakit: number | string | null;
      izin: number | string | null;
      alpa: number | string | null;
    };
    extracurriculars: Record<string, string>;
  }>;
}

export interface RaporImportCommitResponse {
  batch: RaporImportBatchRecord;
  config?: LegerConfig;
  addedEkskuls?: string[];
  message: string;
}

export interface AcademicStoreSnapshot {
  teachingAssignments: TeachingAssignmentRecord[];
  learningMaterials: LearningMaterialRecord[];
  schedules: LessonScheduleRecord[];
  raporEntries: StudentRaporRecord[];
  teachingJournals?: TeachingJournalRecord[];
  dailyGradebooks?: DailyGradebookRecord[];
  questionBank?: QuestionBankRecord[];
  teacherPortfolios?: TeacherPortfolioRecord[];
  raporImportHistory?: RaporImportBatchRecord[];
  legerConfig?: LegerConfig;
}
