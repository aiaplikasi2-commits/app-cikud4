import type {
  LearningMaterialInput,
  LearningMaterialRecord,
  LessonScheduleInput,
  LessonScheduleRecord,
  RaporPromotionStatus,
  RaporSubjectScore,
  StudentRaporLiveRow,
  StudentRaporRecord,
  TeachingAssignmentInput,
  TeachingAssignmentRecord,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';

// =========================================================================
// 1. Pembagian Tugas Mengajar
// =========================================================================

export async function listTeachingAssignments(params?: {
  academicYear?: string;
  semester?: string;
  teacherId?: string;
  rombel?: string;
}): Promise<TeachingAssignmentRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/assignments${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ assignments: TeachingAssignmentRecord[] }>(
    response,
    'Gagal memuat data pembagian tugas mengajar.'
  );
  return data.assignments;
}

export async function createTeachingAssignment(
  payload: Partial<TeachingAssignmentInput>
): Promise<TeachingAssignmentRecord> {
  const response = await apiFetch('/api/academic/assignments', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: TeachingAssignmentRecord }>(
    response,
    'Gagal menambahkan pembagian tugas mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateTeachingAssignment(
  id: string,
  payload: Partial<TeachingAssignmentInput>
): Promise<TeachingAssignmentRecord> {
  const response = await apiFetch(
    `/api/academic/assignments/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: TeachingAssignmentRecord }>(
    response,
    'Gagal memperbarui pembagian tugas mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteTeachingAssignment(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/assignments/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus pembagian tugas mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 2. Perangkat Pembelajaran (TP/ATP, Modul Ajar, Prota, Promes)
// =========================================================================

export async function listLearningMaterials(params?: {
  type?: string;
  academicYear?: string;
  semester?: string;
  teacherId?: string;
}): Promise<LearningMaterialRecord[]> {
  const qs = new URLSearchParams();
  if (params?.type?.trim()) qs.set('type', params.type.trim());
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/materials${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ materials: LearningMaterialRecord[] }>(
    response,
    'Gagal memuat perangkat pembelajaran.'
  );
  return data.materials;
}

export async function createLearningMaterial(
  payload: Partial<LearningMaterialInput>
): Promise<LearningMaterialRecord> {
  const response = await apiFetch('/api/academic/materials', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: LearningMaterialRecord }>(
    response,
    'Gagal menyimpan perangkat pembelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateLearningMaterial(
  id: string,
  payload: Partial<LearningMaterialInput>
): Promise<LearningMaterialRecord> {
  const response = await apiFetch(
    `/api/academic/materials/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: LearningMaterialRecord }>(
    response,
    'Gagal memperbarui perangkat pembelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteLearningMaterial(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/materials/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus perangkat pembelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 3. Jadwal Pelajaran
// =========================================================================

export async function listLessonSchedules(params?: {
  academicYear?: string;
  semester?: string;
  rombel?: string;
  teacherId?: string;
}): Promise<LessonScheduleRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/schedules${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ schedules: LessonScheduleRecord[] }>(
    response,
    'Gagal memuat jadwal pelajaran.'
  );
  return data.schedules;
}

export async function createLessonSchedule(
  payload: Partial<LessonScheduleInput>
): Promise<LessonScheduleRecord> {
  const response = await apiFetch('/api/academic/schedules', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: LessonScheduleRecord }>(
    response,
    'Gagal menambahkan jadwal pelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateLessonSchedule(
  id: string,
  payload: Partial<LessonScheduleInput>
): Promise<LessonScheduleRecord> {
  const response = await apiFetch(
    `/api/academic/schedules/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: LessonScheduleRecord }>(
    response,
    'Gagal memperbarui jadwal pelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteLessonSchedule(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/schedules/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus jadwal pelajaran.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 4. e-Rapor & Penilaian Siswa
// =========================================================================

export interface RaporListResponse {
  rows: StudentRaporLiveRow[];
  rombels: string[];
  selectedRombel: string;
  academicYear: string;
  semester: SchoolSemester;
}

export async function fetchRaporList(params?: {
  academicYear?: string;
  semester?: SchoolSemester;
  rombel?: string;
}): Promise<RaporListResponse> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester) qs.set('semester', params.semester);
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/rapor${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<RaporListResponse>(
    response,
    'Gagal memuat data e-Rapor siswa.'
  );
}

export async function saveStudentRapor(
  studentId: string,
  payload: {
    academicYear: string;
    semester: SchoolSemester;
    rombel: string;
    subjects: RaporSubjectScore[];
    kokurikulerNote: string;
    homeroomNote: string;
    promotionStatus: RaporPromotionStatus;
  }
): Promise<StudentRaporRecord> {
  const response = await apiFetch(
    `/api/academic/rapor/${encodeURIComponent(studentId)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: StudentRaporRecord }>(
    response,
    'Gagal menyimpan penilaian e-Rapor siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}
