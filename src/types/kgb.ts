export type KgbReminderStatus =
  | 'BELUM_ADA_KGB'
  | 'JATUH_TEMPO'
  | 'MENDEKATI'
  | 'AMAN';

export interface KgbDocumentMeta {
  fileId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface KgbRecord {
  id: string;
  teacherId: string;
  nomorSk: string;
  tanggalSk: string;
  tmtKgb: string;
  masaKerjaTahun: number;
  masaKerjaBulan: number;
  golonganSebelum: string;
  golonganSesudah: string;
  gajiPokokSebelum: number;
  gajiPokokSesudah: number;
  totalGajiSebelum: number | null;
  totalGajiSesudah: number | null;
  persentaseKenaikan: number;
  pejabatPenetap: string;
  fileSk: KgbDocumentMeta | null;
  catatan: string;
  createdAt: string;
  updatedAt: string;
}

export interface KgbInputPayload {
  nomorSk: string;
  tanggalSk: string;
  tmtKgb: string;
  masaKerjaTahun: number;
  masaKerjaBulan: number;
  golonganSebelum: string;
  golonganSesudah: string;
  gajiPokokSebelum: number;
  gajiPokokSesudah: number;
  totalGajiSebelum: number | null;
  totalGajiSesudah: number | null;
  pejabatPenetap: string;
  catatan: string;
}

export interface KgbReminderConfig {
  cycleMonths: number;
  reminderDaysBefore: number;
  updatedAt: string | null;
}

export interface KgbTeacherSummary {
  teacherId: string;
  totalKgb: number;
  latestKgb: KgbRecord | null;
  nextKgbDate: string | null;
  daysUntilNextKgb: number | null;
  reminderStatus: KgbReminderStatus;
  skYears: number[];
}

export interface KgbReminderItem {
  teacherId: string;
  nama: string;
  nip: string;
  jabatan: string;
  pangkatGolongan: string;
  statusKepegawaian: string;
  latestSkNumber: string;
  latestTmtKgb: string;
  latestGajiPokok: number;
  nextKgbDate: string;
  daysUntilNextKgb: number;
  reminderStatus: 'JATUH_TEMPO' | 'MENDEKATI';
}

export interface KgbDashboardSummary {
  totalTeachers: number;
  withKgbCount: number;
  withoutKgbCount: number;
  approachingCount: number;
}

export interface KgbOverviewResponse {
  summary: KgbDashboardSummary;
  config: KgbReminderConfig;
  teacherSummaries: Record<string, KgbTeacherSummary>;
  reminders: KgbReminderItem[];
  availableGolongan: string[];
  availableSkYears: number[];
  tmtMonths: string[];
}

export interface KgbTeacherDetailResponse {
  config: KgbReminderConfig;
  summary: KgbTeacherSummary;
  records: KgbRecord[];
}

export interface KgbStoreSnapshot {
  config: KgbReminderConfig;
  items: KgbRecord[];
  deletedIds: string[];
  deletedFileIds: string[];
}

export interface KgbFileSyncPayload {
  fileId: string;
  kgbId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  updatedAt: string;
}
