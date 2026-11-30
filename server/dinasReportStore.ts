import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  DinasReportInputPayload,
  DinasReportRecord,
  DinasReportStatus,
} from '../src/types/dashboardInfo.ts';

export class DinasReportStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_STATUSES: DinasReportStatus[] = [
  'BELUM_DIKERJAKAN',
  'SEDANG_DIKERJAKAN',
  'SUDAH_SELESAI',
  'SUDAH_DIKIRIM',
];

function cleanStr(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeStatus(val: unknown): DinasReportStatus {
  const s = cleanStr(val, 40).toUpperCase();
  if (VALID_STATUSES.includes(s as DinasReportStatus)) {
    return s as DinasReportStatus;
  }
  return 'BELUM_DIKERJAKAN';
}

function normalizeIsoDate(val: unknown): string {
  const s = cleanStr(val, 20);
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new DinasReportStoreError(
      400,
      'Format tanggal batas waktu harus YYYY-MM-DD.'
    );
  }
  const [y, m, d] = s.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new DinasReportStoreError(400, 'Tanggal batas waktu tidak valid.');
  }
  return s;
}

export function createDinasReportStore(storageDir: string) {
  const filePath = path.resolve(storageDir, 'dinas-reports.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): DinasReportRecord[] {
    ensureDir();
    if (!fs.existsSync(filePath)) return [];
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DinasReportRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: DinasReportRecord[]): void {
    ensureDir();
    const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, filePath);
  }

  function listReports(): DinasReportRecord[] {
    return readAll().sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  }

  function createReport(input: Partial<DinasReportInputPayload>): DinasReportRecord {
    const documentName = cleanStr(input.documentName, 220);
    if (!documentName) {
      throw new DinasReportStoreError(
        400,
        'Nama dokumen atau laporan Dinas wajib diisi.'
      );
    }
    const deadlineDate = normalizeIsoDate(input.deadlineDate);
    const status = sanitizeStatus(input.status);
    const notes = cleanStr(input.notes, 500);
    const nowIso = new Date().toISOString();

    const record: DinasReportRecord = {
      id: crypto.randomUUID(),
      documentName,
      deadlineDate,
      status,
      notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const all = readAll();
    all.push(record);
    writeAllAtomic(all);
    return record;
  }

  function updateReport(
    id: string,
    input: Partial<DinasReportInputPayload>
  ): DinasReportRecord {
    const all = readAll();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new DinasReportStoreError(
        404,
        'Data laporan dokumen Dinas tidak ditemukan.'
      );
    }
    const existing = all[idx];
    const documentName =
      input.documentName !== undefined
        ? cleanStr(input.documentName, 220)
        : existing.documentName;
    if (!documentName) {
      throw new DinasReportStoreError(
        400,
        'Nama dokumen atau laporan Dinas wajib diisi.'
      );
    }
    const deadlineDate =
      input.deadlineDate !== undefined
        ? normalizeIsoDate(input.deadlineDate)
        : existing.deadlineDate;
    const status =
      input.status !== undefined
        ? sanitizeStatus(input.status)
        : existing.status;
    const notes =
      input.notes !== undefined ? cleanStr(input.notes, 500) : existing.notes;

    const updated: DinasReportRecord = {
      ...existing,
      documentName,
      deadlineDate,
      status,
      notes,
      updatedAt: new Date().toISOString(),
    };

    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function deleteReport(id: string): void {
    const all = readAll();
    const remaining = all.filter((item) => item.id !== id);
    if (remaining.length === all.length) {
      throw new DinasReportStoreError(
        404,
        'Data laporan dokumen Dinas tidak ditemukan.'
      );
    }
    writeAllAtomic(remaining);
  }

  return {
    listReports,
    createReport,
    updateReport,
    deleteReport,
  };
}
