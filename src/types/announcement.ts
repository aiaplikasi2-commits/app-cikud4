export type AnnouncementCategory =
  | 'UMUM'
  | 'AKADEMIK'
  | 'KESISWAAN'
  | 'KEGIATAN'
  | 'DINAS'
  | 'RAPAT'
  | 'LAINNYA';

export type AnnouncementPriority = 'NORMAL' | 'PENTING';

export type AnnouncementStatus = 'AKTIF' | 'TERJADWAL' | 'KADALUARSA';

export interface AnnouncementAttachmentMeta {
  fileId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  priority: AnnouncementPriority;
  createdDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status?: AnnouncementStatus;
  attachment?: AnnouncementAttachmentMeta | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementInputPayload {
  title: string;
  content: string;
  category?: AnnouncementCategory;
  priority?: AnnouncementPriority;
  startDate: string;
  endDate: string;
  attachmentDataUrl?: string;
  attachmentOriginalName?: string;
  attachmentMimeType?: string;
  removeAttachment?: boolean;
}

export interface AnnouncementFileSyncPayload {
  fileId: string;
  announcementId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  updatedAt: string;
}

export interface AnnouncementStoreSnapshot {
  items: AnnouncementRecord[];
  deletedIds: string[];
  deletedFileIds: string[];
}

export interface DashboardAnnouncementItem {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  priority: AnnouncementPriority;
  createdDate: string;
  startDate: string;
  endDate: string;
  attachment: AnnouncementAttachmentMeta | null;
  createdByName: string;
  updatedAt: string;
}
