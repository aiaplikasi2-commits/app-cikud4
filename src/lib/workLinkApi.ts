import type {
  WorkLinkInputPayload,
  WorkLinkRecord,
} from '../types/workLink';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteWorkLinkFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export interface WorkLinkListResponse {
  items: WorkLinkRecord[];
  total: number;
}

export async function fetchWorkLinks(filters?: {
  category?: string;
  search?: string;
}): Promise<WorkLinkListResponse> {
  const qs = new URLSearchParams();
  if (filters?.category && filters.category !== 'ALL') {
    qs.set('category', filters.category);
  }
  if (filters?.search?.trim()) {
    qs.set('search', filters.search.trim());
  }
  const query = qs.toString();

  const response = await apiFetch(`/api/work-links${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<WorkLinkListResponse>(
    response,
    'Gagal memuat daftar link terkait.'
  );
}

export async function createWorkLink(
  payload: WorkLinkInputPayload
): Promise<WorkLinkRecord> {
  const response = await apiFetch('/api/work-links', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ link: WorkLinkRecord }>(
    response,
    'Gagal menyimpan link terkait.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.link;
}

export async function updateWorkLink(
  id: string,
  payload: Partial<WorkLinkInputPayload>
): Promise<WorkLinkRecord> {
  const response = await apiFetch(`/api/work-links/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ link: WorkLinkRecord }>(
    response,
    'Gagal memperbarui link terkait.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.link;
}

export async function deleteWorkLink(id: string): Promise<void> {
  const response = await apiFetch(`/api/work-links/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus link terkait.'
  );
  await deleteWorkLinkFromCloud(id);
}
