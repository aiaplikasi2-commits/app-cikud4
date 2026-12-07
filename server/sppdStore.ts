import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  createEmptySppdTransitStage,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdBackPageData,
  type SppdFollower,
  type SppdInputPayload,
  type SppdRecord,
  type SppdTransitStage,
} from '../src/types/sppd.ts';

export class SppdStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim();
}

function cleanNum(val: unknown, fallback = 1): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(365, Math.round(num));
}

function normalizeNumberKey(sppdNumber: string): string {
  return sppdNumber.trim().replace(/\s+/g, ' ').toLowerCase();
}

const ID_MONTHS = [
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

function formatIsoDateToIndonesian(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return (isoDate || '').trim();
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = ID_MONTHS[monthIdx];
  if (!monthName) return isoDate;
  return `${day} ${monthName} ${year}`;
}

function sanitizeFollower(raw: unknown, idx: number): SppdFollower | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SppdFollower>;
  const name = cleanStr(obj.name);
  const birthDate = cleanStr(obj.birthDate);
  const notes = cleanStr(obj.notes);
  if (!name && !birthDate && !notes) return null;
  return {
    id: cleanStr(obj.id) || `follower-${idx + 1}-${crypto.randomUUID().slice(0, 8)}`,
    name: name.slice(0, 160),
    birthDate: birthDate.slice(0, 80),
    notes: notes.slice(0, 200),
  };
}

function sanitizeTransitStage(raw: unknown): SppdTransitStage {
  const empty = createEmptySppdTransitStage();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Partial<SppdTransitStage>;
  return {
    arrivedAt: cleanStr(obj.arrivedAt).slice(0, 200),
    arrivedDate: cleanStr(obj.arrivedDate).slice(0, 80),
    arrivedHeadTitle: (cleanStr(obj.arrivedHeadTitle) || 'Kepala').slice(0, 120),
    arrivedHeadName: cleanStr(obj.arrivedHeadName).slice(0, 160),
    arrivedHeadNip: cleanStr(obj.arrivedHeadNip).slice(0, 80),
    departedFrom: cleanStr(obj.departedFrom).slice(0, 200),
    departedTo: cleanStr(obj.departedTo).slice(0, 200),
    departedDate: cleanStr(obj.departedDate).slice(0, 80),
    departedHeadTitle: (cleanStr(obj.departedHeadTitle) || 'Kepala').slice(0, 120),
    departedHeadName: cleanStr(obj.departedHeadName).slice(0, 160),
    departedHeadNip: cleanStr(obj.departedHeadNip).slice(0, 80),
  };
}

function sanitizeBackPage(raw: unknown): SppdBackPageData {
  const obj =
    raw && typeof raw === 'object' ? (raw as Partial<SppdBackPageData>) : {};
  const s1: Record<string, unknown> =
    obj.stage1 && typeof obj.stage1 === 'object'
      ? (obj.stage1 as unknown as Record<string, unknown>)
      : {};
  const s6: Record<string, unknown> =
    obj.stage6 && typeof obj.stage6 === 'object'
      ? (obj.stage6 as unknown as Record<string, unknown>)
      : {};

  return {
    stage1: {
      departFrom: cleanStr(s1.departFrom).slice(0, 200),
      domicile: cleanStr(s1.domicile).slice(0, 300),
      destination: cleanStr(s1.destination).slice(0, 200),
      departDate: cleanStr(s1.departDate).slice(0, 80),
      signerTitle: cleanStr(s1.signerTitle).slice(0, 180),
      signerName: cleanStr(s1.signerName).slice(0, 160),
      signerNip: cleanStr(s1.signerNip).slice(0, 80),
    },
    stage2: sanitizeTransitStage(obj.stage2),
    stage3: sanitizeTransitStage(obj.stage3),
    stage4: sanitizeTransitStage(obj.stage4),
    stage5: sanitizeTransitStage(obj.stage5),
    stage6: {
      arrivedAt: cleanStr(s6.arrivedAt).slice(0, 200),
      arrivedDate: cleanStr(s6.arrivedDate).slice(0, 80),
      signerTitle: (
        cleanStr(s6.signerTitle) || 'Pejabat yang memberi perintah'
      ).slice(0, 180),
      signerName: cleanStr(s6.signerName).slice(0, 160),
      signerNip: cleanStr(s6.signerNip).slice(0, 80),
      examinationNote: (
        cleanStr(s6.examinationNote) || DEFAULT_SPPD_EXAMINATION_NOTE
      ).slice(0, 600),
    },
    section7Notes: cleanStr(obj.section7Notes).slice(0, 500),
  };
}

export function sanitizeSppdPayload(
  input: Partial<SppdInputPayload> | undefined
): SppdInputPayload {
  const durationDays = cleanNum(input?.durationDays, 1);
  const followers = Array.isArray(input?.followers)
    ? input.followers
        .map((item, idx) => sanitizeFollower(item, idx))
        .filter((item): item is SppdFollower => Boolean(item))
        .slice(0, 20)
    : [];

  const departurePlace = cleanStr(input?.departurePlace).slice(0, 200);
  const destinationPlace = cleanStr(input?.destinationPlace).slice(0, 200);
  const departureDate = cleanStr(input?.departureDate).slice(0, 40);
  const returnDate = cleanStr(input?.returnDate).slice(0, 40);
  const authorizingOfficer = cleanStr(input?.authorizingOfficer).slice(0, 240);
  const issuedPlace = cleanStr(input?.issuedPlace).slice(0, 120);
  const signerName = cleanStr(input?.signerName).slice(0, 160);
  const signerNip = cleanStr(input?.signerNip).slice(0, 80);
  const backPage = sanitizeBackPage(input?.backPage);

  if (departurePlace) {
    backPage.stage1.departFrom = departurePlace;
  }
  if (destinationPlace) {
    backPage.stage1.destination = destinationPlace;
  }
  if (departureDate) {
    backPage.stage1.departDate = formatIsoDateToIndonesian(departureDate);
  }
  if (!backPage.stage1.domicile && issuedPlace) {
    backPage.stage1.domicile = issuedPlace;
  }
  if (authorizingOfficer) {
    backPage.stage1.signerTitle = authorizingOfficer;
  }
  if (signerName) {
    backPage.stage1.signerName = signerName;
  }
  if (signerNip) {
    backPage.stage1.signerNip = signerNip;
  }

  return {
    sheetNumber: (cleanStr(input?.sheetNumber) || '01').slice(0, 30),
    codeNumber: cleanStr(input?.codeNumber).slice(0, 60),
    sppdNumber: cleanStr(input?.sppdNumber).slice(0, 120),
    teacherId:
      typeof input?.teacherId === 'string' && input.teacherId.trim()
        ? input.teacherId.trim().slice(0, 100)
        : null,
    authorizingOfficer,
    employeeName: cleanStr(input?.employeeName).slice(0, 180),
    employeeNip: cleanStr(input?.employeeNip).slice(0, 80),
    rankGrade: (cleanStr(input?.rankGrade) || '-').slice(0, 160),
    positionInstitution: cleanStr(input?.positionInstitution).slice(0, 200),
    travelCostLevel: cleanStr(input?.travelCostLevel).slice(0, 160),
    purpose: cleanStr(input?.purpose).slice(0, 600),
    transportMode: cleanStr(input?.transportMode).slice(0, 160),
    departurePlace,
    destinationPlace,
    departureDate,
    returnDate,
    durationDays,
    durationText: (cleanStr(input?.durationText) || `${durationDays} Hari`).slice(0, 60),
    followers,
    budgetSkpd: cleanStr(input?.budgetSkpd).slice(0, 200),
    budgetAccountCode: cleanStr(input?.budgetAccountCode).slice(0, 120),
    otherNotes: cleanStr(input?.otherNotes).slice(0, 500),
    issuedPlace,
    issuedDate: cleanStr(input?.issuedDate).slice(0, 40),
    signerPosition: cleanStr(input?.signerPosition).slice(0, 180),
    signerName,
    signerNip,
    showKop: input?.showKop !== false,
    showSignatureAssets: input?.showSignatureAssets !== false,
    backPage,
  };
}

export function createSppdStore(storageDir: string) {
  const sppdsFile = path.resolve(storageDir, 'sppds.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): SppdRecord[] {
    ensureDir();
    if (!fs.existsSync(sppdsFile)) return [];
    try {
      const raw = fs.readFileSync(sppdsFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as SppdRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: SppdRecord[]): void {
    ensureDir();
    const tempPath = `${sppdsFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, sppdsFile);
  }

  function getAllRaw(): SppdRecord[] {
    return readAll();
  }

  function computeNextSequenceNumber(records: SppdRecord[]): number {
    let maxSeq = records.length;
    for (const r of records) {
      const match = /\/(\d{1,4})(?:\/|$)/.exec(r.sppdNumber || '');
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    return maxSeq + 1;
  }

  function listSppds(filters?: { search?: string }): {
    totalAll: number;
    nextSequenceNumber: number;
    sppds: SppdRecord[];
  } {
    const all = readAll();
    const search = (filters?.search || '').trim().toLowerCase();

    const filtered = all
      .filter((item) => {
        if (!search) return true;
        return (
          item.sppdNumber.toLowerCase().includes(search) ||
          item.employeeName.toLowerCase().includes(search) ||
          item.employeeNip.toLowerCase().includes(search) ||
          item.destinationPlace.toLowerCase().includes(search) ||
          item.purpose.toLowerCase().includes(search) ||
          item.authorizingOfficer.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return {
      totalAll: all.length,
      nextSequenceNumber: computeNextSequenceNumber(all),
      sppds: filtered,
    };
  }

  function getSppdById(id: string): SppdRecord {
    const all = readAll();
    const found = all.find((item) => item.id === id);
    if (!found) {
      throw new SppdStoreError(404, 'Data SPPD tidak ditemukan.');
    }
    return found;
  }

  function validatePayload(
    input: Partial<SppdInputPayload>,
    all: SppdRecord[],
    excludeId?: string
  ): SppdInputPayload {
    const data = sanitizeSppdPayload(input);
    if (!data.sppdNumber) {
      throw new SppdStoreError(400, 'Nomor SPPD wajib diisi.');
    }
    const targetKey = normalizeNumberKey(data.sppdNumber);
    const duplicate = all.find(
      (item) =>
        item.id !== excludeId &&
        normalizeNumberKey(item.sppdNumber) === targetKey
    );
    if (duplicate) {
      throw new SppdStoreError(
        409,
        `Nomor SPPD "${data.sppdNumber}" sudah digunakan. Gunakan nomor surat yang berbeda.`
      );
    }
    if (!data.authorizingOfficer) {
      throw new SppdStoreError(
        400,
        'Pejabat berwenang yang memberi perintah wajib diisi.'
      );
    }
    if (!data.employeeName) {
      throw new SppdStoreError(
        400,
        'Nama pegawai yang melaksanakan perjalanan dinas wajib diisi.'
      );
    }
    if (!data.travelCostLevel) {
      throw new SppdStoreError(
        400,
        '3c. Tingkat biaya perjalanan dinas wajib diisi.'
      );
    }
    if (!data.purpose) {
      throw new SppdStoreError(400, 'Maksud perjalanan dinas wajib diisi.');
    }
    if (!data.destinationPlace) {
      throw new SppdStoreError(400, '6b. Tempat tujuan wajib diisi.');
    }
    if (!data.departureDate) {
      throw new SppdStoreError(400, '7b. Tanggal berangkat wajib diisi.');
    }
    if (!data.returnDate) {
      throw new SppdStoreError(
        400,
        '7c. Tanggal harus kembali / tiba di tempat baru wajib diisi.'
      );
    }
    if (!data.budgetAccountCode) {
      throw new SppdStoreError(400, '9b. Kode Rekening wajib diisi.');
    }
    if (!data.issuedDate) {
      throw new SppdStoreError(400, 'Tanggal dikeluarkan wajib diisi.');
    }
    return data;
  }

  function createSppd(input: Partial<SppdInputPayload>): SppdRecord {
    const all = readAll();
    const data = validatePayload(input, all);
    const nowIso = new Date().toISOString();

    const record: SppdRecord = {
      id: crypto.randomUUID(),
      ...data,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    all.push(record);
    writeAllAtomic(all);
    return record;
  }

  function updateSppd(
    id: string,
    input: Partial<SppdInputPayload>
  ): SppdRecord {
    const all = readAll();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new SppdStoreError(404, 'Data SPPD tidak ditemukan.');
    }

    const data = validatePayload(input, all, id);
    const existing = all[idx];
    const updated: SppdRecord = {
      ...data,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function deleteSppd(id: string): void {
    const all = readAll();
    const remaining = all.filter((item) => item.id !== id);
    if (remaining.length === all.length) {
      throw new SppdStoreError(404, 'Data SPPD tidak ditemukan.');
    }
    writeAllAtomic(remaining);
  }

  function restoreRawSppds(records: unknown[]): {
    restored: number;
    updated: number;
  } {
    if (!Array.isArray(records) || records.length === 0) {
      return { restored: 0, updated: 0 };
    }
    const all = readAll();
    const byId = new Map<string, number>();
    all.forEach((item, idx) => byId.set(item.id, idx));

    let restored = 0;
    let updated = 0;

    for (const raw of records) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<SppdRecord>;
      const id = String(item.id ?? '').trim();
      const sanitized = sanitizeSppdPayload(item);
      if (!id || !sanitized.sppdNumber || !sanitized.employeeName) continue;

      const nowIso = new Date().toISOString();
      const normalized: SppdRecord = {
        ...sanitized,
        id,
        createdAt: String(item.createdAt ?? '').trim() || nowIso,
        updatedAt: String(item.updatedAt ?? '').trim() || nowIso,
      };

      const existingIdx = byId.get(id);
      if (existingIdx === undefined) {
        const duplicateNum = all.some(
          (r) =>
            normalizeNumberKey(r.sppdNumber) ===
            normalizeNumberKey(normalized.sppdNumber)
        );
        if (duplicateNum) continue;
        byId.set(id, all.length);
        all.push(normalized);
        restored++;
      } else {
        const existing = all[existingIdx];
        const existingTime =
          Date.parse(existing.updatedAt || existing.createdAt) || 0;
        const incomingTime =
          Date.parse(normalized.updatedAt || normalized.createdAt) || 0;
        if (incomingTime > existingTime) {
          all[existingIdx] = normalized;
          updated++;
        }
      }
    }

    if (restored > 0 || updated > 0) {
      writeAllAtomic(all);
    }

    return { restored, updated };
  }

  return {
    getAllRaw,
    restoreRawSppds,
    listSppds,
    getSppdById,
    createSppd,
    updateSppd,
    deleteSppd,
  };
}
