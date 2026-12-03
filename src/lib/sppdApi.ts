import type {
  SppdInputPayload,
  SppdListResponse,
  SppdRecord,
} from '../types/sppd';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteSppdFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export async function listSppds(filters?: {
  search?: string;
}): Promise<SppdListResponse> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  const qs = params.toString();
  const response = await apiFetch(qs ? `/api/sppds?${qs}` : '/api/sppds', {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<SppdListResponse>(response, 'Gagal memuat daftar SPPD.');
}

export async function getSppdDetail(id: string): Promise<SppdRecord> {
  const response = await apiFetch(`/api/sppds/${encodeURIComponent(id)}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ sppd: SppdRecord }>(
    response,
    'Gagal memuat detail SPPD.'
  );
  return data.sppd;
}

export async function createSppd(
  payload: SppdInputPayload
): Promise<SppdRecord> {
  const response = await apiFetch('/api/sppds', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ sppd: SppdRecord }>(
    response,
    'Gagal menyimpan data SPPD.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.sppd;
}

export async function updateSppd(
  id: string,
  payload: SppdInputPayload
): Promise<SppdRecord> {
  const response = await apiFetch(`/api/sppds/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ sppd: SppdRecord }>(
    response,
    'Gagal memperbarui data SPPD.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.sppd;
}

export async function deleteSppd(id: string): Promise<void> {
  const response = await apiFetch(`/api/sppds/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(response, 'Gagal menghapus data SPPD.');
  await deleteSppdFromCloud(id);
}
