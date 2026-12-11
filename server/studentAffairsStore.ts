import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AlumniContinuationStatus,
  AlumniRecord,
  PpdbRegistrationInput,
  PpdbRegistrationPath,
  PpdbRegistrationRecord,
  PpdbRegistrationStatus,
  StudentAchievementInput,
  StudentAchievementLevel,
  StudentAchievementRecord,
  StudentAchievementType,
  StudentAffairsStoreSnapshot,
} from '../src/types/studentAffairs.ts';

export class StudentAffairsStoreError extends Error {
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

function sanitizePath(val: unknown): PpdbRegistrationPath {
  if (
    val === 'ZONASI' ||
    val === 'AFIRMASI' ||
    val === 'PERPINDAHAN' ||
    val === 'PRESTASI'
  ) {
    return val;
  }
  return 'ZONASI';
}

function sanitizePpdbStatus(val: unknown): PpdbRegistrationStatus {
  if (
    val === 'MENUNGGU_VERIFIKASI' ||
    val === 'LULUS_SELEKSI' ||
    val === 'TIDAK_DITERIMA' ||
    val === 'SUDAH_MASUK_DAPODIK'
  ) {
    return val;
  }
  return 'MENUNGGU_VERIFIKASI';
}

function sanitizeAchievementType(val: unknown): StudentAchievementType {
  return val === 'PEMBINAAN' ? 'PEMBINAAN' : 'PRESTASI';
}

function sanitizeAchievementLevel(val: unknown): StudentAchievementLevel {
  if (
    val === 'SEKOLAH' ||
    val === 'KECAMATAN' ||
    val === 'KABUPATEN' ||
    val === 'PROVINSI' ||
    val === 'NASIONAL' ||
    val === 'INTERNASIONAL' ||
    val === 'PEMBINAAN'
  ) {
    return val;
  }
  return 'SEKOLAH';
}

function sanitizeContinuationStatus(val: unknown): AlumniContinuationStatus {
  if (
    val === 'MELANJUTKAN' ||
    val === 'BELUM_MELANJUTKAN' ||
    val === 'LAINNYA'
  ) {
    return val;
  }
  return 'LAINNYA';
}

export function createStudentAffairsStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'student-affairs-store.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): StudentAffairsStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return {
        ppdbRegistrations: [],
        studentAchievements: [],
        alumniRecords: [],
      };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StudentAffairsStoreSnapshot>;
      return {
        ppdbRegistrations: Array.isArray(parsed.ppdbRegistrations)
          ? parsed.ppdbRegistrations
          : [],
        studentAchievements: Array.isArray(parsed.studentAchievements)
          ? parsed.studentAchievements
          : [],
        alumniRecords: Array.isArray(parsed.alumniRecords) ? parsed.alumniRecords : [],
      };
    } catch {
      return {
        ppdbRegistrations: [],
        studentAchievements: [],
        alumniRecords: [],
      };
    }
  }

  function writeAllAtomic(data: StudentAffairsStoreSnapshot): void {
    ensureDir();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, dataFile);
  }

  // --- PPDB / SPMB ---
  function listPpdb(filters?: {
    academicYear?: string;
    status?: string;
    search?: string;
  }): PpdbRegistrationRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const st = cleanStr(filters?.status, 40).toUpperCase();
    const q = cleanStr(filters?.search, 100).toLowerCase();

    return data.ppdbRegistrations
      .filter((r) => {
        if (ay && r.academicYear !== ay) return false;
        if (st && st !== 'ALL' && r.status !== st) return false;
        if (q) {
          const hay = `${r.registrationNumber} ${r.fullName} ${r.nisn} ${r.nik} ${r.parentName} ${r.originSchool}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function getPpdbById(id: string): PpdbRegistrationRecord | null {
    return readAll().ppdbRegistrations.find((r) => r.id === id) || null;
  }

  function createPpdb(input: Partial<PpdbRegistrationInput>): PpdbRegistrationRecord {
    const fullName = cleanStr(input.fullName, 160);
    if (!fullName) {
      throw new StudentAffairsStoreError(400, 'Nama calon peserta didik wajib diisi.');
    }
    const data = readAll();
    const academicYear = cleanStr(input.academicYear, 40) || '2026/2027';
    const yearPrefix = academicYear.replace(/\D/g, '').slice(0, 4) || '2026';
    const seq = data.ppdbRegistrations.length + 1;
    const registrationNumber = `SPMB-${yearPrefix}-${String(seq).padStart(4, '0')}`;
    const nowIso = new Date().toISOString();

    const record: PpdbRegistrationRecord = {
      id: `ppdb_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      registrationNumber,
      academicYear,
      targetRombel: cleanStr(input.targetRombel, 60) || 'I A',
      fullName,
      nik: cleanStr(input.nik, 30),
      nisn: cleanStr(input.nisn, 30),
      jk: input.jk === 'P' ? 'P' : 'L',
      birthPlace: cleanStr(input.birthPlace, 120),
      birthDate: cleanStr(input.birthDate, 20),
      parentName: cleanStr(input.parentName, 160),
      parentPhone: cleanStr(input.parentPhone, 40),
      address: cleanStr(input.address, 300),
      originSchool: cleanStr(input.originSchool, 160),
      registrationPath: sanitizePath(input.registrationPath),
      status: sanitizePpdbStatus(input.status),
      enrolledStudentId: null,
      notes: cleanStr(input.notes, 500),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    data.ppdbRegistrations.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updatePpdb(
    id: string,
    input: Partial<PpdbRegistrationInput> & { enrolledStudentId?: string | null }
  ): PpdbRegistrationRecord {
    const data = readAll();
    const idx = data.ppdbRegistrations.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new StudentAffairsStoreError(404, 'Data pendaftaran SPMB tidak ditemukan.');
    }
    const existing = data.ppdbRegistrations[idx];
    const updated: PpdbRegistrationRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      targetRombel: cleanStr(input.targetRombel ?? existing.targetRombel, 60),
      fullName: cleanStr(input.fullName ?? existing.fullName, 160) || existing.fullName,
      nik: cleanStr(input.nik ?? existing.nik, 30),
      nisn: cleanStr(input.nisn ?? existing.nisn, 30),
      jk: input.jk ? (input.jk === 'P' ? 'P' : 'L') : existing.jk,
      birthPlace: cleanStr(input.birthPlace ?? existing.birthPlace, 120),
      birthDate: cleanStr(input.birthDate ?? existing.birthDate, 20),
      parentName: cleanStr(input.parentName ?? existing.parentName, 160),
      parentPhone: cleanStr(input.parentPhone ?? existing.parentPhone, 40),
      address: cleanStr(input.address ?? existing.address, 300),
      originSchool: cleanStr(input.originSchool ?? existing.originSchool, 160),
      registrationPath: input.registrationPath
        ? sanitizePath(input.registrationPath)
        : existing.registrationPath,
      status: input.status ? sanitizePpdbStatus(input.status) : existing.status,
      enrolledStudentId:
        input.enrolledStudentId !== undefined
          ? input.enrolledStudentId
          : existing.enrolledStudentId,
      notes: cleanStr(input.notes ?? existing.notes, 500),
      updatedAt: new Date().toISOString(),
    };

    data.ppdbRegistrations[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deletePpdb(id: string): boolean {
    const data = readAll();
    const before = data.ppdbRegistrations.length;
    data.ppdbRegistrations = data.ppdbRegistrations.filter((r) => r.id !== id);
    if (data.ppdbRegistrations.length === before) return false;
    writeAllAtomic(data);
    return true;
  }

  // --- Achievements & Coaching (Prestasi & Pembinaan Siswa) ---
  function listAchievements(filters?: {
    studentId?: string;
    type?: string;
    search?: string;
  }): StudentAchievementRecord[] {
    const data = readAll();
    const sid = cleanStr(filters?.studentId, 128);
    const t = cleanStr(filters?.type, 40).toUpperCase();
    const q = cleanStr(filters?.search, 100).toLowerCase();

    return data.studentAchievements
      .filter((r) => {
        if (sid && r.studentId !== sid) return false;
        if (t && t !== 'ALL' && r.type !== t) return false;
        if (q) {
          const hay = `${r.studentNameSnapshot} ${r.rombelSnapshot} ${r.title} ${r.category} ${r.rankOrAction}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || b.updatedAt.localeCompare(a.updatedAt));
  }

  function createAchievement(
    input: Partial<StudentAchievementInput>,
    meta: { studentName: string; rombel: string; coachTeacherName: string }
  ): StudentAchievementRecord {
    const studentId = cleanStr(input.studentId, 128);
    const title = cleanStr(input.title, 200);
    if (!studentId || !title) {
      throw new StudentAffairsStoreError(400, 'Siswa dan judul prestasi/pembinaan wajib diisi.');
    }

    const nowIso = new Date().toISOString();
    const record: StudentAchievementRecord = {
      id: `ach_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      studentId,
      studentNameSnapshot: cleanStr(meta.studentName, 160),
      rombelSnapshot: cleanStr(meta.rombel, 80),
      type: sanitizeAchievementType(input.type),
      category: cleanStr(input.category, 100) || 'Umum',
      title,
      level: sanitizeAchievementLevel(input.level),
      rankOrAction: cleanStr(input.rankOrAction, 160),
      eventDate: cleanStr(input.eventDate, 20) || nowIso.slice(0, 10),
      coachTeacherId: cleanStr(input.coachTeacherId, 128) || null,
      coachTeacherName: cleanStr(meta.coachTeacherName, 160),
      points: Math.max(-200, Math.min(500, Number(input.points) || 0)),
      followUp: cleanStr(input.followUp, 400),
      certificateNumber: cleanStr(input.certificateNumber, 100),
      notes: cleanStr(input.notes, 500),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.studentAchievements.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateAchievement(
    id: string,
    input: Partial<StudentAchievementInput>,
    meta?: { studentName?: string; rombel?: string; coachTeacherName?: string }
  ): StudentAchievementRecord {
    const data = readAll();
    const idx = data.studentAchievements.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new StudentAffairsStoreError(404, 'Catatan prestasi/pembinaan tidak ditemukan.');
    }
    const existing = data.studentAchievements[idx];
    const updated: StudentAchievementRecord = {
      ...existing,
      studentId: cleanStr(input.studentId ?? existing.studentId, 128) || existing.studentId,
      studentNameSnapshot: meta?.studentName
        ? cleanStr(meta.studentName, 160)
        : existing.studentNameSnapshot,
      rombelSnapshot: meta?.rombel ? cleanStr(meta.rombel, 80) : existing.rombelSnapshot,
      type: input.type ? sanitizeAchievementType(input.type) : existing.type,
      category: cleanStr(input.category ?? existing.category, 100) || existing.category,
      title: cleanStr(input.title ?? existing.title, 200) || existing.title,
      level: input.level ? sanitizeAchievementLevel(input.level) : existing.level,
      rankOrAction: cleanStr(input.rankOrAction ?? existing.rankOrAction, 160),
      eventDate: cleanStr(input.eventDate ?? existing.eventDate, 20) || existing.eventDate,
      coachTeacherId:
        input.coachTeacherId !== undefined
          ? cleanStr(input.coachTeacherId, 128) || null
          : existing.coachTeacherId,
      coachTeacherName:
        meta?.coachTeacherName !== undefined
          ? cleanStr(meta.coachTeacherName, 160)
          : existing.coachTeacherName,
      points:
        input.points !== undefined
          ? Math.max(-200, Math.min(500, Number(input.points) || 0))
          : existing.points,
      followUp: cleanStr(input.followUp ?? existing.followUp, 400),
      certificateNumber: cleanStr(input.certificateNumber ?? existing.certificateNumber, 100),
      notes: cleanStr(input.notes ?? existing.notes, 500),
      updatedAt: new Date().toISOString(),
    };
    data.studentAchievements[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteAchievement(id: string): boolean {
    const data = readAll();
    const before = data.studentAchievements.length;
    data.studentAchievements = data.studentAchievements.filter((r) => r.id !== id);
    if (data.studentAchievements.length === before) return false;
    writeAllAtomic(data);
    return true;
  }

  // --- Alumni & Kelulusan ---
  function listAlumniRecords(): AlumniRecord[] {
    return readAll().alumniRecords;
  }

  function upsertAlumniRecord(params: {
    studentId: string;
    graduationYear: string;
    finalRombel: string;
    diplomaNumber?: string;
    sklNumber?: string;
    averageScore?: string;
    destinationSchool?: string;
    continuationStatus?: AlumniContinuationStatus;
    phone?: string;
    notes?: string;
  }): AlumniRecord {
    const studentId = cleanStr(params.studentId, 128);
    if (!studentId) {
      throw new StudentAffairsStoreError(400, 'ID siswa alumni wajib diisi.');
    }
    const data = readAll();
    const idx = data.alumniRecords.findIndex((r) => r.studentId === studentId);
    const nowIso = new Date().toISOString();

    const record: AlumniRecord = {
      id:
        idx >= 0
          ? data.alumniRecords[idx].id
          : `alm_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      studentId,
      graduationYear: cleanStr(params.graduationYear, 40) || '2026',
      finalRombel: cleanStr(params.finalRombel, 80),
      diplomaNumber: cleanStr(params.diplomaNumber, 100),
      sklNumber: cleanStr(params.sklNumber, 100),
      averageScore: cleanStr(params.averageScore, 20),
      destinationSchool: cleanStr(params.destinationSchool, 180),
      continuationStatus: sanitizeContinuationStatus(params.continuationStatus),
      phone: cleanStr(params.phone, 40),
      notes: cleanStr(params.notes, 500),
      createdAt: idx >= 0 ? data.alumniRecords[idx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (idx >= 0) {
      data.alumniRecords[idx] = record;
    } else {
      data.alumniRecords.push(record);
    }
    writeAllAtomic(data);
    return record;
  }

  function getSnapshot(): StudentAffairsStoreSnapshot {
    return readAll();
  }

  function restoreFromCloud(
    incoming: Partial<StudentAffairsStoreSnapshot> | undefined
  ): { restored: number; updated: number } {
    if (!incoming || typeof incoming !== 'object') {
      return { restored: 0, updated: 0 };
    }
    const current = readAll();
    let restored = 0;
    let updated = 0;

    function mergeById<T extends { id: string; updatedAt?: string }>(
      localArr: T[],
      remoteArr: unknown
    ): T[] {
      if (!Array.isArray(remoteArr)) return localArr;
      const map = new Map<string, T>();
      for (const item of localArr) map.set(item.id, item);
      for (const item of remoteArr as T[]) {
        if (!item?.id) continue;
        const ex = map.get(item.id);
        if (!ex) {
          map.set(item.id, item);
          restored++;
        } else if ((item.updatedAt || '') > (ex.updatedAt || '')) {
          map.set(item.id, item);
          updated++;
        }
      }
      return Array.from(map.values());
    }

    const next: StudentAffairsStoreSnapshot = {
      ppdbRegistrations: mergeById(current.ppdbRegistrations, incoming.ppdbRegistrations),
      studentAchievements: mergeById(
        current.studentAchievements,
        incoming.studentAchievements
      ),
      alumniRecords: mergeById(current.alumniRecords, incoming.alumniRecords),
    };
    if (restored > 0 || updated > 0) {
      writeAllAtomic(next);
    }
    return { restored, updated };
  }

  return {
    listPpdb,
    getPpdbById,
    createPpdb,
    updatePpdb,
    deletePpdb,
    listAchievements,
    createAchievement,
    updateAchievement,
    deleteAchievement,
    listAlumniRecords,
    upsertAlumniRecord,
    getSnapshot,
    restoreFromCloud,
  };
}
