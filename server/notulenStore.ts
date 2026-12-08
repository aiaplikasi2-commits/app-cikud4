import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  NotulenInputPayload,
  NotulenPaperSize,
  NotulenParticipant,
  NotulenRecord,
} from '../src/types/notulen.ts';

export class NotulenStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanBodyText(val: unknown, maxLen = 30000): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function normalizeNotulenNumberKey(num: string): string {
  return num
    .trim()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function sanitizeNotulenPaperSize(val: unknown): NotulenPaperSize {
  return val === 'F4' ? 'F4' : 'A4';
}

export function sanitizeNotulenParticipants(
  raw: unknown
): NotulenParticipant[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: NotulenParticipant[] = [];
  for (const item of raw.slice(0, 150)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<NotulenParticipant>;
    const name = cleanStr(obj.name, 160);
    if (!name) continue;
    const teacherId = cleanStr(obj.teacherId, 128);
    const dedupKey = teacherId
      ? `T:${teacherId}`
      : `M:${name.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push({
      id: cleanStr(obj.id, 128) || crypto.randomUUID(),
      teacherId,
      name,
      role: cleanStr(obj.role, 120),
      nip: cleanStr(obj.nip, 60),
      source: obj.source === 'GURU' || Boolean(teacherId) ? 'GURU' : 'MANUAL',
    });
  }
  return out;
}

export function createNotulenStore(storageDir: string) {
  const notulenFile = path.resolve(storageDir, 'notulen.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): NotulenRecord[] {
    ensureDir();
    if (!fs.existsSync(notulenFile)) return [];
    try {
      const raw = fs.readFileSync(notulenFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as NotulenRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: NotulenRecord[]): void {
    ensureDir();
    const tempPath = `${notulenFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, notulenFile);
  }

  function getAllRaw(): NotulenRecord[] {
    return readAll();
  }

  function listNotulen(filters?: {
    search?: string;
    year?: string;
    month?: string;
  }): {
    totalAll: number;
    items: NotulenRecord[];
  } {
    const all = readAll();
    const search = (filters?.search || '').trim().toLowerCase();
    const yearFilter = (filters?.year || '').trim();
    const monthFilter = (filters?.month || '').trim();

    const filtered = all
      .filter((item) => {
        if (yearFilter && yearFilter !== 'ALL') {
          const itemYear = (item.meetingDate || '').slice(0, 4);
          if (itemYear !== yearFilter) return false;
        }
        if (monthFilter && monthFilter !== 'ALL') {
          const itemMonth = (item.meetingDate || '').slice(5, 7);
          if (itemMonth !== monthFilter.padStart(2, '0')) return false;
        }
        if (!search) return true;
        return (
          item.notulenNumber.toLowerCase().includes(search) ||
          item.title.toLowerCase().includes(search) ||
          item.meetingDate.toLowerCase().includes(search) ||
          item.meetingDay.toLowerCase().includes(search) ||
          item.leaderName.toLowerCase().includes(search) ||
          item.notulisName.toLowerCase().includes(search) ||
          item.location.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => {
        const dateCmp = (b.meetingDate || '').localeCompare(a.meetingDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (
          (Date.parse(b.updatedAt || b.createdAt) || 0) -
          (Date.parse(a.updatedAt || a.createdAt) || 0)
        );
      });

    return {
      totalAll: all.length,
      items: filtered,
    };
  }

  function getNotulenById(id: string): NotulenRecord {
    const all = readAll();
    const found = all.find((item) => item.id === id);
    if (!found) {
      throw new NotulenStoreError(404, 'Arsip notulen rapat tidak ditemukan.');
    }
    return found;
  }

  function validatePayload(
    payload: Partial<NotulenInputPayload>,
    all: NotulenRecord[],
    excludeId?: string
  ) {
    const notulenNumber = cleanStr(payload.notulenNumber, 120);
    const title = cleanStr(payload.title, 240);
    const meetingDate = cleanStr(payload.meetingDate, 30);
    const meetingDay = cleanStr(payload.meetingDay, 40);
    const meetingTime = cleanStr(payload.meetingTime, 80);
    const location = cleanStr(payload.location, 240);
    const leaderName = cleanStr(payload.leaderName, 160);
    const notulisName = cleanStr(payload.notulisName, 160);
    const discussion = cleanBodyText(payload.discussion, 30000);
    const decisions = cleanBodyText(payload.decisions, 12000);
    const followUp = cleanBodyText(payload.followUp, 12000);
    const notes = cleanBodyText(payload.notes, 6000);

    if (!notulenNumber) {
      throw new NotulenStoreError(400, 'Nomor notulen wajib diisi.');
    }
    if (!title) {
      throw new NotulenStoreError(400, 'Judul atau agenda rapat wajib diisi.');
    }
    if (!meetingDate) {
      throw new NotulenStoreError(400, 'Tanggal rapat wajib diisi.');
    }
    if (!leaderName) {
      throw new NotulenStoreError(400, 'Nama pimpinan rapat wajib diisi.');
    }
    if (!notulisName) {
      throw new NotulenStoreError(400, 'Nama notulis wajib diisi.');
    }
    if (!discussion) {
      throw new NotulenStoreError(400, 'Uraian pembahasan rapat wajib diisi.');
    }

    const numKey = normalizeNotulenNumberKey(notulenNumber);
    const duplicate = all.find(
      (item) =>
        item.id !== excludeId &&
        normalizeNotulenNumberKey(item.notulenNumber) === numKey
    );
    if (duplicate) {
      throw new NotulenStoreError(
        409,
        `Nomor notulen "${notulenNumber}" sudah terdaftar pada arsip (${duplicate.title}). Gunakan nomor berbeda agar tidak ganda.`
      );
    }

    return {
      notulenNumber,
      meetingDate,
      meetingDay,
      meetingTime,
      location,
      leaderTeacherId: cleanStr(payload.leaderTeacherId, 128),
      leaderName,
      leaderNip: cleanStr(payload.leaderNip, 60),
      leaderRole: cleanStr(payload.leaderRole, 120),
      notulisTeacherId: cleanStr(payload.notulisTeacherId, 128),
      notulisName,
      notulisNip: cleanStr(payload.notulisNip, 60),
      notulisRole: cleanStr(payload.notulisRole, 120),
      participants: sanitizeNotulenParticipants(payload.participants),
      title,
      discussion,
      decisions,
      followUp,
      notes,
      paperSize: sanitizeNotulenPaperSize(payload.paperSize),
      showKop: payload.showKop !== false,
      showSignatureAssets: Boolean(payload.showSignatureAssets),
    };
  }

  function createNotulen(
    payload: Partial<NotulenInputPayload>,
    createdByName = 'Operator'
  ): NotulenRecord {
    const all = readAll();
    const cleaned = validatePayload(payload, all);
    const now = new Date().toISOString();

    const record: NotulenRecord = {
      id: crypto.randomUUID(),
      ...cleaned,
      createdByName: cleanStr(createdByName, 120) || 'Operator',
      createdAt: now,
      updatedAt: now,
    };

    all.unshift(record);
    writeAllAtomic(all);
    return record;
  }

  function updateNotulen(
    id: string,
    payload: Partial<NotulenInputPayload>
  ): NotulenRecord {
    const all = readAll();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new NotulenStoreError(404, 'Arsip notulen rapat tidak ditemukan.');
    }

    const cleaned = validatePayload(payload, all, id);
    const now = new Date().toISOString();
    const prev = all[idx];

    const updated: NotulenRecord = {
      ...prev,
      ...cleaned,
      updatedAt: now,
    };

    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function deleteNotulen(id: string): void {
    const all = readAll();
    const next = all.filter((item) => item.id !== id);
    if (next.length === all.length) {
      throw new NotulenStoreError(404, 'Arsip notulen rapat tidak ditemukan.');
    }
    writeAllAtomic(next);
  }

  function restoreFromCloud(
    incomingItems: NotulenRecord[]
  ): { restored: number; updated: number } {
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return { restored: 0, updated: 0 };
    }
    const existing = readAll();
    const byId = new Map<string, NotulenRecord>(existing.map((r) => [r.id, r]));
    let restored = 0;
    let updated = 0;

    for (const raw of incomingItems) {
      if (!raw || typeof raw !== 'object') continue;
      const id = cleanStr(raw.id, 128);
      const title = cleanStr(raw.title, 240);
      if (!id || !title) continue;

      const cleanRec: NotulenRecord = {
        id,
        notulenNumber: cleanStr(raw.notulenNumber, 120) || '-',
        meetingDate: cleanStr(raw.meetingDate, 30),
        meetingDay: cleanStr(raw.meetingDay, 40),
        meetingTime: cleanStr(raw.meetingTime, 80),
        location: cleanStr(raw.location, 240),
        leaderTeacherId: cleanStr(raw.leaderTeacherId, 128),
        leaderName: cleanStr(raw.leaderName, 160),
        leaderNip: cleanStr(raw.leaderNip, 60),
        leaderRole: cleanStr(raw.leaderRole, 120),
        notulisTeacherId: cleanStr(raw.notulisTeacherId, 128),
        notulisName: cleanStr(raw.notulisName, 160),
        notulisNip: cleanStr(raw.notulisNip, 60),
        notulisRole: cleanStr(raw.notulisRole, 120),
        participants: sanitizeNotulenParticipants(raw.participants),
        title,
        discussion: cleanBodyText(raw.discussion, 30000),
        decisions: cleanBodyText(raw.decisions, 12000),
        followUp: cleanBodyText(raw.followUp, 12000),
        notes: cleanBodyText(raw.notes, 6000),
        paperSize: sanitizeNotulenPaperSize(raw.paperSize),
        showKop: raw.showKop !== false,
        showSignatureAssets: Boolean(raw.showSignatureAssets),
        createdByName: cleanStr(raw.createdByName, 120) || 'Operator',
        createdAt: cleanStr(raw.createdAt, 64) || new Date().toISOString(),
        updatedAt: cleanStr(raw.updatedAt, 64) || new Date().toISOString(),
      };

      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, cleanRec);
        restored += 1;
      } else {
        const prevTs = Date.parse(prev.updatedAt || prev.createdAt) || 0;
        const incTs = Date.parse(cleanRec.updatedAt || cleanRec.createdAt) || 0;
        if (incTs > prevTs) {
          byId.set(id, cleanRec);
          updated += 1;
        }
      }
    }

    if (restored > 0 || updated > 0) {
      writeAllAtomic(Array.from(byId.values()));
    }
    return { restored, updated };
  }

  return {
    getAllRaw,
    listNotulen,
    getNotulenById,
    createNotulen,
    updateNotulen,
    deleteNotulen,
    restoreFromCloud,
  };
}
