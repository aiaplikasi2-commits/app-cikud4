import type {
  AccountStatus,
  AuthStatusResponse,
  AuthUser,
  BulkGenerateAccountsResponse,
  ClassOptionItem,
  CloudSyncStatus,
  ForgotPasswordResponse,
  ResetTokenValidationResponse,
  StaffAccount,
  StaffRole,
  TeacherAccount,
} from '../types/auth';
import type { TeacherInputPayload, TeacherRecord } from '../types/teacher';
import {
  deleteAccountFromCloud,
  syncServerSnapshotIfOperator,
  type ServerSyncSnapshot,
} from './firestoreSync';
import { notifyAppDataUpdated } from './liveSync';

const SESSION_TOKEN_STORAGE_KEY = 'school_admin_session_token';
const CUSTOM_API_BASE_URL_STORAGE_KEY = 'school_admin_api_base_url';

export function normalizeApiBaseUrl(raw: string): string {
  let cleaned = String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  if (!cleaned) return '';
  if (!/^https?:\/\//i.test(cleaned)) {
    const isLocal =
      cleaned.startsWith('localhost') || cleaned.startsWith('127.0.0.1');
    cleaned = `${isLocal ? 'http' : 'https'}://${cleaned}`;
  }
  return cleaned;
}

const RAW_API_BASE_URL = normalizeApiBaseUrl(
  String(
    (import.meta as unknown as { env?: Record<string, unknown> }).env
      ?.VITE_API_BASE_URL ?? ''
  )
);

export function getCustomApiBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(CUSTOM_API_BASE_URL_STORAGE_KEY);
    return saved ? normalizeApiBaseUrl(saved) : '';
  } catch {
    return '';
  }
}

export function setCustomApiBaseUrl(raw: string | null): string {
  const normalized = raw ? normalizeApiBaseUrl(raw) : '';
  try {
    if (normalized) {
      window.localStorage.setItem(CUSTOM_API_BASE_URL_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(CUSTOM_API_BASE_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access issues
  }
  return normalized;
}

export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL || getCustomApiBaseUrl();
}

export function isBackendUnavailableMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  return (
    message.includes('Endpoint backend tidak ditemukan') ||
    message.includes('Backend server belum dihubungkan') ||
    message.includes('Respons server berupa halaman HTML') ||
    message.includes('Tidak dapat terhubung ke server backend') ||
    message.includes('Server backend di Railway') ||
    message.includes('Application not found')
  );
}

export function resolveApiUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  if (
    /^https?:\/\//i.test(pathOrUrl) ||
    pathOrUrl.startsWith('data:') ||
    pathOrUrl.startsWith('blob:')
  ) {
    return pathOrUrl;
  }
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}${normalized}` : normalized;
}

export function resolveAssetUrl(pathOrUrl: string | null | undefined): string | null {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith('/uploads/')) {
    return resolveApiUrl(pathOrUrl);
  }
  return pathOrUrl;
}

export const OFFLINE_SYNC_ERROR =
  'Koneksi internet atau server terputus. Perubahan belum tersinkronisasi ke server.';

export function getStoredSessionToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access issues
  }
}

export function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getStoredSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(OFFLINE_SYNC_ERROR);
  }
  const target = typeof input === 'string' ? resolveApiUrl(input) : input;
  try {
    const response = await fetch(target, init);
    const method = (init?.method || 'GET').toUpperCase();
    const rawPath = typeof input === 'string' ? input : '';
    if (
      response.ok &&
      method !== 'GET' &&
      method !== 'HEAD' &&
      !rawPath.includes('/api/auth/logout') &&
      !rawPath.includes('/api/auth/login') &&
      !rawPath.includes('/api/official-edu-info/ask') &&
      !rawPath.includes('/api/dapodik/test')
    ) {
      notifyAppDataUpdated(rawPath || method);
    }
    return response;
  } catch {
    throw new Error(OFFLINE_SYNC_ERROR);
  }
}

export async function readJsonSafe<T>(
  response: Response,
  fallbackError: string
): Promise<T> {
  const rawText = await response.text();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  let parsed: unknown = null;
  let isJson = false;

  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
      isJson = true;
    } catch {
      isJson = false;
    }
  }

  const looksLikeHtml =
    !isJson &&
    (contentType.includes('text/html') || /^\s*<!doctype|^\s*<html/i.test(rawText));

  if (!response.ok) {
    if (
      isJson &&
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string' &&
      (parsed as { error: string }).error.trim()
    ) {
      throw new Error((parsed as { error: string }).error);
    }
    if (looksLikeHtml || response.status === 404 || response.status === 405) {
      throw new Error(
        `${fallbackError} Endpoint backend tidak ditemukan di domain ini (HTTP ${response.status}). Pastikan server backend aktif dan konfigurasi VITE_API_BASE_URL atau BACKEND_URL di Netlify sudah benar.`
      );
    }
    throw new Error(fallbackError);
  }

  if (!isJson || parsed === null) {
    if (looksLikeHtml) {
      throw new Error(
        `${fallbackError} Respons server berupa halaman HTML, bukan data API JSON. Periksa routing /api/* dan konfigurasi backend pada Netlify.`
      );
    }
    throw new Error(
      'Server mengembalikan respons yang tidak valid. Silakan muat ulang halaman atau coba lagi.'
    );
  }

  return parsed as T;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const response = await apiFetch('/api/auth/status', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<AuthStatusResponse>(
    response,
    'Gagal memeriksa status sesi.'
  );
  if (!data.authenticated || !data.user) {
    setStoredSessionToken(null);
  }
  return data;
}

export async function setupInitialOperator(payload: {
  fullName: string;
  nip?: string;
  username: string;
  email?: string;
  password: string;
  confirmPassword: string;
}): Promise<{ user: AuthUser; token: string }> {
  const response = await apiFetch('/api/auth/setup-operator', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ user: AuthUser; token: string }>(
    response,
    'Gagal membuat akun Operator awal.'
  );
  setStoredSessionToken(data.token);
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data;
}

export async function loginUser(payload: {
  identifier: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const response = await apiFetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ user: AuthUser; token: string }>(
    response,
    'Login gagal.'
  );
  setStoredSessionToken(data.token);
  return data;
}

export async function logoutUser(): Promise<void> {
  try {
    await fetch(resolveApiUrl('/api/auth/logout'), {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
  } catch {
    // Ensure client token is still cleared locally even if offline
  } finally {
    setStoredSessionToken(null);
  }
}

export async function changeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ user: AuthUser; token: string }> {
  const response = await apiFetch('/api/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ user: AuthUser; token: string }>(
    response,
    'Gagal memperbarui password.'
  );
  setStoredSessionToken(data.token);
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data;
}

export async function fetchClassOptions(): Promise<ClassOptionItem[]> {
  const response = await apiFetch('/api/classes', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ classes: ClassOptionItem[] }>(
    response,
    'Gagal memuat daftar kelas.'
  );
  return data.classes;
}

export async function updateMyAssignedClass(assignedClass: string): Promise<AuthUser> {
  const response = await apiFetch('/api/auth/me/class', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ assignedClass }),
  });
  const data = await readJsonSafe<{ user: AuthUser }>(
    response,
    'Gagal menyimpan kelas yang dipegang.'
  );
  return data.user;
}

export interface MyProfileResponse {
  user: AuthUser;
  teacherProfile: TeacherRecord | null;
  changedFields?: string[];
}

export async function fetchMyProfile(): Promise<MyProfileResponse> {
  const response = await apiFetch('/api/auth/me/profile', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<MyProfileResponse>(
    response,
    'Gagal memuat data profil pribadi.'
  );
}

export async function updateMyProfile(payload: {
  fullName: string;
  nip: string;
  email: string;
  teacherProfile?: Partial<TeacherInputPayload>;
}): Promise<MyProfileResponse> {
  const response = await apiFetch('/api/auth/me/profile', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<MyProfileResponse>(
    response,
    'Gagal memperbarui profil pribadi.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function requestForgotPassword(
  email: string
): Promise<ForgotPasswordResponse> {
  const response = await apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return readJsonSafe<ForgotPasswordResponse>(
    response,
    'Gagal memproses permintaan pemulihan password.'
  );
}

export async function validateResetToken(
  token: string
): Promise<ResetTokenValidationResponse> {
  const response = await apiFetch(
    `/api/auth/reset-password/validate?token=${encodeURIComponent(token)}`,
    {
      cache: 'no-store',
      credentials: 'include',
    }
  );
  return readJsonSafe<ResetTokenValidationResponse>(
    response,
    'Tautan reset password tidak valid atau sudah kedaluwarsa.'
  );
}

export async function confirmPasswordReset(payload: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const response = await apiFetch('/api/auth/reset-password/confirm', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonSafe<{ ok: boolean; message: string }>(
    response,
    'Gagal mengatur ulang password.'
  );
}

export async function listTeacherAccounts(): Promise<TeacherAccount[]> {
  const response = await apiFetch('/api/teacher-accounts', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ accounts: TeacherAccount[] }>(
    response,
    'Gagal memuat daftar akun guru.'
  );
  return data.accounts;
}

export async function createTeacherAccount(payload: {
  fullName: string;
  nip?: string;
  username: string;
  email?: string;
  password: string;
  confirmPassword: string;
  status: AccountStatus;
  teacherRecordId?: string | null;
  assignedClass?: string;
}): Promise<TeacherAccount> {
  const response = await apiFetch('/api/teacher-accounts', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ account: TeacherAccount }>(
    response,
    'Gagal menambahkan akun guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function generateAllTeacherAccounts(
  defaultPassword: string
): Promise<BulkGenerateAccountsResponse> {
  const response = await apiFetch('/api/teacher-accounts/generate-all', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ defaultPassword }),
  });
  const data = await readJsonSafe<BulkGenerateAccountsResponse>(
    response,
    'Gagal generate akun guru & tendik.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data;
}

export async function updateTeacherAccount(
  id: string,
  payload: {
    fullName: string;
    nip?: string;
    username: string;
    email?: string;
    status: AccountStatus;
    assignedClass?: string;
  }
): Promise<TeacherAccount> {
  const response = await apiFetch(`/api/teacher-accounts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ account: TeacherAccount }>(
    response,
    'Gagal memperbarui akun guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function resetTeacherPassword(
  id: string,
  payload: {
    password: string;
    confirmPassword: string;
    mustChangePassword?: boolean;
  }
): Promise<TeacherAccount> {
  const response = await apiFetch(
    `/api/teacher-accounts/${encodeURIComponent(id)}/reset-password`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ account: TeacherAccount }>(
    response,
    'Gagal mengatur ulang password guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function generateTeacherResetLink(
  id: string
): Promise<{ ok: boolean; resetUrl: string; expiresAt: string; emailSent: boolean }> {
  const response = await apiFetch(
    `/api/teacher-accounts/${encodeURIComponent(id)}/reset-link`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  return readJsonSafe<{
    ok: boolean;
    resetUrl: string;
    expiresAt: string;
    emailSent: boolean;
  }>(response, 'Gagal membuat tautan reset password.');
}

export async function updateTeacherStatus(
  id: string,
  status: AccountStatus
): Promise<TeacherAccount> {
  const response = await apiFetch(
    `/api/teacher-accounts/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    }
  );
  const data = await readJsonSafe<{ account: TeacherAccount }>(
    response,
    'Gagal mengubah status akun guru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function deleteTeacherAccount(id: string): Promise<void> {
  const response = await apiFetch(`/api/teacher-accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus akun guru.'
  );
  await deleteAccountFromCloud(id);
}

// =========================================================================
// Manajemen Akun Staf Multi-Peran (Operator, Admin, Kepsek, TU, Guru)
// =========================================================================

export async function listStaffAccounts(role?: string): Promise<StaffAccount[]> {
  const qs = role && role !== 'ALL' ? `?role=${encodeURIComponent(role)}` : '';
  const response = await apiFetch(`/api/staff-accounts${qs}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ accounts: StaffAccount[] }>(
    response,
    'Gagal memuat daftar akun pengguna.'
  );
  return data.accounts;
}

export async function createStaffAccount(payload: {
  fullName: string;
  nip?: string;
  username: string;
  email?: string;
  password: string;
  confirmPassword: string;
  role: StaffRole;
  status: AccountStatus;
  teacherRecordId?: string | null;
  assignedClass?: string;
}): Promise<StaffAccount> {
  const response = await apiFetch('/api/staff-accounts', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ account: StaffAccount }>(
    response,
    'Gagal membuat akun pengguna baru.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function updateStaffAccount(
  id: string,
  payload: {
    fullName: string;
    nip?: string;
    username: string;
    email?: string;
    role: StaffRole;
    status: AccountStatus;
    assignedClass?: string;
  }
): Promise<StaffAccount> {
  const response = await apiFetch(`/api/staff-accounts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ account: StaffAccount }>(
    response,
    'Gagal memperbarui akun pengguna.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function resetStaffPassword(
  id: string,
  payload: {
    password: string;
    confirmPassword: string;
    mustChangePassword?: boolean;
  }
): Promise<StaffAccount> {
  const response = await apiFetch(
    `/api/staff-accounts/${encodeURIComponent(id)}/reset-password`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{ account: StaffAccount }>(
    response,
    'Gagal mereset password akun.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function updateStaffStatus(
  id: string,
  status: AccountStatus
): Promise<StaffAccount> {
  const response = await apiFetch(
    `/api/staff-accounts/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    }
  );
  const data = await readJsonSafe<{ account: StaffAccount }>(
    response,
    'Gagal mengubah status akun.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  return data.account;
}

export async function deleteStaffAccount(id: string): Promise<void> {
  const response = await apiFetch(`/api/staff-accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(
    response,
    'Gagal menghapus akun pengguna.'
  );
  await deleteAccountFromCloud(id);
}

export interface ServerCloudSyncResponse {
  connected: boolean;
  reason: CloudSyncStatus['reason'];
  restoredCount: number;
  pushedCount: number;
  cloudSync: CloudSyncStatus;
}

export async function triggerServerCloudSync(): Promise<ServerCloudSyncResponse> {
  const response = await apiFetch('/api/sync/server-sync', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<ServerCloudSyncResponse>(
    response,
    'Gagal menyinkronkan database dengan server cloud.'
  );
}

export interface BackupSummaryCounts {
  hasSettings: boolean;
  assets: number;
  accounts: number;
  students: number;
  teachers: number;
  letters: number;
  sppds: number;
  proposals: number;
  notulen: number;
  studentMutations: number;
  announcements: number;
  workLinks: number;
  attendanceSheets: number;
  agendas: number;
  notifications: number;
  kgb: number;
  dinasReports: number;
  finance: number;
  sarpras: number;
  schoolOps: number;
  officialEduInfo: number;
  totalItems: number;
}

export interface RestoreBackupResponse {
  ok: boolean;
  settingsUpdated?: boolean;
  accounts?: { restored?: number; updated?: number };
  students?: { restored?: number; updated?: number };
  teachers?: { restored?: number; updated?: number };
  letters?: { restored?: number; updated?: number };
  sppds?: { restored?: number; updated?: number };
  proposals?: { restored?: number; updated?: number };
  notulen?: { restored?: number; updated?: number };
  studentMutations?: { configUpdated?: boolean; restored?: number; updated?: number } | number;
  announcements?: { restored?: number; updated?: number } | number;
  workLinks?: { restored?: number; updated?: number } | number;
  nipdHistory?: { restored?: number; updated?: number };
  attendance?: { homerooms?: number; sheetsRestored?: number; sheetsUpdated?: number };
  extracurriculars?: { restored?: number; updated?: number };
  agendas?: { configUpdated?: boolean; restored?: number; updated?: number };
  notifications?: { restored?: number; updated?: number };
  kgb?: { configUpdated?: boolean; restored?: number; updated?: number };
  dinasReports?: { restored?: number; updated?: number };
  finance?: number;
  sarpras?: number;
  schoolOps?: number;
  academicData?: { restored?: number; updated?: number };
  studentAffairs?: { restored?: number; updated?: number };
  eduCalendar?: { restored?: number; updated?: number };
  rolePermissions?: number;
  officialEduInfo?: number;
}

const RECOGNIZED_BACKUP_KEYS = [
  'settings',
  'assets',
  'accounts',
  'students',
  'teachers',
  'letters',
  'sppds',
  'proposals',
  'notulen',
  'studentMutations',
  'announcements',
  'announcementFiles',
  'workLinks',
  'nipdHistory',
  'attendance',
  'agendas',
  'notifications',
  'kgb',
  'kgbFiles',
  'dinasReports',
  'finance',
  'sarpras',
  'schoolOps',
  'schoolDocFiles',
  'extracurriculars',
  'academicData',
  'studentAffairs',
  'eduCalendar',
  'rolePermissions',
  'officialEduInfo',
] as const;

export function countBackupRecords(raw: unknown): BackupSummaryCounts {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const settings = obj.settings && typeof obj.settings === 'object'
    ? (obj.settings as Record<string, unknown>)
    : null;
  const identity = settings?.identity && typeof settings.identity === 'object'
    ? (settings.identity as Record<string, unknown>)
    : null;
  const hasSettings = Boolean(identity?.schoolName || identity?.city || identity?.department);
  const assets = Array.isArray(obj.assets) ? obj.assets.length : 0;
  const accounts = Array.isArray(obj.accounts) ? obj.accounts.length : 0;
  const students = Array.isArray(obj.students) ? obj.students.length : 0;
  const teachers = Array.isArray(obj.teachers) ? obj.teachers.length : 0;
  const letters = Array.isArray(obj.letters) ? obj.letters.length : 0;
  const sppds = Array.isArray(obj.sppds) ? obj.sppds.length : 0;
  const proposals = Array.isArray(obj.proposals) ? obj.proposals.length : 0;
  const notulen = Array.isArray(obj.notulen) ? obj.notulen.length : 0;
  const mutationsObj =
    obj.studentMutations && typeof obj.studentMutations === 'object'
      ? (obj.studentMutations as Record<string, unknown>)
      : null;
  const studentMutations = Array.isArray(mutationsObj?.items)
    ? mutationsObj.items.length
    : Array.isArray(obj.studentMutations)
      ? obj.studentMutations.length
      : 0;
  const announcementsObj =
    obj.announcements && typeof obj.announcements === 'object'
      ? (obj.announcements as Record<string, unknown>)
      : null;
  const announcements = Array.isArray(announcementsObj?.items)
    ? announcementsObj.items.length
    : Array.isArray(obj.announcements)
      ? obj.announcements.length
      : 0;
  const workLinksObj =
    obj.workLinks && typeof obj.workLinks === 'object'
      ? (obj.workLinks as Record<string, unknown>)
      : null;
  const workLinks = Array.isArray(workLinksObj?.items)
    ? workLinksObj.items.length
    : Array.isArray(obj.workLinks)
      ? obj.workLinks.length
      : 0;
  const attendanceObj =
    obj.attendance && typeof obj.attendance === 'object'
      ? (obj.attendance as Record<string, unknown>)
      : null;
  const attendanceSheets = Array.isArray(attendanceObj?.sheets)
    ? attendanceObj.sheets.length
    : 0;
  const agendasObj =
    obj.agendas && typeof obj.agendas === 'object'
      ? (obj.agendas as Record<string, unknown>)
      : null;
  const agendas = Array.isArray(agendasObj?.items) ? agendasObj.items.length : 0;
  const notifArr = Array.isArray(obj.notifications)
    ? obj.notifications
    : obj.notifications &&
        typeof obj.notifications === 'object' &&
        Array.isArray((obj.notifications as Record<string, unknown>).items)
      ? ((obj.notifications as Record<string, unknown>).items as unknown[])
      : [];
  const notifications = notifArr.length;
  const kgbArr = Array.isArray(obj.kgb)
    ? obj.kgb
    : obj.kgb &&
        typeof obj.kgb === 'object' &&
        Array.isArray((obj.kgb as Record<string, unknown>).items)
      ? ((obj.kgb as Record<string, unknown>).items as unknown[])
      : [];
  const kgb = kgbArr.length;
  const dinasReports = Array.isArray(obj.dinasReports) ? obj.dinasReports.length : 0;
  const finance = Array.isArray(obj.finance) ? obj.finance.length : 0;
  const sarprasObj =
    obj.sarpras && typeof obj.sarpras === 'object'
      ? (obj.sarpras as Record<string, unknown>)
      : null;
  const sarpras =
    (Array.isArray(sarprasObj?.inventory) ? sarprasObj.inventory.length : 0) +
    (Array.isArray(sarprasObj?.books) ? sarprasObj.books.length : 0) +
    (Array.isArray(sarprasObj?.loans) ? sarprasObj.loans.length : 0);
  const schoolOpsObj =
    obj.schoolOps && typeof obj.schoolOps === 'object'
      ? (obj.schoolOps as Record<string, unknown>)
      : null;
  const schoolOps =
    (schoolOpsObj?.staffSheets && typeof schoolOpsObj.staffSheets === 'object'
      ? Object.keys(schoolOpsObj.staffSheets as Record<string, unknown>).length
      : 0) +
    (Array.isArray(schoolOpsObj?.guests) ? schoolOpsObj.guests.length : 0) +
    (Array.isArray(schoolOpsObj?.incidents) ? schoolOpsObj.incidents.length : 0) +
    (Array.isArray(schoolOpsObj?.documents) ? schoolOpsObj.documents.length : 0);

  const officialEduInfoObj =
    obj.officialEduInfo && typeof obj.officialEduInfo === 'object'
      ? (obj.officialEduInfo as Record<string, unknown>)
      : null;
  const officialEduInfo = Array.isArray(officialEduInfoObj?.items)
    ? officialEduInfoObj.items.length
    : 0;

  const totalItems =
    (hasSettings ? 1 : 0) +
    assets +
    accounts +
    students +
    teachers +
    letters +
    sppds +
    proposals +
    notulen +
    studentMutations +
    announcements +
    workLinks +
    attendanceSheets +
    agendas +
    notifications +
    kgb +
    dinasReports +
    finance +
    sarpras +
    schoolOps +
    officialEduInfo;

  return {
    hasSettings,
    assets,
    accounts,
    students,
    teachers,
    letters,
    sppds,
    proposals,
    notulen,
    studentMutations,
    announcements,
    workLinks,
    attendanceSheets,
    agendas,
    notifications,
    kgb,
    dinasReports,
    finance,
    sarpras,
    schoolOps,
    officialEduInfo,
    totalItems,
  };
}

export async function fetchBackupSnapshot(): Promise<
  ServerSyncSnapshot & { version?: number; exportedAt?: string }
> {
  const response = await apiFetch('/api/sync/snapshot', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<ServerSyncSnapshot & { version?: number; exportedAt?: string }>(
    response,
    'Gagal mengunduh cadangan data sekolah.'
  );
}

export async function downloadBackupSnapshotJson(): Promise<{
  filename: string;
  counts: BackupSummaryCounts;
}> {
  const snapshot = await fetchBackupSnapshot();
  const counts = countBackupRecords(snapshot);
  const today = new Date().toISOString().slice(0, 10);
  const safeSchool = String(snapshot.settings?.identity?.schoolName || 'sekolah')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const filename = `backup-${safeSchool || 'sekolah'}-${today}.json`;

  const jsonString = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

  return { filename, counts };
}

export function parseAndValidateBackupJson(rawText: string): {
  payload: ServerSyncSnapshot;
  counts: BackupSummaryCounts;
  exportedAt?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(
      'File bukan JSON backup yang valid. Pastikan Anda memilih file backup (.json) hasil export aplikasi.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Struktur file backup JSON tidak dikenali.');
  }

  const root = parsed as Record<string, unknown>;
  const exportedAt =
    typeof root.exportedAt === 'string' ? root.exportedAt : undefined;
  const candidate =
    root.snapshot && typeof root.snapshot === 'object' && !Array.isArray(root.snapshot)
      ? (root.snapshot as Record<string, unknown>)
      : root.data && typeof root.data === 'object' && !Array.isArray(root.data)
        ? (root.data as Record<string, unknown>)
        : root;

  const hasRecognizedKey = RECOGNIZED_BACKUP_KEYS.some((key) => key in candidate);
  if (!hasRecognizedKey) {
    throw new Error(
      'File JSON ini tidak berisi data administrasi sekolah (siswa, guru, pengaturan, surat, SPPD, atau akun).'
    );
  }

  const counts = countBackupRecords(candidate);
  return {
    payload: candidate as unknown as ServerSyncSnapshot,
    counts,
    exportedAt,
  };
}

export async function restoreBackupSnapshot(
  payload: unknown,
  extraHeaders?: Record<string, string>
): Promise<RestoreBackupResponse> {
  const response = await apiFetch('/api/sync/restore', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Content-Type': 'application/json',
      ...(extraHeaders || {}),
    }),
    body: JSON.stringify(payload),
  });
  return readJsonSafe<RestoreBackupResponse>(
    response,
    'Gagal memulihkan data dari file backup.'
  );
}


