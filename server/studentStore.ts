import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  DapodikImportCommitResult,
  DapodikImportFailure,
  ImportConflictMode,
  RowImportDecision,
  StudentDataStatus,
  StudentInputPayload,
  StudentListItem,
  StudentRecord,
} from '../src/types/student.ts';
import type { UserRole } from '../src/types/auth.ts';
import type { IdentifierConflictResult } from '../src/types/nipdValidation.ts';
import type { ParsedDapodikRowInternal } from './dapodikParser.ts';

export class StudentStoreError extends Error {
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

function sanitizeStudentPayload(input: Partial<StudentInputPayload>): StudentInputPayload {
  return {
    no: cleanStr(input.no),
    nama: cleanStr(input.nama),
    nipd: cleanStr(input.nipd),
    jk: cleanStr(input.jk).toUpperCase(),
    nisn: cleanStr(input.nisn),
    tempatLahir: cleanStr(input.tempatLahir),
    tanggalLahir: cleanStr(input.tanggalLahir),
    nik: cleanStr(input.nik),
    agama: cleanStr(input.agama),
    noRegistrasiAktaLahir: cleanStr(input.noRegistrasiAktaLahir),
    noKk: cleanStr(input.noKk),
    kebutuhanKhusus: cleanStr(input.kebutuhanKhusus),
    anakKeBerapa: cleanStr(input.anakKeBerapa),
    jmlSaudaraKandung: cleanStr(input.jmlSaudaraKandung),
    alamat: cleanStr(input.alamat),
    rt: cleanStr(input.rt),
    rw: cleanStr(input.rw),
    dusun: cleanStr(input.dusun),
    kelurahan: cleanStr(input.kelurahan),
    kecamatan: cleanStr(input.kecamatan),
    kodePos: cleanStr(input.kodePos),
    jenisTinggal: cleanStr(input.jenisTinggal),
    alatTransportasi: cleanStr(input.alatTransportasi),
    telepon: cleanStr(input.telepon),
    hp: cleanStr(input.hp),
    email: cleanStr(input.email),
    lintang: cleanStr(input.lintang),
    bujur: cleanStr(input.bujur),
    jarakRumahKeSekolahKm: cleanStr(input.jarakRumahKeSekolahKm),
    ayah: {
      nama: cleanStr(input.ayah?.nama),
      tahunLahir: cleanStr(input.ayah?.tahunLahir),
      jenjangPendidikan: cleanStr(input.ayah?.jenjangPendidikan),
      pekerjaan: cleanStr(input.ayah?.pekerjaan),
      penghasilan: cleanStr(input.ayah?.penghasilan),
      nik: cleanStr(input.ayah?.nik),
    },
    ibu: {
      nama: cleanStr(input.ibu?.nama),
      tahunLahir: cleanStr(input.ibu?.tahunLahir),
      jenjangPendidikan: cleanStr(input.ibu?.jenjangPendidikan),
      pekerjaan: cleanStr(input.ibu?.pekerjaan),
      penghasilan: cleanStr(input.ibu?.penghasilan),
      nik: cleanStr(input.ibu?.nik),
    },
    wali: {
      nama: cleanStr(input.wali?.nama),
      tahunLahir: cleanStr(input.wali?.tahunLahir),
      jenjangPendidikan: cleanStr(input.wali?.jenjangPendidikan),
      pekerjaan: cleanStr(input.wali?.pekerjaan),
      penghasilan: cleanStr(input.wali?.penghasilan),
      nik: cleanStr(input.wali?.nik),
    },
    rombelSaatIni: cleanStr(input.rombelSaatIni),
    sekolahAsal: cleanStr(input.sekolahAsal),
    skhun: cleanStr(input.skhun),
    noPesertaUjianNasional: cleanStr(input.noPesertaUjianNasional),
    noSeriIjazah: cleanStr(input.noSeriIjazah),
    penerimaKps: cleanStr(input.penerimaKps),
    noKps: cleanStr(input.noKps),
    penerimaKip: cleanStr(input.penerimaKip),
    nomorKip: cleanStr(input.nomorKip),
    namaDiKip: cleanStr(input.namaDiKip),
    nomorKks: cleanStr(input.nomorKks),
    bank: cleanStr(input.bank),
    nomorRekeningBank: cleanStr(input.nomorRekeningBank),
    rekeningAtasNama: cleanStr(input.rekeningAtasNama),
    layakPip: cleanStr(input.layakPip),
    alasanLayakPip: cleanStr(input.alasanLayakPip),
    beratBadan: cleanStr(input.beratBadan),
    tinggiBadan: cleanStr(input.tinggiBadan),
    lingkarKepala: cleanStr(input.lingkarKepala),
  };
}

function computeStatusData(p: StudentInputPayload): StudentDataStatus {
  const hasName = Boolean(p.nama);
  const hasId = Boolean(p.nisn || p.nipd);
  const hasGender = p.jk === 'L' || p.jk === 'P';
  const hasBirth = Boolean(p.tempatLahir && p.tanggalLahir);
  const hasRombel = Boolean(p.rombelSaatIni);
  return hasName && hasId && hasGender && hasBirth && hasRombel
    ? 'LENGKAP'
    : 'PERLU_PERIKSA';
}

function maskSensitiveDigits(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 4) return '••••';
  return `${trimmed.slice(0, 4)}${'•'.repeat(Math.max(4, trimmed.length - 8))}${trimmed.slice(-4)}`;
}

function maskStudentForTeacher(record: StudentRecord): StudentRecord {
  return {
    ...record,
    nik: maskSensitiveDigits(record.nik),
    noKk: maskSensitiveDigits(record.noKk),
    noRegistrasiAktaLahir: maskSensitiveDigits(record.noRegistrasiAktaLahir),
    nomorRekeningBank: maskSensitiveDigits(record.nomorRekeningBank),
    ayah: {
      ...record.ayah,
      nik: maskSensitiveDigits(record.ayah.nik),
    },
    ibu: {
      ...record.ibu,
      nik: maskSensitiveDigits(record.ibu.nik),
    },
    wali: {
      ...record.wali,
      nik: maskSensitiveDigits(record.wali.nik),
    },
  };
}

function hasMaskBullet(val: string): boolean {
  return val.includes('•');
}

function preserveMaskedStudentFields(
  existing: StudentRecord,
  payload: StudentInputPayload
): StudentInputPayload {
  return {
    ...payload,
    nik: hasMaskBullet(payload.nik) ? existing.nik : payload.nik,
    noKk: hasMaskBullet(payload.noKk) ? existing.noKk : payload.noKk,
    noRegistrasiAktaLahir: hasMaskBullet(payload.noRegistrasiAktaLahir)
      ? existing.noRegistrasiAktaLahir
      : payload.noRegistrasiAktaLahir,
    nomorRekeningBank: hasMaskBullet(payload.nomorRekeningBank)
      ? existing.nomorRekeningBank
      : payload.nomorRekeningBank,
    ayah: {
      ...payload.ayah,
      nik: hasMaskBullet(payload.ayah.nik) ? existing.ayah.nik : payload.ayah.nik,
    },
    ibu: {
      ...payload.ibu,
      nik: hasMaskBullet(payload.ibu.nik) ? existing.ibu.nik : payload.ibu.nik,
    },
    wali: {
      ...payload.wali,
      nik: hasMaskBullet(payload.wali.nik) ? existing.wali.nik : payload.wali.nik,
    },
  };
}

function diffParentInfo(
  a: StudentInputPayload['ayah'],
  b: StudentInputPayload['ayah']
): boolean {
  return (
    cleanStr(a?.nama) !== cleanStr(b?.nama) ||
    cleanStr(a?.tahunLahir) !== cleanStr(b?.tahunLahir) ||
    cleanStr(a?.jenjangPendidikan) !== cleanStr(b?.jenjangPendidikan) ||
    cleanStr(a?.pekerjaan) !== cleanStr(b?.pekerjaan) ||
    cleanStr(a?.penghasilan) !== cleanStr(b?.penghasilan) ||
    cleanStr(a?.nik) !== cleanStr(b?.nik)
  );
}

function diffStudentFields(
  existing: StudentRecord,
  next: StudentInputPayload
): string[] {
  const changed: string[] = [];
  const check = (label: string, prevVal: string, nextVal: string) => {
    if (cleanStr(prevVal) !== cleanStr(nextVal)) {
      changed.push(label);
    }
  };

  check('No. Urut', existing.no, next.no);
  check('Nama Siswa', existing.nama, next.nama);
  check('NIPD', existing.nipd, next.nipd);
  check('Jenis Kelamin', existing.jk, next.jk);
  check('NISN', existing.nisn, next.nisn);
  check('Tempat Lahir', existing.tempatLahir, next.tempatLahir);
  check('Tanggal Lahir', existing.tanggalLahir, next.tanggalLahir);
  check('NIK', existing.nik, next.nik);
  check('Agama', existing.agama, next.agama);
  check('No. Akta Lahir', existing.noRegistrasiAktaLahir, next.noRegistrasiAktaLahir);
  check('No. KK', existing.noKk, next.noKk);
  check('Kebutuhan Khusus', existing.kebutuhanKhusus, next.kebutuhanKhusus);
  check('Anak ke-berapa', existing.anakKeBerapa, next.anakKeBerapa);
  check('Jml Saudara Kandung', existing.jmlSaudaraKandung, next.jmlSaudaraKandung);
  check('Alamat', existing.alamat, next.alamat);
  check('RT', existing.rt, next.rt);
  check('RW', existing.rw, next.rw);
  check('Dusun', existing.dusun, next.dusun);
  check('Kelurahan', existing.kelurahan, next.kelurahan);
  check('Kecamatan', existing.kecamatan, next.kecamatan);
  check('Kode Pos', existing.kodePos, next.kodePos);
  check('Jenis Tinggal', existing.jenisTinggal, next.jenisTinggal);
  check('Transportasi', existing.alatTransportasi, next.alatTransportasi);
  check('Telepon', existing.telepon, next.telepon);
  check('No. HP', existing.hp, next.hp);
  check('Email', existing.email, next.email);
  check('Lintang', existing.lintang, next.lintang);
  check('Bujur', existing.bujur, next.bujur);
  check('Jarak ke Sekolah', existing.jarakRumahKeSekolahKm, next.jarakRumahKeSekolahKm);

  if (diffParentInfo(existing.ayah, next.ayah)) changed.push('Data Ayah');
  if (diffParentInfo(existing.ibu, next.ibu)) changed.push('Data Ibu');
  if (diffParentInfo(existing.wali, next.wali)) changed.push('Data Wali');

  check('Rombel', existing.rombelSaatIni, next.rombelSaatIni);
  check('Sekolah Asal', existing.sekolahAsal, next.sekolahAsal);
  check('SKHUN', existing.skhun, next.skhun);
  check('No. Peserta UN', existing.noPesertaUjianNasional, next.noPesertaUjianNasional);
  check('No. Seri Ijazah', existing.noSeriIjazah, next.noSeriIjazah);
  check('Penerima KPS', existing.penerimaKps, next.penerimaKps);
  check('No. KPS', existing.noKps, next.noKps);
  check('Penerima KIP', existing.penerimaKip, next.penerimaKip);
  check('Nomor KIP', existing.nomorKip, next.nomorKip);
  check('Nama di KIP', existing.namaDiKip, next.namaDiKip);
  check('Nomor KKS', existing.nomorKks, next.nomorKks);
  check('Bank', existing.bank, next.bank);
  check('No. Rekening', existing.nomorRekeningBank, next.nomorRekeningBank);
  check('Rekening Atas Nama', existing.rekeningAtasNama, next.rekeningAtasNama);
  check('Layak PIP', existing.layakPip, next.layakPip);
  check('Alasan Layak PIP', existing.alasanLayakPip, next.alasanLayakPip);
  check('Berat Badan', existing.beratBadan, next.beratBadan);
  check('Tinggi Badan', existing.tinggiBadan, next.tinggiBadan);
  check('Lingkar Kepala', existing.lingkarKepala, next.lingkarKepala);

  return changed;
}

function sanitizeStatusMutasi(val: unknown): 'AKTIF' | 'KELUAR' | 'LULUS' {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'KELUAR') return 'KELUAR';
  if (s === 'LULUS') return 'LULUS';
  return 'AKTIF';
}

function isStudentActive(record: Pick<StudentRecord, 'statusMutasi'>): boolean {
  const status = sanitizeStatusMutasi(record.statusMutasi);
  return status === 'AKTIF';
}

function normalizeNameAndBirthKey(nama: string, tanggalLahir: string): string {
  const cleanName = cleanStr(nama).toLowerCase().replace(/\s+/g, ' ');
  const cleanDob = cleanStr(tanggalLahir).toLowerCase();
  return cleanName && cleanDob ? `${cleanName}|${cleanDob}` : '';
}

function toListItem(record: StudentRecord): StudentListItem {
  return {
    id: record.id,
    nama: record.nama,
    nisn: record.nisn,
    nipd: record.nipd,
    jk: record.jk,
    tempatLahir: record.tempatLahir,
    tanggalLahir: record.tanggalLahir,
    rombelSaatIni: record.rombelSaatIni,
    statusData: record.statusData,
    statusMutasi: sanitizeStatusMutasi(record.statusMutasi),
    updatedAt: record.updatedAt,
  };
}

export function createStudentStore(storageDir: string) {
  const studentsFile = path.resolve(storageDir, 'students.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): StudentRecord[] {
    ensureDir();
    if (!fs.existsSync(studentsFile)) return [];
    try {
      const raw = fs.readFileSync(studentsFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StudentRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: StudentRecord[]): void {
    ensureDir();
    const tempPath = `${studentsFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, studentsFile);
  }

  function getAllRaw(): StudentRecord[] {
    return readAll();
  }

  function getActiveRaw(): StudentRecord[] {
    return readAll().filter(isStudentActive);
  }

  function listStudents(filters: {
    search?: string;
    rombel?: string;
    includeInactive?: boolean;
  }): {
    totalAll: number;
    rombels: string[];
    students: StudentListItem[];
  } {
    const allRecords = readAll();
    const pool = filters.includeInactive
      ? allRecords
      : allRecords.filter(isStudentActive);

    const rombelSet = new Set<string>();
    for (const s of pool) {
      if (s.rombelSaatIni.trim()) {
        rombelSet.add(s.rombelSaatIni.trim());
      }
    }
    const rombels = Array.from(rombelSet).sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true })
    );

    const search = (filters.search || '').trim().toLowerCase();
    const rombel = (filters.rombel || '').trim().replace(/\s+/g, ' ').toLowerCase();

    const filtered = pool
      .filter((s) => {
        if (
          rombel &&
          s.rombelSaatIni.trim().replace(/\s+/g, ' ').toLowerCase() !== rombel
        ) {
          return false;
        }
        if (!search) return true;
        return (
          s.nama.toLowerCase().includes(search) ||
          s.nisn.toLowerCase().includes(search) ||
          s.nipd.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => {
        const rombelCmp = a.rombelSaatIni.localeCompare(b.rombelSaatIni, 'id', {
          numeric: true,
        });
        if (rombelCmp !== 0) return rombelCmp;
        return a.nama.localeCompare(b.nama, 'id');
      })
      .map(toListItem);

    return {
      totalAll: pool.length,
      rombels,
      students: filtered,
    };
  }

  function getStudentById(id: string, role: UserRole): StudentRecord {
    const all = readAll();
    const found = all.find((s) => s.id === id);
    if (!found) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }
    return role === 'OPERATOR' ||
      role === 'ADMIN_SISTEM' ||
      role === 'KEPALA_SEKOLAH' ||
      role === 'TATA_USAHA'
      ? found
      : maskStudentForTeacher(found);
  }

  function canonicalNipdCompareKey(val: unknown): string {
    return cleanStr(val).replace(/[\s-]+/g, '').toUpperCase();
  }

  function validateUniqueIdentifiers(
    all: StudentRecord[],
    payload: StudentInputPayload,
    excludeId?: string
  ): void {
    if (!payload.nama) {
      throw new StudentStoreError(400, 'Nama siswa wajib diisi.');
    }
    if (!payload.nisn && !payload.nipd) {
      throw new StudentStoreError(400, 'Minimal NISN atau NIPD harus diisi.');
    }
    if (
      payload.nisn &&
      all.some((s) => s.id !== excludeId && s.nisn.trim() === payload.nisn)
    ) {
      throw new StudentStoreError(409, 'NISN sudah terdaftar pada siswa lain.');
    }
    const payloadNipdKey = canonicalNipdCompareKey(payload.nipd);
    if (
      payloadNipdKey &&
      all.some(
        (s) => s.id !== excludeId && canonicalNipdCompareKey(s.nipd) === payloadNipdKey
      )
    ) {
      throw new StudentStoreError(
        409,
        'NIPD sudah pernah digunakan pada siswa lain (termasuk arsip mutasi).'
      );
    }
  }

  function createStudent(input: Partial<StudentInputPayload>): StudentRecord {
    const payload = sanitizeStudentPayload(input);
    const all = readAll();
    validateUniqueIdentifiers(all, payload);

    const nowIso = new Date().toISOString();
    const statusMutasi = sanitizeStatusMutasi(input.statusMutasi);
    const classHistory = Array.isArray(input.classHistory)
      ? input.classHistory
      : payload.rombelSaatIni
        ? [
            {
              fromRombel: '',
              toRombel: payload.rombelSaatIni,
              changedAt: nowIso,
              reason: 'Pendaftaran Siswa Baru',
            },
          ]
        : [];

    const record: StudentRecord = {
      id: crypto.randomUUID(),
      ...payload,
      statusData: computeStatusData(payload),
      statusMutasi,
      mutationInfo: input.mutationInfo,
      classHistory,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    all.push(record);
    writeAllAtomic(all);
    return record;
  }

  function updateStudentWithAudit(
    id: string,
    input: Partial<StudentInputPayload>,
    options?: {
      actorRole?: UserRole;
      lockedRombel?: string;
      academicYear?: string;
    }
  ): {
    student: StudentRecord;
    changedFields: string[];
  } {
    const all = readAll();
    const index = all.findIndex((s) => s.id === id);
    if (index === -1) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }

    const existing = all[index];
    const sanitized = sanitizeStudentPayload(input);
    let payload = preserveMaskedStudentFields(existing, sanitized);
    if (options?.lockedRombel !== undefined) {
      payload = {
        ...payload,
        rombelSaatIni: options.lockedRombel,
      };
    }
    validateUniqueIdentifiers(all, payload, id);

    const changedFields = diffStudentFields(existing, payload);
    const nowIso = new Date().toISOString();
    const existingHistory = Array.isArray(existing.classHistory)
      ? [...existing.classHistory]
      : [];
    const prevRombel = cleanStr(existing.rombelSaatIni);
    const nextRombel = cleanStr(payload.rombelSaatIni);
    if (nextRombel && prevRombel.toLowerCase() !== nextRombel.toLowerCase()) {
      existingHistory.push({
        fromRombel: prevRombel,
        toRombel: nextRombel,
        changedAt: nowIso,
        reason: prevRombel ? 'Perpindahan Rombel' : 'Penempatan Rombel',
        academicYear: cleanStr(options?.academicYear),
      });
    }

    const updated: StudentRecord = {
      ...existing,
      ...payload,
      id: existing.id,
      statusData: computeStatusData(payload),
      statusMutasi:
        input.statusMutasi !== undefined
          ? sanitizeStatusMutasi(input.statusMutasi)
          : sanitizeStatusMutasi(existing.statusMutasi),
      mutationInfo:
        input.mutationInfo !== undefined ? input.mutationInfo : existing.mutationInfo,
      classHistory: existingHistory,
      createdAt: existing.createdAt,
      updatedAt: nowIso,
    };

    all[index] = updated;
    writeAllAtomic(all);
    return {
      student:
        options?.actorRole === 'GURU'
          ? maskStudentForTeacher(updated)
          : updated,
      changedFields,
    };
  }

  function updateStudent(
    id: string,
    input: Partial<StudentInputPayload>
  ): StudentRecord {
    return updateStudentWithAudit(id, input).student;
  }

  function updateStudentSelfProfile(
    id: string,
    input: Partial<StudentInputPayload>
  ): {
    student: StudentRecord;
    changedFields: string[];
  } {
    const all = readAll();
    const index = all.findIndex((s) => s.id === id);
    if (index === -1) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }

    const existing = all[index];
    const sanitized = sanitizeStudentPayload(input);
    const payload: StudentInputPayload = {
      ...sanitized,
      no: existing.no,
      nipd: existing.nipd,
      nisn: existing.nisn,
      rombelSaatIni: existing.rombelSaatIni,
    };

    if (!payload.nama) {
      throw new StudentStoreError(400, 'Nama lengkap siswa wajib diisi.');
    }

    const changedFields = diffStudentFields(existing, payload);
    const nowIso = new Date().toISOString();

    const updated: StudentRecord = {
      ...existing,
      ...payload,
      id: existing.id,
      statusData: computeStatusData(payload),
      statusMutasi: sanitizeStatusMutasi(existing.statusMutasi),
      mutationInfo: existing.mutationInfo,
      classHistory: existing.classHistory,
      createdAt: existing.createdAt,
      updatedAt: nowIso,
    };

    all[index] = updated;
    writeAllAtomic(all);
    return {
      student: updated,
      changedFields,
    };
  }

  function deleteStudent(id: string): void {
    const all = readAll();
    const remaining = all.filter((s) => s.id !== id);
    if (remaining.length === all.length) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }
    writeAllAtomic(remaining);
  }

  function markStudentExited(params: {
    studentId?: string | null;
    studentName?: string;
    date: string;
    schoolName: string;
    reason: string;
    letterId?: string | null;
    letterNumber?: string;
  }): StudentRecord | null {
    const all = readAll();
    let idx = -1;
    if (params.studentId) {
      idx = all.findIndex((s) => s.id === params.studentId);
    }
    if (idx === -1 && params.studentName) {
      const targetName = cleanStr(params.studentName).toLowerCase().replace(/\s+/g, ' ');
      idx = all.findIndex(
        (s) =>
          isStudentActive(s) &&
          cleanStr(s.nama).toLowerCase().replace(/\s+/g, ' ') === targetName
      );
      if (idx === -1) {
        idx = all.findIndex(
          (s) => cleanStr(s.nama).toLowerCase().replace(/\s+/g, ' ') === targetName
        );
      }
    }
    if (idx === -1) return null;

    const existing = all[idx];
    const nowIso = new Date().toISOString();
    const updated: StudentRecord = {
      ...existing,
      statusMutasi: 'KELUAR',
      mutationInfo: {
        type: 'KELUAR',
        date: cleanStr(params.date) || nowIso.slice(0, 10),
        schoolName: cleanStr(params.schoolName),
        reason: cleanStr(params.reason),
        letterId: cleanStr(params.letterId),
        letterNumber: cleanStr(params.letterNumber),
        recordedAt: nowIso,
      },
      updatedAt: nowIso,
    };
    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function restoreStudentActive(studentId: string, targetRombel?: string): StudentRecord {
    const all = readAll();
    const idx = all.findIndex((s) => s.id === studentId);
    if (idx === -1) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }
    const existing = all[idx];
    const nowIso = new Date().toISOString();
    const nextRombel = cleanStr(targetRombel) || existing.rombelSaatIni;
    const classHistory = Array.isArray(existing.classHistory)
      ? [...existing.classHistory]
      : [];
    if (
      nextRombel &&
      nextRombel.toLowerCase() !== cleanStr(existing.rombelSaatIni).toLowerCase()
    ) {
      classHistory.push({
        fromRombel: cleanStr(existing.rombelSaatIni),
        toRombel: nextRombel,
        changedAt: nowIso,
        reason: 'Pemulihan Siswa Aktif',
      });
    }

    const updated: StudentRecord = {
      ...existing,
      rombelSaatIni: nextRombel,
      statusMutasi: 'AKTIF',
      classHistory,
      updatedAt: nowIso,
    };
    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function admitOrLinkStudent(params: {
    studentId?: string | null;
    nama: string;
    nisn?: string;
    nipd?: string;
    jk?: string;
    tempatLahir?: string;
    tanggalLahir?: string;
    agama?: string;
    alamat?: string;
    parentName?: string;
    originSchool?: string;
    targetClass: string;
    admissionDate: string;
    letterId?: string | null;
    letterNumber?: string;
    academicYear?: string;
  }): { student: StudentRecord; mode: 'CREATED' | 'UPDATED' } {
    const all = readAll();
    const cleanName = cleanStr(params.nama);
    if (!cleanName) {
      throw new StudentStoreError(400, 'Nama lengkap siswa wajib diisi.');
    }
    const cleanNisn = cleanStr(params.nisn);
    const cleanNipd = cleanStr(params.nipd);
    const cleanTargetClass = cleanStr(params.targetClass);
    const cleanJk = cleanStr(params.jk).toUpperCase().startsWith('P')
      ? 'P'
      : cleanStr(params.jk).toUpperCase().startsWith('L')
        ? 'L'
        : cleanStr(params.jk).toUpperCase();

    if (!cleanNisn && !cleanNipd) {
      throw new StudentStoreError(
        400,
        'Minimal NISN atau NIPD wajib tersedia agar siswa dapat didaftarkan ke Data Siswa.'
      );
    }

    // Check for existing student to prevent duplicates
    let matchIdx = -1;
    if (params.studentId) {
      matchIdx = all.findIndex((s) => s.id === params.studentId);
    }
    if (matchIdx === -1 && cleanNisn) {
      matchIdx = all.findIndex((s) => cleanStr(s.nisn) === cleanNisn);
    }
    const cleanNipdKey = canonicalNipdCompareKey(cleanNipd);
    if (matchIdx === -1 && cleanNipdKey) {
      matchIdx = all.findIndex(
        (s) => canonicalNipdCompareKey(s.nipd) === cleanNipdKey
      );
    }
    if (matchIdx === -1) {
      const dobKey = normalizeNameAndBirthKey(cleanName, params.tanggalLahir || '');
      if (dobKey) {
        matchIdx = all.findIndex(
          (s) => normalizeNameAndBirthKey(s.nama, s.tanggalLahir) === dobKey
        );
      }
    }

    const nowIso = new Date().toISOString();

    if (matchIdx !== -1) {
      const existing = all[matchIdx];
      // Prevent NISN/NIPD collision with a DIFFERENT student
      if (
        cleanNisn &&
        all.some((s) => s.id !== existing.id && cleanStr(s.nisn) === cleanNisn)
      ) {
        throw new StudentStoreError(409, 'NISN sudah digunakan oleh siswa lain.');
      }
      if (
        cleanNipdKey &&
        all.some(
          (s) =>
            s.id !== existing.id && canonicalNipdCompareKey(s.nipd) === cleanNipdKey
        )
      ) {
        throw new StudentStoreError(
          409,
          'NIPD sudah digunakan oleh siswa lain.'
        );
      }

      const nextRombel = cleanTargetClass || existing.rombelSaatIni;
      const history = Array.isArray(existing.classHistory)
        ? [...existing.classHistory]
        : [];
      if (
        nextRombel &&
        nextRombel.toLowerCase() !== cleanStr(existing.rombelSaatIni).toLowerCase()
      ) {
        history.push({
          fromRombel: cleanStr(existing.rombelSaatIni),
          toRombel: nextRombel,
          changedAt: nowIso,
          reason: 'Diterima / Penempatan Rombel',
          academicYear: cleanStr(params.academicYear),
        });
      }

      const mergedPayload = sanitizeStudentPayload({
        ...existing,
        nama: cleanName || existing.nama,
        nisn: cleanNisn || existing.nisn,
        nipd: existing.nipd || cleanNipd,
        jk: cleanJk || existing.jk,
        tempatLahir: cleanStr(params.tempatLahir) || existing.tempatLahir,
        tanggalLahir: cleanStr(params.tanggalLahir) || existing.tanggalLahir,
        agama: cleanStr(params.agama) || existing.agama,
        alamat: cleanStr(params.alamat) || existing.alamat,
        sekolahAsal: cleanStr(params.originSchool) || existing.sekolahAsal,
        rombelSaatIni: nextRombel,
        ayah: {
          ...existing.ayah,
          nama: existing.ayah?.nama || cleanStr(params.parentName),
        },
      });

      const updated: StudentRecord = {
        ...existing,
        ...mergedPayload,
        id: existing.id,
        statusData: computeStatusData(mergedPayload),
        statusMutasi: 'AKTIF',
        mutationInfo: {
          type: 'MASUK',
          date: cleanStr(params.admissionDate) || nowIso.slice(0, 10),
          schoolName: cleanStr(params.originSchool) || existing.sekolahAsal,
          reason: cleanStr(params.originSchool)
            ? `Pindahan dari ${cleanStr(params.originSchool)}`
            : 'Siswa Diterima',
          letterId: cleanStr(params.letterId),
          letterNumber: cleanStr(params.letterNumber),
          recordedAt: nowIso,
        },
        classHistory: history,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
      all[matchIdx] = updated;
      writeAllAtomic(all);
      return { student: updated, mode: 'UPDATED' };
    }

    const payload = sanitizeStudentPayload({
      no: String(all.filter(isStudentActive).length + 1),
      nama: cleanName,
      nipd: cleanNipd,
      nisn: cleanNisn,
      jk: cleanJk,
      tempatLahir: cleanStr(params.tempatLahir),
      tanggalLahir: cleanStr(params.tanggalLahir),
      agama: cleanStr(params.agama),
      alamat: cleanStr(params.alamat),
      sekolahAsal: cleanStr(params.originSchool),
      rombelSaatIni: cleanTargetClass,
      ayah: {
        nama: cleanStr(params.parentName),
        tahunLahir: '',
        jenjangPendidikan: '',
        pekerjaan: '',
        penghasilan: '',
        nik: '',
      },
    });
    validateUniqueIdentifiers(all, payload);

    const created: StudentRecord = {
      id: crypto.randomUUID(),
      ...payload,
      statusData: computeStatusData(payload),
      statusMutasi: 'AKTIF',
      mutationInfo: {
        type: 'MASUK',
        date: cleanStr(params.admissionDate) || nowIso.slice(0, 10),
        schoolName: cleanStr(params.originSchool),
        reason: cleanStr(params.originSchool)
          ? `Pindahan dari ${cleanStr(params.originSchool)}`
          : 'Siswa Diterima',
        letterId: cleanStr(params.letterId),
        letterNumber: cleanStr(params.letterNumber),
        recordedAt: nowIso,
      },
      classHistory: cleanTargetClass
        ? [
            {
              fromRombel: '',
              toRombel: cleanTargetClass,
              changedAt: nowIso,
              reason: 'Siswa Baru Diterima',
              academicYear: cleanStr(params.academicYear),
            },
          ]
        : [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    all.push(created);
    writeAllAtomic(all);
    return { student: created, mode: 'CREATED' };
  }

  function commitDapodikImport(options: {
    rows: ParsedDapodikRowInternal[];
    conflictMode: ImportConflictMode;
    perRowDecisions?: Record<number, RowImportDecision>;
  }): DapodikImportCommitResult {
    const all = readAll();
    const failures: DapodikImportFailure[] = [];
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    // Index current students for sequential conflict-safe updates
    const byId = new Map<string, number>();
    const byNisn = new Map<string, number>();
    const byNipd = new Map<string, number>();

    const rebuildIndexes = () => {
      byId.clear();
      byNisn.clear();
      byNipd.clear();
      all.forEach((s, idx) => {
        byId.set(s.id, idx);
        if (s.nisn.trim()) byNisn.set(s.nisn.trim(), idx);
        if (s.nipd.trim()) byNipd.set(s.nipd.trim(), idx);
      });
    };
    rebuildIndexes();

    const decisions = options.perRowDecisions || {};
    const nowIso = new Date().toISOString();

    for (const item of options.rows) {
      const { preview, payload: rawPayload } = item;
      const payload = sanitizeStudentPayload(rawPayload);
      const rowNum = preview.rowNumber;
      const labelName = payload.nama || `Baris ${rowNum}`;

      try {
        const override: RowImportDecision = decisions[rowNum] || 'AUTO';

        if (override === 'SKIP') {
          skippedCount++;
          continue;
        }

        // Duplicate within the same Excel file is never inserted automatically unless explicitly skipped
        if (preview.status === 'DUPLIKAT_FILE' && override === 'AUTO') {
          skippedCount++;
          continue;
        }

        if (!payload.nama) {
          failures.push({
            rowNumber: rowNum,
            nama: labelName,
            reason: 'Nama siswa kosong.',
          });
          continue;
        }

        if (!payload.nisn && !payload.nipd) {
          failures.push({
            rowNumber: rowNum,
            nama: labelName,
            reason: 'NISN dan NIPD keduanya kosong sehingga identitas tidak dapat diverifikasi.',
          });
          continue;
        }

        // Determine live match in current working list
        const nisnIdx = payload.nisn ? byNisn.get(payload.nisn) : undefined;
        const nipdIdx = payload.nipd ? byNipd.get(payload.nipd) : undefined;

        if (
          nisnIdx !== undefined &&
          nipdIdx !== undefined &&
          nisnIdx !== nipdIdx &&
          override === 'AUTO'
        ) {
          failures.push({
            rowNumber: rowNum,
            nama: labelName,
            reason: 'Konflik identitas: NISN dan NIPD cocok dengan dua siswa yang berbeda.',
          });
          continue;
        }

        let targetIdx: number | undefined =
          nisnIdx !== undefined ? nisnIdx : nipdIdx;

        if (
          targetIdx === undefined &&
          preview.matchedStudentId &&
          byId.has(preview.matchedStudentId)
        ) {
          targetIdx = byId.get(preview.matchedStudentId);
        }

        // Handle existing match according to conflictMode / override
        if (targetIdx !== undefined) {
          if (override === 'INSERT') {
            failures.push({
              rowNumber: rowNum,
              nama: labelName,
              reason: 'Tidak dapat menambah sebagai siswa baru karena NISN/NIPD sudah ada.',
            });
            continue;
          }

          const shouldUpdate =
            override === 'UPDATE' || options.conflictMode === 'UPDATE_EXISTING';

          if (!shouldUpdate) {
            // INSERT_NEW_ONLY or SKIP_DUPLICATES skips existing matches
            skippedCount++;
            continue;
          }

          const existing = all[targetIdx];
          // Ensure updating does not collide with another student's NISN/NIPD
          if (
            payload.nisn &&
            byNisn.has(payload.nisn) &&
            byNisn.get(payload.nisn) !== targetIdx
          ) {
            failures.push({
              rowNumber: rowNum,
              nama: labelName,
              reason: 'NISN bertabrakan dengan data siswa lain.',
            });
            continue;
          }
          if (
            payload.nipd &&
            byNipd.has(payload.nipd) &&
            byNipd.get(payload.nipd) !== targetIdx
          ) {
            failures.push({
              rowNumber: rowNum,
              nama: labelName,
              reason: 'NIPD bertabrakan dengan data siswa lain.',
            });
            continue;
          }

          all[targetIdx] = {
            ...existing,
            ...payload,
            id: existing.id,
            statusData: computeStatusData(payload),
            statusMutasi: sanitizeStatusMutasi(existing.statusMutasi),
            mutationInfo: existing.mutationInfo,
            classHistory: existing.classHistory,
            createdAt: existing.createdAt,
            updatedAt: nowIso,
          };
          rebuildIndexes();
          updatedCount++;
          continue;
        }

        const created: StudentRecord = {
          id: crypto.randomUUID(),
          ...payload,
          statusData: computeStatusData(payload),
          statusMutasi: 'AKTIF',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        all.push(created);
        rebuildIndexes();
        importedCount++;
      } catch (err) {
        failures.push({
          rowNumber: rowNum,
          nama: labelName,
          reason:
            err instanceof Error
              ? err.message
              : 'Kesalahan tidak terduga saat memproses baris siswa.',
        });
      }
    }

    if (importedCount > 0 || updatedCount > 0) {
      writeAllAtomic(all);
    }

    return {
      totalProcessed: options.rows.length,
      importedCount,
      updatedCount,
      skippedCount,
      failedCount: failures.length,
      failures,
    };
  }

  function restoreRawStudents(records: unknown[]): {
    restored: number;
    updated: number;
  } {
    if (!Array.isArray(records) || records.length === 0) {
      return { restored: 0, updated: 0 };
    }
    const all = readAll();
    const byId = new Map<string, number>();
    all.forEach((s, idx) => byId.set(s.id, idx));

    let restored = 0;
    let updated = 0;

    for (const raw of records) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<StudentRecord>;
      const id = String(item.id ?? '').trim();
      const payload = sanitizeStudentPayload(item);
      if (!id || !payload.nama) continue;

      const nowIso = new Date().toISOString();
      const normalized: StudentRecord = {
        id,
        ...payload,
        statusData: computeStatusData(payload),
        statusMutasi: sanitizeStatusMutasi(item.statusMutasi),
        mutationInfo:
          item.mutationInfo && typeof item.mutationInfo === 'object'
            ? item.mutationInfo
            : undefined,
        classHistory: Array.isArray(item.classHistory)
          ? item.classHistory
          : undefined,
        createdAt: String(item.createdAt ?? '').trim() || nowIso,
        updatedAt: String(item.updatedAt ?? '').trim() || nowIso,
      };

      const existingIdx = byId.get(id);
      if (existingIdx === undefined) {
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

  function promoteRombel(options: {
    sourceRombel: string;
    targetRombel: string;
    studentIds?: string[];
    academicYear?: string;
  }): { updatedCount: number; sourceRombel: string; targetRombel: string } {
    const src = cleanStr(options.sourceRombel).replace(/\s+/g, ' ');
    const dst = cleanStr(options.targetRombel).replace(/\s+/g, ' ');
    if (!src || !dst) {
      throw new StudentStoreError(
        400,
        'Rombel asal dan rombel tujuan wajib diisi.'
      );
    }
    if (src.toLowerCase() === dst.toLowerCase()) {
      throw new StudentStoreError(
        400,
        'Rombel tujuan harus berbeda dari rombel asal.'
      );
    }

    const idFilter =
      Array.isArray(options.studentIds) && options.studentIds.length > 0
        ? new Set(options.studentIds.map((id) => String(id).trim()).filter(Boolean))
        : null;

    const all = readAll();
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (let i = 0; i < all.length; i++) {
      const s = all[i];
      if (!isStudentActive(s)) continue;
      if (s.rombelSaatIni.trim().replace(/\s+/g, ' ').toLowerCase() !== src.toLowerCase()) {
        continue;
      }
      if (idFilter && !idFilter.has(s.id)) {
        continue;
      }
      const history = Array.isArray(s.classHistory) ? [...s.classHistory] : [];
      history.push({
        fromRombel: s.rombelSaatIni.trim(),
        toRombel: dst,
        changedAt: nowIso,
        reason: 'Kenaikan Kelas / Pindah Rombel',
        academicYear: cleanStr(options.academicYear),
      });
      all[i] = {
        ...s,
        rombelSaatIni: dst,
        classHistory: history,
        updatedAt: nowIso,
      };
      updatedCount++;
    }

    if (updatedCount === 0) {
      throw new StudentStoreError(
        404,
        'Tidak ada siswa aktif yang sesuai untuk diproses kenaikan kelas.'
      );
    }

    writeAllAtomic(all);
    return {
      updatedCount,
      sourceRombel: src,
      targetRombel: dst,
    };
  }

  function checkIdentifierConflicts(params: {
    nisn?: string;
    nipd?: string;
    nama?: string;
    tanggalLahir?: string;
    ibuNama?: string;
    excludeStudentId?: string;
  }): IdentifierConflictResult {
    const all = readAll();
    const excludeId = cleanStr(params.excludeStudentId);
    const nisnTarget = cleanStr(params.nisn).toLowerCase();
    const nipdTargetKey = canonicalNipdCompareKey(params.nipd);
    const nameDobKey = normalizeNameAndBirthKey(
      params.nama || '',
      params.tanggalLahir || ''
    );
    const ibuTarget = cleanStr(params.ibuNama).toLowerCase().replace(/\s+/g, ' ');

    const toConflictItem = (s: StudentRecord) => ({
      id: s.id,
      nama: s.nama,
      nipd: s.nipd,
      nisn: s.nisn,
      tanggalLahir: s.tanggalLahir,
      rombelSaatIni: s.rombelSaatIni,
      statusMutasi: sanitizeStatusMutasi(s.statusMutasi),
    });

    const nisnMatches = nisnTarget
      ? all
          .filter((s) => s.id !== excludeId && cleanStr(s.nisn).toLowerCase() === nisnTarget)
          .map(toConflictItem)
      : [];

    const nipdMatches = nipdTargetKey
      ? all
          .filter(
            (s) => s.id !== excludeId && canonicalNipdCompareKey(s.nipd) === nipdTargetKey
          )
          .map(toConflictItem)
      : [];

    const identityMatches = nameDobKey
      ? all
          .filter((s) => {
            if (s.id === excludeId) return false;
            if (normalizeNameAndBirthKey(s.nama, s.tanggalLahir) !== nameDobKey) {
              return false;
            }
            const existingIbu = cleanStr(s.ibu?.nama).toLowerCase().replace(/\s+/g, ' ');
            if (ibuTarget && existingIbu && ibuTarget !== existingIbu) {
              return false;
            }
            return true;
          })
          .map(toConflictItem)
      : [];

    return {
      hasConflict:
        nisnMatches.length > 0 ||
        nipdMatches.length > 0 ||
        identityMatches.length > 0,
      nisnMatches,
      nipdMatches,
      identityMatches,
    };
  }

  function updateStudentIdentifiersApproved(
    id: string,
    updates: { nipd?: string; nisn?: string }
  ): { student: StudentRecord; previousNipd: string; previousNisn: string } {
    const all = readAll();
    const idx = all.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new StudentStoreError(404, 'Data siswa tidak ditemukan.');
    }

    const existing = all[idx];
    const nextNipd = updates.nipd !== undefined ? cleanStr(updates.nipd) : existing.nipd;
    const nextNisn = updates.nisn !== undefined ? cleanStr(updates.nisn) : existing.nisn;

    if (!nextNisn && !nextNipd) {
      throw new StudentStoreError(400, 'Minimal NISN atau NIPD harus tetap terisi.');
    }
    if (
      nextNisn &&
      all.some((s) => s.id !== id && cleanStr(s.nisn) === nextNisn)
    ) {
      throw new StudentStoreError(409, `NISN ${nextNisn} sudah terdaftar pada siswa lain.`);
    }
    const nextNipdKey = canonicalNipdCompareKey(nextNipd);
    if (
      nextNipdKey &&
      all.some(
        (s) => s.id !== id && canonicalNipdCompareKey(s.nipd) === nextNipdKey
      )
    ) {
      throw new StudentStoreError(409, `NIPD ${nextNipd} sudah digunakan oleh siswa lain.`);
    }

    const mergedPayload = sanitizeStudentPayload({
      ...existing,
      nipd: nextNipd,
      nisn: nextNisn,
    });
    const updated: StudentRecord = {
      ...existing,
      ...mergedPayload,
      id: existing.id,
      statusData: computeStatusData(mergedPayload),
      statusMutasi: sanitizeStatusMutasi(existing.statusMutasi),
      mutationInfo: existing.mutationInfo,
      classHistory: existing.classHistory,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    all[idx] = updated;
    writeAllAtomic(all);
    return {
      student: updated,
      previousNipd: existing.nipd,
      previousNisn: existing.nisn,
    };
  }

  function mergeNonEmptyStudentPayload(
    existing: StudentRecord,
    incoming: Partial<StudentInputPayload>
  ): StudentInputPayload {
    const pick = (inc: unknown, cur: unknown) => {
      const a = cleanStr(inc);
      return a || cleanStr(cur);
    };
    const pickParent = (
      inc: Partial<StudentInputPayload['ayah']> | undefined,
      cur: StudentInputPayload['ayah'] | undefined
    ) => ({
      nama: pick(inc?.nama, cur?.nama),
      tahunLahir: pick(inc?.tahunLahir, cur?.tahunLahir),
      jenjangPendidikan: pick(inc?.jenjangPendidikan, cur?.jenjangPendidikan),
      pekerjaan: pick(inc?.pekerjaan, cur?.pekerjaan),
      penghasilan: pick(inc?.penghasilan, cur?.penghasilan),
      nik: pick(inc?.nik, cur?.nik),
    });

    return sanitizeStudentPayload({
      no: pick(incoming.no, existing.no),
      nama: pick(incoming.nama, existing.nama),
      nipd: pick(incoming.nipd, existing.nipd),
      jk: pick(incoming.jk, existing.jk),
      nisn: pick(incoming.nisn, existing.nisn),
      tempatLahir: pick(incoming.tempatLahir, existing.tempatLahir),
      tanggalLahir: pick(incoming.tanggalLahir, existing.tanggalLahir),
      nik: pick(incoming.nik, existing.nik),
      agama: pick(incoming.agama, existing.agama),
      noRegistrasiAktaLahir: pick(
        incoming.noRegistrasiAktaLahir,
        existing.noRegistrasiAktaLahir
      ),
      noKk: pick(incoming.noKk, existing.noKk),
      kebutuhanKhusus: pick(incoming.kebutuhanKhusus, existing.kebutuhanKhusus),
      anakKeBerapa: pick(incoming.anakKeBerapa, existing.anakKeBerapa),
      jmlSaudaraKandung: pick(
        incoming.jmlSaudaraKandung,
        existing.jmlSaudaraKandung
      ),
      alamat: pick(incoming.alamat, existing.alamat),
      rt: pick(incoming.rt, existing.rt),
      rw: pick(incoming.rw, existing.rw),
      dusun: pick(incoming.dusun, existing.dusun),
      kelurahan: pick(incoming.kelurahan, existing.kelurahan),
      kecamatan: pick(incoming.kecamatan, existing.kecamatan),
      kodePos: pick(incoming.kodePos, existing.kodePos),
      jenisTinggal: pick(incoming.jenisTinggal, existing.jenisTinggal),
      alatTransportasi: pick(
        incoming.alatTransportasi,
        existing.alatTransportasi
      ),
      telepon: pick(incoming.telepon, existing.telepon),
      hp: pick(incoming.hp, existing.hp),
      email: pick(incoming.email, existing.email),
      lintang: pick(incoming.lintang, existing.lintang),
      bujur: pick(incoming.bujur, existing.bujur),
      jarakRumahKeSekolahKm: pick(
        incoming.jarakRumahKeSekolahKm,
        existing.jarakRumahKeSekolahKm
      ),
      ayah: pickParent(incoming.ayah, existing.ayah),
      ibu: pickParent(incoming.ibu, existing.ibu),
      wali: pickParent(incoming.wali, existing.wali),
      rombelSaatIni: pick(incoming.rombelSaatIni, existing.rombelSaatIni),
      sekolahAsal: pick(incoming.sekolahAsal, existing.sekolahAsal),
      skhun: pick(incoming.skhun, existing.skhun),
      noPesertaUjianNasional: pick(
        incoming.noPesertaUjianNasional,
        existing.noPesertaUjianNasional
      ),
      noSeriIjazah: pick(incoming.noSeriIjazah, existing.noSeriIjazah),
      penerimaKps: pick(incoming.penerimaKps, existing.penerimaKps),
      noKps: pick(incoming.noKps, existing.noKps),
      penerimaKip: pick(incoming.penerimaKip, existing.penerimaKip),
      nomorKip: pick(incoming.nomorKip, existing.nomorKip),
      namaDiKip: pick(incoming.namaDiKip, existing.namaDiKip),
      nomorKks: pick(incoming.nomorKks, existing.nomorKks),
      bank: pick(incoming.bank, existing.bank),
      nomorRekeningBank: pick(
        incoming.nomorRekeningBank,
        existing.nomorRekeningBank
      ),
      rekeningAtasNama: pick(
        incoming.rekeningAtasNama,
        existing.rekeningAtasNama
      ),
      layakPip: pick(incoming.layakPip, existing.layakPip),
      alasanLayakPip: pick(incoming.alasanLayakPip, existing.alasanLayakPip),
      beratBadan: pick(incoming.beratBadan, existing.beratBadan),
      tinggiBadan: pick(incoming.tinggiBadan, existing.tinggiBadan),
      lingkarKepala: pick(incoming.lingkarKepala, existing.lingkarKepala),
    });
  }

  function applyDapodikStudentSyncBatch(
    items: Array<{
      externalId: string;
      targetStudentId: string | null;
      payload: Partial<StudentInputPayload>;
      academicYear?: string;
    }>
  ): {
    insertedCount: number;
    updatedCount: number;
    unchangedCount: number;
    idMappings: Array<{ externalId: string; internalId: string }>;
    updatedStudentIds: string[];
    failures: Array<{ name: string; reason: string }>;
  } {
    const all = readAll();
    const byId = new Map<string, number>();
    const byNisn = new Map<string, number>();
    const byNipd = new Map<string, number>();

    const rebuildIndexes = () => {
      byId.clear();
      byNisn.clear();
      byNipd.clear();
      all.forEach((s, idx) => {
        byId.set(s.id, idx);
        if (s.nisn.trim()) byNisn.set(s.nisn.trim(), idx);
        if (s.nipd.trim()) byNipd.set(s.nipd.trim(), idx);
      });
    };
    rebuildIndexes();

    let insertedCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    const idMappings: Array<{ externalId: string; internalId: string }> = [];
    const updatedStudentIds: string[] = [];
    const failures: Array<{ name: string; reason: string }> = [];
    const nowIso = new Date().toISOString();

    for (const item of items) {
      const incoming = sanitizeStudentPayload(item.payload);
      const label = incoming.nama || item.externalId || 'Siswa Dapodik';

      if (!incoming.nama) {
        failures.push({ name: label, reason: 'Nama siswa dari Dapodik kosong.' });
        continue;
      }

      let targetIdx: number | undefined =
        item.targetStudentId && byId.has(item.targetStudentId)
          ? byId.get(item.targetStudentId)
          : undefined;

      if (targetIdx === undefined && incoming.nisn && byNisn.has(incoming.nisn)) {
        targetIdx = byNisn.get(incoming.nisn);
      }
      if (targetIdx === undefined && incoming.nipd && byNipd.has(incoming.nipd)) {
        targetIdx = byNipd.get(incoming.nipd);
      }

      if (targetIdx !== undefined) {
        const existing = all[targetIdx];
        if (
          incoming.nisn &&
          byNisn.has(incoming.nisn) &&
          byNisn.get(incoming.nisn) !== targetIdx
        ) {
          failures.push({
            name: label,
            reason: `NISN ${incoming.nisn} bentrok dengan data siswa lain di database.`,
          });
          continue;
        }
        if (
          incoming.nipd &&
          byNipd.has(incoming.nipd) &&
          byNipd.get(incoming.nipd) !== targetIdx
        ) {
          failures.push({
            name: label,
            reason: `NIPD ${incoming.nipd} bentrok dengan data siswa lain di database.`,
          });
          continue;
        }

        const merged = mergeNonEmptyStudentPayload(existing, incoming);
        const changed = diffStudentFields(existing, merged);
        if (item.externalId) {
          idMappings.push({ externalId: item.externalId, internalId: existing.id });
        }

        if (changed.length === 0) {
          unchangedCount++;
          continue;
        }

        const history = Array.isArray(existing.classHistory)
          ? [...existing.classHistory]
          : [];
        if (
          cleanStr(existing.rombelSaatIni) &&
          cleanStr(merged.rombelSaatIni) &&
          cleanStr(existing.rombelSaatIni).toLowerCase() !==
            cleanStr(merged.rombelSaatIni).toLowerCase()
        ) {
          history.push({
            fromRombel: cleanStr(existing.rombelSaatIni),
            toRombel: cleanStr(merged.rombelSaatIni),
            changedAt: nowIso,
            reason: 'Sinkronisasi Web Service Dapodik',
            academicYear: cleanStr(item.academicYear),
          });
        }

        all[targetIdx] = {
          ...existing,
          ...merged,
          id: existing.id,
          statusData: computeStatusData(merged),
          statusMutasi: sanitizeStatusMutasi(existing.statusMutasi),
          mutationInfo: existing.mutationInfo,
          classHistory: history,
          createdAt: existing.createdAt,
          updatedAt: nowIso,
        };
        rebuildIndexes();
        updatedStudentIds.push(existing.id);
        updatedCount++;
        continue;
      }

      if (!incoming.nisn && !incoming.nipd && !incoming.nik) {
        failures.push({
          name: label,
          reason: 'NISN, NIPD, dan NIK kosong sehingga identitas unik siswa tidak valid.',
        });
        continue;
      }

      const created: StudentRecord = {
        id: crypto.randomUUID(),
        ...incoming,
        no: incoming.no || String(all.filter(isStudentActive).length + 1),
        statusData: computeStatusData(incoming),
        statusMutasi: 'AKTIF',
        classHistory: incoming.rombelSaatIni
          ? [
              {
                fromRombel: '',
                toRombel: incoming.rombelSaatIni,
                changedAt: nowIso,
                reason: 'Tarik Data Dapodik',
                academicYear: cleanStr(item.academicYear),
              },
            ]
          : [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      all.push(created);
      rebuildIndexes();
      if (item.externalId) {
        idMappings.push({ externalId: item.externalId, internalId: created.id });
      }
      updatedStudentIds.push(created.id);
      insertedCount++;
    }

    if (insertedCount > 0 || updatedCount > 0) {
      writeAllAtomic(all);
    }

    return {
      insertedCount,
      updatedCount,
      unchangedCount,
      idMappings,
      updatedStudentIds,
      failures,
    };
  }

  function deleteAllStudents(): string[] {
    const all = readAll();
    const deletedIds = all.map((s) => s.id);
    writeAllAtomic([]);
    return deletedIds;
  }

  function replaceFromBackupSnapshot(records: unknown[]): number {
    if (!Array.isArray(records)) return readAll().length;
    const restoredList: StudentRecord[] = [];
    const nowIso = new Date().toISOString();
    for (const raw of records) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Partial<StudentRecord>;
      const id = String(item.id ?? '').trim();
      const payload = sanitizeStudentPayload(item);
      if (!id || !payload.nama) continue;
      restoredList.push({
        id,
        ...payload,
        statusData: computeStatusData(payload),
        statusMutasi: sanitizeStatusMutasi(item.statusMutasi),
        mutationInfo:
          item.mutationInfo && typeof item.mutationInfo === 'object'
            ? item.mutationInfo
            : undefined,
        classHistory: Array.isArray(item.classHistory) ? item.classHistory : undefined,
        createdAt: String(item.createdAt ?? '').trim() || nowIso,
        updatedAt: String(item.updatedAt ?? '').trim() || nowIso,
      });
    }
    writeAllAtomic(restoredList);
    return restoredList.length;
  }

  return {
    getAllRaw,
    getActiveRaw,
    restoreRawStudents,
    replaceFromBackupSnapshot,
    listStudents,
    getStudentById,
    createStudent,
    updateStudent,
    updateStudentWithAudit,
    updateStudentSelfProfile,
    deleteStudent,
    deleteAllStudents,
    checkIdentifierConflicts,
    updateStudentIdentifiersApproved,
    markStudentExited,
    restoreStudentActive,
    admitOrLinkStudent,
    commitDapodikImport,
    applyDapodikStudentSyncBatch,
    promoteRombel,
  };
}
