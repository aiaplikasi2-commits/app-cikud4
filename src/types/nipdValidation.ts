export type NipdValidationStatus = 'INVALID' | 'WARNING' | 'VALID';

export type NipdIssueCategory =
  | 'NIPD_GANDA'
  | 'FORMAT_NIPD_TIDAK_VALID'
  | 'NOMOR_URUT_BENTROK'
  | 'NISN_GANDA'
  | 'NIPD_KOSONG'
  | 'IDENTITAS_POTENSIAL_GANDA'
  | 'DATA_BELUM_LENGKAP';

export type NipdEntryMode = 'SISWA_BARU' | 'SISWA_PINDAHAN' | 'LENGKAPI_EKSISTING';

export interface NipdLedgerEntry {
  id: string;
  nipd: string;
  yearCode: string;
  classCode: string;
  sequenceNumber: number;
  comboKey: string;
  studentId: string | null;
  studentName: string;
  nisn: string;
  entryType: 'SISWA_BARU' | 'SISWA_PINDAHAN' | 'IMPORT' | 'REPAIR' | 'EXISTING';
  originSchool: string;
  academicYear: string;
  targetClass: string;
  issuedBy: string;
  issuedAt: string;
  active: boolean;
}

export type NipdAuditAction =
  | 'GENERATE_NEW'
  | 'GENERATE_TRANSFER'
  | 'REUSE_TRANSFER'
  | 'BATCH_GENERATE'
  | 'REPAIR_NIPD'
  | 'REPAIR_NISN';

export interface NipdAuditEntry {
  id: string;
  studentId: string;
  studentName: string;
  nisn: string;
  previousNipd: string;
  newNipd: string;
  action: NipdAuditAction;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

export interface NipdValidationIssue {
  category: NipdIssueCategory;
  severity: 'INVALID' | 'WARNING';
  title: string;
  description: string;
  conflictingStudentIds: string[];
  conflictingNames: string[];
  suggestedAction?: string;
}

export interface ParsedStandardNipd {
  valid: boolean;
  yearCode: string;
  classCode: string;
  sequenceNumber: number;
  comboKey: string;
  digitCount?: number;
  formatKind?: 'STANDARD_DASHED' | 'COMPACT_10_DIGIT' | 'LEGACY_SHORT' | 'INVALID';
  invalidReason?: 'FORMAT_OR_LENGTH' | 'INVALID_ACADEMIC_YEAR_PREFIX' | 'INVALID_SEQUENCE';
}

export interface NipdDuplicateStudentRef {
  studentId: string;
  nama: string;
  rombelSaatIni: string;
  nisn: string;
  nipd: string;
  statusMutasi: 'AKTIF' | 'KELUAR' | 'LULUS';
}

export interface NipdDuplicateGroup {
  identifier: string;
  students: NipdDuplicateStudentRef[];
}

export interface NipdStudentValidationRow {
  studentId: string;
  nama: string;
  nisn: string;
  nipd: string;
  jk: string;
  tempatLahir: string;
  tanggalLahir: string;
  rombelSaatIni: string;
  statusMutasi: 'AKTIF' | 'KELUAR' | 'LULUS';
  statusData: 'LENGKAP' | 'PERLU_PERIKSA';
  status: NipdValidationStatus;
  issues: NipdValidationIssue[];
  parsedNipd: ParsedStandardNipd;
}

export interface NipdComboStats {
  comboKey: string;
  yearCode: string;
  classCode: string;
  highestSequence: number;
  totalIssued: number;
  remainingCapacity: number;
}

export interface NipdValidationReport {
  lastValidatedAt: string;
  totalStudents: number;
  activeStudents: number;
  defaultYearCode: string;
  defaultAcademicYear: string;
  summary: {
    validCount: number;
    invalidCount: number;
    warningCount: number;
    duplicateNipdCount: number;
    duplicateNisnCount: number;
    invalidFormatCount: number;
    sequenceConflictCount: number;
    emptyNipdCount: number;
    potentialDuplicateIdentityCount: number;
    incompleteDataCount: number;
  };
  rows: NipdStudentValidationRow[];
  duplicateNipdGroups: NipdDuplicateGroup[];
  duplicateNisnGroups: NipdDuplicateGroup[];
  ledger: NipdLedgerEntry[];
  audits: NipdAuditEntry[];
  comboStats: NipdComboStats[];
}

export interface NipdHistorySnapshot {
  ledger: NipdLedgerEntry[];
  audits: NipdAuditEntry[];
  lastValidatedAt: string | null;
}

export interface IdentifierConflictItem {
  id: string;
  nama: string;
  nipd: string;
  nisn: string;
  tanggalLahir: string;
  rombelSaatIni: string;
  statusMutasi: string;
}

export interface IdentifierConflictResult {
  hasConflict: boolean;
  nisnMatches: IdentifierConflictItem[];
  nipdMatches: IdentifierConflictItem[];
  identityMatches: IdentifierConflictItem[];
}

export function parseAcademicYearCode(
  academicYear?: string,
  dateIso?: string
): string {
  const raw = String(academicYear ?? '').trim();
  const twoYearMatch = /(\d{4})\s*[/\-]\s*(\d{4})/.exec(raw);
  if (twoYearMatch) {
    const y1 = Number.parseInt(twoYearMatch[1], 10);
    const y2 = Number.parseInt(twoYearMatch[2], 10);
    return `${String(y1 % 100).padStart(2, '0')}${String(y2 % 100).padStart(2, '0')}`;
  }
  if (/^\d{4}$/.test(raw)) {
    const num = Number.parseInt(raw, 10);
    if (num >= 1990 && num <= 2099) {
      return `${String(num % 100).padStart(2, '0')}${String((num + 1) % 100).padStart(2, '0')}`;
    }
    return raw;
  }

  let year = new Date().getFullYear();
  let month = new Date().getMonth() + 1;
  if (dateIso && /^(\d{4})-(\d{2})/.test(dateIso.trim())) {
    const m = /^(\d{4})-(\d{2})/.exec(dateIso.trim());
    if (m) {
      year = Number.parseInt(m[1], 10);
      month = Number.parseInt(m[2], 10);
    }
  }
  const startYear = month >= 7 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear % 100).padStart(2, '0')}${String(endYear % 100).padStart(2, '0')}`;
}

export function deriveEntryClassCode(rombelOrClass?: string): string {
  const raw = String(rombelOrClass ?? '').trim().toUpperCase();
  if (!raw) return '01';

  const digitMatch = /(1[0-2]|0?[1-9])/.exec(raw);
  if (digitMatch) {
    const parsed = Number.parseInt(digitMatch[1], 10);
    if (parsed >= 1 && parsed <= 99) {
      return String(parsed).padStart(2, '0');
    }
  }

  const romanMap: Array<[RegExp, number]> = [
    [/\bXII\b/, 12],
    [/\bXI\b/, 11],
    [/\bIX\b/, 9],
    [/\bVIII\b/, 8],
    [/\bVII\b/, 7],
    [/\bVI\b/, 6],
    [/\bIV\b/, 4],
    [/\bV\b/, 5],
    [/\bIII\b/, 3],
    [/\bII\b/, 2],
    [/\bI\b/, 1],
    [/\bX\b/, 10],
  ];
  for (const [pattern, val] of romanMap) {
    if (pattern.test(raw)) {
      return String(val).padStart(2, '0');
    }
  }

  return '01';
}

export function isValidNipdAcademicYearPrefix(yearCode: string): boolean {
  const clean = String(yearCode ?? '').trim();
  if (!/^\d{4}$/.test(clean)) return false;
  const y1 = Number.parseInt(clean.slice(0, 2), 10);
  const y2 = Number.parseInt(clean.slice(2, 4), 10);
  return y1 >= 10 && y1 <= 50 && y2 === (y1 + 1) % 100;
}

export function parseStandardNipd(nipd: string): ParsedStandardNipd {
  const trimmed = String(nipd ?? '').trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!trimmed) {
    return {
      valid: false,
      yearCode: '',
      classCode: '',
      sequenceNumber: 0,
      comboKey: '',
      digitCount: 0,
      formatKind: 'INVALID',
      invalidReason: 'FORMAT_OR_LENGTH',
    };
  }

  // Izinkan angka serta pemisah wajar (-, spasi, .) tanpa huruf/simbol aneh
  const hasOnlyDigitsAndSeparators = /^[\d\s.-]+$/.test(trimmed);
  const compactChars = trimmed.replace(/[\s.-]+/g, '');
  const leadingYearMatch = /^(\d{4})/.exec(compactChars);

  if (!hasOnlyDigitsAndSeparators || !leadingYearMatch || compactChars.length < 4) {
    const guessedYear = leadingYearMatch ? leadingYearMatch[1] : digitsOnly.slice(0, 4);
    const nonTa = !guessedYear || !isValidNipdAcademicYearPrefix(guessedYear);
    return {
      valid: false,
      yearCode: guessedYear,
      classCode: '',
      sequenceNumber: 0,
      comboKey: '',
      digitCount: digitsOnly.length,
      formatKind: 'INVALID',
      invalidReason:
        !hasOnlyDigitsAndSeparators && !nonTa
          ? 'FORMAT_OR_LENGTH'
          : 'INVALID_ACADEMIC_YEAR_PREFIX',
    };
  }

  const yearCode = leadingYearMatch[1];
  if (!isValidNipdAcademicYearPrefix(yearCode)) {
    return {
      valid: false,
      yearCode,
      classCode: compactChars.slice(4, 6),
      sequenceNumber: Number.parseInt(compactChars.slice(6), 10) || 0,
      comboKey: compactChars.length >= 6 ? `${yearCode}-${compactChars.slice(4, 6)}` : yearCode,
      digitCount: compactChars.length,
      formatKind: 'INVALID',
      invalidReason: 'INVALID_ACADEMIC_YEAR_PREFIX',
    };
  }

  // 1. Format standar baru 10 digit: TTTT-KK-NNNN atau TTTTKKNNNN
  const dashed10 = /^(\d{4})-(\d{2})-(\d{4})$/.exec(trimmed);
  const compact10 = /^(\d{4})(\d{2})(\d{4})$/.exec(compactChars);
  const match10 = dashed10 || compact10;
  if (match10) {
    const classCode = match10[2];
    const sequenceNumber = Number.parseInt(match10[3], 10);
    return {
      valid: true,
      yearCode,
      classCode,
      sequenceNumber,
      comboKey: `${yearCode}-${classCode}`,
      digitCount: 10,
      formatKind: dashed10 ? 'STANDARD_DASHED' : 'COMPACT_10_DIGIT',
    };
  }

  // 2. NIPD 9 digit: TTTT-KK-NNN atau TTTTKKNNN (tetap VALID selama awalan TTTT sesuai tahun ajaran)
  const dashed9 = /^(\d{4})-(\d{2})-(\d{3})$/.exec(trimmed);
  const compact9 = /^(\d{4})(\d{2})(\d{3})$/.exec(compactChars);
  const match9 = dashed9 || compact9;
  if (match9) {
    const classCode = match9[2];
    const sequenceNumber = Number.parseInt(match9[3], 10);
    return {
      valid: true,
      yearCode,
      classCode,
      sequenceNumber,
      comboKey: `${yearCode}-${classCode}`,
      digitCount: 9,
      formatKind: dashed9 ? 'STANDARD_DASHED' : 'LEGACY_SHORT',
    };
  }

  // 3. Format numerik lain yang awalan TTTT-nya valid (misal kurang dari 10 digit) -> tetap VALID
  const restDigits = compactChars.slice(4);
  const classCode =
    restDigits.length >= 2 ? restDigits.slice(0, 2) : restDigits.padStart(2, '0');
  const seqDigits = restDigits.length > 2 ? restDigits.slice(2) : '';
  const sequenceNumber = seqDigits ? Number.parseInt(seqDigits, 10) || 0 : 0;

  return {
    valid: true,
    yearCode,
    classCode,
    sequenceNumber,
    comboKey: classCode ? `${yearCode}-${classCode}` : yearCode,
    digitCount: compactChars.length,
    formatKind: 'LEGACY_SHORT',
  };
}

export function canonicalNipdKeyClient(nipd: string): string {
  const clean = String(nipd ?? '').trim();
  if (!clean) return '';
  return clean.replace(/[\s.-]+/g, '').toUpperCase();
}

export interface NipdQuickIssueSummary {
  isProblematic: boolean;
  isEmpty: boolean;
  isInvalidYearPrefix: boolean;
  isInvalidFormat: boolean;
  isDuplicate: boolean;
  shortLabel: string;
}

export function classifyNipdIssueClient(
  nipd: string,
  duplicateCanonicalKeys?: ReadonlySet<string>
): NipdQuickIssueSummary {
  const clean = String(nipd ?? '').trim();
  if (!clean) {
    return {
      isProblematic: true,
      isEmpty: true,
      isInvalidYearPrefix: false,
      isInvalidFormat: false,
      isDuplicate: false,
      shortLabel: 'Tanpa NIPD',
    };
  }
  const key = canonicalNipdKeyClient(clean);
  const isDuplicate = Boolean(key && duplicateCanonicalKeys?.has(key));
  const parsed = parseStandardNipd(clean);
  const isInvalidYearPrefix =
    !parsed.valid && parsed.invalidReason === 'INVALID_ACADEMIC_YEAR_PREFIX';
  const isInvalidFormat = !parsed.valid && !isInvalidYearPrefix;

  let shortLabel = '';
  if (isDuplicate && !parsed.valid) {
    shortLabel = isInvalidYearPrefix ? 'Ganda & Non-TA' : 'Ganda & Format Invalid';
  } else if (isDuplicate) {
    shortLabel = 'NIPD Ganda';
  } else if (isInvalidYearPrefix) {
    shortLabel = 'Bukan Awalan TA';
  } else if (isInvalidFormat) {
    shortLabel = 'Format Invalid';
  }

  return {
    isProblematic: isDuplicate || !parsed.valid,
    isEmpty: false,
    isInvalidYearPrefix,
    isInvalidFormat,
    isDuplicate,
    shortLabel,
  };
}

export function formatStandardNipd(
  yearCode: string,
  classCode: string,
  sequenceNumber: number
): string {
  const cleanYear = String(yearCode ?? '').replace(/\D/g, '').slice(0, 4).padStart(4, '0');
  const cleanClass = String(classCode ?? '').replace(/\D/g, '').slice(0, 2).padStart(2, '0');
  const seq = Math.max(1, Math.min(9999, Math.floor(sequenceNumber)));
  return `${cleanYear}-${cleanClass}-${String(seq).padStart(4, '0')}`;
}
