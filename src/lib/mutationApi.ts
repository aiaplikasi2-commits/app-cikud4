import type {
  NipdConfig,
  StudentMutationInputPayload,
  StudentMutationListResponse,
  StudentMutationRecord,
} from '../types/mutation';
import type { StudentRecord } from '../types/student';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteStudentMutationFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export interface MutationFilterParams {
  type?: 'ALL' | 'MASUK' | 'KELUAR' | '';
  startDate?: string;
  endDate?: string;
  academicYear?: string;
  targetClass?: string;
  search?: string;
}

export interface NipdConfigResponse {
  config: NipdConfig;
  nextPreview: string;
  effectiveSequence: number;
}

export interface NipdPreviewResponse {
  nipd: string;
  sequence: number;
  yearCode?: string;
  classCode?: string;
  comboKey?: string;
  limitReached?: boolean;
  warning?: string | null;
}

export async function fetchMutations(
  filters?: MutationFilterParams
): Promise<StudentMutationListResponse> {
  const qs = new URLSearchParams();
  if (filters?.type && filters.type !== 'ALL') qs.set('type', filters.type);
  if (filters?.startDate?.trim()) qs.set('startDate', filters.startDate.trim());
  if (filters?.endDate?.trim()) qs.set('endDate', filters.endDate.trim());
  if (filters?.academicYear && filters.academicYear !== 'ALL') {
    qs.set('academicYear', filters.academicYear);
  }
  if (filters?.targetClass && filters.targetClass !== 'ALL') {
    qs.set('targetClass', filters.targetClass);
  }
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  const query = qs.toString();

  const response = await apiFetch(`/api/mutations${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<StudentMutationListResponse>(
    response,
    'Gagal memuat data rekap mutasi siswa.'
  );
}

export async function createManualMutation(
  payload: StudentMutationInputPayload
): Promise<StudentMutationRecord> {
  const response = await apiFetch('/api/mutations', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: StudentMutationRecord }>(
    response,
    'Gagal menyimpan catatan mutasi siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.record;
}

export async function updateMutationRecord(
  id: string,
  payload: Partial<StudentMutationInputPayload>
): Promise<StudentMutationRecord> {
  const response = await apiFetch(`/api/mutations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: StudentMutationRecord }>(
    response,
    'Gagal memperbarui data mutasi siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.record;
}

export async function deleteMutationRecord(id: string): Promise<void> {
  const response = await apiFetch(`/api/mutations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus data mutasi siswa.'
  );
  await deleteStudentMutationFromCloud(id);
}

export async function restoreStudentFromMutation(
  id: string,
  targetRombel?: string
): Promise<StudentRecord> {
  const response = await apiFetch(
    `/api/mutations/${encodeURIComponent(id)}/restore-student`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ targetRombel: targetRombel?.trim() || '' }),
    }
  );
  const data = await readJsonSafe<{ student: StudentRecord }>(
    response,
    'Gagal mengaktifkan kembali siswa ke Data Siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.student;
}

export async function fetchNipdConfig(): Promise<NipdConfigResponse> {
  const response = await apiFetch('/api/nipd/config', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<NipdConfigResponse>(
    response,
    'Gagal memuat pengaturan NIPD.'
  );
}

export async function saveNipdConfig(
  payload: Partial<NipdConfig>
): Promise<NipdConfigResponse> {
  const response = await apiFetch('/api/nipd/config', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<NipdConfigResponse>(
    response,
    'Gagal menyimpan pengaturan NIPD.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data;
}

export async function previewNextNipd(
  params?: Partial<
    Pick<NipdConfig, 'prefix' | 'separator' | 'yearFormat' | 'digits' | 'nextSequence'>
  > & {
    rombel?: string;
    targetClass?: string;
    academicYear?: string;
    yearCode?: string;
    classCode?: string;
    entryDate?: string;
  }
): Promise<NipdPreviewResponse> {
  const qs = new URLSearchParams();
  if (params?.prefix !== undefined) qs.set('prefix', params.prefix);
  if (params?.separator !== undefined) qs.set('separator', params.separator);
  if (params?.yearFormat !== undefined) qs.set('yearFormat', params.yearFormat);
  if (params?.digits !== undefined) qs.set('digits', String(params.digits));
  if (params?.nextSequence !== undefined) {
    qs.set('nextSequence', String(params.nextSequence));
  }
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params?.targetClass?.trim()) qs.set('targetClass', params.targetClass.trim());
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.yearCode?.trim()) qs.set('yearCode', params.yearCode.trim());
  if (params?.classCode?.trim()) qs.set('classCode', params.classCode.trim());
  if (params?.entryDate?.trim()) qs.set('entryDate', params.entryDate.trim());
  const query = qs.toString();
  const response = await apiFetch(`/api/nipd/preview${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<NipdPreviewResponse>(
    response,
    'Gagal membuat pratinjau NIPD.'
  );
}

export async function downloadMutationsExcel(
  filters?: MutationFilterParams
): Promise<void> {
  const qs = new URLSearchParams();
  if (filters?.type && filters.type !== 'ALL') qs.set('type', filters.type);
  if (filters?.startDate?.trim()) qs.set('startDate', filters.startDate.trim());
  if (filters?.endDate?.trim()) qs.set('endDate', filters.endDate.trim());
  if (filters?.academicYear && filters.academicYear !== 'ALL') {
    qs.set('academicYear', filters.academicYear);
  }
  if (filters?.targetClass && filters.targetClass !== 'ALL') {
    qs.set('targetClass', filters.targetClass);
  }
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  const query = qs.toString();

  const response = await apiFetch(
    `/api/mutations/export/excel${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!response.ok) {
    let message = 'Gagal mengunduh file Excel mutasi siswa.';
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) message = json.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    const today = new Date().toISOString().slice(0, 10);
    a.download = `Rekap-Mutasi-Siswa-${today}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
