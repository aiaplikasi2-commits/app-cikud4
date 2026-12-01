import type {
  GuestLogInputPayload,
  GuestLogRecord,
  IncidentLogInputPayload,
  IncidentLogRecord,
  SchoolDocCategory,
  SchoolDocumentRecord,
  StaffAttendanceSheet,
} from '../types/schoolOps';
import { apiFetch, buildAuthHeaders, readJsonSafe, resolveApiUrl } from './authApi';
import {
  deleteSchoolDocChunksFromCloud,
  deleteSchoolOpFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export async function getStaffAttendanceSheet(date: string): Promise<{
  date: string;
  sheet: StaffAttendanceSheet | null;
  staff: Array<{
    id: string;
    nama: string;
    nip: string;
    roleLabel: string;
  }>;
}> {
  const res = await apiFetch(
    `/api/school-ops/staff-attendance?date=${encodeURIComponent(date)}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe(res, 'Gagal memuat presensi harian Guru & Tendik.');
}

export async function saveStaffAttendanceSheet(payload: {
  date: string;
  dutyNotes?: string;
  entries: Array<{
    teacherId: string;
    teacherName: string;
    teacherNip?: string;
    roleLabel?: string;
    status: string;
    checkInTime?: string;
    isDutyOfficer?: boolean;
    note?: string;
  }>;
}): Promise<StaffAttendanceSheet> {
  const res = await apiFetch('/api/school-ops/staff-attendance', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ sheet: StaffAttendanceSheet }>(
    res,
    'Gagal menyimpan presensi Guru & Tendik.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.sheet;
}

export async function downloadStaffAttendanceExcel(month: string): Promise<void> {
  const res = await fetch(
    resolveApiUrl(
      `/api/school-ops/staff-attendance/export-excel?month=${encodeURIComponent(month)}`
    ),
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh rekap Excel presensi PTK.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap-Absen-PTK-${month}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function listGuestLogs(search?: string): Promise<GuestLogRecord[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const res = await apiFetch(`/api/school-ops/guests${qs}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ guests: GuestLogRecord[] }>(
    res,
    'Gagal memuat buku tamu sekolah.'
  );
  return data.guests;
}

export async function createGuestLog(
  payload: GuestLogInputPayload
): Promise<GuestLogRecord> {
  const res = await apiFetch('/api/school-ops/guests', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ guest: GuestLogRecord }>(
    res,
    'Gagal menyimpan buku tamu.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.guest;
}

export async function deleteGuestLog(id: string): Promise<void> {
  const res = await apiFetch(`/api/school-ops/guests/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(res, 'Gagal menghapus catatan tamu.');
  void deleteSchoolOpFromCloud(id);
}

export async function listIncidentLogs(params?: {
  category?: string;
  search?: string;
}): Promise<IncidentLogRecord[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString();

  const res = await apiFetch(
    `/api/school-ops/incidents${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{ incidents: IncidentLogRecord[] }>(
    res,
    'Gagal memuat catatan kejadian / UKS.'
  );
  return data.incidents;
}

export async function createIncidentLog(
  payload: IncidentLogInputPayload
): Promise<IncidentLogRecord> {
  const res = await apiFetch('/api/school-ops/incidents', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ incident: IncidentLogRecord }>(
    res,
    'Gagal menyimpan catatan kejadian / UKS.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.incident;
}

export async function deleteIncidentLog(id: string): Promise<void> {
  const res = await apiFetch(
    `/api/school-ops/incidents/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    res,
    'Gagal menghapus catatan kejadian / UKS.'
  );
  void deleteSchoolOpFromCloud(id);
}

export async function listSchoolDocuments(params?: {
  category?: string;
  search?: string;
}): Promise<SchoolDocumentRecord[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString();

  const res = await apiFetch(
    `/api/school-ops/documents${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{ documents: SchoolDocumentRecord[] }>(
    res,
    'Gagal memuat brankas dokumen sekolah.'
  );
  return data.documents;
}

export async function uploadSchoolDocument(payload: {
  title: string;
  category: SchoolDocCategory;
  documentNumber?: string;
  documentDate?: string;
  academicYear?: string;
  notes?: string;
  originalName: string;
  mimeType: string;
  dataUrl: string;
}): Promise<SchoolDocumentRecord> {
  const res = await apiFetch('/api/school-ops/documents', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ document: SchoolDocumentRecord }>(
    res,
    'Gagal mengunggah dokumen sekolah.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.document;
}

export async function downloadOrViewSchoolDocument(
  doc: SchoolDocumentRecord,
  download = false
): Promise<void> {
  const res = await fetch(
    resolveApiUrl(
      `/api/school-ops/documents/${encodeURIComponent(doc.id)}/file`
    ),
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error('Berkas dokumen tidak ditemukan atau gagal diakses.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  if (download) {
    a.download = doc.fileOriginalName || doc.title;
  } else {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    // Fallback for embedded iframe where new tab might be blocked: trigger download
    a.download = doc.fileOriginalName || doc.title;
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function deleteSchoolDocument(id: string): Promise<void> {
  const res = await apiFetch(
    `/api/school-ops/documents/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(res, 'Gagal menghapus dokumen sekolah.');
  void deleteSchoolOpFromCloud(id);
  void deleteSchoolDocChunksFromCloud(id);
}
