import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ExtracurricularActivity,
  ExtracurricularUpsertPayload,
} from '../src/types/attendance.ts';

export class ExtracurricularStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

interface ExtracurricularStoreFile {
  activities: ExtracurricularActivity[];
}

function cleanStr(val: unknown, maxLen = 200): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function normalizeNameKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function uniqueStringArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const clean = cleanStr(item, 128);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function createExtracurricularStore(storageDir: string) {
  const filePath = path.resolve(storageDir, 'extracurriculars.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): ExtracurricularStoreFile {
    ensureDir();
    if (!fs.existsSync(filePath)) {
      return { activities: [] };
    }
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ExtracurricularStoreFile>;
      const list = Array.isArray(parsed.activities) ? parsed.activities : [];
      return {
        activities: list.map((item) => ({
          id: cleanStr(item.id, 128),
          name: cleanStr(item.name, 160),
          category: cleanStr(item.category, 100),
          schedule: cleanStr(item.schedule, 160),
          location: cleanStr(item.location, 160),
          description: cleanStr(item.description, 400),
          pembinaTeacherId:
            typeof item.pembinaTeacherId === 'string' && item.pembinaTeacherId.trim()
              ? item.pembinaTeacherId.trim().slice(0, 128)
              : null,
          pembinaName: cleanStr(item.pembinaName, 160),
          pembinaNip: cleanStr(item.pembinaNip, 50),
          memberStudentIds: uniqueStringArray(item.memberStudentIds),
          active: item.active !== false,
          createdAt: cleanStr(item.createdAt, 64) || new Date().toISOString(),
          updatedAt: cleanStr(item.updatedAt, 64) || new Date().toISOString(),
        })),
      };
    } catch {
      return { activities: [] };
    }
  }

  function writeAllAtomic(data: ExtracurricularStoreFile): void {
    ensureDir();
    const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, filePath);
  }

  function getAllRaw(): ExtracurricularActivity[] {
    return readAll().activities.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  function getById(id: string): ExtracurricularActivity | null {
    const cleanId = cleanStr(id, 128);
    if (!cleanId) return null;
    return readAll().activities.find((a) => a.id === cleanId) || null;
  }

  function findByName(name: string): ExtracurricularActivity | null {
    const key = normalizeNameKey(name);
    if (!key) return null;
    return readAll().activities.find((a) => normalizeNameKey(a.name) === key) || null;
  }

  function isTeacherPembina(
    activity: ExtracurricularActivity,
    user: {
      id?: string;
      teacherRecordId?: string | null;
      fullName?: string;
      nip?: string;
    }
  ): boolean {
    const tid = cleanStr(user.teacherRecordId || '', 128);
    const uid = cleanStr(user.id || '', 128);
    if (activity.pembinaTeacherId) {
      if (tid && activity.pembinaTeacherId === tid) return true;
      if (uid && activity.pembinaTeacherId === uid) return true;
    }
    const cleanNip = cleanStr(user.nip || '', 50);
    if (cleanNip && activity.pembinaNip && activity.pembinaNip === cleanNip) {
      return true;
    }
    const uName = normalizeNameKey(user.fullName || '');
    const pName = normalizeNameKey(activity.pembinaName || '');
    return Boolean(uName && pName && uName === pName);
  }

  function listForUser(user: {
    role: string;
    id?: string;
    teacherRecordId?: string | null;
    fullName?: string;
    nip?: string;
    studentRecordId?: string | null;
  }): ExtracurricularActivity[] {
    const all = getAllRaw();
    if (
      user.role === 'OPERATOR' ||
      user.role === 'ADMIN_SISTEM' ||
      user.role === 'KEPALA_SEKOLAH' ||
      user.role === 'TATA_USAHA'
    ) {
      return all;
    }
    if (user.role === 'GURU') {
      return all.filter((act) => isTeacherPembina(act, user));
    }
    if (user.role === 'SISWA' && user.studentRecordId) {
      const sid = user.studentRecordId.trim();
      return all.filter((act) => act.memberStudentIds.includes(sid));
    }
    return [];
  }

  function createActivity(
    input: ExtracurricularUpsertPayload
  ): ExtracurricularActivity {
    const name = cleanStr(input.name, 160);
    if (!name) {
      throw new ExtracurricularStoreError(
        400,
        'Nama kegiatan ekstrakurikuler wajib diisi.'
      );
    }

    const store = readAll();
    const key = normalizeNameKey(name);
    if (store.activities.some((a) => normalizeNameKey(a.name) === key)) {
      throw new ExtracurricularStoreError(
        409,
        `Ekstrakurikuler "${name}" sudah terdaftar.`
      );
    }

    const nowIso = new Date().toISOString();
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);
    const id = `ekskul_${slug || 'kegiatan'}_${crypto.randomUUID().slice(0, 8)}`;

    const created: ExtracurricularActivity = {
      id,
      name,
      category: cleanStr(input.category, 100),
      schedule: cleanStr(input.schedule, 160),
      location: cleanStr(input.location, 160),
      description: cleanStr(input.description, 400),
      pembinaTeacherId:
        typeof input.pembinaTeacherId === 'string' && input.pembinaTeacherId.trim()
          ? input.pembinaTeacherId.trim().slice(0, 128)
          : null,
      pembinaName: cleanStr(input.pembinaName, 160),
      pembinaNip: cleanStr(input.pembinaNip, 50),
      memberStudentIds: uniqueStringArray(input.memberStudentIds),
      active: input.active !== false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.activities.push(created);
    writeAllAtomic(store);
    return created;
  }

  function updateActivity(
    id: string,
    input: ExtracurricularUpsertPayload
  ): ExtracurricularActivity {
    const cleanId = cleanStr(id, 128);
    const name = cleanStr(input.name, 160);
    if (!name) {
      throw new ExtracurricularStoreError(
        400,
        'Nama kegiatan ekstrakurikuler wajib diisi.'
      );
    }

    const store = readAll();
    const idx = store.activities.findIndex((a) => a.id === cleanId);
    if (idx < 0) {
      throw new ExtracurricularStoreError(
        404,
        'Kegiatan ekstrakurikuler tidak ditemukan.'
      );
    }

    const key = normalizeNameKey(name);
    if (
      store.activities.some(
        (a) => a.id !== cleanId && normalizeNameKey(a.name) === key
      )
    ) {
      throw new ExtracurricularStoreError(
        409,
        `Nama ekstrakurikuler "${name}" sudah digunakan kegiatan lain.`
      );
    }

    const prev = store.activities[idx];
    const updated: ExtracurricularActivity = {
      ...prev,
      name,
      category: cleanStr(input.category, 100),
      schedule: cleanStr(input.schedule, 160),
      location: cleanStr(input.location, 160),
      description: cleanStr(input.description, 400),
      pembinaTeacherId:
        typeof input.pembinaTeacherId === 'string' && input.pembinaTeacherId.trim()
          ? input.pembinaTeacherId.trim().slice(0, 128)
          : null,
      pembinaName: cleanStr(input.pembinaName, 160),
      pembinaNip: cleanStr(input.pembinaNip, 50),
      memberStudentIds: uniqueStringArray(input.memberStudentIds),
      active: input.active !== false,
      updatedAt: new Date().toISOString(),
    };

    store.activities[idx] = updated;
    writeAllAtomic(store);
    return updated;
  }

  function addMembersIfMissing(id: string, studentIds: string[]): ExtracurricularActivity | null {
    const cleanId = cleanStr(id, 128);
    const toAdd = uniqueStringArray(studentIds);
    if (!cleanId || toAdd.length === 0) return getById(cleanId);
    const store = readAll();
    const idx = store.activities.findIndex((a) => a.id === cleanId);
    if (idx < 0) return null;
    const prev = store.activities[idx];
    const nextMembers = uniqueStringArray([...prev.memberStudentIds, ...toAdd]);
    if (nextMembers.length === prev.memberStudentIds.length) {
      return prev;
    }
    const updated: ExtracurricularActivity = {
      ...prev,
      memberStudentIds: nextMembers,
      updatedAt: new Date().toISOString(),
    };
    store.activities[idx] = updated;
    writeAllAtomic(store);
    return updated;
  }

  function deleteActivity(id: string): ExtracurricularActivity {
    const cleanId = cleanStr(id, 128);
    const store = readAll();
    const removed = store.activities.find((a) => a.id === cleanId);
    if (!removed) {
      throw new ExtracurricularStoreError(
        404,
        'Kegiatan ekstrakurikuler tidak ditemukan.'
      );
    }
    store.activities = store.activities.filter((a) => a.id !== cleanId);
    writeAllAtomic(store);
    return removed;
  }

  function syncTeacherDetails(
    teacherId: string,
    nama: string,
    nip: string
  ): void {
    const cleanTid = cleanStr(teacherId, 128);
    if (!cleanTid) return;
    const store = readAll();
    let changed = false;
    const nowIso = new Date().toISOString();
    store.activities = store.activities.map((act) => {
      if (act.pembinaTeacherId !== cleanTid) return act;
      if (
        act.pembinaName === cleanStr(nama, 160) &&
        act.pembinaNip === cleanStr(nip, 50)
      ) {
        return act;
      }
      changed = true;
      return {
        ...act,
        pembinaName: cleanStr(nama, 160),
        pembinaNip: cleanStr(nip, 50),
        updatedAt: nowIso,
      };
    });
    if (changed) {
      writeAllAtomic(store);
    }
  }

  function mergeSnapshot(incoming: unknown[]): {
    restored: number;
    updated: number;
  } {
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return { restored: 0, updated: 0 };
    }
    const store = readAll();
    const byId = new Map<string, number>();
    store.activities.forEach((a, idx) => byId.set(a.id, idx));

    let restored = 0;
    let updated = 0;
    const nowIso = new Date().toISOString();

    for (const raw of incoming) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<ExtracurricularActivity>;
      const id = cleanStr(item.id, 128);
      const name = cleanStr(item.name, 160);
      if (!id || !name) continue;
      const normalized: ExtracurricularActivity = {
        id,
        name,
        category: cleanStr(item.category, 100),
        schedule: cleanStr(item.schedule, 160),
        location: cleanStr(item.location, 160),
        description: cleanStr(item.description, 400),
        pembinaTeacherId:
          typeof item.pembinaTeacherId === 'string' && item.pembinaTeacherId.trim()
            ? item.pembinaTeacherId.trim().slice(0, 128)
            : null,
        pembinaName: cleanStr(item.pembinaName, 160),
        pembinaNip: cleanStr(item.pembinaNip, 50),
        memberStudentIds: uniqueStringArray(item.memberStudentIds),
        active: item.active !== false,
        createdAt: cleanStr(item.createdAt, 64) || nowIso,
        updatedAt: cleanStr(item.updatedAt, 64) || nowIso,
      };
      const existingIdx = byId.get(id);
      if (existingIdx === undefined) {
        byId.set(id, store.activities.length);
        store.activities.push(normalized);
        restored++;
      } else {
        const prevTime = Date.parse(store.activities[existingIdx].updatedAt) || 0;
        const nextTime = Date.parse(normalized.updatedAt) || 0;
        if (nextTime > prevTime) {
          store.activities[existingIdx] = normalized;
          updated++;
        }
      }
    }

    if (restored > 0 || updated > 0) {
      writeAllAtomic(store);
    }
    return { restored, updated };
  }

  function remapStudentIds(idMap: Record<string, string>): number {
    const cleanEntries = Object.entries(idMap || {}).filter(
      ([oldId, newId]) => Boolean(oldId && newId && oldId !== newId)
    );
    if (cleanEntries.length === 0) return 0;
    const remap = new Map<string, string>(cleanEntries);
    const store = readAll();
    let updatedCount = 0;

    for (const act of store.activities) {
      const nextIds = uniqueStringArray(
        (act.memberStudentIds || []).map((id) => remap.get(id) || id)
      );
      if (
        nextIds.length !== (act.memberStudentIds || []).length ||
        nextIds.some((id, idx) => id !== act.memberStudentIds[idx])
      ) {
        act.memberStudentIds = nextIds;
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      writeAllAtomic(store);
    }
    return updatedCount;
  }

  return {
    getAllRaw,
    getById,
    findByName,
    isTeacherPembina,
    listForUser,
    createActivity,
    updateActivity,
    addMembersIfMissing,
    deleteActivity,
    syncTeacherDetails,
    mergeSnapshot,
    remapStudentIds,
  };
}
