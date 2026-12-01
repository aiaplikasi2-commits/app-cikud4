import type {
  FinanceInputPayload,
  FinanceListResponse,
  FinanceRecord,
} from '../types/finance';
import { apiFetch, buildAuthHeaders, readJsonSafe, resolveApiUrl } from './authApi';
import {
  deleteFinanceFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export async function listFinanceEntries(params?: {
  month?: string;
  fundSource?: string;
  type?: string;
  search?: string;
}): Promise<FinanceListResponse> {
  const qs = new URLSearchParams();
  if (params?.month) qs.set('month', params.month);
  if (params?.fundSource) qs.set('fundSource', params.fundSource);
  if (params?.type) qs.set('type', params.type);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString();

  const res = await apiFetch(`/api/finance${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<FinanceListResponse>(
    res,
    'Gagal memuat data keuangan sekolah.'
  );
}

export async function createFinanceEntry(
  payload: FinanceInputPayload
): Promise<FinanceRecord> {
  const res = await apiFetch('/api/finance', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ entry: FinanceRecord }>(
    res,
    'Gagal menyimpan transaksi keuangan.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.entry;
}

export async function updateFinanceEntry(
  id: string,
  payload: Partial<FinanceInputPayload>
): Promise<FinanceRecord> {
  const res = await apiFetch(`/api/finance/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ entry: FinanceRecord }>(
    res,
    'Gagal memperbarui transaksi keuangan.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.entry;
}

export async function deleteFinanceEntry(id: string): Promise<void> {
  const res = await apiFetch(`/api/finance/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    res,
    'Gagal menghapus transaksi keuangan.'
  );
  void deleteFinanceFromCloud(id);
}

export async function downloadFinanceExcel(params?: {
  month?: string;
  fundSource?: string;
  type?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params?.month) qs.set('month', params.month);
  if (params?.fundSource) qs.set('fundSource', params.fundSource);
  if (params?.type) qs.set('type', params.type);
  const query = qs.toString();

  const res = await fetch(
    resolveApiUrl(`/api/finance/export-excel${query ? `?${query}` : ''}`),
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh rekap Excel BKU keuangan.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BKU-Keuangan-${params?.month || 'Semua'}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
