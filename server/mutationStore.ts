import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  DEFAULT_NIPD_CONFIG,
  type NipdConfig,
  type NipdYearFormat,
  type StudentMutationInputPayload,
  type StudentMutationListResponse,
  type StudentMutationRecord,
  type StudentMutationStoreSnapshot,
  type StudentMutationType,
} from '../src/types/mutation.ts';
import { getTodayJakartaIso } from './kgbStore.ts';

export class MutationStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanIsoDate(val: unknown): string {
  const s = cleanStr(val, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function sanitizeYearFormat(val: unknown): NipdYearFormat {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'NONE' || s === 'YYYY') return s;
  return 'YY';
}

function sanitizeConfig(input: Partial<NipdConfig> | undefined): NipdConfig {
  const digitsNum = Number(input?.digits);
  const digits = Number.isInteger(digitsNum)
    ? Math.max(3, Math.min(6, digitsNum))
    : DEFAULT_NIPD_CONFIG.digits;

  const seqNum = Number(input?.nextSequence);
  const nextSequence = Number.isInteger(seqNum) && seqNum >= 1 ? seqNum : 1;

  return {
    prefix: cleanStr(input?.prefix, 20),
    separator: cleanStr(input?.separator, 5),
    yearFormat: sanitizeYearFormat(input?.yearFormat),
    digits,
    nextSequence,
    autoGenerateOnAccept:
      typeof input?.autoGenerateOnAccept === 'boolean'
        ? input.autoGenerateOnAccept
        : true,
    updatedAt: cleanStr(input?.updatedAt, 64) || null,
  };
}

export function formatNipdValue(
  seq: number,
  config: NipdConfig,
  refYear?: number
): string {
  const year = refYear ?? new Date().getFullYear();
  const parts: string[] = [];
  if (config.prefix.trim()) parts.push(config.prefix.trim());
  if (config.yearFormat === 'YY') {
    parts.push(String(year).slice(-2));
  } else if (config.yearFormat === 'YYYY') {
    parts.push(String(year));
  }
  const seqStr = String(Math.max(1, seq)).padStart(config.digits, '0');
  if (config.separator) {
    return [...parts, seqStr].join(config.separator);
  }
  return `${parts.join('')}${seqStr}`;
}

export function createMutationStore(storageDir: string) {
  const mutationFile = path.resolve(storageDir, 'student-mutations.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): StudentMutationStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(mutationFile)) {
      return {
        config: { ...DEFAULT_NIPD_CONFIG },
        items: [],
      };
    }
    try {
      const raw = fs.readFileSync(mutationFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StudentMutationStoreSnapshot>;
      return {
        config: sanitizeConfig(parsed.config),
        items: Array.isArray(parsed.items) ? parsed.items : [],
      };
    } catch {
      return {
        config: { ...DEFAULT_NIPD_CONFIG },
        items: [],
      };
    }
  }

  function writeAllAtomic(data: StudentMutationStoreSnapshot): void {
    ensureDir();
    const tempPath = `${mutationFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, mutationFile);
  }

  function getConfig(): NipdConfig {
    return readAll().config;
  }

  function updateConfig(input: Partial<NipdConfig>): NipdConfig {
    const data = readAll();
    const nextConfig: NipdConfig = {
      ...sanitizeConfig({
        ...data.config,
        ...input,
      }),
      updatedAt: new Date().toISOString(),
    };
    data.config = nextConfig;
    writeAllAtomic(data);
    return nextConfig;
  }

  function buildUsedNipdSet(
    studentNipds: string[],
    mutationItems: StudentMutationRecord[]
  ): Set<string> {
    const set = new Set<string>();
    for (const n of studentNipds) {
      const clean = n.trim().toLowerCase();
      if (clean) set.add(clean);
    }
    for (const m of mutationItems) {
      const clean = (m.nipd || '').trim().toLowerCase();
      if (clean) set.add(clean);
    }
    return set;
  }

  function findNextAvailableNipd(
    existingStudentNipds: string[],
    refYear?: number
  ): { nipd: string; sequence: number; config: NipdConfig } {
    const data = readAll();
    const used = buildUsedNipdSet(existingStudentNipds, data.items);
    let seq = Math.max(1, data.config.nextSequence);
    let candidate = formatNipdValue(seq, data.config, refYear);
    let guard = 0;
    while (used.has(candidate.toLowerCase()) && guard < 10_000) {
      seq++;
      candidate = formatNipdValue(seq, data.config, refYear);
      guard++;
    }
    return { nipd: candidate, sequence: seq, config: data.config };
  }

  function allocateNextNipd(
    existingStudentNipds: string[],
    refYear?: number
  ): string {
    const data = readAll();
    const used = buildUsedNipdSet(existingStudentNipds, data.items);
    let seq = Math.max(1, data.config.nextSequence);
    let candidate = formatNipdValue(seq, data.config, refYear);
    let guard = 0;
    while (used.has(candidate.toLowerCase()) && guard < 10_000) {
      seq++;
      candidate = formatNipdValue(seq, data.config, refYear);
      guard++;
    }
    data.config = {
      ...data.config,
      nextSequence: seq + 1,
      updatedAt: new Date().toISOString(),
    };
    writeAllAtomic(data);
    return candidate;
  }

  function listMutations(filters?: {
    type?: string;
    startDate?: string;
    endDate?: string;
    academicYear?: string;
    targetClass?: string;
    search?: string;
  }): StudentMutationListResponse {
    const data = readAll();
    const items = data.items;

    const totalAll = items.length;
    const totalMasuk = items.filter((i) => i.mutationType === 'MASUK').length;
    const totalKeluar = items.filter((i) => i.mutationType === 'KELUAR').length;

    const yearSet = new Set<string>();
    const classSet = new Set<string>();
    for (const item of items) {
      if (item.academicYear?.trim()) yearSet.add(item.academicYear.trim());
      if (item.targetClass?.trim()) classSet.add(item.targetClass.trim());
    }

    const typeFilter = (filters?.type || '').trim().toUpperCase();
    const startDate = cleanIsoDate(filters?.startDate);
    const endDate = cleanIsoDate(filters?.endDate);
    const academicYear = cleanStr(filters?.academicYear, 40).toLowerCase();
    const targetClass = cleanStr(filters?.targetClass, 80)
      .replace(/\s+/g, ' ')
      .toLowerCase();
    const q = (filters?.search || '').trim().toLowerCase();

    const filtered = items
      .filter((item) => {
        if (
          (typeFilter === 'MASUK' || typeFilter === 'KELUAR') &&
          item.mutationType !== typeFilter
        ) {
          return false;
        }
        if (startDate && item.mutationDate && item.mutationDate < startDate) {
          return false;
        }
        if (endDate && item.mutationDate && item.mutationDate > endDate) {
          return false;
        }
        if (
          academicYear &&
          academicYear !== 'all' &&
          (item.academicYear || '').trim().toLowerCase() !== academicYear
        ) {
          return false;
        }
        if (
          targetClass &&
          targetClass !== 'all' &&
          (item.targetClass || '').trim().replace(/\s+/g, ' ').toLowerCase() !==
            targetClass
        ) {
          return false;
        }
        if (q) {
          const hay = [
            item.studentName,
            item.nisn,
            item.nipd,
            item.originSchool,
            item.destinationSchool,
            item.targetClass,
            item.letterNumber,
            item.reasonOrNote,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.mutationDate !== b.mutationDate) {
          return (b.mutationDate || '').localeCompare(a.mutationDate || '');
        }
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    return {
      items: filtered,
      summary: {
        totalAll,
        totalMasuk,
        totalKeluar,
        filteredCount: filtered.length,
        filteredMasuk: filtered.filter((i) => i.mutationType === 'MASUK').length,
        filteredKeluar: filtered.filter((i) => i.mutationType === 'KELUAR').length,
      },
      academicYears: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
      classes: Array.from(classSet).sort((a, b) =>
        a.localeCompare(b, 'id', { numeric: true })
      ),
      config: data.config,
    };
  }

  function upsertFromLetterMutation(params: {
    mutationType: StudentMutationType;
    studentId: string | null;
    studentName: string;
    nisn?: string;
    nipd?: string;
    birthPlace?: string;
    birthDate?: string;
    gender?: string;
    originSchool?: string;
    destinationSchool?: string;
    mutationDate?: string;
    academicYear?: string;
    targetClass?: string;
    letterId: string;
    letterNumber: string;
    reasonOrNote?: string;
    createdByName?: string;
  }): StudentMutationRecord {
    const data = readAll();
    const nowIso = new Date().toISOString();
    const existingIdx = data.items.findIndex((i) => i.letterId === params.letterId);

    const record: StudentMutationRecord = {
      id:
        existingIdx !== -1
          ? data.items[existingIdx].id
          : `mut_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      mutationType: params.mutationType,
      studentId: cleanStr(params.studentId, 128) || null,
      studentName: cleanStr(params.studentName, 200) || 'Siswa',
      nisn: cleanStr(params.nisn, 40),
      nipd: cleanStr(params.nipd, 40),
      birthPlace: cleanStr(params.birthPlace, 120),
      birthDate: cleanStr(params.birthDate, 40),
      gender: cleanStr(params.gender, 20),
      originSchool: cleanStr(params.originSchool, 200),
      destinationSchool: cleanStr(params.destinationSchool, 200),
      mutationDate: cleanIsoDate(params.mutationDate) || getTodayJakartaIso(),
      academicYear: cleanStr(params.academicYear, 40),
      targetClass: cleanStr(params.targetClass, 80),
      letterId: cleanStr(params.letterId, 128) || null,
      letterNumber: cleanStr(params.letterNumber, 120),
      reasonOrNote: cleanStr(params.reasonOrNote, 500),
      createdByName:
        cleanStr(params.createdByName, 120) ||
        (existingIdx !== -1 ? data.items[existingIdx].createdByName : 'Operator'),
      createdAt:
        existingIdx !== -1 ? data.items[existingIdx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx !== -1) {
      data.items[existingIdx] = record;
    } else {
      data.items.push(record);
    }

    writeAllAtomic(data);
    return record;
  }

  function createManualMutation(
    input: Partial<StudentMutationInputPayload>,
    actorName: string
  ): StudentMutationRecord {
    const mutationType: StudentMutationType =
      String(input.mutationType ?? '').trim().toUpperCase() === 'KELUAR'
        ? 'KELUAR'
        : 'MASUK';
    const studentName = cleanStr(input.studentName, 200);
    if (!studentName) {
      throw new MutationStoreError(400, 'Nama lengkap siswa wajib diisi.');
    }

    const data = readAll();
    const nowIso = new Date().toISOString();
    const record: StudentMutationRecord = {
      id: `mut_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      mutationType,
      studentId: cleanStr(input.studentId, 128) || null,
      studentName,
      nisn: cleanStr(input.nisn, 40),
      nipd: cleanStr(input.nipd, 40),
      birthPlace: cleanStr(input.birthPlace, 120),
      birthDate: cleanStr(input.birthDate, 40),
      gender: cleanStr(input.gender, 20),
      originSchool: cleanStr(input.originSchool, 200),
      destinationSchool: cleanStr(input.destinationSchool, 200),
      mutationDate: cleanIsoDate(input.mutationDate) || getTodayJakartaIso(),
      academicYear: cleanStr(input.academicYear, 40),
      targetClass: cleanStr(input.targetClass, 80),
      letterId: cleanStr(input.letterId, 128) || null,
      letterNumber: cleanStr(input.letterNumber, 120),
      reasonOrNote: cleanStr(input.reasonOrNote, 500),
      createdByName: cleanStr(actorName, 120) || 'Operator',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    data.items.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateMutationRecord(
    id: string,
    input: Partial<StudentMutationInputPayload>
  ): StudentMutationRecord {
    const data = readAll();
    const idx = data.items.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new MutationStoreError(404, 'Data rekap mutasi tidak ditemukan.');
    }
    const existing = data.items[idx];
    const updated: StudentMutationRecord = {
      ...existing,
      studentName:
        input.studentName !== undefined
          ? cleanStr(input.studentName, 200) || existing.studentName
          : existing.studentName,
      nisn: input.nisn !== undefined ? cleanStr(input.nisn, 40) : existing.nisn,
      nipd: input.nipd !== undefined ? cleanStr(input.nipd, 40) : existing.nipd,
      birthPlace:
        input.birthPlace !== undefined
          ? cleanStr(input.birthPlace, 120)
          : existing.birthPlace,
      birthDate:
        input.birthDate !== undefined
          ? cleanStr(input.birthDate, 40)
          : existing.birthDate,
      gender: input.gender !== undefined ? cleanStr(input.gender, 20) : existing.gender,
      originSchool:
        input.originSchool !== undefined
          ? cleanStr(input.originSchool, 200)
          : existing.originSchool,
      destinationSchool:
        input.destinationSchool !== undefined
          ? cleanStr(input.destinationSchool, 200)
          : existing.destinationSchool,
      mutationDate:
        input.mutationDate !== undefined
          ? cleanIsoDate(input.mutationDate) || existing.mutationDate
          : existing.mutationDate,
      academicYear:
        input.academicYear !== undefined
          ? cleanStr(input.academicYear, 40)
          : existing.academicYear,
      targetClass:
        input.targetClass !== undefined
          ? cleanStr(input.targetClass, 80)
          : existing.targetClass,
      letterNumber:
        input.letterNumber !== undefined
          ? cleanStr(input.letterNumber, 120)
          : existing.letterNumber,
      reasonOrNote:
        input.reasonOrNote !== undefined
          ? cleanStr(input.reasonOrNote, 500)
          : existing.reasonOrNote,
      updatedAt: new Date().toISOString(),
    };
    data.items[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteMutation(id: string): void {
    const data = readAll();
    const next = data.items.filter((i) => i.id !== id);
    if (next.length === data.items.length) {
      throw new MutationStoreError(404, 'Data rekap mutasi tidak ditemukan.');
    }
    data.items = next;
    writeAllAtomic(data);
  }

  function deleteByLetterId(letterId: string): string | null {
    const data = readAll();
    const target = data.items.find((i) => i.letterId === letterId);
    if (!target) return null;
    data.items = data.items.filter((i) => i.id !== target.id);
    writeAllAtomic(data);
    return target.id;
  }

  function getSnapshot(): StudentMutationStoreSnapshot {
    return readAll();
  }

  function mergeSnapshot(
    incoming: Partial<StudentMutationStoreSnapshot> | undefined
  ): { configUpdated: boolean; restored: number; updated: number } {
    if (!incoming) {
      return { configUpdated: false, restored: 0, updated: 0 };
    }
    const current = readAll();
    let configUpdated = false;
    if (incoming.config) {
      const currMs = current.config.updatedAt
        ? Date.parse(current.config.updatedAt) || 0
        : 0;
      const incMs = incoming.config.updatedAt
        ? Date.parse(incoming.config.updatedAt) || 0
        : 0;
      if (incMs > currMs) {
        current.config = sanitizeConfig(incoming.config);
        configUpdated = true;
      }
    }

    const byId = new Map<string, number>();
    current.items.forEach((m, idx) => byId.set(m.id, idx));
    let restored = 0;
    let updated = 0;

    for (const raw of incoming.items || []) {
      if (!raw?.id || !raw.studentName) continue;
      const idx = byId.get(raw.id);
      if (idx === undefined) {
        byId.set(raw.id, current.items.length);
        current.items.push(raw);
        restored++;
      } else {
        const prev = current.items[idx];
        const prevMs = Date.parse(prev.updatedAt || prev.createdAt) || 0;
        const incMs = Date.parse(raw.updatedAt || raw.createdAt) || 0;
        if (incMs > prevMs) {
          current.items[idx] = raw;
          updated++;
        }
      }
    }

    if (configUpdated || restored > 0 || updated > 0) {
      writeAllAtomic(current);
    }
    return { configUpdated, restored, updated };
  }

  function syncStudentIdentifiers(
    studentId: string,
    updates: { nipd?: string; nisn?: string; studentName?: string }
  ): number {
    const cleanId = cleanStr(studentId, 128);
    if (!cleanId) return 0;
    const data = readAll();
    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    for (let i = 0; i < data.items.length; i++) {
      if (data.items[i].studentId !== cleanId) continue;
      data.items[i] = {
        ...data.items[i],
        nipd:
          updates.nipd !== undefined
            ? cleanStr(updates.nipd, 40)
            : data.items[i].nipd,
        nisn:
          updates.nisn !== undefined
            ? cleanStr(updates.nisn, 40)
            : data.items[i].nisn,
        studentName:
          updates.studentName !== undefined
            ? cleanStr(updates.studentName, 200) || data.items[i].studentName
            : data.items[i].studentName,
        updatedAt: nowIso,
      };
      updatedCount++;
    }
    if (updatedCount > 0) {
      writeAllAtomic(data);
    }
    return updatedCount;
  }

  return {
    getConfig,
    updateConfig,
    findNextAvailableNipd,
    allocateNextNipd,
    listMutations,
    upsertFromLetterMutation,
    createManualMutation,
    updateMutationRecord,
    deleteMutation,
    deleteByLetterId,
    syncStudentIdentifiers,
    getSnapshot,
    mergeSnapshot,
  };
}
