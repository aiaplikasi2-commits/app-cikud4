import type {
  IdentifierConflictResult,
  NipdAuditEntry,
  NipdEntryMode,
  NipdValidationReport,
} from '../types/nipdValidation';
import type { StudentRecord } from '../types/student';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';

export interface StandardNipdPreviewResponse {
  nipd: string;
  yearCode: string;
  classCode: string;
  sequenceNumber: number;
  comboKey: string;
  limitReached: boolean;
  warning?: string | null;
}

export interface GenerateSingleNipdPayload {
  mode: NipdEntryMode;
  studentId?: string;
  nama?: string;
  nisn?: string;
  jk?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  targetClass?: string;
  rombelSaatIni?: string;
  originSchool?: string;
  sekolahAsal?: string;
  parentName?: string;
  alamat?: string;
  academicYear?: string;
  entryDate?: string;
  yearCode?: string;
  classCode?: string;
}

export interface GenerateSingleNipdResponse {
  student: StudentRecord;
  assignedNipd: string;
  reusedExistingNipd: boolean;
  message: string;
}

export interface GenerateBatchNipdPayload {
  academicYear?: string;
  yearCode?: string;
  studentIds?: string[];
}

export interface GenerateBatchNipdResponse {
  generatedCount: number;
  skippedCount: number;
  generated: Array<{ studentId: string; nama: string; nipd: string }>;
  skipped: Array<{ studentId: string; nama: string; reason: string }>;
}

export interface RepairNipdIssuePayload {
  studentId: string;
  repairMode: 'AUTO_NEW_NIPD' | 'MANUAL_NIPD' | 'UPDATE_NISN';
  reason: string;
  newNipd?: string;
  newNisn?: string;
  academicYear?: string;
  yearCode?: string;
  classCode?: string;
}

export interface RepairNipdIssueResponse {
  ok: boolean;
  student: StudentRecord;
  audit: NipdAuditEntry;
}

export async function checkIdentifiers(params: {
  nisn?: string;
  nipd?: string;
  nama?: string;
  tanggalLahir?: string;
  ibuNama?: string;
  excludeStudentId?: string;
}): Promise<IdentifierConflictResult> {
  const qs = new URLSearchParams();
  if (params.nisn?.trim()) qs.set('nisn', params.nisn.trim());
  if (params.nipd?.trim()) qs.set('nipd', params.nipd.trim());
  if (params.nama?.trim()) qs.set('nama', params.nama.trim());
  if (params.tanggalLahir?.trim()) qs.set('tanggalLahir', params.tanggalLahir.trim());
  if (params.ibuNama?.trim()) qs.set('ibuNama', params.ibuNama.trim());
  if (params.excludeStudentId?.trim()) {
    qs.set('excludeStudentId', params.excludeStudentId.trim());
  }
  const query = qs.toString();
  const response = await apiFetch(
    `/api/nipd-validation/check-identifiers${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<IdentifierConflictResult>(
    response,
    'Gagal memeriksa duplikasi NISN dan NIPD.'
  );
}

export async function fetchValidationReport(): Promise<NipdValidationReport> {
  const response = await apiFetch('/api/nipd-validation/report', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<NipdValidationReport>(
    response,
    'Gagal memuat laporan validasi NIPD siswa.'
  );
}

export async function runValidationScan(): Promise<NipdValidationReport> {
  const response = await apiFetch('/api/nipd-validation/scan', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({}),
  });
  const report = await readJsonSafe<NipdValidationReport>(
    response,
    'Gagal memeriksa seluruh data siswa dan NIPD.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return report;
}

export async function previewStandardNipd(params?: {
  academicYear?: string;
  yearCode?: string;
  rombelOrClass?: string;
  targetClass?: string;
  classCode?: string;
  entryDate?: string;
}): Promise<StandardNipdPreviewResponse> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.yearCode?.trim()) qs.set('yearCode', params.yearCode.trim());
  if (params?.rombelOrClass?.trim()) qs.set('rombelOrClass', params.rombelOrClass.trim());
  if (params?.targetClass?.trim()) qs.set('targetClass', params.targetClass.trim());
  if (params?.classCode?.trim()) qs.set('classCode', params.classCode.trim());
  if (params?.entryDate?.trim()) qs.set('entryDate', params.entryDate.trim());
  const query = qs.toString();
  const response = await apiFetch(
    `/api/nipd-validation/preview${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<StandardNipdPreviewResponse>(
    response,
    'Gagal menghitung pratinjau format NIPD.'
  );
}

export async function generateSingleNipd(
  payload: GenerateSingleNipdPayload
): Promise<GenerateSingleNipdResponse> {
  const response = await apiFetch('/api/nipd-validation/generate-single', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const res = await readJsonSafe<GenerateSingleNipdResponse>(
    response,
    'Gagal membuat NIPD otomatis.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res;
}

export async function generateBatchNipd(
  payload?: GenerateBatchNipdPayload
): Promise<GenerateBatchNipdResponse> {
  const response = await apiFetch('/api/nipd-validation/generate-batch', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload || {}),
  });
  const res = await readJsonSafe<GenerateBatchNipdResponse>(
    response,
    'Gagal membuat NIPD massal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res;
}

export async function repairNipdIssue(
  payload: RepairNipdIssuePayload
): Promise<RepairNipdIssueResponse> {
  const response = await apiFetch('/api/nipd-validation/repair', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const res = await readJsonSafe<RepairNipdIssueResponse>(
    response,
    'Gagal menyimpan perbaikan NIPD atau NISN.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return res;
}
