import type {
  AnnouncementInputPayload,
  AnnouncementRecord,
} from '../types/announcement';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteAnnouncementFileChunksFromCloud,
  deleteAnnouncementFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export interface AnnouncementListResponse {
  items: AnnouncementRecord[];
  counts: {
    total: number;
    active: number;
    scheduled: number;
    expired: number;
  };
}

export async function fetchAnnouncements(filters?: {
  status?: 'ALL' | 'AKTIF' | 'TERJADWAL' | 'KADALUARSA' | '';
  category?: string;
  search?: string;
}): Promise<AnnouncementListResponse> {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'ALL') {
    qs.set('status', filters.status);
  }
  if (filters?.category && filters.category !== 'ALL') {
    qs.set('category', filters.category);
  }
  if (filters?.search?.trim()) {
    qs.set('search', filters.search.trim());
  }
  const query = qs.toString();

  const response = await apiFetch(`/api/announcements${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<AnnouncementListResponse>(
    response,
    'Gagal memuat daftar pengumuman.'
  );
}

export async function createAnnouncement(
  payload: AnnouncementInputPayload
): Promise<AnnouncementRecord> {
  const response = await apiFetch('/api/announcements', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ announcement: AnnouncementRecord }>(
    response,
    'Gagal menyimpan pengumuman.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.announcement;
}

export async function updateAnnouncement(
  id: string,
  payload: Partial<AnnouncementInputPayload>,
  previousFileId?: string | null
): Promise<AnnouncementRecord> {
  const response = await apiFetch(`/api/announcements/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ announcement: AnnouncementRecord }>(
    response,
    'Gagal memperbarui pengumuman.'
  );
  if (
    previousFileId &&
    (payload.removeAttachment ||
      (payload.attachmentDataUrl &&
        data.announcement.attachment?.fileId !== previousFileId))
  ) {
    await deleteAnnouncementFileChunksFromCloud(previousFileId);
  }
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.announcement;
}

export async function deleteAnnouncement(
  id: string,
  fileId?: string | null
): Promise<void> {
  const response = await apiFetch(`/api/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus pengumuman.'
  );
  await deleteAnnouncementFromCloud(id, fileId ?? undefined);
}

export async function fetchAnnouncementAttachmentBlobUrl(
  announcementId: string
): Promise<{ blobUrl: string; mimeType: string }> {
  const response = await apiFetch(
    `/api/announcements/${encodeURIComponent(announcementId)}/attachment`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!response.ok) {
    let message = 'Gagal memuat lampiran pengumuman.';
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) message = json.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const mimeType =
    blob.type || response.headers.get('Content-Type') || 'application/octet-stream';
  return {
    blobUrl: URL.createObjectURL(blob),
    mimeType,
  };
}
