import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AttendanceAuditAction,
  AttendanceAuditLogEntry,
  AttendanceSheetRecord,
  AttendanceStatus,
  AttendanceStorePayload,
  AttendanceStudentEntry,
  AttendanceTargetType,
  ClassHomeroomAssignment,
  ExtracurricularActivity,
  ExtracurricularSheetRecord,
  StudentAttendanceFullSummary,
} from '../src/types/attendance.ts';

export class AttendanceStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeStatus(val: unknown): AttendanceStatus {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'H' || s === 'S' || s === 'I' || s === 'A') return s;
  return '';
}

function normalizeRombelKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function sanitizeEntries(
  raw: unknown
): Record<string, AttendanceStudentEntry> {
  const result: Record<string, AttendanceStudentEntry> = {};
  if (!raw || typeof raw !== 'object') return result;

  for (const [studentId, entry] of Object.entries(
    raw as Record<string, unknown>
  )) {
    const cleanId = studentId.trim();
    if (!cleanId || !entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<AttendanceStudentEntry>;
    const status = normalizeStatus(obj.status);
    const note = cleanStr(obj.note, 200);
    if (!status && !note) continue;
    result[cleanId] = {
      status,
      note,
    };
  }
  return result;
}

export function buildAttendanceSheetId(date: string, rombel: string): string {
  const safeDate = date.replace(/[^0-9-]/g, '').slice(0, 20) || 'nodate';
  const hash = crypto
    .createHash('sha1')
    .update(`${safeDate}::${rombel.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  const slug = rombel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `att_${safeDate}_${slug || 'kelas'}_${hash}`;
}

export function buildEkskulSheetId(date: string, ekskulId: string): string {
  const safeDate = date.replace(/[^0-9-]/g, '').slice(0, 20) || 'nodate';
  const hash = crypto
    .createHash('sha1')
    .update(`ekskul::${safeDate}::${ekskulId.trim()}`)
    .digest('hex')
    .slice(0, 12);
  const slug = ekskulId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return `eks_${safeDate}_${slug || 'kegiatan'}_${hash}`;
}

export function createAttendanceStore(storageDir: string) {
  const attendanceFile = path.resolve(storageDir, 'attendance.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): AttendanceStorePayload {
    ensureDir();
    if (!fs.existsSync(attendanceFile)) {
      return { homerooms: {}, sheets: [], ekskulSheets: [], audits: [] };
    }
    try {
      const raw = fs.readFileSync(attendanceFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AttendanceStorePayload>;
      return {
        homerooms:
          parsed.homerooms && typeof parsed.homerooms === 'object'
            ? parsed.homerooms
            : {},
        sheets: Array.isArray(parsed.sheets) ? parsed.sheets : [],
        ekskulSheets: Array.isArray(parsed.ekskulSheets) ? parsed.ekskulSheets : [],
        audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      };
    } catch {
      return { homerooms: {}, sheets: [], ekskulSheets: [], audits: [] };
    }
  }

  function writeAllAtomic(data: AttendanceStorePayload): void {
    ensureDir();
    const tempPath = `${attendanceFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, attendanceFile);
  }

  function getAllRaw(): AttendanceStorePayload {
    return readAll();
  }

  function appendAuditInternal(
    store: AttendanceStorePayload,
    input: {
      actorName: string;
      actorRole: string;
      targetType: AttendanceTargetType;
      targetId: string;
      targetName: string;
      date: string;
      action: AttendanceAuditAction;
      details: string;
      affectedCount: number;
    }
  ): AttendanceAuditLogEntry {
    const entry: AttendanceAuditLogEntry = {
      id: `aud_${crypto.randomUUID().slice(0, 12)}`,
      timestamp: new Date().toISOString(),
      actorName: cleanStr(input.actorName, 140) || 'Pengguna',
      actorRole: cleanStr(input.actorRole, 30) || 'OPERATOR',
      targetType: input.targetType,
      targetId: cleanStr(input.targetId, 128),
      targetName: cleanStr(input.targetName, 160),
      date: cleanStr(input.date, 40),
      action: input.action,
      details: cleanStr(input.details, 400),
      affectedCount: Math.max(0, Number(input.affectedCount) || 0),
    };
    const nextAudits = [entry, ...(store.audits || [])].slice(0, 800);
    store.audits = nextAudits;
    return entry;
  }

  function appendAuditLog(input: {
    actorName: string;
    actorRole: string;
    targetType: AttendanceTargetType;
    targetId: string;
    targetName: string;
    date: string;
    action: AttendanceAuditAction;
    details: string;
    affectedCount: number;
  }): AttendanceAuditLogEntry {
    const store = readAll();
    const entry = appendAuditInternal(store, input);
    writeAllAtomic(store);
    return entry;
  }

  function listAuditLogs(params?: {
    targetType?: AttendanceTargetType;
    targetId?: string;
    limit?: number;
  }): AttendanceAuditLogEntry[] {
    const store = readAll();
    const limit = Math.max(1, Math.min(300, params?.limit ?? 80));
    const targetType = params?.targetType;
    const targetIdKey = params?.targetId ? normalizeRombelKey(params.targetId) : '';
    return (store.audits || [])
      .filter((a) => {
        if (targetType && a.targetType !== targetType) return false;
        if (targetIdKey) {
          const matchesId = normalizeRombelKey(a.targetId) === targetIdKey;
          const matchesName = normalizeRombelKey(a.targetName) === targetIdKey;
          if (!matchesId && !matchesName) return false;
        }
        return true;
      })
      .slice(0, limit);
  }

  function resolveHomeroom(
    store: AttendanceStorePayload,
    rombel: string
  ): ClassHomeroomAssignment {
    const cleanRombel = rombel.trim();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    let savedHomeroom: ClassHomeroomAssignment = store.homerooms[cleanRombel] || {
      rombel: cleanRombel,
      teacherId: null,
      teacherName: '',
      teacherNip: '',
    };
    if (!store.homerooms[cleanRombel] && targetRombelKey) {
      for (const [key, hm] of Object.entries(store.homerooms)) {
        if (normalizeRombelKey(key) === targetRombelKey) {
          savedHomeroom = { ...hm, rombel: cleanRombel || hm.rombel };
          break;
        }
      }
    }
    return savedHomeroom;
  }

  function mergeEntryMaps(
    olderEntries: Record<string, AttendanceStudentEntry> | undefined,
    newerEntries: Record<string, AttendanceStudentEntry> | undefined
  ): Record<string, AttendanceStudentEntry> {
    const merged: Record<string, AttendanceStudentEntry> = {
      ...(olderEntries || {}),
    };
    for (const [sid, rawEntry] of Object.entries(newerEntries || {})) {
      const cleanId = sid.trim();
      if (!cleanId || !rawEntry || typeof rawEntry !== 'object') continue;
      const prev = merged[cleanId];
      const nextStatus = normalizeStatus(rawEntry.status);
      const nextNote = cleanStr(rawEntry.note, 200);
      if (!nextStatus && !nextNote) continue;
      if (!prev) {
        merged[cleanId] = { status: nextStatus, note: nextNote };
      } else {
        merged[cleanId] = {
          status: nextStatus || normalizeStatus(prev.status),
          note: nextNote || cleanStr(prev.note, 200),
        };
      }
    }
    return merged;
  }

  function mergeClassSheetRecords(
    existing: AttendanceSheetRecord | undefined,
    incoming: AttendanceSheetRecord
  ): AttendanceSheetRecord {
    if (!existing) return incoming;
    const isIncomingNewer = (incoming.updatedAt || '') >= (existing.updatedAt || '');
    const older = isIncomingNewer ? existing : incoming;
    const newer = isIncomingNewer ? incoming : existing;
    return {
      ...newer,
      id: existing.id || newer.id,
      waliKelasId: newer.waliKelasId || older.waliKelasId || null,
      waliKelasName: cleanStr(newer.waliKelasName, 160) || cleanStr(older.waliKelasName, 160),
      waliKelasNip: cleanStr(newer.waliKelasNip, 50) || cleanStr(older.waliKelasNip, 50),
      entries: mergeEntryMaps(older.entries, newer.entries),
    };
  }

  function mergeEkskulSheetRecords(
    existing: ExtracurricularSheetRecord | undefined,
    incoming: ExtracurricularSheetRecord
  ): ExtracurricularSheetRecord {
    if (!existing) return incoming;
    const isIncomingNewer = (incoming.updatedAt || '') >= (existing.updatedAt || '');
    const older = isIncomingNewer ? existing : incoming;
    const newer = isIncomingNewer ? incoming : existing;
    return {
      ...newer,
      id: existing.id || newer.id,
      ekskulName: cleanStr(newer.ekskulName, 160) || cleanStr(older.ekskulName, 160),
      pembinaTeacherId: newer.pembinaTeacherId || older.pembinaTeacherId || null,
      pembinaName: cleanStr(newer.pembinaName, 160) || cleanStr(older.pembinaName, 160),
      pembinaNip: cleanStr(newer.pembinaNip, 50) || cleanStr(older.pembinaNip, 50),
      entries: mergeEntryMaps(older.entries, newer.entries),
    };
  }

  function compactDuplicateSheetsInPayload(store: AttendanceStorePayload): {
    removedSheetIds: string[];
  } {
    const removedSheetIds: string[] = [];

    const classMap = new Map<string, AttendanceSheetRecord>();
    for (const s of store.sheets) {
      if (!s || !s.id || !s.date || !s.rombel) continue;
      const key = `${s.date.trim()}::${normalizeRombelKey(s.rombel)}`;
      const existing = classMap.get(key);
      if (!existing) {
        classMap.set(key, s);
      } else {
        const merged = mergeClassSheetRecords(existing, s);
        if (merged.id !== existing.id) {
          removedSheetIds.push(existing.id);
        } else if (s.id !== merged.id) {
          removedSheetIds.push(s.id);
        }
        classMap.set(key, merged);
      }
    }
    store.sheets = Array.from(classMap.values());

    const ekskulMap = new Map<string, ExtracurricularSheetRecord>();
    for (const s of store.ekskulSheets || []) {
      if (!s || !s.id || !s.date || !s.ekskulId) continue;
      const key = `${s.date.trim()}::${s.ekskulId.trim()}`;
      const existing = ekskulMap.get(key);
      if (!existing) {
        ekskulMap.set(key, s);
      } else {
        const merged = mergeEkskulSheetRecords(existing, s);
        if (merged.id !== existing.id) {
          removedSheetIds.push(existing.id);
        } else if (s.id !== merged.id) {
          removedSheetIds.push(s.id);
        }
        ekskulMap.set(key, merged);
      }
    }
    store.ekskulSheets = Array.from(ekskulMap.values());

    return { removedSheetIds };
  }

  function getSheet(
    date: string,
    rombel: string
  ): {
    sheet: AttendanceSheetRecord | null;
    homeroom: ClassHomeroomAssignment;
    savedDatesForRombel: Array<{
      id: string;
      date: string;
      updatedAt: string;
      updatedBy: string;
    }>;
  } {
    const cleanDate = date.trim();
    const cleanRombel = rombel.trim();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    const store = readAll();

    const savedHomeroom = resolveHomeroom(store, cleanRombel);
    let sheet: AttendanceSheetRecord | null = null;
    const savedByDate = new Map<
      string,
      { id: string; date: string; updatedAt: string; updatedBy: string }
    >();

    for (const s of store.sheets) {
      if (normalizeRombelKey(s.rombel) !== targetRombelKey) continue;
      if (s.date === cleanDate) {
        sheet = mergeClassSheetRecords(sheet || undefined, s);
      }
      const prevMeta = savedByDate.get(s.date);
      if (!prevMeta || (s.updatedAt || '') >= (prevMeta.updatedAt || '')) {
        savedByDate.set(s.date, {
          id: s.id,
          date: s.date,
          updatedAt: s.updatedAt,
          updatedBy: s.updatedBy,
        });
      }
    }

    const savedDatesForRombel = Array.from(savedByDate.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);

    return {
      sheet,
      homeroom: savedHomeroom,
      savedDatesForRombel,
    };
  }

  function getMonthlySheets(
    month: string,
    rombel: string
  ): {
    homeroom: ClassHomeroomAssignment;
    sheetsByDate: Record<string, AttendanceSheetRecord>;
  } {
    const cleanMonth = month.trim();
    const cleanRombel = rombel.trim();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    const store = readAll();

    const savedHomeroom = resolveHomeroom(store, cleanRombel);
    const sheetsByDate: Record<string, AttendanceSheetRecord> = {};
    for (const s of store.sheets) {
      if (
        s.date.startsWith(`${cleanMonth}-`) &&
        normalizeRombelKey(s.rombel) === targetRombelKey
      ) {
        sheetsByDate[s.date] = mergeClassSheetRecords(sheetsByDate[s.date], s);
      }
    }

    return {
      homeroom: savedHomeroom,
      sheetsByDate,
    };
  }

  function getClassSheetsInMonths(
    months: string[],
    rombel: string
  ): {
    homeroom: ClassHomeroomAssignment;
    sheetsByMonth: Record<string, Record<string, AttendanceSheetRecord>>;
  } {
    const cleanRombel = rombel.trim();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    const store = readAll();
    const homeroom = resolveHomeroom(store, cleanRombel);
    const monthSet = new Set(months.map((m) => m.trim()));
    const sheetsByMonth: Record<string, Record<string, AttendanceSheetRecord>> = {};
    for (const m of monthSet) sheetsByMonth[m] = {};

    for (const s of store.sheets) {
      if (normalizeRombelKey(s.rombel) !== targetRombelKey) continue;
      const ym = s.date.slice(0, 7);
      if (monthSet.has(ym)) {
        sheetsByMonth[ym][s.date] = mergeClassSheetRecords(
          sheetsByMonth[ym][s.date],
          s
        );
      }
    }

    return { homeroom, sheetsByMonth };
  }

  function patchSheetEntries(input: {
    date: string;
    rombel: string;
    waliKelasId?: string | null;
    waliKelasName?: string;
    waliKelasNip?: string;
    entries: Record<string, AttendanceStudentEntry>;
    updatedBy: string;
    actorRole?: string;
    auditAction?: AttendanceAuditAction;
    skipAudit?: boolean;
  }): AttendanceSheetRecord {
    const cleanDate = cleanStr(input.date, 20);
    const cleanRombel = cleanStr(input.rombel, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      throw new AttendanceStoreError(400, 'Tanggal absensi tidak valid.');
    }
    if (!cleanRombel) {
      throw new AttendanceStoreError(400, 'Kelas / Rombel wajib dipilih.');
    }

    const store = readAll();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    let existing: AttendanceSheetRecord | null = null;
    const remainingSheets: AttendanceSheetRecord[] = [];
    for (const s of store.sheets) {
      if (s.date === cleanDate && normalizeRombelKey(s.rombel) === targetRombelKey) {
        existing = mergeClassSheetRecords(existing || undefined, s);
      } else {
        remainingSheets.push(s);
      }
    }
    const mergedEntries: Record<string, AttendanceStudentEntry> = {
      ...(existing?.entries || {}),
    };

    const incomingRaw = input.entries && typeof input.entries === 'object' ? input.entries : {};
    let touchedCount = 0;
    for (const [studentId, rawEntry] of Object.entries(incomingRaw)) {
      const cleanId = studentId.trim();
      if (!cleanId) continue;
      if (!rawEntry || typeof rawEntry !== 'object') {
        delete mergedEntries[cleanId];
        touchedCount++;
        continue;
      }
      const st = normalizeStatus((rawEntry as Partial<AttendanceStudentEntry>).status);
      const nt = cleanStr((rawEntry as Partial<AttendanceStudentEntry>).note, 200);
      if (!st && !nt) {
        delete mergedEntries[cleanId];
      } else {
        mergedEntries[cleanId] = { status: st, note: nt };
      }
      touchedCount++;
    }

    const existingHomeroom = Object.entries(store.homerooms).find(
      ([k]) => normalizeRombelKey(k) === targetRombelKey
    )?.[1];

    const waliKelasId =
      existing?.waliKelasId ??
      existingHomeroom?.teacherId ??
      (typeof input.waliKelasId === 'string' && input.waliKelasId.trim()
        ? input.waliKelasId.trim()
        : null);
    const waliKelasName =
      cleanStr(existing?.waliKelasName, 160) ||
      cleanStr(existingHomeroom?.teacherName, 160) ||
      cleanStr(input.waliKelasName, 160);
    const waliKelasNip =
      cleanStr(existing?.waliKelasNip, 50) ||
      cleanStr(existingHomeroom?.teacherNip, 50) ||
      cleanStr(input.waliKelasNip, 50);

    const nowIso = new Date().toISOString();
    const sheetId = existing?.id || buildAttendanceSheetId(cleanDate, cleanRombel);
    const record: AttendanceSheetRecord = {
      id: sheetId,
      date: cleanDate,
      rombel: cleanRombel,
      waliKelasId,
      waliKelasName,
      waliKelasNip,
      entries: mergedEntries,
      updatedBy: cleanStr(input.updatedBy, 140) || 'Pengguna',
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    remainingSheets.push(record);
    store.sheets = remainingSheets;

    if (!input.skipAudit && touchedCount > 0) {
      appendAuditInternal(store, {
        actorName: cleanStr(input.updatedBy, 140) || 'Pengguna',
        actorRole: cleanStr(input.actorRole, 30) || 'OPERATOR',
        targetType: 'CLASS',
        targetId: cleanRombel,
        targetName: cleanRombel,
        date: cleanDate,
        action: input.auditAction || 'PATCH_MONTHLY',
        details: `Pembaruan absensi kelas ${cleanRombel} tanggal ${cleanDate} (${touchedCount} entri siswa)`,
        affectedCount: touchedCount,
      });
    }

    writeAllAtomic(store);
    return record;
  }

  function saveSheet(input: {
    date: string;
    rombel: string;
    waliKelasId?: string | null;
    waliKelasName?: string;
    waliKelasNip?: string;
    entries: Record<string, AttendanceStudentEntry>;
    updatedBy: string;
    actorRole?: string;
  }): {
    sheet: AttendanceSheetRecord;
    homeroom: ClassHomeroomAssignment;
  } {
    const cleanDate = cleanStr(input.date, 20);
    const cleanRombel = cleanStr(input.rombel, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      throw new AttendanceStoreError(400, 'Tanggal absensi tidak valid.');
    }
    if (!cleanRombel) {
      throw new AttendanceStoreError(400, 'Kelas / Rombel wajib dipilih.');
    }

    const store = readAll();
    const nowIso = new Date().toISOString();
    const targetRombelKey = normalizeRombelKey(cleanRombel);
    let existingMerged: AttendanceSheetRecord | null = null;
    const remainingSheets: AttendanceSheetRecord[] = [];
    for (const s of store.sheets) {
      if (s.date === cleanDate && normalizeRombelKey(s.rombel) === targetRombelKey) {
        existingMerged = mergeClassSheetRecords(existingMerged || undefined, s);
      } else {
        remainingSheets.push(s);
      }
    }
    const sheetId = existingMerged?.id || buildAttendanceSheetId(cleanDate, cleanRombel);

    const waliKelasId =
      typeof input.waliKelasId === 'string' && input.waliKelasId.trim()
        ? input.waliKelasId.trim()
        : null;
    const waliKelasName = cleanStr(input.waliKelasName, 160);
    const waliKelasNip = cleanStr(input.waliKelasNip, 50);
    const entries = sanitizeEntries(input.entries);

    const homeroom: ClassHomeroomAssignment = {
      rombel: cleanRombel,
      teacherId: waliKelasId,
      teacherName: waliKelasName,
      teacherNip: waliKelasNip,
      updatedAt: nowIso,
    };
    store.homerooms[cleanRombel] = homeroom;

    const record: AttendanceSheetRecord = {
      id: sheetId,
      date: cleanDate,
      rombel: cleanRombel,
      waliKelasId,
      waliKelasName,
      waliKelasNip,
      entries,
      updatedBy: cleanStr(input.updatedBy, 140) || 'Pengguna',
      createdAt: existingMerged?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    remainingSheets.push(record);
    store.sheets = remainingSheets;

    const recordedCount = Object.values(entries).filter((e) => Boolean(e.status)).length;
    appendAuditInternal(store, {
      actorName: cleanStr(input.updatedBy, 140) || 'Pengguna',
      actorRole: cleanStr(input.actorRole, 30) || 'OPERATOR',
      targetType: 'CLASS',
      targetId: cleanRombel,
      targetName: cleanRombel,
      date: cleanDate,
      action: 'SAVE_DAILY',
      details: `Simpan absensi harian kelas ${cleanRombel} tanggal ${cleanDate} (${recordedCount} siswa terisi)`,
      affectedCount: recordedCount,
    });

    writeAllAtomic(store);
    return { sheet: record, homeroom };
  }

  // --- EXTRACURRICULAR SHEETS ---
  function getEkskulSheet(
    date: string,
    ekskulId: string
  ): {
    sheet: ExtracurricularSheetRecord | null;
    savedDates: Array<{
      id: string;
      date: string;
      updatedAt: string;
      updatedBy: string;
    }>;
  } {
    const cleanDate = date.trim();
    const cleanId = ekskulId.trim();
    const store = readAll();
    const list = store.ekskulSheets || [];
    let sheet: ExtracurricularSheetRecord | null = null;
    const savedByDate = new Map<
      string,
      { id: string; date: string; updatedAt: string; updatedBy: string }
    >();

    for (const s of list) {
      if (s.ekskulId !== cleanId) continue;
      if (s.date === cleanDate) {
        sheet = mergeEkskulSheetRecords(sheet || undefined, s);
      }
      const prevMeta = savedByDate.get(s.date);
      if (!prevMeta || (s.updatedAt || '') >= (prevMeta.updatedAt || '')) {
        savedByDate.set(s.date, {
          id: s.id,
          date: s.date,
          updatedAt: s.updatedAt,
          updatedBy: s.updatedBy,
        });
      }
    }

    const savedDates = Array.from(savedByDate.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);
    return { sheet, savedDates };
  }

  function getEkskulMonthlySheets(
    month: string,
    ekskulId: string
  ): Record<string, ExtracurricularSheetRecord> {
    const cleanMonth = month.trim();
    const cleanId = ekskulId.trim();
    const store = readAll();
    const byDate: Record<string, ExtracurricularSheetRecord> = {};
    for (const s of store.ekskulSheets || []) {
      if (s.ekskulId === cleanId && s.date.startsWith(`${cleanMonth}-`)) {
        byDate[s.date] = mergeEkskulSheetRecords(byDate[s.date], s);
      }
    }
    return byDate;
  }

  function getEkskulSheetsInMonths(
    months: string[],
    ekskulId: string
  ): Record<string, Record<string, ExtracurricularSheetRecord>> {
    const cleanId = ekskulId.trim();
    const monthSet = new Set(months.map((m) => m.trim()));
    const byMonth: Record<string, Record<string, ExtracurricularSheetRecord>> = {};
    for (const m of monthSet) byMonth[m] = {};
    const store = readAll();
    for (const s of store.ekskulSheets || []) {
      if (s.ekskulId !== cleanId) continue;
      const ym = s.date.slice(0, 7);
      if (monthSet.has(ym)) {
        byMonth[ym][s.date] = mergeEkskulSheetRecords(byMonth[ym][s.date], s);
      }
    }
    return byMonth;
  }

  function patchEkskulSheetEntries(input: {
    date: string;
    ekskulId: string;
    ekskulName: string;
    pembinaTeacherId?: string | null;
    pembinaName?: string;
    pembinaNip?: string;
    entries: Record<string, AttendanceStudentEntry>;
    updatedBy: string;
    actorRole?: string;
    auditAction?: AttendanceAuditAction;
    skipAudit?: boolean;
  }): ExtracurricularSheetRecord {
    const cleanDate = cleanStr(input.date, 20);
    const cleanEkskulId = cleanStr(input.ekskulId, 128);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      throw new AttendanceStoreError(400, 'Tanggal absensi tidak valid.');
    }
    if (!cleanEkskulId) {
      throw new AttendanceStoreError(400, 'Ekstrakurikuler wajib dipilih.');
    }

    const store = readAll();
    const list = store.ekskulSheets || [];
    let existing: ExtracurricularSheetRecord | null = null;
    const remainingEkskulSheets: ExtracurricularSheetRecord[] = [];
    for (const s of list) {
      if (s.ekskulId === cleanEkskulId && s.date === cleanDate) {
        existing = mergeEkskulSheetRecords(existing || undefined, s);
      } else {
        remainingEkskulSheets.push(s);
      }
    }
    const mergedEntries: Record<string, AttendanceStudentEntry> = {
      ...(existing?.entries || {}),
    };

    const incomingRaw = input.entries && typeof input.entries === 'object' ? input.entries : {};
    let touchedCount = 0;
    for (const [studentId, rawEntry] of Object.entries(incomingRaw)) {
      const cleanId = studentId.trim();
      if (!cleanId) continue;
      if (!rawEntry || typeof rawEntry !== 'object') {
        delete mergedEntries[cleanId];
        touchedCount++;
        continue;
      }
      const st = normalizeStatus((rawEntry as Partial<AttendanceStudentEntry>).status);
      const nt = cleanStr((rawEntry as Partial<AttendanceStudentEntry>).note, 200);
      if (!st && !nt) {
        delete mergedEntries[cleanId];
      } else {
        mergedEntries[cleanId] = { status: st, note: nt };
      }
      touchedCount++;
    }

    const nowIso = new Date().toISOString();
    const sheetId = existing?.id || buildEkskulSheetId(cleanDate, cleanEkskulId);
    const record: ExtracurricularSheetRecord = {
      id: sheetId,
      ekskulId: cleanEkskulId,
      ekskulName: cleanStr(input.ekskulName, 160) || existing?.ekskulName || '',
      date: cleanDate,
      pembinaTeacherId:
        typeof input.pembinaTeacherId === 'string' && input.pembinaTeacherId.trim()
          ? input.pembinaTeacherId.trim()
          : existing?.pembinaTeacherId ?? null,
      pembinaName: cleanStr(input.pembinaName, 160) || existing?.pembinaName || '',
      pembinaNip: cleanStr(input.pembinaNip, 50) || existing?.pembinaNip || '',
      entries: mergedEntries,
      updatedBy: cleanStr(input.updatedBy, 140) || 'Pengguna',
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    remainingEkskulSheets.push(record);
    store.ekskulSheets = remainingEkskulSheets;

    if (!input.skipAudit && touchedCount > 0) {
      appendAuditInternal(store, {
        actorName: cleanStr(input.updatedBy, 140) || 'Pengguna',
        actorRole: cleanStr(input.actorRole, 30) || 'GURU',
        targetType: 'EXTRACURRICULAR',
        targetId: cleanEkskulId,
        targetName: record.ekskulName || cleanEkskulId,
        date: cleanDate,
        action: input.auditAction || 'PATCH_MONTHLY',
        details: `Pembaruan absensi ekskul ${record.ekskulName} tanggal ${cleanDate} (${touchedCount} peserta)`,
        affectedCount: touchedCount,
      });
    }

    writeAllAtomic(store);
    return record;
  }

  function deleteEkskulSheetsForActivity(ekskulId: string): string[] {
    const cleanId = cleanStr(ekskulId, 128);
    const store = readAll();
    const removedIds: string[] = [];
    store.ekskulSheets = (store.ekskulSheets || []).filter((s) => {
      if (s.ekskulId === cleanId) {
        removedIds.push(s.id);
        return false;
      }
      return true;
    });
    if (removedIds.length > 0) {
      writeAllAtomic(store);
    }
    return removedIds;
  }

  function saveHomeroom(input: {
    rombel: string;
    teacherId?: string | null;
    teacherName?: string;
    teacherNip?: string;
  }): ClassHomeroomAssignment {
    const cleanRombel = cleanStr(input.rombel, 80);
    if (!cleanRombel) {
      throw new AttendanceStoreError(400, 'Kelas / Rombel wajib dipilih.');
    }
    const store = readAll();
    const homeroom: ClassHomeroomAssignment = {
      rombel: cleanRombel,
      teacherId:
        typeof input.teacherId === 'string' && input.teacherId.trim()
          ? input.teacherId.trim()
          : null,
      teacherName: cleanStr(input.teacherName, 160),
      teacherNip: cleanStr(input.teacherNip, 50),
      updatedAt: new Date().toISOString(),
    };
    store.homerooms[cleanRombel] = homeroom;
    writeAllAtomic(store);
    return homeroom;
  }

  function clearHomeroom(rombel: string): void {
    const targetKey = normalizeRombelKey(rombel);
    if (!targetKey) return;
    const store = readAll();
    let changed = false;
    for (const key of Object.keys(store.homerooms)) {
      if (normalizeRombelKey(key) === targetKey) {
        delete store.homerooms[key];
        changed = true;
      }
    }
    if (changed) {
      writeAllAtomic(store);
    }
  }

  function clearHomeroomsForTeacher(opts: {
    teacherId?: string | null;
    teacherName?: string;
    exceptRombel?: string;
  }): void {
    const tid = (opts.teacherId || '').trim();
    const tname = (opts.teacherName || '').trim().toLowerCase();
    const exceptKey = normalizeRombelKey(opts.exceptRombel);
    if (!tid && !tname) return;

    const store = readAll();
    let changed = false;
    for (const [key, hm] of Object.entries(store.homerooms)) {
      const normKey = normalizeRombelKey(key);
      if (exceptKey && normKey === exceptKey) continue;
      const matchesId = Boolean(tid && hm.teacherId && hm.teacherId === tid);
      const matchesName = Boolean(
        !hm.teacherId &&
          tname &&
          hm.teacherName &&
          hm.teacherName.trim().toLowerCase() === tname
      );
      if (matchesId || matchesName) {
        delete store.homerooms[key];
        changed = true;
      }
    }
    if (changed) {
      writeAllAtomic(store);
    }
  }

  function deleteSheet(id: string): void {
    const store = readAll();
    const remainingClass = store.sheets.filter((s) => s.id !== id);
    const remainingEkskul = (store.ekskulSheets || []).filter((s) => s.id !== id);
    if (
      remainingClass.length === store.sheets.length &&
      remainingEkskul.length === (store.ekskulSheets || []).length
    ) {
      throw new AttendanceStoreError(404, 'Data absensi tidak ditemukan.');
    }
    store.sheets = remainingClass;
    store.ekskulSheets = remainingEkskul;
    writeAllAtomic(store);
  }

  function restoreRawAttendance(payload: {
    homerooms?: Record<string, ClassHomeroomAssignment>;
    sheets?: unknown[];
    ekskulSheets?: unknown[];
    audits?: unknown[];
  }): { homerooms: number; sheetsRestored: number; sheetsUpdated: number; removedSheetIds: string[] } {
    const store = readAll();
    let homeroomsCount = 0;
    let sheetsRestored = 0;
    let sheetsUpdated = 0;

    if (payload.homerooms && typeof payload.homerooms === 'object') {
      for (const [rombelKey, rawHm] of Object.entries(payload.homerooms)) {
        if (!rawHm || typeof rawHm !== 'object') continue;
        const rombel = cleanStr(rawHm.rombel || rombelKey, 80);
        if (!rombel) continue;
        const existing = store.homerooms[rombel];
        const incomingTime = rawHm.updatedAt
          ? Date.parse(rawHm.updatedAt) || 0
          : 0;
        const existingTime = existing?.updatedAt
          ? Date.parse(existing.updatedAt) || 0
          : 0;
        if (!existing || incomingTime > existingTime) {
          store.homerooms[rombel] = {
            rombel,
            teacherId:
              typeof rawHm.teacherId === 'string' && rawHm.teacherId.trim()
                ? rawHm.teacherId.trim()
                : null,
            teacherName: cleanStr(rawHm.teacherName, 160),
            teacherNip: cleanStr(rawHm.teacherNip, 50),
            updatedAt: cleanStr(rawHm.updatedAt, 64) || new Date().toISOString(),
          };
          homeroomsCount++;
        }
      }
    }

    if (Array.isArray(payload.sheets)) {
      const byId = new Map<string, number>();
      store.sheets.forEach((s, idx) => byId.set(s.id, idx));

      for (const raw of payload.sheets) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Partial<AttendanceSheetRecord>;
        const id = cleanStr(item.id, 128);
        const date = cleanStr(item.date, 20);
        const rombel = cleanStr(item.rombel, 80);
        if (!id || !date || !rombel) continue;
        const nowIso = new Date().toISOString();
        const normalized: AttendanceSheetRecord = {
          id,
          date,
          rombel,
          waliKelasId:
            typeof item.waliKelasId === 'string' && item.waliKelasId.trim()
              ? item.waliKelasId.trim()
              : null,
          waliKelasName: cleanStr(item.waliKelasName, 160),
          waliKelasNip: cleanStr(item.waliKelasNip, 50),
          entries: sanitizeEntries(item.entries),
          updatedBy: cleanStr(item.updatedBy, 140) || 'Sync',
          createdAt: cleanStr(item.createdAt, 64) || nowIso,
          updatedAt: cleanStr(item.updatedAt, 64) || nowIso,
        };

        const idx = byId.get(id);
        if (idx === undefined) {
          byId.set(id, store.sheets.length);
          store.sheets.push(normalized);
          sheetsRestored++;
        } else {
          const existingTime = Date.parse(store.sheets[idx].updatedAt) || 0;
          const incomingTime = Date.parse(normalized.updatedAt) || 0;
          if (incomingTime > existingTime) {
            store.sheets[idx] = normalized;
            sheetsUpdated++;
          }
        }
      }
    }

    if (Array.isArray(payload.ekskulSheets)) {
      const list = store.ekskulSheets || [];
      const byId = new Map<string, number>();
      list.forEach((s, idx) => byId.set(s.id, idx));
      for (const raw of payload.ekskulSheets) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Partial<ExtracurricularSheetRecord>;
        const id = cleanStr(item.id, 128);
        const date = cleanStr(item.date, 20);
        const ekskulId = cleanStr(item.ekskulId, 128);
        if (!id || !date || !ekskulId) continue;
        const nowIso = new Date().toISOString();
        const normalized: ExtracurricularSheetRecord = {
          id,
          ekskulId,
          ekskulName: cleanStr(item.ekskulName, 160),
          date,
          pembinaTeacherId:
            typeof item.pembinaTeacherId === 'string' && item.pembinaTeacherId.trim()
              ? item.pembinaTeacherId.trim()
              : null,
          pembinaName: cleanStr(item.pembinaName, 160),
          pembinaNip: cleanStr(item.pembinaNip, 50),
          entries: sanitizeEntries(item.entries),
          updatedBy: cleanStr(item.updatedBy, 140) || 'Sync',
          createdAt: cleanStr(item.createdAt, 64) || nowIso,
          updatedAt: cleanStr(item.updatedAt, 64) || nowIso,
        };
        const idx = byId.get(id);
        if (idx === undefined) {
          byId.set(id, list.length);
          list.push(normalized);
          sheetsRestored++;
        } else {
          const existingTime = Date.parse(list[idx].updatedAt) || 0;
          const incomingTime = Date.parse(normalized.updatedAt) || 0;
          if (incomingTime > existingTime) {
            list[idx] = normalized;
            sheetsUpdated++;
          }
        }
      }
      store.ekskulSheets = list;
    }

    if (Array.isArray(payload.audits)) {
      const existingIds = new Set((store.audits || []).map((a) => a.id));
      const mergedAudits = [...(store.audits || [])];
      for (const raw of payload.audits) {
        if (!raw || typeof raw !== 'object') continue;
        const a = raw as Partial<AttendanceAuditLogEntry>;
        const id = cleanStr(a.id, 128);
        if (!id || existingIds.has(id)) continue;
        existingIds.add(id);
        mergedAudits.push({
          id,
          timestamp: cleanStr(a.timestamp, 64) || new Date().toISOString(),
          actorName: cleanStr(a.actorName, 140) || 'Pengguna',
          actorRole: cleanStr(a.actorRole, 30) || 'OPERATOR',
          targetType: a.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS',
          targetId: cleanStr(a.targetId, 128),
          targetName: cleanStr(a.targetName, 160),
          date: cleanStr(a.date, 40),
          action: a.action || 'SAVE_DAILY',
          details: cleanStr(a.details, 400),
          affectedCount: Number(a.affectedCount) || 0,
        });
      }
      mergedAudits.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      store.audits = mergedAudits.slice(0, 800);
    }

    const compacted = compactDuplicateSheetsInPayload(store);
    if (
      homeroomsCount > 0 ||
      sheetsRestored > 0 ||
      sheetsUpdated > 0 ||
      compacted.removedSheetIds.length > 0
    ) {
      writeAllAtomic(store);
    }

    return {
      homerooms: homeroomsCount,
      sheetsRestored,
      sheetsUpdated,
      removedSheetIds: compacted.removedSheetIds,
    };
  }

  function compactDuplicateSheets(): { removedSheetIds: string[] } {
    const store = readAll();
    const compacted = compactDuplicateSheetsInPayload(store);
    if (compacted.removedSheetIds.length > 0) {
      writeAllAtomic(store);
    }
    return compacted;
  }

  function remapStudentIds(idMap: Record<string, string>): {
    updatedSheets: number;
    removedSheetIds: string[];
  } {
    const cleanMapEntries = Object.entries(idMap || {}).filter(
      ([oldId, newId]) => Boolean(oldId && newId && oldId !== newId)
    );
    if (cleanMapEntries.length === 0) {
      return { updatedSheets: 0, removedSheetIds: [] };
    }
    const remap = new Map<string, string>(cleanMapEntries);
    const store = readAll();
    let updatedSheets = 0;

    for (const sheet of store.sheets) {
      let sheetChanged = false;
      const nextEntries: Record<string, AttendanceStudentEntry> = {};
      for (const [sid, entry] of Object.entries(sheet.entries || {})) {
        const targetId = remap.get(sid) || sid;
        if (targetId !== sid) sheetChanged = true;
        const prev = nextEntries[targetId];
        const nextStatus = normalizeStatus(entry?.status);
        const nextNote = cleanStr(entry?.note, 200);
        if (!nextStatus && !nextNote) continue;
        if (!prev) {
          nextEntries[targetId] = { status: nextStatus, note: nextNote };
        } else {
          nextEntries[targetId] = {
            status: nextStatus || prev.status,
            note: nextNote || prev.note,
          };
        }
      }
      if (sheetChanged) {
        sheet.entries = nextEntries;
        updatedSheets++;
      }
    }

    for (const sheet of store.ekskulSheets || []) {
      let sheetChanged = false;
      const nextEntries: Record<string, AttendanceStudentEntry> = {};
      for (const [sid, entry] of Object.entries(sheet.entries || {})) {
        const targetId = remap.get(sid) || sid;
        if (targetId !== sid) sheetChanged = true;
        const prev = nextEntries[targetId];
        const nextStatus = normalizeStatus(entry?.status);
        const nextNote = cleanStr(entry?.note, 200);
        if (!nextStatus && !nextNote) continue;
        if (!prev) {
          nextEntries[targetId] = { status: nextStatus, note: nextNote };
        } else {
          nextEntries[targetId] = {
            status: nextStatus || prev.status,
            note: nextNote || prev.note,
          };
        }
      }
      if (sheetChanged) {
        sheet.entries = nextEntries;
        updatedSheets++;
      }
    }

    const compacted = compactDuplicateSheetsInPayload(store);
    if (updatedSheets > 0 || compacted.removedSheetIds.length > 0) {
      writeAllAtomic(store);
    }
    return {
      updatedSheets,
      removedSheetIds: compacted.removedSheetIds,
    };
  }

  function getStudentAttendanceSummary(
    studentId: string,
    extracurriculars: ExtracurricularActivity[] = []
  ): StudentAttendanceFullSummary {
    const cleanId = cleanStr(studentId, 128);
    const totals = {
      H: 0,
      S: 0,
      I: 0,
      A: 0,
      totalRecorded: 0,
      percentage: 0,
    };
    if (!cleanId) {
      return { totals, records: [], extracurriculars: [] };
    }

    const store = readAll();
    const records: StudentAttendanceFullSummary['records'] = [];

    const dedupClassSheets = new Map<string, AttendanceSheetRecord>();
    for (const sheet of store.sheets) {
      const key = `${sheet.date}::${normalizeRombelKey(sheet.rombel)}`;
      dedupClassSheets.set(key, mergeClassSheetRecords(dedupClassSheets.get(key), sheet));
    }

    for (const sheet of dedupClassSheets.values()) {
      const entry = sheet.entries?.[cleanId];
      if (!entry || !entry.status) continue;
      if (entry.status === 'H') totals.H++;
      else if (entry.status === 'S') totals.S++;
      else if (entry.status === 'I') totals.I++;
      else if (entry.status === 'A') totals.A++;
      totals.totalRecorded++;
      records.push({
        date: sheet.date,
        rombel: sheet.rombel,
        targetType: 'CLASS',
        targetName: `Kelas ${sheet.rombel}`,
        status: entry.status,
        note: entry.note || '',
      });
    }
    totals.percentage =
      totals.totalRecorded > 0
        ? Math.round((totals.H / totals.totalRecorded) * 1000) / 10
        : 0;

    const joinedEkskuls = extracurriculars.filter((act) =>
      act.memberStudentIds.includes(cleanId)
    );
    const ekskulStatsMap = new Map<
      string,
      { H: number; S: number; I: number; A: number; recorded: number }
    >();
    for (const act of joinedEkskuls) {
      ekskulStatsMap.set(act.id, { H: 0, S: 0, I: 0, A: 0, recorded: 0 });
    }

    const dedupEkskulSheets = new Map<string, ExtracurricularSheetRecord>();
    for (const sheet of store.ekskulSheets || []) {
      const key = `${sheet.date}::${sheet.ekskulId}`;
      dedupEkskulSheets.set(key, mergeEkskulSheetRecords(dedupEkskulSheets.get(key), sheet));
    }

    for (const sheet of dedupEkskulSheets.values()) {
      const entry = sheet.entries?.[cleanId];
      if (!entry || !entry.status) continue;
      const bucket = ekskulStatsMap.get(sheet.ekskulId);
      if (bucket) {
        if (entry.status === 'H') bucket.H++;
        else if (entry.status === 'S') bucket.S++;
        else if (entry.status === 'I') bucket.I++;
        else if (entry.status === 'A') bucket.A++;
        bucket.recorded++;
      }
      records.push({
        date: sheet.date,
        rombel: sheet.ekskulName,
        targetType: 'EXTRACURRICULAR',
        targetName: `Ekskul ${sheet.ekskulName}`,
        status: entry.status,
        note: entry.note || '',
      });
    }

    const ekskulSummaries = joinedEkskuls.map((act) => {
      const st = ekskulStatsMap.get(act.id) || {
        H: 0,
        S: 0,
        I: 0,
        A: 0,
        recorded: 0,
      };
      return {
        id: act.id,
        name: act.name,
        category: act.category,
        schedule: act.schedule,
        pembinaName: act.pembinaName,
        ...st,
        percentage:
          st.recorded > 0 ? Math.round((st.H / st.recorded) * 1000) / 10 : 0,
      };
    });

    records.sort((a, b) => b.date.localeCompare(a.date));
    return {
      totals,
      records: records.slice(0, 120),
      extracurriculars: ekskulSummaries,
    };
  }

  function applyDapodikHomeroomSyncBatch(
    items: Array<{
      rombel: string;
      teacherId: string | null;
      teacherName: string;
      teacherNip: string;
    }>
  ): {
    insertedCount: number;
    updatedCount: number;
    unchangedCount: number;
  } {
    const store = readAll();
    const nowIso = new Date().toISOString();
    let insertedCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    let changed = false;

    for (const item of items) {
      const cleanRombel = cleanStr(item.rombel, 80);
      if (!cleanRombel) continue;
      const targetKey = normalizeRombelKey(cleanRombel);
      const existingEntry = Object.entries(store.homerooms).find(
        ([k]) => normalizeRombelKey(k) === targetKey
      );

      const incomingTeacherName = cleanStr(item.teacherName, 160);
      const incomingTeacherId =
        typeof item.teacherId === 'string' && item.teacherId.trim()
          ? item.teacherId.trim()
          : null;
      const incomingTeacherNip = cleanStr(item.teacherNip, 50);

      if (!existingEntry) {
        store.homerooms[cleanRombel] = {
          rombel: cleanRombel,
          teacherId: incomingTeacherId,
          teacherName: incomingTeacherName,
          teacherNip: incomingTeacherNip,
          updatedAt: nowIso,
        };
        insertedCount++;
        changed = true;
        continue;
      }

      const [existingKey, existing] = existingEntry;
      const nextTeacherId = incomingTeacherId || existing.teacherId || null;
      const nextTeacherName = incomingTeacherName || cleanStr(existing.teacherName, 160);
      const nextTeacherNip = incomingTeacherNip || cleanStr(existing.teacherNip, 50);

      if (
        nextTeacherId === (existing.teacherId ?? null) &&
        nextTeacherName === cleanStr(existing.teacherName, 160) &&
        nextTeacherNip === cleanStr(existing.teacherNip, 50)
      ) {
        unchangedCount++;
        continue;
      }

      store.homerooms[existingKey] = {
        rombel: existing.rombel || cleanRombel,
        teacherId: nextTeacherId,
        teacherName: nextTeacherName,
        teacherNip: nextTeacherNip,
        updatedAt: nowIso,
      };
      updatedCount++;
      changed = true;
    }

    if (changed) {
      writeAllAtomic(store);
    }

    return {
      insertedCount,
      updatedCount,
      unchangedCount,
    };
  }

  function replaceFromBackupSnapshot(incoming: {
    homerooms?: Record<string, ClassHomeroomAssignment>;
  }): number {
    const store = readAll();
    if (incoming && typeof incoming.homerooms === 'object' && incoming.homerooms !== null) {
      const nextHomerooms: Record<string, ClassHomeroomAssignment> = {};
      for (const [k, rawHm] of Object.entries(incoming.homerooms)) {
        if (!rawHm || typeof rawHm !== 'object') continue;
        const rombel = cleanStr(rawHm.rombel || k, 80);
        if (!rombel) continue;
        nextHomerooms[rombel] = {
          rombel,
          teacherId:
            typeof rawHm.teacherId === 'string' && rawHm.teacherId.trim()
              ? rawHm.teacherId.trim()
              : null,
          teacherName: cleanStr(rawHm.teacherName, 160),
          teacherNip: cleanStr(rawHm.teacherNip, 50),
          updatedAt: cleanStr(rawHm.updatedAt, 64) || new Date().toISOString(),
        };
      }
      store.homerooms = nextHomerooms;
      writeAllAtomic(store);
    }
    return store.sheets.length;
  }

  return {
    getAllRaw,
    getSheet,
    getMonthlySheets,
    getClassSheetsInMonths,
    saveSheet,
    patchSheetEntries,
    getEkskulSheet,
    getEkskulMonthlySheets,
    getEkskulSheetsInMonths,
    patchEkskulSheetEntries,
    deleteEkskulSheetsForActivity,
    saveHomeroom,
    clearHomeroom,
    clearHomeroomsForTeacher,
    deleteSheet,
    restoreRawAttendance,
    compactDuplicateSheets,
    remapStudentIds,
    replaceFromBackupSnapshot,
    appendAuditLog,
    listAuditLogs,
    getStudentAttendanceSummary,
    applyDapodikHomeroomSyncBatch,
  };
}
