import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { StaffRole } from '../src/types/auth.ts';
import type { StoredUserRecord } from './authStore.ts';
import type { ClassHomeroomAssignment } from '../src/types/attendance.ts';
import type { SchoolSettings } from '../src/types/settings.ts';
import type { StudentInputPayload, StudentRecord } from '../src/types/student.ts';
import type { TeacherInputPayload, TeacherRecord } from '../src/types/teacher.ts';
import type {
  DapodikBackupMeta,
  DapodikBridgeCredentials,
  DapodikCommitDatasetResult,
  DapodikCommitResult,
  DapodikConnectionMode,
  DapodikConnectionSaveInput,
  DapodikConnectionStatus,
  DapodikDatasetPreviewSummary,
  DapodikDatasetType,
  DapodikFieldChange,
  DapodikHistoryStatus,
  DapodikPreviewItem,
  DapodikPullHistoryItem,
  DapodikPullPreviewSession,
  DapodikTestConnectionResult,
} from '../src/types/dapodik.ts';

export class DapodikSyncError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const DAPODIK_OFFICIAL_ENDPOINTS: Record<DapodikDatasetType, string> = {
  SEKOLAH: '/WebService/getSekolah',
  ROMBEL: '/WebService/getRombonganBelajar',
  GTK: '/WebService/getGtk',
  PESERTA_DIDIK: '/WebService/getPesertaDidik',
  PENGGUNA: '/WebService/getPengguna',
};

export const DAPODIK_DATASET_LABELS: Record<DapodikDatasetType, string> = {
  SEKOLAH: 'Data Sekolah',
  ROMBEL: 'Data Rombongan Belajar',
  GTK: 'Data GTK',
  PESERTA_DIDIK: 'Data Peserta Didik',
  PENGGUNA: 'Data Pengguna',
};

const DATASET_COMMIT_ORDER: DapodikDatasetType[] = [
  'SEKOLAH',
  'ROMBEL',
  'GTK',
  'PESERTA_DIDIK',
  'PENGGUNA',
];

const SESSION_TTL_MS = 30 * 60 * 1000;
const DIRECT_FETCH_TIMEOUT_MS = 18_000;
const BRIDGE_JOB_TIMEOUT_MS = 30_000;
const BRIDGE_ONLINE_WINDOW_MS = 45_000;
const MAX_HISTORY_ITEMS = 200;
const MAX_BACKUPS = 20;

interface DapodikIdMap {
  school: Record<string, string>;
  rombels: Record<string, { rombelName: string; ptkId: string }>;
  teachers: Record<string, string>;
  students: Record<string, string>;
  users: Record<string, string>;
}

interface StoredDapodikConnection {
  connectionName: string;
  appServerIp: string;
  connectionMode: DapodikConnectionMode;
  useBridgeRelay: boolean;
  host: string;
  port: number;
  npsn: string;
  token: string;
  connected: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string;
  bridgeSecretHash: string;
  bridgeSecretPreview: string;
  bridgeLastSeenAt: string | null;
  bridgeVersion: string;
  updatedAt: string | null;
}

interface DapodikPersistedState {
  connection: StoredDapodikConnection;
  idMap: DapodikIdMap;
  history: DapodikPullHistoryItem[];
  backups: DapodikBackupMeta[];
}

interface StagedRawPayloads {
  school: NormalizedSchoolCandidate | null;
  rombels: NormalizedRombelCandidate[];
  teachers: NormalizedTeacherCandidate[];
  students: NormalizedStudentCandidate[];
  users: NormalizedUserCandidate[];
}

interface StagingSessionInternal {
  preview: DapodikPullPreviewSession;
  createdByUserId: string;
  createdAtMs: number;
  raw: StagedRawPayloads;
}

interface BridgeJobRequest {
  jobId: string;
  npsn: string;
  host: string;
  port: number;
  token: string;
  requests: Array<{
    dataset: DapodikDatasetType;
    endpointPath: string;
  }>;
}

interface PendingBridgeJob {
  job: BridgeJobRequest;
  createdAtMs: number;
  delivered: boolean;
  resolve: (results: Record<string, BridgeEndpointOutcome>) => void;
  reject: (err: Error) => void;
  timeoutId: NodeJS.Timeout;
}

interface BridgeEndpointOutcome {
  ok: boolean;
  statusCode: number;
  error?: string;
  rows?: unknown[];
}

interface NormalizedSchoolCandidate {
  externalId: string;
  npsn: string;
  schoolName: string;
  city: string;
  address: string;
  principalName: string;
}

interface NormalizedRombelCandidate {
  externalId: string;
  rombelName: string;
  levelLabel: string;
  jenisRombel: string;
  ptkId: string;
  teacherName: string;
  isExtracurricular: boolean;
}

interface NormalizedTeacherCandidate {
  externalId: string;
  matchedTeacherId: string | null;
  payload: Partial<TeacherInputPayload>;
}

interface NormalizedStudentCandidate {
  externalId: string;
  matchedStudentId: string | null;
  rombelId: string;
  payload: Partial<StudentInputPayload>;
}

interface NormalizedUserCandidate {
  externalId: string;
  matchedUserId: string | null;
  fullName: string;
  nip: string;
  username: string;
  email: string;
  role: StaffRole | 'SISWA';
  ptkId: string;
  pesertaDidikId: string;
  teacherRecordId: string | null;
  studentRecordId: string | null;
  assignedClass: string;
}

export interface DapodikSyncDependencies {
  readSettings: () => SchoolSettings;
  writeSettingsAtomic: (settings: SchoolSettings) => void;
  studentStore: {
    getAllRaw: () => StudentRecord[];
    restoreRawStudents: (records: unknown[]) => unknown;
    replaceFromBackupSnapshot: (records: unknown[]) => number;
    applyDapodikStudentSyncBatch: (
      items: Array<{
        externalId: string;
        targetStudentId: string | null;
        payload: Partial<StudentInputPayload>;
        academicYear?: string;
      }>
    ) => {
      insertedCount: number;
      updatedCount: number;
      unchangedCount: number;
      idMappings: Array<{ externalId: string; internalId: string }>;
      updatedStudentIds: string[];
      failures: Array<{ name: string; reason: string }>;
    };
  };
  teacherStore: {
    getAllRaw: () => TeacherRecord[];
    restoreRawTeachers: (records: unknown[]) => unknown;
    replaceFromBackupSnapshot: (records: unknown[]) => number;
    applyDapodikTeacherSyncBatch: (
      items: Array<{
        externalId: string;
        targetTeacherId: string | null;
        payload: Partial<TeacherInputPayload>;
      }>
    ) => {
      insertedCount: number;
      updatedCount: number;
      unchangedCount: number;
      idMappings: Array<{ externalId: string; internalId: string }>;
      failures: Array<{ name: string; reason: string }>;
    };
  };
  attendanceStore: {
    getAllRaw: () => {
      homerooms: Record<string, ClassHomeroomAssignment>;
      sheets: unknown[];
      ekskulSheets?: unknown[];
      audits?: unknown[];
    };
    restoreRawAttendance: (incoming: {
      homerooms?: Record<string, ClassHomeroomAssignment>;
      sheets?: unknown[];
      ekskulSheets?: unknown[];
      audits?: unknown[];
    }) => unknown;
    replaceFromBackupSnapshot: (incoming: {
      homerooms?: Record<string, ClassHomeroomAssignment>;
    }) => number;
    applyDapodikHomeroomSyncBatch: (
      items: Array<{
        rombel: string;
        teacherId: string | null;
        teacherName: string;
        teacherNip: string;
      }>
    ) => {
      insertedCount: number;
      updatedCount: number;
      unchangedCount: number;
    };
  };
  authStore: {
    exportRawUsers: () => StoredUserRecord[];
    restoreRawUsers: (records: unknown[]) => unknown;
    replaceFromBackupSnapshot: (records: unknown[]) => number;
    syncStudentAccountIdentity: (
      studentId: string,
      params: {
        fullName?: string;
        nisn?: string;
        nipd?: string;
        assignedClass?: string;
      }
    ) => void;
    applyDapodikUserSyncBatch: (
      items: Array<{
        externalId: string;
        targetUserId: string | null;
        fullName: string;
        nip: string;
        username: string;
        email: string;
        role: StaffRole | 'SISWA';
        teacherRecordId?: string | null;
        studentRecordId?: string | null;
        assignedClass?: string;
      }>
    ) => {
      insertedCount: number;
      updatedCount: number;
      unchangedCount: number;
      idMappings: Array<{ externalId: string; internalId: string }>;
      failures: Array<{ name: string; reason: string }>;
    };
  };
}

function cleanStr(val: unknown, maxLen = 250): string {
  return String(val ?? '')
    .replace(/\u0000/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function pickFirstStr(
  row: Record<string, unknown>,
  keys: string[],
  maxLen = 250
): string {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) {
      const val = cleanStr(row[key], maxLen);
      if (val && val !== '-' && val.toLowerCase() !== 'null') {
        return val;
      }
    }
  }
  return '';
}

function normalizeGender(val: unknown): string {
  const s = cleanStr(val, 20).toUpperCase();
  if (!s) return '';
  if (s === 'L' || s.startsWith('LAKI')) return 'L';
  if (s === 'P' || s.startsWith('PEREMPUAN')) return 'P';
  return s.slice(0, 4);
}

function normalizeIsoDate(val: unknown): string {
  const raw = cleanStr(val, 40);
  if (!raw) return '';
  const ymd = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return raw;
}

function normalizeRombelKey(value: string): string {
  return cleanStr(value, 80).toLowerCase().replace(/\s+/g, ' ');
}

function maskToken(token: string): string {
  const cleaned = token.trim();
  if (!cleaned) return '';
  if (cleaned.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(12, Math.max(4, cleaned.length - 4)))}${cleaned.slice(-4)}`;
}

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function sanitizeHostInput(rawHost: unknown): string {
  let raw = cleanStr(rawHost, 180);
  if (!raw) {
    throw new DapodikSyncError(400, 'Alamat IP / host komputer Dapodik wajib diisi.');
  }
  raw = raw.replace(/^https?:\/\//i, '');
  // Strip trailing slash only if user typed http://127.0.0.1/
  raw = raw.replace(/\/+$/, '');
  if (
    /[\s/?#@\\]/.test(raw) ||
    /[\u0000-\u001f]/.test(raw)
  ) {
    throw new DapodikSyncError(
      400,
      'Format alamat IP/host Dapodik tidak valid. Masukkan hanya IP atau nama host (misal: 127.0.0.1 atau 192.168.1.10).'
    );
  }
  // Handle accidental host:port entry cleanly if valid
  const colonParts = raw.split(':');
  if (colonParts.length === 2 && /^\d+$/.test(colonParts[1])) {
    raw = colonParts[0];
  } else if (colonParts.length > 2 && !raw.startsWith('[')) {
    throw new DapodikSyncError(400, 'Format host Dapodik tidak valid.');
  }
  if (!/^[a-zA-Z0-9.-]+$/.test(raw) && !/^\[[a-fA-F0-9:]+\]$/.test(raw)) {
    throw new DapodikSyncError(400, 'Karakter alamat IP/host Dapodik tidak diizinkan.');
  }
  return raw;
}

function sanitizePortInput(rawPort: unknown): number {
  const num = Number(rawPort ?? 5774);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new DapodikSyncError(400, 'Port Web Service Dapodik harus angka antara 1 sampai 65535 (standar 5774).');
  }
  return num;
}

function sanitizeNpsnInput(rawNpsn: unknown): string {
  const cleaned = cleanStr(rawNpsn, 24).replace(/\s+/g, '');
  if (!/^[a-zA-Z0-9]{6,20}$/.test(cleaned)) {
    throw new DapodikSyncError(400, 'NPSN sekolah wajib diisi (minimal 6–8 karakter angka/huruf tanpa spasi).');
  }
  return cleaned;
}

function buildDapodikOrigin(host: string, port: number): string {
  const protocol = port === 443 ? 'https' : 'http';
  if ((protocol === 'https' && port === 443) || (protocol === 'http' && port === 80)) {
    return `${protocol}://${host}`;
  }
  return `${protocol}://${host}:${port}`;
}

function buildOfficialDapodikPath(dataset: DapodikDatasetType, npsn: string): string {
  const basePath = DAPODIK_OFFICIAL_ENDPOINTS[dataset];
  return `${basePath}?npsn=${encodeURIComponent(npsn)}`;
}

function extractDapodikRows(payload: unknown): {
  ok: boolean;
  message?: string;
  rows: Record<string, unknown>[];
} {
  if (Array.isArray(payload)) {
    return {
      ok: true,
      rows: payload.filter(
        (r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object'
      ),
    };
  }
  if (!payload || typeof payload !== 'object') {
    return { ok: false, message: 'Respons Web Service Dapodik bukan format JSON objek.', rows: [] };
  }
  const obj = payload as Record<string, unknown>;
  if (obj.success === false) {
    return {
      ok: false,
      message: cleanStr(obj.message || obj.error || 'Dapodik menolak permintaan Web Service.', 240),
      rows: [],
    };
  }
  const rawRows = obj.rows ?? obj.data ?? obj.result;
  if (Array.isArray(rawRows)) {
    return {
      ok: true,
      rows: rawRows.filter(
        (r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object'
      ),
    };
  }
  if (rawRows && typeof rawRows === 'object') {
    return { ok: true, rows: [rawRows as Record<string, unknown>] };
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'sekolah_id') || Object.prototype.hasOwnProperty.call(obj, 'npsn')) {
    return { ok: true, rows: [obj] };
  }
  if (typeof obj.results === 'number' && obj.results === 0) {
    return { ok: true, rows: [] };
  }
  return {
    ok: false,
    message: cleanStr(obj.message || 'Struktur data Web Service Dapodik tidak dikenali.', 240),
    rows: [],
  };
}

function sanitizeConnectionMode(val: unknown): DapodikConnectionMode {
  if (val === 'RADMIN_VPN') return 'RADMIN_VPN';
  if (val === 'DIRECT') return 'DIRECT';
  return 'LOCAL_BRIDGE';
}

function isLikelyRadminVpnIp(host: string): boolean {
  return /^26\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host.trim());
}

function describeFetchError(
  err: unknown,
  host: string,
  port: number,
  mode: DapodikConnectionMode
): string {
  if (err instanceof DapodikSyncError) return err.message;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const code =
    (err as { cause?: { code?: string }; code?: string })?.cause?.code ||
    (err as { code?: string })?.code ||
    '';
  const radminHint =
    mode === 'RADMIN_VPN' || isLikelyRadminVpnIp(host)
      ? `IP Radmin VPN (${host}:${port}) tidak dapat dijangkau langsung dari server cloud karena server cloud tidak berada di dalam jaringan Radmin VPN. Untuk koneksi langsung seperti e-Rapor, jalankan aplikasi ini di PC/VPS yang login Radmin VPN, atau gunakan IP/domain publik yang diteruskan ke port ${port} komputer Dapodik.`
      : null;

  if (msg.includes('AbortError') || msg.toLowerCase().includes('aborted')) {
    return (
      radminHint ||
      `Koneksi ke ${host}:${port} timeout (${DIRECT_FETCH_TIMEOUT_MS / 1000} detik). Pastikan Dapodik terbuka dan dapat dijangkau.`
    );
  }
  if (code === 'ECONNREFUSED' || msg.includes('ECONNREFUSED')) {
    return (
      radminHint ||
      `Koneksi ditolak di ${host}:${port}. Pastikan aplikasi Dapodik aktif, port ${port} terbuka, dan IP tersebut dapat dijangkau dari server aplikasi.`
    );
  }
  if (code === 'ETIMEDOUT' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH') {
    return (
      radminHint ||
      `Komputer Dapodik (${host}:${port}) tidak dapat dijangkau dari server ini. Pastikan server aplikasi berada satu jaringan/Radmin VPN dengan Dapodik atau gunakan alamat publik ke port ${port}.`
    );
  }
  return msg || `Gagal terhubung ke Web Service Dapodik (${host}:${port}).`;
}

export function createDapodikSyncStore(
  storageDir: string,
  deps: DapodikSyncDependencies
) {
  const dataFile = path.resolve(storageDir, 'dapodik-sync.json');
  const backupsDir = path.resolve(storageDir, 'dapodik-backups');
  const stagingSessions = new Map<string, StagingSessionInternal>();
  const pendingBridgeJobs = new Map<string, PendingBridgeJob>();

  function ensureDirs(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }
  }

  function createEmptyState(): DapodikPersistedState {
    return {
      connection: {
        connectionName: 'Koneksi Dapodik',
        appServerIp: 'localhost',
        connectionMode: 'RADMIN_VPN',
        useBridgeRelay: false,
        host: '127.0.0.1',
        port: 5774,
        npsn: '',
        token: '',
        connected: false,
        lastTestedAt: null,
        lastTestOk: null,
        lastTestMessage: '',
        bridgeSecretHash: '',
        bridgeSecretPreview: '',
        bridgeLastSeenAt: null,
        bridgeVersion: '',
        updatedAt: null,
      },
      idMap: {
        school: {},
        rombels: {},
        teachers: {},
        students: {},
        users: {},
      },
      history: [],
      backups: [],
    };
  }

  function readState(): DapodikPersistedState {
    ensureDirs();
    if (!fs.existsSync(dataFile)) {
      return createEmptyState();
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DapodikPersistedState>;
      const def = createEmptyState();
      const conn = (parsed.connection || {}) as Partial<StoredDapodikConnection>;
      const map = (parsed.idMap || {}) as Partial<DapodikIdMap>;
      return {
        connection: {
          connectionName:
            typeof conn.connectionName === 'string' && conn.connectionName.trim()
              ? conn.connectionName.trim()
              : 'Koneksi Dapodik',
          appServerIp:
            typeof conn.appServerIp === 'string' && conn.appServerIp.trim()
              ? conn.appServerIp.trim()
              : 'localhost',
          connectionMode: sanitizeConnectionMode(conn.connectionMode),
          useBridgeRelay: Boolean(conn.useBridgeRelay),
          host: typeof conn.host === 'string' && conn.host ? conn.host : '127.0.0.1',
          port:
            typeof conn.port === 'number' && conn.port >= 1 && conn.port <= 65535
              ? conn.port
              : 5774,
          npsn: typeof conn.npsn === 'string' ? conn.npsn : '',
          token: typeof conn.token === 'string' ? conn.token : '',
          connected: Boolean(conn.connected),
          lastTestedAt: typeof conn.lastTestedAt === 'string' ? conn.lastTestedAt : null,
          lastTestOk: typeof conn.lastTestOk === 'boolean' ? conn.lastTestOk : null,
          lastTestMessage: typeof conn.lastTestMessage === 'string' ? conn.lastTestMessage : '',
          bridgeSecretHash: typeof conn.bridgeSecretHash === 'string' ? conn.bridgeSecretHash : '',
          bridgeSecretPreview:
            typeof conn.bridgeSecretPreview === 'string' ? conn.bridgeSecretPreview : '',
          bridgeLastSeenAt:
            typeof conn.bridgeLastSeenAt === 'string' ? conn.bridgeLastSeenAt : null,
          bridgeVersion: typeof conn.bridgeVersion === 'string' ? conn.bridgeVersion : '',
          updatedAt: typeof conn.updatedAt === 'string' ? conn.updatedAt : null,
        },
        idMap: {
          school:
            map.school && typeof map.school === 'object' ? { ...map.school } : def.idMap.school,
          rombels:
            map.rombels && typeof map.rombels === 'object' ? { ...map.rombels } : def.idMap.rombels,
          teachers:
            map.teachers && typeof map.teachers === 'object' ? { ...map.teachers } : def.idMap.teachers,
          students:
            map.students && typeof map.students === 'object' ? { ...map.students } : def.idMap.students,
          users:
            map.users && typeof map.users === 'object' ? { ...map.users } : def.idMap.users,
        },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ITEMS) : [],
        backups: Array.isArray(parsed.backups) ? parsed.backups.slice(0, MAX_BACKUPS) : [],
      };
    } catch {
      return createEmptyState();
    }
  }

  function writeStateAtomic(state: DapodikPersistedState): void {
    ensureDirs();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, dataFile);
    try {
      fs.chmodSync(dataFile, 0o600);
    } catch {
      // Ignore chmod issues on restricted filesystems
    }
  }

  function isBridgeOnline(conn: StoredDapodikConnection): boolean {
    if (!conn.bridgeLastSeenAt) return false;
    const seen = Date.parse(conn.bridgeLastSeenAt);
    return Number.isFinite(seen) && Date.now() - seen <= BRIDGE_ONLINE_WINDOW_MS;
  }

  function toPublicConnection(conn: StoredDapodikConnection): DapodikConnectionStatus {
    return {
      connectionName: conn.connectionName || 'Koneksi Dapodik',
      appServerIp: conn.appServerIp || 'localhost',
      connectionMode: conn.connectionMode,
      useBridgeRelay: Boolean(conn.useBridgeRelay),
      host: conn.host,
      port: conn.port,
      npsn: conn.npsn,
      hasToken: Boolean(conn.token),
      tokenMasked: maskToken(conn.token),
      connected: Boolean(conn.connected && conn.token && conn.npsn),
      lastTestedAt: conn.lastTestedAt,
      lastTestOk: conn.lastTestOk,
      lastTestMessage: conn.lastTestMessage,
      bridgeKeyConfigured: Boolean(conn.bridgeSecretHash),
      bridgeKeyPreview: conn.bridgeSecretPreview,
      bridgeOnline: isBridgeOnline(conn),
      bridgeLastSeenAt: conn.bridgeLastSeenAt,
      bridgeVersion: conn.bridgeVersion,
      updatedAt: conn.updatedAt,
    };
  }

  function getStatusPayload(): {
    connection: DapodikConnectionStatus;
    history: DapodikPullHistoryItem[];
    backups: DapodikBackupMeta[];
  } {
    const state = readState();
    return {
      connection: toPublicConnection(state.connection),
      history: state.history,
      backups: state.backups,
    };
  }

  function saveConnectionConfig(input: DapodikConnectionSaveInput): DapodikConnectionStatus {
    const state = readState();
    const host = sanitizeHostInput(input.host);
    const port = sanitizePortInput(input.port);
    const npsn = sanitizeNpsnInput(input.npsn);
    const connectionName =
      cleanStr(input.connectionName, 80) ||
      state.connection.connectionName ||
      'Koneksi Dapodik';
    const appServerIp =
      cleanStr(input.appServerIp, 120) ||
      state.connection.appServerIp ||
      'localhost';
    const mode = sanitizeConnectionMode(input.connectionMode);
    const useBridgeRelay =
      mode === 'LOCAL_BRIDGE'
        ? true
        : mode === 'RADMIN_VPN'
          ? Boolean(input.useBridgeRelay)
          : false;
    const nextToken =
      typeof input.token === 'string' && input.token.trim().length > 0
        ? input.token.trim().slice(0, 400)
        : state.connection.token;

    if (!nextToken) {
      throw new DapodikSyncError(400, 'Token Web Service Dapodik wajib diisi.');
    }

    const endpointChanged =
      state.connection.host !== host ||
      state.connection.port !== port ||
      state.connection.npsn !== npsn ||
      state.connection.connectionMode !== mode ||
      state.connection.useBridgeRelay !== useBridgeRelay ||
      nextToken !== state.connection.token;

    state.connection = {
      ...state.connection,
      connectionName,
      appServerIp,
      connectionMode: mode,
      useBridgeRelay,
      host,
      port,
      npsn,
      token: nextToken,
      connected: endpointChanged ? false : state.connection.connected,
      updatedAt: new Date().toISOString(),
    };

    writeStateAtomic(state);
    return toPublicConnection(state.connection);
  }

  function disconnectConnection(): DapodikConnectionStatus {
    const state = readState();
    state.connection = {
      ...state.connection,
      npsn: '',
      token: '',
      connected: false,
      lastTestedAt: new Date().toISOString(),
      lastTestOk: null,
      lastTestMessage: 'Koneksi Dapodik dihapus.',
      updatedAt: new Date().toISOString(),
    };
    writeStateAtomic(state);
    return toPublicConnection(state.connection);
  }

  function generateBridgeKey(appBaseUrl: string): {
    credentials: DapodikBridgeCredentials;
    scriptContent: string;
    connection: DapodikConnectionStatus;
  } {
    const state = readState();
    const rawKey = `dpb_${crypto.randomBytes(24).toString('hex')}`;
    const preview = `dpb_••••${rawKey.slice(-6)}`;
    state.connection = {
      ...state.connection,
      bridgeSecretHash: hashSecret(rawKey),
      bridgeSecretPreview: preview,
      updatedAt: new Date().toISOString(),
    };
    writeStateAtomic(state);

    const cleanBaseUrl = appBaseUrl.replace(/\/+$/, '');
    const credentials: DapodikBridgeCredentials = {
      bridgeKey: rawKey,
      bridgeKeyPreview: preview,
      appBaseUrl: cleanBaseUrl,
      host: state.connection.host,
      port: state.connection.port,
      npsn: state.connection.npsn,
    };

    return {
      credentials,
      scriptContent: buildBridgeScriptMjs(cleanBaseUrl, rawKey),
      connection: toPublicConnection(state.connection),
    };
  }

  function buildBridgeScriptMjs(appBaseUrl: string, bridgeKeyPlaceholder = ''): string {
    const escapedBase = JSON.stringify(appBaseUrl.replace(/\/+$/, ''));
    const escapedKey = JSON.stringify(
      bridgeKeyPlaceholder || 'TEMPEL_KUNCI_LOCAL_BRIDGE_DARI_HALAMAN_DAPODIK'
    );
    return `#!/usr/bin/env node
/**
 * Local Bridge Dapodik Web Service Agent
 * Berjalan di komputer yang terhubung ke jaringan lokal Dapodik (tanpa perlu buka port router).
 * Syarat: Node.js v18 atau lebih baru.
 * Cara menjalankan: node dapodik-bridge.mjs
 */

const APP_BASE_URL = (process.env.APP_BASE_URL || ${escapedBase}).replace(/\\/+$/, '');
const BRIDGE_KEY = process.env.DAPODIK_BRIDGE_KEY || ${escapedKey};
const BRIDGE_VERSION = '1.0.0';

const ALLOWED_ENDPOINTS = new Set([
  '/WebService/getSekolah',
  '/WebService/getRombonganBelajar',
  '/WebService/getGtk',
  '/WebService/getPesertaDidik',
  '/WebService/getPengguna',
]);

if (!APP_BASE_URL || !APP_BASE_URL.startsWith('http')) {
  console.error('ERROR: APP_BASE_URL tidak valid:', APP_BASE_URL);
  process.exit(1);
}
if (!BRIDGE_KEY || BRIDGE_KEY.includes('TEMPEL_KUNCI')) {
  console.error('ERROR: Kunci Local Bridge belum diisi. Buat kunci baru dari menu Tarik Data Dapodik.');
  process.exit(1);
}

function buildLocalEndpointUrl(host, port, endpointPath, npsn) {
  if (!ALLOWED_ENDPOINTS.has(endpointPath)) {
    throw new Error('Endpoint Web Service Dapodik tidak termasuk whitelist resmi: ' + endpointPath);
  }
  const cleanHost = String(host || '').trim();
  if (!cleanHost || /[\\s/?#@\\\\]/.test(cleanHost)) {
    throw new Error('Host lokal Dapodik tidak valid.');
  }
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1 || numPort > 65535) {
    throw new Error('Port lokal Dapodik tidak valid.');
  }
  const protocol = numPort === 443 ? 'https' : 'http';
  return \`\${protocol}://\${cleanHost}:\${numPort}\${endpointPath}?npsn=\${encodeURIComponent(String(npsn || '').trim())}\`;
}

async function fetchLocalDapodikEndpoint(host, port, npsn, token, endpointPath) {
  const url = buildLocalEndpointUrl(host, port, endpointPath, npsn);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: \`Bearer \${token}\`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const text = await resp.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      return {
        ok: false,
        statusCode: resp.status,
        error: \`Respons Dapodik (\${endpointPath}) bukan JSON valid (HTTP \${resp.status}).\`,
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        statusCode: resp.status,
        error: (json && (json.message || json.error)) || \`HTTP \${resp.status} dari Dapodik.\`,
      };
    }
    if (json && json.success === false) {
      return {
        ok: false,
        statusCode: resp.status,
        error: json.message || 'Token atau NPSN ditolak oleh Web Service Dapodik.',
      };
    }
    const rawRows = Array.isArray(json)
      ? json
      : Array.isArray(json?.rows)
        ? json.rows
        : json?.rows && typeof json.rows === 'object'
          ? [json.rows]
          : Array.isArray(json?.data)
            ? json.data
            : json && typeof json === 'object' && (json.sekolah_id || json.npsn)
              ? [json]
              : [];
    return {
      ok: true,
      statusCode: resp.status,
      rows: rawRows,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 0,
      error: err?.name === 'AbortError'
        ? \`Timeout saat mengakses \${host}:\${port}\${endpointPath}\`
        : \`Gagal terhubung ke Dapodik lokal (\${host}:\${port}): \${err?.message || err}\`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runLoop() {
  console.log(\`[Dapodik Local Bridge v\${BRIDGE_VERSION}] Terhubung ke \${APP_BASE_URL}\`);
  console.log('Menunggu perintah penarikan data dari aplikasi sekolah... (Tekan Ctrl+C untuk berhenti)');

  while (true) {
    try {
      const pollRes = await fetch(\`\${APP_BASE_URL}/api/dapodik/bridge/poll?v=\${encodeURIComponent(BRIDGE_VERSION)}\`, {
        method: 'GET',
        headers: {
          Authorization: \`Bearer \${BRIDGE_KEY}\`,
          Accept: 'application/json',
        },
      });

      if (pollRes.status === 401 || pollRes.status === 403) {
        console.error('[Bridge] Kunci bridge tidak valid atau sudah diganti. Hentikan proses.');
        await new Promise((r) => setTimeout(r, 8000));
        continue;
      }

      if (!pollRes.ok) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      const payload = await pollRes.json();
      const job = payload?.job;
      if (!job) {
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }

      console.log(\`[Bridge] Memproses permintaan \${job.jobId} (\${job.requests.map((r) => r.dataset).join(', ')})...\`);
      const results = {};
      for (const item of job.requests) {
        results[item.dataset] = await fetchLocalDapodikEndpoint(
          job.host,
          job.port,
          job.npsn,
          job.token,
          item.endpointPath
        );
      }

      const submitRes = await fetch(\`\${APP_BASE_URL}/api/dapodik/bridge/result\`, {
        method: 'POST',
        headers: {
          Authorization: \`Bearer \${BRIDGE_KEY}\`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobId: job.jobId,
          results,
        }),
      });

      if (!submitRes.ok) {
        console.error('[Bridge] Gagal mengirim hasil ke server aplikasi: HTTP', submitRes.status);
      } else {
        console.log(\`[Bridge] Hasil job \${job.jobId} selesai dikirim ke server.\`);
      }
    } catch (err) {
      console.error('[Bridge] Gangguan koneksi sementara:', err?.message || err);
      await new Promise((r) => setTimeout(r, 3500));
    }
  }
}

void runLoop();
`;
  }

  function verifyBridgeAuthorizationHeader(authHeader: string | undefined): void {
    const state = readState();
    const expectedHash = state.connection.bridgeSecretHash;
    if (!expectedHash) {
      throw new DapodikSyncError(401, 'Kunci Local Bridge belum dikonfigurasi.');
    }
    const raw = String(authHeader ?? '').trim();
    const token = raw.toLowerCase().startsWith('bearer ') ? raw.slice(7).trim() : '';
    if (!token) {
      throw new DapodikSyncError(401, 'Authorization Bearer bridge key wajib disertakan.');
    }
    const incomingHash = hashSecret(token);
    const a = Buffer.from(incomingHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new DapodikSyncError(401, 'Kunci Local Bridge tidak valid.');
    }
  }

  function pollBridgeJob(authHeader: string | undefined, bridgeVersion = ''): BridgeJobRequest | null {
    verifyBridgeAuthorizationHeader(authHeader);
    const state = readState();
    state.connection.bridgeLastSeenAt = new Date().toISOString();
    if (bridgeVersion) {
      state.connection.bridgeVersion = cleanStr(bridgeVersion, 32);
    }
    writeStateAtomic(state);

    for (const pending of pendingBridgeJobs.values()) {
      if (!pending.delivered) {
        pending.delivered = true;
        return pending.job;
      }
    }
    return null;
  }

  function submitBridgeJobResult(
    authHeader: string | undefined,
    jobId: string,
    results: Record<string, BridgeEndpointOutcome>
  ): void {
    verifyBridgeAuthorizationHeader(authHeader);
    const pending = pendingBridgeJobs.get(jobId);
    if (!pending) {
      throw new DapodikSyncError(404, 'Job Local Bridge sudah kadaluarsa atau tidak ditemukan.');
    }
    clearTimeout(pending.timeoutId);
    pendingBridgeJobs.delete(jobId);
    pending.resolve(results || {});
  }

  async function fetchDirectEndpoint(
    conn: StoredDapodikConnection,
    dataset: DapodikDatasetType
  ): Promise<BridgeEndpointOutcome> {
    const origin = buildDapodikOrigin(conn.host, conn.port);
    const fullPath = buildOfficialDapodikPath(dataset, conn.npsn);
    const url = `${origin}${fullPath}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DIRECT_FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${conn.token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      const rawText = await response.text();
      let parsed: unknown = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        return {
          ok: false,
          statusCode: response.status,
          error: `Respons Dapodik (${DAPODIK_OFFICIAL_ENDPOINTS[dataset]}) bukan JSON valid (HTTP ${response.status}).`,
        };
      }
      if (!response.ok) {
        const msg =
          parsed && typeof parsed === 'object'
            ? cleanStr(
                (parsed as Record<string, unknown>).message ||
                  (parsed as Record<string, unknown>).error,
                220
              )
            : '';
        return {
          ok: false,
          statusCode: response.status,
          error:
            msg ||
            (response.status === 401 || response.status === 403
              ? 'Token Web Service ditolak oleh Dapodik (401/403). Periksa kembali Token dan NPSN.'
              : `HTTP ${response.status} dari Web Service Dapodik.`),
        };
      }
      const extracted = extractDapodikRows(parsed);
      if (!extracted.ok) {
        return {
          ok: false,
          statusCode: response.status,
          error: extracted.message || 'Gagal membaca data dari Dapodik.',
        };
      }
      return {
        ok: true,
        statusCode: response.status,
        rows: extracted.rows,
      };
    } catch (err) {
      return {
        ok: false,
        statusCode: 0,
        error: describeFetchError(err, conn.host, conn.port, conn.connectionMode),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function executeDatasetPull(
    conn: StoredDapodikConnection,
    datasets: DapodikDatasetType[]
  ): Promise<Record<DapodikDatasetType, BridgeEndpointOutcome>> {
    if (!conn.npsn || !conn.token) {
      throw new DapodikSyncError(
        400,
        'Pengaturan koneksi Dapodik belum lengkap (NPSN dan Token wajib disimpan).'
      );
    }

    const uniqueDatasets = Array.from(new Set(datasets));
    const shouldUseBridge =
      conn.connectionMode === 'LOCAL_BRIDGE' ||
      (conn.connectionMode === 'RADMIN_VPN' && conn.useBridgeRelay);

    if (!shouldUseBridge) {
      const out = {} as Record<DapodikDatasetType, BridgeEndpointOutcome>;
      for (const ds of uniqueDatasets) {
        out[ds] = await fetchDirectEndpoint(conn, ds);
      }
      return out;
    }

    if (!conn.bridgeSecretHash) {
      throw new DapodikSyncError(
        400,
        conn.connectionMode === 'RADMIN_VPN'
          ? 'Relay PC Radmin VPN diaktifkan, tetapi Kunci Bridge belum dibuat. Klik "Buat Kunci & Unduh dapodik-bridge.mjs" lalu jalankan di PC yang login Radmin VPN.'
          : 'Mode Local Bridge dipilih, tetapi Kunci Bridge belum dibuat. Klik "Buat Kunci & Unduh dapodik-bridge.mjs" lalu jalankan agen bridge di komputer Dapodik.'
      );
    }

    if (!isBridgeOnline(conn)) {
      throw new DapodikSyncError(
        503,
        conn.connectionMode === 'RADMIN_VPN'
          ? 'Agen Relay PC Radmin VPN belum aktif (offline). Jalankan "node dapodik-bridge.mjs" di salah satu PC/laptop yang bergabung di jaringan Radmin VPN.'
          : 'Agen Local Bridge belum terhubung (offline). Jalankan perintah "node dapodik-bridge.mjs" pada komputer yang mengakses Dapodik.'
      );
    }

    const jobId = crypto.randomUUID();
    const bridgeResult = await new Promise<Record<string, BridgeEndpointOutcome>>(
      (resolve, reject) => {
        const timeoutId = setTimeout(() => {
          pendingBridgeJobs.delete(jobId);
          reject(
            new DapodikSyncError(
              504,
              'Local Bridge tidak merespons tepat waktu. Pastikan agen "node dapodik-bridge.mjs" aktif di komputer Dapodik.'
            )
          );
        }, BRIDGE_JOB_TIMEOUT_MS);

        pendingBridgeJobs.set(jobId, {
          job: {
            jobId,
            npsn: conn.npsn,
            host: conn.host,
            port: conn.port,
            token: conn.token,
            requests: uniqueDatasets.map((dataset) => ({
              dataset,
              endpointPath: DAPODIK_OFFICIAL_ENDPOINTS[dataset],
            })),
          },
          createdAtMs: Date.now(),
          delivered: false,
          resolve,
          reject,
          timeoutId,
        });
      }
    );

    const out = {} as Record<DapodikDatasetType, BridgeEndpointOutcome>;
    for (const ds of uniqueDatasets) {
      out[ds] = bridgeResult[ds] || {
        ok: false,
        statusCode: 0,
        error: 'Local Bridge tidak mengembalikan hasil untuk dataset ini.',
      };
    }
    return out;
  }

  async function testConnection(): Promise<DapodikTestConnectionResult> {
    const state = readState();
    const conn = state.connection;
    const testedAt = new Date().toISOString();
    const endpointUsed = buildOfficialDapodikPath('SEKOLAH', conn.npsn || '');

    let outcome: BridgeEndpointOutcome;
    try {
      const results = await executeDatasetPull(conn, ['SEKOLAH']);
      outcome = results.SEKOLAH;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menguji koneksi Dapodik.';
      state.connection = {
        ...state.connection,
        connected: false,
        lastTestedAt: testedAt,
        lastTestOk: false,
        lastTestMessage: errMsg,
      };
      writeStateAtomic(state);
      return {
        ok: false,
        message: errMsg,
        testedAt,
        endpointUsed,
        via: conn.connectionMode,
        connection: toPublicConnection(state.connection),
      };
    }

    if (!outcome.ok) {
      const errMsg = outcome.error || 'Web Service Dapodik tidak dapat diakses.';
      state.connection = {
        ...state.connection,
        connected: false,
        lastTestedAt: testedAt,
        lastTestOk: false,
        lastTestMessage: errMsg,
      };
      writeStateAtomic(state);
      return {
        ok: false,
        message: errMsg,
        testedAt,
        endpointUsed,
        via: conn.connectionMode,
        connection: toPublicConnection(state.connection),
      };
    }

    const firstRow =
      Array.isArray(outcome.rows) &&
      outcome.rows.length > 0 &&
      outcome.rows[0] &&
      typeof outcome.rows[0] === 'object'
        ? (outcome.rows[0] as Record<string, unknown>)
        : null;
    const schoolName = firstRow
      ? pickFirstStr(firstRow, ['nama', 'nama_sekolah', 'school_name'], 180)
      : '';
    const schoolNpsn = firstRow
      ? pickFirstStr(firstRow, ['npsn'], 24) || conn.npsn
      : conn.npsn;

    if (firstRow && schoolNpsn && conn.npsn && schoolNpsn !== conn.npsn) {
      const mismatchMsg = `NPSN respons Dapodik (${schoolNpsn}) berbeda dengan NPSN yang dimasukkan (${conn.npsn}).`;
      state.connection = {
        ...state.connection,
        connected: false,
        lastTestedAt: testedAt,
        lastTestOk: false,
        lastTestMessage: mismatchMsg,
      };
      writeStateAtomic(state);
      return {
        ok: false,
        message: mismatchMsg,
        testedAt,
        schoolName,
        npsn: schoolNpsn,
        endpointUsed,
        via: conn.connectionMode,
        connection: toPublicConnection(state.connection),
      };
    }

    const successMsg = schoolName
      ? `Terhubung ke Web Service Dapodik (${schoolName} — NPSN ${schoolNpsn}).`
      : `Terhubung ke Web Service Dapodik (${conn.host}:${conn.port}).`;

    state.connection = {
      ...state.connection,
      connected: true,
      lastTestedAt: testedAt,
      lastTestOk: true,
      lastTestMessage: successMsg,
      updatedAt: testedAt,
    };
    writeStateAtomic(state);

    return {
      ok: true,
      message: successMsg,
      testedAt,
      schoolName: schoolName || undefined,
      npsn: schoolNpsn || undefined,
      endpointUsed,
      via: conn.connectionMode,
      connection: toPublicConnection(state.connection),
    };
  }

  function normalizeSchoolRow(raw: Record<string, unknown>): NormalizedSchoolCandidate {
    const externalId = pickFirstStr(raw, ['sekolah_id', 'id', 'npsn'], 120) || 'school';
    const npsn = pickFirstStr(raw, ['npsn'], 24);
    const schoolName = pickFirstStr(raw, ['nama', 'nama_sekolah'], 180);
    const city = pickFirstStr(
      raw,
      ['kabupaten_kota', 'kab_kota', 'kabupaten', 'kota'],
      120
    );
    const jalan = pickFirstStr(raw, ['alamat_jalan', 'alamat'], 220);
    const desa = pickFirstStr(raw, ['desa_kelurahan', 'kelurahan'], 80);
    const kec = pickFirstStr(raw, ['kecamatan'], 80);
    const kodePos = pickFirstStr(raw, ['kode_pos'], 16);
    const addressParts = [jalan, desa ? `Kel. ${desa}` : '', kec ? `Kec. ${kec}` : '', kodePos]
      .filter(Boolean);
    const address = addressParts.length > 0 ? addressParts.join(', ').slice(0, 280) : '';
    const principalName = pickFirstStr(
      raw,
      ['kepala_sekolah', 'nama_kepala_sekolah', 'kepsek'],
      150
    );
    return {
      externalId,
      npsn,
      schoolName,
      city,
      address,
      principalName,
    };
  }

  function normalizeRombelRow(raw: Record<string, unknown>): NormalizedRombelCandidate {
    const externalId = pickFirstStr(raw, ['rombongan_belajar_id', 'id'], 120);
    const rombelName = pickFirstStr(raw, ['nama', 'nama_rombel'], 80);
    const levelLabel = pickFirstStr(
      raw,
      ['tingkat_pendidikan_id_str', 'tingkat_pendidikan_id', 'tingkat'],
      40
    );
    const jenisRombel = pickFirstStr(
      raw,
      ['jenis_rombel_str', 'jenis_rombel'],
      60
    );
    const ptkId = pickFirstStr(raw, ['ptk_id', 'wali_kelas_id'], 120);
    const teacherName = pickFirstStr(
      raw,
      ['ptk_id_str', 'nama_wali_kelas', 'wali_kelas', 'nama_ptk'],
      160
    );
    const lowerJenis = jenisRombel.toLowerCase();
    const isExtracurricular =
      lowerJenis.includes('ekstra') || jenisRombel === '51';
    return {
      externalId: externalId || rombelName,
      rombelName,
      levelLabel,
      jenisRombel,
      ptkId,
      teacherName,
      isExtracurricular,
    };
  }

  function normalizeTeacherRow(raw: Record<string, unknown>): NormalizedTeacherCandidate {
    const externalId = pickFirstStr(raw, ['ptk_id', 'ptk_terdaftar_id', 'id'], 120);
    const payload: Partial<TeacherInputPayload> = {
      nama: pickFirstStr(raw, ['nama', 'nama_ptk'], 180),
      nuptk: pickFirstStr(raw, ['nuptk'], 40).replace(/\s+/g, ''),
      jk: normalizeGender(raw.jenis_kelamin ?? raw.jk),
      tempatLahir: pickFirstStr(raw, ['tempat_lahir'], 100),
      tanggalLahir: normalizeIsoDate(raw.tanggal_lahir),
      nip: pickFirstStr(raw, ['nip'], 40).replace(/\s+/g, ''),
      statusKepegawaian: pickFirstStr(
        raw,
        ['status_kepegawaian_id_str', 'status_kepegawaian'],
        100
      ),
      jenisPtk: pickFirstStr(raw, ['jenis_ptk_id_str', 'jenis_ptk'], 100),
      agama: pickFirstStr(raw, ['agama_id_str', 'agama'], 50),
      alamatJalan: pickFirstStr(raw, ['alamat_jalan', 'alamat'], 220),
      rt: pickFirstStr(raw, ['rt'], 12),
      rw: pickFirstStr(raw, ['rw'], 12),
      namaDusun: pickFirstStr(raw, ['nama_dusun', 'dusun'], 100),
      desaKelurahan: pickFirstStr(raw, ['desa_kelurahan', 'kelurahan'], 100),
      kecamatan: pickFirstStr(raw, ['kecamatan'], 100),
      kodePos: pickFirstStr(raw, ['kode_pos'], 16),
      telepon: pickFirstStr(raw, ['no_telepon_rumah', 'telepon'], 40),
      hp: pickFirstStr(raw, ['no_hp', 'hp'], 40),
      email: pickFirstStr(raw, ['email'], 150),
      tugasTambahan: pickFirstStr(
        raw,
        ['tugas_tambahan', 'jabatan_ptk_id_str'],
        120
      ),
      skCpns: pickFirstStr(raw, ['sk_cpns'], 100),
      tanggalCpns: normalizeIsoDate(raw.tanggal_cpns),
      skPengangkatan: pickFirstStr(raw, ['sk_pengangkatan'], 100),
      tmtPengangkatan: normalizeIsoDate(raw.tmt_pengangkatan),
      lembagaPengangkatan: pickFirstStr(
        raw,
        ['lembaga_pengangkatan_id_str', 'lembaga_pengangkatan'],
        120
      ),
      pangkatGolongan: pickFirstStr(
        raw,
        ['pangkat_golongan_terakhir', 'pangkat_golongan'],
        60
      ),
      sumberGaji: pickFirstStr(raw, ['sumber_gaji_id_str', 'sumber_gaji'], 80),
      tmtPns: normalizeIsoDate(raw.tmt_pns),
      namaIbuKandung: pickFirstStr(raw, ['nama_ibu_kandung'], 150),
      statusPerkawinan: pickFirstStr(raw, ['status_perkawinan'], 40),
      namaSuamiIstri: pickFirstStr(raw, ['nama_suami_istri'], 150),
      nipSuamiIstri: pickFirstStr(raw, ['nip_suami_istri'], 40),
      pekerjaanSuamiIstri: pickFirstStr(
        raw,
        ['pekerjaan_suami_istri', 'pekerjaan_id_str'],
        100
      ),
      npwp: pickFirstStr(raw, ['npwp'], 40),
      namaWajibPajak: pickFirstStr(raw, ['nama_wajib_pajak'], 150),
      kewarganegaraan: pickFirstStr(raw, ['kewarganegaraan'], 60),
      nik: pickFirstStr(raw, ['nik'], 40).replace(/\s+/g, ''),
      noKk: pickFirstStr(raw, ['no_kk'], 40).replace(/\s+/g, ''),
      karpeg: pickFirstStr(raw, ['karpeg'], 60),
      karisKarsu: pickFirstStr(raw, ['karis_karsu'], 60),
      lintang: pickFirstStr(raw, ['lintang'], 40),
      bujur: pickFirstStr(raw, ['bujur'], 40),
      nuks: pickFirstStr(raw, ['nuks'], 60),
      pendidikanTerakhir: pickFirstStr(raw, ['pendidikan_terakhir'], 120),
    };
    return {
      externalId: externalId || payload.nip || payload.nuptk || payload.nama || 'gtk',
      matchedTeacherId: null,
      payload,
    };
  }

  function normalizeStudentRow(
    raw: Record<string, unknown>,
    rombelById: Map<string, string>
  ): NormalizedStudentCandidate {
    const externalId = pickFirstStr(raw, ['peserta_didik_id', 'id'], 120);
    const rombelId = pickFirstStr(raw, ['rombongan_belajar_id'], 120);
    const directRombel = pickFirstStr(
      raw,
      ['nama_rombel', 'rombongan_belajar_id_str', 'rombel_saat_ini', 'rombel'],
      80
    );
    const rombelSaatIni = directRombel || (rombelId ? rombelById.get(rombelId) || '' : '');

    const payload: Partial<StudentInputPayload> = {
      nama: pickFirstStr(raw, ['nama', 'nama_siswa'], 180),
      nipd: pickFirstStr(raw, ['nipd', 'nis'], 40).replace(/\s+/g, ''),
      jk: normalizeGender(raw.jenis_kelamin ?? raw.jk),
      nisn: pickFirstStr(raw, ['nisn'], 40).replace(/\s+/g, ''),
      tempatLahir: pickFirstStr(raw, ['tempat_lahir'], 100),
      tanggalLahir: normalizeIsoDate(raw.tanggal_lahir),
      nik: pickFirstStr(raw, ['nik'], 40).replace(/\s+/g, ''),
      agama: pickFirstStr(raw, ['agama_id_str', 'agama'], 50),
      noRegistrasiAktaLahir: pickFirstStr(
        raw,
        ['no_registrasi_akta_lahir', 'reg_akta_lahir'],
        80
      ),
      noKk: pickFirstStr(raw, ['no_kk'], 40).replace(/\s+/g, ''),
      kebutuhanKhusus: pickFirstStr(
        raw,
        ['kebutuhan_khusus_id_str', 'kebutuhan_khusus'],
        100
      ),
      anakKeBerapa: pickFirstStr(raw, ['anak_keberapa'], 16),
      jmlSaudaraKandung: pickFirstStr(raw, ['jumlah_saudara_kandung'], 16),
      alamat: pickFirstStr(raw, ['alamat_jalan', 'alamat'], 220),
      rt: pickFirstStr(raw, ['rt'], 12),
      rw: pickFirstStr(raw, ['rw'], 12),
      dusun: pickFirstStr(raw, ['nama_dusun', 'dusun'], 100),
      kelurahan: pickFirstStr(raw, ['desa_kelurahan', 'kelurahan'], 100),
      kecamatan: pickFirstStr(raw, ['kecamatan'], 100),
      kodePos: pickFirstStr(raw, ['kode_pos'], 16),
      jenisTinggal: pickFirstStr(raw, ['jenis_tinggal_id_str', 'jenis_tinggal'], 80),
      alatTransportasi: pickFirstStr(
        raw,
        ['alat_transportasi_id_str', 'alat_transportasi'],
        80
      ),
      telepon: pickFirstStr(raw, ['no_telepon_rumah', 'telepon_rumah', 'telepon'], 40),
      hp: pickFirstStr(raw, ['no_hp', 'nomor_telepon_seluler', 'hp'], 40),
      email: pickFirstStr(raw, ['email'], 150),
      lintang: pickFirstStr(raw, ['lintang'], 40),
      bujur: pickFirstStr(raw, ['bujur'], 40),
      jarakRumahKeSekolahKm: pickFirstStr(raw, ['jarak_rumah_ke_sekolah'], 30),
      ayah: {
        nama: pickFirstStr(raw, ['nama_ayah'], 150),
        tahunLahir: pickFirstStr(raw, ['tahun_lahir_ayah'], 16),
        jenjangPendidikan: pickFirstStr(raw, ['pendidikan_ayah_id_str'], 80),
        pekerjaan: pickFirstStr(raw, ['pekerjaan_ayah_id_str'], 100),
        penghasilan: pickFirstStr(raw, ['penghasilan_ayah_id_str'], 100),
        nik: pickFirstStr(raw, ['nik_ayah'], 40).replace(/\s+/g, ''),
      },
      ibu: {
        nama: pickFirstStr(raw, ['nama_ibu'], 150),
        tahunLahir: pickFirstStr(raw, ['tahun_lahir_ibu'], 16),
        jenjangPendidikan: pickFirstStr(raw, ['pendidikan_ibu_id_str'], 80),
        pekerjaan: pickFirstStr(raw, ['pekerjaan_ibu_id_str'], 100),
        penghasilan: pickFirstStr(raw, ['penghasilan_ibu_id_str'], 100),
        nik: pickFirstStr(raw, ['nik_ibu'], 40).replace(/\s+/g, ''),
      },
      wali: {
        nama: pickFirstStr(raw, ['nama_wali'], 150),
        tahunLahir: pickFirstStr(raw, ['tahun_lahir_wali'], 16),
        jenjangPendidikan: pickFirstStr(raw, ['pendidikan_wali_id_str'], 80),
        pekerjaan: pickFirstStr(raw, ['pekerjaan_wali_id_str'], 100),
        penghasilan: pickFirstStr(raw, ['penghasilan_wali_id_str'], 100),
        nik: pickFirstStr(raw, ['nik_wali'], 40).replace(/\s+/g, ''),
      },
      rombelSaatIni,
      sekolahAsal: pickFirstStr(raw, ['sekolah_asal'], 150),
      skhun: pickFirstStr(raw, ['skhun'], 80),
      noPesertaUjianNasional: pickFirstStr(raw, ['no_peserta_ujian'], 80),
      noSeriIjazah: pickFirstStr(raw, ['no_seri_ijazah'], 80),
      penerimaKps: pickFirstStr(raw, ['penerima_kps'], 20),
      noKps: pickFirstStr(raw, ['no_kps'], 60),
      penerimaKip: pickFirstStr(raw, ['penerima_kip'], 20),
      nomorKip: pickFirstStr(raw, ['nomor_kip', 'no_kip'], 60),
      namaDiKip: pickFirstStr(raw, ['nama_di_kip'], 150),
      nomorKks: pickFirstStr(raw, ['no_kks', 'nomor_kks'], 60),
      bank: pickFirstStr(raw, ['bank'], 80),
      nomorRekeningBank: pickFirstStr(raw, ['nomor_rekening_bank'], 60),
      rekeningAtasNama: pickFirstStr(raw, ['rekening_atas_nama'], 150),
      layakPip: pickFirstStr(raw, ['layak_pip'], 20),
      alasanLayakPip: pickFirstStr(raw, ['alasan_layak_pip'], 180),
      beratBadan: pickFirstStr(raw, ['berat_badan'], 20),
      tinggiBadan: pickFirstStr(raw, ['tinggi_badan'], 20),
      lingkarKepala: pickFirstStr(raw, ['lingkar_kepala'], 20),
    };

    return {
      externalId: externalId || payload.nisn || payload.nipd || payload.nama || 'siswa',
      matchedStudentId: null,
      rombelId,
      payload,
    };
  }

  function mapDapodikUserRole(
    peranStr: string,
    hasStudentId: boolean
  ): StaffRole | 'SISWA' {
    const lower = peranStr.toLowerCase();
    if (hasStudentId || lower.includes('siswa') || lower.includes('peserta didik')) {
      return 'SISWA';
    }
    if (lower.includes('kepala sekolah') || lower.includes('kepsek')) {
      return 'KEPALA_SEKOLAH';
    }
    if (
      lower.includes('tata usaha') ||
      lower.includes('tenaga kependidikan') ||
      lower.includes('tendik')
    ) {
      return 'TATA_USAHA';
    }
    return 'GURU';
  }

  function normalizeUserRow(raw: Record<string, unknown>): NormalizedUserCandidate {
    const externalId = pickFirstStr(raw, ['pengguna_id', 'user_id', 'id'], 120);
    const fullName = pickFirstStr(raw, ['nama', 'nama_pengguna'], 150);
    const username = pickFirstStr(raw, ['username', 'email'], 60);
    const email = pickFirstStr(raw, ['email'], 150);
    const nip = pickFirstStr(raw, ['nip'], 40).replace(/\s+/g, '');
    const peranStr = pickFirstStr(raw, ['peran_id_str', 'peran', 'role'], 80);
    const ptkId = pickFirstStr(raw, ['ptk_id'], 120);
    const pesertaDidikId = pickFirstStr(raw, ['peserta_didik_id'], 120);

    return {
      externalId: externalId || username || email || fullName || 'pengguna',
      matchedUserId: null,
      fullName,
      nip,
      username,
      email,
      role: mapDapodikUserRole(peranStr, Boolean(pesertaDidikId)),
      ptkId,
      pesertaDidikId,
      teacherRecordId: null,
      studentRecordId: null,
      assignedClass: '',
    };
  }

  function cleanupExpiredSessions(): void {
    const now = Date.now();
    for (const [id, s] of stagingSessions.entries()) {
      if (now - s.createdAtMs > SESSION_TTL_MS) {
        stagingSessions.delete(id);
      }
    }
  }

  function compareFieldChanges(
    pairs: Array<{
      field: string;
      label: string;
      existing: string;
      incoming: string;
    }>
  ): DapodikFieldChange[] {
    const changes: DapodikFieldChange[] = [];
    for (const p of pairs) {
      const inc = cleanStr(p.incoming, 240);
      const cur = cleanStr(p.existing, 240);
      if (inc && inc !== cur) {
        changes.push({
          field: p.field,
          label: p.label,
          oldValue: cur || '(kosong)',
          newValue: inc,
        });
      }
    }
    return changes;
  }

  async function pullAndStagePreview(
    datasets: DapodikDatasetType[],
    userId: string
  ): Promise<DapodikPullPreviewSession> {
    cleanupExpiredSessions();
    const state = readState();
    const requestedDatasets = Array.from(
      new Set(
        datasets.filter((d): d is DapodikDatasetType =>
          DATASET_COMMIT_ORDER.includes(d)
        )
      )
    );
    if (requestedDatasets.length === 0) {
      throw new DapodikSyncError(400, 'Pilih minimal satu jenis data Dapodik untuk ditarik.');
    }

    const pullOrder = DATASET_COMMIT_ORDER.filter((d) =>
      requestedDatasets.includes(d)
    );
    const outcomes = await executeDatasetPull(state.connection, pullOrder);

    const existingSettings = deps.readSettings();
    const existingHomerooms = deps.attendanceStore.getAllRaw().homerooms || {};
    const existingTeachers = deps.teacherStore.getAllRaw();
    const existingStudents = deps.studentStore.getAllRaw();
    const existingUsers = deps.authStore.exportRawUsers();

    // Build rombel map combining persistent idMap + freshly pulled rombels
    const rombelNameByExternalId = new Map<string, string>();
    for (const [extId, info] of Object.entries(state.idMap.rombels || {})) {
      if (info?.rombelName) rombelNameByExternalId.set(extId, info.rombelName);
    }

    let schoolCandidate: NormalizedSchoolCandidate | null = null;
    const rombelCandidates: NormalizedRombelCandidate[] = [];
    const teacherCandidates: NormalizedTeacherCandidate[] = [];
    const studentCandidates: NormalizedStudentCandidate[] = [];
    const userCandidates: NormalizedUserCandidate[] = [];

    const datasetSummaries: DapodikDatasetPreviewSummary[] = [];

    const asRecord = (val: unknown): Record<string, unknown> | null =>
      val && typeof val === 'object' && !Array.isArray(val)
        ? (val as Record<string, unknown>)
        : null;

    // 1. Parse ROMBEL first so students pulled in the same batch get rombel names
    if (outcomes.ROMBEL?.ok && Array.isArray(outcomes.ROMBEL.rows)) {
      for (const rawRow of outcomes.ROMBEL.rows) {
        const rec = asRecord(rawRow);
        if (!rec) continue;
        const candidate = normalizeRombelRow(rec);
        if (candidate.externalId && candidate.rombelName) {
          rombelNameByExternalId.set(candidate.externalId, candidate.rombelName);
        }
        rombelCandidates.push(candidate);
      }
    }

    // 2. Parse SEKOLAH
    if (outcomes.SEKOLAH?.ok && Array.isArray(outcomes.SEKOLAH.rows) && outcomes.SEKOLAH.rows.length > 0) {
      const rec = asRecord(outcomes.SEKOLAH.rows[0]);
      if (rec) {
        schoolCandidate = normalizeSchoolRow(rec);
      }
    }

    // 3. Parse GTK
    if (outcomes.GTK?.ok && Array.isArray(outcomes.GTK.rows)) {
      for (const rawRow of outcomes.GTK.rows) {
        const rec = asRecord(rawRow);
        if (rec) {
          teacherCandidates.push(normalizeTeacherRow(rec));
        }
      }
    }

    // 4. Parse PESERTA_DIDIK
    if (outcomes.PESERTA_DIDIK?.ok && Array.isArray(outcomes.PESERTA_DIDIK.rows)) {
      for (const rawRow of outcomes.PESERTA_DIDIK.rows) {
        const rec = asRecord(rawRow);
        if (rec) {
          studentCandidates.push(normalizeStudentRow(rec, rombelNameByExternalId));
        }
      }
    }

    // 5. Parse PENGGUNA
    if (outcomes.PENGGUNA?.ok && Array.isArray(outcomes.PENGGUNA.rows)) {
      for (const rawRow of outcomes.PENGGUNA.rows) {
        const rec = asRecord(rawRow);
        if (rec) {
          userCandidates.push(normalizeUserRow(rec));
        }
      }
    }

    // Build lookup indexes for preview matching
    const teacherById = new Map(existingTeachers.map((t) => [t.id, t]));
    const teacherByNip = new Map<string, TeacherRecord>();
    const teacherByNuptk = new Map<string, TeacherRecord>();
    for (const t of existingTeachers) {
      if (t.nip.trim()) teacherByNip.set(t.nip.trim(), t);
      if (t.nuptk.trim()) teacherByNuptk.set(t.nuptk.trim(), t);
    }

    const studentById = new Map(existingStudents.map((s) => [s.id, s]));
    const studentByNisn = new Map<string, StudentRecord>();
    const studentByNipd = new Map<string, StudentRecord[]>();
    for (const s of existingStudents) {
      if (s.nisn.trim()) studentByNisn.set(s.nisn.trim(), s);
      if (s.nipd.trim()) {
        const key = s.nipd.trim();
        const arr = studentByNipd.get(key) || [];
        arr.push(s);
        studentByNipd.set(key, arr);
      }
    }

    const userById = new Map(existingUsers.map((u) => [u.id, u]));
    const userByUsername = new Map(
      existingUsers.map((u) => [u.username.trim().toLowerCase(), u])
    );
    const userByEmail = new Map(
      existingUsers
        .filter((u) => u.email.trim())
        .map((u) => [u.email.trim().toLowerCase(), u])
    );

    // Map newly pulled teachers by ptk_id to help preview homeroom/user links
    const pulledTeacherNameByPtkId = new Map<string, string>();
    for (const t of teacherCandidates) {
      if (t.externalId && t.payload.nama) {
        pulledTeacherNameByPtkId.set(t.externalId, t.payload.nama);
      }
    }

    // Build dataset summaries in requested order
    for (const ds of pullOrder) {
      const outcome = outcomes[ds];
      if (!outcome?.ok) {
        datasetSummaries.push({
          dataset: ds,
          label: DAPODIK_DATASET_LABELS[ds],
          endpoint: buildOfficialDapodikPath(ds, state.connection.npsn),
          ok: false,
          errorMessage: outcome?.error || 'Gagal menarik data dari Web Service Dapodik.',
          totalFound: 0,
          newCount: 0,
          changedCount: 0,
          unchangedCount: 0,
          failedCount: 0,
          items: [],
        });
        continue;
      }

      const items: DapodikPreviewItem[] = [];

      if (ds === 'SEKOLAH') {
        if (schoolCandidate) {
          const changes = compareFieldChanges([
            {
              field: 'schoolName',
              label: 'Nama Sekolah',
              existing: existingSettings.identity.schoolName,
              incoming: schoolCandidate.schoolName,
            },
            {
              field: 'city',
              label: 'Kabupaten / Kota',
              existing: existingSettings.identity.city,
              incoming: schoolCandidate.city,
            },
            {
              field: 'address',
              label: 'Alamat Sekolah',
              existing: existingSettings.identity.address,
              incoming: schoolCandidate.address,
            },
            {
              field: 'principalName',
              label: 'Kepala Sekolah',
              existing: existingSettings.principal.name,
              incoming: schoolCandidate.principalName,
            },
          ]);
          const isNew =
            !existingSettings.identity.schoolName.trim() &&
            Boolean(schoolCandidate.schoolName);
          items.push({
            key: `SEKOLAH:${schoolCandidate.externalId}`,
            dataset: 'SEKOLAH',
            externalId: schoolCandidate.externalId,
            displayName: schoolCandidate.schoolName || 'Identitas Sekolah',
            identifierLabel: `NPSN ${schoolCandidate.npsn || state.connection.npsn}`,
            secondaryLabel: schoolCandidate.city || schoolCandidate.address || '-',
            status: !schoolCandidate.schoolName
              ? 'GAGAL'
              : isNew
                ? 'BARU'
                : changes.length > 0
                  ? 'BERUBAH'
                  : 'TIDAK_BERUBAH',
            matchedInternalId: 'school-settings',
            changedFields: changes,
            reason: !schoolCandidate.schoolName
              ? 'Nama sekolah dari Web Service Dapodik kosong.'
              : undefined,
          });
        }
      } else if (ds === 'ROMBEL') {
        const homeroomEntries = Object.entries(existingHomerooms);
        for (const r of rombelCandidates) {
          if (r.isExtracurricular) {
            items.push({
              key: `ROMBEL:${r.externalId}`,
              dataset: 'ROMBEL',
              externalId: r.externalId,
              displayName: r.rombelName || r.externalId,
              identifierLabel: r.jenisRombel || 'Rombel Ekskul',
              secondaryLabel: r.teacherName || '-',
              status: 'TIDAK_BERUBAH',
              matchedInternalId: null,
              changedFields: [],
              reason: 'Rombel non-kelas reguler tidak menimpa rombel kelas utama.',
            });
            continue;
          }
          if (!r.rombelName) {
            items.push({
              key: `ROMBEL:${r.externalId}`,
              dataset: 'ROMBEL',
              externalId: r.externalId,
              displayName: r.externalId || 'Rombel',
              identifierLabel: r.levelLabel || '-',
              secondaryLabel: '-',
              status: 'GAGAL',
              matchedInternalId: null,
              changedFields: [],
              reason: 'Nama rombongan belajar kosong.',
            });
            continue;
          }
          const matchedTeacherId = r.ptkId ? state.idMap.teachers[r.ptkId] || null : null;
          const matchedTeacher = matchedTeacherId ? teacherById.get(matchedTeacherId) : undefined;
          const resolvedTeacherName =
            r.teacherName ||
            matchedTeacher?.nama ||
            (r.ptkId ? pulledTeacherNameByPtkId.get(r.ptkId) || '' : '');
          const normKey = normalizeRombelKey(r.rombelName);
          const existingMatch = homeroomEntries.find(
            ([k]) => normalizeRombelKey(k) === normKey
          );
          if (!existingMatch) {
            items.push({
              key: `ROMBEL:${r.externalId}`,
              dataset: 'ROMBEL',
              externalId: r.externalId,
              displayName: r.rombelName,
              identifierLabel: r.levelLabel ? `Tingkat ${r.levelLabel}` : 'Rombel Baru',
              secondaryLabel: resolvedTeacherName
                ? `Wali: ${resolvedTeacherName}`
                : 'Belum ada wali kelas',
              status: 'BARU',
              matchedInternalId: null,
              changedFields: resolvedTeacherName
                ? [
                    {
                      field: 'teacherName',
                      label: 'Wali Kelas',
                      oldValue: '(kosong)',
                      newValue: resolvedTeacherName,
                    },
                  ]
                : [],
            });
          } else {
            const [, existingHr] = existingMatch;
            const changes = compareFieldChanges([
              {
                field: 'teacherName',
                label: 'Wali Kelas',
                existing: existingHr.teacherName,
                incoming: resolvedTeacherName,
              },
              {
                field: 'teacherNip',
                label: 'NIP Wali',
                existing: existingHr.teacherNip,
                incoming: matchedTeacher?.nip || '',
              },
            ]);
            items.push({
              key: `ROMBEL:${r.externalId}`,
              dataset: 'ROMBEL',
              externalId: r.externalId,
              displayName: existingHr.rombel || r.rombelName,
              identifierLabel: r.levelLabel ? `Tingkat ${r.levelLabel}` : 'Rombel Terdaftar',
              secondaryLabel: resolvedTeacherName
                ? `Wali: ${resolvedTeacherName}`
                : existingHr.teacherName
                  ? `Wali: ${existingHr.teacherName}`
                  : '-',
              status: changes.length > 0 ? 'BERUBAH' : 'TIDAK_BERUBAH',
              matchedInternalId: existingHr.rombel || r.rombelName,
              changedFields: changes,
            });
          }
        }
      } else if (ds === 'GTK') {
        for (const t of teacherCandidates) {
          const nama = cleanStr(t.payload.nama, 180);
          const nip = cleanStr(t.payload.nip, 40);
          const nuptk = cleanStr(t.payload.nuptk, 40);
          if (!nama) {
            items.push({
              key: `GTK:${t.externalId}`,
              dataset: 'GTK',
              externalId: t.externalId,
              displayName: t.externalId,
              identifierLabel: nip || nuptk || '-',
              secondaryLabel: '-',
              status: 'GAGAL',
              matchedInternalId: null,
              changedFields: [],
              reason: 'Nama GTK dari Dapodik kosong.',
            });
            continue;
          }

          const mappedId = state.idMap.teachers[t.externalId] || null;
          let existing = mappedId ? teacherById.get(mappedId) : undefined;
          if (!existing && nip) existing = teacherByNip.get(nip);
          if (!existing && nuptk) existing = teacherByNuptk.get(nuptk);

          if (existing) {
            const nipConflict = nip && teacherByNip.has(nip) && teacherByNip.get(nip)?.id !== existing.id;
            const nuptkConflict =
              nuptk && teacherByNuptk.has(nuptk) && teacherByNuptk.get(nuptk)?.id !== existing.id;
            if (nipConflict || nuptkConflict) {
              items.push({
                key: `GTK:${t.externalId}`,
                dataset: 'GTK',
                externalId: t.externalId,
                displayName: nama,
                identifierLabel: nip || nuptk || '-',
                secondaryLabel: cleanStr(t.payload.jenisPtk, 80) || '-',
                status: 'GAGAL',
                matchedInternalId: existing.id,
                changedFields: [],
                reason: nipConflict
                  ? `NIP ${nip} bentrok dengan PTK lain di database.`
                  : `NUPTK ${nuptk} bentrok dengan PTK lain di database.`,
              });
              continue;
            }
            t.matchedTeacherId = existing.id;
            const changes = compareFieldChanges([
              { field: 'nama', label: 'Nama', existing: existing.nama, incoming: nama },
              { field: 'nip', label: 'NIP', existing: existing.nip, incoming: nip },
              { field: 'nuptk', label: 'NUPTK', existing: existing.nuptk, incoming: nuptk },
              {
                field: 'jenisPtk',
                label: 'Jenis PTK',
                existing: existing.jenisPtk,
                incoming: cleanStr(t.payload.jenisPtk, 100),
              },
              {
                field: 'statusKepegawaian',
                label: 'Kepegawaian',
                existing: existing.statusKepegawaian,
                incoming: cleanStr(t.payload.statusKepegawaian, 100),
              },
              {
                field: 'pangkatGolongan',
                label: 'Golongan',
                existing: existing.pangkatGolongan,
                incoming: cleanStr(t.payload.pangkatGolongan, 60),
              },
              {
                field: 'email',
                label: 'Email',
                existing: existing.email,
                incoming: cleanStr(t.payload.email, 150),
              },
              {
                field: 'hp',
                label: 'No. HP',
                existing: existing.hp,
                incoming: cleanStr(t.payload.hp, 40),
              },
              {
                field: 'alamatJalan',
                label: 'Alamat',
                existing: existing.alamatJalan,
                incoming: cleanStr(t.payload.alamatJalan, 220),
              },
            ]);
            items.push({
              key: `GTK:${t.externalId}`,
              dataset: 'GTK',
              externalId: t.externalId,
              displayName: nama,
              identifierLabel: nip ? `NIP ${nip}` : nuptk ? `NUPTK ${nuptk}` : 'GTK',
              secondaryLabel:
                cleanStr(t.payload.jenisPtk, 80) || existing.jenisPtk || '-',
              status: changes.length > 0 ? 'BERUBAH' : 'TIDAK_BERUBAH',
              matchedInternalId: existing.id,
              changedFields: changes,
            });
          } else {
            items.push({
              key: `GTK:${t.externalId}`,
              dataset: 'GTK',
              externalId: t.externalId,
              displayName: nama,
              identifierLabel: nip ? `NIP ${nip}` : nuptk ? `NUPTK ${nuptk}` : 'GTK Baru',
              secondaryLabel: cleanStr(t.payload.jenisPtk, 80) || '-',
              status: 'BARU',
              matchedInternalId: null,
              changedFields: [],
            });
          }
        }
      } else if (ds === 'PESERTA_DIDIK') {
        for (const s of studentCandidates) {
          const nama = cleanStr(s.payload.nama, 180);
          const nisn = cleanStr(s.payload.nisn, 40);
          const nipd = cleanStr(s.payload.nipd, 40);
          const nik = cleanStr(s.payload.nik, 40);
          if (!nama) {
            items.push({
              key: `PESERTA_DIDIK:${s.externalId}`,
              dataset: 'PESERTA_DIDIK',
              externalId: s.externalId,
              displayName: s.externalId,
              identifierLabel: nisn || nipd || '-',
              secondaryLabel: '-',
              status: 'GAGAL',
              matchedInternalId: null,
              changedFields: [],
              reason: 'Nama siswa dari Dapodik kosong.',
            });
            continue;
          }

          const mappedId = state.idMap.students[s.externalId] || null;
          let existing = mappedId ? studentById.get(mappedId) : undefined;
          if (!existing && nisn) existing = studentByNisn.get(nisn);
          if (!existing && nipd) {
            const lowerName = nama.toLowerCase();
            existing = (studentByNipd.get(nipd) || []).find(
              (st) => st.nama.trim().toLowerCase() === lowerName
            );
          }

          if (existing) {
            const nisnConflict =
              nisn && studentByNisn.has(nisn) && studentByNisn.get(nisn)?.id !== existing.id;
            if (nisnConflict) {
              items.push({
                key: `PESERTA_DIDIK:${s.externalId}`,
                dataset: 'PESERTA_DIDIK',
                externalId: s.externalId,
                displayName: nama,
                identifierLabel: nisn ? `NISN ${nisn}` : `NIPD ${nipd}`,
                secondaryLabel: cleanStr(s.payload.rombelSaatIni, 80) || '-',
                status: 'GAGAL',
                matchedInternalId: existing.id,
                changedFields: [],
                reason: `NISN ${nisn} sudah digunakan siswa lain di database.`,
              });
              continue;
            }
            s.matchedStudentId = existing.id;
            const changes = compareFieldChanges([
              { field: 'nama', label: 'Nama', existing: existing.nama, incoming: nama },
              { field: 'nisn', label: 'NISN', existing: existing.nisn, incoming: nisn },
              { field: 'nipd', label: 'NIPD', existing: existing.nipd, incoming: nipd },
              {
                field: 'rombelSaatIni',
                label: 'Rombel',
                existing: existing.rombelSaatIni,
                incoming: cleanStr(s.payload.rombelSaatIni, 80),
              },
              { field: 'nik', label: 'NIK', existing: existing.nik, incoming: nik },
              {
                field: 'noKk',
                label: 'No. KK',
                existing: existing.noKk,
                incoming: cleanStr(s.payload.noKk, 40),
              },
              {
                field: 'noRegistrasiAktaLahir',
                label: 'Akta Lahir',
                existing: existing.noRegistrasiAktaLahir,
                incoming: cleanStr(s.payload.noRegistrasiAktaLahir, 80),
              },
              {
                field: 'alamat',
                label: 'Alamat',
                existing: existing.alamat,
                incoming: cleanStr(s.payload.alamat, 220),
              },
              {
                field: 'ayah.nama',
                label: 'Nama Ayah',
                existing: existing.ayah?.nama || '',
                incoming: cleanStr(s.payload.ayah?.nama, 150),
              },
              {
                field: 'ibu.nama',
                label: 'Nama Ibu',
                existing: existing.ibu?.nama || '',
                incoming: cleanStr(s.payload.ibu?.nama, 150),
              },
            ]);
            items.push({
              key: `PESERTA_DIDIK:${s.externalId}`,
              dataset: 'PESERTA_DIDIK',
              externalId: s.externalId,
              displayName: nama,
              identifierLabel: nisn
                ? `NISN ${nisn}${nipd ? ` / ${nipd}` : ''}`
                : nipd
                  ? `NIPD ${nipd}`
                  : 'Tanpa NISN',
              secondaryLabel:
                cleanStr(s.payload.rombelSaatIni, 80) || existing.rombelSaatIni || '-',
              status: changes.length > 0 ? 'BERUBAH' : 'TIDAK_BERUBAH',
              matchedInternalId: existing.id,
              changedFields: changes,
            });
          } else {
            items.push({
              key: `PESERTA_DIDIK:${s.externalId}`,
              dataset: 'PESERTA_DIDIK',
              externalId: s.externalId,
              displayName: nama,
              identifierLabel: nisn
                ? `NISN ${nisn}`
                : nipd
                  ? `NIPD ${nipd}`
                  : nik
                    ? `NIK ${nik}`
                    : 'Tanpa NISN/NIPD/NIK',
              secondaryLabel: cleanStr(s.payload.rombelSaatIni, 80) || '-',
              status: 'BARU',
              matchedInternalId: null,
              changedFields: [],
            });
          }
        }
      } else if (ds === 'PENGGUNA') {
        for (const u of userCandidates) {
          const linkedTeacherId = u.ptkId ? state.idMap.teachers[u.ptkId] || null : null;
          const linkedStudentId = u.pesertaDidikId
            ? state.idMap.students[u.pesertaDidikId] || null
            : null;
          u.teacherRecordId = linkedTeacherId;
          u.studentRecordId = linkedStudentId;

          const mappedId = state.idMap.users[u.externalId] || null;
          let existing = mappedId ? userById.get(mappedId) : undefined;
          if (!existing && u.username) {
            existing = userByUsername.get(u.username.trim().toLowerCase());
          }
          if (!existing && u.email) {
            existing = userByEmail.get(u.email.trim().toLowerCase());
          }
          if (!existing && linkedTeacherId) {
            existing = existingUsers.find((usr) => usr.teacherRecordId === linkedTeacherId);
          }
          if (!existing && linkedStudentId) {
            existing = existingUsers.find((usr) => usr.studentRecordId === linkedStudentId);
          }

          if (!u.fullName && !u.username) {
            items.push({
              key: `PENGGUNA:${u.externalId}`,
              dataset: 'PENGGUNA',
              externalId: u.externalId,
              displayName: u.externalId,
              identifierLabel: '-',
              secondaryLabel: u.role,
              status: 'GAGAL',
              matchedInternalId: null,
              changedFields: [],
              reason: 'Nama dan username pengguna Dapodik kosong.',
            });
            continue;
          }

          if (existing) {
            u.matchedUserId = existing.id;
            const changes = compareFieldChanges([
              {
                field: 'fullName',
                label: 'Nama Lengkap',
                existing: existing.fullName,
                incoming: u.fullName,
              },
              { field: 'nip', label: 'NIP', existing: existing.nip, incoming: u.nip },
              { field: 'email', label: 'Email', existing: existing.email, incoming: u.email },
            ]);
            items.push({
              key: `PENGGUNA:${u.externalId}`,
              dataset: 'PENGGUNA',
              externalId: u.externalId,
              displayName: u.fullName || existing.fullName,
              identifierLabel: existing.username || u.username,
              secondaryLabel: `${existing.role} (password & peran lama dipertahankan)`,
              status: changes.length > 0 ? 'BERUBAH' : 'TIDAK_BERUBAH',
              matchedInternalId: existing.id,
              changedFields: changes,
            });
          } else {
            const cleanedUser = u.username
              .replace(/\s+/g, '')
              .replace(/[^a-zA-Z0-9._-]/g, '.')
              .slice(0, 40);
            const validUsername = cleanedUser.length >= 4 && cleanedUser.length <= 40;
            if (!validUsername) {
              items.push({
                key: `PENGGUNA:${u.externalId}`,
                dataset: 'PENGGUNA',
                externalId: u.externalId,
                displayName: u.fullName || u.externalId,
                identifierLabel: u.username || '-',
                secondaryLabel: u.role,
                status: 'GAGAL',
                matchedInternalId: null,
                changedFields: [],
                reason: 'Username pengguna Dapodik belum memenuhi panjang 4–40 karakter.',
              });
              continue;
            }
            items.push({
              key: `PENGGUNA:${u.externalId}`,
              dataset: 'PENGGUNA',
              externalId: u.externalId,
              displayName: u.fullName || cleanedUser,
              identifierLabel: cleanedUser,
              secondaryLabel: `Akun baru (${u.role})`,
              status: 'BARU',
              matchedInternalId: null,
              changedFields: [],
            });
          }
        }
      }

      datasetSummaries.push({
        dataset: ds,
        label: DAPODIK_DATASET_LABELS[ds],
        endpoint: buildOfficialDapodikPath(ds, state.connection.npsn),
        ok: true,
        totalFound: items.length,
        newCount: items.filter((i) => i.status === 'BARU').length,
        changedCount: items.filter((i) => i.status === 'BERUBAH').length,
        unchangedCount: items.filter((i) => i.status === 'TIDAK_BERUBAH').length,
        failedCount: items.filter((i) => i.status === 'GAGAL').length,
        items,
      });
    }

    const totals = datasetSummaries.reduce(
      (acc, ds) => {
        acc.totalFound += ds.totalFound;
        acc.newCount += ds.newCount;
        acc.changedCount += ds.changedCount;
        acc.unchangedCount += ds.unchangedCount;
        acc.failedCount += ds.failedCount;
        return acc;
      },
      {
        totalFound: 0,
        newCount: 0,
        changedCount: 0,
        unchangedCount: 0,
        failedCount: 0,
      }
    );

    const pulledAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    const sessionId = crypto.randomUUID();
    const preview: DapodikPullPreviewSession = {
      sessionId,
      pulledAt,
      expiresAt,
      connectionMode: state.connection.connectionMode,
      npsn: state.connection.npsn,
      requestedDatasets: pullOrder,
      totals,
      datasets: datasetSummaries,
    };

    stagingSessions.set(sessionId, {
      preview,
      createdByUserId: userId,
      createdAtMs: Date.now(),
      raw: {
        school: schoolCandidate,
        rombels: rombelCandidates,
        teachers: teacherCandidates,
        students: studentCandidates,
        users: userCandidates,
      },
    });

    return preview;
  }

  function createBackupSnapshot(reason: string, createdBy: string): DapodikBackupMeta {
    ensureDirs();
    const state = readState();
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const id = crypto.randomUUID();
    const filename = `backup-dapodik-${stamp}-${id.slice(0, 6)}.json`;
    const filePath = path.resolve(backupsDir, path.basename(filename));

    const settings = deps.readSettings();
    const students = deps.studentStore.getAllRaw();
    const teachers = deps.teacherStore.getAllRaw();
    const attendance = deps.attendanceStore.getAllRaw();
    const accounts = deps.authStore.exportRawUsers();

    const snapshotPayload = {
      meta: {
        id,
        filename,
        createdAt: now.toISOString(),
        createdBy,
        reason,
      },
      settings,
      students,
      teachers,
      attendance,
      accounts,
      idMap: state.idMap,
    };

    const tmp = `${filePath}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshotPayload, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.renameSync(tmp, filePath);

    const meta: DapodikBackupMeta = {
      id,
      filename,
      createdAt: now.toISOString(),
      createdBy,
      reason,
      counts: {
        students: students.length,
        teachers: teachers.length,
        homerooms: Object.keys(attendance.homerooms || {}).length,
        accounts: accounts.length,
      },
    };

    state.backups.unshift(meta);
    if (state.backups.length > MAX_BACKUPS) {
      const removed = state.backups.splice(MAX_BACKUPS);
      for (const old of removed) {
        const oldPath = path.resolve(backupsDir, path.basename(old.filename));
        if (oldPath.startsWith(backupsDir + path.sep) && fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    }
    writeStateAtomic(state);
    return meta;
  }

  function restoreBackupSnapshot(backupId: string, actorName: string): {
    restoredCounts: {
      students: number;
      teachers: number;
      attendance: number;
      accounts: number;
    };
    backup: DapodikBackupMeta;
  } {
    const state = readState();
    const targetMeta = state.backups.find((b) => b.id === backupId);
    if (!targetMeta) {
      throw new DapodikSyncError(404, 'File backup Dapodik tidak ditemukan.');
    }
    const filePath = path.resolve(backupsDir, path.basename(targetMeta.filename));
    if (!filePath.startsWith(backupsDir + path.sep) || !fs.existsSync(filePath)) {
      throw new DapodikSyncError(404, 'File snapshot backup tidak tersedia di disk.');
    }

    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as {
      settings?: SchoolSettings;
      students?: unknown[];
      teachers?: unknown[];
      attendance?: {
        homerooms?: Record<string, ClassHomeroomAssignment>;
        sheets?: unknown[];
        ekskulSheets?: unknown[];
        audits?: unknown[];
      };
      accounts?: unknown[];
      idMap?: DapodikIdMap;
    };

    // Create a safety backup right before restoring so restore itself is reversible
    createBackupSnapshot(`Pra-pemulihan (${targetMeta.filename})`, actorName);

    if (parsed.settings) {
      deps.writeSettingsAtomic({
        ...parsed.settings,
        updatedAt: new Date().toISOString(),
      });
    }
    const studentsCount = Array.isArray(parsed.students)
      ? deps.studentStore.replaceFromBackupSnapshot(parsed.students)
      : deps.studentStore.getAllRaw().length;
    const teachersCount = Array.isArray(parsed.teachers)
      ? deps.teacherStore.replaceFromBackupSnapshot(parsed.teachers)
      : deps.teacherStore.getAllRaw().length;
    const attendanceCount =
      parsed.attendance && typeof parsed.attendance === 'object'
        ? deps.attendanceStore.replaceFromBackupSnapshot(parsed.attendance)
        : 0;
    const accountsCount = Array.isArray(parsed.accounts)
      ? deps.authStore.replaceFromBackupSnapshot(parsed.accounts)
      : deps.authStore.exportRawUsers().length;

    const latestState = readState();
    if (parsed.idMap) {
      latestState.idMap = parsed.idMap;
    }
    writeStateAtomic(latestState);

    return {
      restoredCounts: {
        students: studentsCount,
        teachers: teachersCount,
        attendance: attendanceCount,
        accounts: accountsCount,
      },
      backup: targetMeta,
    };
  }

  function appendHistory(entry: DapodikPullHistoryItem): void {
    const state = readState();
    state.history.unshift(entry);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
    }
    writeStateAtomic(state);
  }

  function commitStagingSession(
    sessionId: string,
    userId: string,
    actorName: string
  ): DapodikCommitResult {
    cleanupExpiredSessions();
    const session = stagingSessions.get(sessionId);
    if (!session) {
      throw new DapodikSyncError(
        404,
        'Sesi pratinjau penarikan Dapodik sudah berakhir atau dibatalkan. Silakan tarik ulang data.'
      );
    }
    if (session.createdByUserId !== userId) {
      throw new DapodikSyncError(
        403,
        'Sesi penarikan Dapodik ini hanya dapat disimpan oleh akun yang memulai penarikan.'
      );
    }

    const backup = createBackupSnapshot(
      `Pra-sinkronisasi Dapodik (${session.preview.requestedDatasets.join(', ')})`,
      actorName
    );

    const state = readState();
    const datasetResults: DapodikCommitDatasetResult[] = [];
    const requested = new Set(session.preview.requestedDatasets);
    const activeSettings = deps.readSettings();
    const academicYear = activeSettings.identity.academicYear || '';

    // 1. SEKOLAH
    if (requested.has('SEKOLAH')) {
      const dsSummary = session.preview.datasets.find((d) => d.dataset === 'SEKOLAH');
      if (!dsSummary?.ok) {
        datasetResults.push({
          dataset: 'SEKOLAH',
          label: DAPODIK_DATASET_LABELS.SEKOLAH,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: 1,
          failures: [{ name: 'Data Sekolah', reason: dsSummary?.errorMessage || 'Gagal tarik data.' }],
        });
      } else if (session.raw.school && session.raw.school.schoolName) {
        const sc = session.raw.school;
        const current = deps.readSettings();
        const hadName = Boolean(current.identity.schoolName.trim());
        const next: SchoolSettings = {
          ...current,
          identity: {
            ...current.identity,
            schoolName: sc.schoolName || current.identity.schoolName,
            city: sc.city || current.identity.city,
            address: sc.address || current.identity.address,
          },
          principal: {
            ...current.principal,
            name: sc.principalName || current.principal.name,
          },
          updatedAt: new Date().toISOString(),
        };
        const changed =
          next.identity.schoolName !== current.identity.schoolName ||
          next.identity.city !== current.identity.city ||
          next.identity.address !== current.identity.address ||
          next.principal.name !== current.principal.name;

        if (changed) {
          deps.writeSettingsAtomic(next);
        }
        state.idMap.school[sc.externalId] = sc.npsn || session.preview.npsn;

        datasetResults.push({
          dataset: 'SEKOLAH',
          label: DAPODIK_DATASET_LABELS.SEKOLAH,
          insertedCount: !hadName && changed ? 1 : 0,
          updatedCount: hadName && changed ? 1 : 0,
          unchangedCount: changed ? 0 : 1,
          failedCount: 0,
          failures: [],
        });
      } else {
        datasetResults.push({
          dataset: 'SEKOLAH',
          label: DAPODIK_DATASET_LABELS.SEKOLAH,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: session.raw.school ? 1 : 0,
          failures: session.raw.school
            ? [{ name: 'Data Sekolah', reason: 'Nama sekolah kosong.' }]
            : [],
        });
      }
    }

    // 2. GTK (sync before ROMBEL & PENGGUNA so teacher IDs & names are ready!)
    if (requested.has('GTK')) {
      const dsSummary = session.preview.datasets.find((d) => d.dataset === 'GTK');
      if (!dsSummary?.ok) {
        datasetResults.push({
          dataset: 'GTK',
          label: DAPODIK_DATASET_LABELS.GTK,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: 1,
          failures: [{ name: 'Data GTK', reason: dsSummary?.errorMessage || 'Gagal tarik data.' }],
        });
      } else {
        const res = deps.teacherStore.applyDapodikTeacherSyncBatch(
          session.raw.teachers.map((t) => ({
            externalId: t.externalId,
            targetTeacherId: state.idMap.teachers[t.externalId] || t.matchedTeacherId || null,
            payload: t.payload,
          }))
        );
        for (const m of res.idMappings) {
          state.idMap.teachers[m.externalId] = m.internalId;
        }
        datasetResults.push({
          dataset: 'GTK',
          label: DAPODIK_DATASET_LABELS.GTK,
          insertedCount: res.insertedCount,
          updatedCount: res.updatedCount,
          unchangedCount: res.unchangedCount,
          failedCount: res.failures.length,
          failures: res.failures,
        });
      }
    }

    // 3. ROMBEL (uses updated teachers map to link teacherId + NIP cleanly)
    if (requested.has('ROMBEL')) {
      const dsSummary = session.preview.datasets.find((d) => d.dataset === 'ROMBEL');
      if (!dsSummary?.ok) {
        datasetResults.push({
          dataset: 'ROMBEL',
          label: DAPODIK_DATASET_LABELS.ROMBEL,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: 1,
          failures: [{ name: 'Data Rombel', reason: dsSummary?.errorMessage || 'Gagal tarik data.' }],
        });
      } else {
        const allTeachers = deps.teacherStore.getAllRaw();
        const teacherById = new Map(allTeachers.map((t) => [t.id, t]));
        const homeroomItems: Array<{
          rombel: string;
          teacherId: string | null;
          teacherName: string;
          teacherNip: string;
        }> = [];
        const rombelFailures: Array<{ name: string; reason: string }> = [];
        let skippedEkskul = 0;

        for (const r of session.raw.rombels) {
          if (r.externalId && r.rombelName) {
            state.idMap.rombels[r.externalId] = {
              rombelName: r.rombelName,
              ptkId: r.ptkId,
            };
          }
          if (r.isExtracurricular) {
            skippedEkskul++;
            continue;
          }
          if (!r.rombelName) {
            rombelFailures.push({ name: r.externalId || 'Rombel', reason: 'Nama rombel kosong.' });
            continue;
          }
          const linkedTeacherId = r.ptkId ? state.idMap.teachers[r.ptkId] || null : null;
          const teacherRec = linkedTeacherId ? teacherById.get(linkedTeacherId) : undefined;
          homeroomItems.push({
            rombel: r.rombelName,
            teacherId: teacherRec?.id || linkedTeacherId,
            teacherName: teacherRec?.nama || r.teacherName,
            teacherNip: teacherRec?.nip || '',
          });
        }

        const res = deps.attendanceStore.applyDapodikHomeroomSyncBatch(homeroomItems);
        datasetResults.push({
          dataset: 'ROMBEL',
          label: DAPODIK_DATASET_LABELS.ROMBEL,
          insertedCount: res.insertedCount,
          updatedCount: res.updatedCount,
          unchangedCount: res.unchangedCount + skippedEkskul,
          failedCount: rombelFailures.length,
          failures: rombelFailures,
        });
      }
    }

    // 4. PESERTA_DIDIK
    if (requested.has('PESERTA_DIDIK')) {
      const dsSummary = session.preview.datasets.find((d) => d.dataset === 'PESERTA_DIDIK');
      if (!dsSummary?.ok) {
        datasetResults.push({
          dataset: 'PESERTA_DIDIK',
          label: DAPODIK_DATASET_LABELS.PESERTA_DIDIK,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: 1,
          failures: [{ name: 'Data Peserta Didik', reason: dsSummary?.errorMessage || 'Gagal tarik data.' }],
        });
      } else {
        const res = deps.studentStore.applyDapodikStudentSyncBatch(
          session.raw.students.map((s) => ({
            externalId: s.externalId,
            targetStudentId: state.idMap.students[s.externalId] || s.matchedStudentId || null,
            payload: {
              ...s.payload,
              rombelSaatIni:
                s.payload.rombelSaatIni ||
                (s.rombelId ? state.idMap.rombels[s.rombelId]?.rombelName || '' : ''),
            },
            academicYear,
          }))
        );
        for (const m of res.idMappings) {
          state.idMap.students[m.externalId] = m.internalId;
        }
        if (res.updatedStudentIds.length > 0) {
          const updatedSet = new Set(res.updatedStudentIds);
          for (const student of deps.studentStore.getAllRaw()) {
            if (updatedSet.has(student.id)) {
              deps.authStore.syncStudentAccountIdentity(student.id, {
                fullName: student.nama,
                nisn: student.nisn,
                nipd: student.nipd,
                assignedClass: student.rombelSaatIni,
              });
            }
          }
        }
        datasetResults.push({
          dataset: 'PESERTA_DIDIK',
          label: DAPODIK_DATASET_LABELS.PESERTA_DIDIK,
          insertedCount: res.insertedCount,
          updatedCount: res.updatedCount,
          unchangedCount: res.unchangedCount,
          failedCount: res.failures.length,
          failures: res.failures,
        });
      }
    }

    // 5. PENGGUNA
    if (requested.has('PENGGUNA')) {
      const dsSummary = session.preview.datasets.find((d) => d.dataset === 'PENGGUNA');
      if (!dsSummary?.ok) {
        datasetResults.push({
          dataset: 'PENGGUNA',
          label: DAPODIK_DATASET_LABELS.PENGGUNA,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          failedCount: 1,
          failures: [{ name: 'Data Pengguna', reason: dsSummary?.errorMessage || 'Gagal tarik data.' }],
        });
      } else {
        const allTeachers = deps.teacherStore.getAllRaw();
        const allStudents = deps.studentStore.getAllRaw();
        const teacherById = new Map(allTeachers.map((t) => [t.id, t]));
        const studentById = new Map(allStudents.map((s) => [s.id, s]));

        const res = deps.authStore.applyDapodikUserSyncBatch(
          session.raw.users.map((u) => {
            const teacherId = u.ptkId ? state.idMap.teachers[u.ptkId] || u.teacherRecordId : u.teacherRecordId;
            const studentId = u.pesertaDidikId
              ? state.idMap.students[u.pesertaDidikId] || u.studentRecordId
              : u.studentRecordId;
            const tRec = teacherId ? teacherById.get(teacherId) : undefined;
            const sRec = studentId ? studentById.get(studentId) : undefined;
            return {
              externalId: u.externalId,
              targetUserId: state.idMap.users[u.externalId] || u.matchedUserId || null,
              fullName: u.fullName,
              nip: u.nip || tRec?.nip || '',
              username: u.username,
              email: u.email || tRec?.email || sRec?.email || '',
              role: u.role,
              teacherRecordId: teacherId,
              studentRecordId: studentId,
              assignedClass: tRec?.assignedClass || sRec?.rombelSaatIni || u.assignedClass || '',
            };
          })
        );
        for (const m of res.idMappings) {
          state.idMap.users[m.externalId] = m.internalId;
        }
        datasetResults.push({
          dataset: 'PENGGUNA',
          label: DAPODIK_DATASET_LABELS.PENGGUNA,
          insertedCount: res.insertedCount,
          updatedCount: res.updatedCount,
          unchangedCount: res.unchangedCount,
          failedCount: res.failures.length,
          failures: res.failures,
        });
      }
    }

    writeStateAtomic(state);

    const totalNew = datasetResults.reduce((s, r) => s + r.insertedCount, 0);
    const totalUpdated = datasetResults.reduce((s, r) => s + r.updatedCount, 0);
    const totalUnchanged = datasetResults.reduce((s, r) => s + r.unchangedCount, 0);
    const totalFailed = datasetResults.reduce((s, r) => s + r.failedCount, 0);
    const anyFailedEndpoint = session.preview.datasets.some((d) => !d.ok);

    const status: DapodikHistoryStatus =
      totalNew === 0 && totalUpdated === 0 && (totalFailed > 0 || anyFailedEndpoint)
        ? 'GAGAL'
        : totalFailed > 0 || anyFailedEndpoint
          ? 'SEBAGIAN'
          : 'BERHASIL';

    const historyEntry: DapodikPullHistoryItem = {
      id: crypto.randomUUID(),
      pulledAt: session.preview.pulledAt,
      committedAt: new Date().toISOString(),
      actorName,
      connectionMode: session.preview.connectionMode,
      npsn: session.preview.npsn,
      dataTypes: session.preview.requestedDatasets,
      totalFound: session.preview.totals.totalFound,
      newCount: totalNew,
      updatedCount: totalUpdated,
      unchangedCount: totalUnchanged,
      failedCount: totalFailed,
      status,
      backupFilename: backup.filename,
      note:
        status === 'BERHASIL'
          ? 'Sinkronisasi berhasil disimpan ke database.'
          : status === 'SEBAGIAN'
            ? 'Sebagian data tersimpan, sebagian melewati/gagal validasi.'
            : 'Gagal menyimpan data hasil penarikan.',
    };

    appendHistory(historyEntry);
    stagingSessions.delete(sessionId);

    return {
      sessionId,
      historyEntry,
      backupId: backup.id,
      backupFilename: backup.filename,
      results: datasetResults,
    };
  }

  function cancelStagingSession(
    sessionId: string,
    userId: string,
    actorName: string
  ): DapodikPullHistoryItem | null {
    const session = stagingSessions.get(sessionId);
    if (!session) {
      return null;
    }
    if (session.createdByUserId !== userId) {
      throw new DapodikSyncError(
        403,
        'Sesi penarikan Dapodik hanya dapat dibatalkan oleh pengguna yang memulainya.'
      );
    }
    stagingSessions.delete(sessionId);

    const historyEntry: DapodikPullHistoryItem = {
      id: crypto.randomUUID(),
      pulledAt: session.preview.pulledAt,
      committedAt: new Date().toISOString(),
      actorName,
      connectionMode: session.preview.connectionMode,
      npsn: session.preview.npsn,
      dataTypes: session.preview.requestedDatasets,
      totalFound: session.preview.totals.totalFound,
      newCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      failedCount: 0,
      status: 'DIBATALKAN',
      backupFilename: '',
      note: 'Penarikan dibatalkan pada tahap pratinjau; tidak ada perubahan database.',
    };
    appendHistory(historyEntry);
    return historyEntry;
  }

  function remapStudentIds(idMap: Record<string, string>): number {
    const cleanEntries = Object.entries(idMap || {}).filter(
      ([oldId, newId]) => Boolean(oldId && newId && oldId !== newId)
    );
    if (cleanEntries.length === 0) return 0;
    const remap = new Map<string, string>(cleanEntries);
    const state = readState();
    let updatedCount = 0;
    for (const [extId, internalId] of Object.entries(state.idMap.students || {})) {
      if (internalId && remap.has(internalId)) {
        state.idMap.students[extId] = remap.get(internalId)!;
        updatedCount++;
      }
    }
    if (updatedCount > 0) {
      writeStateAtomic(state);
    }
    return updatedCount;
  }

  return {
    getStatusPayload,
    saveConnectionConfig,
    disconnectConnection,
    generateBridgeKey,
    buildBridgeScriptMjs,
    pollBridgeJob,
    submitBridgeJobResult,
    testConnection,
    pullAndStagePreview,
    commitStagingSession,
    cancelStagingSession,
    restoreBackupSnapshot,
    remapStudentIds,
  };
}
