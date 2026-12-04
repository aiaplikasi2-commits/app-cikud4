import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  normalizeSafeExternalUrl,
  type WorkLinkCategory,
  type WorkLinkInputPayload,
  type WorkLinkRecord,
  type WorkLinkStoreSnapshot,
} from '../src/types/workLink.ts';

export class WorkLinkStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_CATEGORIES = new Set<WorkLinkCategory>([
  'DAPODIK',
  'VERVAL',
  'DINAS',
  'KEPEGAWAIAN',
  'LAINNYA',
]);

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeCategory(val: unknown): WorkLinkCategory {
  const upper = String(val ?? '').trim().toUpperCase() as WorkLinkCategory;
  return VALID_CATEGORIES.has(upper) ? upper : 'LAINNYA';
}

export function createWorkLinkStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'work-links.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): WorkLinkStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return { items: [], deletedIds: [] };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<WorkLinkStoreSnapshot>;
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((item) => {
              const safeUrl = normalizeSafeExternalUrl(item?.url);
              const title = cleanStr(item?.title, 160);
              if (!item?.id || !title || !safeUrl) return null;
              return {
                id: cleanStr(item.id, 128),
                title,
                url: safeUrl,
                category: sanitizeCategory(item.category),
                notes: cleanStr(item.notes, 400),
                createdByName: cleanStr(item.createdByName, 120) || 'Operator',
                createdAt: cleanStr(item.createdAt, 64),
                updatedAt: cleanStr(item.updatedAt, 64),
              } satisfies WorkLinkRecord;
            })
            .filter((x): x is WorkLinkRecord => Boolean(x))
        : [];
      return {
        items,
        deletedIds: Array.isArray(parsed.deletedIds)
          ? parsed.deletedIds.map((d) => cleanStr(d, 128)).filter(Boolean)
          : [],
      };
    } catch {
      return { items: [], deletedIds: [] };
    }
  }

  function writeAllAtomic(data: WorkLinkStoreSnapshot): void {
    ensureDir();
    const tempPath = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, dataFile);
  }

  function listLinks(filters?: {
    category?: string;
    search?: string;
  }): {
    items: WorkLinkRecord[];
    total: number;
  } {
    const data = readAll();
    const catFilter = (filters?.category || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();

    const sorted = data.items
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

    const filtered = sorted.filter((item) => {
      if (catFilter && catFilter !== 'ALL' && item.category !== catFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.url} ${item.notes} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      items: filtered,
      total: data.items.length,
    };
  }

  function createLink(
    payload: Partial<WorkLinkInputPayload>,
    createdByName: string
  ): WorkLinkRecord {
    const title = cleanStr(payload.title, 160);
    if (!title) {
      throw new WorkLinkStoreError(400, 'Nama link pekerjaan wajib diisi.');
    }

    const safeUrl = normalizeSafeExternalUrl(payload.url);
    if (!safeUrl) {
      throw new WorkLinkStoreError(
        400,
        'Alamat URL tidak valid. Gunakan alamat web http:// atau https:// (maksimal 500 karakter).'
      );
    }

    const nowIso = new Date().toISOString();
    const id = `wlnk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const record: WorkLinkRecord = {
      id,
      title,
      url: safeUrl,
      category: sanitizeCategory(payload.category),
      notes: cleanStr(payload.notes, 400),
      createdByName: cleanStr(createdByName, 120) || 'Operator',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.items.push(record);
    data.deletedIds = data.deletedIds.filter((d) => d !== id);
    writeAllAtomic(data);

    return record;
  }

  function updateLink(
    id: string,
    payload: Partial<WorkLinkInputPayload>
  ): WorkLinkRecord {
    const data = readAll();
    const idx = data.items.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new WorkLinkStoreError(404, 'Link terkait tidak ditemukan.');
    }
    const existing = data.items[idx];

    const title =
      payload.title !== undefined ? cleanStr(payload.title, 160) : existing.title;
    if (!title) {
      throw new WorkLinkStoreError(400, 'Nama link pekerjaan wajib diisi.');
    }

    const safeUrl =
      payload.url !== undefined
        ? normalizeSafeExternalUrl(payload.url)
        : existing.url;
    if (!safeUrl) {
      throw new WorkLinkStoreError(
        400,
        'Alamat URL tidak valid. Gunakan alamat web http:// atau https:// (maksimal 500 karakter).'
      );
    }

    const updated: WorkLinkRecord = {
      ...existing,
      title,
      url: safeUrl,
      category:
        payload.category !== undefined
          ? sanitizeCategory(payload.category)
          : existing.category,
      notes:
        payload.notes !== undefined ? cleanStr(payload.notes, 400) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    data.items[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteLink(id: string): void {
    const data = readAll();
    const exists = data.items.some((i) => i.id === id);
    if (!exists) {
      throw new WorkLinkStoreError(404, 'Link terkait tidak ditemukan.');
    }
    data.items = data.items.filter((i) => i.id !== id);
    if (!data.deletedIds.includes(id)) {
      data.deletedIds.push(id);
    }
    writeAllAtomic(data);
  }

  function getSnapshot(): WorkLinkStoreSnapshot {
    return readAll();
  }

  function mergeSnapshot(
    incoming: Partial<WorkLinkStoreSnapshot> | undefined
  ): { restored: number; updated: number } {
    const current = readAll();
    const deletedSet = new Set([
      ...current.deletedIds,
      ...(Array.isArray(incoming?.deletedIds)
        ? incoming.deletedIds.map((d) => cleanStr(d, 128)).filter(Boolean)
        : []),
    ]);

    const byId = new Map<string, number>();
    current.items.forEach((item, idx) => byId.set(item.id, idx));

    let restored = 0;
    let updated = 0;

    for (const raw of incoming?.items || []) {
      const id = cleanStr(raw?.id, 128);
      const title = cleanStr(raw?.title, 160);
      const safeUrl = normalizeSafeExternalUrl(raw?.url);
      if (!id || !title || !safeUrl) continue;
      if (deletedSet.has(id)) continue;

      const sanitized: WorkLinkRecord = {
        id,
        title,
        url: safeUrl,
        category: sanitizeCategory(raw?.category),
        notes: cleanStr(raw?.notes, 400),
        createdByName: cleanStr(raw?.createdByName, 120) || 'Operator',
        createdAt: cleanStr(raw?.createdAt, 64),
        updatedAt: cleanStr(raw?.updatedAt, 64),
      };

      const idx = byId.get(id);
      if (idx === undefined) {
        byId.set(id, current.items.length);
        current.items.push(sanitized);
        restored++;
      } else {
        const prev = current.items[idx];
        const prevMs = Date.parse(prev.updatedAt || prev.createdAt) || 0;
        const incMs = Date.parse(sanitized.updatedAt || sanitized.createdAt) || 0;
        if (incMs > prevMs) {
          current.items[idx] = sanitized;
          updated++;
        }
      }
    }

    writeAllAtomic({
      items: current.items,
      deletedIds: Array.from(deletedSet),
    });

    return { restored, updated };
  }

  return {
    listLinks,
    createLink,
    updateLink,
    deleteLink,
    getSnapshot,
    mergeSnapshot,
  };
}
