import type {
  DailyGradebookInput,
  DailyGradebookRecord,
  LegerConfig,
  LearningMaterialInput,
  LearningMaterialRecord,
  LessonScheduleInput,
  LessonScheduleRecord,
  QuestionBankInput,
  QuestionBankRecord,
  RaporImportBatchRecord,
  RaporImportCommitRequest,
  RaporImportCommitResponse,
  RaporImportPreviewResponse,
  RaporPromotionStatus,
  RaporSubjectScore,
  StudentRaporLiveRow,
  StudentRaporRecord,
  TeacherPortfolioInput,
  TeacherPortfolioRecord,
  TeachingAssignmentInput,
  TeachingAssignmentRecord,
  TeachingJournalInput,
  TeachingJournalRecord,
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
  availableAcademicYears?: string[];
  summary?: {
    totalStudents: number;
    withRapor: number;
    withoutRapor: number;
    invalidCount?: number;
    classesWithData: number;
    totalClasses: number;
  };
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
    'Gagal memuat data leger nilai rapor siswa.'
  );
}

export async function saveStudentRapor(
  studentId: string,
  payload: {
    academicYear: string;
    semester: SchoolSemester;
    rombel: string;
    subjects: RaporSubjectScore[];
    attendanceSnapshot?: { sakit: number | null; izin: number | null; alpa: number | null };
    extracurricularScores?: Array<{ key?: string; name: string; predicate: string }>;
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
    'Gagal menyimpan penilaian rapor siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteStudentRaporEntry(params: {
  studentId: string;
  academicYear: string;
  semester: SchoolSemester;
}): Promise<void> {
  const qs = new URLSearchParams({
    academicYear: params.academicYear,
    semester: params.semester,
  });
  const response = await apiFetch(
    `/api/academic/rapor/${encodeURIComponent(params.studentId)}?${qs.toString()}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus baris leger siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

export async function deleteRaporEntriesBulk(params: {
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
  includeHistory?: boolean;
}): Promise<{ deletedEntriesCount: number; deletedHistoryCount: number }> {
  const qs = new URLSearchParams({
    academicYear: params.academicYear,
    semester: params.semester,
    rombel: params.rombel || 'ALL',
    includeHistory: params.includeHistory === false ? '0' : '1',
  });
  const response = await apiFetch(`/api/academic/rapor?${qs.toString()}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    deletedEntriesCount: number;
    deletedHistoryCount: number;
  }>(response, 'Gagal menghapus data leger nilai.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return {
    deletedEntriesCount: data.deletedEntriesCount,
    deletedHistoryCount: data.deletedHistoryCount,
  };
}

// =========================================================================
// 5. Jurnal Mengajar Harian (Guru)
// =========================================================================

export interface JournalAttendanceLookupResponse {
  found: boolean;
  totalStudents: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
}

export async function lookupJournalAttendance(
  date: string,
  rombel: string
): Promise<JournalAttendanceLookupResponse> {
  const qs = new URLSearchParams({ date, rombel });
  const response = await apiFetch(
    `/api/academic/journals/attendance-lookup?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<JournalAttendanceLookupResponse>(
    response,
    'Gagal memeriksa kehadiran rombel.'
  );
}

export async function listTeachingJournals(params?: {
  academicYear?: string;
  semester?: string;
  teacherId?: string;
  rombel?: string;
  month?: string;
}): Promise<TeachingJournalRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params?.month?.trim()) qs.set('month', params.month.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/journals${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ journals: TeachingJournalRecord[] }>(
    response,
    'Gagal memuat jurnal mengajar.'
  );
  return data.journals;
}

export async function createTeachingJournal(
  payload: Partial<TeachingJournalInput>
): Promise<TeachingJournalRecord> {
  const response = await apiFetch('/api/academic/journals', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: TeachingJournalRecord }>(
    response,
    'Gagal menyimpan jurnal mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateTeachingJournal(
  id: string,
  payload: Partial<TeachingJournalInput>
): Promise<TeachingJournalRecord> {
  const response = await apiFetch(
    `/api/academic/journals/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: TeachingJournalRecord }>(
    response,
    'Gagal memperbarui jurnal mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteTeachingJournal(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/journals/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus jurnal mengajar.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 6. Penilaian Harian & Bank Soal (Guru)
// =========================================================================

export interface RombelStudentMinimal {
  id: string;
  nama: string;
  nisn: string;
  nipd: string;
  jk: string;
  rombelSaatIni: string;
}

export async function fetchGradebookRombelStudents(rombel?: string): Promise<{
  rombels: string[];
  selectedRombel: string;
  students: RombelStudentMinimal[];
}> {
  const qs = rombel?.trim() ? `?rombel=${encodeURIComponent(rombel.trim())}` : '';
  const response = await apiFetch(`/api/academic/gradebooks/rombel-students${qs}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe(response, 'Gagal memuat daftar siswa rombel.');
}

export async function listDailyGradebooks(params?: {
  academicYear?: string;
  semester?: string;
  rombel?: string;
  teacherId?: string;
}): Promise<DailyGradebookRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/gradebooks${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ gradebooks: DailyGradebookRecord[] }>(
    response,
    'Gagal memuat buku nilai harian.'
  );
  return data.gradebooks;
}

export async function saveDailyGradebook(
  payload: Partial<DailyGradebookInput> & { id?: string }
): Promise<DailyGradebookRecord> {
  const response = await apiFetch('/api/academic/gradebooks', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: DailyGradebookRecord }>(
    response,
    'Gagal menyimpan buku nilai harian.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function syncGradebookToRaporApi(
  gradebookId: string
): Promise<{ gradebook: DailyGradebookRecord; syncedStudents: number }> {
  const response = await apiFetch(
    `/api/academic/gradebooks/${encodeURIComponent(gradebookId)}/sync-rapor`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    gradebook: DailyGradebookRecord;
    syncedStudents: number;
  }>(response, 'Gagal menyinkronkan nilai ke e-Rapor.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function deleteDailyGradebook(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/gradebooks/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus buku nilai harian.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

export async function listQuestionBank(params?: {
  academicYear?: string;
  semester?: string;
  subjectName?: string;
  gradeOrPhase?: string;
  teacherId?: string;
}): Promise<QuestionBankRecord[]> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.subjectName?.trim()) qs.set('subjectName', params.subjectName.trim());
  if (params?.gradeOrPhase?.trim()) qs.set('gradeOrPhase', params.gradeOrPhase.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/questions${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ questions: QuestionBankRecord[] }>(
    response,
    'Gagal memuat bank soal.'
  );
  return data.questions;
}

export async function createQuestionBankItem(
  payload: Partial<QuestionBankInput>
): Promise<QuestionBankRecord> {
  const response = await apiFetch('/api/academic/questions', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: QuestionBankRecord }>(
    response,
    'Gagal menyimpan butir soal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateQuestionBankItem(
  id: string,
  payload: Partial<QuestionBankInput>
): Promise<QuestionBankRecord> {
  const response = await apiFetch(
    `/api/academic/questions/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: QuestionBankRecord }>(
    response,
    'Gagal memperbarui butir soal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteQuestionBankItem(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/questions/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus butir soal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// 7. Portofolio, Diklat & Kinerja Guru (PKG/SKP)
// =========================================================================

export async function listTeacherPortfolios(params?: {
  category?: string;
  academicYear?: string;
  teacherId?: string;
}): Promise<TeacherPortfolioRecord[]> {
  const qs = new URLSearchParams();
  if (params?.category?.trim()) qs.set('category', params.category.trim());
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.teacherId?.trim()) qs.set('teacherId', params.teacherId.trim());
  const q = qs.toString();

  const response = await apiFetch(`/api/academic/portfolios${q ? `?${q}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ portfolios: TeacherPortfolioRecord[] }>(
    response,
    'Gagal memuat portofolio guru.'
  );
  return data.portfolios;
}

export async function createTeacherPortfolio(
  payload: Partial<TeacherPortfolioInput>
): Promise<TeacherPortfolioRecord> {
  const response = await apiFetch('/api/academic/portfolios', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ record: TeacherPortfolioRecord }>(
    response,
    'Gagal menyimpan portofolio guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function updateTeacherPortfolio(
  id: string,
  payload: Partial<TeacherPortfolioInput>
): Promise<TeacherPortfolioRecord> {
  const response = await apiFetch(
    `/api/academic/portfolios/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ record: TeacherPortfolioRecord }>(
    response,
    'Gagal memperbarui portofolio guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.record;
}

export async function deleteTeacherPortfolio(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/portfolios/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus portofolio guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

// =========================================================================
// Import Nilai Rapor / Leger Rapor Siswa
// =========================================================================

export async function fetchLegerConfig(): Promise<LegerConfig> {
  const response = await apiFetch('/api/academic/rapor/leger-config', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ config: LegerConfig }>(
    response,
    'Gagal memuat pengaturan mata pelajaran leger.'
  );
  return data.config;
}

export async function saveLegerConfig(payload: LegerConfig): Promise<LegerConfig> {
  const response = await apiFetch('/api/academic/rapor/leger-config', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ config: LegerConfig }>(
    response,
    'Gagal menyimpan pengaturan mata pelajaran leger.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.config;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function parseFilenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
}

export async function downloadLegerTemplate(params: {
  academicYear: string;
  semester: SchoolSemester;
  rombel?: string;
  examples: boolean;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.academicYear.trim()) qs.set('academicYear', params.academicYear.trim());
  qs.set('semester', params.semester);
  if (params.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  qs.set('examples', params.examples ? '1' : '0');

  const response = await apiFetch(`/api/academic/rapor/import/template?${qs.toString()}`, {
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: '' }));
    throw new Error(err?.error || 'Gagal mengunduh template Excel Leger Nilai Rapor.');
  }
  const blob = await response.blob();
  const fallback = `Template_Leger_Rapor_${params.examples ? 'Contoh' : 'Kosong'}.xlsx`;
  triggerBlobDownload(
    blob,
    parseFilenameFromDisposition(response.headers.get('Content-Disposition'), fallback)
  );
}

export async function previewLegerImport(payload: {
  fileName: string;
  fileBase64: string;
  academicYear: string;
  semester: SchoolSemester;
  rombel: string;
}): Promise<RaporImportPreviewResponse> {
  const response = await apiFetch('/api/academic/rapor/import/preview', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return readJsonSafe<RaporImportPreviewResponse>(
    response,
    'Gagal membaca dan memvalidasi file Excel.'
  );
}

export async function commitLegerImport(
  payload: RaporImportCommitRequest
): Promise<RaporImportCommitResponse> {
  const response = await apiFetch('/api/academic/rapor/import/commit', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<RaporImportCommitResponse>(
    response,
    'Gagal menyimpan hasil import nilai rapor.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function listRaporImportHistory(params?: {
  academicYear?: string;
  semester?: string;
  rombel?: string;
}): Promise<Array<Omit<RaporImportBatchRecord, 'previousSnapshots'>>> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester?.trim()) qs.set('semester', params.semester.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  const q = qs.toString();
  const response = await apiFetch(
    `/api/academic/rapor/import/history${q ? `?${q}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    history: Array<Omit<RaporImportBatchRecord, 'previousSnapshots'>>;
  }>(response, 'Gagal memuat riwayat import nilai rapor.');
  return data.history;
}

export async function getRaporImportBatch(id: string): Promise<{
  batch: Omit<RaporImportBatchRecord, 'previousSnapshots'>;
  config: LegerConfig;
}> {
  const response = await apiFetch(
    `/api/academic/rapor/import/history/${encodeURIComponent(id)}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<{
    batch: Omit<RaporImportBatchRecord, 'previousSnapshots'>;
    config: LegerConfig;
  }>(response, 'Gagal memuat detail hasil import.');
}

export async function downloadRaporImportReport(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/rapor/import/history/${encodeURIComponent(id)}/report`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: '' }));
    throw new Error(err?.error || 'Gagal mengunduh laporan hasil import.');
  }
  const blob = await response.blob();
  triggerBlobDownload(
    blob,
    parseFilenameFromDisposition(
      response.headers.get('Content-Disposition'),
      `Laporan_Import_Rapor_${id}.xlsx`
    )
  );
}

export async function rollbackRaporImport(id: string): Promise<{
  batch: Omit<RaporImportBatchRecord, 'previousSnapshots'>;
  restoredCount: number;
  removedCount: number;
  skippedDueToLaterEdit: number;
  message: string;
}> {
  const response = await apiFetch(
    `/api/academic/rapor/import/history/${encodeURIComponent(id)}/rollback`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    batch: Omit<RaporImportBatchRecord, 'previousSnapshots'>;
    restoredCount: number;
    removedCount: number;
    skippedDueToLaterEdit: number;
    message: string;
  }>(response, 'Gagal membatalkan hasil import.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function deleteRaporImportBatch(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/academic/rapor/import/history/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus riwayat import.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
}

export async function downloadLegerExcel(params: {
  academicYear: string;
  semester: SchoolSemester;
  rombel?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.academicYear.trim()) qs.set('academicYear', params.academicYear.trim());
  qs.set('semester', params.semester);
  qs.set('rombel', params.rombel?.trim() || 'ALL');
  const response = await apiFetch(`/api/academic/rapor/leger-export?${qs.toString()}`, {
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: '' }));
    throw new Error(err?.error || 'Gagal mengunduh file Excel Leger Nilai.');
  }
  const blob = await response.blob();
  const safeRombel = (params.rombel && params.rombel !== 'ALL' ? params.rombel : 'Semua_Kelas').replace(/[^a-zA-Z0-9_-]+/g, '_');
  triggerBlobDownload(
    blob,
    parseFilenameFromDisposition(
      response.headers.get('Content-Disposition'),
      `Leger_Nilai_${safeRombel}_${params.semester}.xlsx`
    )
  );
}

export async function fetchStudentRaporDetail(studentId: string): Promise<{
  entries: StudentRaporRecord[];
  config: LegerConfig;
}> {
  const response = await apiFetch(
    `/api/academic/rapor/student/${encodeURIComponent(studentId)}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<{ entries: StudentRaporRecord[]; config: LegerConfig }>(
    response,
    'Gagal memuat nilai rapor siswa.'
  );
}
