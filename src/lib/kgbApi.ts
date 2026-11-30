import type {
  KgbDocumentMeta,
  KgbInputPayload,
  KgbOverviewResponse,
  KgbRecord,
  KgbReminderConfig,
  KgbTeacherDetailResponse,
} from '../types/kgb';
import type { TeacherRecord } from '../types/teacher';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteKgbFileChunksFromCloud,
  deleteKgbFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

const ALLOWED_KGB_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const MAX_KGB_FILE_BYTES = 5 * 1024 * 1024;

export function validateKgbDocumentSelection(file: File): string | null {
  const nameLower = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const extOk =
    nameLower.endsWith('.pdf') ||
    nameLower.endsWith('.png') ||
    nameLower.endsWith('.jpg') ||
    nameLower.endsWith('.jpeg') ||
    nameLower.endsWith('.webp');
  if (!extOk && !ALLOWED_KGB_MIMES.has(mime)) {
    return 'Format file SK harus PDF atau gambar (PNG, JPG, JPEG, WEBP).';
  }
  if (file.size <= 0) {
    return 'File dokumen SK KGB kosong.';
  }
  if (file.size > MAX_KGB_FILE_BYTES) {
    return 'Ukuran dokumen SK KGB maksimal 5 MB.';
  }
  return null;
}

function inferKgbMimeType(file: File): string {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_KGB_MIMES.has(mime)) {
    return mime === 'image/jpg' ? 'image/jpeg' : mime;
  }
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function fetchKgbOverview(): Promise<KgbOverviewResponse> {
  const response = await apiFetch('/api/kgb', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<KgbOverviewResponse>(
    response,
    'Gagal memuat ringkasan KGB guru.'
  );
}

export async function updateKgbReminderConfig(payload: {
  cycleMonths: number;
  reminderDaysBefore: number;
}): Promise<KgbReminderConfig> {
  const response = await apiFetch('/api/kgb/config', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ config: KgbReminderConfig }>(
    response,
    'Gagal menyimpan pengaturan pengingat KGB.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.config;
}

export async function fetchTeacherKgb(
  teacherId: string,
  sortOrder: 'asc' | 'desc' = 'asc'
): Promise<KgbTeacherDetailResponse & { teacher: TeacherRecord }> {
  const response = await apiFetch(
    `/api/teachers/${encodeURIComponent(teacherId)}/kgb?sort=${sortOrder}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<KgbTeacherDetailResponse & { teacher: TeacherRecord }>(
    response,
    'Gagal memuat riwayat SK KGB guru.'
  );
}

export async function createKgbRecord(
  teacherId: string,
  payload: KgbInputPayload
): Promise<KgbRecord> {
  const response = await apiFetch(
    `/api/teachers/${encodeURIComponent(teacherId)}/kgb`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: KgbRecord }>(
    response,
    'Gagal menambahkan SK KGB baru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.record;
}

export async function updateKgbRecord(
  kgbId: string,
  payload: KgbInputPayload
): Promise<KgbRecord> {
  const response = await apiFetch(`/api/kgb/${encodeURIComponent(kgbId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: KgbRecord }>(
    response,
    'Gagal memperbarui data SK KGB.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.record;
}

export async function deleteKgbRecord(
  kgbId: string
): Promise<{ deletedFileId: string | null }> {
  const response = await apiFetch(`/api/kgb/${encodeURIComponent(kgbId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ ok: boolean; deletedFileId: string | null }>(
    response,
    'Gagal menghapus data SK KGB.'
  );
  await deleteKgbFromCloud(kgbId, data.deletedFileId);
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return { deletedFileId: data.deletedFileId };
}

export async function uploadKgbDocument(
  kgbId: string,
  file: File
): Promise<{ record: KgbRecord; replacedFileId: string | null }> {
  const errMsg = validateKgbDocumentSelection(file);
  if (errMsg) {
    throw new Error(errMsg);
  }
  const contentType = inferKgbMimeType(file);
  const response = await apiFetch(
    `/api/kgb/${encodeURIComponent(kgbId)}/document`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({
        'Content-Type': contentType,
        'X-Filename': encodeURIComponent(file.name),
      }),
      body: file,
    }
  );
  const data = await readJsonSafe<{
    record: KgbRecord;
    fileSk: KgbDocumentMeta;
    replacedFileId: string | null;
  }>(response, 'Gagal mengunggah dokumen SK KGB.');
  if (data.replacedFileId) {
    await deleteKgbFileChunksFromCloud(data.replacedFileId, kgbId);
  }
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return { record: data.record, replacedFileId: data.replacedFileId };
}

export async function deleteKgbDocument(
  kgbId: string
): Promise<{ record: KgbRecord; deletedFileId: string | null }> {
  const response = await apiFetch(
    `/api/kgb/${encodeURIComponent(kgbId)}/document`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    ok: boolean;
    record: KgbRecord;
    deletedFileId: string | null;
  }>(response, 'Gagal menghapus file dokumen SK KGB.');
  if (data.deletedFileId) {
    await deleteKgbFileChunksFromCloud(data.deletedFileId, kgbId);
  }
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return { record: data.record, deletedFileId: data.deletedFileId };
}

async function fetchBinaryBlob(
  url: string,
  fallbackError: string
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const response = await apiFetch(url, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    let message = fallbackError;
    try {
      const text = await response.text();
      const json = JSON.parse(text);
      if (json && typeof json.error === 'string' && json.error.trim()) {
        message = json.error;
      }
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }
  const cd = response.headers.get('content-disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(cd);
  const filename = match?.[1] || 'dokumen-sk-kgb';
  const mimeType =
    response.headers.get('content-type') || 'application/octet-stream';
  const blob = await response.blob();
  return { blob, filename, mimeType };
}

function saveBlobAsFile(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.URL.revokeObjectURL(objectUrl);
  }
}

export async function fetchKgbDocumentBlobUrl(
  kgbId: string
): Promise<{ objectUrl: string; mimeType: string; filename: string }> {
  const { blob, filename, mimeType } = await fetchBinaryBlob(
    `/api/kgb/${encodeURIComponent(kgbId)}/document`,
    'Gagal membuka dokumen SK KGB.'
  );
  const objectUrl = window.URL.createObjectURL(blob);
  return { objectUrl, mimeType, filename };
}

export async function downloadKgbDocument(
  kgbId: string,
  fallbackFilename?: string
): Promise<void> {
  const { blob, filename } = await fetchBinaryBlob(
    `/api/kgb/${encodeURIComponent(kgbId)}/document?download=1`,
    'Gagal mengunduh dokumen SK KGB.'
  );
  saveBlobAsFile(blob, fallbackFilename || filename);
}

export async function downloadTeacherKgbPdf(
  teacherId: string,
  teacherName?: string
): Promise<void> {
  const { blob, filename } = await fetchBinaryBlob(
    `/api/teachers/${encodeURIComponent(teacherId)}/kgb/pdf`,
    'Gagal mengunduh PDF riwayat KGB guru.'
  );
  const safeBase = (teacherName || 'guru')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  saveBlobAsFile(blob, filename || `riwayat-kgb-${safeBase || 'guru'}.pdf`);
}

export async function exportAllKgbExcel(): Promise<void> {
  const { blob, filename } = await fetchBinaryBlob(
    '/api/kgb/export/excel',
    'Gagal mengekspor data guru & riwayat KGB ke Excel.'
  );
  saveBlobAsFile(blob, filename || 'data-guru-dan-riwayat-kgb.xlsx');
}
