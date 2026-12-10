import type {
  AccountStatus,
  BulkGenerateStudentAccountsResponse,
  StudentAccount,
} from '../types/auth';
import type {
  DapodikImportCommitResult,
  DapodikPreviewResult,
  ImportConflictMode,
  RowImportDecision,
  StudentInputPayload,
  StudentListItem,
  StudentRecord,
} from '../types/student';
import type { StudentAttendanceFullSummary } from '../types/attendance';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteAccountsFromCloud,
  deleteStudentFromCloud,
  deleteStudentsFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export interface StudentListResponse {
  totalAll: number;
  rombels: string[];
  students: StudentListItem[];
}

export async function listStudents(params?: {
  search?: string;
  rombel?: string;
}): Promise<StudentListResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  const query = qs.toString();
  const response = await apiFetch(`/api/students${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<StudentListResponse>(
    response,
    'Gagal memuat data siswa.'
  );
}

export async function getStudentDetail(id: string): Promise<StudentRecord> {
  const response = await apiFetch(`/api/students/${encodeURIComponent(id)}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ student: StudentRecord }>(
    response,
    'Gagal memuat profil siswa.'
  );
  return data.student;
}

export async function createStudent(
  payload: StudentInputPayload
): Promise<StudentRecord> {
  const response = await apiFetch('/api/students', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ student: StudentRecord }>(
    response,
    'Gagal menambahkan data siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.student;
}

export async function updateStudent(
  id: string,
  payload: StudentInputPayload
): Promise<StudentRecord> {
  const response = await apiFetch(`/api/students/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ student: StudentRecord }>(
    response,
    'Gagal memperbarui data siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.student;
}

export async function deleteStudent(id: string): Promise<void> {
  const response = await apiFetch(`/api/students/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus data siswa.'
  );
  await deleteStudentFromCloud(id);
}

export function validateExcelFileSelection(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
    return 'Format file tidak didukung. Pilih file Excel berformat XLSX atau XLS.';
  }
  if (file.size === 0) {
    return 'File Excel kosong atau rusak.';
  }
  if (file.size > 15 * 1024 * 1024) {
    return 'Ukuran file maksimal 15 MB.';
  }
  return null;
}

export async function previewDapodikExcel(
  file: File
): Promise<DapodikPreviewResult> {
  const validationError = validateExcelFileSelection(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const contentType = file.name.toLowerCase().endsWith('.xls')
    ? 'application/vnd.ms-excel'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const response = await apiFetch('/api/students/import/preview', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Content-Type': contentType,
      'X-Filename': encodeURIComponent(file.name),
    }),
    body: file,
  });

  return readJsonSafe<DapodikPreviewResult>(
    response,
    'Gagal memeriksa file Excel Dapodik.'
  );
}

export async function commitDapodikImport(payload: {
  previewId: string;
  conflictMode: ImportConflictMode;
  perRowDecisions?: Record<number, RowImportDecision>;
}): Promise<DapodikImportCommitResult> {
  const response = await apiFetch('/api/students/import/commit', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });

  const result = await readJsonSafe<DapodikImportCommitResult>(
    response,
    'Gagal menyimpan hasil import data siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return result;
}

export async function promoteRombel(payload: {
  sourceRombel: string;
  targetRombel: string;
  studentIds?: string[];
}): Promise<{ updatedCount: number; sourceRombel: string; targetRombel: string }> {
  const response = await apiFetch('/api/students/promote-rombel', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const result = await readJsonSafe<{
    updatedCount: number;
    sourceRombel: string;
    targetRombel: string;
  }>(response, 'Gagal memproses kenaikan kelas / pemindahan rombel siswa.');
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return result;
}

export interface DeleteAllStudentsResponse {
  ok: boolean;
  deletedStudents: number;
  deletedAccounts: number;
  deletedStudentIds?: string[];
  deletedAccountIds?: string[];
}

export async function deleteAllStudents(): Promise<DeleteAllStudentsResponse> {
  const response = await apiFetch('/api/students', {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const res = await readJsonSafe<DeleteAllStudentsResponse>(
    response,
    'Gagal menghapus seluruh data siswa.'
  );
  if (Array.isArray(res.deletedStudentIds) && res.deletedStudentIds.length > 0) {
    await deleteStudentsFromCloud(res.deletedStudentIds);
  }
  if (Array.isArray(res.deletedAccountIds) && res.deletedAccountIds.length > 0) {
    await deleteAccountsFromCloud(res.deletedAccountIds);
  }
  return res;
}

export async function listStudentAccounts(): Promise<{
  accounts: StudentAccount[];
  defaultPassword: string;
}> {
  const response = await apiFetch('/api/student-accounts', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<{ accounts: StudentAccount[]; defaultPassword: string }>(
    response,
    'Gagal memuat daftar akun login siswa.'
  );
}

export async function generateStudentAccounts(payload?: {
  defaultPassword?: string;
  studentIds?: string[];
}): Promise<BulkGenerateStudentAccountsResponse> {
  const response = await apiFetch('/api/student-accounts/generate', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload || {}),
  });
  const res = await readJsonSafe<BulkGenerateStudentAccountsResponse>(
    response,
    'Gagal membuat akun login siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res;
}

export async function resetStudentAccountPassword(
  accountId: string,
  password?: string
): Promise<StudentAccount> {
  const response = await apiFetch(
    `/api/student-accounts/${encodeURIComponent(accountId)}/reset-password`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ password: password || '021985Mur' }),
    }
  );
  const res = await readJsonSafe<{ account: StudentAccount }>(
    response,
    'Gagal mereset password akun siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res.account;
}

export async function setStudentAccountStatus(
  accountId: string,
  status: AccountStatus
): Promise<StudentAccount> {
  const response = await apiFetch(
    `/api/student-accounts/${encodeURIComponent(accountId)}/status`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    }
  );
  const res = await readJsonSafe<{ account: StudentAccount }>(
    response,
    'Gagal mengubah status akun siswa.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res.account;
}

export async function deleteStudentAccount(accountId: string): Promise<void> {
  const response = await apiFetch(
    `/api/student-accounts/${encodeURIComponent(accountId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus akun siswa.'
  );
  await deleteAccountsFromCloud([accountId]);
}

export interface StudentPortalMeResponse {
  student: StudentRecord;
  schoolName: string;
  academicYear: string;
  attendanceSummary?: StudentAttendanceFullSummary;
}

export async function fetchStudentPortalMe(): Promise<StudentPortalMeResponse> {
  const response = await apiFetch('/api/student-portal/me', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<StudentPortalMeResponse>(
    response,
    'Gagal memuat data portal siswa.'
  );
}

export async function updateStudentPortalMe(
  payload: StudentInputPayload
): Promise<{ student: StudentRecord; changedFields: string[] }> {
  const response = await apiFetch('/api/student-portal/me', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return readJsonSafe<{ student: StudentRecord; changedFields: string[] }>(
    response,
    'Gagal menyimpan pembaruan data siswa.'
  );
}

