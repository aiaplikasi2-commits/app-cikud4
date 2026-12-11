import type {
  EduCalendarEventInput,
  EduCalendarEventRecord,
} from '../types/calendar';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';

export async function listCalendarEvents(params?: {
  academicYear?: string;
  semester?: string;
  category?: string;
  month?: string;
}): Promise<EduCalendarEventRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.category?.trim()) qs.set('category', params.category.trim());
  if (params?.month?.trim()) qs.set('month', params.month.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/calendar-events${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ events: EduCalendarEventRecord[] }>(
    response,
    'Gagal memuat kalender pendidikan.'
  );
  return data.events;
}

export async function createCalendarEvent(
  payload: Partial<EduCalendarEventInput>
): Promise<EduCalendarEventRecord> {
  const response = await apiFetch('/api/calendar-events', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: EduCalendarEventRecord }>(
    response,
    'Gagal menambahkan agenda kalender pendidikan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateCalendarEvent(
  id: string,
  payload: Partial<EduCalendarEventInput>
): Promise<EduCalendarEventRecord> {
  const response = await apiFetch(
    `/api/calendar-events/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: EduCalendarEventRecord }>(
    response,
    'Gagal memperbarui agenda kalender pendidikan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/calendar-events/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus agenda kalender pendidikan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}
