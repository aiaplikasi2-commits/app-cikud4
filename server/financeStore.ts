import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  FinanceCategory,
  FinanceFundSource,
  FinanceInputPayload,
  FinanceListResponse,
  FinanceRecord,
  FinanceSummary,
  FinanceTxType,
} from '../src/types/finance.ts';

export class FinanceStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_TYPES = new Set<FinanceTxType>(['MASUK', 'KELUAR']);
const VALID_SOURCES = new Set<FinanceFundSource>([
  'BOS_REGULER',
  'BOP_DAERAH',
  'KOMITE',
  'LAINNYA',
]);
const VALID_CATEGORIES = new Set<FinanceCategory>([
  'OPERASIONAL_SEKOLAH',
  'BELANJA_BARANG_JASA',
  'BELANJA_MODAL_SARPRAS',
  'HONOR_PEGAWAI',
  'PEMELIHARAAN',
  'KEGIATAN_SISWA',
  'PENERIMAAN_DANA',
  'LAINNYA',
]);

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeDate(val: unknown): string {
  const s = cleanStr(val, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function sanitizeType(val: unknown): FinanceTxType {
  const s = String(val ?? '').trim().toUpperCase() as FinanceTxType;
  return VALID_TYPES.has(s) ? s : 'KELUAR';
}

function sanitizeFundSource(val: unknown): FinanceFundSource {
  const s = String(val ?? '').trim().toUpperCase() as FinanceFundSource;
  return VALID_SOURCES.has(s) ? s : 'BOS_REGULER';
}

function sanitizeCategory(val: unknown): FinanceCategory {
  const s = String(val ?? '').trim().toUpperCase() as FinanceCategory;
  return VALID_CATEGORIES.has(s) ? s : 'OPERASIONAL_SEKOLAH';
}

function computeSummary(records: FinanceRecord[]): FinanceSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const r of records) {
    if (r.type === 'MASUK') {
      totalIncome += r.amount;
    } else {
      totalExpense += r.amount;
    }
  }
  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    totalCount: records.length,
  };
}

export function createFinanceStore(storageDir: string) {
  const financeFile = path.resolve(storageDir, 'finance-entries.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): FinanceRecord[] {
    ensureDir();
    if (!fs.existsSync(financeFile)) return [];
    try {
      const raw = fs.readFileSync(financeFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as FinanceRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: FinanceRecord[]): void {
    ensureDir();
    const tempPath = `${financeFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, financeFile);
  }

  function sortRecords(records: FinanceRecord[]): FinanceRecord[] {
    return [...records].sort((a, b) => {
      if (a.txDate !== b.txDate) return b.txDate.localeCompare(a.txDate);
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }

  function list(filters?: {
    month?: string;
    fundSource?: string;
    type?: string;
    search?: string;
  }): FinanceListResponse {
    const all = sortRecords(readAll());
    const monthFilter = (filters?.month || '').trim();
    const sourceFilter = (filters?.fundSource || '').trim().toUpperCase();
    const typeFilter = (filters?.type || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();

    const filtered = all.filter((item) => {
      if (monthFilter && /^\d{4}-\d{2}$/.test(monthFilter)) {
        if (!item.txDate.startsWith(monthFilter)) return false;
      }
      if (sourceFilter && sourceFilter !== 'ALL' && item.fundSource !== sourceFilter) {
        return false;
      }
      if (typeFilter && typeFilter !== 'ALL' && item.type !== typeFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${item.description} ${item.proofNumber} ${item.notes} ${item.category} ${item.fundSource}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      entries: filtered,
      summary: computeSummary(filtered),
      overallSummary: computeSummary(all),
    };
  }

  function create(
    payload: Partial<FinanceInputPayload>,
    createdByName: string
  ): FinanceRecord {
    const txDate = sanitizeDate(payload.txDate);
    if (!txDate) {
      throw new FinanceStoreError(400, 'Tanggal transaksi wajib diisi (YYYY-MM-DD).');
    }
    const description = cleanStr(payload.description, 240);
    if (!description) {
      throw new FinanceStoreError(400, 'Uraian transaksi wajib diisi.');
    }
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000_000) {
      throw new FinanceStoreError(400, 'Nominal transaksi harus lebih dari 0.');
    }

    const now = new Date().toISOString();
    const record: FinanceRecord = {
      id: `fin_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      txDate,
      type: sanitizeType(payload.type),
      fundSource: sanitizeFundSource(payload.fundSource),
      category: sanitizeCategory(payload.category),
      description,
      proofNumber: cleanStr(payload.proofNumber, 80),
      amount: Math.round(amount),
      notes: cleanStr(payload.notes, 500),
      createdByName: cleanStr(createdByName, 120) || 'Operator',
      createdAt: now,
      updatedAt: now,
    };

    const records = readAll();
    records.push(record);
    writeAllAtomic(sortRecords(records));
    return record;
  }

  function update(
    id: string,
    payload: Partial<FinanceInputPayload>
  ): FinanceRecord {
    const records = readAll();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new FinanceStoreError(404, 'Transaksi keuangan tidak ditemukan.');
    }

    const existing = records[idx];
    const txDate =
      payload.txDate !== undefined ? sanitizeDate(payload.txDate) : existing.txDate;
    if (!txDate) {
      throw new FinanceStoreError(400, 'Tanggal transaksi wajib diisi (YYYY-MM-DD).');
    }

    const description =
      payload.description !== undefined
        ? cleanStr(payload.description, 240)
        : existing.description;
    if (!description) {
      throw new FinanceStoreError(400, 'Uraian transaksi wajib diisi.');
    }

    const amount =
      payload.amount !== undefined ? Number(payload.amount) : existing.amount;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000_000) {
      throw new FinanceStoreError(400, 'Nominal transaksi harus lebih dari 0.');
    }

    const updated: FinanceRecord = {
      ...existing,
      txDate,
      type: payload.type !== undefined ? sanitizeType(payload.type) : existing.type,
      fundSource:
        payload.fundSource !== undefined
          ? sanitizeFundSource(payload.fundSource)
          : existing.fundSource,
      category:
        payload.category !== undefined
          ? sanitizeCategory(payload.category)
          : existing.category,
      description,
      proofNumber:
        payload.proofNumber !== undefined
          ? cleanStr(payload.proofNumber, 80)
          : existing.proofNumber,
      amount: Math.round(amount),
      notes: payload.notes !== undefined ? cleanStr(payload.notes, 500) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    records[idx] = updated;
    writeAllAtomic(sortRecords(records));
    return updated;
  }

  function remove(id: string): void {
    const records = readAll();
    const filtered = records.filter((r) => r.id !== id);
    if (filtered.length === records.length) {
      throw new FinanceStoreError(404, 'Transaksi keuangan tidak ditemukan.');
    }
    writeAllAtomic(filtered);
  }

  function getAllRaw(): FinanceRecord[] {
    return sortRecords(readAll());
  }

  function mergeFromCloud(incoming: FinanceRecord[]): number {
    const existing = readAll();
    const map = new Map<string, FinanceRecord>(existing.map((r) => [r.id, r]));
    let added = 0;
    for (const item of incoming) {
      if (!item?.id || !item.description || !item.txDate) continue;
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, item);
        added++;
      } else if ((item.updatedAt || '') > (prev.updatedAt || '')) {
        map.set(item.id, item);
      }
    }
    if (added > 0 || incoming.length > 0) {
      writeAllAtomic(sortRecords(Array.from(map.values())));
    }
    return added;
  }

  return {
    list,
    create,
    update,
    remove,
    getAllRaw,
    mergeFromCloud,
  };
}
