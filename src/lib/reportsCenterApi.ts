import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';

export type ReportCenterCategoryId =
  | 'kesiswaan'
  | 'guru'
  | 'kepegawaian'
  | 'tata-usaha'
  | 'sarpras';

export interface ReportCenterResponse {
  category: ReportCenterCategoryId;
  title: string;
  schoolName: string;
  academicYear: string;
  generatedAt: string;
  columns: string[];
  rows: Array<Record<string, string | number>>;
  summary: Record<string, number>;
}

export async function fetchReportCenterCategory(
  category: ReportCenterCategoryId
): Promise<ReportCenterResponse> {
  const response = await apiFetch(
    `/api/reports/center/${encodeURIComponent(category)}`,
    {
      cache: 'no-store',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<ReportCenterResponse>(
    response,
    'Gagal memuat data pusat laporan terpadu.'
  );
}
