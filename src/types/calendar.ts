export type EduCalendarCategory =
  | 'HARI_EFEKTIF'
  | 'LIBUR_NASIONAL'
  | 'LIBUR_SEMESTER'
  | 'UJIAN_PENILAIAN'
  | 'KEGIATAN_SEKOLAH'
  | 'RAPAT_DINAS';

export interface EduCalendarEventInput {
  academicYear: string;
  semester: 'Ganjil' | 'Genap' | 'Semua';
  title: string;
  startDate: string;
  endDate: string;
  category: EduCalendarCategory;
  syncToAgenda: boolean;
  description: string;
}

export interface EduCalendarEventRecord extends EduCalendarEventInput {
  id: string;
  linkedAgendaId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EduCalendarStoreSnapshot {
  events: EduCalendarEventRecord[];
}
