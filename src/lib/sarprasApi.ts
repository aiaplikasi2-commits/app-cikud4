import type {
  BookLoanStatus,
  InventoryInputPayload,
  InventoryItemRecord,
  LibraryBookInputPayload,
  LibraryBookRecord,
  LibraryBookWithAvailability,
  LibraryLoanInputPayload,
  LibraryLoanRecord,
} from '../types/sarpras';
import { apiFetch, buildAuthHeaders, readJsonSafe, resolveApiUrl } from './authApi';
import {
  deleteBookFromCloud,
  deleteInventoryFromCloud,
  deleteLoanFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export async function listInventory(params?: {
  condition?: string;
  category?: string;
  room?: string;
  search?: string;
}): Promise<{ items: InventoryItemRecord[]; rooms: string[] }> {
  const qs = new URLSearchParams();
  if (params?.condition) qs.set('condition', params.condition);
  if (params?.category) qs.set('category', params.category);
  if (params?.room) qs.set('room', params.room);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString();

  const res = await apiFetch(
    `/api/sarpras/inventory${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<{ items: InventoryItemRecord[]; rooms: string[] }>(
    res,
    'Gagal memuat daftar inventaris sarpras.'
  );
}

export async function createInventoryItem(
  payload: InventoryInputPayload
): Promise<InventoryItemRecord> {
  const res = await apiFetch('/api/sarpras/inventory', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ item: InventoryItemRecord }>(
    res,
    'Gagal menambahkan barang inventaris.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.item;
}

export async function updateInventoryItem(
  id: string,
  payload: Partial<InventoryInputPayload>
): Promise<InventoryItemRecord> {
  const res = await apiFetch(
    `/api/sarpras/inventory/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ item: InventoryItemRecord }>(
    res,
    'Gagal memperbarui barang inventaris.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.item;
}

export async function deleteInventoryItem(id: string): Promise<void> {
  const res = await apiFetch(
    `/api/sarpras/inventory/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    res,
    'Gagal menghapus barang inventaris.'
  );
  void deleteInventoryFromCloud(id);
}

export async function downloadInventoryExcel(params?: {
  condition?: string;
  category?: string;
  room?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params?.condition) qs.set('condition', params.condition);
  if (params?.category) qs.set('category', params.category);
  if (params?.room) qs.set('room', params.room);
  const query = qs.toString();

  const res = await fetch(
    resolveApiUrl(
      `/api/sarpras/inventory/export-excel${query ? `?${query}` : ''}`
    ),
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh Excel inventaris sarpras.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Inventaris-Sarpras-Sekolah.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function listLibraryBooks(
  search?: string
): Promise<LibraryBookWithAvailability[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const res = await apiFetch(`/api/sarpras/books${qs}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ books: LibraryBookWithAvailability[] }>(
    res,
    'Gagal memuat katalog buku perpustakaan.'
  );
  return data.books;
}

export async function createLibraryBook(
  payload: LibraryBookInputPayload
): Promise<LibraryBookRecord> {
  const res = await apiFetch('/api/sarpras/books', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ book: LibraryBookRecord }>(
    res,
    'Gagal menambahkan buku ke katalog.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.book;
}

export async function updateLibraryBook(
  id: string,
  payload: Partial<LibraryBookInputPayload>
): Promise<LibraryBookRecord> {
  const res = await apiFetch(`/api/sarpras/books/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ book: LibraryBookRecord }>(
    res,
    'Gagal memperbarui data buku.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.book;
}

export async function deleteLibraryBook(id: string): Promise<void> {
  const res = await apiFetch(`/api/sarpras/books/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(res, 'Gagal menghapus data buku.');
  void deleteBookFromCloud(id);
}

export async function listLibraryLoans(params?: {
  status?: string;
  search?: string;
}): Promise<LibraryLoanRecord[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString();

  const res = await apiFetch(
    `/api/sarpras/loans${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{ loans: LibraryLoanRecord[] }>(
    res,
    'Gagal memuat data peminjaman buku.'
  );
  return data.loans;
}

export async function createLibraryLoan(
  payload: LibraryLoanInputPayload
): Promise<LibraryLoanRecord> {
  const res = await apiFetch('/api/sarpras/loans', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ loan: LibraryLoanRecord }>(
    res,
    'Gagal mencatat peminjaman buku.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.loan;
}

export async function updateLibraryLoanStatus(
  id: string,
  payload: { status?: BookLoanStatus; returnDate?: string; notes?: string }
): Promise<LibraryLoanRecord> {
  const res = await apiFetch(`/api/sarpras/loans/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ loan: LibraryLoanRecord }>(
    res,
    'Gagal memperbarui status peminjaman buku.'
  );
  void syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.loan;
}

export async function deleteLibraryLoan(id: string): Promise<void> {
  const res = await apiFetch(`/api/sarpras/loans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    res,
    'Gagal menghapus catatan peminjaman buku.'
  );
  void deleteLoanFromCloud(id);
}
