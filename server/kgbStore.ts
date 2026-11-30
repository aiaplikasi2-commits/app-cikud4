import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  KgbDashboardSummary,
  KgbDocumentMeta,
  KgbFileSyncPayload,
  KgbInputPayload,
  KgbOverviewResponse,
  KgbRecord,
  KgbReminderConfig,
  KgbReminderItem,
  KgbReminderStatus,
  KgbStoreSnapshot,
  KgbTeacherDetailResponse,
  KgbTeacherSummary,
} from '../src/types/kgb.ts';
import type { TeacherRecord } from '../src/types/teacher.ts';

export class KgbStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const DEFAULT_KGB_CONFIG: KgbReminderConfig = {
  cycleMonths: 24,
  reminderDaysBefore: 60,
  updatedAt: null,
};

export const KGB_ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

const MAX_KGB_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function cleanStr(val: unknown, maxLen = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidIsoDate(val: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function toNonNegativeNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const parsed = Number(val);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function computeKgbPercentage(before: number, after: number): number {
  if (!Number.isFinite(before) || before <= 0 || !Number.isFinite(after) || after < 0) {
    return 0;
  }
  return Math.round(((after - before) / before) * 10000) / 100;
}

export function addMonthsToIsoDate(isoDate: string, monthsToAdd: number): string | null {
  if (!isValidIsoDate(isoDate)) return null;
  const [yStr, mStr, dStr] = isoDate.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);

  const zeroBasedMonth = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(zeroBasedMonth / 12);
  const targetMonthZero = ((zeroBasedMonth % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonthZero + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, daysInTargetMonth);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonthZero + 1).padStart(
    2,
    '0'
  )}-${String(clampedDay).padStart(2, '0')}`;
}

export function getTodayJakartaIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const utcFrom = Date.UTC(fy, fm - 1, fd);
  const utcTo = Date.UTC(ty, tm - 1, td);
  return Math.round((utcTo - utcFrom) / 86400000);
}

export function sortKgbChronological(records: KgbRecord[]): KgbRecord[] {
  return records.slice().sort((a, b) => {
    const tmtCmp = (a.tmtKgb || '').localeCompare(b.tmtKgb || '');
    if (tmtCmp !== 0) return tmtCmp;
    const skDateCmp = (a.tanggalSk || '').localeCompare(b.tanggalSk || '');
    if (skDateCmp !== 0) return skDateCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

function verifyFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function normalizeConfig(raw?: Partial<KgbReminderConfig> | null): KgbReminderConfig {
  return {
    cycleMonths: clampInt(raw?.cycleMonths, 6, 120, DEFAULT_KGB_CONFIG.cycleMonths),
    reminderDaysBefore: clampInt(
      raw?.reminderDaysBefore,
      1,
      365,
      DEFAULT_KGB_CONFIG.reminderDaysBefore
    ),
    updatedAt:
      typeof raw?.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim()
        : null,
  };
}

function sanitizeDocMeta(raw: unknown): KgbDocumentMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<KgbDocumentMeta>;
  const filename = path.basename(cleanStr(obj.filename, 200));
  const mimeType = cleanStr(obj.mimeType, 80).toLowerCase();
  if (!filename || !KGB_ALLOWED_MIME_TO_EXT[mimeType]) return null;
  const fileId =
    cleanStr(obj.fileId, 128).replace(/[^a-zA-Z0-9_-]/g, '') ||
    filename.replace(/\.[^.]+$/, '');
  return {
    fileId,
    filename,
    originalName: cleanStr(obj.originalName, 200) || filename,
    mimeType,
    size: Math.max(0, Number(obj.size) || 0),
    uploadedAt: cleanStr(obj.uploadedAt, 64) || new Date().toISOString(),
  };
}

function sanitizeKgbRecord(raw: unknown): KgbRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<KgbRecord>;
  const id = cleanStr(obj.id, 128);
  const teacherId = cleanStr(obj.teacherId, 128);
  const nomorSk = cleanStr(obj.nomorSk, 120);
  const tanggalSk = cleanStr(obj.tanggalSk, 20);
  const tmtKgb = cleanStr(obj.tmtKgb, 20);
  if (!id || !teacherId || !nomorSk || !isValidIsoDate(tanggalSk) || !isValidIsoDate(tmtKgb)) {
    return null;
  }

  const gajiPokokSebelum = Math.max(0, Math.round(Number(obj.gajiPokokSebelum) || 0));
  const gajiPokokSesudah = Math.max(0, Math.round(Number(obj.gajiPokokSesudah) || 0));
  const totalGajiSebelum = toNonNegativeNum(obj.totalGajiSebelum);
  const totalGajiSesudah = toNonNegativeNum(obj.totalGajiSesudah);
  const nowIso = new Date().toISOString();

  return {
    id,
    teacherId,
    nomorSk,
    tanggalSk,
    tmtKgb,
    masaKerjaTahun: clampInt(obj.masaKerjaTahun, 0, 60, 0),
    masaKerjaBulan: clampInt(obj.masaKerjaBulan, 0, 11, 0),
    golonganSebelum: cleanStr(obj.golonganSebelum, 60),
    golonganSesudah: cleanStr(obj.golonganSesudah, 60),
    gajiPokokSebelum,
    gajiPokokSesudah,
    totalGajiSebelum,
    totalGajiSesudah,
    persentaseKenaikan: computeKgbPercentage(gajiPokokSebelum, gajiPokokSesudah),
    pejabatPenetap: cleanStr(obj.pejabatPenetap, 150),
    fileSk: sanitizeDocMeta(obj.fileSk),
    catatan: cleanStr(obj.catatan, 600),
    createdAt: cleanStr(obj.createdAt, 64) || nowIso,
    updatedAt: cleanStr(obj.updatedAt, 64) || nowIso,
  };
}

function buildTeacherSummary(
  teacherId: string,
  teacherRecords: KgbRecord[],
  config: KgbReminderConfig,
  todayIso: string
): KgbTeacherSummary {
  const sorted = sortKgbChronological(teacherRecords);
  const latestKgb = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const skYearSet = new Set<number>();
  for (const r of sorted) {
    const y = Number(r.tanggalSk.slice(0, 4));
    if (Number.isInteger(y) && y > 1900) skYearSet.add(y);
  }

  if (!latestKgb) {
    return {
      teacherId,
      totalKgb: 0,
      latestKgb: null,
      nextKgbDate: null,
      daysUntilNextKgb: null,
      reminderStatus: 'BELUM_ADA_KGB',
      skYears: [],
    };
  }

  const nextKgbDate = addMonthsToIsoDate(latestKgb.tmtKgb, config.cycleMonths);
  const daysUntilNextKgb = nextKgbDate ? diffDaysIso(todayIso, nextKgbDate) : null;

  let reminderStatus: KgbReminderStatus = 'AMAN';
  if (daysUntilNextKgb !== null) {
    if (daysUntilNextKgb <= 0) {
      reminderStatus = 'JATUH_TEMPO';
    } else if (daysUntilNextKgb <= config.reminderDaysBefore) {
      reminderStatus = 'MENDEKATI';
    }
  }

  return {
    teacherId,
    totalKgb: sorted.length,
    latestKgb,
    nextKgbDate,
    daysUntilNextKgb,
    reminderStatus,
    skYears: Array.from(skYearSet).sort((a, b) => b - a),
  };
}

export function createKgbStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'kgb-records.json');
  const kgbUploadsDir = path.resolve(storageDir, 'uploads', 'kgb');

  function ensureDirs(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
    if (!fs.existsSync(kgbUploadsDir)) {
      fs.mkdirSync(kgbUploadsDir, { recursive: true });
    }
  }

  function resolveConfinedUploadPath(filename: string): string | null {
    const base = path.basename(filename).trim();
    if (!base) return null;
    const full = path.resolve(kgbUploadsDir, base);
    if (!full.startsWith(kgbUploadsDir + path.sep)) return null;
    return full;
  }

  function removePhysicalFile(filename: string | undefined | null): void {
    if (!filename) return;
    const resolved = resolveConfinedUploadPath(filename);
    if (resolved && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  function readState(): KgbStoreSnapshot {
    ensureDirs();
    if (!fs.existsSync(dataFile)) {
      return {
        config: { ...DEFAULT_KGB_CONFIG },
        items: [],
        deletedIds: [],
        deletedFileIds: [],
      };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<KgbStoreSnapshot>;
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((x) => sanitizeKgbRecord(x))
            .filter((x): x is KgbRecord => Boolean(x))
        : [];
      const deletedIds = Array.isArray(parsed.deletedIds)
        ? Array.from(
            new Set(
              parsed.deletedIds
                .map((x) => cleanStr(x, 128))
                .filter(Boolean)
            )
          ).slice(-1500)
        : [];
      const deletedFileIds = Array.isArray(parsed.deletedFileIds)
        ? Array.from(
            new Set(
              parsed.deletedFileIds
                .map((x) => cleanStr(x, 128))
                .filter(Boolean)
            )
          ).slice(-1500)
        : [];

      // Keep metadata if file exists; if file missing locally wait for sync/restore without losing fileSk metadata
      return {
        config: normalizeConfig(parsed.config),
        items,
        deletedIds,
        deletedFileIds,
      };
    } catch {
      return {
        config: { ...DEFAULT_KGB_CONFIG },
        items: [],
        deletedIds: [],
        deletedFileIds: [],
      };
    }
  }

  function writeStateAtomic(state: KgbStoreSnapshot): void {
    ensureDirs();
    const normalized: KgbStoreSnapshot = {
      config: normalizeConfig(state.config),
      items: state.items,
      deletedIds: Array.from(new Set(state.deletedIds)).slice(-1500),
      deletedFileIds: Array.from(new Set(state.deletedFileIds)).slice(-1500),
    };
    const tempPath = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(normalized, null, 2), 'utf-8');
    fs.renameSync(tempPath, dataFile);
  }

  function validatePayload(input: Partial<KgbInputPayload>): KgbInputPayload {
    const nomorSk = cleanStr(input.nomorSk, 120);
    if (!nomorSk) {
      throw new KgbStoreError(400, 'Nomor SK Kenaikan Gaji Berkala wajib diisi.');
    }

    const tanggalSk = cleanStr(input.tanggalSk, 20);
    if (!isValidIsoDate(tanggalSk)) {
      throw new KgbStoreError(400, 'Tanggal SK wajib diisi dengan format tanggal valid.');
    }

    const tmtKgb = cleanStr(input.tmtKgb, 20);
    if (!isValidIsoDate(tmtKgb)) {
      throw new KgbStoreError(
        400,
        'Tanggal mulai berlaku (TMT KGB) wajib diisi dengan format tanggal valid.'
      );
    }

    const masaKerjaTahun = clampInt(input.masaKerjaTahun, 0, 60, -1);
    if (masaKerjaTahun < 0) {
      throw new KgbStoreError(400, 'Masa kerja golongan (tahun) tidak valid.');
    }
    const masaKerjaBulan = clampInt(input.masaKerjaBulan, 0, 11, -1);
    if (masaKerjaBulan < 0 || masaKerjaBulan > 11) {
      throw new KgbStoreError(400, 'Masa kerja golongan (bulan) harus antara 0 hingga 11.');
    }

    const gajiPokokSebelumRaw = Number(input.gajiPokokSebelum);
    if (!Number.isFinite(gajiPokokSebelumRaw) || gajiPokokSebelumRaw < 0) {
      throw new KgbStoreError(400, 'Gaji pokok sebelum kenaikan tidak valid.');
    }
    const gajiPokokSesudahRaw = Number(input.gajiPokokSesudah);
    if (!Number.isFinite(gajiPokokSesudahRaw) || gajiPokokSesudahRaw <= 0) {
      throw new KgbStoreError(
        400,
        'Gaji pokok setelah kenaikan wajib lebih besar dari 0.'
      );
    }

    const golonganSebelum = cleanStr(input.golonganSebelum, 60);
    const golonganSesudah = cleanStr(input.golonganSesudah, 60);
    if (!golonganSesudah) {
      throw new KgbStoreError(
        400,
        'Pangkat/Golongan setelah kenaikan wajib diisi.'
      );
    }

    const totalGajiSebelum =
      input.totalGajiSebelum === null ||
      input.totalGajiSebelum === undefined ||
      String(input.totalGajiSebelum).trim() === ''
        ? null
        : toNonNegativeNum(input.totalGajiSebelum);
    if (
      input.totalGajiSebelum !== null &&
      input.totalGajiSebelum !== undefined &&
      String(input.totalGajiSebelum).trim() !== '' &&
      totalGajiSebelum === null
    ) {
      throw new KgbStoreError(400, 'Total gaji sebelum kenaikan tidak valid.');
    }

    const totalGajiSesudah =
      input.totalGajiSesudah === null ||
      input.totalGajiSesudah === undefined ||
      String(input.totalGajiSesudah).trim() === ''
        ? null
        : toNonNegativeNum(input.totalGajiSesudah);
    if (
      input.totalGajiSesudah !== null &&
      input.totalGajiSesudah !== undefined &&
      String(input.totalGajiSesudah).trim() !== '' &&
      totalGajiSesudah === null
    ) {
      throw new KgbStoreError(400, 'Total gaji setelah kenaikan tidak valid.');
    }

    const pejabatPenetap = cleanStr(input.pejabatPenetap, 150);
    if (!pejabatPenetap) {
      throw new KgbStoreError(400, 'Pejabat yang menetapkan SK wajib diisi.');
    }

    return {
      nomorSk,
      tanggalSk,
      tmtKgb,
      masaKerjaTahun,
      masaKerjaBulan,
      golonganSebelum,
      golonganSesudah,
      gajiPokokSebelum: Math.round(gajiPokokSebelumRaw),
      gajiPokokSesudah: Math.round(gajiPokokSesudahRaw),
      totalGajiSebelum,
      totalGajiSesudah,
      pejabatPenetap,
      catatan: cleanStr(input.catatan, 600),
    };
  }

  function getOverview(teachers: TeacherRecord[]): KgbOverviewResponse {
    const state = readState();
    const todayIso = getTodayJakartaIso();
    const byTeacher = new Map<string, KgbRecord[]>();
    const golonganSet = new Set<string>();
    const skYearSet = new Set<number>();
    const tmtMonthSet = new Set<string>();

    for (const r of state.items) {
      if (!byTeacher.has(r.teacherId)) byTeacher.set(r.teacherId, []);
      byTeacher.get(r.teacherId)!.push(r);
      if (r.golonganSesudah) golonganSet.add(r.golonganSesudah);
      if (r.golonganSebelum) golonganSet.add(r.golonganSebelum);
      const y = Number(r.tanggalSk.slice(0, 4));
      if (Number.isInteger(y) && y > 1900) skYearSet.add(y);
      if (/^\d{4}-\d{2}/.test(r.tmtKgb)) tmtMonthSet.add(r.tmtKgb.slice(0, 7));
    }

    for (const t of teachers) {
      if (t.pangkatGolongan?.trim()) {
        golonganSet.add(t.pangkatGolongan.trim());
      }
    }

    const teacherSummaries: Record<string, KgbTeacherSummary> = {};
    const reminders: KgbReminderItem[] = [];
    let withKgbCount = 0;
    let withoutKgbCount = 0;
    let approachingCount = 0;

    for (const t of teachers) {
      const records = byTeacher.get(t.id) || [];
      const summary = buildTeacherSummary(t.id, records, state.config, todayIso);
      teacherSummaries[t.id] = summary;

      if (summary.totalKgb > 0) {
        withKgbCount++;
      } else {
        withoutKgbCount++;
      }

      if (
        (summary.reminderStatus === 'JATUH_TEMPO' ||
          summary.reminderStatus === 'MENDEKATI') &&
        summary.latestKgb &&
        summary.nextKgbDate &&
        summary.daysUntilNextKgb !== null
      ) {
        approachingCount++;
        reminders.push({
          teacherId: t.id,
          nama: t.nama,
          nip: t.nip,
          jabatan: t.jabatan?.trim() || t.jenisPtk?.trim() || '-',
          pangkatGolongan:
            summary.latestKgb.golonganSesudah || t.pangkatGolongan || '-',
          statusKepegawaian: t.statusKepegawaian || '-',
          latestSkNumber: summary.latestKgb.nomorSk,
          latestTmtKgb: summary.latestKgb.tmtKgb,
          latestGajiPokok: summary.latestKgb.gajiPokokSesudah,
          nextKgbDate: summary.nextKgbDate,
          daysUntilNextKgb: summary.daysUntilNextKgb,
          reminderStatus: summary.reminderStatus,
        });
      }
    }

    reminders.sort((a, b) => a.daysUntilNextKgb - b.daysUntilNextKgb);

    const dashboardSummary: KgbDashboardSummary = {
      totalTeachers: teachers.length,
      withKgbCount,
      withoutKgbCount,
      approachingCount,
    };

    return {
      summary: dashboardSummary,
      config: state.config,
      teacherSummaries,
      reminders,
      availableGolongan: Array.from(golonganSet).sort((a, b) =>
        a.localeCompare(b, 'id')
      ),
      availableSkYears: Array.from(skYearSet).sort((a, b) => b - a),
      tmtMonths: Array.from(tmtMonthSet).sort((a, b) => b.localeCompare(a)),
    };
  }

  function listTeacherKgb(
    teacherId: string,
    sortOrder: 'asc' | 'desc' = 'asc'
  ): KgbTeacherDetailResponse {
    const state = readState();
    const todayIso = getTodayJakartaIso();
    const rawRecords = state.items.filter((r) => r.teacherId === teacherId);
    const chronological = sortKgbChronological(rawRecords);
    const summary = buildTeacherSummary(teacherId, chronological, state.config, todayIso);
    const records = sortOrder === 'desc' ? chronological.slice().reverse() : chronological;
    return {
      config: state.config,
      summary,
      records,
    };
  }

  function getKgbById(id: string): KgbRecord {
    const state = readState();
    const found = state.items.find((r) => r.id === id);
    if (!found) {
      throw new KgbStoreError(404, 'Riwayat SK KGB tidak ditemukan.');
    }
    return found;
  }

  function createKgbRecord(
    teacherId: string,
    input: Partial<KgbInputPayload>
  ): KgbRecord {
    const payload = validatePayload(input);
    const state = readState();
    const nowIso = new Date().toISOString();
    const record: KgbRecord = {
      id: `kgb_${crypto.randomUUID()}`,
      teacherId,
      ...payload,
      persentaseKenaikan: computeKgbPercentage(
        payload.gajiPokokSebelum,
        payload.gajiPokokSesudah
      ),
      fileSk: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.items.push(record);
    state.deletedIds = state.deletedIds.filter((x) => x !== record.id);
    writeStateAtomic(state);
    return record;
  }

  function updateKgbRecord(
    id: string,
    input: Partial<KgbInputPayload>
  ): KgbRecord {
    const payload = validatePayload(input);
    const state = readState();
    const idx = state.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new KgbStoreError(404, 'Riwayat SK KGB tidak ditemukan.');
    }
    const existing = state.items[idx];
    const updated: KgbRecord = {
      ...existing,
      ...payload,
      id: existing.id,
      teacherId: existing.teacherId,
      persentaseKenaikan: computeKgbPercentage(
        payload.gajiPokokSebelum,
        payload.gajiPokokSesudah
      ),
      fileSk: existing.fileSk,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    state.items[idx] = updated;
    writeStateAtomic(state);
    return updated;
  }

  function deleteKgbRecord(id: string): {
    deletedId: string;
    deletedFileId: string | null;
  } {
    const state = readState();
    const idx = state.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new KgbStoreError(404, 'Riwayat SK KGB tidak ditemukan.');
    }
    const target = state.items[idx];
    let deletedFileId: string | null = null;
    if (target.fileSk) {
      removePhysicalFile(target.fileSk.filename);
      deletedFileId = target.fileSk.fileId;
      state.deletedFileIds.push(deletedFileId);
    }
    state.items.splice(idx, 1);
    state.deletedIds.push(id);
    writeStateAtomic(state);
    return { deletedId: id, deletedFileId };
  }

  function setKgbDocument(
    id: string,
    params: {
      buffer: Buffer;
      mimeType: string;
      originalName: string;
    }
  ): { record: KgbRecord; replacedFileId: string | null } {
    const mime = cleanStr(params.mimeType, 80).toLowerCase();
    const ext = KGB_ALLOWED_MIME_TO_EXT[mime];
    if (!ext) {
      throw new KgbStoreError(
        400,
        'Format file SK tidak didukung. Gunakan PDF, PNG, JPG, atau WEBP.'
      );
    }
    if (!Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
      throw new KgbStoreError(400, 'File dokumen SK kosong atau tidak terbaca.');
    }
    if (params.buffer.length > MAX_KGB_FILE_BYTES) {
      throw new KgbStoreError(
        400,
        'Ukuran dokumen SK maksimal 5 MB.'
      );
    }
    if (!verifyFileMagicBytes(params.buffer, mime)) {
      throw new KgbStoreError(
        400,
        'Isi file tidak cocok dengan format PDF atau gambar yang valid.'
      );
    }

    const state = readState();
    const idx = state.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new KgbStoreError(404, 'Riwayat SK KGB tidak ditemukan.');
    }

    const existing = state.items[idx];
    const previousFile = existing.fileSk;
    const fileId = `skfile_${crypto.randomUUID().replace(/-/g, '')}`;
    const filename = `${fileId}.${ext}`;
    const destPath = resolveConfinedUploadPath(filename);
    if (!destPath) {
      throw new KgbStoreError(400, 'Nama file dokumen SK tidak valid.');
    }

    const tempPath = `${destPath}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, params.buffer);
    fs.renameSync(tempPath, destPath);

    const safeOriginal =
      path
        .basename(cleanStr(params.originalName, 160))
        .replace(/[^\w.\-() ]+/g, '_') || filename;
    const nowIso = new Date().toISOString();
    const meta: KgbDocumentMeta = {
      fileId,
      filename,
      originalName: safeOriginal,
      mimeType: mime,
      size: params.buffer.length,
      uploadedAt: nowIso,
    };

    const updated: KgbRecord = {
      ...existing,
      fileSk: meta,
      updatedAt: nowIso,
    };
    state.items[idx] = updated;
    state.deletedFileIds = state.deletedFileIds.filter((x) => x !== fileId);

    let replacedFileId: string | null = null;
    if (previousFile) {
      replacedFileId = previousFile.fileId;
      state.deletedFileIds.push(previousFile.fileId);
    }

    writeStateAtomic(state);

    if (previousFile) {
      removePhysicalFile(previousFile.filename);
    }

    return { record: updated, replacedFileId };
  }

  function deleteKgbDocument(id: string): {
    record: KgbRecord;
    deletedFileId: string | null;
  } {
    const state = readState();
    const idx = state.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new KgbStoreError(404, 'Riwayat SK KGB tidak ditemukan.');
    }
    const existing = state.items[idx];
    if (!existing.fileSk) {
      return { record: existing, deletedFileId: null };
    }

    const prevFile = existing.fileSk;
    const updated: KgbRecord = {
      ...existing,
      fileSk: null,
      updatedAt: new Date().toISOString(),
    };
    state.items[idx] = updated;
    state.deletedFileIds.push(prevFile.fileId);
    writeStateAtomic(state);
    removePhysicalFile(prevFile.filename);

    return { record: updated, deletedFileId: prevFile.fileId };
  }

  function readKgbDocumentBuffer(id: string): {
    meta: KgbDocumentMeta;
    buffer: Buffer;
  } {
    const record = getKgbById(id);
    if (!record.fileSk) {
      throw new KgbStoreError(404, 'Belum ada dokumen SK yang diunggah untuk riwayat ini.');
    }
    const resolved = resolveConfinedUploadPath(record.fileSk.filename);
    if (!resolved || !fs.existsSync(resolved)) {
      throw new KgbStoreError(
        404,
        'File dokumen SK belum tersedia di server lokal. Coba sinkronkan Database Online.'
      );
    }
    return {
      meta: record.fileSk,
      buffer: fs.readFileSync(resolved),
    };
  }

  function updateReminderConfig(
    input: Partial<KgbReminderConfig>
  ): KgbReminderConfig {
    const state = readState();
    const cycleMonths = clampInt(
      input.cycleMonths,
      6,
      120,
      state.config.cycleMonths
    );
    const reminderDaysBefore = clampInt(
      input.reminderDaysBefore,
      1,
      365,
      state.config.reminderDaysBefore
    );
    const nextConfig: KgbReminderConfig = {
      cycleMonths,
      reminderDaysBefore,
      updatedAt: new Date().toISOString(),
    };
    state.config = nextConfig;
    writeStateAtomic(state);
    return nextConfig;
  }

  function cleanupForDeletedTeacher(teacherId: string): {
    deletedKgbIds: string[];
    deletedFileIds: string[];
  } {
    const state = readState();
    const toRemove = state.items.filter((r) => r.teacherId === teacherId);
    if (toRemove.length === 0) {
      return { deletedKgbIds: [], deletedFileIds: [] };
    }
    const deletedKgbIds: string[] = [];
    const deletedFileIds: string[] = [];
    for (const r of toRemove) {
      deletedKgbIds.push(r.id);
      state.deletedIds.push(r.id);
      if (r.fileSk) {
        removePhysicalFile(r.fileSk.filename);
        deletedFileIds.push(r.fileSk.fileId);
        state.deletedFileIds.push(r.fileSk.fileId);
      }
    }
    state.items = state.items.filter((r) => r.teacherId !== teacherId);
    writeStateAtomic(state);
    return { deletedKgbIds, deletedFileIds };
  }

  function getAllRaw(): KgbStoreSnapshot {
    return readState();
  }

  function exportFilePayloads(): KgbFileSyncPayload[] {
    const state = readState();
    const deletedFileSet = new Set(state.deletedFileIds);
    const payloads: KgbFileSyncPayload[] = [];
    for (const item of state.items) {
      if (!item.fileSk || deletedFileSet.has(item.fileSk.fileId)) continue;
      const resolved = resolveConfinedUploadPath(item.fileSk.filename);
      if (!resolved || !fs.existsSync(resolved)) continue;
      try {
        const buf = fs.readFileSync(resolved);
        const dataUrl = `data:${item.fileSk.mimeType};base64,${buf.toString('base64')}`;
        payloads.push({
          fileId: item.fileSk.fileId,
          kgbId: item.id,
          filename: item.fileSk.filename,
          originalName: item.fileSk.originalName,
          mimeType: item.fileSk.mimeType,
          size: buf.length,
          dataUrl,
          updatedAt: item.fileSk.uploadedAt || item.updatedAt,
        });
      } catch {
        // Skip unreadable file
      }
    }
    return payloads;
  }

  function restoreRawKgb(
    rawSnapshot: unknown,
    rawFiles?: unknown
  ): {
    configUpdated: boolean;
    restored: number;
    updated: number;
    filesRestored: number;
  } {
    if (!rawSnapshot || typeof rawSnapshot !== 'object') {
      return { configUpdated: false, restored: 0, updated: 0, filesRestored: 0 };
    }
    const incoming = rawSnapshot as Partial<KgbStoreSnapshot>;
    const state = readState();
    let configUpdated = false;
    let restored = 0;
    let updated = 0;
    let filesRestored = 0;

    if (incoming.config && typeof incoming.config === 'object') {
      const incomingCfg = normalizeConfig(incoming.config);
      const localTime = state.config.updatedAt
        ? Date.parse(state.config.updatedAt) || 0
        : 0;
      const incomingTime = incomingCfg.updatedAt
        ? Date.parse(incomingCfg.updatedAt) || 0
        : 0;
      if (incomingTime > localTime || (!state.config.updatedAt && incomingCfg.updatedAt)) {
        state.config = incomingCfg;
        configUpdated = true;
      }
    }

    const deletedSet = new Set(state.deletedIds);
    const deletedFileSet = new Set(state.deletedFileIds);
    const byId = new Map<string, number>();
    state.items.forEach((item, idx) => byId.set(item.id, idx));

    const incomingItems = Array.isArray(incoming.items) ? incoming.items : [];
    for (const rawItem of incomingItems) {
      const normalized = sanitizeKgbRecord(rawItem);
      if (!normalized) continue;
      if (deletedSet.has(normalized.id)) continue;
      if (normalized.fileSk && deletedFileSet.has(normalized.fileSk.fileId)) {
        normalized.fileSk = null;
      }

      const idx = byId.get(normalized.id);
      if (idx === undefined) {
        byId.set(normalized.id, state.items.length);
        state.items.push(normalized);
        restored++;
      } else {
        const existing = state.items[idx];
        const existingTime =
          Date.parse(existing.updatedAt || existing.createdAt) || 0;
        const incomingTime =
          Date.parse(normalized.updatedAt || normalized.createdAt) || 0;
        if (incomingTime > existingTime) {
          state.items[idx] = normalized;
          updated++;
        }
      }
    }

    if (Array.isArray(rawFiles)) {
      for (const rawFile of rawFiles) {
        if (!rawFile || typeof rawFile !== 'object') continue;
        const f = rawFile as Partial<KgbFileSyncPayload>;
        const fileId = cleanStr(f.fileId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
        if (!fileId || deletedFileSet.has(fileId)) continue;
        const dataUrl = String(f.dataUrl ?? '');
        const match =
          /^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
            dataUrl
          );
        if (!match) continue;
        const mimeType = match[1];
        const ext = KGB_ALLOWED_MIME_TO_EXT[mimeType];
        if (!ext) continue;
        const rawFilename = path.basename(cleanStr(f.filename, 160)) || `${fileId}.${ext}`;
        const safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_') || `${fileId}.${ext}`;
        const destPath = resolveConfinedUploadPath(safeFilename);
        if (!destPath) continue;
        if (fs.existsSync(destPath)) continue;

        const buf = Buffer.from(match[2], 'base64');
        if (
          buf.length === 0 ||
          buf.length > MAX_KGB_FILE_BYTES ||
          !verifyFileMagicBytes(buf, mimeType)
        ) {
          continue;
        }
        const tempPath = `${destPath}.${crypto.randomUUID()}.tmp`;
        fs.writeFileSync(tempPath, buf);
        fs.renameSync(tempPath, destPath);
        filesRestored++;
      }
    }

    if (configUpdated || restored > 0 || updated > 0) {
      writeStateAtomic(state);
    }

    return { configUpdated, restored, updated, filesRestored };
  }

  return {
    getOverview,
    listTeacherKgb,
    getKgbById,
    createKgbRecord,
    updateKgbRecord,
    deleteKgbRecord,
    setKgbDocument,
    deleteKgbDocument,
    readKgbDocumentBuffer,
    updateReminderConfig,
    cleanupForDeletedTeacher,
    getAllRaw,
    exportFilePayloads,
    restoreRawKgb,
  };
}
