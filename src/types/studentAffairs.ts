export type PpdbRegistrationPath =
  | 'ZONASI'
  | 'AFIRMASI'
  | 'PERPINDAHAN'
  | 'PRESTASI';

export type PpdbRegistrationStatus =
  | 'MENUNGGU_VERIFIKASI'
  | 'LULUS_SELEKSI'
  | 'TIDAK_DITERIMA'
  | 'SUDAH_MASUK_DAPODIK';

export interface PpdbRegistrationInput {
  academicYear: string;
  targetRombel: string;
  fullName: string;
  nik: string;
  nisn: string;
  jk: 'L' | 'P';
  birthPlace: string;
  birthDate: string;
  parentName: string;
  parentPhone: string;
  address: string;
  originSchool: string;
  registrationPath: PpdbRegistrationPath;
  status: PpdbRegistrationStatus;
  notes: string;
}

export interface PpdbRegistrationRecord extends PpdbRegistrationInput {
  id: string;
  registrationNumber: string;
  enrolledStudentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StudentAchievementType = 'PRESTASI' | 'PEMBINAAN';

export type StudentAchievementLevel =
  | 'SEKOLAH'
  | 'KECAMATAN'
  | 'KABUPATEN'
  | 'PROVINSI'
  | 'NASIONAL'
  | 'INTERNASIONAL'
  | 'PEMBINAAN';

export interface StudentAchievementInput {
  studentId: string;
  type: StudentAchievementType;
  category: string;
  title: string;
  level: StudentAchievementLevel;
  rankOrAction: string;
  eventDate: string;
  coachTeacherId: string | null;
  points: number;
  followUp: string;
  certificateNumber: string;
  notes: string;
}

export interface StudentAchievementRecord extends StudentAchievementInput {
  id: string;
  studentNameSnapshot: string;
  rombelSnapshot: string;
  coachTeacherName: string;
  createdAt: string;
  updatedAt: string;
}

export type AlumniContinuationStatus =
  | 'MELANJUTKAN'
  | 'BELUM_MELANJUTKAN'
  | 'LAINNYA';

export interface AlumniRecord {
  id: string;
  studentId: string;
  graduationYear: string;
  finalRombel: string;
  diplomaNumber: string;
  sklNumber: string;
  averageScore: string;
  destinationSchool: string;
  continuationStatus: AlumniContinuationStatus;
  phone: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AlumniLiveViewItem {
  studentId: string;
  nama: string;
  nisn: string;
  nipd: string;
  jk: string;
  tempatLahir: string;
  tanggalLahir: string;
  lastRombel: string;
  graduationYear: string;
  diplomaNumber: string;
  sklNumber: string;
  averageScore: string;
  destinationSchool: string;
  continuationStatus: AlumniContinuationStatus;
  phone: string;
  notes: string;
  updatedAt: string;
}

export interface StudentAffairsStoreSnapshot {
  ppdbRegistrations: PpdbRegistrationRecord[];
  studentAchievements: StudentAchievementRecord[];
  alumniRecords: AlumniRecord[];
}
