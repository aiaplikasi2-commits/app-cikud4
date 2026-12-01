export type StaffAttendanceStatus =
  | 'HADIR'
  | 'DINAS_LUAR'
  | 'SAKIT'
  | 'IZIN'
  | 'CUTI';

export interface StaffAttendanceEntry {
  teacherId: string;
  teacherName: string;
  teacherNip: string;
  roleLabel: string;
  status: StaffAttendanceStatus | '';
  checkInTime: string;
  isDutyOfficer: boolean;
  note: string;
}

export interface StaffAttendanceSheet {
  date: string; // YYYY-MM-DD
  dutyNotes: string;
  updatedBy: string;
  updatedAt: string;
  entries: Record<string, StaffAttendanceEntry>;
}

export type GuestVisitorType =
  | 'PENGAWAS'
  | 'DINAS'
  | 'WALI_MURID'
  | 'TAMU_UMUM';

export interface GuestLogRecord {
  id: string;
  visitDate: string; // YYYY-MM-DD
  visitTime: string; // HH:mm
  guestName: string;
  institution: string;
  visitorType: GuestVisitorType;
  purpose: string;
  metWith: string;
  phone: string;
  notes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestLogInputPayload {
  visitDate: string;
  visitTime?: string;
  guestName: string;
  institution?: string;
  visitorType: GuestVisitorType;
  purpose: string;
  metWith?: string;
  phone?: string;
  notes?: string;
}

export type IncidentCategory =
  | 'UKS_KESEHATAN'
  | 'KEDISIPLINAN'
  | 'PRESTASI'
  | 'KONSELING'
  | 'LAINNYA';

export interface IncidentLogRecord {
  id: string;
  incidentDate: string; // YYYY-MM-DD
  studentId: string;
  studentName: string;
  className: string;
  category: IncidentCategory;
  title: string;
  description: string;
  handling: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentLogInputPayload {
  incidentDate: string;
  studentId?: string;
  studentName: string;
  className?: string;
  category: IncidentCategory;
  title: string;
  description?: string;
  handling?: string;
}

export type SchoolDocCategory =
  | 'SK_SEKOLAH'
  | 'AKREDITASI'
  | 'KURIKULUM_JADWAL'
  | 'KEPEGAWAIAN'
  | 'KESISWAAN'
  | 'SARPRAS_KEUANGAN'
  | 'LAINNYA';

export interface SchoolDocumentRecord {
  id: string;
  title: string;
  category: SchoolDocCategory;
  documentNumber: string;
  documentDate: string;
  academicYear: string;
  notes: string;
  fileName: string;
  fileOriginalName: string;
  fileMimeType: string;
  fileSize: number;
  uploadedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolDocumentChunkSyncPayload {
  docId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  updatedAt: string;
}

export interface SchoolOpsStoreSnapshot {
  staffSheets: Record<string, StaffAttendanceSheet>;
  guests: GuestLogRecord[];
  incidents: IncidentLogRecord[];
  documents: SchoolDocumentRecord[];
}
