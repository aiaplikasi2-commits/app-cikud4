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
  teacherId: string;
  formativeScore: number | null;
  summativeScore: number | null;
  finalScore: number | null;
  predicate: string;
  competencyDesc: string;
}

export interface StudentRaporRecord {
  id: string;
  studentId: string;
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  subjects: RaporSubjectScore[];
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

export interface AcademicStoreSnapshot {
  teachingAssignments: TeachingAssignmentRecord[];
  learningMaterials: LearningMaterialRecord[];
  schedules: LessonScheduleRecord[];
  raporEntries: StudentRaporRecord[];
}
