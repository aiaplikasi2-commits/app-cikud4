import type { StudentRecord } from '../types/student';
import type {
  AlumniContinuationStatus,
  AlumniLiveViewItem,
  AlumniRecord,
  PpdbRegistrationInput,
  PpdbRegistrationRecord,
  StudentAchievementInput,
  StudentAchievementRecord,
} from '../types/studentAffairs';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';

// =========================================================================
// 1. PPDB / SPMB
// =========================================================================

export async function listPpdbRegistrations(params?: {
  academicYear?: string;
  status?: string;
  search?: string;
}): Promise<{ registrations: PpdbRegistrationRecord[]; rombels: string[] }> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.status?.trim()) qs.set('status', params.status.trim());
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/ppdb${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<{
    registrations: PpdbRegistrationRecord[];
    rombels: string[];
  }>(response, 'Gagal memuat data pendaftaran PPDB / SPMB.');
}

export async function createPpdbRegistration(
  payload: Partial<PpdbRegistrationInput>
): Promise<PpdbRegistrationRecord> {
  const response = await apiFetch('/api/ppdb', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: PpdbRegistrationRecord }>(
    response,
    'Gagal menyimpan pendaftaran PPDB / SPMB.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updatePpdbRegistration(
  id: string,
  payload: Partial<PpdbRegistrationInput>
): Promise<PpdbRegistrationRecord> {
  const response = await apiFetch(`/api/ppdb/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: PpdbRegistrationRecord }>(
    response,
    'Gagal memperbarui pendaftaran PPDB / SPMB.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deletePpdbRegistration(id: string): Promise<void> {
  const response = await apiFetch(`/api/ppdb/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus pendaftaran PPDB / SPMB.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

export async function enrollPpdbStudent(
  id: string,
  payload: {
    targetRombel: string;
    autoGenerateNipd?: boolean;
  }
): Promise<{ student: StudentRecord; record: PpdbRegistrationRecord }> {
  const response = await apiFetch(
    `/api/ppdb/${encodeURIComponent(id)}/enroll`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{
    student: StudentRecord;
    record: PpdbRegistrationRecord;
  }>(response, 'Gagal memasukkan pendaftar ke Data Induk Siswa.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

// =========================================================================
// 2. Prestasi & Pembinaan Siswa
// =========================================================================

export async function listStudentAchievements(params?: {
  studentId?: string;
  type?: string;
  search?: string;
}): Promise<StudentAchievementRecord[]> {
  const qs = new URLSearchParams();
  if (params?.studentId?.trim()) qs.set('studentId', params.studentId.trim());
  if (params?.type?.trim()) qs.set('type', params.type.trim());
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/achievements${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ records: StudentAchievementRecord[] }>(
    response,
    'Gagal memuat data prestasi & pembinaan siswa.'
  );
  return data.records;
}

export async function createStudentAchievement(
  payload: Partial<StudentAchievementInput>
): Promise<StudentAchievementRecord> {
  const response = await apiFetch('/api/achievements', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: StudentAchievementRecord }>(
    response,
    'Gagal menyimpan catatan prestasi/pembinaan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateStudentAchievement(
  id: string,
  payload: Partial<StudentAchievementInput>
): Promise<StudentAchievementRecord> {
  const response = await apiFetch(
    `/api/achievements/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: StudentAchievementRecord }>(
    response,
    'Gagal memperbarui catatan prestasi/pembinaan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteStudentAchievement(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/achievements/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus catatan prestasi/pembinaan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 3. Data Alumni & Kelulusan
// =========================================================================

export async function listAlumni(params?: {
  graduationYear?: string;
  search?: string;
}): Promise<{ alumni: AlumniLiveViewItem[]; years: string[] }> {
  const qs = new URLSearchParams();
  if (params?.graduationYear?.trim()) {
    qs.set('graduationYear', params.graduationYear.trim());
  }
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/alumni${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<{ alumni: AlumniLiveViewItem[]; years: string[] }>(
    response,
    'Gagal memuat data alumni & kelulusan.'
  );
}

export async function updateAlumniTracer(
  studentId: string,
  payload: {
    graduationYear: string;
    finalRombel: string;
    diplomaNumber?: string;
    sklNumber?: string;
    averageScore?: string;
    destinationSchool?: string;
    continuationStatus?: AlumniContinuationStatus;
    phone?: string;
    notes?: string;
  }
): Promise<AlumniRecord> {
  const response = await apiFetch(
    `/api/alumni/${encodeURIComponent(studentId)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: AlumniRecord }>(
    response,
    'Gagal menyimpan data tracer alumni.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}
