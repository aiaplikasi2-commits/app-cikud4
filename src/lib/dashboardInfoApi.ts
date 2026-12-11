import type {
  DashboardInfoPayload,
  DinasReportInputPayload,
  DinasReportRecord,
  SchoolDashboardSummary,
} from '../types/dashboardInfo';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteDinasReportFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';

export async function fetchDashboardInfo(): Promise<DashboardInfoPayload> {
  const response = await apiFetch('/api/dashboard-info', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Cache-Control': 'no-cache',
    }),
  });
  return readJsonSafe<DashboardInfoPayload>(
    response,
    'Gagal memuat data Dashboard Informasi Sekolah.'
  );
}

export async function fetchSchoolDashboardSummary(): Promise<SchoolDashboardSummary> {
  const response = await apiFetch('/api/dashboard/school-summary', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Cache-Control': 'no-cache',
    }),
  });
  const data = await readJsonSafe<{ summary: SchoolDashboardSummary }>(
    response,
    'Gagal memuat ringkasan dasbor sekolah.'
  );
  return data.summary;
}

export async function listDinasReports(): Promise<DinasReportRecord[]> {
  const response = await apiFetch('/api/dinas-reports', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ reports: DinasReportRecord[] }>(
    response,
    'Gagal memuat daftar laporan dokumen Dinas.'
  );
  return data.reports;
}

export async function createDinasReport(
  payload: DinasReportInputPayload
): Promise<DinasReportRecord> {
  const response = await apiFetch('/api/dinas-reports', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ report: DinasReportRecord }>(
    response,
    'Gagal menambahkan laporan dokumen Dinas.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.report;
}

export async function updateDinasReport(
  id: string,
  payload: Partial<DinasReportInputPayload>
): Promise<DinasReportRecord> {
  const response = await apiFetch(
    `/api/dinas-reports/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ report: DinasReportRecord }>(
    response,
    'Gagal memperbarui status laporan dokumen Dinas.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.report;
}

export async function deleteDinasReport(id: string): Promise<void> {
  const response = await apiFetch(
    `/api/dinas-reports/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus laporan dokumen Dinas.'
  );
  await deleteDinasReportFromCloud(id).catch(() => undefined);
}
