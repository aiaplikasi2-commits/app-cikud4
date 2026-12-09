import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { StudentRecord } from '../src/types/student.ts';
import type { StudentMutationRecord } from '../src/types/mutation.ts';
import {
  deriveEntryClassCode,
  formatStandardNipd,
  isValidNipdAcademicYearPrefix,
  parseAcademicYearCode,
  parseStandardNipd,
  type NipdAuditAction,
  type NipdAuditEntry,
  type NipdComboStats,
  type NipdDuplicateGroup,
  type NipdHistorySnapshot,
  type NipdLedgerEntry,
  type NipdStudentValidationRow,
  type NipdValidationIssue,
  type NipdValidationReport,
  type NipdValidationStatus,
} from '../src/types/nipdValidation.ts';

export class NipdValidationError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeName(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeIdValue(val: string): string {
  return val.trim().toUpperCase();
}

export function canonicalNipdKey(val: string): string {
  const clean = cleanStr(val, 40);
  if (!clean) return '';
  const parsed = parseStandardNipd(clean);
  if (parsed.valid) {
    return `${parsed.yearCode}${parsed.classCode}${String(parsed.sequenceNumber).padStart(4, '0')}`;
  }
  return clean.replace(/[\s-]+/g, '').toUpperCase();
}

export function createNipdValidationStore(storageDir: string) {
  const ledgerFile = path.resolve(storageDir, 'nipd-ledger.json');
  let mutexTail: Promise<void> = Promise.resolve();

  async function withNipdLock<T>(task: () => Promise<T> | T): Promise<T> {
    const prev = mutexTail;
    let release!: () => void;
    mutexTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await task();
    } finally {
      release();
    }
  }

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readData(): NipdHistorySnapshot {
    ensureDir();
    if (!fs.existsSync(ledgerFile)) {
      return { ledger: [], audits: [], lastValidatedAt: null };
    }
    try {
      const raw = fs.readFileSync(ledgerFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<NipdHistorySnapshot>;
      return {
        ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
        audits: Array.isArray(parsed.audits) ? parsed.audits : [],
        lastValidatedAt:
          typeof parsed.lastValidatedAt === 'string' && parsed.lastValidatedAt.trim()
            ? parsed.lastValidatedAt.trim()
            : null,
      };
    } catch {
      return { ledger: [], audits: [], lastValidatedAt: null };
    }
  }

  function writeDataAtomic(data: NipdHistorySnapshot): void {
    ensureDir();
    const tempPath = `${ledgerFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, ledgerFile);
  }

  function getSnapshot(): NipdHistorySnapshot {
    return readData();
  }

  function ensureExistingNipdsInLedger(
    data: NipdHistorySnapshot,
    students: StudentRecord[],
    mutations: StudentMutationRecord[],
    defaultAcademicYear: string
  ): boolean {
    const knownNipds = new Set(
      data.ledger.map((l) => canonicalNipdKey(l.nipd)).filter(Boolean)
    );
    let dirty = false;
    const nowIso = new Date().toISOString();

    for (const s of students) {
      const nipd = cleanStr(s.nipd, 40);
      if (!nipd) continue;
      const key = canonicalNipdKey(nipd);
      if (!key || knownNipds.has(key)) continue;

      const parsed = parseStandardNipd(nipd);
      const yearCode = parsed.valid
        ? parsed.yearCode
        : parseAcademicYearCode(defaultAcademicYear, s.createdAt);
      const classCode = parsed.valid
        ? parsed.classCode
        : deriveEntryClassCode(s.rombelSaatIni);
      const seq = parsed.valid ? parsed.sequenceNumber : 0;

      data.ledger.push({
        id: `led_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        nipd,
        yearCode,
        classCode,
        sequenceNumber: seq,
        comboKey: `${yearCode}-${classCode}`,
        studentId: s.id,
        studentName: s.nama,
        nisn: cleanStr(s.nisn, 40),
        entryType: 'EXISTING',
        originSchool: cleanStr(s.sekolahAsal, 200),
        academicYear: defaultAcademicYear,
        targetClass: cleanStr(s.rombelSaatIni, 80),
        issuedBy: 'Sistem',
        issuedAt: s.createdAt || nowIso,
        active: s.statusMutasi !== 'KELUAR',
      });
      knownNipds.add(key);
      dirty = true;
    }

    for (const m of mutations) {
      const nipd = cleanStr(m.nipd, 40);
      if (!nipd) continue;
      const key = canonicalNipdKey(nipd);
      if (!key || knownNipds.has(key)) continue;

      const parsed = parseStandardNipd(nipd);
      const yearCode = parsed.valid
        ? parsed.yearCode
        : parseAcademicYearCode(m.academicYear || defaultAcademicYear, m.mutationDate);
      const classCode = parsed.valid
        ? parsed.classCode
        : deriveEntryClassCode(m.targetClass);
      const seq = parsed.valid ? parsed.sequenceNumber : 0;

      data.ledger.push({
        id: `led_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        nipd,
        yearCode,
        classCode,
        sequenceNumber: seq,
        comboKey: `${yearCode}-${classCode}`,
        studentId: m.studentId || null,
        studentName: m.studentName,
        nisn: cleanStr(m.nisn, 40),
        entryType: m.mutationType === 'MASUK' ? 'SISWA_PINDAHAN' : 'EXISTING',
        originSchool: cleanStr(m.originSchool, 200),
        academicYear: cleanStr(m.academicYear, 40) || defaultAcademicYear,
        targetClass: cleanStr(m.targetClass, 80),
        issuedBy: cleanStr(m.createdByName, 120) || 'Sistem',
        issuedAt: m.createdAt || nowIso,
        active: m.mutationType !== 'KELUAR',
      });
      knownNipds.add(key);
      dirty = true;
    }

    return dirty;
  }

  function findPriorNipdByNisn(
    nisn: string,
    students: StudentRecord[],
    mutations: StudentMutationRecord[],
    ledger: NipdLedgerEntry[]
  ): { nipd: string; source: 'STUDENT' | 'LEDGER' | 'MUTATION'; student?: StudentRecord } | null {
    const clean = cleanStr(nisn, 40);
    if (!clean) return null;

    const studentMatch = students.find(
      (s) =>
        cleanStr(s.nisn, 40) === clean &&
        Boolean(cleanStr(s.nipd, 40)) &&
        parseStandardNipd(s.nipd).valid
    );
    if (studentMatch) {
      return { nipd: cleanStr(studentMatch.nipd, 40), source: 'STUDENT', student: studentMatch };
    }

    const ledgerMatch = ledger.find(
      (l) =>
        cleanStr(l.nisn, 40) === clean &&
        Boolean(cleanStr(l.nipd, 40)) &&
        parseStandardNipd(l.nipd).valid
    );
    if (ledgerMatch) {
      return { nipd: cleanStr(ledgerMatch.nipd, 40), source: 'LEDGER' };
    }

    const mutMatch = mutations.find(
      (m) =>
        cleanStr(m.nisn, 40) === clean &&
        Boolean(cleanStr(m.nipd, 40)) &&
        parseStandardNipd(m.nipd).valid
    );
    if (mutMatch) {
      return { nipd: cleanStr(mutMatch.nipd, 40), source: 'MUTATION' };
    }

    return null;
  }

  function computeNextSequenceForCombo(
    yearCode: string,
    classCode: string,
    students: StudentRecord[],
    mutations: StudentMutationRecord[],
    ledger: NipdLedgerEntry[]
  ): { nipd: string; sequenceNumber: number; comboKey: string } {
    const cleanYear = String(yearCode).replace(/\D/g, '').slice(0, 4).padStart(4, '0');
    const cleanClass = String(classCode).replace(/\D/g, '').slice(0, 2).padStart(2, '0');
    const comboKey = `${cleanYear}-${cleanClass}`;

    const usedFull = new Set<string>();
    let maxSeq = 0;

    const inspectNipd = (raw: string) => {
      const clean = cleanStr(raw, 40);
      if (!clean) return;
      usedFull.add(normalizeIdValue(clean));
      usedFull.add(canonicalNipdKey(clean));
      const parsed = parseStandardNipd(clean);
      if (parsed.valid && parsed.comboKey === comboKey && parsed.sequenceNumber > maxSeq) {
        maxSeq = parsed.sequenceNumber;
      }
    };

    for (const entry of ledger) {
      inspectNipd(entry.nipd);
      if (entry.comboKey === comboKey && entry.sequenceNumber > maxSeq) {
        maxSeq = entry.sequenceNumber;
      }
    }
    for (const s of students) inspectNipd(s.nipd);
    for (const m of mutations) inspectNipd(m.nipd);

    let candidateSeq = maxSeq + 1;
    while (candidateSeq <= 9999) {
      const candidate = formatStandardNipd(cleanYear, cleanClass, candidateSeq);
      if (
        !usedFull.has(normalizeIdValue(candidate)) &&
        !usedFull.has(canonicalNipdKey(candidate))
      ) {
        return { nipd: candidate, sequenceNumber: candidateSeq, comboKey };
      }
      candidateSeq++;
    }

    throw new NipdValidationError(
      400,
      `Kapasitas nomor urut NIPD untuk kode ${comboKey} telah mencapai batas maksimal 9999 (9999 siswa). Gunakan kode tahun/kelas masuk lain atau periksa arsip.`
    );
  }

  function previewNextStandardNipd(params: {
    academicYear?: string;
    yearCode?: string;
    rombelOrClass?: string;
    classCode?: string;
    entryDate?: string;
    students: StudentRecord[];
    mutations: StudentMutationRecord[];
  }): {
    nipd: string;
    yearCode: string;
    classCode: string;
    sequenceNumber: number;
    comboKey: string;
    limitReached: boolean;
    warning?: string;
  } {
    const yearCode =
      params.yearCode && /^\d{4}$/.test(params.yearCode.trim())
        ? params.yearCode.trim()
        : parseAcademicYearCode(params.academicYear, params.entryDate);
    const classCode =
      params.classCode && /^\d{2}$/.test(params.classCode.trim())
        ? params.classCode.trim()
        : deriveEntryClassCode(params.rombelOrClass);
    const data = readData();
    try {
      const next = computeNextSequenceForCombo(
        yearCode,
        classCode,
        params.students,
        params.mutations,
        data.ledger
      );
      return {
        ...next,
        yearCode,
        classCode,
        limitReached: false,
      };
    } catch (err) {
      return {
        nipd: '',
        yearCode,
        classCode,
        sequenceNumber: 9999,
        comboKey: `${yearCode}-${classCode}`,
        limitReached: true,
        warning:
          err instanceof Error
            ? err.message
            : 'Nomor urut NIPD untuk kombinasi tahun dan kelas ini sudah mencapai 9999.',
      };
    }
  }

  function registerIssuedNipd(params: {
    nipd: string;
    studentId: string | null;
    studentName: string;
    nisn: string;
    entryType: NipdLedgerEntry['entryType'];
    originSchool?: string;
    academicYear?: string;
    targetClass?: string;
    issuedBy: string;
    auditAction?: NipdAuditAction;
    previousNipd?: string;
    auditReason?: string;
  }): { ledgerEntry: NipdLedgerEntry; auditEntry?: NipdAuditEntry } {
    const cleanNipd = cleanStr(params.nipd, 40);
    if (!cleanNipd) {
      throw new NipdValidationError(400, 'NIPD wajib diisi untuk dicatat ke buku induk NIPD.');
    }

    const data = readData();
    const parsed = parseStandardNipd(cleanNipd);
    const yearCode = parsed.valid
      ? parsed.yearCode
      : parseAcademicYearCode(params.academicYear);
    const classCode = parsed.valid
      ? parsed.classCode
      : deriveEntryClassCode(params.targetClass);
    const nowIso = new Date().toISOString();

    const cleanKey = canonicalNipdKey(cleanNipd);
    const existingIdx = data.ledger.findIndex(
      (l) => canonicalNipdKey(l.nipd) === cleanKey
    );

    const ledgerEntry: NipdLedgerEntry = {
      id:
        existingIdx >= 0
          ? data.ledger[existingIdx].id
          : `led_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      nipd: cleanNipd,
      yearCode,
      classCode,
      sequenceNumber: parsed.valid ? parsed.sequenceNumber : 0,
      comboKey: `${yearCode}-${classCode}`,
      studentId: params.studentId,
      studentName: cleanStr(params.studentName, 200) || 'Siswa',
      nisn: cleanStr(params.nisn, 40),
      entryType: params.entryType,
      originSchool: cleanStr(params.originSchool, 200),
      academicYear: cleanStr(params.academicYear, 40),
      targetClass: cleanStr(params.targetClass, 80),
      issuedBy: cleanStr(params.issuedBy, 120) || 'Operator',
      issuedAt: existingIdx >= 0 ? data.ledger[existingIdx].issuedAt : nowIso,
      active: true,
    };

    if (existingIdx >= 0) {
      data.ledger[existingIdx] = ledgerEntry;
    } else {
      data.ledger.push(ledgerEntry);
    }

    let auditEntry: NipdAuditEntry | undefined;
    if (params.auditAction && params.studentId) {
      auditEntry = {
        id: `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        studentId: params.studentId,
        studentName: cleanStr(params.studentName, 200) || 'Siswa',
        nisn: cleanStr(params.nisn, 40),
        previousNipd: cleanStr(params.previousNipd, 40),
        newNipd: cleanNipd,
        action: params.auditAction,
        reason:
          cleanStr(params.auditReason, 400) ||
          'Pembuatan / pembaruan NIPD oleh Operator',
        approvedBy: cleanStr(params.issuedBy, 120) || 'Operator',
        createdAt: nowIso,
      };
      data.audits.unshift(auditEntry);
      if (data.audits.length > 2000) {
        data.audits = data.audits.slice(0, 2000);
      }
    }

    writeDataAtomic(data);
    return { ledgerEntry, auditEntry };
  }

  function recordAuditEntry(params: {
    studentId: string;
    studentName: string;
    nisn: string;
    previousNipd: string;
    newNipd: string;
    action: NipdAuditAction;
    reason: string;
    approvedBy: string;
  }): NipdAuditEntry {
    const data = readData();
    const entry: NipdAuditEntry = {
      id: `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      studentId: params.studentId,
      studentName: cleanStr(params.studentName, 200) || 'Siswa',
      nisn: cleanStr(params.nisn, 40),
      previousNipd: cleanStr(params.previousNipd, 40),
      newNipd: cleanStr(params.newNipd, 40),
      action: params.action,
      reason: cleanStr(params.reason, 400) || 'Perbaikan data oleh Operator',
      approvedBy: cleanStr(params.approvedBy, 120) || 'Operator',
      createdAt: new Date().toISOString(),
    };
    data.audits.unshift(entry);
    if (data.audits.length > 2000) {
      data.audits = data.audits.slice(0, 2000);
    }
    writeDataAtomic(data);
    return entry;
  }

  function runValidationScan(params: {
    students: StudentRecord[];
    mutations: StudentMutationRecord[];
    defaultAcademicYear?: string;
    persistTimestamp?: boolean;
  }): NipdValidationReport {
    const data = readData();
    const defaultAcademicYear = cleanStr(params.defaultAcademicYear, 40) || '';
    const defaultYearCode = parseAcademicYearCode(defaultAcademicYear);

    const seeded = ensureExistingNipdsInLedger(
      data,
      params.students,
      params.mutations,
      defaultAcademicYear
    );
    const nowIso = new Date().toISOString();
    if (params.persistTimestamp || seeded) {
      data.lastValidatedAt = nowIso;
      writeDataAtomic(data);
    }

    const students = params.students;
    const byNipd = new Map<string, StudentRecord[]>();
    const byNisn = new Map<string, StudentRecord[]>();
    const byComboSeq = new Map<string, StudentRecord[]>();
    const byNameDob = new Map<string, StudentRecord[]>();

    for (const s of students) {
      const nipdKey = canonicalNipdKey(s.nipd);
      if (nipdKey) {
        const list = byNipd.get(nipdKey) || [];
        list.push(s);
        byNipd.set(nipdKey, list);
      }

      const nisnKey = normalizeIdValue(s.nisn);
      if (nisnKey) {
        const list = byNisn.get(nisnKey) || [];
        list.push(s);
        byNisn.set(nisnKey, list);
      }

      const parsed = parseStandardNipd(s.nipd);
      if (parsed.valid) {
        const seqKey = `${parsed.comboKey}:${parsed.sequenceNumber}`;
        const list = byComboSeq.get(seqKey) || [];
        list.push(s);
        byComboSeq.set(seqKey, list);
      }

      const nameKey = normalizeName(s.nama);
      const dobKey = cleanStr(s.tanggalLahir, 40);
      if (nameKey && dobKey) {
        const key = `${nameKey}|${dobKey}`;
        const list = byNameDob.get(key) || [];
        list.push(s);
        byNameDob.set(key, list);
      }
    }

    const summary = {
      validCount: 0,
      invalidCount: 0,
      warningCount: 0,
      duplicateNipdCount: 0,
      duplicateNisnCount: 0,
      invalidFormatCount: 0,
      sequenceConflictCount: 0,
      emptyNipdCount: 0,
      potentialDuplicateIdentityCount: 0,
      incompleteDataCount: 0,
    };

    const rows: NipdStudentValidationRow[] = [];

    for (const s of students) {
      const issues: NipdValidationIssue[] = [];
      const nipdClean = cleanStr(s.nipd, 40);
      const nisnClean = cleanStr(s.nisn, 40);
      const parsedNipd = parseStandardNipd(nipdClean);
      const isActive = s.statusMutasi !== 'KELUAR' && s.statusMutasi !== 'LULUS';

      if (nipdClean) {
        const dupList = byNipd.get(canonicalNipdKey(nipdClean)) || [];
        if (dupList.length > 1) {
          const others = dupList.filter((o) => o.id !== s.id);
          const partnerText = others
            .map((o) => `${o.nama}${o.rombelSaatIni ? ` (${o.rombelSaatIni})` : ''}`)
            .join(', ');
          issues.push({
            category: 'NIPD_GANDA',
            severity: 'INVALID',
            title: 'NIPD Ganda',
            description: `${s.nama} dan ${partnerText} punya NIPD sama (${nipdClean}).`,
            conflictingStudentIds: others.map((o) => o.id),
            conflictingNames: others.map(
              (o) => `${o.nama}${o.rombelSaatIni ? ` (${o.rombelSaatIni})` : ''}`
            ),
            suggestedAction:
              'Perbaiki NIPD untuk salah satu siswa duplikat melalui konfirmasi Operator.',
          });
          summary.duplicateNipdCount++;
        }

        if (!parsedNipd.valid) {
          const digitsOnly = nipdClean.replace(/\D/g, '');
          const hasInvalidChars = !/^[\d-]+$/.test(nipdClean);
          let formatTitle = 'Format NIPD Tidak Valid';
          let formatDesc = `NIPD "${nipdClean}" tidak sesuai format 10 digit yang valid (contoh: 2122010030 atau ${defaultYearCode}-01-0001).`;

          if (hasInvalidChars) {
            formatDesc = `NIPD "${nipdClean}" mengandung karakter selain angka. NIPD valid harus berjumlah tepat 10 digit angka dengan awalan tahun ajaran (contoh: 2122010030 atau ${defaultYearCode}-01-0001).`;
          } else if (digitsOnly.length < 10) {
            formatTitle = 'NIPD Kurang dari 10 Digit';
            formatDesc = `NIPD "${nipdClean}" hanya ${digitsOnly.length} digit (kurang dari 10 digit). NIPD valid harus berjumlah 10 digit dengan awalan tahun ajaran.`;
          } else if (digitsOnly.length > 10) {
            formatTitle = 'NIPD Lebih dari 10 Digit';
            formatDesc = `NIPD "${nipdClean}" berjumlah ${digitsOnly.length} digit (lebih dari 10 digit). NIPD valid harus berjumlah 10 digit dengan awalan tahun ajaran.`;
          } else if (parsedNipd.invalidReason === 'INVALID_ACADEMIC_YEAR_PREFIX') {
            formatTitle = 'NIPD Tidak Berawalan Tahun Ajaran';
            formatDesc = `NIPD "${nipdClean}" tidak diawali kode tahun ajaran 4 digit yang valid (awalan ditemukan: "${parsedNipd.yearCode}"; contoh yang valid: 2122, 2223, 2324, 2425, 2526, ${defaultYearCode}).`;
          } else if (parsedNipd.invalidReason === 'INVALID_SEQUENCE') {
            formatTitle = 'Nomor Urut NIPD Tidak Valid';
            formatDesc = `NIPD "${nipdClean}" memiliki nomor urut 0000 di luar rentang 0001–9999.`;
          }

          issues.push({
            category: 'FORMAT_NIPD_TIDAK_VALID',
            severity: 'INVALID',
            title: formatTitle,
            description: formatDesc,
            conflictingStudentIds: [],
            conflictingNames: [],
            suggestedAction:
              'Terbitkan NIPD baru atau perbaiki di Menu Tanpa NIPD agar tepat 10 digit berawalan tahun ajaran (TTTT-KK-NNNN).',
          });
          summary.invalidFormatCount++;
        } else {
          const seqKey = `${parsedNipd.comboKey}:${parsedNipd.sequenceNumber}`;
          const seqList = byComboSeq.get(seqKey) || [];
          const normalizedConflict = seqList.filter(
            (o) =>
              o.id !== s.id &&
              canonicalNipdKey(o.nipd) !== canonicalNipdKey(nipdClean)
          );
          if (normalizedConflict.length > 0) {
            issues.push({
              category: 'NOMOR_URUT_BENTROK',
              severity: 'INVALID',
              title: 'Nomor Urut NIPD Bentrok',
              description: `Kombinasi ${parsedNipd.comboKey} nomor urut ${String(parsedNipd.sequenceNumber).padStart(4, '0')} bentrok dengan ${normalizedConflict.map((o) => o.nama).join(', ')}.`,
              conflictingStudentIds: normalizedConflict.map((o) => o.id),
              conflictingNames: normalizedConflict.map((o) => o.nama),
              suggestedAction: 'Tetapkan nomor urut baru yang belum pernah digunakan.',
            });
            summary.sequenceConflictCount++;
          }
        }
      } else if (isActive) {
        issues.push({
          category: 'NIPD_KOSONG',
          severity: 'INVALID',
          title: 'Tidak Punya NIPD',
          description: 'Siswa aktif belum memiliki NIPD. Wajib dibuatkan NIPD 10 digit (format TTTT-KK-NNNN).',
          conflictingStudentIds: [],
          conflictingNames: [],
          suggestedAction: 'Buat NIPD otomatis tanpa mengubah siswa lain.',
        });
        summary.emptyNipdCount++;
      }

      if (nisnClean) {
        const dupNisn = byNisn.get(normalizeIdValue(nisnClean)) || [];
        if (dupNisn.length > 1) {
          const others = dupNisn.filter((o) => o.id !== s.id);
          const partnerText = others
            .map((o) => `${o.nama}${o.rombelSaatIni ? ` (${o.rombelSaatIni})` : ''}`)
            .join(', ');
          issues.push({
            category: 'NISN_GANDA',
            severity: 'INVALID',
            title: 'NISN Ganda',
            description: `${s.nama} dan ${partnerText} punya NISN sama (${nisnClean}).`,
            conflictingStudentIds: others.map((o) => o.id),
            conflictingNames: others.map(
              (o) => `${o.nama}${o.rombelSaatIni ? ` (${o.rombelSaatIni})` : ''}`
            ),
            suggestedAction: 'Periksa NISN asli pada kartu Dapodik/Verval PD siswa terkait.',
          });
          summary.duplicateNisnCount++;
        }
      }

      const nameKey = normalizeName(s.nama);
      const dobKey = cleanStr(s.tanggalLahir, 40);
      if (nameKey && dobKey) {
        const identityList = byNameDob.get(`${nameKey}|${dobKey}`) || [];
        if (identityList.length > 1) {
          const others = identityList.filter((o) => o.id !== s.id);
          const sameMotherOthers = others.filter((o) => {
            const m1 = normalizeName(s.ibu?.nama || '');
            const m2 = normalizeName(o.ibu?.nama || '');
            return !m1 || !m2 || m1 === m2;
          });
          if (sameMotherOthers.length > 0) {
            issues.push({
              category: 'IDENTITAS_POTENSIAL_GANDA',
              severity: 'WARNING',
              title: 'Identitas Berpotensi Ganda',
              description: `Nama & tanggal lahir sama dengan ${sameMotherOthers.map((o) => o.nama).join(', ')}.`,
              conflictingStudentIds: sameMotherOthers.map((o) => o.id),
              conflictingNames: sameMotherOthers.map((o) => o.nama),
              suggestedAction: 'Verifikasi apakah siswa adalah orang yang sama atau kembar/kebetulan sama.',
            });
            summary.potentialDuplicateIdentityCount++;
          }
        }
      }

      if (s.statusData === 'PERLU_PERIKSA') {
        issues.push({
          category: 'DATA_BELUM_LENGKAP',
          severity: 'WARNING',
          title: 'Data Induk Belum Lengkap',
          description: 'Beberapa kolom wajib Dapodik (NISN/NIPD/JK/TTL/Rombel) perlu dilengkapi.',
          conflictingStudentIds: [],
          conflictingNames: [],
          suggestedAction: 'Lengkapi biodata siswa pada menu Siswa.',
        });
        summary.incompleteDataCount++;
      }

      let rowStatus: NipdValidationStatus = 'VALID';
      if (issues.some((i) => i.severity === 'INVALID')) {
        rowStatus = 'INVALID';
        summary.invalidCount++;
      } else if (issues.some((i) => i.severity === 'WARNING')) {
        rowStatus = 'WARNING';
        summary.warningCount++;
      } else {
        summary.validCount++;
      }

      rows.push({
        studentId: s.id,
        nama: s.nama,
        nisn: nisnClean,
        nipd: nipdClean,
        jk: s.jk,
        tempatLahir: s.tempatLahir,
        tanggalLahir: s.tanggalLahir,
        rombelSaatIni: s.rombelSaatIni,
        statusMutasi: s.statusMutasi || 'AKTIF',
        statusData: s.statusData,
        status: rowStatus,
        issues,
        parsedNipd,
      });
    }

    rows.sort((a, b) => {
      const rank = (s: NipdValidationStatus) =>
        s === 'INVALID' ? 0 : s === 'WARNING' ? 1 : 2;
      if (rank(a.status) !== rank(b.status)) {
        return rank(a.status) - rank(b.status);
      }
      return a.nama.localeCompare(b.nama, 'id');
    });

    const comboMap = new Map<string, NipdComboStats>();
    for (const entry of data.ledger) {
      if (
        !entry.yearCode ||
        !entry.classCode ||
        !isValidNipdAcademicYearPrefix(entry.yearCode) ||
        entry.sequenceNumber <= 0
      ) {
        continue;
      }
      const key = `${entry.yearCode}-${entry.classCode}`;
      const existing = comboMap.get(key) || {
        comboKey: key,
        yearCode: entry.yearCode,
        classCode: entry.classCode,
        highestSequence: 0,
        totalIssued: 0,
        remainingCapacity: 9999,
      };
      existing.totalIssued++;
      if (entry.sequenceNumber > existing.highestSequence) {
        existing.highestSequence = entry.sequenceNumber;
      }
      existing.remainingCapacity = Math.max(0, 9999 - existing.highestSequence);
      comboMap.set(key, existing);
    }

    const duplicateNipdGroups: NipdDuplicateGroup[] = [];
    for (const [, list] of byNipd.entries()) {
      if (list.length > 1) {
        const sorted = list.slice().sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        duplicateNipdGroups.push({
          identifier: sorted.map((x) => cleanStr(x.nipd, 40)).filter(Boolean)[0] || '',
          students: sorted.map((x) => ({
            studentId: x.id,
            nama: x.nama,
            rombelSaatIni: x.rombelSaatIni,
            nisn: cleanStr(x.nisn, 40),
            nipd: cleanStr(x.nipd, 40),
            statusMutasi: x.statusMutasi || 'AKTIF',
          })),
        });
      }
    }
    duplicateNipdGroups.sort((a, b) => a.identifier.localeCompare(b.identifier, 'id'));

    const duplicateNisnGroups: NipdDuplicateGroup[] = [];
    for (const [, list] of byNisn.entries()) {
      if (list.length > 1) {
        const sorted = list.slice().sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        duplicateNisnGroups.push({
          identifier: sorted.map((x) => cleanStr(x.nisn, 40)).filter(Boolean)[0] || '',
          students: sorted.map((x) => ({
            studentId: x.id,
            nama: x.nama,
            rombelSaatIni: x.rombelSaatIni,
            nisn: cleanStr(x.nisn, 40),
            nipd: cleanStr(x.nipd, 40),
            statusMutasi: x.statusMutasi || 'AKTIF',
          })),
        });
      }
    }
    duplicateNisnGroups.sort((a, b) => a.identifier.localeCompare(b.identifier, 'id'));

    return {
      lastValidatedAt: data.lastValidatedAt || nowIso,
      totalStudents: students.length,
      activeStudents: students.filter(
        (s) => s.statusMutasi !== 'KELUAR' && s.statusMutasi !== 'LULUS'
      ).length,
      defaultYearCode,
      defaultAcademicYear,
      summary,
      rows,
      duplicateNipdGroups,
      duplicateNisnGroups,
      ledger: data.ledger
        .slice()
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || '')),
      audits: data.audits.slice(0, 300),
      comboStats: Array.from(comboMap.values()).sort((a, b) =>
        b.comboKey.localeCompare(a.comboKey)
      ),
    };
  }

  function mergeSnapshot(incoming: Partial<NipdHistorySnapshot>): {
    restored: number;
    updated: number;
  } {
    const data = readData();
    const ledgerById = new Map<string, number>();
    const ledgerByNipd = new Set<string>();
    data.ledger.forEach((l, i) => {
      ledgerById.set(l.id, i);
      const k = canonicalNipdKey(l.nipd);
      if (k) ledgerByNipd.add(k);
    });
    const auditById = new Set(data.audits.map((a) => a.id));

    let restored = 0;
    let updated = 0;

    for (const item of incoming.ledger || []) {
      if (!item || !item.id || !item.nipd) continue;
      const idx = ledgerById.get(item.id);
      const itemKey = canonicalNipdKey(item.nipd);
      if (idx === undefined) {
        if (!itemKey || ledgerByNipd.has(itemKey)) continue;
        ledgerById.set(item.id, data.ledger.length);
        ledgerByNipd.add(itemKey);
        data.ledger.push(item);
        restored++;
      }
    }

    for (const aud of incoming.audits || []) {
      if (!aud || !aud.id || auditById.has(aud.id)) continue;
      auditById.add(aud.id);
      data.audits.push(aud);
      restored++;
    }

    if (incoming.lastValidatedAt) {
      if (
        !data.lastValidatedAt ||
        Date.parse(incoming.lastValidatedAt) > Date.parse(data.lastValidatedAt)
      ) {
        data.lastValidatedAt = incoming.lastValidatedAt;
        updated++;
      }
    }

    if (restored > 0 || updated > 0) {
      data.audits.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      writeDataAtomic(data);
    }

    return { restored, updated };
  }

  return {
    withNipdLock,
    getSnapshot,
    mergeSnapshot,
    findPriorNipdByNisn,
    computeNextSequenceForCombo,
    previewNextStandardNipd,
    registerIssuedNipd,
    recordAuditEntry,
    runValidationScan,
  };
}
