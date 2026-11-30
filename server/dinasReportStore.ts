import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  DinasReportInputPayload,
  DinasReportRecord,
  DinasReportStatus,
} from '../src/types/dashboardInfo.ts';
import { getTodayJakartaIso } from './kgbStore.ts';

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

function normalizeIsoDate(val: unknown, fieldLabel = 'tanggal'): string {
  const s = cleanStr(val, 20);
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new DinasReportStoreError(
      400,
      `Format ${fieldLabel} harus YYYY-MM-DD.`
    );
  }
  const [y, m, d] = s.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new DinasReportStoreError(400, `Nilai ${fieldLabel} tidak valid.`);
  }
  return s;
}

function normalizeStoredRecord(raw: Partial<DinasReportRecord>): DinasReportRecord {
  const createdAt = cleanStr(raw.createdAt, 60) || new Date().toISOString();
  const reportDateRaw = cleanStr(raw.reportDate, 20);
  const reportDate = /^\d{4}-\d{2}-\d{2}$/.test(reportDateRaw)
    ? reportDateRaw
    : /^\d{4}-\d{2}-\d{2}/.test(createdAt)
      ? createdAt.slice(0, 10)
      : '';
  const deadlineRaw = cleanStr(raw.deadlineDate, 20);
  const sentRaw = cleanStr(raw.sentDate, 20);

  return {
    id: cleanStr(raw.id, 100) || crypto.randomUUID(),
    documentName: cleanStr(raw.documentName, 220),
    recipient: cleanStr(raw.recipient, 200),
    reportDate,
    deadlineDate: /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw) ? deadlineRaw : '',
    status: sanitizeStatus(raw.status),
    notes: cleanStr(raw.notes, 500),
    sentDate: /^\d{4}-\d{2}-\d{2}$/.test(sentRaw) ? sentRaw : '',
    createdAt,
    updatedAt: cleanStr(raw.updatedAt, 60) || createdAt,
  };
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
      return Array.isArray(parsed)
        ? parsed.map((item) => normalizeStoredRecord(item || {}))
        : [];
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
        'Nama laporan atau dokumen wajib diisi.'
      );
    }
    const recipient = cleanStr(input.recipient, 200);
    const todayIso = getTodayJakartaIso();
    const reportDate =
      input.reportDate !== undefined
        ? normalizeIsoDate(input.reportDate, 'tanggal dibuat') || todayIso
        : todayIso;
    const deadlineDate = normalizeIsoDate(
      input.deadlineDate,
      'tanggal deadline'
    );
    const status = sanitizeStatus(input.status);
    const notes = cleanStr(input.notes, 500);
    const explicitSentDate = normalizeIsoDate(
      input.sentDate,
      'tanggal pengiriman'
    );
    const sentDate =
      status === 'SUDAH_DIKIRIM'
        ? explicitSentDate || todayIso
        : explicitSentDate;
    const nowIso = new Date().toISOString();

    const record: DinasReportRecord = {
      id: crypto.randomUUID(),
      documentName,
      recipient,
      reportDate,
      deadlineDate,
      status,
      notes,
      sentDate,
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
        'Data laporan dokumen tidak ditemukan.'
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
        'Nama laporan atau dokumen wajib diisi.'
      );
    }
    const recipient =
      input.recipient !== undefined
        ? cleanStr(input.recipient, 200)
        : existing.recipient;
    const reportDate =
      input.reportDate !== undefined
        ? normalizeIsoDate(input.reportDate, 'tanggal dibuat')
        : existing.reportDate;
    const deadlineDate =
      input.deadlineDate !== undefined
        ? normalizeIsoDate(input.deadlineDate, 'tanggal deadline')
        : existing.deadlineDate;
    const status =
      input.status !== undefined
        ? sanitizeStatus(input.status)
        : existing.status;
    const notes =
      input.notes !== undefined ? cleanStr(input.notes, 500) : existing.notes;

    let sentDate = existing.sentDate;
    if (input.sentDate !== undefined) {
      sentDate = normalizeIsoDate(input.sentDate, 'tanggal pengiriman');
      if (status === 'SUDAH_DIKIRIM' && !sentDate) {
        sentDate = getTodayJakartaIso();
      }
    } else if (status === 'SUDAH_DIKIRIM') {
      sentDate = existing.sentDate || getTodayJakartaIso();
    } else if (input.status !== undefined) {
      sentDate = '';
    }

    const updated: DinasReportRecord = {
      ...existing,
      documentName,
      recipient,
      reportDate,
      deadlineDate,
      status,
      notes,
      sentDate,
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
