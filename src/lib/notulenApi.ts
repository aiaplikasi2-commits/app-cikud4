import type { NotulenInputPayload, NotulenRecord } from '../types/notulen';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteNotulenFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';
import { notifyAppDataUpdated } from './liveSync';

export interface NotulenListResponse {
  totalAll: number;
  items: NotulenRecord[];
}

export async function listNotulen(filters?: {
  search?: string;
  year?: string;
  month?: string;
}): Promise<NotulenListResponse> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.year && filters.year !== 'ALL') params.set('year', filters.year);
  if (filters?.month && filters.month !== 'ALL') params.set('month', filters.month);
  const qs = params.toString();
  const response = await apiFetch(qs ? `/api/notulen?${qs}` : '/api/notulen', {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<NotulenListResponse>(
    response,
    'Gagal memuat arsip notulen rapat.'
  );
}

export async function getNotulenDetail(id: string): Promise<NotulenRecord> {
  const response = await apiFetch(`/api/notulen/${encodeURIComponent(id)}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ item: NotulenRecord }>(
    response,
    'Gagal memuat detail notulen rapat.'
  );
  return data.item;
}

export async function createNotulen(
  payload: NotulenInputPayload
): Promise<NotulenRecord> {
  const response = await apiFetch('/api/notulen', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ item: NotulenRecord }>(
    response,
    'Gagal menyimpan notulen rapat.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  notifyAppDataUpdated('notulen');
  return data.item;
}

export async function updateNotulen(
  id: string,
  payload: NotulenInputPayload
): Promise<NotulenRecord> {
  const response = await apiFetch(`/api/notulen/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ item: NotulenRecord }>(
    response,
    'Gagal memperbarui notulen rapat.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  notifyAppDataUpdated('notulen');
  return data.item;
}

export async function deleteNotulen(id: string): Promise<void> {
  const response = await apiFetch(`/api/notulen/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus notulen rapat.'
  );
  await deleteNotulenFromCloud(id);
  notifyAppDataUpdated('notulen');
}
