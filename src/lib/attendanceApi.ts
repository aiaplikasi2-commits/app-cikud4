import type {
  AttendanceAuditLogEntry,
  AttendanceImportPreviewResponse,
  AttendanceKetColumnMode,
  AttendancePaperSize,
  AttendanceSemester,
  AttendanceSheetRecord,
  AttendanceSheetResponse,
  AttendanceTargetType,
  BulkAttendancePayload,
  ClassHomeroomAssignment,
  ExtracurricularActivity,
  ExtracurricularOverviewResponse,
  ExtracurricularUpsertPayload,
  EkskulFromLegerPreviewResponse,
  EkskulFromLegerSyncPayload,
  EkskulFromLegerSyncResponse,
  MonthlyAttendanceResponse,
  MonthlySchoolDaysMode,
  PeriodAttendanceRecapResponse,
  SaveAttendancePayload,
  SaveMonthlyAttendanceChangesPayload,
  StudentAttendanceFullSummary,
} from '../types/attendance';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteAttendanceFromCloud,
  deleteExtracurricularFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

async function downloadBinaryResponse(
  response: Response,
  fallbackFilename: string,
  fallbackError: string
): Promise<void> {
  if (!response.ok) {
    let message = fallbackError;
    try {
      const text = await response.text();
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error?.trim()) message = parsed.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }

  const contentDisposition = response.headers.get('content-disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(contentDisposition);
  const filename = match?.[1] || fallbackFilename;

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.URL.revokeObjectURL(objectUrl);
  }
}

export async function getAttendanceSheet(params: {
  rombel?: string;
  date?: string;
}): Promise<AttendanceSheetResponse> {
  const qs = new URLSearchParams();
  if (params.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params.date?.trim()) qs.set('date', params.date.trim());
  const query = qs.toString();

  const response = await apiFetch(
    `/api/attendance${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<AttendanceSheetResponse>(
    response,
    'Gagal memuat daftar absensi siswa.'
  );
}

export async function saveAttendanceSheet(
  payload: SaveAttendancePayload
): Promise<{
  sheet: AttendanceSheetRecord;
  homeroom: ClassHomeroomAssignment;
}> {
  const response = await apiFetch('/api/attendance', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{
    sheet: AttendanceSheetRecord;
    homeroom: ClassHomeroomAssignment;
  }>(response, 'Gagal menyimpan daftar absensi siswa.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function saveHomeroomAssignment(payload: {
  rombel: string;
  teacherId: string | null;
  teacherName: string;
  teacherNip: string;
}): Promise<ClassHomeroomAssignment> {
  const response = await apiFetch('/api/attendance/homeroom', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ homeroom: ClassHomeroomAssignment }>(
    response,
    'Gagal menyimpan data wali kelas.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.homeroom;
}

export async function deleteAttendanceSheet(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/attendance/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus catatan absensi.'
  );
  await deleteAttendanceFromCloud(id).catch(() => undefined);
}

export async function downloadAttendanceExcel(params: {
  rombel: string;
  date: string;
  ketMode: AttendanceKetColumnMode;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.rombel.trim()) qs.set('rombel', params.rombel.trim());
  if (params.date.trim()) qs.set('date', params.date.trim());
  qs.set('ketMode', params.ketMode);

  const response = await apiFetch(
    `/api/attendance/export/excel?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const safeRombel = (params.rombel || 'semua')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  await downloadBinaryResponse(
    response,
    `absen-siswa-${safeRombel || 'kelas'}-${params.date}.xlsx`,
    'Gagal mengunduh file Excel absensi siswa.'
  );
}

export async function getMonthlyAttendance(params: {
  rombel?: string;
  month?: string;
  schoolDays?: MonthlySchoolDaysMode;
}): Promise<MonthlyAttendanceResponse> {
  const qs = new URLSearchParams();
  if (params.rombel?.trim()) qs.set('rombel', params.rombel.trim());
  if (params.month?.trim()) qs.set('month', params.month.trim());
  if (params.schoolDays) qs.set('schoolDays', params.schoolDays);
  const query = qs.toString();

  const response = await apiFetch(
    `/api/attendance/monthly${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<MonthlyAttendanceResponse>(
    response,
    'Gagal memuat daftar hadir bulanan.'
  );
}

export async function saveMonthlyAttendanceChanges(
  payload: SaveMonthlyAttendanceChangesPayload
): Promise<{ ok: boolean; updatedDates: number }> {
  const response = await apiFetch('/api/attendance/monthly', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ ok: boolean; updatedDates: number }>(
    response,
    'Gagal menyimpan perubahan absensi bulanan.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function saveBulkAttendance(
  payload: BulkAttendancePayload
): Promise<{ ok: boolean; appliedCount: number; updatedDates: number }> {
  const response = await apiFetch('/api/attendance/bulk', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    appliedCount: number;
    updatedDates: number;
  }>(response, 'Gagal memproses input absensi massal.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function getAttendanceAudits(params?: {
  targetType?: AttendanceTargetType;
  targetId?: string;
  limit?: number;
}): Promise<AttendanceAuditLogEntry[]> {
  const qs = new URLSearchParams();
  if (params?.targetType) qs.set('targetType', params.targetType);
  if (params?.targetId?.trim()) qs.set('targetId', params.targetId.trim());
  if (params?.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();

  const response = await apiFetch(
    `/api/attendance/audits${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{ audits: AttendanceAuditLogEntry[] }>(
    response,
    'Gagal memuat riwayat aktivitas absensi.'
  );
  return data.audits || [];
}

export async function downloadMonthlyAttendanceExcel(params: {
  rombel: string;
  month: string;
  schoolDays: MonthlySchoolDaysMode;
  includeRecap?: boolean;
  paperSize?: AttendancePaperSize;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.rombel.trim()) qs.set('rombel', params.rombel.trim());
  if (params.month.trim()) qs.set('month', params.month.trim());
  qs.set('schoolDays', params.schoolDays);
  qs.set('includeRecap', params.includeRecap === false ? '0' : '1');
  if (params.paperSize) qs.set('paperSize', params.paperSize);

  const response = await apiFetch(
    `/api/attendance/monthly/export/excel?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );

  const safeRombel = (params.rombel || 'semua')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  await downloadBinaryResponse(
    response,
    `daftar-hadir-${safeRombel || 'kelas'}-${params.month}.xlsx`,
    'Gagal mengunduh file Excel absensi bulanan.'
  );
}

export async function downloadAllAttendanceSheetsExcel(params: {
  month: string;
  schoolDays: MonthlySchoolDaysMode;
  includeRecap?: boolean;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.month.trim()) qs.set('month', params.month.trim());
  qs.set('schoolDays', params.schoolDays);
  qs.set('includeRecap', params.includeRecap ? '1' : '0');

  const response = await apiFetch(
    `/api/attendance/export/all-sheets-excel?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await downloadBinaryResponse(
    response,
    `daftar-hadir-lengkap-${params.month}.xlsx`,
    'Gagal mengunduh workbook semua kelas dan ekstrakurikuler.'
  );
}

export async function previewAttendanceExcelImport(params: {
  file: File;
  fallbackMonth?: string;
}): Promise<AttendanceImportPreviewResponse> {
  const lower = params.file.name.toLowerCase();
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
    throw new Error('Format file tidak didukung. Gunakan file XLSX atau XLS.');
  }
  const contentType = lower.endsWith('.xls')
    ? 'application/vnd.ms-excel'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'X-Filename': encodeURIComponent(params.file.name),
  };
  if (params.fallbackMonth?.trim()) {
    headers['X-Fallback-Month'] = params.fallbackMonth.trim();
  }

  const response = await apiFetch('/api/attendance/import/preview', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(headers),
    body: params.file,
  });
  return readJsonSafe<AttendanceImportPreviewResponse>(
    response,
    'Gagal membaca file Excel absensi.'
  );
}

export async function commitAttendanceExcelImport(payload: {
  previewId: string;
  sheetNames?: string[];
  createMissingEkskul?: boolean;
}): Promise<{
  ok: boolean;
  importedSheets: number;
  importedEntries: number;
  skippedSheets: Array<{ sheetName: string; reason: string }>;
}> {
  const response = await apiFetch('/api/attendance/import/commit', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    importedSheets: number;
    importedEntries: number;
    skippedSheets: Array<{ sheetName: string; reason: string }>;
  }>(response, 'Gagal menyimpan hasil import Excel absensi.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function getExtracurricularOverview(): Promise<ExtracurricularOverviewResponse> {
  const response = await apiFetch('/api/extracurriculars', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<ExtracurricularOverviewResponse>(
    response,
    'Gagal memuat data ekstrakurikuler.'
  );
}

export async function createExtracurricular(
  payload: ExtracurricularUpsertPayload
): Promise<ExtracurricularActivity> {
  const response = await apiFetch('/api/extracurriculars', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ activity: ExtracurricularActivity }>(
    response,
    'Gagal menambahkan ekstrakurikuler.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.activity;
}

export async function updateExtracurricular(
  id: string,
  payload: ExtracurricularUpsertPayload
): Promise<ExtracurricularActivity> {
  const response = await apiFetch(
    `/api/extracurriculars/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ activity: ExtracurricularActivity }>(
    response,
    'Gagal memperbarui ekstrakurikuler.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.activity;
}

export async function deleteExtracurricular(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/extracurriculars/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{ ok: boolean; removedSheetIds?: string[] }>(
    response,
    'Gagal menghapus ekstrakurikuler.'
  );
  await deleteExtracurricularFromCloud(id).catch(() => undefined);
  for (const sid of data.removedSheetIds || []) {
    await deleteAttendanceFromCloud(sid).catch(() => undefined);
  }
}

export async function previewExtracurricularsFromLeger(params?: {
  academicYear?: string;
  semester?: 'Ganjil' | 'Genap';
}): Promise<EkskulFromLegerPreviewResponse> {
  const qs = new URLSearchParams();
  if (params?.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params?.semester) qs.set('semester', params.semester);
  const query = qs.toString();
  const response = await apiFetch(
    `/api/extracurriculars/from-leger/preview${query ? `?${query}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<EkskulFromLegerPreviewResponse>(
    response,
    'Gagal membaca data ekstrakurikuler dari leger.'
  );
}

export async function syncExtracurricularsFromLeger(
  payload: EkskulFromLegerSyncPayload
): Promise<EkskulFromLegerSyncResponse> {
  const response = await apiFetch('/api/extracurriculars/from-leger/sync', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<EkskulFromLegerSyncResponse>(
    response,
    'Gagal menarik data ekstrakurikuler dari leger.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function getExtracurricularMonthlyAttendance(params: {
  ekskulId: string;
  month?: string;
  schoolDays?: MonthlySchoolDaysMode;
}): Promise<MonthlyAttendanceResponse> {
  const qs = new URLSearchParams();
  if (params.month?.trim()) qs.set('month', params.month.trim());
  if (params.schoolDays) qs.set('schoolDays', params.schoolDays);
  const query = qs.toString();

  const response = await apiFetch(
    `/api/extracurriculars/${encodeURIComponent(params.ekskulId)}/attendance${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<MonthlyAttendanceResponse>(
    response,
    'Gagal memuat daftar hadir ekstrakurikuler.'
  );
}

export async function saveExtracurricularMonthlyAttendance(params: {
  ekskulId: string;
  changes: SaveMonthlyAttendanceChangesPayload['changes'];
}): Promise<{ ok: boolean; updatedDates: number }> {
  const response = await apiFetch(
    `/api/extracurriculars/${encodeURIComponent(params.ekskulId)}/attendance`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ changes: params.changes }),
    }
  );
  const data = await readJsonSafe<{ ok: boolean; updatedDates: number }>(
    response,
    'Gagal menyimpan absensi ekstrakurikuler.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function downloadExtracurricularMonthlyExcel(params: {
  ekskulId: string;
  ekskulName?: string;
  month: string;
  schoolDays: MonthlySchoolDaysMode;
  includeRecap?: boolean;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.month.trim()) qs.set('month', params.month.trim());
  qs.set('schoolDays', params.schoolDays);
  qs.set('includeRecap', params.includeRecap === false ? '0' : '1');

  const response = await apiFetch(
    `/api/extracurriculars/${encodeURIComponent(params.ekskulId)}/attendance/export/excel?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const safeName = (params.ekskulName || 'kegiatan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  await downloadBinaryResponse(
    response,
    `daftar-hadir-ekskul-${safeName || 'kegiatan'}-${params.month}.xlsx`,
    'Gagal mengunduh file Excel absensi ekstrakurikuler.'
  );
}

export async function getPeriodAttendanceRecap(params: {
  periodKind: 'SEMESTER' | 'ANNUAL';
  targetType: AttendanceTargetType;
  targetId?: string;
  academicYear?: string;
  semester?: AttendanceSemester;
}): Promise<PeriodAttendanceRecapResponse> {
  const qs = new URLSearchParams();
  qs.set('periodKind', params.periodKind);
  qs.set('targetType', params.targetType);
  if (params.targetId?.trim()) qs.set('targetId', params.targetId.trim());
  if (params.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params.semester) qs.set('semester', params.semester);

  const response = await apiFetch(
    `/api/attendance/recap/period?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<PeriodAttendanceRecapResponse>(
    response,
    'Gagal memuat rekap absensi periode.'
  );
}

export async function downloadPeriodAttendanceRecapExcel(params: {
  periodKind: 'SEMESTER' | 'ANNUAL';
  targetType: AttendanceTargetType;
  targetId?: string;
  academicYear?: string;
  semester?: AttendanceSemester;
}): Promise<void> {
  const qs = new URLSearchParams();
  qs.set('periodKind', params.periodKind);
  qs.set('targetType', params.targetType);
  if (params.targetId?.trim()) qs.set('targetId', params.targetId.trim());
  if (params.academicYear?.trim()) qs.set('academicYear', params.academicYear.trim());
  if (params.semester) qs.set('semester', params.semester);

  const response = await apiFetch(
    `/api/attendance/recap/period/export/excel?${qs.toString()}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const label =
    params.periodKind === 'ANNUAL'
      ? 'tahunan'
      : `semester-${(params.semester || 'ganjil').toLowerCase()}`;
  await downloadBinaryResponse(
    response,
    `rekap-${label}.xlsx`,
    'Gagal mengunduh file Excel rekap absensi.'
  );
}

export async function getStudentAttendanceSummary(
  studentId: string
): Promise<StudentAttendanceFullSummary> {
  const response = await apiFetch(
    `/api/students/${encodeURIComponent(studentId)}/attendance-summary`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<StudentAttendanceFullSummary>(
    response,
    'Gagal memuat ringkasan absensi siswa.'
  );
}
