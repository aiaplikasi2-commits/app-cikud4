export type StudentMutationType = 'MASUK' | 'KELUAR';

export type NipdYearFormat = 'NONE' | 'YY' | 'YYYY';

export interface NipdConfig {
  prefix: string;
  separator: string;
  yearFormat: NipdYearFormat;
  digits: number; // 3..6
  nextSequence: number; // >= 1
  autoGenerateOnAccept: boolean;
  updatedAt: string | null;
}

export const DEFAULT_NIPD_CONFIG: NipdConfig = {
  prefix: '',
  separator: '',
  yearFormat: 'YY',
  digits: 4,
  nextSequence: 1,
  autoGenerateOnAccept: true,
  updatedAt: null,
};

export interface StudentMutationRecord {
  id: string;
  mutationType: StudentMutationType;
  studentId: string | null;
  studentName: string;
  nisn: string;
  nipd: string;
  birthPlace: string;
  birthDate: string;
  gender: string;
  originSchool: string; // Asal sekolah sebelumnya (untuk MASUK)
  destinationSchool: string; // Sekolah tujuan (untuk KELUAR)
  mutationDate: string; // YYYY-MM-DD (Tanggal diterima / tanggal keluar)
  academicYear: string; // Tahun ajaran e.g. 2026/2027
  targetClass: string; // Kelas/rombel tujuan (MASUK) atau kelas terakhir (KELUAR)
  letterId: string | null;
  letterNumber: string;
  reasonOrNote: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentMutationInputPayload {
  mutationType: StudentMutationType;
  studentId?: string | null;
  studentName: string;
  nisn?: string;
  nipd?: string;
  autoGenerateNipd?: boolean;
  birthPlace?: string;
  birthDate?: string;
  gender?: string;
  originSchool?: string;
  destinationSchool?: string;
  mutationDate?: string;
  academicYear?: string;
  targetClass?: string;
  letterId?: string | null;
  letterNumber?: string;
  reasonOrNote?: string;
}

export interface StudentMutationSummary {
  totalAll: number;
  totalMasuk: number;
  totalKeluar: number;
  filteredCount: number;
  filteredMasuk: number;
  filteredKeluar: number;
}

export interface StudentMutationListResponse {
  items: StudentMutationRecord[];
  summary: StudentMutationSummary;
  academicYears: string[];
  classes: string[];
  config: NipdConfig;
}

export interface StudentMutationStoreSnapshot {
  config: NipdConfig;
  items: StudentMutationRecord[];
}
