import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import type { SchoolFileSlot, SchoolSettings, StoredFileMeta } from './src/types/settings.ts';
import type { AuthUser, PublicSchoolInfo, UserRole } from './src/types/auth.ts';
import type { ImportConflictMode, RowImportDecision } from './src/types/student.ts';
import type {
  TeacherImportCommitResult,
  TeacherImportConflictMode,
  TeacherRowImportDecision,
} from './src/types/teacher.ts';
import { AuthError, createAuthStore } from './server/authStore.ts';
import {
  areSameStudentIdentity,
  createStudentStore,
  StudentStoreError,
} from './server/studentStore.ts';
import {
  DapodikParseError,
  parseDapodikExcelBuffer,
  type ParsedDapodikRowInternal,
} from './server/dapodikParser.ts';
import { createTeacherStore, TeacherStoreError } from './server/teacherStore.ts';
import {
  buildTeacherExcelWorkbookBuffer,
  buildTeacherImportReportBuffer,
  parseTeacherExcelBuffer,
  TeacherExcelParseError,
  type ParsedTeacherRowInternal,
} from './server/teacherExcelParser.ts';
import { createLetterStore, LetterStoreError } from './server/letterStore.ts';
import { createSppdStore, SppdStoreError } from './server/sppdStore.ts';
import type { SppdKopContext, SppdRecord } from './src/types/sppd.ts';
import { createProposalStore, ProposalStoreError } from './server/proposalStore.ts';
import { generateProposalWithGemini, ProposalAiError } from './server/proposalAiService.ts';
import { createNotulenStore, NotulenStoreError } from './server/notulenStore.ts';
import {
  AttendanceStoreError,
  createAttendanceStore,
} from './server/attendanceStore.ts';
import {
  createExtracurricularStore,
  ExtracurricularStoreError,
} from './server/extracurricularStore.ts';
import {
  buildAllAttendanceWorkbookBuffer,
  buildAttendanceExcelBuffer,
  buildMonthlyAttendanceExcelBuffer,
  buildPeriodRecapExcelBuffer,
} from './server/attendanceExcelBuilder.ts';
import {
  AttendanceExcelImportError,
  consumeCachedAttendanceImportPreview,
  getCachedAttendanceImportPreview,
  previewMultiSheetAttendanceExcel,
} from './server/attendanceExcelReader.ts';
import {
  buildLegerExportWorkbook,
  buildLegerImportReportWorkbook,
  buildLegerTemplateWorkbook,
  parseLegerSpreadsheetBuffer,
  validateAndMatchLegerRows,
} from './server/raporLegerExcel.ts';
import {
  ClassAssignmentError,
  createClassAssignmentService,
  normalizeClassKey,
} from './server/classAssignment.ts';
import { AgendaStoreError, createAgendaStore } from './server/agendaStore.ts';
import {
  createNotificationStore,
  NotificationStoreError,
} from './server/notificationStore.ts';
import { createKgbStore, getTodayJakartaIso, KgbStoreError } from './server/kgbStore.ts';
import {
  buildKgbExcelWorkbookBuffer,
  buildTeacherKgbPdfBuffer,
} from './server/kgbExportBuilder.ts';
import {
  createDinasReportStore,
  DinasReportStoreError,
} from './server/dinasReportStore.ts';
import { createFinanceStore, FinanceStoreError } from './server/financeStore.ts';
import { createSarprasStore, SarprasStoreError } from './server/sarprasStore.ts';
import {
  createSchoolOpsStore,
  SchoolOpsStoreError,
} from './server/schoolOpsStore.ts';
import {
  buildFinanceExcelBuffer,
  buildInventoryExcelBuffer,
  buildStaffAttendanceExcelBuffer,
} from './server/adminExcelBuilder.ts';
import {
  createMutationStore,
  formatNipdValue,
  MutationStoreError,
} from './server/mutationStore.ts';
import { buildMutationExcelBuffer } from './server/mutationExportBuilder.ts';
import {
  AnnouncementStoreError,
  createAnnouncementStore,
} from './server/announcementStore.ts';
import {
  createWorkLinkStore,
  WorkLinkStoreError,
} from './server/workLinkStore.ts';
import {
  canonicalNipdKey,
  createNipdValidationStore,
  NipdValidationError,
} from './server/nipdValidationStore.ts';
import {
  deriveEntryClassCode,
  isValidNipdAcademicYearPrefix,
  parseAcademicYearCode,
  parseStandardNipd,
  type NipdEntryMode,
} from './src/types/nipdValidation.ts';
import { buildDashboardInfoPayload } from './server/dashboardInfoService.ts';
import {
  DinasVoiceTtsError,
  synthesizeNaturalDinasReminderAudio,
} from './server/dinasVoiceTts.ts';
import {
  createFirestoreBridge,
  type BridgeAssetPayload,
  type BridgeRestoreIncoming,
  type BridgeSnapshotPayload,
} from './server/firestoreBridge.ts';
import { getApp, getApps, initializeApp as initAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import type {
  AttendanceContextInfo,
  AttendanceKetColumnMode,
  AttendanceSemester,
  AttendanceSheetResponse,
  AttendanceStatus,
  AttendanceStudentEntry,
  AttendanceStudentRow,
  AttendanceTargetType,
  ExtracurricularActivity,
  ExtracurricularOverviewResponse,
  MonthlyAttendanceResponse,
  MonthlyAttendanceStudentRow,
  MonthlyCellStatus,
  MonthlyDayInfo,
  MonthlySchoolDaysMode,
  PeriodAttendanceRecapResponse,
  RecapMonthCell,
  RecapStudentRow,
  RecapTargetOption,
} from './src/types/attendance.ts';
import {
  createRolePermissionStore,
  RolePermissionStoreError,
} from './server/rolePermissionStore.ts';
import {
  AcademicStoreError,
  createAcademicStore,
  isUnlinkedStudentId,
} from './server/academicStore.ts';
import {
  createStudentAffairsStore,
  StudentAffairsStoreError,
} from './server/studentAffairsStore.ts';
import {
  CalendarStoreError,
  createCalendarStore,
} from './server/calendarStore.ts';
import type { StaffRole } from './src/types/auth.ts';
import type {
  AppMenuId,
  RolePermissionProfile,
} from './src/types/rolePermissions.ts';
import type {
  SchoolDashboardSummary,
} from './src/types/dashboardInfo.ts';
import type {
  AlumniLiveViewItem,
  StudentAchievementRecord,
} from './src/types/studentAffairs.ts';
import type { StudentRaporLiveRow } from './src/types/academic.ts';
import type { DapodikDatasetType } from './src/types/dapodik.ts';
import {
  createDapodikSyncStore,
  DapodikSyncError,
} from './server/dapodikSyncStore.ts';
import {
  createOfficialEduInfoStore,
  OfficialEduInfoStoreError,
} from './server/officialEduInfoStore.ts';
import {
  createOfficialEduInfoService,
  OfficialEduInfoServiceError,
} from './server/officialEduInfoService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STORAGE_DIR = process.env.STORAGE_DIR?.trim()
  ? path.resolve(process.env.STORAGE_DIR.trim())
  : path.resolve(__dirname, 'storage');
const UPLOADS_DIR = path.resolve(STORAGE_DIR, 'uploads');
const SETTINGS_FILE = path.resolve(STORAGE_DIR, 'school-settings.json');

const VALID_SLOTS: SchoolFileSlot[] = ['logo', 'logoPemda', 'kop', 'ttd', 'stempel'];
const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
};

function ensureStorageDirs(): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function createEmptySettings(): SchoolSettings {
  return {
    identity: {
      schoolName: '',
      city: '',
      department: '',
      address: '',
      academicYear: '',
      semester: 'Ganjil',
      paperSize: 'A4',
    },
    principal: {
      name: '',
      position: '',
      nip: '',
    },
    operator: {
      name: '',
      position: '',
      nip: '',
    },
    files: {
      logo: null,
      logoPemda: null,
      kop: null,
      ttd: null,
      stempel: null,
    },
    updatedAt: null,
  };
}

function readSettings(): SchoolSettings {
  ensureStorageDirs();
  if (!fs.existsSync(SETTINGS_FILE)) {
    return createEmptySettings();
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SchoolSettings>;
    const defaults = createEmptySettings();
    const merged: SchoolSettings = {
      identity: {
        schoolName: String(parsed.identity?.schoolName ?? ''),
        city: String(parsed.identity?.city ?? ''),
        department: String(parsed.identity?.department ?? ''),
        address: String(parsed.identity?.address ?? ''),
        academicYear: String(parsed.identity?.academicYear ?? ''),
        semester: parsed.identity?.semester === 'Genap' ? 'Genap' : 'Ganjil',
        paperSize: parsed.identity?.paperSize === 'F4' ? 'F4' : 'A4',
      },
      principal: {
        name: String(parsed.principal?.name ?? ''),
        position: String(parsed.principal?.position ?? ''),
        nip: String(parsed.principal?.nip ?? ''),
      },
      operator: {
        name: String(parsed.operator?.name ?? ''),
        position: String(parsed.operator?.position ?? ''),
        nip: String(parsed.operator?.nip ?? ''),
      },
      files: {
        logo: parsed.files?.logo ?? defaults.files.logo,
        logoPemda: parsed.files?.logoPemda ?? defaults.files.logoPemda,
        kop: parsed.files?.kop ?? defaults.files.kop,
        ttd: parsed.files?.ttd ?? defaults.files.ttd,
        stempel: parsed.files?.stempel ?? defaults.files.stempel,
      },
      updatedAt: parsed.updatedAt ?? null,
    };

    // Ensure referenced upload files still exist on disk
    for (const slot of VALID_SLOTS) {
      const meta = merged.files[slot];
      if (meta && meta.filename) {
        const filePath = path.resolve(UPLOADS_DIR, path.basename(meta.filename));
        if (!fs.existsSync(filePath)) {
          merged.files[slot] = null;
        }
      }
    }

    return merged;
  } catch {
    return createEmptySettings();
  }
}

function writeSettingsAtomic(settings: SchoolSettings): void {
  ensureStorageDirs();
  const tempPath = `${SETTINGS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(settings, null, 2), 'utf-8');
  fs.renameSync(tempPath, SETTINGS_FILE);
}

function removeUploadedFile(meta: StoredFileMeta | null): void {
  if (!meta?.filename) return;
  const safeName = path.basename(meta.filename);
  const fullPath = path.resolve(UPLOADS_DIR, safeName);
  if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

function isValidSlot(slot: string): slot is SchoolFileSlot {
  return VALID_SLOTS.includes(slot as SchoolFileSlot);
}

const SESSION_COOKIE_NAME = 'school_admin_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  return typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https';
}

function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  maxAgeSeconds = 60 * 60 * 12
): void {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function buildAllowedOriginSet(): Set<string> {
  const rawValues = [
    process.env.ALLOWED_ORIGINS,
    process.env.CORS_ORIGINS,
    process.env.APP_URL,
    process.env.NETLIFY_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
  ];
  const allowed = new Set<string>();
  for (const raw of rawValues) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const cleaned = part.trim().replace(/\/+$/, '');
      if (!cleaned) continue;
      try {
        const parsed = new URL(cleaned);
        allowed.add(parsed.origin);
      } catch {
        // Ignore invalid origin entries
      }
    }
  }
  return allowed;
}

function isOriginAllowed(req: Request, origin: string, allowlist: Set<string>): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (allowlist.has(normalized)) {
    return true;
  }
  try {
    const parsedOrigin = new URL(normalized);
    const forwardedHost = (req.headers['x-forwarded-host'] || '')
      .toString()
      .split(',')[0]
      .trim()
      .toLowerCase();
    const directHost = (req.get('host') || '')
      .toString()
      .split(',')[0]
      .trim()
      .toLowerCase();
    const originHost = parsedOrigin.host.toLowerCase();
    if (
      (forwardedHost && originHost === forwardedHost) ||
      (directHost && originHost === directHost)
    ) {
      return true;
    }
    if (
      process.env.NODE_ENV !== 'production' &&
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

async function startServer() {
  ensureStorageDirs();
  const authStore = createAuthStore(STORAGE_DIR);
  const studentStore = createStudentStore(STORAGE_DIR);
  const teacherStore = createTeacherStore(STORAGE_DIR);
  const letterStore = createLetterStore(STORAGE_DIR);
  const sppdStore = createSppdStore(STORAGE_DIR);
  const attendanceStore = createAttendanceStore(STORAGE_DIR);
  const extracurricularStore = createExtracurricularStore(STORAGE_DIR);
  const agendaStore = createAgendaStore(STORAGE_DIR);
  const notificationStore = createNotificationStore(STORAGE_DIR);
  const kgbStore = createKgbStore(STORAGE_DIR);
  const dinasReportStore = createDinasReportStore(STORAGE_DIR);
  const financeStore = createFinanceStore(STORAGE_DIR);
  const sarprasStore = createSarprasStore(STORAGE_DIR);
  const schoolOpsStore = createSchoolOpsStore(STORAGE_DIR);
  const mutationStore = createMutationStore(STORAGE_DIR);
  const announcementStore = createAnnouncementStore(STORAGE_DIR);
  const workLinkStore = createWorkLinkStore(STORAGE_DIR);
  const nipdValidationStore = createNipdValidationStore(STORAGE_DIR);
  const proposalStore = createProposalStore(STORAGE_DIR);
  const notulenStore = createNotulenStore(STORAGE_DIR);
  const rolePermissionStore = createRolePermissionStore(STORAGE_DIR);
  const academicStore = createAcademicStore(STORAGE_DIR);
  const studentAffairsStore = createStudentAffairsStore(STORAGE_DIR);
  const calendarStore = createCalendarStore(STORAGE_DIR);
  const dapodikSyncStore = createDapodikSyncStore(STORAGE_DIR, {
    readSettings,
    writeSettingsAtomic,
    studentStore,
    teacherStore,
    attendanceStore,
    authStore,
  });
  const officialEduInfoStore = createOfficialEduInfoStore(STORAGE_DIR);
  const classAssignment = createClassAssignmentService({
    authStore,
    teacherStore,
    attendanceStore,
    studentStore,
  });

  function isStudentActive(s: { statusMutasi?: string }): boolean {
    const status = String(s.statusMutasi ?? 'AKTIF').trim().toUpperCase();
    return status !== 'KELUAR' && status !== 'LULUS';
  }

  function applyCompactedIdRemaps(idRemap: Record<string, string>): {
    removedSheetIds: string[];
    removedAccountIds: string[];
  } {
    if (!idRemap || Object.keys(idRemap).length === 0) {
      return { removedSheetIds: [], removedAccountIds: [] };
    }
    const attRes = attendanceStore.remapStudentIds(idRemap);
    extracurricularStore.remapStudentIds(idRemap);
    dapodikSyncStore.remapStudentIds(idRemap);
    const authRes = authStore.remapStudentIdsAndDedup(idRemap);
    return {
      removedSheetIds: attRes.removedSheetIds,
      removedAccountIds: authRes.removedAccountIds,
    };
  }

  function runDuplicateStudentAndAttendanceCompaction(): {
    removedStudentIds: string[];
    removedSheetIds: string[];
    removedAccountIds: string[];
  } {
    const studentCompact = studentStore.compactDuplicateStudents();
    const remapRes = applyCompactedIdRemaps(studentCompact.idRemap);
    const sheetCompact = attendanceStore.compactDuplicateSheets();
    return {
      removedStudentIds: studentCompact.removedIds,
      removedSheetIds: Array.from(
        new Set([...remapRes.removedSheetIds, ...sheetCompact.removedSheetIds])
      ),
      removedAccountIds: remapRes.removedAccountIds,
    };
  }

  function buildDeduplicatedStudentPool<
    T extends {
      id: string;
      nama: string;
      nisn: string;
      nipd: string;
      tanggalLahir: string;
      jk: string;
      nik?: string;
      ibu?: { nama?: string };
      updatedAt?: string;
      createdAt?: string;
    },
  >(items: T[]): Array<{ student: T; aliasIds: string[] }> {
    const result: Array<{ student: T; aliasIds: string[] }> = [];
    const seenIds = new Set<string>();
    for (const s of items) {
      if (!s || !s.id || seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      const existing = result.find((entry) => areSameStudentIdentity(entry.student, s));
      if (!existing) {
        result.push({ student: s, aliasIds: [s.id] });
      } else {
        existing.aliasIds.push(s.id);
      }
    }
    return result;
  }

  function resolveMergedSheetEntry(
    entries: Record<string, AttendanceStudentEntry> | undefined,
    aliasIds: string[]
  ): AttendanceStudentEntry | undefined {
    if (!entries) return undefined;
    let best: AttendanceStudentEntry | undefined;
    for (const sid of aliasIds) {
      const e = entries[sid];
      if (!e) continue;
      if (!best) {
        best = { status: e.status || '', note: e.note || '' };
      } else {
        best = {
          status: e.status || best.status,
          note: e.note || best.note,
        };
      }
    }
    return best;
  }

  function buildBridgeSnapshot(): BridgeSnapshotPayload {
    const settings = readSettings();
    const assets: BridgeAssetPayload[] = [];

    for (const slot of VALID_SLOTS) {
      const meta = settings.files[slot];
      if (!meta?.filename) continue;
      const safeName = path.basename(meta.filename);
      const fullPath = path.resolve(UPLOADS_DIR, safeName);
      if (!fullPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) {
        continue;
      }
      try {
        const buf = fs.readFileSync(fullPath);
        const mime = MIME_TO_EXT[meta.mimeType] ? meta.mimeType : 'image/png';
        const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
        if (dataUrl.length <= 900_000) {
          assets.push({
            slot,
            filename: safeName,
            originalName: meta.originalName || safeName,
            mimeType: mime,
            size: buf.length,
            dataUrl,
          });
        }
      } catch {
        // Skip unreadable file
      }
    }

    return {
      settings,
      assets,
      accounts: authStore.exportRawUsers(),
      students: studentStore.getAllRaw(),
      teachers: teacherStore.getAllRaw(),
      letters: letterStore.getAllRaw(),
      sppds: sppdStore.getAllRaw(),
      attendance: attendanceStore.getAllRaw(),
      extracurriculars: extracurricularStore.getAllRaw(),
      agendas: agendaStore.getAllRaw(),
      notifications: notificationStore.getAllRaw(),
      kgb: kgbStore.getAllRaw(),
      kgbFiles: kgbStore.exportFilePayloads(),
      dinasReports: dinasReportStore.getAllRaw(),
      finance: financeStore.getAllRaw(),
      sarpras: sarprasStore.getSnapshot(),
      schoolOps: schoolOpsStore.getSnapshot(),
      schoolDocFiles: schoolOpsStore.getDocumentSyncPayloads(),
      studentMutations: mutationStore.getSnapshot(),
      announcements: announcementStore.getSnapshot(),
      announcementFiles: announcementStore.getFileSyncPayloads(),
      workLinks: workLinkStore.getSnapshot(),
      nipdHistory: nipdValidationStore.getSnapshot(),
      proposals: proposalStore.getAllRaw(),
      notulen: notulenStore.getAllRaw(),
      academicData: academicStore.getSnapshot(),
      studentAffairs: studentAffairsStore.getSnapshot(),
      eduCalendar: calendarStore.getSnapshot(),
      rolePermissions: rolePermissionStore.getMatrix(),
      officialEduInfo: officialEduInfoStore.getSnapshot(),
    };
  }

  function applyBridgeRestore(incoming: Partial<BridgeRestoreIncoming>) {
    ensureStorageDirs();
    const rawIncoming = (incoming || {}) as Record<string, unknown>;
    const unwrappedIncoming =
      rawIncoming.snapshot &&
      typeof rawIncoming.snapshot === 'object' &&
      !Array.isArray(rawIncoming.snapshot)
        ? (rawIncoming.snapshot as Record<string, unknown>)
        : rawIncoming.data &&
            typeof rawIncoming.data === 'object' &&
            !Array.isArray(rawIncoming.data)
          ? (rawIncoming.data as Record<string, unknown>)
          : rawIncoming;
    const body = unwrappedIncoming as {
      settings?: Partial<SchoolSettings>;
      assets?: Array<{
        slot?: string;
        filename?: string;
        originalName?: string;
        mimeType?: string;
        size?: number;
        dataUrl?: string;
      }>;
      accounts?: unknown[];
      students?: unknown[];
      teachers?: unknown[];
      letters?: unknown[];
      sppds?: unknown[];
      attendance?: {
        homerooms?: Record<string, any>;
        sheets?: unknown[];
        ekskulSheets?: unknown[];
        audits?: unknown[];
      };
      extracurriculars?: unknown[];
      agendas?: {
        config?: Record<string, any>;
        items?: unknown[];
      };
      notifications?: unknown;
      kgb?: unknown;
      kgbFiles?: unknown;
      dinasReports?: unknown[];
      finance?: unknown[];
      sarpras?: Record<string, any>;
      schoolOps?: Record<string, any>;
      schoolDocFiles?: unknown[];
      studentMutations?: Record<string, any>;
      announcements?: Record<string, any>;
      announcementFiles?: unknown[];
      workLinks?: Record<string, any>;
      nipdHistory?: Record<string, any>;
      proposals?: unknown[];
      notulen?: unknown[];
      academicData?: Record<string, any>;
      studentAffairs?: Record<string, any>;
      eduCalendar?: Record<string, any>;
      rolePermissions?: Record<string, any>;
      officialEduInfo?: Record<string, any>;
    };

    const restoredFiles: Partial<Record<SchoolFileSlot, StoredFileMeta>> = {};
    if (Array.isArray(body.assets)) {
      for (const asset of body.assets) {
        if (!asset || typeof asset !== 'object') continue;
        const slot = String(asset.slot ?? '');
        if (!isValidSlot(slot)) continue;
        const dataUrl = String(asset.dataUrl ?? '');
        const match = /^data:(image\/(?:png|jpeg|jpg));base64,([A-Za-z0-9+/=]+)$/.exec(
          dataUrl
        );
        if (!match) continue;

        const mimeType = match[1];
        const ext = MIME_TO_EXT[mimeType] || 'png';
        const rawFilename = String(asset.filename ?? `${slot}.${ext}`);
        const safeBase = path
          .basename(rawFilename)
          .replace(/[^a-zA-Z0-9._-]/g, '_');
        const safeFilename = safeBase || `${slot}.${ext}`;
        const destPath = path.resolve(UPLOADS_DIR, safeFilename);
        if (!destPath.startsWith(UPLOADS_DIR + path.sep)) continue;

        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) continue;

        fs.writeFileSync(destPath, buffer);
        restoredFiles[slot] = {
          slot,
          filename: safeFilename,
          originalName: String(asset.originalName ?? safeFilename).slice(0, 200),
          mimeType,
          size: buffer.length,
          url: `/uploads/${safeFilename}`,
          updatedAt: new Date().toISOString(),
        };
      }
    }

    let settingsUpdated = false;
    const currentSettings = readSettings();
    const incomingSettings = body.settings;
    if (incomingSettings && typeof incomingSettings === 'object') {
      const localTime = currentSettings.updatedAt
        ? Date.parse(currentSettings.updatedAt) || 0
        : 0;
      const incomingTime = incomingSettings.updatedAt
        ? Date.parse(incomingSettings.updatedAt) || 0
        : 0;
      const localIsEmpty =
        !currentSettings.identity.schoolName &&
        !currentSettings.identity.city &&
        !currentSettings.identity.department &&
        !currentSettings.principal.name &&
        !currentSettings.operator.name;

      const nextFiles = { ...currentSettings.files };
      for (const slot of VALID_SLOTS) {
        if (!nextFiles[slot] && restoredFiles[slot]) {
          nextFiles[slot] = restoredFiles[slot]!;
          settingsUpdated = true;
        }
      }

      if (localIsEmpty || incomingTime > localTime) {
        const mergedSettings: SchoolSettings = {
          identity: {
            schoolName: String(
              incomingSettings.identity?.schoolName ??
                currentSettings.identity.schoolName
            ),
            city: String(
              incomingSettings.identity?.city ?? currentSettings.identity.city
            ),
            department: String(
              incomingSettings.identity?.department ??
                currentSettings.identity.department
            ),
            address: String(
              incomingSettings.identity?.address ??
                currentSettings.identity.address
            ),
            academicYear: String(
              incomingSettings.identity?.academicYear ??
                currentSettings.identity.academicYear
            ),
            semester:
              incomingSettings.identity?.semester === 'Genap'
                ? 'Genap'
                : incomingSettings.identity?.semester === 'Ganjil'
                  ? 'Ganjil'
                  : currentSettings.identity.semester ?? 'Ganjil',
            paperSize:
              incomingSettings.identity?.paperSize === 'F4'
                ? 'F4'
                : incomingSettings.identity?.paperSize === 'A4'
                  ? 'A4'
                  : currentSettings.identity.paperSize ?? 'A4',
          },
          principal: {
            name: String(
              incomingSettings.principal?.name ??
                currentSettings.principal.name
            ),
            position: String(
              incomingSettings.principal?.position ??
                currentSettings.principal.position
            ),
            nip: String(
              incomingSettings.principal?.nip ??
                currentSettings.principal.nip
            ),
          },
          operator: {
            name: String(
              incomingSettings.operator?.name ?? currentSettings.operator.name
            ),
            position: String(
              incomingSettings.operator?.position ??
                currentSettings.operator.position
            ),
            nip: String(
              incomingSettings.operator?.nip ?? currentSettings.operator.nip
            ),
          },
          files: {
            logo: restoredFiles.logo ?? nextFiles.logo,
            logoPemda: restoredFiles.logoPemda ?? nextFiles.logoPemda,
            kop: restoredFiles.kop ?? nextFiles.kop,
            ttd: restoredFiles.ttd ?? nextFiles.ttd,
            stempel: restoredFiles.stempel ?? nextFiles.stempel,
          },
          updatedAt:
            incomingSettings.updatedAt ||
            currentSettings.updatedAt ||
            new Date().toISOString(),
        };
        writeSettingsAtomic(mergedSettings);
        settingsUpdated = true;
      } else if (settingsUpdated) {
        writeSettingsAtomic({
          ...currentSettings,
          files: nextFiles,
          updatedAt: currentSettings.updatedAt || new Date().toISOString(),
        });
      }
    } else if (Object.keys(restoredFiles).length > 0) {
      const nextFiles = { ...currentSettings.files };
      for (const slot of VALID_SLOTS) {
        if (!nextFiles[slot] && restoredFiles[slot]) {
          nextFiles[slot] = restoredFiles[slot]!;
          settingsUpdated = true;
        }
      }
      if (settingsUpdated) {
        writeSettingsAtomic({
          ...currentSettings,
          files: nextFiles,
          updatedAt: currentSettings.updatedAt || new Date().toISOString(),
        });
      }
    }

    const accounts = authStore.restoreRawUsers(body.accounts || []);
    const students = studentStore.restoreRawStudents(body.students || []);
    const teachers = teacherStore.restoreRawTeachers(body.teachers || []);
    const letters = letterStore.restoreRawLetters(body.letters || []);
    const sppds = sppdStore.restoreRawSppds(body.sppds || []);
    const attendance = attendanceStore.restoreRawAttendance(
      body.attendance || {}
    );
    const extracurricularsRes = Array.isArray(body.extracurriculars)
      ? extracurricularStore.mergeSnapshot(body.extracurriculars as any[])
      : { restored: 0, updated: 0 };

    const postRestoreRemap = applyCompactedIdRemaps(students.idRemap || {});
    const extraCompact = runDuplicateStudentAndAttendanceCompaction();
    const compactedDeletedStudentIds = Array.from(
      new Set([...(students.removedIds || []), ...extraCompact.removedStudentIds])
    );
    const compactedDeletedAttendanceIds = Array.from(
      new Set([
        ...(attendance.removedSheetIds || []),
        ...postRestoreRemap.removedSheetIds,
        ...extraCompact.removedSheetIds,
      ])
    );
    const compactedDeletedAccountIds = Array.from(
      new Set([
        ...postRestoreRemap.removedAccountIds,
        ...extraCompact.removedAccountIds,
      ])
    );
    const agendas = agendaStore.restoreRawAgendas(body.agendas || {});
    const notifications = notificationStore.restoreRawNotifications(
      body.notifications
    );
    const kgb = kgbStore.restoreRawKgb(body.kgb, body.kgbFiles);
    const dinasReports = dinasReportStore.restoreRawReports(
      body.dinasReports || []
    );
    const financeRestored = Array.isArray(body.finance)
      ? financeStore.mergeFromCloud(body.finance as any[])
      : 0;
    const sarprasRestored =
      body.sarpras && typeof body.sarpras === 'object'
        ? sarprasStore.mergeSnapshot(body.sarpras as any)
        : 0;
    const schoolOpsRestored =
      body.schoolOps && typeof body.schoolOps === 'object'
        ? schoolOpsStore.mergeSnapshot(
            body.schoolOps as any,
            Array.isArray(body.schoolDocFiles) ? (body.schoolDocFiles as any[]) : undefined
          )
        : 0;
    const mutationsRes =
      body.studentMutations && typeof body.studentMutations === 'object'
        ? mutationStore.mergeSnapshot(body.studentMutations as any)
        : { configUpdated: false, restored: 0, updated: 0 };
    const announcementsRes =
      body.announcements && typeof body.announcements === 'object'
        ? announcementStore.mergeSnapshot(
            body.announcements as any,
            Array.isArray(body.announcementFiles)
              ? (body.announcementFiles as any[])
              : undefined
          )
        : { restored: 0, updated: 0 };
    const workLinksRes =
      body.workLinks && typeof body.workLinks === 'object'
        ? workLinkStore.mergeSnapshot(body.workLinks as any)
        : { restored: 0, updated: 0 };
    const nipdHistoryRes =
      body.nipdHistory && typeof body.nipdHistory === 'object'
        ? nipdValidationStore.mergeSnapshot(body.nipdHistory as any)
        : { restored: 0, updated: 0 };
    const proposalsRes = Array.isArray(body.proposals)
      ? proposalStore.restoreFromCloud(body.proposals as any[])
      : { restored: 0, updated: 0 };
    const notulenRes = Array.isArray(body.notulen)
      ? notulenStore.restoreFromCloud(body.notulen as any[])
      : { restored: 0, updated: 0 };
    const academicDataRes =
      body.academicData && typeof body.academicData === 'object'
        ? academicStore.restoreFromCloud(body.academicData as any)
        : { restored: 0, updated: 0 };
    const studentAffairsRes =
      body.studentAffairs && typeof body.studentAffairs === 'object'
        ? studentAffairsStore.restoreFromCloud(body.studentAffairs as any)
        : { restored: 0, updated: 0 };
    const eduCalendarRes =
      body.eduCalendar && typeof body.eduCalendar === 'object'
        ? calendarStore.restoreFromCloud(body.eduCalendar as any)
        : { restored: 0, updated: 0 };
    const rolePermissionsUpdated =
      body.rolePermissions && typeof body.rolePermissions === 'object'
        ? rolePermissionStore.restoreFromCloud(body.rolePermissions as any)
        : 0;
    const officialEduInfoUpdated =
      body.officialEduInfo && typeof body.officialEduInfo === 'object'
        ? officialEduInfoStore.restoreFromCloud(body.officialEduInfo as any)
        : 0;

    const totalRestoredCount =
      (settingsUpdated ? 1 : 0) +
      (accounts.restored || 0) +
      (accounts.updated || 0) +
      (students.restored || 0) +
      (students.updated || 0) +
      (teachers.restored || 0) +
      (teachers.updated || 0) +
      (letters.restored || 0) +
      (letters.updated || 0) +
      (sppds.restored || 0) +
      (sppds.updated || 0) +
      (attendance.homerooms || 0) +
      (attendance.sheetsRestored || 0) +
      (attendance.sheetsUpdated || 0) +
      (extracurricularsRes.restored || 0) +
      (extracurricularsRes.updated || 0) +
      (agendas.configUpdated ? 1 : 0) +
      (agendas.restored || 0) +
      (agendas.updated || 0) +
      (notifications.restored || 0) +
      (notifications.updated || 0) +
      (kgb.configUpdated ? 1 : 0) +
      (kgb.restored || 0) +
      (kgb.updated || 0) +
      (dinasReports.restored || 0) +
      (dinasReports.updated || 0) +
      financeRestored +
      sarprasRestored +
      schoolOpsRestored +
      (mutationsRes.configUpdated ? 1 : 0) +
      (mutationsRes.restored || 0) +
      (mutationsRes.updated || 0) +
      (announcementsRes.restored || 0) +
      (announcementsRes.updated || 0) +
      (workLinksRes.restored || 0) +
      (workLinksRes.updated || 0) +
      (nipdHistoryRes.restored || 0) +
      (nipdHistoryRes.updated || 0) +
      (proposalsRes.restored || 0) +
      (proposalsRes.updated || 0) +
      (notulenRes.restored || 0) +
      (notulenRes.updated || 0) +
      (academicDataRes.restored || 0) +
      (academicDataRes.updated || 0) +
      (studentAffairsRes.restored || 0) +
      (studentAffairsRes.updated || 0) +
      (eduCalendarRes.restored || 0) +
      (eduCalendarRes.updated || 0) +
      rolePermissionsUpdated +
      officialEduInfoUpdated;

    return {
      settingsUpdated,
      accounts,
      students,
      teachers,
      letters,
      sppds,
      attendance,
      extracurriculars: extracurricularsRes,
      agendas,
      notifications,
      kgb,
      dinasReports,
      finance: financeRestored,
      sarpras: sarprasRestored,
      schoolOps: schoolOpsRestored,
      studentMutations: mutationsRes,
      announcements: announcementsRes,
      workLinks: workLinksRes,
      nipdHistory: nipdHistoryRes,
      proposals: proposalsRes,
      notulen: notulenRes,
      academicData: academicDataRes,
      studentAffairs: studentAffairsRes,
      eduCalendar: eduCalendarRes,
      rolePermissions: rolePermissionsUpdated,
      officialEduInfo: officialEduInfoUpdated,
      compactedDeletedStudentIds,
      compactedDeletedAttendanceIds,
      compactedDeletedAccountIds,
      totalRestoredCount,
    };
  }

  const firestoreBridge = createFirestoreBridge({
    getSnapshot: buildBridgeSnapshot,
    applyIncomingRestore: (incoming) => {
      const restored = applyBridgeRestore(incoming);
      if (restored.compactedDeletedStudentIds.length > 0) {
        void firestoreBridge.deleteStudentsBulk(restored.compactedDeletedStudentIds);
      }
      if (restored.compactedDeletedAccountIds.length > 0) {
        void firestoreBridge.deleteAccountsBulk(restored.compactedDeletedAccountIds);
      }
      if (restored.compactedDeletedAttendanceIds.length > 0) {
        for (const sid of restored.compactedDeletedAttendanceIds) {
          void firestoreBridge.deleteAttendance(sid);
        }
      }
      return restored.totalRestoredCount;
    },
  });

  // Compact any pre-existing duplicate student records or duplicate attendance sheets on boot
  const bootCompaction = runDuplicateStudentAndAttendanceCompaction();
  if (
    bootCompaction.removedStudentIds.length > 0 ||
    bootCompaction.removedSheetIds.length > 0 ||
    bootCompaction.removedAccountIds.length > 0
  ) {
    if (bootCompaction.removedStudentIds.length > 0) {
      void firestoreBridge.deleteStudentsBulk(bootCompaction.removedStudentIds);
    }
    if (bootCompaction.removedAccountIds.length > 0) {
      void firestoreBridge.deleteAccountsBulk(bootCompaction.removedAccountIds);
    }
    for (const sid of bootCompaction.removedSheetIds) {
      void firestoreBridge.deleteAttendance(sid);
    }
    firestoreBridge.schedulePush();
  }

  const raporLegendCompaction = academicStore.compactRaporImportHistory();
  const raporUnmatchedRecovery = academicStore.recoverUnmatchedFromHistory();
  if (raporLegendCompaction.removedLegendRows > 0 || raporUnmatchedRecovery.recoveredCount > 0) {
    firestoreBridge.schedulePush();
  }

  const officialEduInfoService = createOfficialEduInfoService({
    store: officialEduInfoStore,
    onItemsUpdated: () => {
      firestoreBridge.schedulePush();
    },
  });

  const FIREBASE_ADMIN_EMAILS = new Set([
    'aiaplikasi2@gmail.com',
  ]);
  let cachedFirebaseProjectId: string | null = null;
  function getFirebaseProjectId(): string {
    if (cachedFirebaseProjectId !== null) return cachedFirebaseProjectId;
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
      };
      cachedFirebaseProjectId = String(raw.projectId ?? '').trim();
    } catch {
      cachedFirebaseProjectId = '';
    }
    return cachedFirebaseProjectId;
  }

  async function verifyFirebaseGoogleIdToken(
    idToken: string
  ): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
    const trimmed = idToken.trim();
    if (!trimmed) return null;
    const projectId = getFirebaseProjectId();
    if (!projectId) return null;
    const app = getApps().length ? getApp() : initAdminApp({ projectId });
    const decoded = await getAdminAuth(app).verifyIdToken(trimmed);
    return {
      uid: decoded.uid,
      email: String(decoded.email ?? '').trim().toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
    };
  }

  interface PendingImportPreview {
    userId: string;
    filename: string;
    rows: ParsedDapodikRowInternal[];
    expiresAt: number;
  }
  const importPreviewCache = new Map<string, PendingImportPreview>();

  interface PendingTeacherImportPreview {
    userId: string;
    filename: string;
    rows: ParsedTeacherRowInternal[];
    expiresAt: number;
  }
  const teacherImportPreviewCache = new Map<string, PendingTeacherImportPreview>();

  function pruneExpiredPreviews(): void {
    const now = Date.now();
    for (const [key, value] of importPreviewCache.entries()) {
      if (value.expiresAt <= now) {
        importPreviewCache.delete(key);
      }
    }
    for (const [key, value] of teacherImportPreviewCache.entries()) {
      if (value.expiresAt <= now) {
        teacherImportPreviewCache.delete(key);
      }
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOriginSet();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.trim()) {
      if (isOriginAllowed(req, origin, allowedOrigins)) {
        res.setHeader('Access-Control-Allow-Origin', origin.trim().replace(/\/+$/, ''));
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Filename, X-Firebase-Id-Token'
        );
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Vary', 'Origin');
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({
          error:
            'Origin tidak diizinkan oleh kebijakan CORS backend. Tambahkan domain Netlify Anda ke environment variable ALLOWED_ORIGINS di server backend.',
        });
        return;
      }
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  function extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) return token;
    }
    const cookies = parseCookies(req.headers.cookie);
    return cookies[SESSION_COOKIE_NAME] || null;
  }

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
    const token = extractToken(req);
    const user = authStore.getUserFromToken(token);
    if (!user || !token) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
      return;
    }
    req.authUser = classAssignment.enrichAuthUser(user);
    req.authToken = token;
    next();
  }

  const STAFF_ROLES: UserRole[] = [
    'OPERATOR',
    'ADMIN_SISTEM',
    'KEPALA_SEKOLAH',
    'TATA_USAHA',
    'GURU',
  ];

  function isAdminRole(role: UserRole): boolean {
    return role === 'OPERATOR' || role === 'ADMIN_SISTEM';
  }

  function isSchoolWideManagerRole(role: UserRole): boolean {
    return (
      role === 'OPERATOR' ||
      role === 'ADMIN_SISTEM' ||
      role === 'KEPALA_SEKOLAH' ||
      role === 'TATA_USAHA'
    );
  }

  type RoleCapabilityFlag =
    | 'canManageSettings'
    | 'canManageAccounts'
    | 'canManagePermissions'
    | 'canEditAcademic'
    | 'canEditStudents'
    | 'canEditOffice'
    | 'canApproveDocuments';

  function hasStaffCapability(
    role: UserRole,
    capability: RoleCapabilityFlag
  ): boolean {
    if (isAdminRole(role)) return true;
    const profile = rolePermissionStore.getProfileForRole(role);
    return Boolean(profile && profile[capability]);
  }

  function requireRole(role: UserRole) {
    return (req: AuthedRequest, res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
        return;
      }
      const allowed =
        role === 'OPERATOR'
          ? isAdminRole(req.authUser.role)
          : req.authUser.role === role;
      if (!allowed) {
        res.status(403).json({
          error: 'Akses ditolak. Anda tidak memiliki kewenangan untuk membuka sumber daya ini.',
        });
        return;
      }
      next();
    };
  }

  function requireRoles(...roles: UserRole[]) {
    return (req: AuthedRequest, res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
        return;
      }
      if (!roles.includes(req.authUser.role)) {
        res.status(403).json({
          error: 'Akses ditolak. Anda tidak memiliki kewenangan untuk membuka sumber daya ini.',
        });
        return;
      }
      next();
    };
  }

  function requireStaffPermission(
    menuId: AppMenuId,
    capability?: RoleCapabilityFlag
  ) {
    return (req: AuthedRequest, res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
        return;
      }
      if (!STAFF_ROLES.includes(req.authUser.role)) {
        res.status(403).json({
          error: 'Akses ditolak. Hanya akun pegawai/staf yang dapat mengakses menu ini.',
        });
        return;
      }
      if (isAdminRole(req.authUser.role)) {
        next();
        return;
      }
      const profile = rolePermissionStore.getProfileForRole(req.authUser.role);
      const hasMenu = Boolean(profile && profile.allowedMenus.includes(menuId));
      const hasCap = !capability || Boolean(profile && profile[capability]);
      if (!hasMenu || !hasCap) {
        res.status(403).json({
          error: 'Akses ditolak. Peran akun Anda tidak memiliki izin untuk aksi atau menu ini.',
        });
        return;
      }
      next();
    };
  }

  function getPublicSchoolInfo(): PublicSchoolInfo {
    const settings = readSettings();
    return {
      schoolName: settings.identity.schoolName,
      city: settings.identity.city,
      department: settings.identity.department,
      address: settings.identity.address,
      logoUrl: settings.files.logo?.url ?? null,
      logoPemdaUrl: settings.files.logoPemda?.url ?? null,
    };
  }

  // Serve saved uploaded files cleanly
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '365d',
      immutable: true,
    })
  );

  // Healthcheck endpoints for Railway, Cloud Run, and load balancers
  app.get(['/api/health', '/healthz'], (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'UP',
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Public school identity for Login page and Teacher dashboard header
  app.get('/api/school/public', (_req, res) => {
    res.json(getPublicSchoolInfo());
  });

  // Auth status check
  app.get('/api/auth/status', async (req, res) => {
    if (authStore.needsInitialOperatorSetup()) {
      await firestoreBridge.syncIfDue();
    }
    const token = extractToken(req);
    const rawUser = authStore.getUserFromToken(token);
    const user = rawUser ? classAssignment.enrichAuthUser(rawUser) : null;
    res.json({
      needsInitialSetup: authStore.needsInitialOperatorSetup(),
      authenticated: Boolean(user),
      user,
      permissions: user ? rolePermissionStore.getProfileForRole(user.role) : null,
      school: getPublicSchoolInfo(),
      cloudSync: firestoreBridge.getStatus(),
    });
  });

  // Initial Operator setup (only available when zero Operator accounts exist)
  app.post('/api/auth/setup-operator', express.json({ limit: '1mb' }), (req, res) => {
    try {
      const result = authStore.setupInitialOperator(req.body || {});
      setSessionCookie(req, res, result.token);
      firestoreBridge.schedulePush();
      res.status(201).json({
        ...result,
        permissions: rolePermissionStore.getProfileForRole(result.user.role),
      });
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal membuat akun Operator awal.' });
    }
  });

  // Login (Operator & Guru & Staf)
  app.post('/api/auth/login', express.json({ limit: '1mb' }), (req, res) => {
    try {
      const result = authStore.login({
        identifier: req.body?.identifier,
        password: req.body?.password,
        ip: getClientIp(req),
      });
      const cookieMaxAge =
        result.user.role === 'DASHBOARD_INFO' ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
      setSessionCookie(req, res, result.token, cookieMaxAge);
      const enrichedUser = classAssignment.enrichAuthUser(result.user);
      res.json({
        ...result,
        user: enrichedUser,
        permissions: rolePermissionStore.getProfileForRole(enrichedUser.role),
      });
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses login.' });
    }
  });

  // Logout
  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) {
      authStore.revokeSessionToken(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Current authenticated user profile
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: req.authUser,
      permissions: req.authUser
        ? rolePermissionStore.getProfileForRole(req.authUser.role)
        : null,
    });
  });

  function findLinkedTeacherForUser(user: AuthUser) {
    const allTeachers = teacherStore.getAllRaw();
    if (user.teacherRecordId) {
      const byRef = allTeachers.find((t) => t.id === user.teacherRecordId);
      if (byRef) return byRef;
    }
    const byLinked = allTeachers.find((t) => t.linkedAccountId === user.id);
    if (byLinked) return byLinked;
    const nip = user.nip.trim();
    if (nip) {
      const byNip = allTeachers.find((t) => t.nip.trim() === nip);
      if (byNip) return byNip;
    }
    return null;
  }

  // Get detailed own profile (account + masked linked TeacherRecord)
  app.get('/api/auth/me/profile', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req: AuthedRequest, res) => {
    try {
      const linked = findLinkedTeacherForUser(req.authUser!);
      const teacherProfile = linked
        ? teacherStore.getTeacherById(
            linked.id,
            req.authUser!.role,
            authStore.listTeacherAccounts()
          )
        : null;
      res.json({
        user: req.authUser,
        teacherProfile,
      });
    } catch {
      res.status(500).json({ error: 'Gagal memuat data profil pengguna.' });
    }
  });

  // Update own profile (Staff) and notify Admin on Guru profile updates
  app.put(
    '/api/auth/me/profile',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const linked = findLinkedTeacherForUser(req.authUser!);

        const { user: updatedAccount, changedFields: accountChanged } =
          authStore.updateOwnProfile(req.authUser!.id, {
            fullName:
              body.fullName !== undefined ? String(body.fullName ?? '') : undefined,
            nip: body.nip !== undefined ? String(body.nip ?? '') : undefined,
            email: body.email !== undefined ? String(body.email ?? '') : undefined,
          });

        let teacherProfile = null;
        let teacherChanged: string[] = [];
        if (linked) {
          const teacherInput =
            body.teacherProfile && typeof body.teacherProfile === 'object'
              ? (body.teacherProfile as Record<string, unknown>)
              : {};
          try {
            const teacherRes = teacherStore.updateTeacherSelfProfile(linked.id, {
              ...teacherInput,
              nama: updatedAccount.fullName,
              nip: updatedAccount.nip,
              email: updatedAccount.email,
            });
            teacherProfile = teacherRes.teacher;
            teacherChanged = teacherRes.changedFields;
          } catch (teacherErr) {
            // Rollback account update if teacher record validation fails (e.g. duplicate NIP)
            try {
              authStore.updateOwnProfile(req.authUser!.id, {
                fullName: req.authUser!.fullName,
                nip: req.authUser!.nip,
                email: req.authUser!.email,
              });
            } catch {
              // Ignore rollback failure
            }
            throw teacherErr;
          }
        }

        const enrichedUser = classAssignment.enrichAuthUser(updatedAccount);

        // Keep homeroom teacher metadata synchronized when Guru updates name/NIP
        if (enrichedUser.role === 'GURU' && enrichedUser.assignedClass) {
          const currentHm = attendanceStore.getSheet(
            new Date().toISOString().slice(0, 10),
            enrichedUser.assignedClass
          ).homeroom;
          if (
            currentHm &&
            (currentHm.teacherId === enrichedUser.id ||
              (linked && currentHm.teacherId === linked.id) ||
              !currentHm.teacherId)
          ) {
            attendanceStore.saveHomeroom({
              rombel: enrichedUser.assignedClass,
              teacherId: linked?.id ?? enrichedUser.teacherRecordId ?? enrichedUser.id,
              teacherName: enrichedUser.fullName,
              teacherNip: enrichedUser.nip,
            });
          }
        }

        if (enrichedUser.role === 'GURU') {
          extracurricularStore.syncTeacherDetails(
            linked?.id ?? enrichedUser.teacherRecordId ?? enrichedUser.id,
            enrichedUser.fullName,
            enrichedUser.nip
          );
        }

        const allChanged = Array.from(new Set([...accountChanged, ...teacherChanged]));
        if (enrichedUser.role === 'GURU' && allChanged.length > 0) {
          const actorName = enrichedUser.fullName || enrichedUser.username;
          notificationStore.createNotification({
            type: 'TEACHER_PROFILE_UPDATED',
            actorUserId: enrichedUser.id,
            actorName,
            actorUsername: enrichedUser.username,
            title: `Pembaruan Profil Guru: ${actorName}`,
            summary: `${actorName} memperbarui data profil pribadinya (${allChanged.join(', ')}).`,
            targetId: linked?.id ?? enrichedUser.id,
            targetName: actorName,
            changedFields: allChanged,
          });
        }

        firestoreBridge.schedulePush();
        res.json({
          user: enrichedUser,
          teacherProfile,
          changedFields: allChanged,
        });
      } catch (err) {
        if (err instanceof AuthError || err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui profil pengguna.' });
      }
    }
  );

  // Available classes & occupation status (All staff roles)
  app.get('/api/classes', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req: AuthedRequest, res) => {
    res.json({ classes: classAssignment.listClassOptions(req.authUser!) });
  });

  // Update Guru's own assigned class from Profil Guru (enforces 1 class per teacher & rejects duplicates)
  app.put(
    '/api/auth/me/class',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'),
    express.json({ limit: '256kb' }),
    (req: AuthedRequest, res) => {
      try {
        if (req.authUser!.role !== 'GURU') {
          res.status(403).json({
            error: 'Pengaturan kelas yang dipegang hanya berlaku untuk akun Guru.',
          });
          return;
        }
        const user = classAssignment.assignClassToAccount(
          req.authUser!.id,
          String(req.body?.assignedClass ?? '')
        );
        firestoreBridge.schedulePush();
        res.json({ user });
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof AuthError ||
          err instanceof TeacherStoreError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui kelas yang dipegang.' });
      }
    }
  );

  // Change own password (used for all Staff and Siswa accounts)
  app.post(
    '/api/auth/change-password',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU', 'SISWA'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const result = authStore.changeOwnPassword(req.authUser!.id, req.body || {});
        setSessionCookie(req, res, result.token);
        firestoreBridge.schedulePush();
        res.json({
          ...result,
          user: classAssignment.enrichAuthUser(result.user),
        });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengubah password akun.' });
      }
    }
  );

  function buildAppOrigin(req: Request): string {
    const forwardedHost = req.headers['x-forwarded-host'];
    const host =
      typeof forwardedHost === 'string' && forwardedHost.trim()
        ? forwardedHost.split(',')[0].trim()
        : req.get('host') || `localhost:${PORT}`;
    const proto = isHttpsRequest(req) ? 'https' : req.protocol || 'http';
    return `${proto}://${host}`;
  }

  async function deliverPasswordResetEmail(params: {
    toEmail: string;
    fullName: string;
    resetUrl: string;
  }): Promise<boolean> {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const emailFrom =
      process.env.EMAIL_FROM?.trim() || 'no-reply@administrasi-sekolah.local';
    if (resendKey) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.toEmail],
          subject: 'Reset Password Sistem Administrasi Sekolah',
          text: `Halo ${params.fullName},\n\nKlik tautan satu kali berikut (berlaku 30 menit) untuk mengatur ulang password Anda:\n${params.resetUrl}\n\nJika Anda tidak meminta reset password, abaikan pesan ini.`,
        }),
      });
      return resp.ok;
    }

    const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: params.toEmail,
          subject: 'Reset Password Sistem Administrasi Sekolah',
          fullName: params.fullName,
          resetUrl: params.resetUrl,
        }),
      });
      return resp.ok;
    }

    return false;
  }

  // Forgot Password (public, non-leaking response)
  app.post(
    '/api/auth/forgot-password',
    express.json({ limit: '1mb' }),
    async (req, res) => {
      const email = String(req.body?.email ?? '').trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
        return;
      }

      const genericMessage =
        'Jika email tersebut terdaftar pada akun aktif, tautan reset password telah dikirim (berlaku 30 menit, satu kali pakai).';

      try {
        const user = authStore.findActiveUserByEmail(email);
        if (!user) {
          res.json({ ok: true, message: genericMessage });
          return;
        }

        const { rawToken } = authStore.issueResetTokenForUser(user.id);
        const resetUrl = `${buildAppOrigin(req)}/reset-password?token=${encodeURIComponent(
          rawToken
        )}`;

        const delivered = await deliverPasswordResetEmail({
          toEmail: user.email,
          fullName: user.fullName,
          resetUrl,
        });

        const hasExternalMailer = Boolean(
          process.env.RESEND_API_KEY?.trim() || process.env.EMAIL_WEBHOOK_URL?.trim()
        );

        res.json({
          ok: true,
          message: genericMessage,
          ...(hasExternalMailer && delivered ? {} : { previewResetUrl: resetUrl }),
        });
      } catch {
        res.json({ ok: true, message: genericMessage });
      }
    }
  );

  // Validate one-time reset token
  app.get('/api/auth/reset-password/validate', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const result = authStore.validatePasswordResetToken(token);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // Confirm password reset using one-time token
  app.post(
    '/api/auth/reset-password/confirm',
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        authStore.confirmPasswordReset(req.body || {});
        firestoreBridge.schedulePush();
        res.json({
          ok: true,
          message:
            'Password berhasil diperbarui. Silakan login kembali menggunakan password baru Anda.',
        });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengatur ulang password.' });
      }
    }
  );

  // Teacher Account Management (Manajemen Akun)
  app.get('/api/teacher-accounts', requireAuth, requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'), (_req, res) => {
    res.json({
      accounts: classAssignment.enrichTeacherAccountList(
        authStore.listTeacherAccounts()
      ),
    });
  });

  app.post(
    '/api/teacher-accounts',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const body = req.body || {};
        const teacherRecordId =
          typeof body.teacherRecordId === 'string' && body.teacherRecordId.trim()
            ? body.teacherRecordId.trim()
            : null;
        let requestedClass =
          body.assignedClass !== undefined ? String(body.assignedClass ?? '').trim() : '';
        if (body.assignedClass === undefined && teacherRecordId) {
          const linkedTeacher = teacherStore
            .getAllRaw()
            .find((t) => t.id === teacherRecordId);
          requestedClass = String(linkedTeacher?.assignedClass ?? '').trim();
        }
        if (requestedClass) {
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: requestedClass,
            actorTeacherId: teacherRecordId,
            actorNip: String(body.nip ?? ''),
            actorName: String(body.fullName ?? ''),
          });
        }

        const created = authStore.createTeacherAccount({
          ...body,
          assignedClass: requestedClass,
        });
        if (created.teacherRecordId) {
          try {
            teacherStore.setLinkedAccountId(created.teacherRecordId, created);
          } catch {
            // Keep account creation atomic even if optional teacher link skipped
          }
        }
        if (requestedClass || created.teacherRecordId) {
          classAssignment.assignClassToAccount(created.id, requestedClass);
        }
        const enriched =
          classAssignment
            .enrichTeacherAccountList(authStore.listTeacherAccounts())
            .find((a) => a.id === created.id) || created;
        firestoreBridge.schedulePush();
        res.status(201).json({ account: enriched });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan akun guru.' });
      }
    }
  );

  app.post(
    '/api/teacher-accounts/generate-all',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const result = authStore.generateAccountsForTeachers(
          teacherStore.getAllRaw(),
          req.body?.defaultPassword
        );
        const links = result.createdAccounts
          .filter((a) => Boolean(a.teacherRecordId))
          .map((a) => ({ teacherId: a.teacherRecordId!, accountId: a.id }));
        if (links.length > 0) {
          try {
            teacherStore.setLinkedAccountIdsBatch(links);
          } catch {
            // Keep created accounts atomic even if teacher link batch fails
          }
        }
        firestoreBridge.schedulePush();
        res.status(201).json(result);
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal generate akun guru & tendik.' });
      }
    }
  );

  app.put(
    '/api/teacher-accounts/:id',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const body = req.body || {};
        if (body.assignedClass !== undefined) {
          const existingAcc = authStore.getUserById(req.params.id);
          if (!existingAcc || existingAcc.role !== 'GURU') {
            res.status(404).json({ error: 'Akun guru tidak ditemukan.' });
            return;
          }
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: String(body.assignedClass ?? ''),
            actorAccountId: existingAcc.id,
            actorTeacherId: existingAcc.teacherRecordId ?? null,
            actorNip: String(body.nip ?? existingAcc.nip),
            actorName: String(body.fullName ?? existingAcc.fullName),
          });
        }

        const account = authStore.updateTeacherAccount(req.params.id, body);
        if (body.assignedClass !== undefined) {
          classAssignment.assignClassToAccount(
            req.params.id,
            String(body.assignedClass ?? '')
          );
        }
        const enriched =
          classAssignment
            .enrichTeacherAccountList(authStore.listTeacherAccounts())
            .find((a) => a.id === req.params.id) || account;
        firestoreBridge.schedulePush();
        res.json({ account: enriched });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui akun guru.' });
      }
    }
  );

  app.post(
    '/api/teacher-accounts/:id/reset-password',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const account = authStore.resetTeacherPassword(req.params.id, {
          password: req.body?.password,
          confirmPassword: req.body?.confirmPassword,
          mustChangePassword: Boolean(req.body?.mustChangePassword),
        });
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengatur ulang password guru.' });
      }
    }
  );

  app.post(
    '/api/teacher-accounts/:id/reset-link',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    async (req, res) => {
      try {
        const issued = authStore.createPasswordResetForTeacher(req.params.id);
        const resetUrl = `${buildAppOrigin(req)}/reset-password?token=${encodeURIComponent(
          issued.rawToken
        )}`;
        let emailSent = false;
        if (issued.teacher.email) {
          emailSent = await deliverPasswordResetEmail({
            toEmail: issued.teacher.email,
            fullName: issued.teacher.fullName,
            resetUrl,
          }).catch(() => false);
        }
        res.json({
          ok: true,
          resetUrl,
          expiresAt: issued.expiresAt,
          emailSent,
        });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat tautan reset password.' });
      }
    }
  );

  app.patch(
    '/api/teacher-accounts/:id/status',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const status = req.body?.status === 'INACTIVE' ? 'INACTIVE' : req.body?.status === 'ACTIVE' ? 'ACTIVE' : null;
        if (!status) {
          res.status(400).json({ error: 'Status akun tidak valid.' });
          return;
        }
        const account = authStore.setTeacherStatus(req.params.id, status);
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengubah status akun guru.' });
      }
    }
  );

  app.delete(
    '/api/teacher-accounts/:id',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (req, res) => {
      try {
        const existingUser = authStore.getUserById(req.params.id);
        authStore.deleteTeacherAccount(req.params.id);
        classAssignment.cleanupOnAccountDelete(existingUser);
        void firestoreBridge.deleteAccount(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus akun guru dari server.' });
      }
    }
  );

  // GET current school settings (All staff roles read-only; writes stay Operator/Admin)
  app.get('/api/settings', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (_req, res) => {
    const settings = readSettings();
    res.json(settings);
  });

  // PUT update text settings
  app.put('/api/settings', requireAuth, requireStaffPermission('pengaturan', 'canManageSettings'), express.json({ limit: '1mb' }), (req, res) => {
    try {
      const current = readSettings();
      const body = req.body as Partial<SchoolSettings>;

      const updated: SchoolSettings = {
        ...current,
        identity: body.identity
          ? {
              schoolName: String(body.identity.schoolName ?? ''),
              city: String(body.identity.city ?? ''),
              department: String(body.identity.department ?? ''),
              address: String(body.identity.address ?? ''),
              academicYear: String(body.identity.academicYear ?? ''),
              semester: body.identity.semester === 'Genap' ? 'Genap' : 'Ganjil',
              paperSize: body.identity.paperSize === 'F4' ? 'F4' : 'A4',
            }
          : current.identity,
        principal: body.principal
          ? {
              name: String(body.principal.name ?? ''),
              position: String(body.principal.position ?? ''),
              nip: String(body.principal.nip ?? ''),
            }
          : current.principal,
        operator: body.operator
          ? {
              name: String(body.operator.name ?? ''),
              position: String(body.operator.position ?? ''),
              nip: String(body.operator.nip ?? ''),
            }
          : current.operator,
        updatedAt: new Date().toISOString(),
      };

      writeSettingsAtomic(updated);
      firestoreBridge.schedulePush();
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan pengaturan sekolah.' });
    }
  });

  // POST upload & save file for a specific slot
  app.post(
    '/api/settings/files/:slot',
    requireAuth,
    requireStaffPermission('pengaturan', 'canManageSettings'),
    express.raw({ type: ['image/png', 'image/jpeg', 'image/jpg'], limit: '10mb' }),
    (req, res) => {
      const { slot } = req.params;
      if (!isValidSlot(slot)) {
        res.status(400).json({ error: 'Jenis file tidak valid.' });
        return;
      }

      const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const ext = MIME_TO_EXT[contentType];
      if (!ext) {
        res.status(400).json({ error: 'Format file harus PNG, JPG, atau JPEG.' });
        return;
      }

      const buffer = req.body as Buffer;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        res.status(400).json({ error: 'File gambar kosong atau tidak terbaca.' });
        return;
      }

      try {
        const current = readSettings();
        const previousFile = current.files[slot];

        const rawHeaderName = req.headers['x-filename'];
        const decodedOriginalName =
          typeof rawHeaderName === 'string'
            ? decodeURIComponent(rawHeaderName)
            : `${slot}.${ext}`;
        const safeOriginalName = path.basename(decodedOriginalName).slice(0, 120);

        const newFilename = `${slot}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const destPath = path.resolve(UPLOADS_DIR, newFilename);

        // Write new file first before modifying metadata or deleting old file
        fs.writeFileSync(destPath, buffer);

        const newMeta: StoredFileMeta = {
          slot,
          filename: newFilename,
          originalName: safeOriginalName,
          mimeType: contentType,
          size: buffer.length,
          url: `/uploads/${newFilename}`,
          updatedAt: new Date().toISOString(),
        };

        const updated: SchoolSettings = {
          ...current,
          files: {
            ...current.files,
            [slot]: newMeta,
          },
          updatedAt: new Date().toISOString(),
        };

        writeSettingsAtomic(updated);

        // Only remove previous file after new file and settings JSON are safely committed
        if (previousFile) {
          removeUploadedFile(previousFile);
        }

        firestoreBridge.schedulePush();
        res.json(updated);
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan file ke penyimpanan.' });
      }
    }
  );

  // DELETE saved file for a specific slot
  app.delete('/api/settings/files/:slot', requireAuth, requireStaffPermission('pengaturan', 'canManageSettings'), (req, res) => {
    const { slot } = req.params;
    if (!isValidSlot(slot)) {
      res.status(400).json({ error: 'Jenis file tidak valid.' });
      return;
    }

    try {
      const current = readSettings();
      const existingFile = current.files[slot];

      const updated: SchoolSettings = {
        ...current,
        files: {
          ...current.files,
          [slot]: null,
        },
        updatedAt: new Date().toISOString(),
      };

      writeSettingsAtomic(updated);
      removeUploadedFile(existingFile);

      void firestoreBridge.deleteAsset(slot);
      firestoreBridge.schedulePush();
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Gagal menghapus file dari penyimpanan.' });
    }
  });

  // =========================================================================
  // STUDENT DATA & DAPODIK IMPORT ROUTES
  // =========================================================================

  // List students (School managers see all; GURU strictly isolated to assignedClass)
  app.get('/api/students', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req: AuthedRequest, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const rombel = typeof req.query.rombel === 'string' ? req.query.rombel : '';

    if (req.authUser!.role === 'GURU') {
      const assigned = classAssignment.getEffectiveAssignedClassForAccount(
        req.authUser!
      );
      if (!assigned) {
        res.json({ totalAll: 0, rombels: [], students: [] });
        return;
      }
      if (
        rombel.trim() &&
        normalizeClassKey(rombel) !== normalizeClassKey(assigned)
      ) {
        res.status(403).json({
          error: `Akses ditolak. Guru hanya dapat mengakses data siswa kelas "${assigned}".`,
        });
        return;
      }
      const classAll = studentStore.listStudents({ rombel: assigned });
      const filtered = studentStore.listStudents({ search, rombel: assigned });
      res.json({
        totalAll: classAll.students.length,
        rombels: [assigned],
        students: filtered.students,
      });
      return;
    }

    res.json(studentStore.listStudents({ search, rombel }));
  });

  // Get single student profile grouped (Managers unmasked, GURU masked sensitive IDs & class isolated)
  app.get('/api/students/:id', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req: AuthedRequest, res) => {
    try {
      const student = studentStore.getStudentById(
        req.params.id,
        req.authUser!.role
      );
      if (req.authUser!.role === 'GURU') {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (!assigned) {
          res.status(403).json({
            error: 'Anda belum memilih kelas yang dipegang di menu Profil.',
          });
          return;
        }
        if (normalizeClassKey(student.rombelSaatIni) !== normalizeClassKey(assigned)) {
          res.status(403).json({
            error: `Akses ditolak. Siswa ini berada di kelas ${student.rombelSaatIni || '-'}, sedangkan Anda hanya memegang kelas ${assigned}.`,
          });
          return;
        }
      }
      res.json({ student });
    } catch (err) {
      if (err instanceof StudentStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat profil siswa.' });
    }
  });

  // Create student manually (Operator, Admin, or permitted Tata Usaha)
  app.post(
    '/api/students',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    express.json({ limit: '1mb' }),
    async (req: AuthedRequest, res) => {
      try {
        const result = await nipdValidationStore.withNipdLock(async () => {
          const body = { ...(req.body || {}) };
          const settings = readSettings();
          const academicYear = settings.identity.academicYear || '';
          const allStudents = studentStore.getAllRaw();
          const mutations = mutationStore.getSnapshot().items;
          const actorName =
            req.authUser?.fullName || req.authUser?.username || 'Operator';

          if (body.autoGenerateNipd && !String(body.nipd ?? '').trim()) {
            const cleanNisn = String(body.nisn ?? '').trim();
            const prior = cleanNisn
              ? nipdValidationStore.findPriorNipdByNisn(
                  cleanNisn,
                  allStudents,
                  mutations,
                  nipdValidationStore.getSnapshot().ledger
                )
              : null;
            if (prior?.nipd) {
              body.nipd = prior.nipd;
            } else {
              const yearCode = parseAcademicYearCode(academicYear);
              const classCode = deriveEntryClassCode(String(body.rombelSaatIni ?? ''));
              const next = nipdValidationStore.computeNextSequenceForCombo(
                yearCode,
                classCode,
                allStudents,
                mutations,
                nipdValidationStore.getSnapshot().ledger
              );
              body.nipd = next.nipd;
            }
          }

          const student = studentStore.createStudent(body);
          if (student.nipd.trim()) {
            nipdValidationStore.registerIssuedNipd({
              nipd: student.nipd,
              studentId: student.id,
              studentName: student.nama,
              nisn: student.nisn,
              entryType: 'SISWA_BARU',
              originSchool: student.sekolahAsal,
              academicYear,
              targetClass: student.rombelSaatIni,
              issuedBy: actorName,
              auditAction: 'GENERATE_NEW',
              auditReason: 'Pembuatan NIPD saat tambah siswa baru',
            });
          }
          return student;
        });

        firestoreBridge.schedulePush();
        res.status(201).json({ student: result });
      } catch (err) {
        if (err instanceof StudentStoreError || err instanceof NipdValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan data siswa.' });
      }
    }
  );

  // Update student (Managers edit per permission; GURU isolated to assignedClass & triggers notification)
  app.put(
    '/api/students/:id',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum memilih kelas yang dipegang di menu Profil.',
            });
            return;
          }
          const existing = studentStore.getStudentById(req.params.id, 'OPERATOR');
          if (
            normalizeClassKey(existing.rombelSaatIni) !==
            normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Akses ditolak. Siswa ini berada di kelas ${existing.rombelSaatIni || '-'}, sedangkan Anda hanya memegang kelas ${assigned}.`,
            });
            return;
          }

          const { student, changedFields } = studentStore.updateStudentWithAudit(
            req.params.id,
            req.body || {},
            {
              actorRole: 'GURU',
              lockedRombel: existing.rombelSaatIni,
            }
          );

          if (changedFields.length > 0) {
            const actorName =
              req.authUser!.fullName || req.authUser!.username || 'Guru';
            notificationStore.createNotification({
              type: 'STUDENT_UPDATED',
              actorUserId: req.authUser!.id,
              actorName,
              actorUsername: req.authUser!.username,
              title: `Perubahan Data Siswa: ${student.nama}`,
              summary: `${actorName} memperbarui data siswa ${student.nama} (${student.rombelSaatIni || assigned}): ${changedFields.join(', ')}.`,
              targetId: student.id,
              targetName: student.nama,
              changedFields,
            });
          }

          firestoreBridge.schedulePush();
          res.json({ student, changedFields });
          return;
        }

        if (!hasStaffCapability(req.authUser!.role, 'canEditStudents')) {
          res.status(403).json({
            error: 'Akses ditolak. Peran akun Anda hanya memiliki izin baca pada data siswa.',
          });
          return;
        }

        const existingBeforeUpdate = studentStore.getStudentById(
          req.params.id,
          'OPERATOR'
        );
        const student = studentStore.updateStudent(req.params.id, req.body || {});
        mutationStore.syncStudentIdentifiers(student.id, {
          nipd: student.nipd,
          nisn: student.nisn,
          studentName: student.nama,
        });
        letterStore.syncStudentIdentifiers(student.id, {
          nipd: student.nipd,
          nisn: student.nisn,
          studentName: student.nama,
        });
        authStore.syncStudentAccountIdentity(student.id, {
          fullName: student.nama,
          nisn: student.nisn,
          nipd: student.nipd,
          assignedClass: student.rombelSaatIni,
        });
        const newNipdTrimmed = student.nipd.trim();
        if (
          newNipdTrimmed &&
          newNipdTrimmed !== existingBeforeUpdate.nipd.trim()
        ) {
          const settings = readSettings();
          const alreadyInLedger = nipdValidationStore
            .getSnapshot()
            .ledger.some(
              (entry) =>
                entry.studentId === student.id &&
                entry.nipd.trim().toUpperCase() === newNipdTrimmed.toUpperCase()
            );
          if (!alreadyInLedger) {
            nipdValidationStore.registerIssuedNipd({
              nipd: newNipdTrimmed,
              studentId: student.id,
              studentName: student.nama,
              nisn: student.nisn,
              entryType: existingBeforeUpdate.nipd.trim() ? 'REPAIR' : 'EXISTING',
              originSchool: student.sekolahAsal,
              academicYear: settings.identity.academicYear || '',
              targetClass: student.rombelSaatIni,
              issuedBy:
                req.authUser?.fullName || req.authUser?.username || 'Operator',
              auditAction: existingBeforeUpdate.nipd.trim()
                ? 'REPAIR_NIPD'
                : 'GENERATE_NEW',
              auditReason: 'Pembaruan NIPD melalui menu Data Siswa',
            });
          }
        }
        firestoreBridge.schedulePush();
        res.json({ student });
      } catch (err) {
        if (err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data siswa.' });
      }
    }
  );

  // Delete ALL students
  app.delete(
    '/api/students',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    (_req, res) => {
      try {
        const deletedStudentIds = studentStore.deleteAllStudents();
        const deletedAccountIds = authStore.deleteAllStudentAccounts();
        void firestoreBridge.deleteStudentsBulk(deletedStudentIds);
        void firestoreBridge.deleteAccountsBulk(deletedAccountIds);
        res.json({
          ok: true,
          deletedStudents: deletedStudentIds.length,
          deletedAccounts: deletedAccountIds.length,
          deletedStudentIds,
          deletedAccountIds,
        });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus seluruh data siswa.' });
      }
    }
  );

  // Delete student
  app.delete(
    '/api/students/:id',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    (req, res) => {
      try {
        const studentAccounts = authStore
          .listStudentAccounts()
          .filter((a) => a.studentRecordId === req.params.id);
        studentStore.deleteStudent(req.params.id);
        for (const acc of studentAccounts) {
          try {
            authStore.deleteStudentAccount(acc.id);
            void firestoreBridge.deleteAccount(acc.id);
          } catch {
            // Ignore missing account
          }
        }
        void firestoreBridge.deleteStudent(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data siswa.' });
      }
    }
  );

  // Batch promote / move rombel
  app.post(
    '/api/students/promote-rombel',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const settings = readSettings();
        const result = studentStore.promoteRombel({
          sourceRombel: String(req.body?.sourceRombel ?? ''),
          targetRombel: String(req.body?.targetRombel ?? ''),
          studentIds: Array.isArray(req.body?.studentIds)
            ? req.body.studentIds.map((x: unknown) => String(x ?? ''))
            : undefined,
          academicYear: settings.identity.academicYear,
        });
        for (const s of studentStore.getAllRaw()) {
          if (
            s.rombelSaatIni.trim().toLowerCase() ===
            result.targetRombel.trim().toLowerCase()
          ) {
            authStore.syncStudentAccountIdentity(s.id, {
              assignedClass: s.rombelSaatIni,
            });
          }
        }
        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memproses kenaikan kelas / pemindahan rombel.' });
      }
    }
  );

  // Preview Dapodik Excel upload in memory
  app.post(
    '/api/students/import/preview',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    express.raw({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'application/octet-stream',
      ],
      limit: '15mb',
    }),
    (req: AuthedRequest, res) => {
      const rawNameHeader = req.headers['x-filename'];
      const filename =
        typeof rawNameHeader === 'string'
          ? path.basename(decodeURIComponent(rawNameHeader))
          : 'dapodik.xlsx';

      const lower = filename.toLowerCase();
      if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
        res
          .status(400)
          .json({ error: 'Format file tidak didukung. Gunakan file XLSX atau XLS.' });
        return;
      }

      const buffer = req.body as Buffer;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        res.status(400).json({ error: 'File Excel kosong atau tidak terbaca.' });
        return;
      }

      try {
        pruneExpiredPreviews();
        const existing = studentStore.getAllRaw();
        const parsed = parseDapodikExcelBuffer(buffer, filename, existing);

        const previewId = crypto.randomUUID();
        importPreviewCache.set(previewId, {
          userId: req.authUser!.id,
          filename,
          rows: parsed.rows,
          expiresAt: Date.now() + 1000 * 60 * 20, // 20 minutes
        });

        res.json({
          previewId,
          filename,
          sheetName: parsed.sheetName,
          totalColumnsDetected: parsed.totalColumnsDetected,
          summary: parsed.summary,
          rows: parsed.rows.map((r) => r.preview),
        });
      } catch (err) {
        if (err instanceof DapodikParseError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memeriksa file Excel Dapodik.' });
      }
    }
  );

  // Commit previewed Dapodik import to database
  app.post(
    '/api/students/import/commit',
    requireAuth,
    requireStaffPermission('siswa', 'canEditStudents'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      pruneExpiredPreviews();
      const previewId = String(req.body?.previewId ?? '').trim();
      if (!previewId) {
        res.status(400).json({ error: 'Sesi preview import tidak valid.' });
        return;
      }

      const entry = importPreviewCache.get(previewId);
      if (!entry || entry.userId !== req.authUser!.id) {
        res.status(404).json({
          error:
            'Sesi preview sudah kedaluwarsa atau tidak ditemukan. Silakan periksa ulang file Excel.',
        });
        return;
      }

      const rawMode = String(req.body?.conflictMode ?? 'INSERT_NEW_ONLY');
      const conflictMode: ImportConflictMode =
        rawMode === 'UPDATE_EXISTING' || rawMode === 'SKIP_DUPLICATES'
          ? rawMode
          : 'INSERT_NEW_ONLY';

      const rawDecisions = req.body?.perRowDecisions;
      const perRowDecisions: Record<number, RowImportDecision> = {};
      if (rawDecisions && typeof rawDecisions === 'object') {
        for (const [k, v] of Object.entries(rawDecisions as Record<string, unknown>)) {
          const rowNum = Number(k);
          if (
            Number.isInteger(rowNum) &&
            (v === 'AUTO' || v === 'INSERT' || v === 'UPDATE' || v === 'SKIP')
          ) {
            perRowDecisions[rowNum] = v;
          }
        }
      }

      try {
        const result = studentStore.commitDapodikImport({
          rows: entry.rows,
          conflictMode,
          perRowDecisions,
        });
        importPreviewCache.delete(previewId);
        nipdValidationStore.runValidationScan({
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
          defaultAcademicYear: readSettings().identity.academicYear || '',
          persistTimestamp: true,
        });
        firestoreBridge.schedulePush();
        res.json(result);
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan hasil import data siswa.' });
      }
    }
  );

  // =========================================================================
  // TEACHER MASTER DATA (DATA GURU) & EXCEL IMPORT/EXPORT ROUTES
  // =========================================================================

  // List teachers (All staff roles)
  app.get('/api/teachers', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const statusKepegawaian =
      typeof req.query.statusKepegawaian === 'string'
        ? req.query.statusKepegawaian
        : '';
    const jenisPtk =
      typeof req.query.jenisPtk === 'string' ? req.query.jenisPtk : '';
    const accounts = authStore.listTeacherAccounts();
    res.json(
      teacherStore.listTeachers(
        { search, statusKepegawaian, jenisPtk },
        accounts
      )
    );
  });

  // Teacher dropdown data for Pengaturan -> Tambah Akun Guru (Admin / Pengelola Akun)
  app.get(
    '/api/teachers/for-account-creation',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (_req, res) => {
      const accounts = authStore.listTeacherAccounts();
      res.json({
        teachers: teacherStore.listForAccountCreation(accounts),
      });
    }
  );

  // Download Excel Template matching Daftar guru header row 5
  app.get(
    '/api/teachers/template',
    requireAuth,
    requireStaffPermission('guru'),
    (_req, res) => {
      try {
        const settings = readSettings();
        const buffer = buildTeacherExcelWorkbookBuffer([], settings.identity);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="template-import-data-guru.xlsx"'
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat template Excel Data Guru.' });
      }
    }
  );

  // Export all stored Data Guru to Excel (All staff permitted to view Guru/Tendik)
  app.get(
    '/api/teachers/export',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'),
    (_req, res) => {
      try {
        const settings = readSettings();
        const allTeachers = teacherStore.getAllRaw();
        const buffer = buildTeacherExcelWorkbookBuffer(
          allTeachers,
          settings.identity
        );
        const safeSchool = (settings.identity.schoolName || 'sekolah')
          .replace(/[^a-zA-Z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase();
        const dateStr = new Date().toISOString().slice(0, 10);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="data-guru-${safeSchool || 'sekolah'}-${dateStr}.xlsx"`
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal mengekspor data guru ke Excel.' });
      }
    }
  );

  // Preview uploaded Teacher Excel file in memory
  app.post(
    '/api/teachers/import/preview',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.raw({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'application/octet-stream',
      ],
      limit: '15mb',
    }),
    (req: AuthedRequest, res) => {
      const rawNameHeader = req.headers['x-filename'];
      const filename =
        typeof rawNameHeader === 'string'
          ? path.basename(decodeURIComponent(rawNameHeader))
          : 'daftar-guru.xlsx';

      const lower = filename.toLowerCase();
      if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
        res.status(400).json({
          error: 'Format file tidak didukung. Gunakan file Excel (.xlsx / .xls).',
        });
        return;
      }

      const buffer = req.body as Buffer;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        res.status(400).json({ error: 'File Excel kosong atau tidak terbaca.' });
        return;
      }

      try {
        pruneExpiredPreviews();
        const existing = teacherStore.getAllRaw();
        const parsed = parseTeacherExcelBuffer(buffer, filename, existing);

        const previewId = crypto.randomUUID();
        teacherImportPreviewCache.set(previewId, {
          userId: req.authUser!.id,
          filename,
          rows: parsed.rows,
          expiresAt: Date.now() + 1000 * 60 * 20, // 20 minutes
        });

        res.json({
          previewId,
          filename,
          sheetName: parsed.sheetName,
          headerRowNumber: parsed.headerRowNumber,
          detectedColumns: parsed.detectedColumns,
          summary: parsed.summary,
          rows: parsed.rows.map((r) => r.preview),
        });
      } catch (err) {
        if (err instanceof TeacherExcelParseError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memeriksa file Excel Data Guru.' });
      }
    }
  );

  // Commit previewed Teacher Excel import to server database
  app.post(
    '/api/teachers/import/commit',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      pruneExpiredPreviews();
      const previewId = String(req.body?.previewId ?? '').trim();
      if (!previewId) {
        res.status(400).json({ error: 'Sesi preview import guru tidak valid.' });
        return;
      }

      const entry = teacherImportPreviewCache.get(previewId);
      if (!entry || entry.userId !== req.authUser!.id) {
        res.status(404).json({
          error:
            'Sesi preview sudah kedaluwarsa atau tidak ditemukan. Silakan periksa ulang file Excel.',
        });
        return;
      }

      const rawMode = String(req.body?.conflictMode ?? 'SKIP_EXISTING');
      const conflictMode: TeacherImportConflictMode =
        rawMode === 'UPDATE_EXISTING' || rawMode === 'INSERT_NEW_ONLY'
          ? rawMode
          : 'SKIP_EXISTING';

      const rawDecisions = req.body?.perRowDecisions;
      const perRowDecisions: Record<number, TeacherRowImportDecision> = {};
      if (rawDecisions && typeof rawDecisions === 'object') {
        for (const [k, v] of Object.entries(rawDecisions as Record<string, unknown>)) {
          const rowNum = Number(k);
          if (
            Number.isInteger(rowNum) &&
            (v === 'AUTO' || v === 'INSERT' || v === 'UPDATE' || v === 'SKIP')
          ) {
            perRowDecisions[rowNum] = v;
          }
        }
      }

      try {
        const result = teacherStore.commitTeacherImport({
          rows: entry.rows,
          conflictMode,
          perRowDecisions,
        });
        teacherImportPreviewCache.delete(previewId);
        firestoreBridge.schedulePush();
        res.json(result);
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan hasil import data guru.' });
      }
    }
  );

  // Download Excel Report from an import result
  app.post(
    '/api/teachers/import/report',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '2mb' }),
    (req, res) => {
      try {
        const body = (req.body || {}) as Partial<TeacherImportCommitResult>;
        const report: TeacherImportCommitResult = {
          totalProcessed: Number(body.totalProcessed) || 0,
          importedCount: Number(body.importedCount) || 0,
          updatedCount: Number(body.updatedCount) || 0,
          skippedCount: Number(body.skippedCount) || 0,
          failedCount: Number(body.failedCount) || 0,
          failures: Array.isArray(body.failures) ? body.failures : [],
        };
        const buffer = buildTeacherImportReportBuffer(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="laporan-import-data-guru.xlsx"'
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file laporan import guru.' });
      }
    }
  );

  // Get single teacher profile (Managers unmasked, GURU masked NIK/KK/NPWP/Rekening)
  app.get('/api/teachers/:id', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA', 'GURU'), (req: AuthedRequest, res) => {
    try {
      const accounts = authStore.listTeacherAccounts();
      const teacher = teacherStore.getTeacherById(
        req.params.id,
        req.authUser!.role,
        accounts
      );
      res.json({ teacher });
    } catch (err) {
      if (err instanceof TeacherStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat detail data guru.' });
    }
  });

  // Create teacher manually
  app.post(
    '/api/teachers',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const body = req.body || {};
        if (body.assignedClass) {
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: String(body.assignedClass ?? ''),
            actorNip: String(body.nip ?? ''),
            actorName: String(body.nama ?? ''),
          });
        }
        let teacher = teacherStore.createTeacher(body);
        if (teacher.assignedClass) {
          teacher = classAssignment.assignClassToTeacher(
            teacher.id,
            teacher.assignedClass
          );
        }
        firestoreBridge.schedulePush();
        res.status(201).json({ teacher });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan data guru.' });
      }
    }
  );

  // Update teacher manually
  app.put(
    '/api/teachers/:id',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const body = req.body || {};
        if (body.assignedClass !== undefined) {
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: String(body.assignedClass ?? ''),
            actorTeacherId: req.params.id,
            actorNip: String(body.nip ?? ''),
            actorName: String(body.nama ?? ''),
          });
        }
        let teacher = teacherStore.updateTeacher(req.params.id, body);
        if (body.assignedClass !== undefined) {
          teacher = classAssignment.assignClassToTeacher(
            req.params.id,
            String(body.assignedClass ?? '')
          );
        }
        extracurricularStore.syncTeacherDetails(
          teacher.id,
          teacher.nama,
          teacher.nip
        );
        firestoreBridge.schedulePush();
        res.json({ teacher });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data guru.' });
      }
    }
  );

  // Delete teacher record
  app.delete(
    '/api/teachers/:id',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    (req, res) => {
      try {
        classAssignment.cleanupOnTeacherDelete(req.params.id);
        teacherStore.deleteTeacher(req.params.id);
        const kgbCleanup = kgbStore.cleanupForDeletedTeacher(req.params.id);
        void firestoreBridge.deleteTeacher(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true, ...kgbCleanup });
      } catch (err) {
        if (err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data guru.' });
      }
    }
  );

  // Link Data Induk Guru with an existing Akun Login Guru using validated NIP
  app.post(
    '/api/teachers/:id/link-account',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const accountId =
          typeof req.body?.accountId === 'string' && req.body.accountId.trim()
            ? req.body.accountId.trim()
            : null;
        const accounts = authStore.listTeacherAccounts();
        const account = accountId
          ? accounts.find((a) => a.id === accountId) || null
          : null;
        if (accountId && !account) {
          res.status(404).json({ error: 'Akun login guru tidak ditemukan.' });
          return;
        }

        classAssignment.validateLinkCompatibilityBeforeLink(
          req.params.id,
          accountId
        );

        const updatedTeacher = teacherStore.setLinkedAccountId(
          req.params.id,
          account
        );
        if (account) {
          authStore.linkAccountToTeacherRecord(account.id, updatedTeacher.id);
          classAssignment.syncAfterAccountLinking(updatedTeacher.id, account.id);
        }
        const refreshedTeacher = teacherStore.getTeacherById(
          updatedTeacher.id,
          'OPERATOR',
          authStore.listTeacherAccounts()
        );
        firestoreBridge.schedulePush();
        res.json({ teacher: refreshedTeacher });
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof TeacherStoreError ||
          err instanceof AuthError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghubungkan akun login guru.' });
      }
    }
  );

  // =========================================================================
  // KENAIKAN GAJI BERKALA (KGB) ROUTES & ARCHIVE (OPERATOR ONLY)
  // =========================================================================

  app.get('/api/kgb', requireAuth, requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'), (_req, res) => {
    try {
      res.json(kgbStore.getOverview(teacherStore.getAllRaw()));
    } catch {
      res.status(500).json({ error: 'Gagal memuat ringkasan KGB guru.' });
    }
  });

  app.put(
    '/api/kgb/config',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const config = kgbStore.updateReminderConfig(req.body || {});
        firestoreBridge.schedulePush();
        res.json({ config });
      } catch {
        res.status(500).json({ error: 'Gagal memperbarui pengaturan pengingat KGB.' });
      }
    }
  );

  app.get(
    '/api/kgb/export/excel',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'),
    async (_req, res) => {
      try {
        const teachers = teacherStore.getAllRaw();
        const overview = kgbStore.getOverview(teachers);
        const rawKgb = kgbStore.getAllRaw();
        const buffer = await buildKgbExcelWorkbookBuffer({
          teachers,
          kgbItems: rawKgb.items,
          overview,
          school: readSettings(),
        });
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="data-guru-dan-riwayat-kgb.xlsx"'
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal mengekspor data guru dan KGB ke Excel.' });
      }
    }
  );

  app.get(
    '/api/teachers/:id/kgb',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'),
    (req, res) => {
      try {
        const teacher = teacherStore.getTeacherById(
          req.params.id,
          'OPERATOR',
          authStore.listTeacherAccounts()
        );
        const sortOrder = req.query.sort === 'desc' ? 'desc' : 'asc';
        const kgb = kgbStore.listTeacherKgb(teacher.id, sortOrder);
        res.json({ teacher, ...kgb });
      } catch (err) {
        if (err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memuat riwayat SK KGB guru.' });
      }
    }
  );

  app.get(
    '/api/teachers/:id/kgb/pdf',
    requireAuth,
    requireRoles('OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'),
    (req, res) => {
      try {
        const teacher = teacherStore.getTeacherById(
          req.params.id,
          'OPERATOR',
          authStore.listTeacherAccounts()
        );
        const kgb = kgbStore.listTeacherKgb(teacher.id, 'asc');
        const buffer = buildTeacherKgbPdfBuffer({
          teacher,
          records: kgb.records,
          summary: kgb.summary,
          school: readSettings(),
        });
        const safeName = (teacher.nama || 'guru')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="riwayat-kgb-${safeName || 'guru'}.pdf"`
        );
        res.send(buffer);
      } catch (err) {
        if (err instanceof TeacherStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat file PDF riwayat KGB.' });
      }
    }
  );

  app.post(
    '/api/teachers/:id/kgb',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        teacherStore.getTeacherById(
          req.params.id,
          'OPERATOR',
          authStore.listTeacherAccounts()
        );
        const record = kgbStore.createKgbRecord(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof TeacherStoreError || err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan riwayat SK KGB.' });
      }
    }
  );

  app.put(
    '/api/kgb/:id',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const record = kgbStore.updateKgbRecord(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui riwayat SK KGB.' });
      }
    }
  );

  app.delete(
    '/api/kgb/:id',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    (req, res) => {
      try {
        const result = kgbStore.deleteKgbRecord(req.params.id);
        void firestoreBridge.deleteKgb(req.params.id, result.deletedFileId);
        firestoreBridge.schedulePush();
        res.json({ ok: true, ...result });
      } catch (err) {
        if (err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus riwayat SK KGB.' });
      }
    }
  );

  app.post(
    '/api/kgb/:id/document',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    express.raw({
      type: [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
      ],
      limit: '6mb',
    }),
    (req, res) => {
      try {
        const contentType = (req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const rawName = req.headers['x-filename'];
        const originalName =
          typeof rawName === 'string' && rawName.trim()
            ? decodeURIComponent(rawName)
            : 'sk-kgb';
        const result = kgbStore.setKgbDocument(req.params.id, {
          buffer: req.body as Buffer,
          mimeType: contentType,
          originalName,
        });
        if (result.replacedFileId) {
          void firestoreBridge.deleteKgbDocument(result.replacedFileId);
        }
        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengunggah dokumen SK KGB.' });
      }
    }
  );

  app.get(
    '/api/kgb/:id/document',
    requireAuth,
    requireStaffPermission('guru'),
    (req, res) => {
      try {
        const { meta, buffer } = kgbStore.readKgbDocumentBuffer(req.params.id);
        const download = req.query.download === '1' || req.query.download === 'true';
        const safeName = (meta.originalName || meta.filename).replace(/["\r\n]/g, '_');
        res.setHeader('Content-Type', meta.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Disposition',
          `${download ? 'attachment' : 'inline'}; filename="${safeName}"`
        );
        res.send(buffer);
      } catch (err) {
        if (err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuka dokumen SK KGB.' });
      }
    }
  );

  app.delete(
    '/api/kgb/:id/document',
    requireAuth,
    requireStaffPermission('guru', 'canEditOffice'),
    (req, res) => {
      try {
        const result = kgbStore.deleteKgbDocument(req.params.id);
        if (result.deletedFileId) {
          void firestoreBridge.deleteKgbDocument(result.deletedFileId);
        }
        firestoreBridge.schedulePush();
        res.json({ ok: true, ...result });
      } catch (err) {
        if (err instanceof KgbStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus dokumen SK KGB.' });
      }
    }
  );

  // =========================================================================
  // OFFICIAL SCHOOL LETTERS & ARCHIVE (PERSURATAN) ROUTES (OPERATOR ONLY)
  // =========================================================================

  app.get('/api/letters', requireAuth, requireStaffPermission('surat'), (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    res.json(letterStore.listLetters({ type, search }));
  });

  app.get('/api/letters/:id', requireAuth, requireStaffPermission('surat'), (req, res) => {
    try {
      const letter = letterStore.getLetterById(req.params.id);
      res.json({ letter });
    } catch (err) {
      if (err instanceof LetterStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat arsip surat.' });
    }
  });

  function parseMutationDateIso(
    explicitDate: string | undefined,
    fallbackDisplayDate: string | undefined
  ): string {
    const cleanExp = String(explicitDate ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleanExp)) return cleanExp;
    const cleanFb = String(fallbackDisplayDate ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleanFb)) return cleanFb;
    return getTodayJakartaIso();
  }

  function applyStudentLetterIntegration(
    letter: ReturnType<typeof letterStore.createLetter>,
    actorName: string
  ) {
    const settings = readSettings();
    const academicYear = settings.identity.academicYear || '';

    if (letter.type === 'SUKET_PINDAH_SEKOLAH') {
      const mutationDate = parseMutationDateIso(
        letter.data.mutationDate,
        letter.data.letterDate
      );
      const exitedStudent = studentStore.markStudentExited({
        studentId: letter.studentId || letter.data.studentId,
        studentName: letter.data.studentName,
        date: mutationDate,
        schoolName: letter.data.destinationSchool,
        reason: letter.data.transferReason,
        letterId: letter.id,
        letterNumber: letter.letterNumber,
      });

      const mutationRecord = mutationStore.upsertFromLetterMutation({
        mutationType: 'KELUAR',
        studentId: exitedStudent?.id ?? letter.studentId ?? null,
        studentName: exitedStudent?.nama || letter.data.studentName,
        nisn: exitedStudent?.nisn || letter.data.nisn || '',
        nipd: exitedStudent?.nipd || letter.data.nipd || '',
        birthPlace: exitedStudent?.tempatLahir || letter.data.birthPlace || '',
        birthDate: exitedStudent?.tanggalLahir || letter.data.birthDate || '',
        gender: exitedStudent?.jk || letter.data.gender || '',
        originSchool: settings.identity.schoolName || '',
        destinationSchool: letter.data.destinationSchool,
        mutationDate,
        academicYear,
        targetClass: exitedStudent?.rombelSaatIni || letter.data.targetClass || '',
        letterId: letter.id,
        letterNumber: letter.letterNumber,
        reasonOrNote: letter.data.transferReason,
        createdByName: actorName,
      });

      let finalLetter = letter;
      if (exitedStudent && letter.studentId !== exitedStudent.id) {
        finalLetter = letterStore.updateLetter(letter.id, {
          type: letter.type,
          data: {
            ...letter.data,
            studentId: exitedStudent.id,
            syncedStudentId: exitedStudent.id,
            nisn: exitedStudent.nisn || letter.data.nisn,
            nipd: exitedStudent.nipd || letter.data.nipd,
          },
        });
      }

      return {
        letter: finalLetter,
        integration: {
          action: 'STUDENT_EXITED' as const,
          studentId: exitedStudent?.id ?? null,
          studentName: exitedStudent?.nama || letter.data.studentName,
          mutationRecord,
        },
      };
    }

    if (letter.type === 'SUKET_SISWA_DITERIMA') {
      const mutationDate = parseMutationDateIso(
        letter.data.mutationDate,
        letter.data.letterDate
      );
      const allStudents = studentStore.getAllRaw();
      const allMutations = mutationStore.getSnapshot().items;
      const existingById = letter.studentId
        ? allStudents.find((s) => s.id === letter.studentId)
        : undefined;
      const cleanNisn = String(letter.data.nisn ?? '').trim();
      const existingByNisn =
        !existingById && cleanNisn
          ? allStudents.find((s) => s.nisn.trim() === cleanNisn)
          : undefined;
      const existingMatched = existingById || existingByNisn;

      let assignedNipd = String(letter.data.nipd ?? '').trim();
      let nipdWasNewlyGenerated = false;
      if (!assignedNipd && existingMatched?.nipd?.trim()) {
        assignedNipd = existingMatched.nipd.trim();
      }
      if (!assignedNipd && cleanNisn) {
        const prior = nipdValidationStore.findPriorNipdByNisn(
          cleanNisn,
          allStudents,
          allMutations,
          nipdValidationStore.getSnapshot().ledger
        );
        if (prior?.nipd) {
          assignedNipd = prior.nipd;
        }
      }
      if (!assignedNipd && letter.data.autoGenerateNipd !== false) {
        const yearCode = parseAcademicYearCode(academicYear, mutationDate);
        const classCode = deriveEntryClassCode(letter.data.targetClass);
        const next = nipdValidationStore.computeNextSequenceForCombo(
          yearCode,
          classCode,
          allStudents,
          allMutations,
          nipdValidationStore.getSnapshot().ledger
        );
        assignedNipd = next.nipd;
        nipdWasNewlyGenerated = true;
      }

      if (!cleanNisn && !assignedNipd) {
        return { letter, integration: null };
      }

      const { student, mode } = studentStore.admitOrLinkStudent({
        studentId: existingMatched?.id ?? letter.studentId ?? letter.data.syncedStudentId,
        nama: letter.data.studentName,
        nisn: cleanNisn,
        nipd: assignedNipd,
        jk: letter.data.gender,
        tempatLahir: letter.data.birthPlace,
        tanggalLahir: letter.data.birthDate,
        agama: letter.data.religion,
        alamat: letter.data.address,
        parentName: letter.data.parentName,
        originSchool: letter.data.originSchool,
        targetClass: letter.data.targetClass,
        admissionDate: mutationDate,
        letterId: letter.id,
        letterNumber: letter.letterNumber,
        academicYear,
      });

      const trimmedStudentNipd = student.nipd.trim();
      const nipdAlreadyRecorded = trimmedStudentNipd
        ? nipdValidationStore
            .getSnapshot()
            .ledger.some(
              (entry) =>
                entry.studentId === student.id &&
                entry.nipd.trim().toUpperCase() === trimmedStudentNipd.toUpperCase()
            )
        : true;
      if (trimmedStudentNipd && (nipdWasNewlyGenerated || !nipdAlreadyRecorded)) {
        nipdValidationStore.registerIssuedNipd({
          nipd: trimmedStudentNipd,
          studentId: student.id,
          studentName: student.nama,
          nisn: student.nisn || cleanNisn,
          entryType: letter.data.originSchool ? 'SISWA_PINDAHAN' : 'SISWA_BARU',
          originSchool: letter.data.originSchool || student.sekolahAsal,
          academicYear,
          targetClass: student.rombelSaatIni || letter.data.targetClass,
          issuedBy: actorName,
          auditAction: letter.data.originSchool ? 'GENERATE_TRANSFER' : 'GENERATE_NEW',
          auditReason: `Pembuatan NIPD otomatis dari Surat Diterima (${letter.letterNumber})`,
        });
      }

      const finalNipd = student.nipd || assignedNipd;
      const finalNisn = student.nisn || cleanNisn;
      const combinedIds = [finalNipd, finalNisn].filter(Boolean).join(' / ');

      const updatedLetter = letterStore.updateLetter(letter.id, {
        type: letter.type,
        data: {
          ...letter.data,
          studentId: student.id,
          syncedStudentId: student.id,
          nipd: finalNipd,
          nisn: finalNisn,
          nipdNisn: letter.data.nipdNisn || combinedIds,
          mutationDate,
        },
      });

      const mutationRecord = mutationStore.upsertFromLetterMutation({
        mutationType: 'MASUK',
        studentId: student.id,
        studentName: student.nama,
        nisn: finalNisn,
        nipd: finalNipd,
        birthPlace: student.tempatLahir || letter.data.birthPlace,
        birthDate: student.tanggalLahir || letter.data.birthDate,
        gender: student.jk || letter.data.gender,
        originSchool: letter.data.originSchool || student.sekolahAsal,
        destinationSchool: settings.identity.schoolName || '',
        mutationDate,
        academicYear,
        targetClass: student.rombelSaatIni || letter.data.targetClass,
        letterId: updatedLetter.id,
        letterNumber: updatedLetter.letterNumber,
        reasonOrNote:
          letter.data.requirementClause || 'Diterima sebagai siswa baru / pindahan',
        createdByName: actorName,
      });

      return {
        letter: updatedLetter,
        integration: {
          action:
            mode === 'CREATED'
              ? ('STUDENT_ADMITTED' as const)
              : ('STUDENT_LINKED' as const),
          studentId: student.id,
          studentName: student.nama,
          nipd: finalNipd,
          targetClass: student.rombelSaatIni,
          mutationRecord,
        },
      };
    }

    return { letter, integration: null };
  }

  app.post(
    '/api/letters',
    requireAuth,
    requireStaffPermission('surat', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const created = letterStore.createLetter(req.body || {});
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const { letter, integration } = applyStudentLetterIntegration(
          created,
          actorName
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ letter, integration });
      } catch (err) {
        if (err instanceof LetterStoreError || err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan surat ke arsip.' });
      }
    }
  );

  app.put(
    '/api/letters/:id',
    requireAuth,
    requireStaffPermission('surat', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const updated = letterStore.updateLetter(req.params.id, req.body || {});
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const { letter, integration } = applyStudentLetterIntegration(
          updated,
          actorName
        );
        firestoreBridge.schedulePush();
        res.json({ letter, integration });
      } catch (err) {
        if (err instanceof LetterStoreError || err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui arsip surat.' });
      }
    }
  );

  app.delete(
    '/api/letters/:id',
    requireAuth,
    requireStaffPermission('surat', 'canEditOffice'),
    (req, res) => {
      try {
        letterStore.deleteLetter(req.params.id);
        void firestoreBridge.deleteLetter(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof LetterStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus arsip surat.' });
      }
    }
  );

  // =========================================================================
  // SPPD (SURAT PERINTAH PERJALANAN DINAS) ROUTES
  // =========================================================================

  function buildSppdKopContext(): SppdKopContext {
    const settings = readSettings();
    return {
      schoolName: settings.identity.schoolName,
      department: settings.identity.department || 'DINAS PENDIDIKAN',
      city: settings.identity.city || 'KOTA BEKASI',
      address: settings.identity.address || '',
      principalName: settings.principal.name || '',
      principalPosition: settings.principal.position || 'Kepala Sekolah',
      principalNip: settings.principal.nip || '',
      logoUrl: settings.files.logo?.url ?? null,
      logoPemdaUrl: settings.files.logoPemda?.url ?? null,
      ttdUrl: settings.files.ttd?.url ?? null,
      stempelUrl: settings.files.stempel?.url ?? null,
    };
  }

  app.get('/api/sppds', requireAuth, requireStaffPermission('sppd'), (req: AuthedRequest, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const result = sppdStore.listSppds({ search });
    const kopContext = buildSppdKopContext();
    res.json({
      ...result,
      kopContext,
    });
  });

  app.get('/api/sppds/:id', requireAuth, requireStaffPermission('sppd'), (req: AuthedRequest, res) => {
    try {
      const sppd = sppdStore.getSppdById(req.params.id);
      res.json({ sppd, kopContext: buildSppdKopContext() });
    } catch (err) {
      if (err instanceof SppdStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat data SPPD.' });
    }
  });

  app.post(
    '/api/sppds',
    requireAuth,
    requireStaffPermission('sppd', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const sppd = sppdStore.createSppd(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ sppd });
      } catch (err) {
        if (err instanceof SppdStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan SPPD.' });
      }
    }
  );

  app.put(
    '/api/sppds/:id',
    requireAuth,
    requireStaffPermission('sppd', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const sppd = sppdStore.updateSppd(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ sppd });
      } catch (err) {
        if (err instanceof SppdStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui SPPD.' });
      }
    }
  );

  app.delete(
    '/api/sppds/:id',
    requireAuth,
    requireStaffPermission('sppd', 'canEditOffice'),
    (req, res) => {
      try {
        sppdStore.deleteSppd(req.params.id);
        void firestoreBridge.deleteSppd(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SppdStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus SPPD.' });
      }
    }
  );

  // =========================================================================
  // PROPOSAL OTOMATIS AI ROUTES
  // =========================================================================

  app.get('/api/proposals', requireAuth, requireStaffPermission('proposal'), (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const type = typeof req.query.type === 'string' ? req.query.type : '';
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      res.json(proposalStore.listProposals({ search, type, status }));
    } catch {
      res.status(500).json({ error: 'Gagal memuat arsip proposal sekolah.' });
    }
  });

  app.get('/api/proposals/:id', requireAuth, requireStaffPermission('proposal'), (req, res) => {
    try {
      const proposal = proposalStore.getProposalById(req.params.id);
      res.json({ proposal });
    } catch (err) {
      if (err instanceof ProposalStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat detail proposal.' });
    }
  });

  app.post(
    '/api/proposals/generate',
    requireAuth,
    requireStaffPermission('proposal', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    async (req, res) => {
      try {
        const settings = readSettings();
        const body = (req.body || {}) as Record<string, any>;
        const rawSup = (body.supplementalIdentity || {}) as Record<string, any>;
        const rawSigner = (body.signer || {}) as Record<string, any>;
        const identity = {
          schoolName: String(rawSup.schoolName || settings.identity.schoolName || '').trim(),
          npsn: String(rawSup.npsn || '').trim(),
          department: String(rawSup.department || settings.identity.department || '').trim(),
          address: String(rawSup.address || settings.identity.address || '').trim(),
          city: String(rawSup.city || settings.identity.city || '').trim(),
          phone: String(rawSup.phone || '').trim(),
          email: String(rawSup.email || '').trim(),
          academicYear: String(rawSup.academicYear || settings.identity.academicYear || '').trim(),
        };
        const useSettingsSigner = rawSigner.useSettingsSigner !== false;
        const signer = {
          position: useSettingsSigner
            ? (settings.principal.position || '').trim() || 'Kepala Sekolah'
            : String(rawSigner.position || '').trim() || 'Kepala Sekolah',
          name: useSettingsSigner
            ? (settings.principal.name || '').trim()
            : String(rawSigner.name || '').trim(),
          nip: useSettingsSigner
            ? (settings.principal.nip || '').trim()
            : String(rawSigner.nip || '').trim(),
        };

        const generated = await generateProposalWithGemini({
          promptInput: body.promptInput || {},
          identity,
          signer,
          proposalNumber: String(body.proposalNumber || '').trim() || '-',
          createdDate: String(body.createdDate || '').trim() || getTodayJakartaIso(),
        });
        res.json({ generated });
      } catch (err) {
        if (err instanceof ProposalAiError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyusun draf proposal menggunakan AI.' });
      }
    }
  );

  app.post(
    '/api/proposals',
    requireAuth,
    requireStaffPermission('proposal', 'canEditOffice'),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const proposal = proposalStore.createProposal(req.body || {}, actorName);
        firestoreBridge.schedulePush();
        res.status(201).json({ proposal });
      } catch (err) {
        if (err instanceof ProposalStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan proposal ke arsip.' });
      }
    }
  );

  app.put(
    '/api/proposals/:id',
    requireAuth,
    requireStaffPermission('proposal', 'canEditOffice'),
    express.json({ limit: '2mb' }),
    (req, res) => {
      try {
        const proposal = proposalStore.updateProposal(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ proposal });
      } catch (err) {
        if (err instanceof ProposalStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui arsip proposal.' });
      }
    }
  );

  app.delete(
    '/api/proposals/:id',
    requireAuth,
    requireStaffPermission('proposal', 'canEditOffice'),
    (req, res) => {
      try {
        proposalStore.deleteProposal(req.params.id);
        void firestoreBridge.deleteProposal(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof ProposalStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus proposal.' });
      }
    }
  );

  // =========================================================================
  // NOTULEN RAPAT ROUTES
  // =========================================================================

  app.get('/api/notulen', requireAuth, requireStaffPermission('notulen-rapat'), (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const year = typeof req.query.year === 'string' ? req.query.year : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      res.json(notulenStore.listNotulen({ search, year, month }));
    } catch {
      res.status(500).json({ error: 'Gagal memuat arsip notulen rapat.' });
    }
  });

  app.get('/api/notulen/:id', requireAuth, requireStaffPermission('notulen-rapat'), (req, res) => {
    try {
      const item = notulenStore.getNotulenById(req.params.id);
      res.json({ item });
    } catch (err) {
      if (err instanceof NotulenStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat detail notulen rapat.' });
    }
  });

  app.post(
    '/api/notulen',
    requireAuth,
    requireStaffPermission('notulen-rapat', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const item = notulenStore.createNotulen(req.body || {}, actorName);
        firestoreBridge.schedulePush();
        res.status(201).json({ item });
      } catch (err) {
        if (err instanceof NotulenStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan notulen rapat ke arsip.' });
      }
    }
  );

  app.put(
    '/api/notulen/:id',
    requireAuth,
    requireStaffPermission('notulen-rapat', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const item = notulenStore.updateNotulen(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ item });
      } catch (err) {
        if (err instanceof NotulenStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui notulen rapat.' });
      }
    }
  );

  app.delete(
    '/api/notulen/:id',
    requireAuth,
    requireStaffPermission('notulen-rapat', 'canEditOffice'),
    (req, res) => {
      try {
        notulenStore.deleteNotulen(req.params.id);
        void firestoreBridge.deleteNotulen(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof NotulenStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus notulen rapat.' });
      }
    }
  );

  // =========================================================================
  // STUDENT ATTENDANCE, EXTRACURRICULAR ATTENDANCE, RECAPS & EXCEL I/O
  // =========================================================================

  function buildAttendanceContext(): AttendanceContextInfo {
    const settings = readSettings();
    return {
      schoolName: settings.identity.schoolName,
      city: settings.identity.city,
      department: settings.identity.department,
      academicYear: settings.identity.academicYear,
      semester: settings.identity.semester === 'Genap' ? 'Genap' : 'Ganjil',
      paperSize: settings.identity.paperSize === 'F4' ? 'F4' : 'A4',
      principalName: settings.principal.name,
      principalPosition: settings.principal.position,
      principalNip: settings.principal.nip,
      logoUrl: settings.files.logo?.url ?? null,
      kopUrl: settings.files.kop?.url ?? null,
    };
  }

  function listActiveRombels(): string[] {
    const allRawStudents = studentStore.getAllRaw();
    const activeStudents = allRawStudents.filter(isStudentActive);
    const rombelSet = new Set<string>();
    for (const s of activeStudents) {
      if (s.rombelSaatIni?.trim()) {
        rombelSet.add(s.rombelSaatIni.trim());
      }
    }
    return Array.from(rombelSet).sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true })
    );
  }

  function buildAttendanceResponse(
    reqRombel: string,
    reqDate: string,
    forcedRombel?: string
  ): AttendanceSheetResponse {
    const context = buildAttendanceContext();
    const today = new Date();
    const fallbackDate = `${today.getFullYear()}-${String(
      today.getMonth() + 1
    ).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(reqDate.trim())
      ? reqDate.trim()
      : fallbackDate;

    if (forcedRombel !== undefined && !forcedRombel.trim()) {
      return {
        context,
        rombels: [],
        selectedRombel: '',
        date,
        sheetId: null,
        waliKelas: {
          rombel: '',
          teacherId: null,
          teacherName: '',
          teacherNip: '',
        },
        students: [],
        summary: {
          total: 0,
          male: 0,
          female: 0,
          hadir: 0,
          sakit: 0,
          izin: 0,
          alpa: 0,
          unmarked: 0,
        },
        savedDatesForRombel: [],
      };
    }

    const allRawStudents = studentStore.getAllRaw();
    const allRombels = listActiveRombels();
    const rombels =
      forcedRombel !== undefined ? [forcedRombel.trim()] : allRombels;

    const selectedRombel =
      forcedRombel !== undefined
        ? forcedRombel.trim()
        : reqRombel.trim()
          ? reqRombel.trim()
          : rombels[0] || '';

    const { sheet, homeroom, savedDatesForRombel } = attendanceStore.getSheet(
      date,
      selectedRombel
    );

    const selectedKey = normalizeClassKey(selectedRombel);
    const filteredClassRaw = allRawStudents
      .filter((s) => {
        const matchesClass = selectedKey
          ? normalizeClassKey(s.rombelSaatIni) === selectedKey
          : true;
        if (!matchesClass) return false;
        return isStudentActive(s) || Boolean(sheet?.entries?.[s.id]);
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const classPool = buildDeduplicatedStudentPool(filteredClassRaw);

    let male = 0;
    let female = 0;
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    let unmarked = 0;

    const rows: AttendanceStudentRow[] = classPool.map(({ student: s, aliasIds }, idx) => {
      const jkClean = (s.jk || '').trim().toUpperCase();
      if (jkClean === 'L') male++;
      if (jkClean === 'P') female++;

      const entry = resolveMergedSheetEntry(sheet?.entries, aliasIds);
      const status = entry?.status ?? '';
      if (status === 'H') hadir++;
      else if (status === 'S') sakit++;
      else if (status === 'I') izin++;
      else if (status === 'A') alpa++;
      else unmarked++;

      return {
        id: s.id,
        noUrut: idx + 1,
        nisn: s.nisn || '',
        nipd: s.nipd || '',
        nama: s.nama || '',
        jk: jkClean,
        rombelSaatIni: s.rombelSaatIni || '',
        status,
        note: entry?.note ?? '',
      };
    });

    const effectiveWaliKelas =
      sheet && (sheet.waliKelasName || sheet.waliKelasId)
        ? {
            rombel: selectedRombel,
            teacherId: sheet.waliKelasId,
            teacherName: sheet.waliKelasName,
            teacherNip: sheet.waliKelasNip,
          }
        : homeroom;

    return {
      context,
      rombels,
      selectedRombel,
      date,
      sheetId: sheet?.id ?? null,
      waliKelas: effectiveWaliKelas,
      students: rows,
      summary: {
        total: rows.length,
        male,
        female,
        hadir,
        sakit,
        izin,
        alpa,
        unmarked,
      },
      savedDatesForRombel,
    };
  }

  app.get('/api/attendance', requireAuth, requireStaffPermission('absen-siswa'), (req: AuthedRequest, res) => {
    try {
      const rombel = typeof req.query.rombel === 'string' ? req.query.rombel : '';
      const date = typeof req.query.date === 'string' ? req.query.date : '';

      if (req.authUser!.role === 'GURU') {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (
          assigned &&
          rombel.trim() &&
          normalizeClassKey(rombel) !== normalizeClassKey(assigned)
        ) {
          res.status(403).json({
            error: `Akses ditolak. Guru hanya dapat membuka absensi kelas "${assigned}".`,
          });
          return;
        }
        res.json(buildAttendanceResponse(assigned, date, assigned));
        return;
      }

      res.json(buildAttendanceResponse(rombel, date));
    } catch {
      res.status(500).json({ error: 'Gagal memuat data absensi siswa.' });
    }
  });

  app.put(
    '/api/attendance',
    requireAuth,
    requireStaffPermission('absen-siswa'),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const reqRombel = String(body.rombel ?? '').trim();

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (normalizeClassKey(reqRombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Akses ditolak. Guru hanya dapat menyimpan absensi kelas "${assigned}".`,
            });
            return;
          }
          const existingSheetInfo = attendanceStore.getSheet(
            String(body.date ?? ''),
            assigned
          );
          const result = attendanceStore.saveSheet({
            date: String(body.date ?? ''),
            rombel: assigned,
            waliKelasId:
              existingSheetInfo.homeroom.teacherId ??
              req.authUser!.teacherRecordId ??
              req.authUser!.id,
            waliKelasName:
              existingSheetInfo.homeroom.teacherName || req.authUser!.fullName,
            waliKelasNip:
              existingSheetInfo.homeroom.teacherNip || req.authUser!.nip,
            entries: body.entries || {},
            updatedBy: req.authUser!.fullName || req.authUser!.username || 'Guru',
            actorRole: 'GURU',
          });
          firestoreBridge.schedulePush();
          res.json(result);
          return;
        }

        if (!hasStaffCapability(req.authUser!.role, 'canEditStudents')) {
          res.status(403).json({
            error: 'Peran Anda hanya memiliki akses lihat pada absensi siswa.',
          });
          return;
        }

        if (reqRombel && (body.waliKelasId || String(body.waliKelasName ?? '').trim())) {
          classAssignment.assignHomeroomByOperator({
            rombel: reqRombel,
            teacherId: body.waliKelasId ?? null,
            teacherName: String(body.waliKelasName ?? ''),
            teacherNip: String(body.waliKelasNip ?? ''),
          });
        }

        const canonicalRombel = classAssignment.resolveCanonicalClassName(reqRombel);
        const result = attendanceStore.saveSheet({
          date: String(body.date ?? ''),
          rombel: canonicalRombel,
          waliKelasId: body.waliKelasId ?? null,
          waliKelasName: String(body.waliKelasName ?? ''),
          waliKelasNip: String(body.waliKelasNip ?? ''),
          entries: body.entries || {},
          updatedBy: req.authUser?.fullName || req.authUser?.username || 'Operator',
          actorRole: 'OPERATOR',
        });
        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan absensi siswa.' });
      }
    }
  );

  app.put(
    '/api/attendance/homeroom',
    requireAuth,
    requireStaffPermission('absen-siswa', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const homeroom = classAssignment.assignHomeroomByOperator({
          rombel: String(body.rombel ?? ''),
          teacherId: body.teacherId ?? null,
          teacherName: String(body.teacherName ?? ''),
          teacherNip: String(body.teacherNip ?? ''),
        });
        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'CLASS',
          targetId: homeroom.rombel,
          targetName: homeroom.rombel,
          date: new Date().toISOString().slice(0, 10),
          action: 'ASSIGN_HOMEROOM',
          details: `Menetapkan Wali Kelas ${homeroom.rombel}: ${homeroom.teacherName || 'Dikosongkan'}`,
          affectedCount: 1,
        });
        firestoreBridge.schedulePush();
        res.json({ homeroom });
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan data wali kelas.' });
      }
    }
  );

  const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  function buildDaysListForMonth(
    month: string,
    schoolDaysMode: MonthlySchoolDaysMode,
    sheetsByDate: Record<string, { entries?: Record<string, AttendanceStudentEntry> }>
  ): { days: MonthlyDayInfo[]; activeDaysCount: number } {
    const [yearStr, monthStr] = month.split('-');
    const yearNum = Number.parseInt(yearStr, 10);
    const monthNum = Number.parseInt(monthStr, 10);
    const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();

    const days: MonthlyDayInfo[] = [];
    let activeDaysCount = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = `${month}-${String(day).padStart(2, '0')}`;
      const weekday = new Date(Date.UTC(yearNum, monthNum - 1, day)).getUTCDay();
      const sheetForDay = sheetsByDate[dateIso];
      const hasSavedSheet = Boolean(sheetForDay);
      const hasRecorded =
        Boolean(sheetForDay) &&
        Object.values(sheetForDay.entries || {}).some(
          (e) =>
            e.status === 'H' ||
            e.status === 'S' ||
            e.status === 'I' ||
            e.status === 'A'
        );

      let isHoliday = false;
      if (schoolDaysMode === '5') {
        isHoliday = (weekday === 0 || weekday === 6) && !hasRecorded;
      } else if (schoolDaysMode === '6') {
        isHoliday = weekday === 0 && !hasRecorded;
      }
      if (!isHoliday) activeDaysCount++;

      days.push({
        day,
        date: dateIso,
        weekday,
        weekdayShort: WEEKDAY_SHORT_ID[weekday] || '',
        isHoliday,
        hasSavedSheet,
      });
    }
    return { days, activeDaysCount };
  }

  function buildMonthlyAttendanceResponse(
    reqRombel: string,
    reqMonth: string,
    schoolDaysMode: MonthlySchoolDaysMode,
    forcedRombel?: string
  ): MonthlyAttendanceResponse {
    const context = buildAttendanceContext();
    const todayIso = getTodayJakartaIso();
    const fallbackMonth = todayIso.slice(0, 7);
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(reqMonth.trim())
      ? reqMonth.trim()
      : fallbackMonth;

    if (forcedRombel !== undefined && !forcedRombel.trim()) {
      return {
        context,
        targetType: 'CLASS',
        rombels: [],
        selectedRombel: '',
        month,
        schoolDaysMode,
        waliKelas: {
          rombel: '',
          teacherId: null,
          teacherName: '',
          teacherNip: '',
        },
        ekskul: null,
        days: [],
        students: [],
        summary: {
          totalStudents: 0,
          male: 0,
          female: 0,
          activeDaysCount: 0,
          totalHadir: 0,
          totalSakit: 0,
          totalIzin: 0,
          totalAlpa: 0,
          totalBelum: 0,
          attendanceRate: 0,
        },
      };
    }

    const allRawStudents = studentStore.getAllRaw();
    const allRombels = listActiveRombels();
    const rombels =
      forcedRombel !== undefined ? [forcedRombel.trim()] : allRombels;
    const selectedRombel =
      forcedRombel !== undefined
        ? forcedRombel.trim()
        : reqRombel.trim()
          ? reqRombel.trim()
          : rombels[0] || '';

    const { homeroom, sheetsByDate } = attendanceStore.getMonthlySheets(
      month,
      selectedRombel
    );

    const { days, activeDaysCount } = buildDaysListForMonth(
      month,
      schoolDaysMode,
      sheetsByDate
    );

    const selectedKey = normalizeClassKey(selectedRombel);
    const recordedMonthlyIds = new Set<string>();
    for (const sh of Object.values(sheetsByDate)) {
      for (const sid of Object.keys(sh?.entries || {})) {
        recordedMonthlyIds.add(sid);
      }
    }
    const filteredMonthlyRaw = allRawStudents
      .filter((s) => {
        const matchesClass = selectedKey
          ? normalizeClassKey(s.rombelSaatIni) === selectedKey
          : true;
        if (!matchesClass) return false;
        return isStudentActive(s) || recordedMonthlyIds.has(s.id);
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const classPool = buildDeduplicatedStudentPool(filteredMonthlyRaw);

    let male = 0;
    let female = 0;
    let totalHadir = 0;
    let totalSakit = 0;
    let totalIzin = 0;
    let totalAlpa = 0;
    let totalBelum = 0;

    const rows: MonthlyAttendanceStudentRow[] = classPool.map(({ student: s, aliasIds }, idx) => {
      const jkClean = (s.jk || '').trim().toUpperCase();
      if (jkClean === 'L') male++;
      if (jkClean === 'P') female++;

      const statuses: Record<string, MonthlyCellStatus> = {};
      const notes: Record<string, string> = {};
      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alpa = 0;
      let belum = 0;

      for (const d of days) {
        const entry = resolveMergedSheetEntry(sheetsByDate[d.date]?.entries, aliasIds);
        const rawStatus = entry?.status ?? '';
        let cellStatus: MonthlyCellStatus;
        if (rawStatus === 'H' || rawStatus === 'S' || rawStatus === 'I' || rawStatus === 'A') {
          cellStatus = rawStatus;
        } else if (d.isHoliday) {
          cellStatus = 'LIBUR';
        } else {
          // Hari yang belum diisi TETAP kosong (belum diisi), tidak otomatis Hadir atau Alpa
          cellStatus = '';
        }

        statuses[d.date] = cellStatus;
        if (entry?.note) {
          notes[d.date] = entry.note;
        }

        if (cellStatus === 'H') {
          hadir++;
          totalHadir++;
        } else if (cellStatus === 'S') {
          sakit++;
          totalSakit++;
        } else if (cellStatus === 'I') {
          izin++;
          totalIzin++;
        } else if (cellStatus === 'A') {
          alpa++;
          totalAlpa++;
        } else if (cellStatus === '' && !d.isHoliday && d.date <= todayIso) {
          belum++;
          totalBelum++;
        }
      }

      const recorded = hadir + sakit + izin + alpa;
      const percentage = recorded > 0 ? Math.round((hadir / recorded) * 1000) / 10 : 0;

      return {
        id: s.id,
        noUrut: idx + 1,
        nisn: s.nisn || '',
        nipd: s.nipd || '',
        nama: s.nama || '',
        jk: jkClean,
        rombelSaatIni: s.rombelSaatIni || '',
        statuses,
        notes,
        totals: {
          hadir,
          sakit,
          izin,
          alpa,
          belum,
          recorded,
          percentage,
        },
      };
    });

    const totalRecorded = totalHadir + totalSakit + totalIzin + totalAlpa;
    const attendanceRate =
      totalRecorded > 0 ? Math.round((totalHadir / totalRecorded) * 1000) / 10 : 0;

    return {
      context,
      targetType: 'CLASS',
      rombels,
      selectedRombel,
      month,
      schoolDaysMode,
      waliKelas: homeroom,
      ekskul: null,
      days,
      students: rows,
      summary: {
        totalStudents: rows.length,
        male,
        female,
        activeDaysCount,
        totalHadir,
        totalSakit,
        totalIzin,
        totalAlpa,
        totalBelum,
        attendanceRate,
      },
    };
  }

  function buildEkskulMonthlyResponse(
    ekskulId: string,
    reqMonth: string,
    schoolDaysMode: MonthlySchoolDaysMode
  ): MonthlyAttendanceResponse {
    const activity = extracurricularStore.getById(ekskulId);
    if (!activity) {
      throw new ExtracurricularStoreError(
        404,
        'Kegiatan ekstrakurikuler tidak ditemukan.'
      );
    }

    const context = buildAttendanceContext();
    const todayIso = getTodayJakartaIso();
    const fallbackMonth = todayIso.slice(0, 7);
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(reqMonth.trim())
      ? reqMonth.trim()
      : fallbackMonth;

    const sheetsByDate = attendanceStore.getEkskulMonthlySheets(month, activity.id);
    const { days, activeDaysCount } = buildDaysListForMonth(
      month,
      schoolDaysMode,
      sheetsByDate
    );

    const memberSet = new Set(activity.memberStudentIds);
    for (const sh of Object.values(sheetsByDate)) {
      for (const sid of Object.keys(sh?.entries || {})) {
        memberSet.add(sid);
      }
    }

    const allStudents = studentStore.getAllRaw();
    const filteredParticipants = allStudents
      .filter((s) => Boolean(s.id && memberSet.has(s.id)))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const participantPool = buildDeduplicatedStudentPool(filteredParticipants);

    let male = 0;
    let female = 0;
    let totalHadir = 0;
    let totalSakit = 0;
    let totalIzin = 0;
    let totalAlpa = 0;
    let totalBelum = 0;

    const rows: MonthlyAttendanceStudentRow[] = participantPool.map(({ student: s, aliasIds }, idx) => {
      const jkClean = (s.jk || '').trim().toUpperCase();
      if (jkClean === 'L') male++;
      if (jkClean === 'P') female++;

      const statuses: Record<string, MonthlyCellStatus> = {};
      const notes: Record<string, string> = {};
      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alpa = 0;
      let belum = 0;

      for (const d of days) {
        const entry = resolveMergedSheetEntry(sheetsByDate[d.date]?.entries, aliasIds);
        const rawStatus = entry?.status ?? '';
        let cellStatus: MonthlyCellStatus;
        if (rawStatus === 'H' || rawStatus === 'S' || rawStatus === 'I' || rawStatus === 'A') {
          cellStatus = rawStatus;
        } else if (d.isHoliday) {
          cellStatus = 'LIBUR';
        } else {
          cellStatus = '';
        }

        statuses[d.date] = cellStatus;
        if (entry?.note) notes[d.date] = entry.note;

        if (cellStatus === 'H') {
          hadir++;
          totalHadir++;
        } else if (cellStatus === 'S') {
          sakit++;
          totalSakit++;
        } else if (cellStatus === 'I') {
          izin++;
          totalIzin++;
        } else if (cellStatus === 'A') {
          alpa++;
          totalAlpa++;
        } else if (cellStatus === '' && !d.isHoliday && d.date <= todayIso) {
          belum++;
          totalBelum++;
        }
      }

      const recorded = hadir + sakit + izin + alpa;
      const percentage = recorded > 0 ? Math.round((hadir / recorded) * 1000) / 10 : 0;

      return {
        id: s.id,
        noUrut: idx + 1,
        nisn: s.nisn || '',
        nipd: s.nipd || '',
        nama: s.nama || '',
        jk: jkClean,
        rombelSaatIni: s.rombelSaatIni || '',
        statuses,
        notes,
        totals: {
          hadir,
          sakit,
          izin,
          alpa,
          belum,
          recorded,
          percentage,
        },
      };
    });

    const totalRecorded = totalHadir + totalSakit + totalIzin + totalAlpa;
    const attendanceRate =
      totalRecorded > 0 ? Math.round((totalHadir / totalRecorded) * 1000) / 10 : 0;

    return {
      context,
      targetType: 'EXTRACURRICULAR',
      rombels: [activity.name],
      selectedRombel: activity.name,
      month,
      schoolDaysMode,
      waliKelas: {
        rombel: activity.name,
        teacherId: activity.pembinaTeacherId,
        teacherName: activity.pembinaName,
        teacherNip: activity.pembinaNip,
      },
      ekskul: activity,
      days,
      students: rows,
      summary: {
        totalStudents: rows.length,
        male,
        female,
        activeDaysCount,
        totalHadir,
        totalSakit,
        totalIzin,
        totalAlpa,
        totalBelum,
        attendanceRate,
      },
    };
  }

  app.get('/api/attendance/monthly', requireAuth, requireRoles(...STAFF_ROLES), (req: AuthedRequest, res) => {
    try {
      const rombel = typeof req.query.rombel === 'string' ? req.query.rombel : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const rawDays = typeof req.query.schoolDays === 'string' ? req.query.schoolDays : '5';
      const schoolDaysMode: MonthlySchoolDaysMode =
        rawDays === '6' || rawDays === '7' ? rawDays : '5';

      if (req.authUser!.role === 'GURU') {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (
          assigned &&
          rombel.trim() &&
          normalizeClassKey(rombel) !== normalizeClassKey(assigned)
        ) {
          res.status(403).json({
            error: `Akses ditolak. Guru hanya dapat membuka absensi kelas "${assigned}".`,
          });
          return;
        }
        res.json(
          buildMonthlyAttendanceResponse(assigned, month, schoolDaysMode, assigned)
        );
        return;
      }

      res.json(buildMonthlyAttendanceResponse(rombel, month, schoolDaysMode));
    } catch {
      res.status(500).json({ error: 'Gagal memuat rekap absensi bulanan.' });
    }
  });

  app.put(
    '/api/attendance/monthly',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const reqRombel = String(body.rombel ?? '').trim();
        let targetRombel = reqRombel;

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (reqRombel && normalizeClassKey(reqRombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Akses ditolak. Guru hanya dapat menyimpan absensi kelas "${assigned}".`,
            });
            return;
          }
          targetRombel = assigned;
        } else {
          if (!hasStaffCapability(req.authUser!.role, 'canEditStudents')) {
            res.status(403).json({
              error: 'Peran Anda hanya memiliki akses lihat pada rekap absensi bulanan.',
            });
            return;
          }
          targetRombel = classAssignment.resolveCanonicalClassName(reqRombel);
        }

        if (!targetRombel) {
          res.status(400).json({ error: 'Kelas / Rombel wajib dipilih.' });
          return;
        }

        const changes = Array.isArray(body.changes) ? body.changes : [];
        if (changes.length === 0) {
          res.status(400).json({ error: 'Tidak ada perubahan absensi untuk disimpan.' });
          return;
        }

        const updatedBy =
          req.authUser?.fullName || req.authUser?.username || 'Pengguna';
        const auditActorRole = req.authUser?.role === 'GURU' ? 'GURU' : 'OPERATOR';
        for (const ch of changes) {
          if (!ch || typeof ch !== 'object') continue;
          attendanceStore.patchSheetEntries({
            date: String((ch as { date?: unknown }).date ?? ''),
            rombel: targetRombel,
            entries: ((ch as { entries?: unknown }).entries ?? {}) as Record<string, any>,
            updatedBy,
            actorRole: auditActorRole,
          });
        }

        firestoreBridge.schedulePush();
        res.json({ ok: true, updatedDates: changes.length });
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan perubahan rekap bulanan.' });
      }
    }
  );

  app.post(
    '/api/attendance/bulk',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const targetType: AttendanceTargetType =
          body.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS';
        const status = String(body.status ?? '').trim().toUpperCase() as AttendanceStatus;
        if (status !== 'H' && status !== 'S' && status !== 'I' && status !== 'A' && status !== '') {
          res.status(400).json({ error: 'Kode status absensi tidak valid.' });
          return;
        }
        const note = String(body.note ?? '').trim().slice(0, 200);
        const overwriteExisting = body.overwriteExisting !== false;
        const rawDates: string[] = (Array.isArray(body.dates) ? body.dates : [])
          .map((d: unknown) => String(d ?? '').trim())
          .filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d));
        const dates: string[] = Array.from(new Set<string>(rawDates));
        if (dates.length === 0) {
          res.status(400).json({ error: 'Pilih minimal satu tanggal yang valid.' });
          return;
        }

        const updatedBy = req.authUser?.fullName || req.authUser?.username || 'Pengguna';
        const actorRole = req.authUser!.role;
        const auditActorRole = actorRole === 'GURU' ? 'GURU' : 'OPERATOR';
        if (actorRole !== 'GURU' && !hasStaffCapability(actorRole, 'canEditStudents')) {
          res.status(403).json({
            error: 'Peran Anda hanya memiliki akses lihat pada input absensi massal.',
          });
          return;
        }
        const requestedIds: string[] = Array.isArray(body.studentIds)
          ? body.studentIds.map((id: unknown) => String(id ?? '').trim()).filter(Boolean)
          : [];

        if (targetType === 'EXTRACURRICULAR') {
          const ekskulId = String(body.ekskulId ?? '').trim();
          const activity = extracurricularStore.getById(ekskulId);
          if (!activity) {
            res.status(404).json({ error: 'Kegiatan ekstrakurikuler tidak ditemukan.' });
            return;
          }
          if (
            actorRole === 'GURU' &&
            !extracurricularStore.isTeacherPembina(activity, req.authUser!)
          ) {
            res.status(403).json({
              error: `Akses ditolak. Anda bukan Pembina ekstrakurikuler "${activity.name}".`,
            });
            return;
          }
          const targetStudents =
            requestedIds.length > 0
              ? requestedIds.filter((id) => activity.memberStudentIds.includes(id))
              : activity.memberStudentIds;
          if (targetStudents.length === 0) {
            res.status(400).json({ error: 'Tidak ada peserta ekstrakurikuler yang dipilih.' });
            return;
          }

          let appliedCount = 0;
          for (const dateIso of dates) {
            const existing = attendanceStore.getEkskulSheet(dateIso, activity.id).sheet;
            const entriesPatch: Record<string, AttendanceStudentEntry> = {};
            for (const sid of targetStudents) {
              const prev = existing?.entries?.[sid];
              if (!overwriteExisting && prev && prev.status) continue;
              entriesPatch[sid] = { status, note };
              appliedCount++;
            }
            if (Object.keys(entriesPatch).length > 0) {
              attendanceStore.patchEkskulSheetEntries({
                date: dateIso,
                ekskulId: activity.id,
                ekskulName: activity.name,
                pembinaTeacherId: activity.pembinaTeacherId,
                pembinaName: activity.pembinaName,
                pembinaNip: activity.pembinaNip,
                entries: entriesPatch,
                updatedBy,
                actorRole: auditActorRole,
                auditAction: 'BULK_INPUT',
                skipAudit: true,
              });
            }
          }

          attendanceStore.appendAuditLog({
            actorName: updatedBy,
            actorRole: auditActorRole,
            targetType: 'EXTRACURRICULAR',
            targetId: activity.id,
            targetName: activity.name,
            date: dates.join(', '),
            action: 'BULK_INPUT',
            details: `Input massal ekskul ${activity.name} status "${status || 'Kosong'}" (${targetStudents.length} peserta x ${dates.length} tanggal)`,
            affectedCount: appliedCount,
          });
          firestoreBridge.schedulePush();
          res.json({ ok: true, appliedCount, updatedDates: dates.length });
          return;
        }

        // CLASS target
        let targetRombel = String(body.rombel ?? '').trim();
        if (actorRole === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (targetRombel && normalizeClassKey(targetRombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Akses ditolak. Guru hanya dapat mengisi absensi kelas "${assigned}".`,
            });
            return;
          }
          targetRombel = assigned;
        } else {
          targetRombel = classAssignment.resolveCanonicalClassName(targetRombel);
        }

        if (!targetRombel) {
          res.status(400).json({ error: 'Kelas / Rombel wajib dipilih.' });
          return;
        }

        const selectedKey = normalizeClassKey(targetRombel);
        const classStudents = studentStore
          .getAllRaw()
          .filter(
            (s) => isStudentActive(s) && normalizeClassKey(s.rombelSaatIni) === selectedKey
          );
        const allowedIds = new Set(classStudents.map((s) => s.id));
        const targetStudents =
          requestedIds.length > 0
            ? requestedIds.filter((id) => allowedIds.has(id))
            : classStudents.map((s) => s.id);
        if (targetStudents.length === 0) {
          res.status(400).json({ error: 'Tidak ada siswa aktif pada kelas yang dipilih.' });
          return;
        }

        let appliedCount = 0;
        for (const dateIso of dates) {
          const existing = attendanceStore.getSheet(dateIso, targetRombel).sheet;
          const entriesPatch: Record<string, AttendanceStudentEntry> = {};
          for (const sid of targetStudents) {
            const prev = existing?.entries?.[sid];
            if (!overwriteExisting && prev && prev.status) continue;
            entriesPatch[sid] = { status, note };
            appliedCount++;
          }
          if (Object.keys(entriesPatch).length > 0) {
            attendanceStore.patchSheetEntries({
              date: dateIso,
              rombel: targetRombel,
              entries: entriesPatch,
              updatedBy,
              actorRole: auditActorRole,
              auditAction: 'BULK_INPUT',
              skipAudit: true,
            });
          }
        }

        attendanceStore.appendAuditLog({
          actorName: updatedBy,
          actorRole: auditActorRole,
          targetType: 'CLASS',
          targetId: targetRombel,
          targetName: targetRombel,
          date: dates.join(', '),
          action: 'BULK_INPUT',
          details: `Input massal kelas ${targetRombel} status "${status || 'Kosong'}" (${targetStudents.length} siswa x ${dates.length} tanggal)`,
          affectedCount: appliedCount,
        });
        firestoreBridge.schedulePush();
        res.json({ ok: true, appliedCount, updatedDates: dates.length });
      } catch (err) {
        if (
          err instanceof ClassAssignmentError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memproses input absensi massal.' });
      }
    }
  );

  app.get(
    '/api/attendance/audits',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req: AuthedRequest, res) => {
      try {
        const targetType =
          req.query.targetType === 'EXTRACURRICULAR'
            ? 'EXTRACURRICULAR'
            : req.query.targetType === 'CLASS'
              ? 'CLASS'
              : undefined;
        const targetId =
          typeof req.query.targetId === 'string' ? req.query.targetId.trim() : undefined;
        const limit = Number.parseInt(String(req.query.limit ?? '80'), 10) || 80;

        let audits = attendanceStore.listAuditLogs({
          targetType,
          targetId,
          limit: isSchoolWideManagerRole(req.authUser!.role) ? limit : 200,
        });

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          const myEkskulIds = new Set(
            extracurricularStore.listForUser(req.authUser!).map((e) => e.id)
          );
          audits = audits
            .filter((a) => {
              if (a.targetType === 'CLASS') {
                return Boolean(
                  assigned && normalizeClassKey(a.targetId) === normalizeClassKey(assigned)
                );
              }
              return myEkskulIds.has(a.targetId);
            })
            .slice(0, limit);
        }

        res.json({ audits });
      } catch {
        res.status(500).json({ error: 'Gagal memuat riwayat aktivitas absensi.' });
      }
    }
  );

  app.get('/api/attendance/monthly/export/excel', requireAuth, requireRoles(...STAFF_ROLES), async (req: AuthedRequest, res) => {
    try {
      const rombel = typeof req.query.rombel === 'string' ? req.query.rombel : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const rawDays = typeof req.query.schoolDays === 'string' ? req.query.schoolDays : '5';
      const schoolDaysMode: MonthlySchoolDaysMode =
        rawDays === '6' || rawDays === '7' ? rawDays : '5';
      const includeRecapCols = req.query.includeRecap !== '0';

      let data: MonthlyAttendanceResponse;
      if (req.authUser!.role === 'GURU') {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (!assigned) {
          res.status(403).json({
            error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
          });
          return;
        }
        if (rombel.trim() && normalizeClassKey(rombel) !== normalizeClassKey(assigned)) {
          res.status(403).json({
            error: `Akses ditolak. Guru hanya dapat mengekspor absensi kelas "${assigned}".`,
          });
          return;
        }
        data = buildMonthlyAttendanceResponse(assigned, month, schoolDaysMode, assigned);
      } else {
        data = buildMonthlyAttendanceResponse(rombel, month, schoolDaysMode);
      }

      const buffer = await buildMonthlyAttendanceExcelBuffer(data, { includeRecapCols });
      const safeRombel = (data.selectedRombel || 'semua')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const filename = `daftar-hadir-${safeRombel || 'kelas'}-${data.month}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`
      );
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Gagal membuat file Excel absensi bulanan.' });
    }
  });

  app.get('/api/attendance/export/all-sheets-excel', requireAuth, requireRoles(...STAFF_ROLES), async (req: AuthedRequest, res) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const rawDays = typeof req.query.schoolDays === 'string' ? req.query.schoolDays : '5';
      const schoolDaysMode: MonthlySchoolDaysMode =
        rawDays === '6' || rawDays === '7' ? rawDays : '5';
      const includeRecapCols = req.query.includeRecap === '1';

      const sheetsData: Array<{ tabName: string; data: MonthlyAttendanceResponse }> = [];
      let tabIndex = 1;

      if (isSchoolWideManagerRole(req.authUser!.role)) {
        for (const r of listActiveRombels()) {
          const data = buildMonthlyAttendanceResponse(r, month, schoolDaysMode);
          sheetsData.push({ tabName: `${tabIndex++}. ${r}`, data });
        }
        for (const ex of extracurricularStore.getAllRaw()) {
          const data = buildEkskulMonthlyResponse(ex.id, month, schoolDaysMode);
          sheetsData.push({ tabName: `${tabIndex++}. ${ex.name}`, data });
        }
      } else {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (assigned) {
          const data = buildMonthlyAttendanceResponse(assigned, month, schoolDaysMode, assigned);
          sheetsData.push({ tabName: `${tabIndex++}. ${assigned}`, data });
        }
        for (const ex of extracurricularStore.listForUser(req.authUser!)) {
          const data = buildEkskulMonthlyResponse(ex.id, month, schoolDaysMode);
          sheetsData.push({ tabName: `${tabIndex++}. ${ex.name}`, data });
        }
      }

      const settings = readSettings();
      const buffer = await buildAllAttendanceWorkbookBuffer(
        sheetsData,
        settings.identity.schoolName || 'Sekolah',
        { includeRecapCols }
      );
      const safeMonth = (month || new Date().toISOString().slice(0, 7)).replace(/[^0-9-]/g, '');
      const filename = `daftar-hadir-lengkap-${safeMonth}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`
      );
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Gagal membuat file Excel semua sheet absensi.' });
    }
  });

  app.post(
    '/api/attendance/import/preview',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    express.raw({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        'application/octet-stream',
      ],
      limit: '15mb',
    }),
    (req: AuthedRequest, res) => {
      try {
        const rawNameHeader = req.headers['x-filename'];
        const filename =
          typeof rawNameHeader === 'string'
            ? path.basename(decodeURIComponent(rawNameHeader))
            : 'absensi-dapodik.xlsx';
        const lower = filename.toLowerCase();
        if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
          res.status(400).json({
            error: 'Format file tidak didukung. Gunakan file XLSX atau XLS.',
          });
          return;
        }
        const buffer = req.body as Buffer;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          res.status(400).json({ error: 'File Excel kosong atau tidak terbaca.' });
          return;
        }

        const fallbackMonth =
          typeof req.headers['x-fallback-month'] === 'string'
            ? req.headers['x-fallback-month'].trim()
            : undefined;

        const preview = previewMultiSheetAttendanceExcel({
          buffer,
          filename,
          students: studentStore.getAllRaw(),
          extracurriculars: extracurricularStore.getAllRaw(),
          fallbackMonth,
        });
        res.json(preview.response);
      } catch (err) {
        if (err instanceof AttendanceExcelImportError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membaca file Excel absensi.' });
      }
    }
  );

  app.post(
    '/api/attendance/import/commit',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        if (
          req.authUser!.role !== 'GURU' &&
          !hasStaffCapability(req.authUser!.role, 'canEditStudents')
        ) {
          res.status(403).json({
            error: 'Peran Anda hanya memiliki akses lihat dan tidak dapat mengimpor absensi.',
          });
          return;
        }
        const previewId = String(req.body?.previewId ?? '').trim();
        const createMissingEkskul =
          isAdminRole(req.authUser!.role) && req.body?.createMissingEkskul === true;
        const selectedSheetNames = Array.isArray(req.body?.sheetNames)
          ? new Set(
              req.body.sheetNames.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
            )
          : null;

        const cached = getCachedAttendanceImportPreview(previewId);
        if (!cached) {
          res.status(404).json({
            error: 'Sesi preview import absensi sudah berakhir. Silakan unggah ulang file.',
          });
          return;
        }

        const actorName = req.authUser?.fullName || req.authUser?.username || 'Pengguna';
        const actorRole = req.authUser!.role;
        const auditActorRole = actorRole === 'GURU' ? 'GURU' : 'OPERATOR';
        const assignedClass =
          actorRole === 'GURU'
            ? classAssignment.getEffectiveAssignedClassForAccount(req.authUser!)
            : '';

        let importedSheets = 0;
        let importedEntries = 0;
        const skippedSheets: Array<{ sheetName: string; reason: string }> = [];

        for (const sheet of cached.sheets) {
          if (selectedSheetNames && !selectedSheetNames.has(sheet.sheetName)) {
            continue;
          }
          if (sheet.entries.length === 0) {
            skippedSheets.push({
              sheetName: sheet.sheetName,
              reason: 'Tidak ada sel kehadiran H/S/I/A yang cocok dengan data siswa.',
            });
            continue;
          }

          if (sheet.detectedType === 'EXTRACURRICULAR') {
            let act =
              (sheet.matchedTargetId
                ? extracurricularStore.getById(sheet.matchedTargetId)
                : null) || extracurricularStore.findByName(sheet.targetName);

            if (!act && createMissingEkskul) {
              const allTeachers = teacherStore.getAllRaw();
              const matchedTeacher = sheet.leaderName
                ? allTeachers.find(
                    (t) =>
                      t.nama.trim().toLowerCase() ===
                      sheet.leaderName.trim().toLowerCase()
                  )
                : undefined;
              act = extracurricularStore.createActivity({
                name: sheet.targetName,
                category: 'Ekstrakurikuler',
                schedule: '',
                location: '',
                description: `Dibuat otomatis dari import sheet ${sheet.sheetName}`,
                pembinaTeacherId: matchedTeacher?.id ?? null,
                pembinaName: matchedTeacher?.nama || sheet.leaderName,
                pembinaNip: matchedTeacher?.nip || '',
                memberStudentIds: Array.from(
                  new Set(sheet.entries.map((e) => e.studentId))
                ),
                active: true,
              });
            }

            if (!act) {
              skippedSheets.push({
                sheetName: sheet.sheetName,
                reason: `Ekstrakurikuler "${sheet.targetName}" belum terdaftar.`,
              });
              continue;
            }

            if (
              actorRole === 'GURU' &&
              !extracurricularStore.isTeacherPembina(act, req.authUser!)
            ) {
              skippedSheets.push({
                sheetName: sheet.sheetName,
                reason: `Anda bukan Pembina ekstrakurikuler "${act.name}".`,
              });
              continue;
            }

            const participantIds = Array.from(
              new Set(sheet.entries.map((e) => e.studentId))
            );
            act = extracurricularStore.addMembersIfMissing(act.id, participantIds) || act;

            const byDate = new Map<string, Record<string, AttendanceStudentEntry>>();
            for (const item of sheet.entries) {
              const map = byDate.get(item.date) || {};
              map[item.studentId] = { status: item.status, note: item.note };
              byDate.set(item.date, map);
            }
            for (const [dateIso, entries] of byDate.entries()) {
              attendanceStore.patchEkskulSheetEntries({
                date: dateIso,
                ekskulId: act.id,
                ekskulName: act.name,
                pembinaTeacherId: act.pembinaTeacherId,
                pembinaName: act.pembinaName,
                pembinaNip: act.pembinaNip,
                entries,
                updatedBy: actorName,
                actorRole: auditActorRole,
                auditAction: 'IMPORT_EXCEL',
                skipAudit: true,
              });
            }

            attendanceStore.appendAuditLog({
              actorName,
              actorRole: auditActorRole,
              targetType: 'EXTRACURRICULAR',
              targetId: act.id,
              targetName: act.name,
              date: sheet.month,
              action: 'IMPORT_EXCEL',
              details: `Import Excel sheet "${sheet.sheetName}" (${sheet.entries.length} entri kehadiran)`,
              affectedCount: sheet.entries.length,
            });
            importedSheets++;
            importedEntries += sheet.entries.length;
          } else {
            const canonicalRombel = classAssignment.resolveCanonicalClassName(
              sheet.targetName
            );
            if (!canonicalRombel) {
              skippedSheets.push({
                sheetName: sheet.sheetName,
                reason: 'Nama kelas/rombel tidak terdeteksi.',
              });
              continue;
            }
            if (
              actorRole === 'GURU' &&
              (!assignedClass ||
                normalizeClassKey(canonicalRombel) !== normalizeClassKey(assignedClass))
            ) {
              skippedSheets.push({
                sheetName: sheet.sheetName,
                reason: `Guru hanya berhak mengimpor absensi kelas "${assignedClass || '-'}".`,
              });
              continue;
            }

            const byDate = new Map<string, Record<string, AttendanceStudentEntry>>();
            for (const item of sheet.entries) {
              const map = byDate.get(item.date) || {};
              map[item.studentId] = { status: item.status, note: item.note };
              byDate.set(item.date, map);
            }
            for (const [dateIso, entries] of byDate.entries()) {
              attendanceStore.patchSheetEntries({
                date: dateIso,
                rombel: canonicalRombel,
                entries,
                updatedBy: actorName,
                actorRole: auditActorRole,
                auditAction: 'IMPORT_EXCEL',
                skipAudit: true,
              });
            }

            attendanceStore.appendAuditLog({
              actorName,
              actorRole: auditActorRole,
              targetType: 'CLASS',
              targetId: canonicalRombel,
              targetName: canonicalRombel,
              date: sheet.month,
              action: 'IMPORT_EXCEL',
              details: `Import Excel sheet "${sheet.sheetName}" ke kelas ${canonicalRombel} (${sheet.entries.length} entri)`,
              affectedCount: sheet.entries.length,
            });
            importedSheets++;
            importedEntries += sheet.entries.length;
          }
        }

        consumeCachedAttendanceImportPreview(previewId);
        if (importedEntries > 0) {
          firestoreBridge.schedulePush();
        }
        res.json({
          ok: true,
          importedSheets,
          importedEntries,
          skippedSheets,
        });
      } catch (err) {
        if (
          err instanceof ExtracurricularStoreError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan hasil import Excel absensi.' });
      }
    }
  );

  // =========================================================================
  // EXTRACURRICULAR MASTER & ATTENDANCE ROUTES
  // =========================================================================

  app.get(
    '/api/extracurriculars',
    requireAuth,
    requireStaffPermission('absensi-ekskul'),
    (req: AuthedRequest, res) => {
      try {
        const context = buildAttendanceContext();
        const activities = extracurricularStore.listForUser(req.authUser!);
        const isManager = isSchoolWideManagerRole(req.authUser!.role);
        const canManageMaster =
          isAdminRole(req.authUser!.role) ||
          hasStaffCapability(req.authUser!.role, 'canEditStudents');
        const teachers = isManager
          ? teacherStore
              .getAllRaw()
              .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
              .map((t) => ({
                id: t.id,
                nama: t.nama,
                nip: t.nip,
                jabatan: t.jabatan || '',
              }))
          : [];
        const students = buildDeduplicatedStudentPool(
          studentStore.getAllRaw().filter(isStudentActive)
        )
          .map(({ student: s }) => s)
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          .map((s) => ({
            id: s.id,
            nisn: s.nisn,
            nipd: s.nipd,
            nama: s.nama,
            jk: s.jk,
            rombelSaatIni: s.rombelSaatIni,
          }));

        const payload: ExtracurricularOverviewResponse = {
          context,
          activities,
          supervisedOnly: !isManager,
          canManageMaster,
          teachers,
          students,
        };
        res.json(payload);
      } catch {
        res.status(500).json({ error: 'Gagal memuat data ekstrakurikuler.' });
      }
    }
  );

  function inferEkskulCategoryFromName(name: string): string {
    const lower = name.toLowerCase();
    if (/pramuka|paskibra|pmr|uks|dokter kecil/.test(lower)) return 'Kepanduan';
    if (
      /silat|karate|taekwondo|badminton|bulu\s*tangkis|voll?y|voli|futsal|bola|basket|renang|atletik|catur|tenis|panah/.test(
        lower
      )
    ) {
      return 'Olahraga';
    }
    if (/hadroh|marawis|qasidah|btq|tahfi[dz]|rohis|mtq|tilawah|kaligrafi|agama/.test(lower)) {
      return 'Keagamaan';
    }
    if (/degung|tari|musik|marching|drum|angklung|paduan\s*suara|lukis|teater|seni|karawitan/.test(lower)) {
      return 'Seni';
    }
    if (/english|inggris|sains|matematika|komputer|coding|robotik|karya\s*ilmiah|jurnalistik/.test(lower)) {
      return 'Akademik';
    }
    return 'Ekstrakurikuler';
  }

  function normalizeEkskulNameKey(val: unknown): string {
    return String(val ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function buildEkskulFromLegerData(requestedYear?: string, requestedSemester?: string) {
    const settings = readSettings();
    const fallbackYear = settings.identity.academicYear || '2026/2027';
    const allRapor = academicStore.listRaporEntries();
    const periodMap = new Map<string, { academicYear: string; semester: 'Ganjil' | 'Genap'; entryCount: number }>();
    for (const r of allRapor) {
      const sem: 'Ganjil' | 'Genap' = r.semester === 'Genap' ? 'Genap' : 'Ganjil';
      const pKey = `${r.academicYear}|${sem}`;
      const existing = periodMap.get(pKey);
      if (existing) {
        existing.entryCount += 1;
      } else {
        periodMap.set(pKey, { academicYear: r.academicYear, semester: sem, entryCount: 1 });
      }
    }
    const availablePeriods = Array.from(periodMap.values()).sort((a, b) => {
      const cmpYear = b.academicYear.localeCompare(a.academicYear, 'id', { numeric: true });
      if (cmpYear !== 0) return cmpYear;
      return a.semester === 'Genap' && b.semester === 'Ganjil' ? -1 : a.semester === 'Ganjil' && b.semester === 'Genap' ? 1 : 0;
    });
    const yearSet = new Set<string>(academicStore.listAvailableAcademicYears(fallbackYear));
    for (const p of availablePeriods) yearSet.add(p.academicYear);
    const availableAcademicYears = Array.from(yearSet).sort((a, b) =>
      b.localeCompare(a, 'id', { numeric: true })
    );

    let academicYear = requestedYear && requestedYear.trim() ? requestedYear.trim() : '';
    let semester: 'Ganjil' | 'Genap' =
      requestedSemester === 'Genap'
        ? 'Genap'
        : requestedSemester === 'Ganjil'
          ? 'Ganjil'
          : 'Ganjil';

    if (!academicYear) {
      if (availablePeriods.length > 0) {
        academicYear = availablePeriods[0].academicYear;
        semester = availablePeriods[0].semester;
      } else {
        academicYear = fallbackYear;
      }
    }

    const entries = allRapor.filter(
      (r) => r.academicYear === academicYear && r.semester === semester
    );

    const activePool = buildDeduplicatedStudentPool(
      studentStore.getAllRaw().filter(isStudentActive)
    );
    const activeById = new Map<string, { id: string; nama: string; rombel: string }>();
    for (const { student } of activePool) {
      activeById.set(student.id, {
        id: student.id,
        nama: student.nama,
        rombel: student.rombelSaatIni || '',
      });
    }

    const legerConfig = academicStore.getLegerConfig();
    const configByKey = new Map<string, string>();
    const configByNormName = new Map<string, { key: string; label: string }>();
    for (const cfg of legerConfig.extracurriculars || []) {
      const label = String(cfg.label || '').trim();
      const key = String(cfg.key || '').trim();
      if (key && label) {
        configByKey.set(key.toUpperCase(), label);
        configByNormName.set(normalizeEkskulNameKey(label), { key: key.toUpperCase(), label });
      }
    }

    const existingActivities = extracurricularStore.getAllRaw();
    const existingByNormName = new Map(
      existingActivities.map((act) => [normalizeEkskulNameKey(act.name), act])
    );

    interface AggEkskul {
      key: string;
      name: string;
      studentPredMap: Map<string, string>;
      unlinkedIds: Set<string>;
      predicateCounts: Record<string, number>;
    }
    const aggMap = new Map<string, AggEkskul>();

    for (const r of entries) {
      const scores = r.extracurricularScores || [];
      if (!scores.length) continue;
      const activeStudent = activeById.get(r.studentId);

      for (const ex of scores) {
        const pred = String(ex.predicate || '').trim().toUpperCase();
        if (!pred) continue;
        const rawKey = String(ex.key || '').trim().toUpperCase();
        const rawName = String(ex.name || '').trim();
        const resolvedName =
          (rawKey && configByKey.get(rawKey)) ||
          (rawName && configByNormName.get(normalizeEkskulNameKey(rawName))?.label) ||
          rawName ||
          rawKey;
        if (!resolvedName) continue;
        const resolvedNorm = normalizeEkskulNameKey(resolvedName);
        const resolvedKey =
          (rawKey && configByKey.has(rawKey) ? rawKey : '') ||
          configByNormName.get(resolvedNorm)?.key ||
          resolvedName
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');

        let agg = aggMap.get(resolvedNorm);
        if (!agg) {
          agg = {
            key: resolvedKey,
            name: resolvedName,
            studentPredMap: new Map(),
            unlinkedIds: new Set(),
            predicateCounts: {},
          };
          aggMap.set(resolvedNorm, agg);
        }

        if (activeStudent) {
          if (!agg.studentPredMap.has(activeStudent.id)) {
            agg.studentPredMap.set(activeStudent.id, pred);
            agg.predicateCounts[pred] = (agg.predicateCounts[pred] || 0) + 1;
          }
        } else {
          agg.unlinkedIds.add(r.studentId);
        }
      }
    }

    const items = Array.from(aggMap.values())
      .map((agg) => {
        const legerStudentIds = Array.from(agg.studentPredMap.keys());
        const existingAct = existingByNormName.get(normalizeEkskulNameKey(agg.name)) || null;
        const existingIds = existingAct ? existingAct.memberStudentIds : [];
        const existingActiveIds = existingIds.filter((id) => activeById.has(id));
        const existingActiveSet = new Set(existingActiveIds);
        const legerSet = new Set(legerStudentIds);
        const newStudentsCount = legerStudentIds.filter((id) => !existingActiveSet.has(id)).length;
        const removedStudentsCount = existingActiveIds.filter((id) => !legerSet.has(id)).length;
        const mergedSet = new Set([...existingActiveIds, ...legerStudentIds]);

        const sampleStudents = legerStudentIds
          .map((id) => {
            const st = activeById.get(id)!;
            return {
              id,
              nama: st.nama,
              rombel: st.rombel,
              predicate: agg.studentPredMap.get(id) || '',
            };
          })
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          .slice(0, 6);

        return {
          key: agg.key,
          name: agg.name,
          suggestedCategory: inferEkskulCategoryFromName(agg.name),
          legerStudentIds,
          legerStudentCount: legerStudentIds.length,
          unlinkedCount: agg.unlinkedIds.size,
          predicateCounts: agg.predicateCounts,
          existingActivity: existingAct,
          existingActivityId: existingAct?.id || null,
          existingActivityName: existingAct?.name || null,
          existingMemberCount: existingActiveIds.length,
          newStudentsCount,
          removedStudentsCount,
          mergedMemberCount: mergedSet.size,
          sampleStudents,
          activeIdSet: activeById,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    return {
      academicYear,
      semester,
      availableAcademicYears,
      availablePeriods,
      totalRaporEntries: entries.length,
      items,
    };
  }

  app.get(
    '/api/extracurriculars/from-leger/preview',
    requireAuth,
    requireStaffPermission('absensi-ekskul', 'canEditStudents'),
    (req: AuthedRequest, res) => {
      try {
        const reqYear = typeof req.query.academicYear === 'string' ? req.query.academicYear : '';
        const reqSem = typeof req.query.semester === 'string' ? req.query.semester : '';
        const data = buildEkskulFromLegerData(reqYear, reqSem);
        res.json({
          academicYear: data.academicYear,
          semester: data.semester,
          availableAcademicYears: data.availableAcademicYears,
          availablePeriods: data.availablePeriods,
          totalRaporEntries: data.totalRaporEntries,
          items: data.items.map(
            ({
              legerStudentIds: _omitIds,
              existingActivity: _omitAct,
              activeIdSet: _omitActive,
              ...pub
            }) => pub
          ),
        });
      } catch {
        res.status(500).json({ error: 'Gagal membaca data ekstrakurikuler dari leger.' });
      }
    }
  );

  app.post(
    '/api/extracurriculars/from-leger/sync',
    requireAuth,
    requireStaffPermission('absensi-ekskul', 'canEditStudents'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const reqYear = typeof body.academicYear === 'string' ? body.academicYear.trim() : '';
        const reqSem = body.semester === 'Genap' ? 'Genap' : 'Ganjil';
        const mode: 'MERGE' | 'REPLACE' = body.mode === 'REPLACE' ? 'REPLACE' : 'MERGE';
        const selectedKeys = new Set(
          Array.isArray(body.selectedKeys)
            ? body.selectedKeys.map((k: unknown) => String(k || '').trim().toUpperCase()).filter(Boolean)
            : []
        );

        if (selectedKeys.size === 0) {
          res.status(400).json({ error: 'Pilih minimal satu kegiatan ekstrakurikuler untuk ditarik.' });
          return;
        }

        const preview = buildEkskulFromLegerData(reqYear, reqSem);
        let createdCount = 0;
        let updatedCount = 0;
        let totalMembersSynced = 0;
        const results: Array<{
          key: string;
          name: string;
          action: 'CREATED' | 'UPDATED' | 'SKIPPED';
          memberCount: number;
          addedCount: number;
        }> = [];

        for (const item of preview.items) {
          if (!selectedKeys.has(item.key.toUpperCase())) continue;

          if (item.existingActivity) {
            const prevIds = (item.existingActivity.memberStudentIds || []).filter((id) =>
              item.activeIdSet.has(id)
            );
            const prevSet = new Set(prevIds);
            const nextIds =
              mode === 'REPLACE'
                ? item.legerStudentIds
                : Array.from(new Set([...prevIds, ...item.legerStudentIds]));
            const addedCount = nextIds.filter((id) => !prevSet.has(id)).length;

            const updated = extracurricularStore.updateActivity(item.existingActivity.id, {
              name: item.existingActivity.name,
              category: item.existingActivity.category || item.suggestedCategory,
              schedule: item.existingActivity.schedule || '',
              location: item.existingActivity.location || '',
              description: item.existingActivity.description || '',
              pembinaTeacherId: item.existingActivity.pembinaTeacherId || null,
              pembinaName: item.existingActivity.pembinaName || '',
              pembinaNip: item.existingActivity.pembinaNip || '',
              memberStudentIds: nextIds,
              active: item.existingActivity.active !== false,
            });
            updatedCount += 1;
            totalMembersSynced += updated.memberStudentIds.length;
            results.push({
              key: item.key,
              name: updated.name,
              action: 'UPDATED',
              memberCount: updated.memberStudentIds.length,
              addedCount,
            });
          } else {
            const created = extracurricularStore.createActivity({
              name: item.name,
              category: item.suggestedCategory,
              schedule: '',
              location: '',
              description: `Ditarik otomatis dari Leger Nilai ${preview.academicYear} ${preview.semester}`,
              pembinaTeacherId: null,
              pembinaName: '',
              pembinaNip: '',
              memberStudentIds: item.legerStudentIds,
              active: true,
            });
            createdCount += 1;
            totalMembersSynced += created.memberStudentIds.length;
            results.push({
              key: item.key,
              name: created.name,
              action: 'CREATED',
              memberCount: created.memberStudentIds.length,
              addedCount: created.memberStudentIds.length,
            });
          }
        }

        if (createdCount === 0 && updatedCount === 0) {
          res.status(400).json({ error: 'Tidak ada data ekstrakurikuler yang cocok untuk ditarik.' });
          return;
        }

        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'EXTRACURRICULAR',
          targetId: 'LEGER_SYNC',
          targetName: 'Tarik Ekskul dari Leger',
          date: new Date().toISOString().slice(0, 10),
          action: 'MANAGE_EKSKUL',
          details: `Tarik ekstrakurikuler dari Leger ${preview.academicYear} ${preview.semester} (${mode}): ${createdCount} baru, ${updatedCount} diperbarui (${results.map((r) => `${r.name}: ${r.memberCount}`).join(', ')})`,
          affectedCount: totalMembersSynced,
        });
        firestoreBridge.schedulePush();

        res.json({
          ok: true,
          createdCount,
          updatedCount,
          totalMembersSynced,
          results,
        });
      } catch (err) {
        if (err instanceof ExtracurricularStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menarik data ekstrakurikuler dari leger.' });
      }
    }
  );

  app.post(
    '/api/extracurriculars',
    requireAuth,
    requireStaffPermission('absensi-ekskul', 'canEditStudents'),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const pembinaId =
          typeof body.pembinaTeacherId === 'string' && body.pembinaTeacherId.trim()
            ? body.pembinaTeacherId.trim()
            : null;
        const matchedTeacher = pembinaId
          ? teacherStore.getAllRaw().find((t) => t.id === pembinaId)
          : undefined;

        const created = extracurricularStore.createActivity({
          name: String(body.name ?? ''),
          category: String(body.category ?? ''),
          schedule: String(body.schedule ?? ''),
          location: String(body.location ?? ''),
          description: String(body.description ?? ''),
          pembinaTeacherId: pembinaId,
          pembinaName: matchedTeacher?.nama || String(body.pembinaName ?? ''),
          pembinaNip: matchedTeacher?.nip || String(body.pembinaNip ?? ''),
          memberStudentIds: Array.isArray(body.memberStudentIds)
            ? body.memberStudentIds
            : [],
          active: body.active !== false,
        });

        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'EXTRACURRICULAR',
          targetId: created.id,
          targetName: created.name,
          date: new Date().toISOString().slice(0, 10),
          action: 'MANAGE_EKSKUL',
          details: `Menambahkan ekstrakurikuler "${created.name}" (${created.memberStudentIds.length} peserta)`,
          affectedCount: created.memberStudentIds.length,
        });
        firestoreBridge.schedulePush();
        res.status(201).json({ activity: created });
      } catch (err) {
        if (err instanceof ExtracurricularStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan kegiatan ekstrakurikuler.' });
      }
    }
  );

  app.put(
    '/api/extracurriculars/:id',
    requireAuth,
    requireStaffPermission('absensi-ekskul', 'canEditStudents'),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const pembinaId =
          typeof body.pembinaTeacherId === 'string' && body.pembinaTeacherId.trim()
            ? body.pembinaTeacherId.trim()
            : null;
        const matchedTeacher = pembinaId
          ? teacherStore.getAllRaw().find((t) => t.id === pembinaId)
          : undefined;

        const updated = extracurricularStore.updateActivity(req.params.id, {
          name: String(body.name ?? ''),
          category: String(body.category ?? ''),
          schedule: String(body.schedule ?? ''),
          location: String(body.location ?? ''),
          description: String(body.description ?? ''),
          pembinaTeacherId: pembinaId,
          pembinaName: matchedTeacher?.nama || String(body.pembinaName ?? ''),
          pembinaNip: matchedTeacher?.nip || String(body.pembinaNip ?? ''),
          memberStudentIds: Array.isArray(body.memberStudentIds)
            ? body.memberStudentIds
            : [],
          active: body.active !== false,
        });

        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'EXTRACURRICULAR',
          targetId: updated.id,
          targetName: updated.name,
          date: new Date().toISOString().slice(0, 10),
          action: 'MANAGE_EKSKUL',
          details: `Memperbarui ekstrakurikuler "${updated.name}" (${updated.memberStudentIds.length} peserta)`,
          affectedCount: updated.memberStudentIds.length,
        });
        firestoreBridge.schedulePush();
        res.json({ activity: updated });
      } catch (err) {
        if (err instanceof ExtracurricularStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui ekstrakurikuler.' });
      }
    }
  );

  app.delete(
    '/api/extracurriculars/:id',
    requireAuth,
    requireStaffPermission('absensi-ekskul', 'canEditStudents'),
    (req: AuthedRequest, res) => {
      try {
        const removed = extracurricularStore.deleteActivity(req.params.id);
        const removedSheetIds = attendanceStore.deleteEkskulSheetsForActivity(removed.id);
        void firestoreBridge.deleteExtracurricular(removed.id);
        for (const sid of removedSheetIds) {
          void firestoreBridge.deleteAttendance(sid);
        }
        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'EXTRACURRICULAR',
          targetId: removed.id,
          targetName: removed.name,
          date: new Date().toISOString().slice(0, 10),
          action: 'MANAGE_EKSKUL',
          details: `Menghapus ekstrakurikuler "${removed.name}" dan ${removedSheetIds.length} lembar absensi`,
          affectedCount: removedSheetIds.length,
        });
        firestoreBridge.schedulePush();
        res.json({ ok: true, removedSheetIds });
      } catch (err) {
        if (err instanceof ExtracurricularStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus ekstrakurikuler.' });
      }
    }
  );

  app.get(
    '/api/extracurriculars/:id/attendance',
    requireAuth,
    requireStaffPermission('absensi-ekskul'),
    (req: AuthedRequest, res) => {
      try {
        const activity = extracurricularStore.getById(req.params.id);
        if (!activity) {
          res.status(404).json({ error: 'Kegiatan ekstrakurikuler tidak ditemukan.' });
          return;
        }
        if (
          req.authUser!.role === 'GURU' &&
          !extracurricularStore.isTeacherPembina(activity, req.authUser!)
        ) {
          res.status(403).json({
            error: `Akses ditolak. Anda bukan Pembina ekstrakurikuler "${activity.name}".`,
          });
          return;
        }
        const month = typeof req.query.month === 'string' ? req.query.month : '';
        const rawDays = typeof req.query.schoolDays === 'string' ? req.query.schoolDays : '7';
        const schoolDaysMode: MonthlySchoolDaysMode =
          rawDays === '5' || rawDays === '6' ? rawDays : '7';
        res.json(buildEkskulMonthlyResponse(activity.id, month, schoolDaysMode));
      } catch (err) {
        if (err instanceof ExtracurricularStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memuat absensi ekstrakurikuler.' });
      }
    }
  );

  app.put(
    '/api/extracurriculars/:id/attendance',
    requireAuth,
    requireStaffPermission('absensi-ekskul'),
    express.json({ limit: '2mb' }),
    (req: AuthedRequest, res) => {
      try {
        const activity = extracurricularStore.getById(req.params.id);
        if (!activity) {
          res.status(404).json({ error: 'Kegiatan ekstrakurikuler tidak ditemukan.' });
          return;
        }
        if (
          req.authUser!.role === 'GURU' &&
          !extracurricularStore.isTeacherPembina(activity, req.authUser!)
        ) {
          res.status(403).json({
            error: `Akses ditolak. Anda bukan Pembina ekstrakurikuler "${activity.name}".`,
          });
          return;
        }
        if (
          req.authUser!.role !== 'GURU' &&
          !hasStaffCapability(req.authUser!.role, 'canEditStudents')
        ) {
          res.status(403).json({
            error: 'Peran Anda hanya memiliki akses lihat pada absensi ekstrakurikuler.',
          });
          return;
        }

        const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];
        if (changes.length === 0) {
          res.status(400).json({ error: 'Tidak ada perubahan absensi ekstrakurikuler untuk disimpan.' });
          return;
        }

        const updatedBy = req.authUser?.fullName || req.authUser?.username || 'Pembina';
        const auditActorRole = req.authUser!.role === 'GURU' ? 'GURU' : 'OPERATOR';
        for (const ch of changes) {
          if (!ch || typeof ch !== 'object') continue;
          attendanceStore.patchEkskulSheetEntries({
            date: String((ch as { date?: unknown }).date ?? ''),
            ekskulId: activity.id,
            ekskulName: activity.name,
            pembinaTeacherId: activity.pembinaTeacherId,
            pembinaName: activity.pembinaName,
            pembinaNip: activity.pembinaNip,
            entries: ((ch as { entries?: unknown }).entries ?? {}) as Record<string, any>,
            updatedBy,
            actorRole: auditActorRole,
          });
        }

        firestoreBridge.schedulePush();
        res.json({ ok: true, updatedDates: changes.length });
      } catch (err) {
        if (
          err instanceof ExtracurricularStoreError ||
          err instanceof AttendanceStoreError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan absensi ekstrakurikuler.' });
      }
    }
  );

  app.get(
    '/api/extracurriculars/:id/attendance/export/excel',
    requireAuth,
    requireStaffPermission('absensi-ekskul'),
    async (req: AuthedRequest, res) => {
      try {
        const activity = extracurricularStore.getById(req.params.id);
        if (!activity) {
          res.status(404).json({ error: 'Kegiatan ekstrakurikuler tidak ditemukan.' });
          return;
        }
        if (
          req.authUser!.role === 'GURU' &&
          !extracurricularStore.isTeacherPembina(activity, req.authUser!)
        ) {
          res.status(403).json({
            error: `Akses ditolak. Anda bukan Pembina ekstrakurikuler "${activity.name}".`,
          });
          return;
        }

        const month = typeof req.query.month === 'string' ? req.query.month : '';
        const rawDays = typeof req.query.schoolDays === 'string' ? req.query.schoolDays : '7';
        const schoolDaysMode: MonthlySchoolDaysMode =
          rawDays === '5' || rawDays === '6' ? rawDays : '7';
        const includeRecapCols = req.query.includeRecap !== '0';

        const data = buildEkskulMonthlyResponse(activity.id, month, schoolDaysMode);
        const buffer = await buildMonthlyAttendanceExcelBuffer(data, { includeRecapCols });
        const safeName = activity.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        const filename = `daftar-hadir-ekskul-${safeName || 'kegiatan'}-${data.month}.xlsx`;

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${filename}"`
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file Excel absensi ekstrakurikuler.' });
      }
    }
  );

  // =========================================================================
  // SEMESTER & ANNUAL RECAP ROUTES
  // =========================================================================

  const MONTH_LABELS_ID = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const MONTH_SHORT_ID = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];

  function parseAcademicYearStart(academicYear: string): number {
    const m = /(20\d{2})\s*[\/-]\s*(20\d{2})/.exec(academicYear || '');
    if (m) return Number.parseInt(m[1], 10);
    const single = /(20\d{2})/.exec(academicYear || '');
    if (single) return Number.parseInt(single[1], 10);
    const now = new Date();
    return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  }

  function countMonToFriUpToToday(monthIso: string, todayIso: string): number {
    const [yStr, mStr] = monthIso.split('-');
    const y = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let count = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthIso}-${String(d).padStart(2, '0')}`;
      if (iso > todayIso) break;
      const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      if (wd >= 1 && wd <= 5) count++;
    }
    return count;
  }

  function buildPeriodRecapResponse(params: {
    user: AuthUser;
    periodKind: 'SEMESTER' | 'ANNUAL';
    targetType: AttendanceTargetType;
    targetId: string;
    academicYear: string;
    semester: AttendanceSemester;
  }): PeriodAttendanceRecapResponse {
    const context = buildAttendanceContext();
    const academicYear = params.academicYear.trim() || context.academicYear || '2026/2027';
    const semester: AttendanceSemester =
      params.semester === 'Genap' ? 'Genap' : 'Ganjil';
    const startYear = parseAcademicYearStart(academicYear);
    const endYear = startYear + 1;

    const allMonths: PeriodAttendanceRecapResponse['months'] = [
      ...[7, 8, 9, 10, 11, 12].map((mNum) => ({
        month: `${startYear}-${String(mNum).padStart(2, '0')}`,
        label: `${MONTH_LABELS_ID[mNum - 1]} ${startYear}`,
        shortLabel: `${MONTH_SHORT_ID[mNum - 1]} ${String(startYear).slice(-2)}`,
        semester: 'Ganjil' as AttendanceSemester,
      })),
      ...[1, 2, 3, 4, 5, 6].map((mNum) => ({
        month: `${endYear}-${String(mNum).padStart(2, '0')}`,
        label: `${MONTH_LABELS_ID[mNum - 1]} ${endYear}`,
        shortLabel: `${MONTH_SHORT_ID[mNum - 1]} ${String(endYear).slice(-2)}`,
        semester: 'Genap' as AttendanceSemester,
      })),
    ];

    const months =
      params.periodKind === 'ANNUAL'
        ? allMonths
        : allMonths.filter((m) => m.semester === semester);

    // Build available targets per RBAC
    const availableTargets: RecapTargetOption[] = [];
    if (params.targetType === 'EXTRACURRICULAR') {
      const list = extracurricularStore.listForUser(params.user);
      for (const act of list) {
        availableTargets.push({
          id: act.id,
          label: act.name,
          targetType: 'EXTRACURRICULAR',
          leaderName: act.pembinaName,
          leaderNip: act.pembinaNip,
        });
      }
    } else {
      const allRawRombels = listActiveRombels();
      const allowedRombels =
        isSchoolWideManagerRole(params.user.role)
          ? allRawRombels
          : (() => {
              const assigned = classAssignment.getEffectiveAssignedClassForAccount(params.user);
              return assigned ? [assigned] : [];
            })();
      for (const r of allowedRombels) {
        const hm = attendanceStore.getSheet(new Date().toISOString().slice(0, 10), r).homeroom;
        availableTargets.push({
          id: r,
          label: r,
          targetType: 'CLASS',
          leaderName: hm.teacherName,
          leaderNip: hm.teacherNip,
        });
      }
    }

    const matchedTarget =
      availableTargets.find(
        (t) =>
          t.id === params.targetId ||
          normalizeClassKey(t.id) === normalizeClassKey(params.targetId)
      ) || availableTargets[0] || null;

    if (!matchedTarget) {
      return {
        periodKind: params.periodKind,
        context,
        targetType: params.targetType,
        availableTargets: [],
        selectedTargetId: '',
        selectedTargetLabel: '',
        leaderLabel: params.targetType === 'EXTRACURRICULAR' ? 'Pembina' : 'Wali Kelas',
        leaderName: '',
        leaderNip: '',
        academicYear,
        semester,
        months,
        students: [],
        summary: {
          totalStudents: 0,
          male: 0,
          female: 0,
          totalHadir: 0,
          totalSakit: 0,
          totalIzin: 0,
          totalAlpa: 0,
          totalBelum: 0,
          attendanceRate: 0,
        },
      };
    }

    const monthStrings = months.map((m) => m.month);
    const todayIso = getTodayJakartaIso();
    const allStudents = studentStore.getAllRaw();
    let participantPool: Array<{ student: (typeof allStudents)[number]; aliasIds: string[] }> = [];
    let sheetsByMonth: Record<string, Record<string, { entries: Record<string, AttendanceStudentEntry> }>> = {};

    if (params.targetType === 'EXTRACURRICULAR') {
      const activity = extracurricularStore.getById(matchedTarget.id);
      sheetsByMonth = attendanceStore.getEkskulSheetsInMonths(monthStrings, matchedTarget.id);
      const memberSet = new Set(activity?.memberStudentIds || []);
      for (const monthMap of Object.values(sheetsByMonth)) {
        for (const sh of Object.values(monthMap)) {
          for (const sid of Object.keys(sh.entries || {})) {
            memberSet.add(sid);
          }
        }
      }
      const filteredParticipants = allStudents
        .filter((s) => Boolean(s.id && memberSet.has(s.id)))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
      participantPool = buildDeduplicatedStudentPool(filteredParticipants);
    } else {
      const classRes = attendanceStore.getClassSheetsInMonths(monthStrings, matchedTarget.id);
      sheetsByMonth = classRes.sheetsByMonth;
      const recordedIds = new Set<string>();
      for (const monthMap of Object.values(sheetsByMonth)) {
        for (const sh of Object.values(monthMap)) {
          for (const sid of Object.keys(sh.entries || {})) {
            recordedIds.add(sid);
          }
        }
      }
      const key = normalizeClassKey(matchedTarget.id);
      const filteredParticipants = allStudents
        .filter(
          (s) =>
            Boolean(s.id) &&
            normalizeClassKey(s.rombelSaatIni) === key &&
            (isStudentActive(s) || recordedIds.has(s.id))
        )
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
      participantPool = buildDeduplicatedStudentPool(filteredParticipants);
    }

    let male = 0;
    let female = 0;
    let grandH = 0;
    let grandS = 0;
    let grandI = 0;
    let grandA = 0;
    let grandBelum = 0;

    const studentRows: RecapStudentRow[] = participantPool.map(({ student: s, aliasIds }, idx) => {
      const jkClean = (s.jk || '').trim().toUpperCase();
      if (jkClean === 'L') male++;
      if (jkClean === 'P') female++;

      const monthlyBreakdown: Record<string, RecapMonthCell> = {};
      const sem1 = { hadir: 0, sakit: 0, izin: 0, alpa: 0, belum: 0, recorded: 0, percentage: 0 };
      const sem2 = { hadir: 0, sakit: 0, izin: 0, alpa: 0, belum: 0, recorded: 0, percentage: 0 };
      let h = 0;
      let sa = 0;
      let i = 0;
      let a = 0;
      let belumTotal = 0;

      for (const m of months) {
        const monthSheets = sheetsByMonth[m.month] || {};
        let mh = 0;
        let ms = 0;
        let mi = 0;
        let ma = 0;
        const recordedDaysInMonth = new Set<string>();

        for (const [dateIso, sh] of Object.entries(monthSheets)) {
          const entry = resolveMergedSheetEntry(sh.entries, aliasIds);
          if (!entry || !entry.status) continue;
          recordedDaysInMonth.add(dateIso);
          if (entry.status === 'H') mh++;
          else if (entry.status === 'S') ms++;
          else if (entry.status === 'I') mi++;
          else if (entry.status === 'A') ma++;
        }

        const mRecorded = mh + ms + mi + ma;
        const activeWeekdaysSoFar = countMonToFriUpToToday(m.month, todayIso);
        const mBelum = Math.max(0, activeWeekdaysSoFar - mRecorded);
        const mPct = mRecorded > 0 ? Math.round((mh / mRecorded) * 1000) / 10 : 0;

        monthlyBreakdown[m.month] = {
          hadir: mh,
          sakit: ms,
          izin: mi,
          alpa: ma,
          belum: mBelum,
          recorded: mRecorded,
          percentage: mPct,
        };

        const semBucket = m.semester === 'Ganjil' ? sem1 : sem2;
        semBucket.hadir += mh;
        semBucket.sakit += ms;
        semBucket.izin += mi;
        semBucket.alpa += ma;
        semBucket.belum += mBelum;
        semBucket.recorded += mRecorded;

        h += mh;
        sa += ms;
        i += mi;
        a += ma;
        belumTotal += mBelum;
      }

      sem1.percentage =
        sem1.recorded > 0 ? Math.round((sem1.hadir / sem1.recorded) * 1000) / 10 : 0;
      sem2.percentage =
        sem2.recorded > 0 ? Math.round((sem2.hadir / sem2.recorded) * 1000) / 10 : 0;

      const recorded = h + sa + i + a;
      const percentage = recorded > 0 ? Math.round((h / recorded) * 1000) / 10 : 0;

      grandH += h;
      grandS += sa;
      grandI += i;
      grandA += a;
      grandBelum += belumTotal;

      return {
        id: s.id,
        noUrut: idx + 1,
        nisn: s.nisn || '',
        nipd: s.nipd || '',
        nama: s.nama || '',
        jk: jkClean,
        rombelSaatIni: s.rombelSaatIni || '',
        monthlyBreakdown,
        semester1: sem1,
        semester2: sem2,
        totals: {
          hadir: h,
          sakit: sa,
          izin: i,
          alpa: a,
          belum: belumTotal,
          recorded,
          percentage,
        },
      };
    });

    const totalRecorded = grandH + grandS + grandI + grandA;
    const attendanceRate =
      totalRecorded > 0 ? Math.round((grandH / totalRecorded) * 1000) / 10 : 0;

    return {
      periodKind: params.periodKind,
      context,
      targetType: params.targetType,
      availableTargets,
      selectedTargetId: matchedTarget.id,
      selectedTargetLabel: matchedTarget.label,
      leaderLabel: params.targetType === 'EXTRACURRICULAR' ? 'Pembina' : 'Wali Kelas',
      leaderName: matchedTarget.leaderName,
      leaderNip: matchedTarget.leaderNip,
      academicYear,
      semester,
      months,
      students: studentRows,
      summary: {
        totalStudents: studentRows.length,
        male,
        female,
        totalHadir: grandH,
        totalSakit: grandS,
        totalIzin: grandI,
        totalAlpa: grandA,
        totalBelum: grandBelum,
        attendanceRate,
      },
    };
  }

  app.get(
    '/api/attendance/recap/period',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req: AuthedRequest, res) => {
      try {
        const periodKind = req.query.periodKind === 'ANNUAL' ? 'ANNUAL' : 'SEMESTER';
        const targetType: AttendanceTargetType =
          req.query.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS';
        const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : '';
        const academicYear =
          typeof req.query.academicYear === 'string' ? req.query.academicYear : '';
        const semester: AttendanceSemester =
          req.query.semester === 'Genap' ? 'Genap' : 'Ganjil';

        const recap = buildPeriodRecapResponse({
          user: req.authUser!,
          periodKind,
          targetType,
          targetId,
          academicYear,
          semester,
        });
        res.json(recap);
      } catch {
        res.status(500).json({ error: 'Gagal memuat rekap absensi periode.' });
      }
    }
  );

  app.get(
    '/api/attendance/recap/period/export/excel',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    async (req: AuthedRequest, res) => {
      try {
        const periodKind = req.query.periodKind === 'ANNUAL' ? 'ANNUAL' : 'SEMESTER';
        const targetType: AttendanceTargetType =
          req.query.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS';
        const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : '';
        const academicYear =
          typeof req.query.academicYear === 'string' ? req.query.academicYear : '';
        const semester: AttendanceSemester =
          req.query.semester === 'Genap' ? 'Genap' : 'Ganjil';

        const recap = buildPeriodRecapResponse({
          user: req.authUser!,
          periodKind,
          targetType,
          targetId,
          academicYear,
          semester,
        });
        const buffer = await buildPeriodRecapExcelBuffer(recap);
        const safeTarget = (recap.selectedTargetLabel || 'semua')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        const filename = `rekap-${periodKind === 'ANNUAL' ? 'tahunan' : `semester-${semester.toLowerCase()}`}-${safeTarget}.xlsx`;

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${filename}"`
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file Excel rekap absensi.' });
      }
    }
  );

  app.get(
    '/api/students/:id/attendance-summary',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req: AuthedRequest, res) => {
      try {
        const student = studentStore.getAllRaw().find((s) => s.id === req.params.id);
        if (!student) {
          res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
          return;
        }
        const allEkskuls = extracurricularStore.getAllRaw();
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          const inAssignedClass = Boolean(
            assigned &&
              normalizeClassKey(student.rombelSaatIni) === normalizeClassKey(assigned)
          );
          const inSupervisedEkskul = allEkskuls.some(
            (ex) =>
              ex.memberStudentIds.includes(student.id) &&
              extracurricularStore.isTeacherPembina(ex, req.authUser!)
          );
          if (!inAssignedClass && !inSupervisedEkskul) {
            res.status(403).json({
              error: 'Akses ditolak. Siswa berada di luar rombel maupun binaan Anda.',
            });
            return;
          }
        }
        res.json(attendanceStore.getStudentAttendanceSummary(student.id, allEkskuls));
      } catch {
        res.status(500).json({ error: 'Gagal memuat ringkasan absensi siswa.' });
      }
    }
  );

  app.get('/api/attendance/export/excel', requireAuth, requireRoles(...STAFF_ROLES), async (req: AuthedRequest, res) => {
    try {
      const rombel = typeof req.query.rombel === 'string' ? req.query.rombel : '';
      const date = typeof req.query.date === 'string' ? req.query.date : '';
      const rawMode =
        typeof req.query.ketMode === 'string'
          ? req.query.ketMode
          : typeof req.query.anakMode === 'string'
            ? req.query.anakMode
            : 'STATUS_KET';
      const ketMode: AttendanceKetColumnMode =
        rawMode === 'NOTE_ONLY' || rawMode === 'KOSONG'
          ? rawMode
          : 'STATUS_KET';

      let data: AttendanceSheetResponse;
      if (req.authUser!.role === 'GURU') {
        const assigned = classAssignment.getEffectiveAssignedClassForAccount(
          req.authUser!
        );
        if (!assigned) {
          res.status(403).json({
            error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
          });
          return;
        }
        if (rombel.trim() && normalizeClassKey(rombel) !== normalizeClassKey(assigned)) {
          res.status(403).json({
            error: `Akses ditolak. Guru hanya dapat mengekspor absensi kelas "${assigned}".`,
          });
          return;
        }
        data = buildAttendanceResponse(assigned, date, assigned);
      } else {
        data = buildAttendanceResponse(rombel, date);
      }

      const buffer = await buildAttendanceExcelBuffer({
        context: data.context,
        rombel: data.selectedRombel,
        date: data.date,
        waliKelas: data.waliKelas,
        students: data.students,
        ketMode,
      });

      const safeRombel = (data.selectedRombel || 'semua')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const filename = `absen-siswa-${safeRombel || 'kelas'}-${data.date}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`
      );
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Gagal membuat file Excel absensi siswa.' });
    }
  });

  app.delete(
    '/api/attendance/:id',
    requireAuth,
    requireStaffPermission('absen-siswa', 'canEditStudents'),
    (req: AuthedRequest, res) => {
      try {
        attendanceStore.deleteSheet(req.params.id);
        attendanceStore.appendAuditLog({
          actorName: req.authUser?.fullName || 'Operator',
          actorRole: 'OPERATOR',
          targetType: 'CLASS',
          targetId: req.params.id,
          targetName: req.params.id,
          date: new Date().toISOString().slice(0, 10),
          action: 'DELETE_SHEET',
          details: `Menghapus lembar absensi ID ${req.params.id}`,
          affectedCount: 1,
        });
        void firestoreBridge.deleteAttendance(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof AttendanceStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus catatan absensi.' });
      }
    }
  );

  // =========================================================================
  // AGENDA HARIAN ROUTES (OPERATOR & GURU / TENDIK INTEGRATED)
  // =========================================================================

  app.get('/api/agenda', requireAuth, requireStaffPermission('agenda-harian'), (req: AuthedRequest, res) => {
    try {
      const teachers = teacherStore.getAllRaw();
      const result = agendaStore.listAgendasForUser(req.authUser!, teachers, {
        date: typeof req.query.date === 'string' ? req.query.date : '',
        month: typeof req.query.month === 'string' ? req.query.month : '',
        category:
          typeof req.query.category === 'string' ? req.query.category : '',
        status: typeof req.query.status === 'string' ? req.query.status : '',
        pic: typeof req.query.pic === 'string' ? req.query.pic : '',
        search: typeof req.query.search === 'string' ? req.query.search : '',
      });
      res.json(result);
    } catch (err) {
      if (err instanceof AgendaStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat data Agenda Harian.' });
    }
  });

  app.get('/api/agenda/summary', requireAuth, requireRoles(...STAFF_ROLES), (req: AuthedRequest, res) => {
    try {
      const result = agendaStore.getSummaryForUser(req.authUser!);
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Gagal memuat ringkasan Agenda Harian.' });
    }
  });

  app.post(
    '/api/agenda',
    requireAuth,
    requireStaffPermission('agenda-harian'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const teachers = teacherStore.getAllRaw();
        const agenda = agendaStore.createAgenda(
          req.body || {},
          req.authUser!,
          teachers
        );
        if (req.authUser!.role === 'GURU') {
          const actorName =
            req.authUser!.fullName || req.authUser!.username || 'Guru';
          const timeInfo = agenda.startTime
            ? ` pukul ${agenda.startTime}${agenda.endTime ? `–${agenda.endTime}` : ''}`
            : '';
          const locInfo = agenda.location ? ` di ${agenda.location}` : '';
          notificationStore.createNotification({
            type: 'AGENDA_CREATED',
            actorUserId: req.authUser!.id,
            actorName,
            actorUsername: req.authUser!.username,
            title: `Agenda Baru: ${agenda.title}`,
            summary: `${actorName} menambahkan agenda "${agenda.title}" (${agenda.category}) untuk tanggal ${agenda.date}${timeInfo}${locInfo}.`,
            targetId: agenda.id,
            targetName: agenda.title,
            changedFields: [
              agenda.category,
              agenda.visibility === 'PERSONAL' ? 'Agenda Pribadi' : 'Agenda Sekolah',
              agenda.location ? `Lokasi: ${agenda.location}` : '',
            ].filter(Boolean),
            eventDate: agenda.date,
          });
        }
        firestoreBridge.schedulePush();
        res.status(201).json({ agenda });
      } catch (err) {
        if (err instanceof AgendaStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan agenda kegiatan.' });
      }
    }
  );

  app.put(
    '/api/agenda/config',
    requireAuth,
    requireStaffPermission('agenda-harian', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const config = agendaStore.updateConfig(req.body || {});
        firestoreBridge.schedulePush();
        res.json({ config });
      } catch (err) {
        if (err instanceof AgendaStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui pengaturan Agenda Harian.' });
      }
    }
  );

  app.put(
    '/api/agenda/:id',
    requireAuth,
    requireStaffPermission('agenda-harian'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const teachers = teacherStore.getAllRaw();
        const agenda = agendaStore.updateAgenda(
          req.params.id,
          req.body || {},
          req.authUser!,
          teachers
        );
        firestoreBridge.schedulePush();
        res.json({ agenda });
      } catch (err) {
        if (err instanceof AgendaStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui agenda kegiatan.' });
      }
    }
  );

  app.delete('/api/agenda/:id', requireAuth, requireStaffPermission('agenda-harian'), (req: AuthedRequest, res) => {
    try {
      agendaStore.deleteAgenda(req.params.id, req.authUser!);
      void firestoreBridge.deleteAgenda(req.params.id);
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof AgendaStoreError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal menghapus agenda kegiatan.' });
    }
  });

  // =========================================================================
  // DASHBOARD INFORMASI SEKOLAH (READ-ONLY TV SIGNAGE) & LAPORAN DINAS ROUTES
  // =========================================================================

  app.get(
    '/api/dashboard-info',
    requireAuth,
    requireRoles('DASHBOARD_INFO', 'OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'),
    (_req, res) => {
      try {
        res.setHeader(
          'Cache-Control',
          'no-store, no-cache, must-revalidate, proxy-revalidate'
        );
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        const teachers = teacherStore.getAllRaw();
        const kgbOverview = kgbStore.getOverview(teachers);
        const todayIso = getTodayJakartaIso();
        const todayStaffSheet = schoolOpsStore.getStaffSheet(todayIso);
        const payload = buildDashboardInfoPayload({
          school: getPublicSchoolInfo(),
          agendaSnapshot: agendaStore.getAllRaw(),
          letters: letterStore.getAllRaw(),
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
          dinasManualReports: dinasReportStore.listReports(),
          kgbReminders: kgbOverview.reminders,
          todayStaffSheet,
          teachersCount: teachers.length,
          announcements: announcementStore.listActiveForDashboard(todayIso),
        });
        res.json(payload);
      } catch {
        res.status(500).json({ error: 'Gagal memuat data Dashboard Informasi Sekolah.' });
      }
    }
  );

  app.post(
    '/api/dashboard-info/voice-reminder',
    requireAuth,
    requireRoles('DASHBOARD_INFO', 'OPERATOR', 'ADMIN_SISTEM', 'KEPALA_SEKOLAH', 'TATA_USAHA'),
    express.json({ limit: '64kb' }),
    async (req, res) => {
      try {
        const result = await synthesizeNaturalDinasReminderAudio(
          req.body?.text
        );
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          audioBase64: result.audioBase64,
          mimeType: result.mimeType,
        });
      } catch (err) {
        if (err instanceof DinasVoiceTtsError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res
          .status(500)
          .json({ error: 'Gagal menghasilkan audio pengingat suara.' });
      }
    }
  );

  app.get(
    '/api/dinas-reports',
    requireAuth,
    requireStaffPermission('laporan'),
    (_req, res) => {
      try {
        res.json({ reports: dinasReportStore.listReports() });
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar laporan Dinas.' });
      }
    }
  );

  app.post(
    '/api/dinas-reports',
    requireAuth,
    requireStaffPermission('laporan', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const report = dinasReportStore.createReport(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ report });
      } catch (err) {
        if (err instanceof DinasReportStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan laporan dokumen Dinas.' });
      }
    }
  );

  app.put(
    '/api/dinas-reports/:id',
    requireAuth,
    requireStaffPermission('laporan', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const report = dinasReportStore.updateReport(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ report });
      } catch (err) {
        if (err instanceof DinasReportStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui laporan dokumen Dinas.' });
      }
    }
  );

  app.delete(
    '/api/dinas-reports/:id',
    requireAuth,
    requireStaffPermission('laporan', 'canEditOffice'),
    (req, res) => {
      try {
        dinasReportStore.deleteReport(req.params.id);
        void firestoreBridge.deleteDinasReport(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof DinasReportStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus laporan dokumen Dinas.' });
      }
    }
  );

  // =========================================================================
  // ADMIN NOTIFICATION CENTER ROUTES (OPERATOR ONLY)
  // =========================================================================

  app.get('/api/notifications', requireAuth, requireStaffPermission('notifikasi-admin'), (_req, res) => {
    try {
      res.json(notificationStore.listNotifications());
    } catch {
      res.status(500).json({ error: 'Gagal memuat daftar notifikasi Admin.' });
    }
  });

  app.get(
    '/api/notifications/unread-count',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (_req, res) => {
      try {
        res.json({ unreadCount: notificationStore.getUnreadCount() });
      } catch {
        res.status(500).json({ error: 'Gagal menghitung notifikasi baru.' });
      }
    }
  );

  app.patch(
    '/api/notifications/:id/read',
    requireAuth,
    requireStaffPermission('notifikasi-admin'),
    (req, res) => {
      try {
        const notification = notificationStore.markAsRead(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ notification, unreadCount: notificationStore.getUnreadCount() });
      } catch (err) {
        if (err instanceof NotificationStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menandai notifikasi sudah dibaca.' });
      }
    }
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    requireStaffPermission('notifikasi-admin'),
    (_req, res) => {
      try {
        const result = notificationStore.markAllAsRead();
        if (result.updatedCount > 0) {
          firestoreBridge.schedulePush();
        }
        res.json({ ...result, unreadCount: 0 });
      } catch {
        res.status(500).json({ error: 'Gagal menandai semua notifikasi.' });
      }
    }
  );

  app.delete(
    '/api/notifications/:id',
    requireAuth,
    requireStaffPermission('notifikasi-admin'),
    (req, res) => {
      try {
        notificationStore.deleteNotification(req.params.id);
        void firestoreBridge.deleteNotification(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true, unreadCount: notificationStore.getUnreadCount() });
      } catch (err) {
        if (err instanceof NotificationStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus notifikasi.' });
      }
    }
  );

  app.delete(
    '/api/notifications',
    requireAuth,
    requireStaffPermission('notifikasi-admin'),
    (req, res) => {
      try {
        const mode = req.query.mode === 'read' ? 'read' : 'all';
        const result = notificationStore.clearNotifications(mode);
        if (result.deletedIds.length > 0) {
          void firestoreBridge.deleteNotificationsBulk(result.deletedIds);
          firestoreBridge.schedulePush();
        }
        res.json({
          ok: true,
          ...result,
          unreadCount: notificationStore.getUnreadCount(),
        });
      } catch {
        res.status(500).json({ error: 'Gagal membersihkan notifikasi.' });
      }
    }
  );

  // =========================================================================
  // CLOUD FIRESTORE SYNC SNAPSHOT & NON-DESTRUCTIVE RESTORE ROUTES
  // =========================================================================

  app.get('/api/sync/status', requireAuth, requireStaffPermission('pengaturan', 'canManageSettings'), (_req, res) => {
    res.json({ cloudSync: firestoreBridge.getStatus() });
  });

  app.post('/api/sync/server-sync', requireAuth, requireStaffPermission('pengaturan', 'canManageSettings'), async (_req, res) => {
    try {
      const result = await firestoreBridge.syncNow(false);
      res.json({
        ...result,
        cloudSync: firestoreBridge.getStatus(),
      });
    } catch {
      res.status(500).json({ error: 'Gagal menyinkronkan database dengan server cloud.' });
    }
  });

  app.get('/api/sync/snapshot', requireAuth, requireStaffPermission('pengaturan', 'canManageSettings'), (_req, res) => {
    try {
      res.json({
        version: 1,
        exportedAt: new Date().toISOString(),
        ...buildBridgeSnapshot(),
      });
    } catch {
      res.status(500).json({ error: 'Gagal menyiapkan snapshot data sekolah.' });
    }
  });

  app.post('/api/sync/restore', express.json({ limit: '50mb' }), async (req, res) => {
    try {
      const hasOperator = authStore.hasAnyOperator();
      const token = extractToken(req);
      const user = authStore.getUserFromToken(token);
      if (user) {
        if (!isAdminRole(user.role) && !hasStaffCapability(user.role, 'canManageSettings')) {
          res.status(403).json({
            error: 'Akses ditolak. Hanya Operator/Admin Sistem yang dapat memulihkan snapshot data.',
          });
          return;
        }
      } else if (hasOperator) {
        const rawFirebaseToken = req.headers['x-firebase-id-token'];
        const firebaseIdToken =
          typeof rawFirebaseToken === 'string' ? rawFirebaseToken.trim() : '';
        if (!firebaseIdToken) {
          res.status(401).json({
            error: 'Sesi tidak valid. Silakan login sebagai Operator untuk memulihkan data.',
          });
          return;
        }
        let verified: { uid: string; email: string; emailVerified: boolean } | null = null;
        try {
          verified = await verifyFirebaseGoogleIdToken(firebaseIdToken);
        } catch {
          verified = null;
        }
        if (!verified || !verified.emailVerified) {
          res.status(401).json({
            error: 'Verifikasi akun gagal atau belum terverifikasi.',
          });
          return;
        }
        if (!FIREBASE_ADMIN_EMAILS.has(verified.email)) {
          res.status(403).json({
            error: 'Akses ditolak. Akun ini tidak memiliki izin memulihkan database sekolah.',
          });
          return;
        }
      }

      const restored = applyBridgeRestore(req.body || {});
      if (restored.compactedDeletedStudentIds.length > 0) {
        void firestoreBridge.deleteStudentsBulk(restored.compactedDeletedStudentIds);
      }
      if (restored.compactedDeletedAccountIds.length > 0) {
        void firestoreBridge.deleteAccountsBulk(restored.compactedDeletedAccountIds);
      }
      if (restored.compactedDeletedAttendanceIds.length > 0) {
        for (const sid of restored.compactedDeletedAttendanceIds) {
          void firestoreBridge.deleteAttendance(sid);
        }
      }
      firestoreBridge.schedulePush();

      res.json({
        ok: true,
        settingsUpdated: restored.settingsUpdated,
        accounts: restored.accounts,
        students: restored.students,
        teachers: restored.teachers,
        letters: restored.letters,
        sppds: restored.sppds,
        attendance: restored.attendance,
        extracurriculars: restored.extracurriculars,
        agendas: restored.agendas,
        notifications: restored.notifications,
        kgb: restored.kgb,
        dinasReports: restored.dinasReports,
        finance: restored.finance,
        sarpras: restored.sarpras,
        schoolOps: restored.schoolOps,
        studentMutations: restored.studentMutations,
        announcements: restored.announcements,
        workLinks: restored.workLinks,
        nipdHistory: restored.nipdHistory,
        proposals: restored.proposals,
        notulen: restored.notulen,
        academicData: restored.academicData,
        studentAffairs: restored.studentAffairs,
        eduCalendar: restored.eduCalendar,
        rolePermissions: restored.rolePermissions,
        officialEduInfo: restored.officialEduInfo,
        compactedDeletedStudentIds: restored.compactedDeletedStudentIds,
        compactedDeletedAttendanceIds: restored.compactedDeletedAttendanceIds,
        compactedDeletedAccountIds: restored.compactedDeletedAccountIds,
      });
    } catch {
      res.status(500).json({ error: 'Gagal memulihkan data sekolah dari database online.' });
    }
  });

  // =========================================================================
  // KEUANGAN SEKOLAH & BOS (OPERATOR ONLY)
  // =========================================================================

  app.get('/api/finance', requireAuth, requireRole('OPERATOR'), (req, res) => {
    try {
      const result = financeStore.list({
        month: typeof req.query.month === 'string' ? req.query.month : '',
        fundSource:
          typeof req.query.fundSource === 'string' ? req.query.fundSource : '',
        type: typeof req.query.type === 'string' ? req.query.type : '',
        search: typeof req.query.search === 'string' ? req.query.search : '',
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Gagal memuat data keuangan sekolah.' });
    }
  });

  app.get(
    '/api/finance/export-excel',
    requireAuth,
    requireRole('OPERATOR'),
    async (req, res) => {
      try {
        const month = typeof req.query.month === 'string' ? req.query.month : '';
        const fundSource =
          typeof req.query.fundSource === 'string' ? req.query.fundSource : '';
        const type = typeof req.query.type === 'string' ? req.query.type : '';
        const data = financeStore.list({ month, fundSource, type });
        const settings = readSettings();
        const parts: string[] = [];
        if (month) parts.push(`Bulan ${month}`);
        if (fundSource && fundSource !== 'ALL') {
          parts.push(`Sumber ${fundSource.replace(/_/g, ' ')}`);
        }
        if (type && type !== 'ALL') {
          parts.push(type === 'MASUK' ? 'Pemasukan' : 'Pengeluaran');
        }
        const buffer = await buildFinanceExcelBuffer({
          settings,
          entries: data.entries,
          summary: data.summary,
          filterLabel: parts.length > 0 ? parts.join(' · ') : 'Semua Periode',
        });
        const filename = `BKU-Keuangan-${month || 'Semua'}.xlsx`;
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file Excel BKU keuangan.' });
      }
    }
  );

  app.post(
    '/api/finance',
    requireAuth,
    requireRole('OPERATOR'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const entry = financeStore.create(
          req.body || {},
          req.authUser?.fullName || req.authUser?.username || 'Operator'
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ entry });
      } catch (err) {
        if (err instanceof FinanceStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan transaksi keuangan.' });
      }
    }
  );

  app.put(
    '/api/finance/:id',
    requireAuth,
    requireRole('OPERATOR'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const entry = financeStore.update(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ entry });
      } catch (err) {
        if (err instanceof FinanceStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui transaksi keuangan.' });
      }
    }
  );

  app.delete(
    '/api/finance/:id',
    requireAuth,
    requireRole('OPERATOR'),
    (req, res) => {
      try {
        financeStore.remove(req.params.id);
        void firestoreBridge.deleteFinance(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof FinanceStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus transaksi keuangan.' });
      }
    }
  );

  // =========================================================================
  // SARPRAS & PERPUSTAKAAN BUKU ROUTES (OPERATOR & GURU)
  // =========================================================================

  app.get(
    '/api/sarpras/inventory',
    requireAuth,
    requireStaffPermission('sarpras'),
    (req, res) => {
      try {
        const allItems = sarprasStore.listInventory();
        const rooms = Array.from(
          new Set(allItems.map((i) => i.roomLocation.trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'id'));
        const items = sarprasStore.listInventory({
          condition:
            typeof req.query.condition === 'string' ? req.query.condition : '',
          category:
            typeof req.query.category === 'string' ? req.query.category : '',
          room: typeof req.query.room === 'string' ? req.query.room : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json({ items, rooms });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data inventaris sarpras.' });
      }
    }
  );

  app.get(
    '/api/sarpras/inventory/export-excel',
    requireAuth,
    requireStaffPermission('sarpras'),
    async (req, res) => {
      try {
        const condition =
          typeof req.query.condition === 'string' ? req.query.condition : '';
        const category =
          typeof req.query.category === 'string' ? req.query.category : '';
        const room = typeof req.query.room === 'string' ? req.query.room : '';
        const items = sarprasStore.listInventory({ condition, category, room });
        const settings = readSettings();
        const parts: string[] = [];
        if (room && room !== 'ALL') parts.push(`Ruang ${room}`);
        if (condition && condition !== 'ALL') {
          parts.push(`Kondisi ${condition.replace(/_/g, ' ')}`);
        }
        const buffer = await buildInventoryExcelBuffer({
          settings,
          items,
          filterLabel: parts.length > 0 ? parts.join(' · ') : 'Semua Ruangan',
        });
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="Inventaris-Sarpras-Sekolah.xlsx"'
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file Excel inventaris.' });
      }
    }
  );

  app.post(
    '/api/sarpras/inventory',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const item = sarprasStore.createInventory(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ item });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan data inventaris.' });
      }
    }
  );

  app.put(
    '/api/sarpras/inventory/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const item = sarprasStore.updateInventory(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ item });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data inventaris.' });
      }
    }
  );

  app.delete(
    '/api/sarpras/inventory/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    (req, res) => {
      try {
        sarprasStore.removeInventory(req.params.id);
        void firestoreBridge.deleteInventory(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data inventaris.' });
      }
    }
  );

  app.get(
    '/api/sarpras/books',
    requireAuth,
    requireStaffPermission('sarpras'),
    (req, res) => {
      try {
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        res.json({ books: sarprasStore.listBooks(search) });
      } catch {
        res.status(500).json({ error: 'Gagal memuat katalog buku perpustakaan.' });
      }
    }
  );

  app.post(
    '/api/sarpras/books',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const book = sarprasStore.createBook(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ book });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan data buku.' });
      }
    }
  );

  app.put(
    '/api/sarpras/books/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const book = sarprasStore.updateBook(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ book });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data buku.' });
      }
    }
  );

  app.delete(
    '/api/sarpras/books/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    (req, res) => {
      try {
        sarprasStore.removeBook(req.params.id);
        void firestoreBridge.deleteBook(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data buku.' });
      }
    }
  );

  app.get(
    '/api/sarpras/loans',
    requireAuth,
    requireStaffPermission('sarpras'),
    (req, res) => {
      try {
        const loans = sarprasStore.listLoans({
          status: typeof req.query.status === 'string' ? req.query.status : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json({ loans });
      } catch {
        res.status(500).json({ error: 'Gagal memuat catatan peminjaman buku.' });
      }
    }
  );

  app.post(
    '/api/sarpras/loans',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const loan = sarprasStore.createLoan(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ loan });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mencatat peminjaman buku.' });
      }
    }
  );

  app.put(
    '/api/sarpras/loans/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const loan = sarprasStore.updateLoanStatus(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ loan });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui status peminjaman.' });
      }
    }
  );

  app.delete(
    '/api/sarpras/loans/:id',
    requireAuth,
    requireStaffPermission('sarpras', 'canEditOffice'),
    (req, res) => {
      try {
        sarprasStore.removeLoan(req.params.id);
        void firestoreBridge.deleteLoan(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SarprasStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus catatan peminjaman.' });
      }
    }
  );

  // =========================================================================
  // LAYANAN PIKET, PRESENSI PTK, BUKU TAMU & BRANKAS ARSIP (OPERATOR & GURU)
  // =========================================================================

  app.get(
    '/api/school-ops/staff-attendance',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    (req, res) => {
      try {
        const date =
          typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
            ? req.query.date.trim()
            : getTodayJakartaIso();
        const sheet = schoolOpsStore.getStaffSheet(date);
        const staff = teacherStore
          .getAllRaw()
          .map((t) => ({
            id: t.id,
            nama: t.nama,
            nip: t.nip || '',
            roleLabel: t.jabatan || t.jenisPtk || 'Guru',
          }))
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        res.json({ date, sheet, staff });
      } catch {
        res.status(500).json({ error: 'Gagal memuat presensi harian PTK & Piket.' });
      }
    }
  );

  app.put(
    '/api/school-ops/staff-attendance',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const sheet = schoolOpsStore.saveStaffSheet({
          date: String(req.body?.date ?? ''),
          dutyNotes: req.body?.dutyNotes,
          updatedBy: req.authUser?.fullName || req.authUser?.username || 'Operator',
          entries: Array.isArray(req.body?.entries) ? req.body.entries : [],
        });
        firestoreBridge.schedulePush();
        res.json({ sheet });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan presensi PTK & Piket.' });
      }
    }
  );

  app.get(
    '/api/school-ops/staff-attendance/export-excel',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    async (req, res) => {
      try {
        const rawMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
        const month = /^\d{4}-\d{2}$/.test(rawMonth)
          ? rawMonth
          : getTodayJakartaIso().slice(0, 7);
        const sheets = schoolOpsStore.getMonthlyStaffSheets(month);
        const teachers = teacherStore.getAllRaw();
        const settings = readSettings();
        const buffer = await buildStaffAttendanceExcelBuffer({
          settings,
          month,
          teachers,
          sheets,
        });
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="Rekap-Absen-PTK-${month}.xlsx"`
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat file Excel rekap PTK.' });
      }
    }
  );

  app.get(
    '/api/school-ops/guests',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    (req, res) => {
      try {
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        res.json({ guests: schoolOpsStore.listGuests(search) });
      } catch {
        res.status(500).json({ error: 'Gagal memuat buku tamu sekolah.' });
      }
    }
  );

  app.post(
    '/api/school-ops/guests',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const guest = schoolOpsStore.createGuest(
          req.body || {},
          req.authUser?.fullName || req.authUser?.username || 'Petugas Piket'
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ guest });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan data buku tamu.' });
      }
    }
  );

  app.delete(
    '/api/school-ops/guests/:id',
    requireAuth,
    requireStaffPermission('layanan-arsip', 'canEditOffice'),
    (req, res) => {
      try {
        schoolOpsStore.removeGuest(req.params.id);
        void firestoreBridge.deleteSchoolOp(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data buku tamu.' });
      }
    }
  );

  app.get(
    '/api/school-ops/incidents',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    (req, res) => {
      try {
        const incidents = schoolOpsStore.listIncidents({
          category:
            typeof req.query.category === 'string' ? req.query.category : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json({ incidents });
      } catch {
        res.status(500).json({ error: 'Gagal memuat catatan kejadian / UKS.' });
      }
    }
  );

  app.post(
    '/api/school-ops/incidents',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const incident = schoolOpsStore.createIncident(
          req.body || {},
          req.authUser?.fullName || req.authUser?.username || 'Petugas Piket'
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ incident });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan catatan kejadian / UKS.' });
      }
    }
  );

  app.delete(
    '/api/school-ops/incidents/:id',
    requireAuth,
    requireStaffPermission('layanan-arsip', 'canEditOffice'),
    (req, res) => {
      try {
        schoolOpsStore.removeIncident(req.params.id);
        void firestoreBridge.deleteSchoolOp(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus catatan kejadian / UKS.' });
      }
    }
  );

  app.get(
    '/api/school-ops/documents',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    (req, res) => {
      try {
        const documents = schoolOpsStore.listDocuments({
          category:
            typeof req.query.category === 'string' ? req.query.category : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json({ documents });
      } catch {
        res.status(500).json({ error: 'Gagal memuat brankas dokumen sekolah.' });
      }
    }
  );

  app.post(
    '/api/school-ops/documents',
    requireAuth,
    requireStaffPermission('layanan-arsip', 'canEditOffice'),
    express.json({ limit: '10mb' }),
    (req: AuthedRequest, res) => {
      try {
        const document = schoolOpsStore.createDocument({
          ...(req.body || {}),
          uploadedByName:
            req.authUser?.fullName || req.authUser?.username || 'Operator',
        });
        firestoreBridge.schedulePush();
        res.status(201).json({ document });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengunggah dokumen sekolah.' });
      }
    }
  );

  app.get(
    '/api/school-ops/documents/:id/file',
    requireAuth,
    requireStaffPermission('layanan-arsip'),
    (req, res) => {
      try {
        const fileInfo = schoolOpsStore.getDocumentFile(req.params.id);
        if (!fileInfo) {
          res.status(404).json({ error: 'Berkas dokumen tidak ditemukan.' });
          return;
        }
        const safeOriginal = path
          .basename(fileInfo.record.fileOriginalName || fileInfo.record.fileName)
          .replace(/["\r\n]/g, '_');
        res.setHeader(
          'Content-Type',
          fileInfo.record.fileMimeType || 'application/octet-stream'
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeOriginal}"`
        );
        res.sendFile(fileInfo.filePath);
      } catch {
        res.status(500).json({ error: 'Gagal membaca berkas dokumen.' });
      }
    }
  );

  app.delete(
    '/api/school-ops/documents/:id',
    requireAuth,
    requireStaffPermission('layanan-arsip', 'canEditOffice'),
    (req, res) => {
      try {
        schoolOpsStore.removeDocument(req.params.id);
        void firestoreBridge.deleteSchoolDoc(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof SchoolOpsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus dokumen sekolah.' });
      }
    }
  );

  // =========================================================================
  // STUDENT MUTATIONS (REKAP SISWA KELUAR MASUK) & NIPD CONFIG ROUTES
  // =========================================================================

  app.get('/api/nipd/config', requireAuth, requireStaffPermission('nipd-validasi'), (_req, res) => {
    try {
      const config = mutationStore.getConfig();
      const settings = readSettings();
      const preview = nipdValidationStore.previewNextStandardNipd({
        academicYear: settings.identity.academicYear || '',
        students: studentStore.getAllRaw(),
        mutations: mutationStore.getSnapshot().items,
      });
      res.json({
        config,
        nextPreview: preview.nipd,
        effectiveSequence: preview.sequenceNumber,
      });
    } catch {
      res.status(500).json({ error: 'Gagal memuat pengaturan NIPD.' });
    }
  });

  app.put(
    '/api/nipd/config',
    requireAuth,
    requireStaffPermission('nipd-validasi', 'canEditStudents'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const config = mutationStore.updateConfig(req.body || {});
        const settings = readSettings();
        const preview = nipdValidationStore.previewNextStandardNipd({
          academicYear: settings.identity.academicYear || '',
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
        });
        firestoreBridge.schedulePush();
        res.json({
          config,
          nextPreview: preview.nipd,
          effectiveSequence: preview.sequenceNumber,
        });
      } catch (err) {
        if (err instanceof MutationStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan pengaturan NIPD.' });
      }
    }
  );

  app.get('/api/nipd/preview', requireAuth, requireStaffPermission('nipd-validasi'), (req, res) => {
    try {
      const settings = readSettings();
      const academicYear =
        typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
          ? req.query.academicYear
          : settings.identity.academicYear;
      const rombelOrClass =
        typeof req.query.rombel === 'string'
          ? req.query.rombel
          : typeof req.query.targetClass === 'string'
            ? req.query.targetClass
            : '';
      const preview = nipdValidationStore.previewNextStandardNipd({
        academicYear,
        yearCode: typeof req.query.yearCode === 'string' ? req.query.yearCode : undefined,
        rombelOrClass,
        classCode: typeof req.query.classCode === 'string' ? req.query.classCode : undefined,
        entryDate: typeof req.query.entryDate === 'string' ? req.query.entryDate : undefined,
        students: studentStore.getAllRaw(),
        mutations: mutationStore.getSnapshot().items,
      });
      res.json({
        nipd: preview.nipd,
        sequence: preview.sequenceNumber,
        yearCode: preview.yearCode,
        classCode: preview.classCode,
        comboKey: preview.comboKey,
        limitReached: preview.limitReached,
        warning: preview.warning,
      });
    } catch {
      res.status(500).json({ error: 'Gagal membuat pratinjau NIPD.' });
    }
  });

  // =========================================================================
  // NIPD & VALIDASI DATA SISWA + AKUN SISWA & PORTAL SISWA
  // =========================================================================

  app.get(
    '/api/nipd-validation/check-identifiers',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req, res) => {
      try {
        const result = studentStore.checkIdentifierConflicts({
          nisn: typeof req.query.nisn === 'string' ? req.query.nisn : '',
          nipd: typeof req.query.nipd === 'string' ? req.query.nipd : '',
          nama: typeof req.query.nama === 'string' ? req.query.nama : '',
          tanggalLahir:
            typeof req.query.tanggalLahir === 'string' ? req.query.tanggalLahir : '',
          ibuNama: typeof req.query.ibuNama === 'string' ? req.query.ibuNama : '',
          excludeStudentId:
            typeof req.query.excludeStudentId === 'string'
              ? req.query.excludeStudentId
              : '',
        });
        res.json(result);
      } catch {
        res.status(500).json({ error: 'Gagal memeriksa duplikasi NISN / NIPD.' });
      }
    }
  );

  app.get(
    '/api/nipd-validation/report',
    requireAuth,
    requireStaffPermission('nipd-validasi'),
    (_req, res) => {
      try {
        const settings = readSettings();
        const report = nipdValidationStore.runValidationScan({
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
          defaultAcademicYear: settings.identity.academicYear || '',
          persistTimestamp: false,
        });
        res.json(report);
      } catch {
        res.status(500).json({ error: 'Gagal memuat laporan validasi NIPD.' });
      }
    }
  );

  app.post(
    '/api/nipd-validation/scan',
    requireAuth,
    requireStaffPermission('nipd-validasi'),
    (_req, res) => {
      try {
        const settings = readSettings();
        const report = nipdValidationStore.runValidationScan({
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
          defaultAcademicYear: settings.identity.academicYear || '',
          persistTimestamp: true,
        });
        firestoreBridge.schedulePush();
        res.json(report);
      } catch {
        res.status(500).json({ error: 'Gagal memeriksa seluruh data siswa & NIPD.' });
      }
    }
  );

  app.get(
    '/api/nipd-validation/preview',
    requireAuth,
    requireStaffPermission('nipd-validasi'),
    (req, res) => {
      try {
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear
            : settings.identity.academicYear || '';
        const preview = nipdValidationStore.previewNextStandardNipd({
          academicYear,
          yearCode:
            typeof req.query.yearCode === 'string' ? req.query.yearCode : undefined,
          rombelOrClass:
            typeof req.query.rombelOrClass === 'string'
              ? req.query.rombelOrClass
              : typeof req.query.targetClass === 'string'
                ? req.query.targetClass
                : '',
          classCode:
            typeof req.query.classCode === 'string' ? req.query.classCode : undefined,
          entryDate:
            typeof req.query.entryDate === 'string' ? req.query.entryDate : undefined,
          students: studentStore.getAllRaw(),
          mutations: mutationStore.getSnapshot().items,
        });
        res.json(preview);
      } catch {
        res.status(500).json({ error: 'Gagal menghitung pratinjau NIPD.' });
      }
    }
  );

  app.post(
    '/api/nipd-validation/generate-single',
    requireAuth,
    requireStaffPermission('nipd-validasi', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    async (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const body = req.body || {};
        const mode = String(body.mode ?? 'SISWA_BARU').trim().toUpperCase() as NipdEntryMode;

        const result = await nipdValidationStore.withNipdLock(async () => {
          const settings = readSettings();
          const defaultAcademicYear = settings.identity.academicYear || '';
          const academicYear =
            String(body.academicYear ?? '').trim() || defaultAcademicYear;
          const entryDate =
            String(body.entryDate ?? '').trim() || getTodayJakartaIso();
          const allStudents = studentStore.getAllRaw();
          const mutations = mutationStore.getSnapshot().items;
          const ledgerSnapshot = nipdValidationStore.getSnapshot().ledger;

          if (mode === 'LENGKAPI_EKSISTING') {
            const studentId = String(body.studentId ?? '').trim();
            const existing = allStudents.find((s) => s.id === studentId);
            if (!existing) {
              throw new NipdValidationError(404, 'Data siswa tidak ditemukan.');
            }
            const existingNipdTrimmed = existing.nipd.trim();
            const existingParsed = existingNipdTrimmed
              ? parseStandardNipd(existingNipdTrimmed)
              : null;
            const existingKey = canonicalNipdKey(existingNipdTrimmed);
            const hasDuplicateWithOther = Boolean(
              existingKey &&
                allStudents.some(
                  (s) =>
                    s.id !== existing.id &&
                    canonicalNipdKey(s.nipd) === existingKey
                )
            );
            if (
              existingNipdTrimmed &&
              existingParsed?.valid &&
              !hasDuplicateWithOther
            ) {
              throw new NipdValidationError(
                409,
                `Siswa ${existing.nama} sudah memiliki NIPD valid dan tunggal (${existing.nipd}).`
              );
            }
            const rawYearCode = String(body.yearCode ?? '').trim();
            if (rawYearCode && !isValidNipdAcademicYearPrefix(rawYearCode)) {
              throw new NipdValidationError(
                400,
                `Kode tahun ajaran "${rawYearCode}" tidak valid. Gunakan 4 digit tahun ajaran seperti 2122, 2223, ..., 2627.`
              );
            }
            const yearCode =
              rawYearCode && isValidNipdAcademicYearPrefix(rawYearCode)
                ? rawYearCode
                : parseAcademicYearCode(academicYear, entryDate);
            const classCode =
              body.classCode && /^\d{2}$/.test(String(body.classCode).trim())
                ? String(body.classCode).trim()
                : deriveEntryClassCode(
                    String(body.targetClass ?? '') || existing.rombelSaatIni
                  );

            const next = nipdValidationStore.computeNextSequenceForCombo(
              yearCode,
              classCode,
              allStudents,
              mutations,
              ledgerSnapshot
            );

            const { student, previousNipd } =
              studentStore.updateStudentIdentifiersApproved(existing.id, {
                nipd: next.nipd,
              });
            mutationStore.syncStudentIdentifiers(student.id, { nipd: student.nipd });
            letterStore.syncStudentIdentifiers(student.id, { nipd: student.nipd });
            authStore.syncStudentAccountIdentity(student.id, { nipd: student.nipd });

            nipdValidationStore.registerIssuedNipd({
              nipd: student.nipd,
              studentId: student.id,
              studentName: student.nama,
              nisn: student.nisn,
              entryType: previousNipd.trim() ? 'REPAIR' : 'EXISTING',
              originSchool: student.sekolahAsal,
              academicYear,
              targetClass: student.rombelSaatIni,
              issuedBy: actorName,
              auditAction: previousNipd.trim() ? 'REPAIR_NIPD' : 'GENERATE_NEW',
              previousNipd,
              auditReason: previousNipd.trim()
                ? `Penertiban NIPD dari Menu Tanpa NIPD (mengganti NIPD bermasalah: ${previousNipd})`
                : 'Melengkapi NIPD siswa aktif yang belum memiliki NIPD',
            });

            return {
              student,
              assignedNipd: student.nipd,
              reusedExistingNipd: false,
              message: previousNipd.trim()
                ? `NIPD ${student.nipd} berhasil diterbitkan untuk ${student.nama} (mengganti NIPD bermasalah ${previousNipd}).`
                : `NIPD ${student.nipd} berhasil dibuat permanen untuk ${student.nama}.`,
            };
          }

          const nama = String(body.nama ?? '').trim();
          const nisn = String(body.nisn ?? '').trim();
          const jk = String(body.jk ?? '').trim().toUpperCase();
          const tempatLahir = String(body.tempatLahir ?? '').trim();
          const tanggalLahir = String(body.tanggalLahir ?? '').trim();
          const targetClass = String(
            body.targetClass ?? body.rombelSaatIni ?? ''
          ).trim();
          const originSchool = String(body.originSchool ?? body.sekolahAsal ?? '').trim();
          const parentName = String(body.parentName ?? '').trim();
          const alamat = String(body.alamat ?? '').trim();

          if (!nama) {
            throw new NipdValidationError(400, 'Nama lengkap siswa wajib diisi.');
          }
          if (!nisn) {
            throw new NipdValidationError(
              400,
              'NISN wajib diisi agar sistem dapat memeriksa riwayat pendaftaran siswa.'
            );
          }

          const existingByNisn = allStudents.find((s) => s.nisn.trim() === nisn);
          const priorNipd = nipdValidationStore.findPriorNipdByNisn(
            nisn,
            allStudents,
            mutations,
            ledgerSnapshot
          );

          if (mode === 'SISWA_BARU') {
            if (existingByNisn) {
              throw new NipdValidationError(
                409,
                `Siswa dengan NISN ${nisn} sudah terdaftar atas nama ${existingByNisn.nama} (NIPD: ${existingByNisn.nipd || '-'}). Siswa yang sudah punya NIPD tidak boleh dibuatkan NIPD baru.`
              );
            }
            if (priorNipd) {
              throw new NipdValidationError(
                409,
                `NISN ${nisn} tercatat pernah menggunakan NIPD ${priorNipd.nipd} pada buku induk sekolah. Gunakan mode Siswa Pindahan / Pemulihan untuk memakai kembali NIPD lama tersebut.`
              );
            }
          }

          if (mode === 'SISWA_PINDAHAN') {
            if (existingByNisn && existingByNisn.statusMutasi !== 'KELUAR') {
              throw new NipdValidationError(
                409,
                `Siswa dengan NISN ${nisn} masih berstatus ${existingByNisn.statusMutasi} atas nama ${existingByNisn.nama} (NIPD: ${existingByNisn.nipd || '-'}).`
              );
            }
            if (!originSchool && !priorNipd) {
              throw new NipdValidationError(
                400,
                'Nama sekolah asal wajib diisi untuk siswa pindahan.'
              );
            }
          }

          const rawGenYearCode = String(body.yearCode ?? '').trim();
          if (rawGenYearCode && !isValidNipdAcademicYearPrefix(rawGenYearCode)) {
            throw new NipdValidationError(
              400,
              `Kode tahun ajaran "${rawGenYearCode}" tidak valid. Gunakan 4 digit tahun ajaran seperti 2122, 2223, ..., 2627.`
            );
          }
          const yearCode =
            rawGenYearCode && isValidNipdAcademicYearPrefix(rawGenYearCode)
              ? rawGenYearCode
              : parseAcademicYearCode(academicYear, entryDate);
          const classCode =
            body.classCode && /^\d{2}$/.test(String(body.classCode).trim())
              ? String(body.classCode).trim()
              : deriveEntryClassCode(targetClass);

          let assignedNipd = '';
          let reusedExistingNipd = false;

          if (mode === 'SISWA_PINDAHAN' && priorNipd?.nipd) {
            assignedNipd = priorNipd.nipd;
            reusedExistingNipd = true;
          } else {
            const next = nipdValidationStore.computeNextSequenceForCombo(
              yearCode,
              classCode,
              allStudents,
              mutations,
              ledgerSnapshot
            );
            assignedNipd = next.nipd;
          }

          let savedStudent;
          if (existingByNisn && mode === 'SISWA_PINDAHAN') {
            const admitted = studentStore.admitOrLinkStudent({
              studentId: existingByNisn.id,
              nama,
              nisn,
              nipd: assignedNipd,
              jk,
              tempatLahir,
              tanggalLahir,
              alamat,
              parentName,
              originSchool: originSchool || existingByNisn.sekolahAsal,
              targetClass: targetClass || existingByNisn.rombelSaatIni,
              admissionDate: entryDate,
              academicYear,
            });
            savedStudent = admitted.student;
          } else {
            savedStudent = studentStore.createStudent({
              nama,
              nipd: assignedNipd,
              nisn,
              jk,
              tempatLahir,
              tanggalLahir,
              alamat,
              sekolahAsal: originSchool,
              rombelSaatIni: targetClass,
              ayah: {
                nama: parentName,
                tahunLahir: '',
                jenjangPendidikan: '',
                pekerjaan: '',
                penghasilan: '',
                nik: '',
              },
              statusMutasi: 'AKTIF',
              mutationInfo:
                mode === 'SISWA_PINDAHAN'
                  ? {
                      type: 'MASUK',
                      date: entryDate,
                      schoolName: originSchool,
                      reason: `Siswa Pindahan dari ${originSchool || 'sekolah lain'}`,
                      recordedAt: new Date().toISOString(),
                    }
                  : undefined,
            });
          }

          if (mode === 'SISWA_PINDAHAN') {
            mutationStore.createManualMutation(
              {
                mutationType: 'MASUK',
                studentId: savedStudent.id,
                studentName: savedStudent.nama,
                nisn: savedStudent.nisn,
                nipd: savedStudent.nipd,
                birthPlace: savedStudent.tempatLahir,
                birthDate: savedStudent.tanggalLahir,
                gender: savedStudent.jk,
                originSchool,
                destinationSchool: settings.identity.schoolName || '',
                mutationDate: entryDate,
                academicYear,
                targetClass: savedStudent.rombelSaatIni,
                reasonOrNote: reusedExistingNipd
                  ? `Siswa pindahan kembali (menggunakan ulang NIPD lama ${savedStudent.nipd})`
                  : `Siswa pindahan masuk dari ${originSchool}`,
              },
              actorName
            );
          }

          nipdValidationStore.registerIssuedNipd({
            nipd: savedStudent.nipd,
            studentId: savedStudent.id,
            studentName: savedStudent.nama,
            nisn: savedStudent.nisn,
            entryType: mode === 'SISWA_PINDAHAN' ? 'SISWA_PINDAHAN' : 'SISWA_BARU',
            originSchool,
            academicYear,
            targetClass: savedStudent.rombelSaatIni,
            issuedBy: actorName,
            auditAction: reusedExistingNipd
              ? 'REUSE_TRANSFER'
              : mode === 'SISWA_PINDAHAN'
                ? 'GENERATE_TRANSFER'
                : 'GENERATE_NEW',
            auditReason: reusedExistingNipd
              ? `Siswa kembali bersekolah — mempertahankan NIPD lama (${savedStudent.nipd})`
              : mode === 'SISWA_PINDAHAN'
                ? `Pembuatan NIPD siswa pindahan (${originSchool})`
                : 'Pembuatan NIPD otomatis siswa baru',
          });

          return {
            student: savedStudent,
            assignedNipd: savedStudent.nipd,
            reusedExistingNipd,
            message: reusedExistingNipd
              ? `Siswa ${savedStudent.nama} terdeteksi pernah bersekolah di sini. NIPD lama ${savedStudent.nipd} dipulihkan tanpa membuat nomor baru.`
              : `NIPD ${savedStudent.nipd} berhasil dibuat dan disimpan permanen untuk ${savedStudent.nama}.`,
          };
        });

        firestoreBridge.schedulePush();
        res.status(201).json(result);
      } catch (err) {
        if (err instanceof NipdValidationError || err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat NIPD otomatis.' });
      }
    }
  );

  app.post(
    '/api/nipd-validation/generate-batch',
    requireAuth,
    requireStaffPermission('nipd-validasi', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    async (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const body = req.body || {};

        const result = await nipdValidationStore.withNipdLock(async () => {
          const settings = readSettings();
          const academicYear =
            String(body.academicYear ?? '').trim() ||
            settings.identity.academicYear ||
            '';
          const rawBatchYearCode = String(body.yearCode ?? '').trim();
          if (rawBatchYearCode && !isValidNipdAcademicYearPrefix(rawBatchYearCode)) {
            throw new NipdValidationError(
              400,
              `Kode tahun ajaran "${rawBatchYearCode}" tidak valid. Gunakan 4 digit tahun ajaran seperti 2122, 2223, ..., 2627.`
            );
          }
          const customYearCode =
            rawBatchYearCode && isValidNipdAcademicYearPrefix(rawBatchYearCode)
              ? rawBatchYearCode
              : parseAcademicYearCode(academicYear);

          const filterIds =
            Array.isArray(body.studentIds) && body.studentIds.length > 0
              ? new Set(body.studentIds.map((x: unknown) => String(x).trim()).filter(Boolean))
              : null;

          const allStudents = studentStore.getAllRaw();
          const nipdGroups = new Map<string, typeof allStudents>();
          for (const st of allStudents) {
            const k = canonicalNipdKey(st.nipd);
            if (!k) continue;
            const grp = nipdGroups.get(k) || [];
            grp.push(st);
            nipdGroups.set(k, grp);
          }
          const keeperIdForValidDuplicate = new Set<string>();
          for (const [, grp] of nipdGroups.entries()) {
            if (grp.length > 1) {
              const sorted = grp
                .slice()
                .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
              if (parseStandardNipd(sorted[0].nipd).valid) {
                keeperIdForValidDuplicate.add(sorted[0].id);
              }
            }
          }

          const targets = allStudents.filter((s) => {
            if (filterIds && !filterIds.has(s.id)) return false;
            if (s.statusMutasi === 'KELUAR' || s.statusMutasi === 'LULUS') return false;
            const clean = s.nipd.trim();
            if (!clean) return true;
            if (!parseStandardNipd(clean).valid) return true;
            const k = canonicalNipdKey(clean);
            const grp = k ? nipdGroups.get(k) || [] : [];
            if (grp.length > 1) {
              return filterIds ? true : !keeperIdForValidDuplicate.has(s.id);
            }
            return false;
          });

          const generated: Array<{ studentId: string; nama: string; nipd: string }> = [];
          const skipped: Array<{ studentId: string; nama: string; reason: string }> = [];

          for (const target of targets) {
            try {
              const latestStudents = studentStore.getAllRaw();
              const latestMutations = mutationStore.getSnapshot().items;
              const latestLedger = nipdValidationStore.getSnapshot().ledger;
              const classCode = deriveEntryClassCode(target.rombelSaatIni);

              const prior = target.nisn.trim()
                ? nipdValidationStore.findPriorNipdByNisn(
                    target.nisn,
                    latestStudents,
                    latestMutations,
                    latestLedger
                  )
                : null;
              const priorKey = prior?.nipd ? canonicalNipdKey(prior.nipd) : '';
              const priorSafeToReuse = Boolean(
                prior?.nipd &&
                  parseStandardNipd(prior.nipd).valid &&
                  priorKey &&
                  !latestStudents.some(
                    (st) =>
                      st.id !== target.id && canonicalNipdKey(st.nipd) === priorKey
                  )
              );

              const assignedNipd = priorSafeToReuse && prior
                ? prior.nipd
                : nipdValidationStore.computeNextSequenceForCombo(
                    customYearCode,
                    classCode,
                    latestStudents,
                    latestMutations,
                    latestLedger
                  ).nipd;

              const { student, previousNipd } =
                studentStore.updateStudentIdentifiersApproved(target.id, {
                  nipd: assignedNipd,
                });
              mutationStore.syncStudentIdentifiers(student.id, {
                nipd: student.nipd,
              });
              letterStore.syncStudentIdentifiers(student.id, { nipd: student.nipd });
              authStore.syncStudentAccountIdentity(student.id, {
                nipd: student.nipd,
              });

              nipdValidationStore.registerIssuedNipd({
                nipd: student.nipd,
                studentId: student.id,
                studentName: student.nama,
                nisn: student.nisn,
                entryType: previousNipd.trim() ? 'REPAIR' : 'EXISTING',
                originSchool: student.sekolahAsal,
                academicYear,
                targetClass: student.rombelSaatIni,
                issuedBy: actorName,
                auditAction: previousNipd.trim() ? 'REPAIR_NIPD' : 'BATCH_GENERATE',
                previousNipd,
                auditReason: previousNipd.trim()
                  ? `Penertiban massal NIPD bermasalah (${previousNipd} -> ${student.nipd})`
                  : 'Pembuatan NIPD massal untuk siswa aktif tanpa NIPD',
              });

              generated.push({
                studentId: student.id,
                nama: student.nama,
                nipd: student.nipd,
              });
            } catch (err) {
              skipped.push({
                studentId: target.id,
                nama: target.nama,
                reason:
                  err instanceof Error ? err.message : 'Gagal menetapkan NIPD',
              });
            }
          }

          return {
            generatedCount: generated.length,
            skippedCount: skipped.length,
            generated,
            skipped,
          };
        });

        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (err instanceof NipdValidationError || err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memproses pembuatan NIPD massal.' });
      }
    }
  );

  app.post(
    '/api/nipd-validation/repair',
    requireAuth,
    requireStaffPermission('nipd-validasi', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    async (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const body = req.body || {};
        const studentId = String(body.studentId ?? '').trim();
        const repairMode = String(body.repairMode ?? 'AUTO_NEW_NIPD').trim().toUpperCase();
        const reason = String(body.reason ?? '').trim();

        if (!studentId) {
          res.status(400).json({ error: 'ID siswa wajib disertakan.' });
          return;
        }
        if (!reason || reason.length < 5) {
          res.status(400).json({
            error:
              'Alasan perbaikan wajib diisi minimal 5 karakter sebagai catatan audit Operator.',
          });
          return;
        }

        const result = await nipdValidationStore.withNipdLock(async () => {
          const settings = readSettings();
          const academicYear =
            String(body.academicYear ?? '').trim() ||
            settings.identity.academicYear ||
            '';
          const allStudents = studentStore.getAllRaw();
          const mutations = mutationStore.getSnapshot().items;
          const ledger = nipdValidationStore.getSnapshot().ledger;
          const target = allStudents.find((s) => s.id === studentId);
          if (!target) {
            throw new NipdValidationError(404, 'Data siswa tidak ditemukan.');
          }

          if (repairMode === 'UPDATE_NISN') {
            const nextNisn = String(body.newNisn ?? '').trim();
            if (!nextNisn) {
              throw new NipdValidationError(400, 'NISN baru wajib diisi.');
            }
            const { student } = studentStore.updateStudentIdentifiersApproved(
              studentId,
              { nisn: nextNisn }
            );
            mutationStore.syncStudentIdentifiers(student.id, {
              nisn: student.nisn,
            });
            letterStore.syncStudentIdentifiers(student.id, {
              nisn: student.nisn,
            });
            authStore.syncStudentAccountIdentity(student.id, {
              nisn: student.nisn,
            });

            const audit = nipdValidationStore.recordAuditEntry({
              studentId: student.id,
              studentName: student.nama,
              nisn: student.nisn,
              previousNipd: target.nisn,
              newNipd: student.nisn,
              action: 'REPAIR_NISN',
              reason,
              approvedBy: actorName,
            });

            return { student, audit };
          }

          let nextNipd = '';
          if (repairMode === 'AUTO_NEW_NIPD') {
            const rawRepairYear = String(body.yearCode ?? '').trim();
            if (rawRepairYear && !isValidNipdAcademicYearPrefix(rawRepairYear)) {
              throw new NipdValidationError(
                400,
                `Kode tahun ajaran "${rawRepairYear}" tidak valid. Gunakan 4 digit tahun ajaran seperti 2122, 2223, ..., 2627.`
              );
            }
            const yearCode =
              rawRepairYear && isValidNipdAcademicYearPrefix(rawRepairYear)
                ? rawRepairYear
                : parseAcademicYearCode(academicYear, target.createdAt);
            const classCode =
              body.classCode && /^\d{2}$/.test(String(body.classCode).trim())
                ? String(body.classCode).trim()
                : deriveEntryClassCode(target.rombelSaatIni);
            nextNipd = nipdValidationStore.computeNextSequenceForCombo(
              yearCode,
              classCode,
              allStudents,
              mutations,
              ledger
            ).nipd;
          } else {
            nextNipd = String(body.newNipd ?? '').trim();
            const parsed = parseStandardNipd(nextNipd);
            if (!parsed.valid) {
              throw new NipdValidationError(
                400,
                'NIPD perbaikan harus berupa angka yang diawali kode tahun ajaran 4 digit yang valid (contoh: 2627-01-0001, 2627010001, atau 212201030).'
              );
            }
            const nextKey = canonicalNipdKey(nextNipd);
            const alreadyInLedger = ledger.some(
              (l) =>
                canonicalNipdKey(l.nipd) === nextKey &&
                l.studentId !== studentId
            );
            if (alreadyInLedger) {
              throw new NipdValidationError(
                409,
                `NIPD ${nextNipd} sudah pernah digunakan dalam riwayat sekolah dan tidak boleh dipakai ulang.`
              );
            }
          }

          const { student, previousNipd } =
            studentStore.updateStudentIdentifiersApproved(studentId, {
              nipd: nextNipd,
            });
          mutationStore.syncStudentIdentifiers(student.id, { nipd: student.nipd });
          letterStore.syncStudentIdentifiers(student.id, { nipd: student.nipd });
          authStore.syncStudentAccountIdentity(student.id, { nipd: student.nipd });

          const { auditEntry } = nipdValidationStore.registerIssuedNipd({
            nipd: student.nipd,
            studentId: student.id,
            studentName: student.nama,
            nisn: student.nisn,
            entryType: 'REPAIR',
            originSchool: student.sekolahAsal,
            academicYear,
            targetClass: student.rombelSaatIni,
            issuedBy: actorName,
            auditAction: 'REPAIR_NIPD',
            previousNipd,
            auditReason: reason,
          });

          return { student, audit: auditEntry };
        });

        firestoreBridge.schedulePush();
        res.json({
          ok: true,
          ...result,
        });
      } catch (err) {
        if (err instanceof NipdValidationError || err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan perbaikan data siswa.' });
      }
    }
  );

  // Student Accounts Management
  app.get(
    '/api/student-accounts',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (_req, res) => {
      try {
        const accounts = authStore.listStudentAccounts();
        res.json({
          accounts,
          defaultPassword: process.env.DEFAULT_STUDENT_PASSWORD || '021985Mur',
        });
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar akun siswa.' });
      }
    }
  );

  app.post(
    '/api/student-accounts/generate',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const defaultPassword =
          typeof req.body?.defaultPassword === 'string' && req.body.defaultPassword.trim()
            ? req.body.defaultPassword.trim()
            : '021985Mur';
        const targetStudentIds = Array.isArray(req.body?.studentIds)
          ? req.body.studentIds.map((x: unknown) => String(x ?? '').trim()).filter(Boolean)
          : undefined;
        const result = authStore.generateAccountsForStudents(
          studentStore.getAllRaw(),
          defaultPassword,
          targetStudentIds
        );
        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat akun login siswa.' });
      }
    }
  );

  app.post(
    '/api/student-accounts/:id/reset-password',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const password =
          typeof req.body?.password === 'string' && req.body.password.trim()
            ? req.body.password.trim()
            : '021985Mur';
        const account = authStore.resetStudentPassword(req.params.id, {
          password,
          confirmPassword: password,
        });
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mereset password akun siswa.' });
      }
    }
  );

  app.put(
    '/api/student-accounts/:id/status',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const status = req.body?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
        const account = authStore.setStudentAccountStatus(req.params.id, status);
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui status akun siswa.' });
      }
    }
  );

  app.delete(
    '/api/student-accounts/:id',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (req, res) => {
      try {
        authStore.deleteStudentAccount(req.params.id);
        void firestoreBridge.deleteAccount(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus akun siswa.' });
      }
    }
  );

  // Student Portal Endpoint (STRICTLY SISWA ONLY — returns only own student record)
  app.get(
    '/api/student-portal/me',
    requireAuth,
    requireRole('SISWA'),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const allStudents = studentStore.getAllRaw();
        const student =
          (user.studentRecordId
            ? allStudents.find((s) => s.id === user.studentRecordId)
            : undefined) ||
          allStudents.find(
            (s) => s.nisn.trim().toLowerCase() === user.username.trim().toLowerCase()
          );

        if (!student) {
          res.status(404).json({
            error:
              'Profil data siswa Anda tidak ditemukan di database sekolah. Hubungi Operator sekolah.',
          });
          return;
        }

        const settings = readSettings();
        const attendanceSummary = attendanceStore.getStudentAttendanceSummary(
          student.id,
          extracurricularStore.getAllRaw()
        );

        res.json({
          student,
          schoolName: settings.identity.schoolName || '',
          academicYear: settings.identity.academicYear || '',
          attendanceSummary,
        });
      } catch {
        res.status(500).json({ error: 'Gagal memuat portal siswa.' });
      }
    }
  );

  app.put(
    '/api/student-portal/me',
    requireAuth,
    requireRole('SISWA'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const allStudents = studentStore.getAllRaw();
        const target =
          (user.studentRecordId
            ? allStudents.find((s) => s.id === user.studentRecordId)
            : undefined) ||
          allStudents.find(
            (s) => s.nisn.trim().toLowerCase() === user.username.trim().toLowerCase()
          );

        if (!target) {
          res.status(404).json({
            error:
              'Profil data siswa Anda tidak ditemukan di database sekolah. Hubungi Operator sekolah.',
          });
          return;
        }

        const { student, changedFields } = studentStore.updateStudentSelfProfile(
          target.id,
          req.body || {}
        );

        authStore.syncStudentAccountIdentity(student.id, {
          fullName: student.nama,
        });

        if (changedFields.length > 0) {
          notificationStore.createNotification({
            type: 'STUDENT_UPDATED',
            actorUserId: user.id,
            actorName: student.nama,
            actorUsername: user.username,
            title: `Siswa Memperbarui Data Mandiri: ${student.nama}`,
            summary: `${student.nama} (${student.rombelSaatIni || '-'}) memperbarui data pribadinya: ${changedFields.join(', ')}.`,
            targetId: student.id,
            targetName: student.nama,
            changedFields,
          });
        }

        firestoreBridge.schedulePush();
        res.json({ student, changedFields });
      } catch (err) {
        if (err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data pribadi siswa.' });
      }
    }
  );

  app.get(
    '/api/mutations',
    requireAuth,
    requireStaffPermission('mutasi-siswa'),
    (req, res) => {
      try {
        const data = mutationStore.listMutations({
          type: typeof req.query.type === 'string' ? req.query.type : '',
          startDate: typeof req.query.startDate === 'string' ? req.query.startDate : '',
          endDate: typeof req.query.endDate === 'string' ? req.query.endDate : '',
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          targetClass:
            typeof req.query.targetClass === 'string' ? req.query.targetClass : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json(data);
      } catch {
        res.status(500).json({ error: 'Gagal memuat data rekap mutasi siswa.' });
      }
    }
  );

  app.post(
    '/api/mutations',
    requireAuth,
    requireStaffPermission('mutasi-siswa', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const body = { ...(req.body || {}) };
        const settings = readSettings();
        const academicYear =
          String(body.academicYear ?? '').trim() ||
          settings.identity.academicYear ||
          '';

        if (
          body.mutationType === 'MASUK' &&
          body.autoGenerateNipd &&
          !String(body.nipd ?? '').trim()
        ) {
          const allStudents = studentStore.getAllRaw();
          const mutations = mutationStore.getSnapshot().items;
          const cleanNisn = String(body.nisn ?? '').trim();
          const prior = cleanNisn
            ? nipdValidationStore.findPriorNipdByNisn(
                cleanNisn,
                allStudents,
                mutations,
                nipdValidationStore.getSnapshot().ledger
              )
            : null;
          if (prior?.nipd) {
            body.nipd = prior.nipd;
          } else {
            const yearCode = parseAcademicYearCode(
              academicYear,
              String(body.mutationDate ?? '')
            );
            const classCode = deriveEntryClassCode(String(body.targetClass ?? ''));
            const next = nipdValidationStore.computeNextSequenceForCombo(
              yearCode,
              classCode,
              allStudents,
              mutations,
              nipdValidationStore.getSnapshot().ledger
            );
            body.nipd = next.nipd;
          }
        }

        const record = mutationStore.createManualMutation(body, actorName);
        if (record.nipd.trim()) {
          const alreadyInLedger = nipdValidationStore
            .getSnapshot()
            .ledger.some(
              (entry) =>
                entry.nipd.trim().toUpperCase() === record.nipd.trim().toUpperCase()
            );
          if (!alreadyInLedger) {
            nipdValidationStore.registerIssuedNipd({
              nipd: record.nipd.trim(),
              studentId: record.studentId,
              studentName: record.studentName,
              nisn: record.nisn,
              entryType: record.originSchool ? 'SISWA_PINDAHAN' : 'SISWA_BARU',
              originSchool: record.originSchool,
              academicYear: record.academicYear || academicYear,
              targetClass: record.targetClass,
              issuedBy: actorName,
              auditAction: record.originSchool
                ? 'GENERATE_TRANSFER'
                : 'GENERATE_NEW',
              auditReason: 'Pembuatan NIPD melalui menu Rekap Mutasi Siswa',
            });
          }
        }
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof MutationStoreError || err instanceof NipdValidationError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan catatan mutasi siswa.' });
      }
    }
  );

  app.put(
    '/api/mutations/:id',
    requireAuth,
    requireStaffPermission('mutasi-siswa', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const record = mutationStore.updateMutationRecord(
          req.params.id,
          req.body || {}
        );
        if (record.studentId) {
          const allStudents = studentStore.getAllRaw();
          const linked = allStudents.find((s) => s.id === record.studentId);
          if (linked) {
            const nextNipd = record.nipd.trim();
            const nextNisn = record.nisn.trim();
            if (
              (nextNipd && canonicalNipdKey(nextNipd) !== canonicalNipdKey(linked.nipd)) ||
              (nextNisn && nextNisn !== linked.nisn.trim())
            ) {
              try {
                studentStore.updateStudentIdentifiersApproved(linked.id, {
                  nipd: nextNipd || linked.nipd,
                  nisn: nextNisn || linked.nisn,
                });
              } catch {
                // Ignore identifier conflict when editing archival mutation notes
              }
            }
            letterStore.syncStudentIdentifiers(linked.id, {
              nipd: nextNipd || linked.nipd,
              nisn: nextNisn || linked.nisn,
              studentName: record.studentName,
            });
            authStore.syncStudentAccountIdentity(linked.id, {
              fullName: record.studentName,
              nipd: nextNipd || linked.nipd,
              nisn: nextNisn || linked.nisn,
            });
            if (nextNipd) {
              const nextKey = canonicalNipdKey(nextNipd);
              const alreadyInLedger = nipdValidationStore
                .getSnapshot()
                .ledger.some((entry) => canonicalNipdKey(entry.nipd) === nextKey);
              if (!alreadyInLedger) {
                const settings = readSettings();
                nipdValidationStore.registerIssuedNipd({
                  nipd: nextNipd,
                  studentId: linked.id,
                  studentName: record.studentName,
                  nisn: nextNisn || linked.nisn,
                  entryType: record.mutationType === 'MASUK' ? 'SISWA_PINDAHAN' : 'EXISTING',
                  originSchool: record.originSchool,
                  academicYear: record.academicYear || settings.identity.academicYear || '',
                  targetClass: record.targetClass,
                  issuedBy: req.authUser?.fullName || req.authUser?.username || 'Operator',
                  auditAction: 'REPAIR_NIPD',
                  previousNipd: linked.nipd,
                  auditReason: 'Pembaruan data melalui Rekap Mutasi Siswa',
                });
              }
            }
          }
        }
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof MutationStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data mutasi siswa.' });
      }
    }
  );

  app.delete(
    '/api/mutations/:id',
    requireAuth,
    requireStaffPermission('mutasi-siswa', 'canEditStudents'),
    (req, res) => {
      try {
        mutationStore.deleteMutation(req.params.id);
        void firestoreBridge.deleteStudentMutation(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof MutationStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus data mutasi siswa.' });
      }
    }
  );

  app.post(
    '/api/mutations/:id/restore-student',
    requireAuth,
    requireStaffPermission('mutasi-siswa', 'canEditStudents'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const snapshot = mutationStore.getSnapshot();
        const mut = snapshot.items.find((i) => i.id === req.params.id);
        if (!mut || !mut.studentId) {
          res.status(404).json({
            error: 'Data siswa tertaut tidak ditemukan pada arsip mutasi.',
          });
          return;
        }
        const targetRombel = String(req.body?.targetRombel ?? mut.targetClass ?? '').trim();
        const student = studentStore.restoreStudentActive(mut.studentId, targetRombel);
        firestoreBridge.schedulePush();
        res.json({ student });
      } catch (err) {
        if (err instanceof StudentStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengaktifkan kembali data siswa.' });
      }
    }
  );

  app.get(
    '/api/mutations/export/excel',
    requireAuth,
    requireStaffPermission('mutasi-siswa'),
    async (req, res) => {
      try {
        const type = typeof req.query.type === 'string' ? req.query.type : '';
        const startDate =
          typeof req.query.startDate === 'string' ? req.query.startDate : '';
        const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';
        const academicYear =
          typeof req.query.academicYear === 'string' ? req.query.academicYear : '';
        const targetClass =
          typeof req.query.targetClass === 'string' ? req.query.targetClass : '';
        const search = typeof req.query.search === 'string' ? req.query.search : '';

        const data = mutationStore.listMutations({
          type,
          startDate,
          endDate,
          academicYear,
          targetClass,
          search,
        });
        const settings = readSettings();
        const parts: string[] = [];
        if (type && type !== 'ALL') parts.push(`Jenis: ${type}`);
        if (academicYear && academicYear !== 'ALL') parts.push(`TA ${academicYear}`);
        if (targetClass && targetClass !== 'ALL') parts.push(`Kelas ${targetClass}`);
        if (startDate || endDate) {
          parts.push(`Periode ${startDate || '...'} s.d. ${endDate || '...'}`);
        }
        const buffer = await buildMutationExcelBuffer({
          settings,
          items: data.items,
          filterLabel: parts.length > 0 ? parts.join(' | ') : 'Semua Periode',
        });
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="Rekap-Mutasi-Siswa-${getTodayJakartaIso()}.xlsx"`
        );
        res.send(buffer);
      } catch {
        res.status(500).json({ error: 'Gagal membuat laporan Excel mutasi siswa.' });
      }
    }
  );

  // =========================================================================
  // ANNOUNCEMENTS (PENGUMUMAN & PAPAN PENGUMUMAN) ROUTES
  // =========================================================================

  app.get(
    '/api/announcements',
    requireAuth,
    requireRoles(...STAFF_ROLES, 'DASHBOARD_INFO'),
    (req: AuthedRequest, res) => {
      try {
        const result = announcementStore.listAnnouncements({
          status:
            req.authUser?.role === 'DASHBOARD_INFO' || req.authUser?.role === 'GURU'
              ? 'AKTIF'
              : typeof req.query.status === 'string'
                ? req.query.status
                : '',
          category: typeof req.query.category === 'string' ? req.query.category : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json(result);
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar pengumuman.' });
      }
    }
  );

  app.post(
    '/api/announcements',
    requireAuth,
    requireStaffPermission('pengumuman', 'canEditOffice'),
    express.json({ limit: '10mb' }),
    (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const announcement = announcementStore.createAnnouncement(
          req.body || {},
          actorName
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ announcement });
      } catch (err) {
        if (err instanceof AnnouncementStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan pengumuman.' });
      }
    }
  );

  app.put(
    '/api/announcements/:id',
    requireAuth,
    requireStaffPermission('pengumuman', 'canEditOffice'),
    express.json({ limit: '10mb' }),
    (req, res) => {
      try {
        const { record, replacedFileId } = announcementStore.updateAnnouncement(
          req.params.id,
          req.body || {}
        );
        if (replacedFileId) {
          void firestoreBridge.deleteAnnouncementFile(replacedFileId);
        }
        firestoreBridge.schedulePush();
        res.json({ announcement: record });
      } catch (err) {
        if (err instanceof AnnouncementStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui pengumuman.' });
      }
    }
  );

  app.delete(
    '/api/announcements/:id',
    requireAuth,
    requireStaffPermission('pengumuman', 'canEditOffice'),
    (req, res) => {
      try {
        const { deletedFileId } = announcementStore.deleteAnnouncement(req.params.id);
        void firestoreBridge.deleteAnnouncement(req.params.id, deletedFileId);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof AnnouncementStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus pengumuman.' });
      }
    }
  );

  app.get(
    '/api/announcements/:id/attachment',
    requireAuth,
    requireRoles(...STAFF_ROLES, 'DASHBOARD_INFO'),
    (req, res) => {
      try {
        const fileInfo = announcementStore.getAttachmentFile(req.params.id);
        if (!fileInfo) {
          res.status(404).json({ error: 'Lampiran pengumuman tidak ditemukan.' });
          return;
        }
        const safeOriginal = path
          .basename(fileInfo.meta.originalName || fileInfo.meta.fileName)
          .replace(/["\r\n]/g, '_');
        res.setHeader('Content-Type', fileInfo.meta.mimeType || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `inline; filename="${safeOriginal}"`);
        res.sendFile(fileInfo.filePath);
      } catch {
        res.status(500).json({ error: 'Gagal membaca lampiran pengumuman.' });
      }
    }
  );

  // =========================================================================
  // WORK LINKS (LINK TERKAIT PEKERJAAN SEKOLAH) ROUTES
  // =========================================================================

  app.get(
    '/api/work-links',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (req, res) => {
      try {
        const result = workLinkStore.listLinks({
          category: typeof req.query.category === 'string' ? req.query.category : '',
          search: typeof req.query.search === 'string' ? req.query.search : '',
        });
        res.json(result);
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar link terkait.' });
      }
    }
  );

  app.post(
    '/api/work-links',
    requireAuth,
    requireStaffPermission('link-terkait', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const link = workLinkStore.createLink(req.body || {}, actorName);
        firestoreBridge.schedulePush();
        res.status(201).json({ link });
      } catch (err) {
        if (err instanceof WorkLinkStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan link terkait.' });
      }
    }
  );

  app.put(
    '/api/work-links/:id',
    requireAuth,
    requireStaffPermission('link-terkait', 'canEditOffice'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const link = workLinkStore.updateLink(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ link });
      } catch (err) {
        if (err instanceof WorkLinkStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui link terkait.' });
      }
    }
  );

  app.delete(
    '/api/work-links/:id',
    requireAuth,
    requireStaffPermission('link-terkait', 'canEditOffice'),
    (req, res) => {
      try {
        workLinkStore.deleteLink(req.params.id);
        void firestoreBridge.deleteWorkLink(req.params.id);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof WorkLinkStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus link terkait.' });
      }
    }
  );

  // =========================================================================
  // ROLE PERMISSIONS MATRIX, MULTI-ROLE STAFF ACCOUNTS & INTEGRATED SUMMARY
  // =========================================================================

  app.get(
    '/api/role-permissions',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (_req, res) => {
      try {
        res.json({ matrix: rolePermissionStore.getMatrix() });
      } catch {
        res.status(500).json({ error: 'Gagal memuat matriks hak akses.' });
      }
    }
  );

  app.put(
    '/api/role-permissions/:role',
    requireAuth,
    requireStaffPermission('hak-akses', 'canManagePermissions'),
    express.json({ limit: '256kb' }),
    (req: AuthedRequest, res) => {
      try {
        const targetRole = String(req.params.role ?? '').trim().toUpperCase() as StaffRole;
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Admin';
        const matrix = rolePermissionStore.updateRoleProfile(
          targetRole,
          req.body || {},
          actorName
        );
        firestoreBridge.schedulePush();
        res.json({ matrix, profile: matrix.roles[targetRole] });
      } catch (err) {
        if (err instanceof RolePermissionStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui hak akses peran.' });
      }
    }
  );

  app.post(
    '/api/role-permissions/:role/reset',
    requireAuth,
    requireStaffPermission('hak-akses', 'canManagePermissions'),
    (req: AuthedRequest, res) => {
      try {
        const targetRole = String(req.params.role ?? '').trim().toUpperCase() as StaffRole;
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Admin';
        const matrix = rolePermissionStore.resetRoleToDefault(
          targetRole,
          actorName
        );
        firestoreBridge.schedulePush();
        res.json({ matrix, profile: matrix.roles[targetRole] });
      } catch (err) {
        if (err instanceof RolePermissionStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengatur ulang hak akses default.' });
      }
    }
  );

  app.get(
    '/api/staff-accounts',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (req, res) => {
      try {
        const roleFilter = typeof req.query.role === 'string' ? req.query.role : '';
        res.json({ accounts: authStore.listStaffAccounts(roleFilter) });
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar akun pengguna.' });
      }
    }
  );

  app.post(
    '/api/staff-accounts',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const body = req.body || {};
        const roleRaw = String(body.role ?? 'GURU').trim().toUpperCase() as StaffRole;
        const teacherRecordId =
          typeof body.teacherRecordId === 'string' && body.teacherRecordId.trim()
            ? body.teacherRecordId.trim()
            : null;
        let requestedClass =
          roleRaw === 'GURU' && body.assignedClass !== undefined
            ? String(body.assignedClass ?? '').trim()
            : '';
        if (roleRaw === 'GURU' && body.assignedClass === undefined && teacherRecordId) {
          const linkedTeacher = teacherStore
            .getAllRaw()
            .find((t) => t.id === teacherRecordId);
          requestedClass = String(linkedTeacher?.assignedClass ?? '').trim();
        }
        if (roleRaw === 'GURU' && requestedClass) {
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: requestedClass,
            actorTeacherId: teacherRecordId,
            actorNip: String(body.nip ?? ''),
            actorName: String(body.fullName ?? ''),
          });
        }

        const created = authStore.createStaffAccount({
          ...body,
          role: roleRaw,
          teacherRecordId,
          assignedClass: requestedClass,
        });
        if (created.teacherRecordId) {
          try {
            teacherStore.setLinkedAccountId(created.teacherRecordId, {
              ...created,
              role: 'GURU',
            });
          } catch {
            // Optional link sync
          }
        }
        if (roleRaw === 'GURU' && (requestedClass || created.teacherRecordId)) {
          classAssignment.assignClassToAccount(created.id, requestedClass);
        }
        firestoreBridge.schedulePush();
        res.status(201).json({ account: created });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat akun pengguna baru.' });
      }
    }
  );

  app.put(
    '/api/staff-accounts/:id',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const existingAcc = authStore.getUserById(req.params.id);
        if (!existingAcc) {
          res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
          return;
        }
        const nextRole = String(body.role ?? existingAcc.role)
          .trim()
          .toUpperCase() as StaffRole;
        const requestedClass =
          nextRole === 'GURU' && body.assignedClass !== undefined
            ? String(body.assignedClass ?? '').trim()
            : nextRole === 'GURU'
              ? String(existingAcc.assignedClass ?? '').trim()
              : '';

        if (nextRole === 'GURU' && requestedClass) {
          classAssignment.assertClassClaimAvailable({
            nextClassRaw: requestedClass,
            actorAccountId: existingAcc.id,
            actorTeacherId: existingAcc.teacherRecordId ?? null,
            actorNip: String(body.nip ?? existingAcc.nip),
            actorName: String(body.fullName ?? existingAcc.fullName),
          });
        }

        const account = authStore.updateStaffAccount(
          req.params.id,
          req.authUser!.id,
          {
            ...body,
            role: nextRole,
            assignedClass: requestedClass,
          }
        );

        if (nextRole === 'GURU' && body.assignedClass !== undefined) {
          classAssignment.assignClassToAccount(req.params.id, requestedClass);
        } else if (existingAcc.role === 'GURU' && nextRole !== 'GURU') {
          classAssignment.assignClassToAccount(req.params.id, '');
        }
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof ClassAssignmentError || err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui akun pengguna.' });
      }
    }
  );

  app.post(
    '/api/staff-accounts/:id/reset-password',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const account = authStore.resetStaffPassword(req.params.id, {
          password: req.body?.password,
          confirmPassword: req.body?.confirmPassword,
          mustChangePassword: Boolean(req.body?.mustChangePassword),
        });
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mereset password akun.' });
      }
    }
  );

  app.patch(
    '/api/staff-accounts/:id/status',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    express.json({ limit: '256kb' }),
    (req: AuthedRequest, res) => {
      try {
        const status =
          req.body?.status === 'INACTIVE'
            ? 'INACTIVE'
            : req.body?.status === 'ACTIVE'
              ? 'ACTIVE'
              : null;
        if (!status) {
          res.status(400).json({ error: 'Status akun tidak valid.' });
          return;
        }
        const account = authStore.setStaffStatus(
          req.params.id,
          req.authUser!.id,
          status
        );
        firestoreBridge.schedulePush();
        res.json({ account });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal mengubah status akun.' });
      }
    }
  );

  app.delete(
    '/api/staff-accounts/:id',
    requireAuth,
    requireStaffPermission('manajemen-akun-guru', 'canManageAccounts'),
    (req: AuthedRequest, res) => {
      try {
        const existingUser = authStore.getUserById(req.params.id);
        authStore.deleteStaffAccount(req.params.id, req.authUser!.id);
        classAssignment.cleanupOnAccountDelete(existingUser);
        void firestoreBridge.deleteAccount(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof AuthError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menghapus akun pengguna.' });
      }
    }
  );

  app.get(
    '/api/dashboard/school-summary',
    requireAuth,
    requireRoles(...STAFF_ROLES),
    (_req, res) => {
      try {
        const settings = readSettings();
        const todayDate = getTodayJakartaIso();
        const allStudents = studentStore.getAllRaw();
        const activeStudentsList = allStudents.filter(isStudentActive);
        const rombelSet = new Set<string>();
        let maleStudents = 0;
        let femaleStudents = 0;
        for (const s of activeStudentsList) {
          if (s.rombelSaatIni.trim()) rombelSet.add(s.rombelSaatIni.trim());
          if (String(s.jk).toUpperCase() === 'L') maleStudents++;
          else if (String(s.jk).toUpperCase() === 'P') femaleStudents++;
        }

        const allTeachers = teacherStore.getAllRaw();
        const tendikList = allTeachers.filter((t) => {
          const j = `${t.jenisPtk} ${t.jabatan}`.toLowerCase();
          return (
            j.includes('tendik') ||
            j.includes('tenaga') ||
            j.includes('tata usaha') ||
            j.includes('administrasi') ||
            j.includes('pustakawan') ||
            j.includes('operator') ||
            j.includes('penjaga') ||
            j.includes('kebersihan')
          );
        });

        const mutations = mutationStore.getSnapshot().items;
        const nipdReport = nipdValidationStore.runValidationScan({
          students: allStudents,
          mutations,
          defaultAcademicYear: settings.identity.academicYear || '',
          persistTimestamp: false,
        });
        const ppdbAll = studentAffairsStore.listPpdb();
        const achievementsAll = studentAffairsStore.listAchievements();
        const alumniTotal = allStudents.filter(
          (s) => String(s.statusMutasi).toUpperCase() === 'LULUS'
        ).length;
        const academicSnap = academicStore.getSnapshot();
        const kgbOverview = kgbStore.getOverview(allTeachers);
        const todayStaffSheet = schoolOpsStore.getStaffSheet(todayDate);
        const dashboardPayload = buildDashboardInfoPayload({
          school: getPublicSchoolInfo(),
          agendaSnapshot: agendaStore.getAllRaw(),
          letters: letterStore.getAllRaw(),
          students: allStudents,
          mutations,
          dinasManualReports: dinasReportStore.listReports(),
          kgbReminders: kgbOverview.reminders,
          todayStaffSheet,
          teachersCount: allTeachers.length,
          announcements: announcementStore.listActiveForDashboard(todayDate),
        });

        const upcomingCalendar = calendarStore
          .listEvents()
          .filter((ev) => (ev.endDate || ev.startDate) >= todayDate)
          .slice(0, 6)
          .map((ev) => ({
            id: ev.id,
            title: ev.title,
            startDate: ev.startDate,
            endDate: ev.endDate,
            category: ev.category,
            isHoliday:
              ev.category === 'LIBUR_NASIONAL' || ev.category === 'LIBUR_SEMESTER',
          }));

        const summary: SchoolDashboardSummary = {
          todayDate,
          academicYear: settings.identity.academicYear || '2026/2027',
          semester: settings.identity.semester === 'Genap' ? 'Genap' : 'Ganjil',
          counts: {
            activeStudents: activeStudentsList.length,
            maleStudents,
            femaleStudents,
            rombels: rombelSet.size,
            teachers: Math.max(0, allTeachers.length - tendikList.length),
            tendik: tendikList.length,
            ppdbTotal: ppdbAll.length,
            ppdbPending: ppdbAll.filter((p) => p.status === 'MENUNGGU_VERIFIKASI').length,
            nipdIssues:
              nipdReport.summary.invalidCount + nipdReport.summary.warningCount,
            mutationsTotal: mutations.length,
            alumniTotal,
            achievementsTotal: achievementsAll.length,
            assignmentsTotal: academicSnap.teachingAssignments.length,
            materialsPendingApproval: academicSnap.learningMaterials.filter(
              (m) => m.approvalStatus === 'DIAJUKAN'
            ).length,
            dinasUrgent: dashboardPayload.warnings.urgentItems.length,
            agendasToday: dashboardPayload.stats.agendaTodayCount,
            activeAnnouncements: dashboardPayload.stats.announcementActiveCount,
            unreadNotifications: notificationStore.getUnreadCount(),
            raporCompleted: academicSnap.raporEntries.length,
          },
          upcomingCalendar,
          urgentDinasItems: dashboardPayload.warnings.urgentItems.slice(0, 6),
        };

        res.json({ summary });
      } catch {
        res.status(500).json({ error: 'Gagal memuat ringkasan dasbor sekolah.' });
      }
    }
  );

  app.get(
    '/api/reports/center/:category',
    requireAuth,
    requireStaffPermission('laporan'),
    (req, res) => {
      try {
        const category = String(req.params.category ?? '').trim().toLowerCase();
        const settings = readSettings();
        const schoolName = settings.identity.schoolName || 'Sekolah';
        const academicYear = settings.identity.academicYear || '2026/2027';
        const generatedAt = new Date().toISOString();

        if (category === 'kesiswaan') {
          const allStudents = studentStore.getAllRaw();
          const active = allStudents.filter(isStudentActive);
          const rombelCounts = new Map<string, { L: number; P: number; total: number }>();
          for (const s of active) {
            const key = s.rombelSaatIni.trim() || 'Belum Ada Rombel';
            const cur = rombelCounts.get(key) || { L: 0, P: 0, total: 0 };
            if (String(s.jk).toUpperCase() === 'L') cur.L++;
            else if (String(s.jk).toUpperCase() === 'P') cur.P++;
            cur.total++;
            rombelCounts.set(key, cur);
          }
          const rows = Array.from(rombelCounts.entries())
            .sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
            .map(([rombel, c], i) => ({
              no: i + 1,
              rombel,
              lakiLaki: c.L,
              perempuan: c.P,
              total: c.total,
            }));
          res.json({
            category,
            title: 'Laporan Rekapitulasi Siswa Aktif per Rombel',
            schoolName,
            academicYear,
            generatedAt,
            columns: ['No', 'Rombel', 'L', 'P', 'Jumlah Siswa'],
            rows,
            summary: {
              totalAktif: active.length,
              totalKeluar: allStudents.filter((s) => s.statusMutasi === 'KELUAR').length,
              totalLulus: allStudents.filter((s) => s.statusMutasi === 'LULUS').length,
              ppdbPendaftar: studentAffairsStore.listPpdb().length,
              prestasiPembinaan: studentAffairsStore.listAchievements().length,
            },
          });
          return;
        }

        if (category === 'guru' || category === 'kepegawaian') {
          const teachers = teacherStore.getAllRaw();
          const kgbOverview = kgbStore.getOverview(teachers);
          const assignments = academicStore.listTeachingAssignments();
          const rows = teachers.map((t, i) => ({
            no: i + 1,
            nama: t.nama,
            nip: t.nip || '-',
            statusKepegawaian: t.statusKepegawaian || '-',
            jenisPtk: t.jenisPtk || t.jabatan || '-',
            rombel: t.assignedClass || '-',
            jamMengajar: assignments
              .filter((a) => a.teacherId === t.id)
              .reduce((acc, a) => acc + (a.weeklyHours || 0), 0),
          }));
          res.json({
            category,
            title:
              category === 'kepegawaian'
                ? 'Laporan Kepegawaian, PTK & Pengingat KGB'
                : 'Laporan Guru, Tendik & Beban Mengajar',
            schoolName,
            academicYear,
            generatedAt,
            columns: ['No', 'Nama PTK', 'NIP', 'Status', 'Jenis PTK', 'Wali Kelas', 'JP/Minggu'],
            rows,
            summary: {
              totalPtk: teachers.length,
              totalPenugasan: assignments.length,
              totalKgbPengingat: kgbOverview.reminders.length,
              perangkatMenungguSetuju: academicStore
                .listLearningMaterials()
                .filter((m) => m.approvalStatus === 'DIAJUKAN').length,
            },
          });
          return;
        }

        if (category === 'tata-usaha') {
          const letters = letterStore.getAllRaw();
          const sppds = sppdStore.getAllRaw();
          const proposals = proposalStore.getAllRaw();
          const notulens = notulenStore.getAllRaw();
          const rows = [
            ...letters.map((l) => ({
              jenis:
                l.type === 'SUKET_SISWA_DITERIMA'
                  ? 'Surat Ket. Diterima'
                  : l.type === 'SUKET_PINDAH_SEKOLAH'
                    ? 'Surat Pindah'
                    : l.type === 'SURAT_TUGAS'
                      ? 'Surat Tugas'
                      : 'Surat Lain-lain',
              nomor: l.letterNumber || '-',
              tanggal: l.letterDate || '-',
              perihal: l.data?.customSubject || l.title || '-',
              tujuanAtauAsal: l.recipientName || '-',
              status: 'TERCATAT',
            })),
            ...sppds.map((s) => ({
              jenis: 'SPPD',
              nomor: s.sppdNumber || '-',
              tanggal: s.departureDate || '-',
              perihal: s.purpose || '-',
              tujuanAtauAsal: `${s.employeeName} -> ${s.destinationPlace}`,
              status: 'TERCATAT',
            })),
          ];
          res.json({
            category,
            title: 'Laporan Tata Usaha & Persuratan Sekolah',
            schoolName,
            academicYear,
            generatedAt,
            columns: ['Jenis', 'Nomor', 'Tanggal', 'Perihal / Maksud', 'Tujuan / Pelaksana', 'Status'],
            rows,
            summary: {
              totalSurat: letters.length,
              totalSppd: sppds.length,
              totalProposal: proposals.length,
              totalNotulen: notulens.length,
            },
          });
          return;
        }

        if (category === 'sarpras') {
          const inventory = sarprasStore.listInventory({});
          const books = sarprasStore.listBooks();
          const loans = sarprasStore.listLoans({});
          const rows = inventory.map((item, i) => ({
            no: i + 1,
            kode: item.itemCode || '-',
            namaBarang: item.name,
            kategori: item.category || '-',
            lokasi: item.roomLocation || '-',
            jumlah: item.quantity,
            kondisi: item.condition,
          }));
          res.json({
            category,
            title: 'Laporan Sarana Prasarana & Perpustakaan',
            schoolName,
            academicYear,
            generatedAt,
            columns: ['No', 'Kode', 'Nama Barang', 'Kategori', 'Lokasi', 'Jumlah', 'Kondisi'],
            rows,
            summary: {
              totalAset: inventory.length,
              totalBuku: books.length,
              pinjamanAktif: loans.filter((l) => l.status === 'DIPINJAM').length,
            },
          });
          return;
        }

        res.status(400).json({ error: 'Kategori laporan tidak dikenali.' });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data pusat laporan.' });
      }
    }
  );

  // =========================================================================
  // KESISWAAN LANJUTAN: PPDB / SPMB, PRESTASI & PEMBINAAN, ALUMNI & KELULUSAN
  // =========================================================================

  app.get(
    '/api/ppdb',
    requireAuth,
    requireStaffPermission('ppdb-spmb'),
    (req, res) => {
      try {
        const academicYear =
          typeof req.query.academicYear === 'string' ? req.query.academicYear : '';
        const status = typeof req.query.status === 'string' ? req.query.status : '';
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        const registrations = studentAffairsStore.listPpdb({
          academicYear,
          status,
          search,
        });
        const rombelSet = new Set<string>(['I A', 'I B', 'II A', 'III A', 'IV A', 'V A', 'VI A']);
        for (const s of studentStore.getActiveRaw()) {
          if (s.rombelSaatIni.trim()) rombelSet.add(s.rombelSaatIni.trim());
        }
        const rombels = Array.from(rombelSet).sort((a, b) =>
          a.localeCompare(b, 'id', { numeric: true })
        );
        res.json({ registrations, rombels });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data PPDB / SPMB.' });
      }
    }
  );

  app.post(
    '/api/ppdb',
    requireAuth,
    requireStaffPermission('ppdb-spmb', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const record = studentAffairsStore.createPpdb(req.body || {});
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof StudentAffairsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan pendaftaran PPDB / SPMB.' });
      }
    }
  );

  app.put(
    '/api/ppdb/:id',
    requireAuth,
    requireStaffPermission('ppdb-spmb', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req, res) => {
      try {
        const record = studentAffairsStore.updatePpdb(req.params.id, req.body || {});
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof StudentAffairsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui data PPDB / SPMB.' });
      }
    }
  );

  app.delete(
    '/api/ppdb/:id',
    requireAuth,
    requireStaffPermission('ppdb-spmb', 'canEditStudents'),
    (req, res) => {
      try {
        const removed = studentAffairsStore.deletePpdb(req.params.id);
        if (!removed) {
          res.status(404).json({ error: 'Data pendaftaran SPMB tidak ditemukan.' });
          return;
        }
        void firestoreBridge.deleteStudentAffair(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus pendaftaran PPDB / SPMB.' });
      }
    }
  );

  app.post(
    '/api/ppdb/:id/enroll',
    requireAuth,
    requireStaffPermission('ppdb-spmb', 'canEditStudents'),
    express.json({ limit: '256kb' }),
    async (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya Operator, Admin Sistem, Kepala Sekolah, atau Tata Usaha yang dapat menerima pendaftar ke Data Induk Siswa.',
          });
          return;
        }
        const actorName =
          req.authUser?.fullName || req.authUser?.username || 'Operator';
        const ppdb = studentAffairsStore.getPpdbById(req.params.id);
        if (!ppdb) {
          res.status(404).json({ error: 'Data pendaftaran SPMB tidak ditemukan.' });
          return;
        }
        if (ppdb.enrolledStudentId) {
          res.status(409).json({ error: 'Calon siswa ini sudah terdaftar di Data Induk Siswa.' });
          return;
        }

        const targetRombel = String(req.body?.targetRombel ?? ppdb.targetRombel ?? 'I A').trim() || 'I A';
        const autoGenerateNipd = req.body?.autoGenerateNipd !== false;
        const result = await nipdValidationStore.withNipdLock(async () => {
          const settings = readSettings();
          const academicYear = ppdb.academicYear || settings.identity.academicYear || '';
          const allStudents = studentStore.getAllRaw();
          const mutations = mutationStore.getSnapshot().items;
          const cleanNisn = String(ppdb.nisn ?? '').trim();
          let assignedNipd = '';

          if (autoGenerateNipd) {
            const prior = cleanNisn
              ? nipdValidationStore.findPriorNipdByNisn(
                  cleanNisn,
                  allStudents,
                  mutations,
                  nipdValidationStore.getSnapshot().ledger
                )
              : null;
            if (prior?.nipd) {
              assignedNipd = prior.nipd;
            } else {
              const yearCode = parseAcademicYearCode(academicYear);
              const classCode = deriveEntryClassCode(targetRombel);
              const next = nipdValidationStore.computeNextSequenceForCombo(
                yearCode,
                classCode,
                allStudents,
                mutations,
                nipdValidationStore.getSnapshot().ledger
              );
              assignedNipd = next.nipd;
            }
          }

          const student = studentStore.createStudent({
            nama: ppdb.fullName,
            nipd: assignedNipd,
            nisn: cleanNisn,
            nik: ppdb.nik,
            jk: ppdb.jk,
            tempatLahir: ppdb.birthPlace,
            tanggalLahir: ppdb.birthDate,
            alamat: ppdb.address,
            hp: ppdb.parentPhone,
            sekolahAsal: ppdb.originSchool,
            rombelSaatIni: targetRombel,
            ayah: {
              nama: ppdb.parentName,
              tahunLahir: '',
              jenjangPendidikan: '',
              pekerjaan: '',
              penghasilan: '',
              nik: '',
            },
            statusMutasi: 'AKTIF',
          });

          if (student.nipd.trim()) {
            nipdValidationStore.registerIssuedNipd({
              nipd: student.nipd,
              studentId: student.id,
              studentName: student.nama,
              nisn: student.nisn,
              entryType: 'SISWA_BARU',
              originSchool: student.sekolahAsal,
              academicYear,
              targetClass: student.rombelSaatIni,
              issuedBy: actorName,
              auditAction: 'GENERATE_NEW',
              auditReason: `Penerimaan SPMB (${ppdb.registrationNumber})`,
            });
          }

          const updatedPpdb = studentAffairsStore.updatePpdb(ppdb.id, {
            status: 'SUDAH_MASUK_DAPODIK',
            targetRombel,
            enrolledStudentId: student.id,
          });
          return { student, record: updatedPpdb };
        });

        firestoreBridge.schedulePush();
        res.status(201).json(result);
      } catch (err) {
        if (
          err instanceof StudentStoreError ||
          err instanceof StudentAffairsStoreError ||
          err instanceof NipdValidationError
        ) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memindahkan pendaftar ke Data Induk Siswa.' });
      }
    }
  );

  app.get(
    '/api/achievements',
    requireAuth,
    requireStaffPermission('prestasi-pembinaan'),
    (req: AuthedRequest, res) => {
      try {
        const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : '';
        const type = typeof req.query.type === 'string' ? req.query.type : '';
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        let records: StudentAchievementRecord[] = studentAffairsStore.listAchievements({
          studentId,
          type,
          search,
        });
        const allStudents = studentStore.getActiveRaw();
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            records = [];
          } else {
            const allowedIds = new Set(
              allStudents
                .filter(
                  (s) => normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(assigned)
                )
                .map((s) => s.id)
            );
            records = records.filter((r) => allowedIds.has(r.studentId));
          }
        }
        res.json({ records });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data prestasi dan pembinaan siswa.' });
      }
    }
  );

  app.post(
    '/api/achievements',
    requireAuth,
    requireStaffPermission('prestasi-pembinaan', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const studentId = String(req.body?.studentId ?? '').trim();
        const student = studentStore.getAllRaw().find((s) => s.id === studentId);
        if (!student) {
          res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
          return;
        }
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned || normalizeClassKey(student.rombelSaatIni) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Anda hanya dapat mencatat prestasi/pembinaan untuk siswa kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        const coachId = String(req.body?.coachTeacherId ?? '').trim();
        const coach = coachId
          ? teacherStore.getAllRaw().find((t) => t.id === coachId)
          : null;
        const record = studentAffairsStore.createAchievement(req.body || {}, {
          studentName: student.nama,
          rombel: student.rombelSaatIni,
          coachTeacherName: coach?.nama || '',
        });
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof StudentAffairsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan catatan prestasi/pembinaan.' });
      }
    }
  );

  app.put(
    '/api/achievements/:id',
    requireAuth,
    requireStaffPermission('prestasi-pembinaan', 'canEditStudents'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const existing = studentAffairsStore
          .listAchievements()
          .find((a) => a.id === req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Catatan prestasi/pembinaan tidak ditemukan.' });
          return;
        }
        const targetStudentId = String(req.body?.studentId ?? existing.studentId).trim();
        const student = studentStore.getAllRaw().find((s) => s.id === targetStudentId);
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (
            !assigned ||
            !student ||
            normalizeClassKey(student.rombelSaatIni) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Anda hanya dapat mengubah data siswa di kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        const coachId =
          req.body?.coachTeacherId !== undefined
            ? String(req.body.coachTeacherId ?? '').trim()
            : existing.coachTeacherId || '';
        const coach = coachId
          ? teacherStore.getAllRaw().find((t) => t.id === coachId)
          : null;
        const record = studentAffairsStore.updateAchievement(req.params.id, req.body || {}, {
          studentName: student?.nama,
          rombel: student?.rombelSaatIni,
          coachTeacherName: coach ? coach.nama : '',
        });
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof StudentAffairsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui catatan prestasi/pembinaan.' });
      }
    }
  );

  app.delete(
    '/api/achievements/:id',
    requireAuth,
    requireStaffPermission('prestasi-pembinaan', 'canEditStudents'),
    (req: AuthedRequest, res) => {
      try {
        const existing = studentAffairsStore
          .listAchievements()
          .find((a) => a.id === req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Catatan prestasi/pembinaan tidak ditemukan.' });
          return;
        }
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          const student = studentStore.getAllRaw().find((s) => s.id === existing.studentId);
          if (
            !assigned ||
            !student ||
            normalizeClassKey(student.rombelSaatIni) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: 'Anda tidak berwenang menghapus catatan di luar kelas Anda.',
            });
            return;
          }
        }
        studentAffairsStore.deleteAchievement(req.params.id);
        void firestoreBridge.deleteStudentAffair(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus catatan prestasi/pembinaan.' });
      }
    }
  );

  app.get(
    '/api/alumni',
    requireAuth,
    requireStaffPermission('alumni-kelulusan'),
    (req, res) => {
      try {
        const graduationYearFilter =
          typeof req.query.graduationYear === 'string'
            ? req.query.graduationYear.trim()
            : '';
        const search =
          typeof req.query.search === 'string'
            ? req.query.search.trim().toLowerCase()
            : '';

        const alumniStudents = studentStore
          .getAllRaw()
          .filter((s) => String(s.statusMutasi).toUpperCase() === 'LULUS');
        const extraMap = new Map(
          studentAffairsStore.listAlumniRecords().map((r) => [r.studentId, r])
        );
        const settings = readSettings();
        const fallbackYear = (settings.identity.academicYear || '2026').slice(-4);

        const joined: AlumniLiveViewItem[] = alumniStudents
          .map((s) => {
            const extra = extraMap.get(s.id);
            const mutDateYear = s.mutationInfo?.date?.slice(0, 4) || '';
            const gradYear = extra?.graduationYear || mutDateYear || fallbackYear;
            return {
              studentId: s.id,
              nama: s.nama,
              nisn: s.nisn,
              nipd: s.nipd,
              jk: s.jk,
              tempatLahir: s.tempatLahir,
              tanggalLahir: s.tanggalLahir,
              lastRombel: extra?.finalRombel || s.rombelSaatIni || 'VI',
              graduationYear: gradYear,
              diplomaNumber: extra?.diplomaNumber || '',
              sklNumber: extra?.sklNumber || '',
              averageScore: extra?.averageScore || '',
              destinationSchool:
                extra?.destinationSchool || s.mutationInfo?.schoolName || '',
              continuationStatus: extra?.continuationStatus || 'LAINNYA',
              phone: extra?.phone || s.hp || '',
              notes: extra?.notes || s.mutationInfo?.reason || '',
              updatedAt: extra?.updatedAt || s.updatedAt,
            };
          })
          .filter((item) => {
            if (graduationYearFilter && graduationYearFilter !== 'ALL') {
              if (item.graduationYear !== graduationYearFilter) return false;
            }
            if (search) {
              const hay = `${item.nama} ${item.nisn} ${item.nipd} ${item.destinationSchool} ${item.diplomaNumber}`.toLowerCase();
              if (!hay.includes(search)) return false;
            }
            return true;
          })
          .sort(
            (a, b) =>
              b.graduationYear.localeCompare(a.graduationYear) ||
              a.nama.localeCompare(b.nama, 'id')
          );

        const years = Array.from(
          new Set(
            alumniStudents.map((s) => {
              const extra = extraMap.get(s.id);
              return extra?.graduationYear || s.mutationInfo?.date?.slice(0, 4) || fallbackYear;
            })
          )
        ).sort((a, b) => b.localeCompare(a));

        res.json({ alumni: joined, years });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data alumni & kelulusan.' });
      }
    }
  );

  app.put(
    '/api/alumni/:studentId',
    requireAuth,
    requireStaffPermission('alumni-kelulusan', 'canEditStudents'),
    express.json({ limit: '256kb' }),
    (req, res) => {
      try {
        const student = studentStore
          .getAllRaw()
          .find((s) => s.id === req.params.studentId);
        if (!student) {
          res.status(404).json({ error: 'Data siswa alumni tidak ditemukan.' });
          return;
        }
        const body = req.body || {};
        const record = studentAffairsStore.upsertAlumniRecord({
          studentId: student.id,
          graduationYear: String(body.graduationYear ?? '2026'),
          finalRombel: String(body.finalRombel ?? student.rombelSaatIni ?? 'VI'),
          diplomaNumber: body.diplomaNumber,
          sklNumber: body.sklNumber,
          averageScore: body.averageScore,
          destinationSchool: body.destinationSchool,
          continuationStatus: body.continuationStatus,
          phone: body.phone,
          notes: body.notes,
        });
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof StudentAffairsStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui catatan tracer alumni.' });
      }
    }
  );

  // =========================================================================
  // GURU & PEMBELAJARAN: PEMBAGIAN TUGAS, PERANGKAT, JADWAL, E-RAPOR
  // =========================================================================

  app.get(
    '/api/academic/assignments',
    requireAuth,
    requireStaffPermission('pembagian-tugas'),
    (req, res) => {
      try {
        const assignments = academicStore.listTeachingAssignments({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : '',
          rombel: typeof req.query.rombel === 'string' ? req.query.rombel : '',
        });
        res.json({ assignments });
      } catch {
        res.status(500).json({ error: 'Gagal memuat pembagian tugas mengajar.' });
      }
    }
  );

  app.post(
    '/api/academic/assignments',
    requireAuth,
    requireStaffPermission('pembagian-tugas', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya Kepala Sekolah, Operator, Admin Sistem, atau Tata Usaha yang dapat mengatur pembagian tugas mengajar.',
          });
          return;
        }
        const teacherId = String(req.body?.teacherId ?? '').trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === teacherId);
        if (!teacher) {
          res.status(404).json({ error: 'Data guru / PTK tidak ditemukan.' });
          return;
        }
        const record = academicStore.createTeachingAssignment(req.body || {}, {
          name: teacher.nama,
          nip: teacher.nip || '',
        });
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan pembagian tugas mengajar.' });
      }
    }
  );

  app.put(
    '/api/academic/assignments/:id',
    requireAuth,
    requireStaffPermission('pembagian-tugas', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya pimpinan/operator sekolah yang dapat mengubah pembagian tugas mengajar.',
          });
          return;
        }
        const teacherId = String(req.body?.teacherId ?? '').trim();
        const teacher = teacherId
          ? teacherStore.getAllRaw().find((t) => t.id === teacherId)
          : null;
        const record = academicStore.updateTeachingAssignment(
          req.params.id,
          req.body || {},
          teacher ? { name: teacher.nama, nip: teacher.nip || '' } : undefined
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui pembagian tugas.' });
      }
    }
  );

  app.delete(
    '/api/academic/assignments/:id',
    requireAuth,
    requireStaffPermission('pembagian-tugas', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya pimpinan/operator sekolah yang dapat menghapus pembagian tugas.',
          });
          return;
        }
        const removed = academicStore.deleteTeachingAssignment(req.params.id);
        if (!removed) {
          res.status(404).json({ error: 'Data pembagian tugas tidak ditemukan.' });
          return;
        }
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus pembagian tugas.' });
      }
    }
  );

  app.get(
    '/api/academic/materials',
    requireAuth,
    requireStaffPermission('perangkat-pembelajaran'),
    (req, res) => {
      try {
        const materials = academicStore.listLearningMaterials({
          type: typeof req.query.type === 'string' ? req.query.type : '',
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : '',
        });
        res.json({ materials });
      } catch {
        res.status(500).json({ error: 'Gagal memuat perangkat pembelajaran.' });
      }
    }
  );

  app.post(
    '/api/academic/materials',
    requireAuth,
    requireStaffPermission('perangkat-pembelajaran', 'canEditAcademic'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = { ...(req.body || {}) };
        const teachers = teacherStore.getAllRaw();
        if (user.role === 'GURU') {
          body.teacherId = user.teacherRecordId || user.id;
        }
        const matchedTeacher = teachers.find((t) => t.id === body.teacherId);
        const teacherName =
          matchedTeacher?.nama || user.fullName || user.username || 'Guru';
        const canApprove = hasStaffCapability(user.role, 'canApproveDocuments');
        if (!canApprove && body.approvalStatus === 'DISETUJUI') {
          body.approvalStatus = 'DIAJUKAN';
        }
        const record = academicStore.createLearningMaterial(body, teacherName);
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan perangkat pembelajaran.' });
      }
    }
  );

  app.put(
    '/api/academic/materials/:id',
    requireAuth,
    requireStaffPermission('perangkat-pembelajaran', 'canEditAcademic'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getLearningMaterialById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Perangkat pembelajaran tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat mengubah perangkat pembelajaran yang Anda buat.',
            });
            return;
          }
        }
        const targetTeacherId = String(req.body?.teacherId ?? existing.teacherId).trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === targetTeacherId);
        const record = academicStore.updateLearningMaterial(
          req.params.id,
          req.body || {},
          {
            teacherName: teacher?.nama,
            approverName: user.fullName || user.username,
            canApprove: hasStaffCapability(user.role, 'canApproveDocuments'),
          }
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui perangkat pembelajaran.' });
      }
    }
  );

  app.delete(
    '/api/academic/materials/:id',
    requireAuth,
    requireStaffPermission('perangkat-pembelajaran', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getLearningMaterialById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Perangkat pembelajaran tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menghapus perangkat pembelajaran milik sendiri.',
            });
            return;
          }
        }
        academicStore.deleteLearningMaterial(req.params.id);
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus perangkat pembelajaran.' });
      }
    }
  );

  app.get(
    '/api/academic/schedules',
    requireAuth,
    requireStaffPermission('jadwal-pelajaran'),
    (req, res) => {
      try {
        const schedules = academicStore.listSchedules({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          rombel: typeof req.query.rombel === 'string' ? req.query.rombel : '',
          teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : '',
        });
        res.json({ schedules });
      } catch {
        res.status(500).json({ error: 'Gagal memuat jadwal pelajaran.' });
      }
    }
  );

  app.post(
    '/api/academic/schedules',
    requireAuth,
    requireStaffPermission('jadwal-pelajaran', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya Operator, Admin Sistem, Kepala Sekolah, atau Tata Usaha yang dapat mengatur jadwal pelajaran sekolah.',
          });
          return;
        }
        const teacherId = String(req.body?.teacherId ?? '').trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === teacherId);
        const record = academicStore.createSchedule(
          req.body || {},
          teacher?.nama || 'Guru'
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan jadwal pelajaran.' });
      }
    }
  );

  app.put(
    '/api/academic/schedules/:id',
    requireAuth,
    requireStaffPermission('jadwal-pelajaran', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya pimpinan/operator sekolah yang dapat mengubah jadwal pelajaran.',
          });
          return;
        }
        const teacherId = String(req.body?.teacherId ?? '').trim();
        const teacher = teacherId
          ? teacherStore.getAllRaw().find((t) => t.id === teacherId)
          : null;
        const record = academicStore.updateSchedule(
          req.params.id,
          req.body || {},
          teacher?.nama
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui jadwal pelajaran.' });
      }
    }
  );

  app.delete(
    '/api/academic/schedules/:id',
    requireAuth,
    requireStaffPermission('jadwal-pelajaran', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        if (!isSchoolWideManagerRole(req.authUser!.role)) {
          res.status(403).json({
            error: 'Hanya pimpinan/operator sekolah yang dapat menghapus jadwal pelajaran.',
          });
          return;
        }
        const removed = academicStore.deleteSchedule(req.params.id);
        if (!removed) {
          res.status(404).json({ error: 'Jadwal pelajaran tidak ditemukan.' });
          return;
        }
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus jadwal pelajaran.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    (req: AuthedRequest, res) => {
      try {
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear.trim()
            : settings.identity.academicYear || '2026/2027';
        const semester =
          req.query.semester === 'Genap'
            ? 'Genap'
            : req.query.semester === 'Ganjil'
              ? 'Ganjil'
              : settings.identity.semester === 'Genap'
                ? 'Genap'
                : 'Ganjil';

        const activeStudents = buildDeduplicatedStudentPool(
          studentStore.getActiveRaw()
        ).map(({ student }) => student);
        const allRombels = Array.from(
          new Set(
            activeStudents.map((s) => s.rombelSaatIni.trim()).filter(Boolean)
          )
        ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));

        let targetRombel =
          typeof req.query.rombel === 'string' ? req.query.rombel.trim() : '';
        const wantAll =
          targetRombel.toUpperCase() === 'ALL' ||
          targetRombel.toUpperCase() === 'SEMUA';

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (
            targetRombel &&
            !wantAll &&
            normalizeClassKey(targetRombel) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Akses ditolak. Anda hanya dapat membuka leger nilai kelas ${assigned}.`,
            });
            return;
          }
          targetRombel = assigned;
        } else if (wantAll || !targetRombel) {
          targetRombel = 'ALL';
        }

        const studentsInScope = activeStudents
          .filter(
            (s) =>
              targetRombel === 'ALL' ||
              normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(targetRombel)
          )
          .sort(
            (a, b) =>
              a.rombelSaatIni.localeCompare(b.rombelSaatIni, 'id', { numeric: true }) ||
              a.nama.localeCompare(b.nama, 'id')
          );

        const allEkskuls = extracurricularStore.getAllRaw();
        const reconciled = academicStore.reconcileUnlinkedRaporEntries(activeStudents);
        if (reconciled.relinkedCount > 0) {
          firestoreBridge.schedulePush();
        }
        const periodEntries = academicStore.listRaporEntries({ academicYear, semester });
        const raporMap = new Map(periodEntries.map((r) => [r.studentId, r]));

        const rows: StudentRaporLiveRow[] = studentsInScope.map((s) => {
          const att = attendanceStore.getStudentAttendanceSummary(s.id, allEkskuls);
          const rapor = raporMap.get(s.id) || null;
          return {
            studentId: s.id,
            studentName: s.nama,
            nisn: s.nisn,
            nipd: s.nipd,
            jk: s.jk,
            rombel: s.rombelSaatIni,
            isUnmatched: false,
            validationStatus: rapor?.validationStatus || 'VALID',
            validationMessage: rapor?.validationMessage,
            attendanceSummary: {
              hadir: att.totals.H,
              sakit: att.totals.S,
              izin: att.totals.I,
              alpa: att.totals.A,
            },
            extracurriculars: att.extracurriculars.map((e) => ({
              name: e.name,
              category: e.category,
              presentCount: e.H,
            })),
            rapor,
          };
        });

        // Include unmatched (INVALID) entries that don't exist in DB yet so grades remain visible & operator is prompted to update DB
        const activeIdSet = new Set(activeStudents.map((s) => s.id));
        for (const entry of periodEntries) {
          if (!isUnlinkedStudentId(entry.studentId) && activeIdSet.has(entry.studentId)) {
            continue;
          }
          if (entry.validationStatus !== 'INVALID' && !isUnlinkedStudentId(entry.studentId)) {
            continue;
          }
          const entryRombel = entry.unmatchedStudent?.rombel || entry.rombel || '';
          if (
            targetRombel !== 'ALL' &&
            normalizeClassKey(entryRombel) !== normalizeClassKey(targetRombel)
          ) {
            continue;
          }
          const nama = entry.unmatchedStudent?.namaSiswa || 'Siswa Tidak Dikenal';
          rows.push({
            studentId: entry.studentId,
            studentName: nama,
            nisn: entry.unmatchedStudent?.nisn || '',
            nipd: entry.unmatchedStudent?.nis || '',
            jk: '',
            rombel: entryRombel,
            isUnmatched: true,
            validationStatus: 'INVALID',
            validationMessage:
              entry.validationMessage ||
              `Nama ${nama} tidak ada dalam database, silahkan update database`,
            attendanceSummary: {
              hadir: 0,
              sakit: entry.attendanceSnapshot?.sakit ?? 0,
              izin: entry.attendanceSnapshot?.izin ?? 0,
              alpa: entry.attendanceSnapshot?.alpa ?? 0,
            },
            extracurriculars: [],
            rapor: entry,
          });
        }

        rows.sort(
          (a, b) =>
            (a.rombel || '').localeCompare(b.rombel || '', 'id', { numeric: true }) ||
            a.studentName.localeCompare(b.studentName, 'id')
        );

        const classesWithData = new Set<string>();
        let withRapor = 0;
        let invalidCount = 0;
        for (const r of rows) {
          if (r.validationStatus === 'INVALID' || r.isUnmatched) {
            invalidCount++;
          }
          if (r.rapor && (r.rapor.subjects.length > 0 || (r.rapor.extracurricularScores?.length || 0) > 0)) {
            withRapor++;
            if (r.rombel) classesWithData.add(r.rombel);
          }
        }

        res.json({
          rows,
          rombels: req.authUser!.role === 'GURU' ? [targetRombel] : allRombels,
          selectedRombel: targetRombel,
          academicYear,
          semester,
          availableAcademicYears: academicStore.listAvailableAcademicYears(
            settings.identity.academicYear || academicYear
          ),
          summary: {
            totalStudents: rows.length,
            withRapor,
            withoutRapor: Math.max(0, rows.length - withRapor),
            invalidCount,
            classesWithData: classesWithData.size,
            totalClasses: req.authUser!.role === 'GURU' ? 1 : allRombels.length,
          },
        });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data leger nilai rapor.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/leger-export',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    async (req: AuthedRequest, res) => {
      try {
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear.trim()
            : settings.identity.academicYear || '2026/2027';
        const semester: 'Ganjil' | 'Genap' =
          req.query.semester === 'Genap'
            ? 'Genap'
            : req.query.semester === 'Ganjil'
              ? 'Ganjil'
              : settings.identity.semester === 'Genap'
                ? 'Genap'
                : 'Ganjil';

        const activeStudents = buildDeduplicatedStudentPool(
          studentStore.getActiveRaw()
        ).map(({ student }) => student);

        let targetRombel =
          typeof req.query.rombel === 'string' ? req.query.rombel.trim() : 'ALL';
        const wantAll =
          targetRombel.toUpperCase() === 'ALL' ||
          targetRombel.toUpperCase() === 'SEMUA' ||
          !targetRombel;

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          targetRombel = assigned;
        } else if (wantAll) {
          targetRombel = 'ALL';
        }

        const studentsInScope = activeStudents
          .filter(
            (s) =>
              targetRombel === 'ALL' ||
              normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(targetRombel)
          )
          .sort(
            (a, b) =>
              a.rombelSaatIni.localeCompare(b.rombelSaatIni, 'id', { numeric: true }) ||
              a.nama.localeCompare(b.nama, 'id')
          );

        const allEkskuls = extracurricularStore.getAllRaw();
        const periodEntriesExp = academicStore.listRaporEntries({ academicYear, semester });
        const raporMap = new Map(periodEntriesExp.map((r) => [r.studentId, r]));

        const groupMap = new Map<
          string,
          Array<{
            studentName: string;
            nisn: string;
            nipd: string;
            rombel: string;
            rapor: ReturnType<typeof academicStore.listRaporEntries>[number] | null;
            attendanceSummary: { sakit: number; izin: number; alpa: number };
          }>
        >();
        for (const s of studentsInScope) {
          const key = s.rombelSaatIni.trim() || 'Tanpa Kelas';
          const att = attendanceStore.getStudentAttendanceSummary(s.id, allEkskuls);
          const list = groupMap.get(key) || [];
          list.push({
            studentName: s.nama,
            nisn: s.nisn,
            nipd: s.nipd,
            rombel: key,
            rapor: raporMap.get(s.id) || null,
            attendanceSummary: {
              sakit: att.totals.S,
              izin: att.totals.I,
              alpa: att.totals.A,
            },
          });
          groupMap.set(key, list);
        }
        // Append unmatched/INVALID rows to exported workbook too
        for (const entry of periodEntriesExp) {
          if (!isUnlinkedStudentId(entry.studentId)) continue;
          const entryRombel = (entry.unmatchedStudent?.rombel || entry.rombel || 'Tanpa Kelas').trim();
          if (
            targetRombel !== 'ALL' &&
            normalizeClassKey(entryRombel) !== normalizeClassKey(targetRombel)
          ) {
            continue;
          }
          const nama = entry.unmatchedStudent?.namaSiswa || 'Siswa Tidak Dikenal';
          const list = groupMap.get(entryRombel) || [];
          list.push({
            studentName: `${nama} [INVALID - UPDATE DB]`,
            nisn: entry.unmatchedStudent?.nisn || '',
            nipd: entry.unmatchedStudent?.nis || '',
            rombel: entryRombel,
            rapor: entry,
            attendanceSummary: {
              sakit: entry.attendanceSnapshot?.sakit ?? 0,
              izin: entry.attendanceSnapshot?.izin ?? 0,
              alpa: entry.attendanceSnapshot?.alpa ?? 0,
            },
          });
          groupMap.set(entryRombel, list);
        }

        const groups = Array.from(groupMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true }))
          .map(([rombel, rows]) => ({ rombel, rows }));

        const buf = await buildLegerExportWorkbook({
          schoolName: settings.identity.schoolName || 'SD NEGERI',
          academicYear,
          semester,
          rombelLabel: targetRombel === 'ALL' ? 'SEMUA KELAS' : targetRombel,
          config: academicStore.getLegerConfig(),
          groups,
        });

        const safeRombel = (targetRombel === 'ALL' ? 'Semua_Kelas' : targetRombel).replace(
          /[^a-zA-Z0-9_-]+/g,
          '_'
        );
        const safeAy = academicYear.replace(/[^a-zA-Z0-9]+/g, '-');
        const fileName = `Leger_Nilai_${safeRombel}_${safeAy}_${semester}.xlsx`;

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.send(buf);
      } catch {
        res.status(500).json({ error: 'Gagal mengekspor Excel Leger Nilai.' });
      }
    }
  );

  app.delete(
    '/api/academic/rapor',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear.trim()
            : settings.identity.academicYear || '2026/2027';
        const semester: 'Ganjil' | 'Genap' =
          req.query.semester === 'Genap' ? 'Genap' : 'Ganjil';
        let rombel =
          typeof req.query.rombel === 'string' && req.query.rombel.trim()
            ? req.query.rombel.trim()
            : 'ALL';
        const includeHistory = req.query.includeHistory !== '0';

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (rombel.toUpperCase() === 'ALL' || normalizeClassKey(rombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Anda hanya dapat menghapus leger kelas ${assigned}.`,
            });
            return;
          }
          rombel = assigned;
        }

        const result = academicStore.deleteRaporEntriesBulk({
          academicYear,
          semester,
          rombel,
          includeHistory,
        });

        const actorName = req.authUser?.fullName || req.authUser?.username || 'Operator';
        attendanceStore.appendAuditLog({
          actorName,
          actorRole: req.authUser?.role === 'GURU' ? 'GURU' : 'OPERATOR',
          targetType: 'CLASS',
          targetId: rombel,
          targetName: rombel.toUpperCase() === 'ALL' ? 'SEMUA KELAS' : rombel,
          date: new Date().toISOString().slice(0, 10),
          action: 'HAPUS_LEGER_RAPOR',
          details: `Hapus leger ${rombel.toUpperCase() === 'ALL' ? 'SEMUA KELAS' : `Kelas ${rombel}`} (${academicYear} ${semester}): ${result.deletedEntriesCount} nilai siswa dihapus, ${result.deletedHistoryCount} riwayat import dihapus.`,
          affectedCount: result.deletedEntriesCount,
        });

        firestoreBridge.schedulePush();
        res.json({
          ok: true,
          ...result,
        });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus data leger nilai.' });
      }
    }
  );

  app.put(
    '/api/academic/rapor/:studentId',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const paramId = req.params.studentId;
        const isUnlinked = isUnlinkedStudentId(paramId);
        const student = isUnlinked
          ? null
          : studentStore.getAllRaw().find((s) => s.id === paramId);
        if (!isUnlinked && !student) {
          res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
          return;
        }
        const settings = readSettings();
        const body = req.body || {};
        const effectiveRombel = String(
          body.rombel ?? student?.rombelSaatIni ?? ''
        );
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (
            !assigned ||
            normalizeClassKey(student?.rombelSaatIni || effectiveRombel) !==
              normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Anda hanya dapat mengisi nilai rapor siswa kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        const record = academicStore.upsertRaporEntry({
          studentId: isUnlinked ? paramId : student!.id,
          academicYear: String(
            body.academicYear ?? settings.identity.academicYear ?? '2026/2027'
          ),
          semester:
            body.semester === 'Genap'
              ? 'Genap'
              : body.semester === 'Ganjil'
                ? 'Ganjil'
                : settings.identity.semester === 'Genap'
                  ? 'Genap'
                  : 'Ganjil',
          rombel: effectiveRombel,
          subjects: Array.isArray(body.subjects) ? body.subjects : [],
          attendanceSnapshot:
            body.attendanceSnapshot && typeof body.attendanceSnapshot === 'object'
              ? body.attendanceSnapshot
              : undefined,
          extracurricularScores: Array.isArray(body.extracurricularScores)
            ? body.extracurricularScores
            : undefined,
          kokurikulerNote: body.kokurikulerNote,
          homeroomNote: body.homeroomNote,
          promotionStatus: body.promotionStatus,
          updatedBy: req.authUser?.fullName || req.authUser?.username || 'Wali Kelas',
        });
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan data nilai rapor siswa.' });
      }
    }
  );

  app.delete(
    '/api/academic/rapor/:studentId',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const paramId = req.params.studentId;
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear.trim()
            : settings.identity.academicYear || '2026/2027';
        const semester: 'Ganjil' | 'Genap' =
          req.query.semester === 'Genap' ? 'Genap' : 'Ganjil';
        const ok = academicStore.deleteRaporEntry({
          studentId: paramId,
          academicYear,
          semester,
        });
        if (!ok) {
          res.status(404).json({ error: 'Data leger siswa tidak ditemukan.' });
          return;
        }
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus data leger siswa.' });
      }
    }
  );

  // --- Import Nilai Rapor / Leger Rapor Siswa ---
  app.get(
    '/api/academic/rapor/student/:studentId',
    requireAuth,
    requireStaffPermission('siswa'),
    (req: AuthedRequest, res) => {
      try {
        const studentId = String(req.params.studentId || '').trim();
        const student = studentStore.getAllRaw().find((s) => s.id === studentId);
        if (!student) {
          res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
          return;
        }
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (
            !assigned ||
            normalizeClassKey(student.rombelSaatIni) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Anda hanya dapat melihat nilai rapor siswa kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        const entries = academicStore
          .listRaporEntries({ studentId: student.id })
          .sort(
            (a, b) =>
              b.academicYear.localeCompare(a.academicYear) ||
              (b.semester === 'Genap' ? 1 : -1) - (a.semester === 'Genap' ? 1 : -1)
          );
        res.json({ entries, config: academicStore.getLegerConfig() });
      } catch {
        res.status(500).json({ error: 'Gagal memuat nilai rapor siswa.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/leger-config',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    (_req, res) => {
      try {
        res.json({ config: academicStore.getLegerConfig() });
      } catch {
        res.status(500).json({ error: 'Gagal memuat pengaturan mata pelajaran leger.' });
      }
    }
  );

  app.put(
    '/api/academic/rapor/leger-config',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    express.json({ limit: '500kb' }),
    (req: AuthedRequest, res) => {
      try {
        const actor = req.authUser?.fullName || req.authUser?.username || 'Operator';
        const config = academicStore.saveLegerConfig(req.body || {}, actor);
        attendanceStore.appendAuditLog({
          actorName: actor,
          actorRole: req.authUser?.role === 'GURU' ? 'GURU' : 'OPERATOR',
          targetType: 'CLASS',
          targetId: 'LEGER_CONFIG',
          targetName: 'Pengaturan Leger Rapor',
          date: new Date().toISOString().slice(0, 10),
          action: 'UPDATE_LEGER_CONFIG',
          details: `Memperbarui konfigurasi leger (${config.subjects.length} mapel, ${config.extracurriculars.length} ekskul, rentang ${config.minScore}-${config.maxScore}).`,
          affectedCount: config.subjects.length + config.extracurriculars.length,
        });
        firestoreBridge.schedulePush();
        res.json({ config });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan pengaturan mata pelajaran leger.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/import/template',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    async (req: AuthedRequest, res) => {
      try {
        const settings = readSettings();
        const academicYear =
          typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
            ? req.query.academicYear.trim().slice(0, 40)
            : settings.identity.academicYear || '2026/2027';
        const semester =
          req.query.semester === 'Genap'
            ? 'Genap'
            : req.query.semester === 'Ganjil'
              ? 'Ganjil'
              : settings.identity.semester === 'Genap'
                ? 'Genap'
                : 'Ganjil';
        let rombel = typeof req.query.rombel === 'string' ? req.query.rombel.trim().slice(0, 80) : '';
        const includeExamples = req.query.examples !== '0' && req.query.examples !== 'false';

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (assigned) rombel = assigned;
        }

        const sampleStudents = includeExamples && rombel
          ? buildDeduplicatedStudentPool(studentStore.getActiveRaw())
              .map(({ student }) => student)
              .filter(
                (s) => normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(rombel)
              )
              .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
              .slice(0, 2)
              .map((s) => ({ nama: s.nama, nisn: s.nisn, nipd: s.nipd }))
          : [];

        const buf = await buildLegerTemplateWorkbook({
          schoolName: settings.identity.schoolName || 'SD NEGERI',
          rombel: rombel || 'VI B',
          academicYear,
          semester,
          config: academicStore.getLegerConfig(),
          includeExamples,
          sampleStudents,
        });

        const safeRombel = (rombel || 'Semua-Kelas').replace(/[^a-zA-Z0-9_-]+/g, '_');
        const safeAy = academicYear.replace(/[^a-zA-Z0-9]+/g, '-');
        const kind = includeExamples ? 'Contoh' : 'Kosong';
        const fileName = `Template_Leger_Rapor_${safeRombel}_${safeAy}_${semester}_${kind}.xlsx`;

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.send(buf);
      } catch {
        res.status(500).json({ error: 'Gagal membuat template Excel Leger Nilai Rapor.' });
      }
    }
  );

  app.post(
    '/api/academic/rapor/import/preview',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    express.json({ limit: '16mb' }),
    async (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const fileName = String(body.fileName || '').trim().slice(0, 180);
        const fileBase64 = String(body.fileBase64 || '').trim();
        if (!fileName || !fileBase64) {
          res.status(400).json({ error: 'File Excel (.xlsx, .xls, atau .csv) wajib diunggah.' });
          return;
        }
        const ext = fileName.toLowerCase().split('.').pop() || '';
        if (!['xlsx', 'xls', 'csv'].includes(ext)) {
          res.status(400).json({
            error: 'Format file tidak didukung. Gunakan file .xlsx, .xls, atau .csv.',
          });
          return;
        }
        const cleanBase64 = fileBase64.includes(',')
          ? fileBase64.slice(fileBase64.indexOf(',') + 1)
          : fileBase64;
        const buffer = Buffer.from(cleanBase64, 'base64');
        if (!buffer.length || buffer.length > 10 * 1024 * 1024) {
          res.status(400).json({
            error: 'Ukuran file tidak valid (maksimal 10 MB).',
          });
          return;
        }

        const settings = readSettings();
        const config = academicStore.getLegerConfig();
        const extraKnownEkskulNames = extracurricularStore
          .getAllRaw()
          .map((a) => a.name)
          .filter(Boolean);
        const parsed = await parseLegerSpreadsheetBuffer({
          buffer,
          fileName,
          config,
          extraKnownEkskulNames,
        });

        const academicYear =
          typeof body.academicYear === 'string' && body.academicYear.trim()
            ? body.academicYear.trim().slice(0, 40)
            : parsed.detectedAcademicYear || settings.identity.academicYear || '2026/2027';
        const semester: 'Ganjil' | 'Genap' =
          body.semester === 'Genap'
            ? 'Genap'
            : body.semester === 'Ganjil'
              ? 'Ganjil'
              : parsed.detectedSemester === 'Genap'
                ? 'Genap'
                : settings.identity.semester === 'Genap'
                  ? 'Genap'
                  : 'Ganjil';
        let rombel =
          typeof body.rombel === 'string' ? body.rombel.trim().slice(0, 80) : '';

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (rombel && normalizeClassKey(rombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Akses ditolak. Anda hanya dapat mengimpor nilai kelas ${assigned}.`,
            });
            return;
          }
          rombel = assigned;
        }

        const activeStudents = buildDeduplicatedStudentPool(
          studentStore.getActiveRaw()
        ).map(({ student }) => student);
        const existingEntries = academicStore.listRaporEntries({
          academicYear,
          semester,
        });

        const previewEkskulColumns =
          parsed.hasEkskulBanner || parsed.detectedEkskulColumns.length > 0
            ? parsed.detectedEkskulColumns
            : config.extracurriculars.filter((e) => e.enabled);

        const validated = validateAndMatchLegerRows({
          parsedRows: parsed.rows,
          students: activeStudents,
          existingRaporEntries: existingEntries,
          targetAcademicYear: academicYear,
          targetSemester: semester,
          targetRombel: rombel,
          config,
          ekskulColumns: previewEkskulColumns,
        });

        res.json({
          fileName,
          detectedTitle: parsed.detectedTitle,
          detectedSchool: parsed.detectedSchool,
          detectedRombel: parsed.detectedRombel,
          detectedAcademicYear: parsed.detectedAcademicYear,
          detectedSemester: parsed.detectedSemester,
          sheetName: parsed.sheetName,
          headerRowCount: parsed.headerRowCount,
          unmappedColumns: parsed.unmappedColumns,
          subjectColumns: config.subjects.filter((s) => s.enabled),
          ekskulColumns: previewEkskulColumns,
          newEkskulColumns: parsed.newEkskulColumns,
          rows: validated.rows,
          summary: validated.summary,
          warnings: parsed.warnings,
        });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? `Gagal membaca file Excel: ${err.message}`
              : 'Gagal membaca file Excel. Pastikan format file benar.',
        });
      }
    }
  );

  app.post(
    '/api/academic/rapor/import/commit',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    express.json({ limit: '10mb' }),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const rawRows = Array.isArray(body.rows) ? body.rows : [];
        if (rawRows.length === 0) {
          res.status(400).json({ error: 'Tidak ada baris nilai yang dikirim untuk diimpor.' });
          return;
        }
        const settings = readSettings();
        const config = academicStore.getLegerConfig();
        const academicYear =
          typeof body.academicYear === 'string' && body.academicYear.trim()
            ? body.academicYear.trim().slice(0, 40)
            : settings.identity.academicYear || '2026/2027';
        const semester: 'Ganjil' | 'Genap' =
          body.semester === 'Genap' ? 'Genap' : 'Ganjil';
        let rombel =
          typeof body.rombel === 'string' ? body.rombel.trim().slice(0, 80) : '';
        const conflictMode =
          body.conflictMode === 'UPDATE_EXISTING' || body.conflictMode === 'SKIP_EXISTING'
            ? body.conflictMode
            : 'ADD_NEW';

        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (!assigned) {
            res.status(403).json({
              error: 'Anda belum ditugaskan sebagai Wali Kelas untuk rombel manapun.',
            });
            return;
          }
          if (rombel && normalizeClassKey(rombel) !== normalizeClassKey(assigned)) {
            res.status(403).json({
              error: `Akses ditolak. Anda hanya dapat mengimpor nilai kelas ${assigned}.`,
            });
            return;
          }
          rombel = assigned;
        }

        const activeStudents = buildDeduplicatedStudentPool(
          studentStore.getActiveRaw()
        ).map(({ student }) => student);
        const existingEntries = academicStore.listRaporEntries({
          academicYear,
          semester,
        });

        // Re-validate authoritatively on the server before committing!
        const parsedLike = rawRows.map((r: Record<string, unknown>, idx: number) => {
          const rawScores: Record<string, string> = {};
          const scoresObj =
            r.scores && typeof r.scores === 'object'
              ? (r.scores as Record<string, unknown>)
              : {};
          for (const [k, v] of Object.entries(scoresObj)) {
            rawScores[k] = v === null || v === undefined ? '' : String(v);
          }
          const attObj =
            r.attendance && typeof r.attendance === 'object'
              ? (r.attendance as Record<string, unknown>)
              : {};
          const rawEkskuls: Record<string, string> = {};
          const eksObj =
            r.extracurriculars && typeof r.extracurriculars === 'object'
              ? (r.extracurriculars as Record<string, unknown>)
              : {};
          for (const [k, v] of Object.entries(eksObj)) {
            rawEkskuls[k] = v === null || v === undefined ? '' : String(v);
          }
          return {
            rowIndex: Number(r.rowIndex) || idx + 1,
            excelRowNumber: Number(r.excelRowNumber) || idx + 1,
            namaSiswa: String(r.namaSiswa ?? '').trim(),
            nisn: String(r.nisn ?? '').trim(),
            nis: String(r.nis ?? '').trim(),
            rawScores,
            rawAttendance: {
              sakit: attObj.sakit === null || attObj.sakit === undefined ? '' : String(attObj.sakit),
              izin: attObj.izin === null || attObj.izin === undefined ? '' : String(attObj.izin),
              alpa: attObj.alpa === null || attObj.alpa === undefined ? '' : String(attObj.alpa),
            },
            rawEkskuls,
          };
        });

        // Auto-register any NEW extracurricular columns detected in the imported Excel into legerConfig
        const incomingEkskulCols = Array.isArray(body.ekskulColumns)
          ? (body.ekskulColumns as Array<Record<string, unknown>>)
              .map((e) => ({
                key: String(e?.key || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').slice(0, 48),
                label: String(e?.label || '').trim().slice(0, 80),
                enabled: true,
              }))
              .filter((e) => Boolean(e.key && e.label))
          : [];

        let effectiveConfig = config;
        const addedEkskuls: string[] = [];
        if (incomingEkskulCols.length > 0) {
          const nextEkskuls = effectiveConfig.extracurriculars.map((e) => ({ ...e }));
          let changed = false;
          for (const col of incomingEkskulCols) {
            const idx = nextEkskuls.findIndex(
              (e) =>
                e.key.toUpperCase() === col.key ||
                e.label.trim().toLowerCase() === col.label.trim().toLowerCase()
            );
            if (idx === -1) {
              nextEkskuls.push({
                key: col.key,
                label: col.label,
                enabled: true,
              });
              addedEkskuls.push(col.label);
              changed = true;
            }
          }
          if (changed) {
            const cfgActorName = req.authUser?.fullName || req.authUser?.username || 'Operator';
            effectiveConfig = academicStore.saveLegerConfig(
              {
                ...effectiveConfig,
                extracurriculars: nextEkskuls,
              },
              cfgActorName
            );
          }
        }

        const commitEkskulColumns =
          incomingEkskulCols.length > 0
            ? incomingEkskulCols
            : effectiveConfig.extracurriculars.filter((e) => e.enabled);

        const revalidated = validateAndMatchLegerRows({
          parsedRows: parsedLike,
          students: activeStudents,
          existingRaporEntries: existingEntries,
          targetAcademicYear: academicYear,
          targetSemester: semester,
          targetRombel: rombel,
          config: effectiveConfig,
          ekskulColumns: commitEkskulColumns,
        });

        const guruAssigned =
          req.authUser!.role === 'GURU'
            ? classAssignment.getEffectiveAssignedClassForAccount(req.authUser!)
            : null;

        const commitItems = revalidated.rows.map((row) => {
          const fatalErrors = row.issues.filter((i) => i.severity === 'ERROR');
          let errorReason = fatalErrors.length > 0 ? fatalErrors.map((e) => e.message).join(' | ') : undefined;
          if (
            !errorReason &&
            guruAssigned &&
            row.matchedStudentRombel &&
            normalizeClassKey(row.matchedStudentRombel) !== normalizeClassKey(guruAssigned)
          ) {
            errorReason = `Siswa berada di kelas ${row.matchedStudentRombel}, bukan kelas binaan ${guruAssigned}.`;
          }
          return {
            rowIndex: row.rowIndex,
            excelRowNumber: row.excelRowNumber,
            studentId: row.matchedStudentId,
            namaSiswa: row.matchedStudentName || row.namaSiswa,
            nisn: row.matchedStudentNisn || row.nisn,
            nis: row.matchedStudentNipd || row.nis,
            rombel: row.matchedStudentRombel || rombel,
            scores: row.scores,
            attendance: row.attendance,
            extracurriculars: row.extracurriculars,
            errorReason,
          };
        });

        const actorName = req.authUser?.fullName || req.authUser?.username || 'Operator';
        const actorUsername = req.authUser?.username || 'operator';

        const batch = academicStore.commitRaporImportBatch({
          fileName: String(body.fileName || 'leger-nilai.xlsx').slice(0, 180),
          academicYear,
          semester,
          rombel: rombel || 'Multi-Kelas',
          conflictMode,
          actorName,
          actorUsername,
          items: commitItems,
        });

        attendanceStore.appendAuditLog({
          actorName,
          actorRole: req.authUser?.role === 'GURU' ? 'GURU' : 'OPERATOR',
          targetType: 'CLASS',
          targetId: batch.id,
          targetName: batch.rombel,
          date: new Date().toISOString().slice(0, 10),
          action: 'IMPORT_NILAI_RAPOR',
          details: `Import Leger "${batch.fileName}" (${academicYear} ${semester}, mode ${conflictMode}): ${batch.addedCount} ditambah, ${batch.updatedCount} diperbarui, ${batch.skippedCount} dilewati, ${batch.failedCount} gagal.`,
          affectedCount: batch.successCount,
        });

        firestoreBridge.schedulePush();

        res.json({
          batch,
          config: effectiveConfig,
          addedEkskuls,
          message: `Import selesai: ${batch.addedCount} ditambah, ${batch.updatedCount} diperbarui, ${batch.skippedCount} dilewati, ${batch.failedCount} gagal.${
            addedEkskuls.length > 0
              ? ` Ekstrakurikuler baru ditambahkan otomatis: ${addedEkskuls.join(', ')}.`
              : ''
          }`,
        });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan hasil import nilai rapor.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/import/history',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    (req: AuthedRequest, res) => {
      try {
        const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
        const semester = typeof req.query.semester === 'string' ? req.query.semester.trim() : '';
        let rombel = typeof req.query.rombel === 'string' ? req.query.rombel.trim() : '';
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (assigned) rombel = assigned;
        }
        // Return lightweight list (omit full previousSnapshots to keep payload fast)
        const history = academicStore
          .listRaporImportBatches({
            academicYear: academicYear || undefined,
            semester: semester || undefined,
            rombel: rombel || undefined,
          })
          .map(({ previousSnapshots: _omit, ...rest }) => rest);
        res.json({ history });
      } catch {
        res.status(500).json({ error: 'Gagal memuat riwayat import nilai rapor.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/import/history/:id',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    (req: AuthedRequest, res) => {
      try {
        const batch = academicStore.getRaporImportBatchById(String(req.params.id || ''));
        if (!batch) {
          res.status(404).json({ error: 'Riwayat import tidak ditemukan.' });
          return;
        }
        const { previousSnapshots: _omit, ...safeBatch } = batch;
        res.json({ batch: safeBatch, config: academicStore.getLegerConfig() });
      } catch {
        res.status(500).json({ error: 'Gagal memuat detail hasil import.' });
      }
    }
  );

  app.delete(
    '/api/academic/rapor/import/history/:id',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const batchId = String(req.params.id || '');
        const existing = academicStore.getRaporImportBatchById(batchId);
        if (!existing) {
          res.status(404).json({ error: 'Riwayat import tidak ditemukan.' });
          return;
        }
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (
            !assigned ||
            normalizeClassKey(existing.rombel) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Anda hanya dapat menghapus riwayat import kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        academicStore.deleteRaporImportBatch(batchId);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus riwayat import.' });
      }
    }
  );

  app.get(
    '/api/academic/rapor/import/history/:id/report',
    requireAuth,
    requireStaffPermission('import-nilai-rapor'),
    async (req: AuthedRequest, res) => {
      try {
        const batch = academicStore.getRaporImportBatchById(String(req.params.id || ''));
        if (!batch) {
          res.status(404).json({ error: 'Riwayat import tidak ditemukan.' });
          return;
        }
        const buf = await buildLegerImportReportWorkbook(
          batch,
          academicStore.getLegerConfig()
        );
        const safeId = batch.id.replace(/[^a-zA-Z0-9_-]+/g, '');
        const fileName = `Laporan_Import_Rapor_${safeId}.xlsx`;
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.send(buf);
      } catch {
        res.status(500).json({ error: 'Gagal mengunduh laporan hasil import.' });
      }
    }
  );

  app.post(
    '/api/academic/rapor/import/history/:id/rollback',
    requireAuth,
    requireStaffPermission('import-nilai-rapor', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const batchId = String(req.params.id || '').trim();
        const existing = academicStore.getRaporImportBatchById(batchId);
        if (!existing) {
          res.status(404).json({ error: 'Riwayat import tidak ditemukan.' });
          return;
        }
        if (req.authUser!.role === 'GURU') {
          const assigned = classAssignment.getEffectiveAssignedClassForAccount(
            req.authUser!
          );
          if (
            !assigned ||
            normalizeClassKey(existing.rombel) !== normalizeClassKey(assigned)
          ) {
            res.status(403).json({
              error: `Anda hanya dapat membatalkan import kelas ${assigned || '-'}.`,
            });
            return;
          }
        }
        const actorName = req.authUser?.fullName || req.authUser?.username || 'Operator';
        const result = academicStore.rollbackRaporImportBatch(batchId, actorName);
        attendanceStore.appendAuditLog({
          actorName,
          actorRole: req.authUser?.role === 'GURU' ? 'GURU' : 'OPERATOR',
          targetType: 'CLASS',
          targetId: batchId,
          targetName: result.batch.rombel,
          date: new Date().toISOString().slice(0, 10),
          action: 'ROLLBACK_IMPORT_RAPOR',
          details: `Membatalkan import "${result.batch.fileName}": ${result.restoredCount} dipulihkan, ${result.removedCount} dihapus, ${result.skippedDueToLaterEdit} dilewati (sudah diedit ulang).`,
          affectedCount: result.restoredCount + result.removedCount,
        });
        firestoreBridge.schedulePush();
        const { previousSnapshots: _omit, ...safeBatch } = result.batch;
        res.json({
          batch: safeBatch,
          restoredCount: result.restoredCount,
          removedCount: result.removedCount,
          skippedDueToLaterEdit: result.skippedDueToLaterEdit,
          message: `Import dibatalkan: ${result.restoredCount} data dipulihkan, ${result.removedCount} data baru dihapus${
            result.skippedDueToLaterEdit > 0
              ? `, ${result.skippedDueToLaterEdit} data dilewati karena telah diperbarui kemudian.`
              : '.'
          }`,
        });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membatalkan hasil import.' });
      }
    }
  );

  // --- Jurnal Mengajar Harian (Guru) ---
  app.get(
    '/api/academic/journals/attendance-lookup',
    requireAuth,
    requireStaffPermission('jurnal-mengajar'),
    (req, res) => {
      try {
        const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
        const rombel = typeof req.query.rombel === 'string' ? req.query.rombel.trim() : '';
        if (!date || !rombel) {
          res.status(400).json({ error: 'Tanggal dan rombel wajib diisi.' });
          return;
        }
        const result = attendanceStore.getSheet(date, rombel);
        const dedupedPool = buildDeduplicatedStudentPool(
          studentStore
            .getActiveRaw()
            .filter((s) => normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(rombel))
        );

        let hadir = 0;
        let sakit = 0;
        let izin = 0;
        let alpa = 0;
        if (result.sheet?.entries) {
          for (const { aliasIds } of dedupedPool) {
            const entry = resolveMergedSheetEntry(result.sheet.entries, aliasIds);
            if (entry?.status === 'H') hadir++;
            else if (entry?.status === 'S') sakit++;
            else if (entry?.status === 'I') izin++;
            else if (entry?.status === 'A') alpa++;
          }
        }
        res.json({
          found: Boolean(result.sheet),
          totalStudents: dedupedPool.length,
          hadir,
          sakit,
          izin,
          alpa,
        });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data kehadiran rombel.' });
      }
    }
  );

  app.get(
    '/api/academic/journals',
    requireAuth,
    requireStaffPermission('jurnal-mengajar'),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const queryTeacherId =
          typeof req.query.teacherId === 'string' ? req.query.teacherId.trim() : '';
        const all = academicStore.listTeachingJournals({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          rombel: typeof req.query.rombel === 'string' ? req.query.rombel : '',
          month: typeof req.query.month === 'string' ? req.query.month : '',
        });
        const ownIds = new Set(
          [user.teacherRecordId, user.id].filter((v): v is string => Boolean(v))
        );
        const journals =
          user.role === 'GURU'
            ? all.filter((j) => ownIds.has(j.teacherId))
            : queryTeacherId
              ? all.filter((j) => j.teacherId === queryTeacherId)
              : all;
        res.json({ journals });
      } catch {
        res.status(500).json({ error: 'Gagal memuat jurnal mengajar.' });
      }
    }
  );

  app.post(
    '/api/academic/journals',
    requireAuth,
    requireStaffPermission('jurnal-mengajar', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = { ...(req.body || {}) };
        if (user.role === 'GURU') {
          body.teacherId = user.teacherRecordId || user.id;
        } else if (!body.teacherId) {
          body.teacherId = user.teacherRecordId || user.id;
        }
        const matchedTeacher = teacherStore
          .getAllRaw()
          .find((t) => t.id === body.teacherId);
        const teacherName =
          matchedTeacher?.nama || user.fullName || user.username || 'Guru';
        const canApprove = hasStaffCapability(user.role, 'canApproveDocuments');
        const record = academicStore.createTeachingJournal(body, teacherName, canApprove);
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan jurnal mengajar.' });
      }
    }
  );

  app.put(
    '/api/academic/journals/:id',
    requireAuth,
    requireStaffPermission('jurnal-mengajar'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const canEdit = hasStaffCapability(user.role, 'canEditAcademic');
        const canApprove = hasStaffCapability(user.role, 'canApproveDocuments');
        if (!canEdit && !canApprove) {
          res.status(403).json({
            error: 'Akses ditolak. Anda tidak memiliki izin mengubah atau memverifikasi jurnal.',
          });
          return;
        }
        const existing = academicStore.getTeachingJournalById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Jurnal mengajar tidak ditemukan.' });
          return;
        }
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat mengubah jurnal mengajar milik sendiri.',
            });
            return;
          }
        }
        const payload = canEdit
          ? (req.body || {})
          : {
              status: req.body?.status,
              supervisorNote: req.body?.supervisorNote,
            };
        const targetTeacherId = String(payload?.teacherId ?? existing.teacherId).trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === targetTeacherId);
        const record = academicStore.updateTeachingJournal(
          req.params.id,
          payload,
          {
            teacherName: teacher?.nama,
            approverName: user.fullName || user.username,
            canApprove,
          }
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui jurnal mengajar.' });
      }
    }
  );

  app.delete(
    '/api/academic/journals/:id',
    requireAuth,
    requireStaffPermission('jurnal-mengajar', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getTeachingJournalById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Jurnal mengajar tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menghapus jurnal mengajar milik sendiri.',
            });
            return;
          }
        }
        academicStore.deleteTeachingJournal(req.params.id);
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus jurnal mengajar.' });
      }
    }
  );

  // --- Penilaian Harian & Bank Soal (Guru) ---
  app.get(
    '/api/academic/gradebooks/rombel-students',
    requireAuth,
    requireStaffPermission('penilaian-harian'),
    (req, res) => {
      try {
        const rombel = typeof req.query.rombel === 'string' ? req.query.rombel.trim() : '';
        const activeStudents = studentStore.getActiveRaw();
        const rombels = Array.from(
          new Set(activeStudents.map((s) => s.rombelSaatIni.trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
        const targetRombel = rombel || rombels[0] || '';
        const students = activeStudents
          .filter(
            (s) =>
              !targetRombel ||
              normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(targetRombel)
          )
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          .map((s) => ({
            id: s.id,
            nama: s.nama,
            nisn: s.nisn,
            nipd: s.nipd,
            jk: s.jk,
            rombelSaatIni: s.rombelSaatIni,
          }));
        res.json({ rombels, selectedRombel: targetRombel, students });
      } catch {
        res.status(500).json({ error: 'Gagal memuat daftar siswa rombel.' });
      }
    }
  );

  app.get(
    '/api/academic/gradebooks',
    requireAuth,
    requireStaffPermission('penilaian-harian'),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const queryTeacherId =
          typeof req.query.teacherId === 'string' ? req.query.teacherId.trim() : '';
        const all = academicStore.listDailyGradebooks({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          rombel: typeof req.query.rombel === 'string' ? req.query.rombel : '',
        });
        const ownIds = new Set(
          [user.teacherRecordId, user.id].filter((v): v is string => Boolean(v))
        );
        const gradebooks =
          user.role === 'GURU'
            ? all.filter((g) => ownIds.has(g.teacherId))
            : queryTeacherId
              ? all.filter((g) => g.teacherId === queryTeacherId)
              : all;
        res.json({ gradebooks });
      } catch {
        res.status(500).json({ error: 'Gagal memuat buku nilai harian.' });
      }
    }
  );

  app.put(
    '/api/academic/gradebooks',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    express.json({ limit: '1mb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = { ...(req.body || {}) };
        if (body.id) {
          const existing = academicStore.getDailyGradebookById(String(body.id));
          if (existing && user.role === 'GURU') {
            const ownTeacherId = user.teacherRecordId || user.id;
            if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
              res.status(403).json({
                error: 'Anda hanya dapat mengubah buku nilai milik sendiri.',
              });
              return;
            }
          }
        }
        if (user.role === 'GURU') {
          body.teacherId = user.teacherRecordId || user.id;
        } else if (!body.teacherId) {
          body.teacherId = user.teacherRecordId || user.id;
        }
        const matchedTeacher = teacherStore
          .getAllRaw()
          .find((t) => t.id === body.teacherId);
        const teacherName =
          matchedTeacher?.nama || user.fullName || user.username || 'Guru';
        const record = academicStore.upsertDailyGradebook(body, teacherName);
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan buku nilai harian.' });
      }
    }
  );

  app.post(
    '/api/academic/gradebooks/:id/sync-rapor',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getDailyGradebookById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Buku nilai tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menyinkronkan buku nilai milik sendiri.',
            });
            return;
          }
        }
        const studentIds = studentStore
          .getActiveRaw()
          .filter(
            (s) => normalizeClassKey(s.rombelSaatIni) === normalizeClassKey(existing.rombel)
          )
          .map((s) => s.id);
        const result = academicStore.syncGradebookToRapor(
          existing.id,
          studentIds,
          user.fullName || user.username || 'Guru'
        );
        firestoreBridge.schedulePush();
        res.json(result);
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyinkronkan nilai ke e-Rapor.' });
      }
    }
  );

  app.delete(
    '/api/academic/gradebooks/:id',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getDailyGradebookById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Buku nilai tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menghapus buku nilai milik sendiri.',
            });
            return;
          }
        }
        academicStore.deleteDailyGradebook(req.params.id);
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus buku nilai harian.' });
      }
    }
  );

  // --- Bank Soal & Kisi-Kisi ---
  app.get(
    '/api/academic/questions',
    requireAuth,
    requireStaffPermission('penilaian-harian'),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const queryTeacherId =
          typeof req.query.teacherId === 'string' ? req.query.teacherId.trim() : '';
        const all = academicStore.listQuestionBank({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          subjectName:
            typeof req.query.subjectName === 'string' ? req.query.subjectName : '',
          gradeOrPhase:
            typeof req.query.gradeOrPhase === 'string' ? req.query.gradeOrPhase : '',
        });
        const ownIds = new Set(
          [user.teacherRecordId, user.id].filter((v): v is string => Boolean(v))
        );
        const questions =
          user.role === 'GURU'
            ? all.filter((q) => ownIds.has(q.teacherId))
            : queryTeacherId
              ? all.filter((q) => q.teacherId === queryTeacherId)
              : all;
        res.json({ questions });
      } catch {
        res.status(500).json({ error: 'Gagal memuat bank soal.' });
      }
    }
  );

  app.post(
    '/api/academic/questions',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = { ...(req.body || {}) };
        if (user.role === 'GURU') {
          body.teacherId = user.teacherRecordId || user.id;
        } else if (!body.teacherId) {
          body.teacherId = user.teacherRecordId || user.id;
        }
        const matchedTeacher = teacherStore
          .getAllRaw()
          .find((t) => t.id === body.teacherId);
        const teacherName =
          matchedTeacher?.nama || user.fullName || user.username || 'Guru';
        const record = academicStore.createQuestion(body, teacherName);
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan butir soal.' });
      }
    }
  );

  app.put(
    '/api/academic/questions/:id',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getQuestionById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Butir soal tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat mengubah butir soal milik sendiri.',
            });
            return;
          }
        }
        const targetTeacherId = String(req.body?.teacherId ?? existing.teacherId).trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === targetTeacherId);
        const record = academicStore.updateQuestion(
          req.params.id,
          req.body || {},
          teacher?.nama
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui butir soal.' });
      }
    }
  );

  app.delete(
    '/api/academic/questions/:id',
    requireAuth,
    requireStaffPermission('penilaian-harian', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getQuestionById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Butir soal tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menghapus butir soal milik sendiri.',
            });
            return;
          }
        }
        academicStore.deleteQuestion(req.params.id);
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus butir soal.' });
      }
    }
  );

  // --- Portofolio, Diklat & Kinerja Guru (PKG/SKP) ---
  app.get(
    '/api/academic/portfolios',
    requireAuth,
    requireStaffPermission('portofolio-guru'),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const queryTeacherId =
          typeof req.query.teacherId === 'string' ? req.query.teacherId.trim() : '';
        const all = academicStore.listTeacherPortfolios({
          category: typeof req.query.category === 'string' ? req.query.category : '',
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
        });
        const ownIds = new Set(
          [user.teacherRecordId, user.id].filter((v): v is string => Boolean(v))
        );
        const portfolios =
          user.role === 'GURU'
            ? all.filter((p) => ownIds.has(p.teacherId))
            : queryTeacherId
              ? all.filter((p) => p.teacherId === queryTeacherId)
              : all;
        res.json({ portfolios });
      } catch {
        res.status(500).json({ error: 'Gagal memuat portofolio guru.' });
      }
    }
  );

  app.post(
    '/api/academic/portfolios',
    requireAuth,
    requireStaffPermission('portofolio-guru', 'canEditAcademic'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const body = { ...(req.body || {}) };
        if (user.role === 'GURU') {
          body.teacherId = user.teacherRecordId || user.id;
        } else if (!body.teacherId) {
          body.teacherId = user.teacherRecordId || user.id;
        }
        const matchedTeacher = teacherStore
          .getAllRaw()
          .find((t) => t.id === body.teacherId);
        const teacherName =
          matchedTeacher?.nama || user.fullName || user.username || 'Guru';
        const canApprove = hasStaffCapability(user.role, 'canApproveDocuments');
        const record = academicStore.createTeacherPortfolio(
          body,
          teacherName,
          canApprove
        );
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan portofolio guru.' });
      }
    }
  );

  app.put(
    '/api/academic/portfolios/:id',
    requireAuth,
    requireStaffPermission('portofolio-guru'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const canEdit = hasStaffCapability(user.role, 'canEditAcademic');
        const canApprove = hasStaffCapability(user.role, 'canApproveDocuments');
        if (!canEdit && !canApprove) {
          res.status(403).json({
            error: 'Akses ditolak. Anda tidak memiliki izin mengubah atau memverifikasi portofolio.',
          });
          return;
        }
        const existing = academicStore.getTeacherPortfolioById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Portofolio guru tidak ditemukan.' });
          return;
        }
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat mengubah portofolio milik sendiri.',
            });
            return;
          }
        }
        const payload = canEdit
          ? (req.body || {})
          : {
              status: req.body?.status,
              verifierNote: req.body?.verifierNote,
            };
        const targetTeacherId = String(payload?.teacherId ?? existing.teacherId).trim();
        const teacher = teacherStore.getAllRaw().find((t) => t.id === targetTeacherId);
        const record = academicStore.updateTeacherPortfolio(
          req.params.id,
          payload,
          {
            teacherName: teacher?.nama,
            approverName: user.fullName || user.username,
            canApprove,
          }
        );
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof AcademicStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui portofolio guru.' });
      }
    }
  );

  app.delete(
    '/api/academic/portfolios/:id',
    requireAuth,
    requireStaffPermission('portofolio-guru', 'canEditAcademic'),
    (req: AuthedRequest, res) => {
      try {
        const existing = academicStore.getTeacherPortfolioById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Portofolio guru tidak ditemukan.' });
          return;
        }
        const user = req.authUser!;
        if (user.role === 'GURU') {
          const ownTeacherId = user.teacherRecordId || user.id;
          if (existing.teacherId !== ownTeacherId && existing.teacherId !== user.id) {
            res.status(403).json({
              error: 'Anda hanya dapat menghapus portofolio milik sendiri.',
            });
            return;
          }
        }
        academicStore.deleteTeacherPortfolio(req.params.id);
        void firestoreBridge.deleteAcademicData(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus portofolio guru.' });
      }
    }
  );

  // =========================================================================
  // KALENDER PENDIDIKAN (TERHUBUNG DENGAN AGENDA HARIAN)
  // =========================================================================

  app.get(
    '/api/calendar-events',
    requireAuth,
    requireStaffPermission('kalender-pendidikan'),
    (req, res) => {
      try {
        const events = calendarStore.listEvents({
          academicYear:
            typeof req.query.academicYear === 'string' ? req.query.academicYear : '',
          semester: typeof req.query.semester === 'string' ? req.query.semester : '',
          category: typeof req.query.category === 'string' ? req.query.category : '',
          month: typeof req.query.month === 'string' ? req.query.month : '',
        });
        res.json({ events });
      } catch {
        res.status(500).json({ error: 'Gagal memuat kalender pendidikan.' });
      }
    }
  );

  app.post(
    '/api/calendar-events',
    requireAuth,
    requireStaffPermission('kalender-pendidikan', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        let linkedAgendaId: string | null = null;
        const syncToAgenda = Boolean(req.body?.syncToAgenda);
        if (syncToAgenda && req.body?.title && req.body?.startDate) {
          try {
            const agenda = agendaStore.createAgenda(
              {
                title: String(req.body.title),
                date: String(req.body.startDate),
                category: 'Kalender Pendidikan',
                description: String(req.body.description ?? ''),
                visibility: 'SCHOOL',
                status: 'DIRENCANAKAN',
              },
              req.authUser!,
              teacherStore.getAllRaw()
            );
            linkedAgendaId = agenda.id;
          } catch {
            linkedAgendaId = null;
          }
        }
        const record = calendarStore.createEvent(req.body || {}, linkedAgendaId);
        firestoreBridge.schedulePush();
        res.status(201).json({ record });
      } catch (err) {
        if (err instanceof CalendarStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menambahkan agenda kalender pendidikan.' });
      }
    }
  );

  app.put(
    '/api/calendar-events/:id',
    requireAuth,
    requireStaffPermission('kalender-pendidikan', 'canEditOffice'),
    express.json({ limit: '512kb' }),
    (req: AuthedRequest, res) => {
      try {
        const existing = calendarStore.getEventById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Agenda kalender pendidikan tidak ditemukan.' });
          return;
        }
        let linkedAgendaId = existing.linkedAgendaId;
        const nextSync =
          req.body?.syncToAgenda !== undefined
            ? Boolean(req.body.syncToAgenda)
            : existing.syncToAgenda;

        if (nextSync && !linkedAgendaId) {
          try {
            const agenda = agendaStore.createAgenda(
              {
                title: String(req.body?.title ?? existing.title),
                date: String(req.body?.startDate ?? existing.startDate),
                category: 'Kalender Pendidikan',
                description: String(req.body?.description ?? existing.description),
                visibility: 'SCHOOL',
                status: 'DIRENCANAKAN',
              },
              req.authUser!,
              teacherStore.getAllRaw()
            );
            linkedAgendaId = agenda.id;
          } catch {
            linkedAgendaId = null;
          }
        } else if (nextSync && linkedAgendaId) {
          try {
            agendaStore.updateAgenda(
              linkedAgendaId,
              {
                title: String(req.body?.title ?? existing.title),
                date: String(req.body?.startDate ?? existing.startDate),
                description: String(req.body?.description ?? existing.description),
              },
              req.authUser!,
              teacherStore.getAllRaw()
            );
          } catch {
            // Linked agenda might have been deleted manually
          }
        } else if (!nextSync && linkedAgendaId) {
          try {
            agendaStore.deleteAgenda(linkedAgendaId, req.authUser!);
            void firestoreBridge.deleteAgenda(linkedAgendaId);
          } catch {
            // Ignore missing agenda
          }
          linkedAgendaId = null;
        }

        const record = calendarStore.updateEvent(req.params.id, {
          ...(req.body || {}),
          linkedAgendaId,
        });
        firestoreBridge.schedulePush();
        res.json({ record });
      } catch (err) {
        if (err instanceof CalendarStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui agenda kalender pendidikan.' });
      }
    }
  );

  app.delete(
    '/api/calendar-events/:id',
    requireAuth,
    requireStaffPermission('kalender-pendidikan', 'canEditOffice'),
    (req: AuthedRequest, res) => {
      try {
        const removed = calendarStore.deleteEvent(req.params.id);
        if (!removed) {
          res.status(404).json({ error: 'Agenda kalender pendidikan tidak ditemukan.' });
          return;
        }
        if (removed.linkedAgendaId) {
          try {
            agendaStore.deleteAgenda(removed.linkedAgendaId, req.authUser!);
            void firestoreBridge.deleteAgenda(removed.linkedAgendaId);
          } catch {
            // Ignore missing linked agenda
          }
        }
        void firestoreBridge.deleteCalendarEvent(req.params.id);
        firestoreBridge.schedulePush();
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Gagal menghapus agenda kalender pendidikan.' });
      }
    }
  );

  // =========================================================================
  // TARIK DATA DAPODIK WEB SERVICE & LOCAL BRIDGE API
  // =========================================================================

  function resolveServerOriginForBridge(req: Request): string {
    const envPublic = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envPublic) return envPublic;
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
      .split(',')[0]
      .trim();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      .trim();
    return `${protoHeader}://${hostHeader}`;
  }

  app.get(
    '/api/dapodik/status',
    requireAuth,
    requireStaffPermission('tarik-dapodik'),
    (_req, res) => {
      try {
        res.json(dapodikSyncStore.getStatusPayload());
      } catch {
        res.status(500).json({ error: 'Gagal memuat status koneksi Dapodik.' });
      }
    }
  );

  app.put(
    '/api/dapodik/config',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    express.json({ limit: '1mb' }),
    (req, res) => {
      try {
        const rawMode = String(req.body?.connectionMode ?? '').trim();
        const connectionMode =
          rawMode === 'RADMIN_VPN'
            ? 'RADMIN_VPN'
            : rawMode === 'LOCAL_BRIDGE'
              ? 'LOCAL_BRIDGE'
              : 'DIRECT';
        const connection = dapodikSyncStore.saveConnectionConfig({
          connectionName:
            typeof req.body?.connectionName === 'string'
              ? req.body.connectionName
              : undefined,
          appServerIp:
            typeof req.body?.appServerIp === 'string'
              ? req.body.appServerIp
              : undefined,
          connectionMode,
          useBridgeRelay: Boolean(req.body?.useBridgeRelay),
          host: req.body?.host,
          port: Number(req.body?.port ?? 5774),
          npsn: req.body?.npsn,
          token: typeof req.body?.token === 'string' ? req.body.token : undefined,
        });
        res.json({ ok: true, connection });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan konfigurasi Web Service Dapodik.' });
      }
    }
  );

  app.post(
    '/api/dapodik/test',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    express.json({ limit: '1mb' }),
    async (_req, res) => {
      try {
        const result = await dapodikSyncStore.testConnection();
        res.json(result);
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menguji koneksi Web Service Dapodik.' });
      }
    }
  );

  app.post(
    '/api/dapodik/disconnect',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (_req, res) => {
      try {
        const connection = dapodikSyncStore.disconnectConnection();
        res.json({ ok: true, connection });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memutuskan koneksi Dapodik.' });
      }
    }
  );

  app.post(
    '/api/dapodik/bridge/key',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (req, res) => {
      try {
        const appBaseUrl = resolveServerOriginForBridge(req);
        const generated = dapodikSyncStore.generateBridgeKey(appBaseUrl);
        res.json(generated);
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membuat kunci Local Bridge Dapodik.' });
      }
    }
  );

  app.get(
    '/api/dapodik/bridge/script',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (req, res) => {
      try {
        const appBaseUrl = resolveServerOriginForBridge(req);
        const script = dapodikSyncStore.buildBridgeScriptMjs(appBaseUrl);
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="dapodik-bridge.mjs"');
        res.send(script);
      } catch {
        res.status(500).json({ error: 'Gagal mengunduh skrip Local Bridge.' });
      }
    }
  );

  app.post(
    '/api/dapodik/pull',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    express.json({ limit: '1mb' }),
    async (req: AuthedRequest, res) => {
      try {
        const rawDatasets = Array.isArray(req.body?.datasets)
          ? req.body.datasets
          : ['SEKOLAH', 'ROMBEL', 'GTK', 'PESERTA_DIDIK', 'PENGGUNA'];
        const preview = await dapodikSyncStore.pullAndStagePreview(
          rawDatasets as DapodikDatasetType[],
          req.authUser!.id
        );
        res.json({ ok: true, preview });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menarik data dari Web Service Dapodik.' });
      }
    }
  );

  app.post(
    '/api/dapodik/commit/:sessionId',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (req: AuthedRequest, res) => {
      try {
        const result = dapodikSyncStore.commitStagingSession(
          req.params.sessionId,
          req.authUser!.id,
          req.authUser!.fullName
        );
        firestoreBridge.schedulePush();
        res.json({ ok: true, result });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal menyimpan hasil tarikan Dapodik ke database.' });
      }
    }
  );

  app.post(
    '/api/dapodik/cancel/:sessionId',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (req: AuthedRequest, res) => {
      try {
        const historyEntry = dapodikSyncStore.cancelStagingSession(
          req.params.sessionId,
          req.authUser!.id,
          req.authUser!.fullName
        );
        res.json({ ok: true, historyEntry });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal membatalkan sesi penarikan Dapodik.' });
      }
    }
  );

  app.post(
    '/api/dapodik/backups/:backupId/restore',
    requireAuth,
    requireStaffPermission('tarik-dapodik', 'canManageSettings'),
    (req: AuthedRequest, res) => {
      try {
        const restored = dapodikSyncStore.restoreBackupSnapshot(
          req.params.backupId,
          req.authUser!.fullName
        );
        firestoreBridge.schedulePush();
        res.json({ ok: true, ...restored });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memulihkan backup sebelum sinkronisasi.' });
      }
    }
  );

  // Local Bridge agent routes (authenticated via server-issued Bearer bridge key)
  app.get('/api/dapodik/bridge/poll', (req, res) => {
    try {
      const version = typeof req.query.v === 'string' ? req.query.v : '';
      const job = dapodikSyncStore.pollBridgeJob(req.headers.authorization, version);
      res.json({ ok: true, job });
    } catch (err) {
      if (err instanceof DapodikSyncError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memeriksa antrian bridge Dapodik.' });
    }
  });

  app.post(
    '/api/dapodik/bridge/result',
    express.json({ limit: '25mb' }),
    (req, res) => {
      try {
        const jobId = String(req.body?.jobId ?? '').trim();
        const results =
          req.body?.results && typeof req.body.results === 'object'
            ? req.body.results
            : {};
        dapodikSyncStore.submitBridgeJobResult(req.headers.authorization, jobId, results);
        res.json({ ok: true });
      } catch (err) {
        if (err instanceof DapodikSyncError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memproses hasil Local Bridge Dapodik.' });
      }
    }
  );

  // =========================================================================
  // PUSAT INFORMASI PENDIDIKAN RESMI (.GO.ID) ROUTES
  // =========================================================================

  app.get(
    '/api/official-edu-info',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    (_req, res) => {
      try {
        const items = officialEduInfoStore.listItems();
        res.json({
          items,
          refreshRuns: officialEduInfoStore.listRefreshRuns(),
          schedulerConfig: officialEduInfoStore.getSchedulerConfig(),
          unreadNewCount: officialEduInfoStore.getUnreadNewCount(items),
          progress: officialEduInfoService.getProgressState(),
        });
      } catch {
        res.status(500).json({ error: 'Gagal memuat data Pusat Informasi Pendidikan Resmi.' });
      }
    }
  );

  app.get(
    '/api/official-edu-info/summary',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    (_req, res) => {
      try {
        res.json(officialEduInfoStore.getHomeSummary());
      } catch {
        res.status(500).json({ error: 'Gagal memuat ringkasan informasi resmi.' });
      }
    }
  );

  app.get(
    '/api/official-edu-info/refresh/status',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    (_req, res) => {
      res.json({ progress: officialEduInfoService.getProgressState() });
    }
  );

  app.post(
    '/api/official-edu-info/refresh',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    express.json({ limit: '256kb' }),
    async (req: AuthedRequest, res) => {
      const triggeredBy =
        req.authUser?.fullName || req.authUser?.username || 'Pengguna';
      const background = Boolean(req.body?.background);

      if (background) {
        const currentProgress = officialEduInfoService.getProgressState();
        if (!currentProgress.running) {
          void officialEduInfoService
            .runRefresh({ trigger: 'MANUAL', triggeredBy })
            .catch(() => {
              // Error details are captured in officialEduInfoService progress & run log
            });
        }
        res.status(202).json({
          ok: true,
          started: true,
          progress: officialEduInfoService.getProgressState(),
        });
        return;
      }

      try {
        const run = await officialEduInfoService.runRefresh({
          trigger: 'MANUAL',
          triggeredBy,
        });
        const items = officialEduInfoStore.listItems();
        res.json({
          ok: true,
          run,
          state: {
            items,
            refreshRuns: officialEduInfoStore.listRefreshRuns(),
            schedulerConfig: officialEduInfoStore.getSchedulerConfig(),
            unreadNewCount: officialEduInfoStore.getUnreadNewCount(items),
            progress: officialEduInfoService.getProgressState(),
          },
        });
      } catch (err) {
        if (err instanceof OfficialEduInfoServiceError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal menyegarkan informasi pendidikan resmi.',
        });
      }
    }
  );

  app.post(
    '/api/official-edu-info/ask',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    express.json({ limit: '256kb' }),
    async (req, res) => {
      try {
        const question = String(req.body?.question ?? '').trim();
        const answer = await officialEduInfoService.askOfficialQuestion(question);
        res.json({ ok: true, answer });
      } catch (err) {
        if (err instanceof OfficialEduInfoServiceError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(502).json({
          error: 'Gagal mencari jawaban dari sumber informasi resmi pemerintah.',
        });
      }
    }
  );

  app.patch(
    '/api/official-edu-info/items/:id',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    express.json({ limit: '128kb' }),
    (req, res) => {
      try {
        const item = officialEduInfoStore.updateItemFlags(req.params.id, {
          isRead: typeof req.body?.isRead === 'boolean' ? req.body.isRead : undefined,
          isFavorite:
            typeof req.body?.isFavorite === 'boolean' ? req.body.isFavorite : undefined,
        });
        firestoreBridge.schedulePush();
        res.json({ ok: true, item, unreadNewCount: officialEduInfoStore.getUnreadNewCount() });
      } catch (err) {
        if (err instanceof OfficialEduInfoStoreError) {
          res.status(err.statusCode).json({ error: err.message });
          return;
        }
        res.status(500).json({ error: 'Gagal memperbarui status baca/favorit.' });
      }
    }
  );

  app.post(
    '/api/official-edu-info/mark-all-read',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    (_req, res) => {
      try {
        const updatedCount = officialEduInfoStore.markAllRead();
        if (updatedCount > 0) firestoreBridge.schedulePush();
        res.json({ ok: true, updatedCount, unreadNewCount: 0 });
      } catch {
        res.status(500).json({ error: 'Gagal menandai seluruh informasi telah dibaca.' });
      }
    }
  );

  app.patch(
    '/api/official-edu-info/scheduler',
    requireAuth,
    requireStaffPermission('info-pendidikan-resmi'),
    express.json({ limit: '128kb' }),
    (req: AuthedRequest, res) => {
      try {
        const user = req.authUser!;
        const hasIntervalChange = typeof req.body?.interval === 'string';
        if (hasIntervalChange) {
          const canManageInterval =
            isAdminRole(user.role) ||
            hasStaffCapability(user.role, 'canManageSettings') ||
            hasStaffCapability(user.role, 'canEditOffice') ||
            hasStaffCapability(user.role, 'canApproveDocuments');
          if (!canManageInterval) {
            res.status(403).json({
              error: 'Pengaturan jadwal otomatis server hanya dapat diubah oleh Operator/Admin/Kepala Sekolah/TU.',
            });
            return;
          }
        }
        const schedulerConfig = officialEduInfoStore.updateSchedulerConfig(
          {
            interval: hasIntervalChange ? req.body.interval : undefined,
            browserNotifyEnabled:
              typeof req.body?.browserNotifyEnabled === 'boolean'
                ? req.body.browserNotifyEnabled
                : undefined,
          },
          user.fullName || user.username
        );
        firestoreBridge.schedulePush();
        res.json({ ok: true, schedulerConfig });
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan pengaturan jadwal pemeriksaan otomatis.' });
      }
    }
  );

  // Ensure unknown /api routes always return JSON instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Ensure middleware/body-parser errors on /api always return JSON instead of Express HTML
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: number })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
    const message =
      status === 413
        ? 'Ukuran file atau data melebihi batas maksimal 10 MB.'
        : status === 400
          ? 'Format permintaan ke server tidak valid.'
          : 'Terjadi kesalahan pada server API.';
    res.status(status).json({ error: message });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled =
      process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
        ws: hmrEnabled ? undefined : false,
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });
    if (!hmrEnabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = document.querySelector(\`style[data-vite-dev-id="\${id}"]\`);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = document.querySelector(\`style[data-vite-dev-id="\${id}"]\`);
  if (style) style.remove();
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
    }
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
        return;
      }
      res.status(200).json({
        ok: true,
        service: 'school-admin-backend',
      });
    });
  }

  httpServer.on('error', (err) => {
    console.error('Kesalahan HTTP server:', err);
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Server berjalan pada port ${PORT}`);
      resolve();
    });
  });

  officialEduInfoService.startScheduler();

  // Sync Firestore in background after HTTP port is open so Railway/Cloud Run healthchecks never time out
  void firestoreBridge.syncOnStartup().catch((err) => {
    console.warn('Sinkronisasi awal Firestore dilewati:', err instanceof Error ? err.message : err);
  });

  const gracefulShutdown = () => {
    officialEduInfoService.stopScheduler();
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? reason.message : String(reason ?? '');
    if (
      msg.includes('Could not load the default credentials') ||
      msg.includes('NO_ADC_FOUND')
    ) {
      firestoreBridge.markAdcUnavailable();
      console.warn(
        'Server berjalan tanpa Google Cloud Application Default Credentials; sinkronisasi server-side Firestore dinonaktifkan dan penyimpanan lokal/sinkronisasi klien tetap aktif.'
      );
      return;
    }
    console.error('Unhandled Promise Rejection:', reason);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
