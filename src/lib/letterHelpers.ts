import type { SchoolSettings } from '../types/settings';
import type { StudentRecord } from '../types/student';
import type { TeacherRecord } from '../types/teacher';
import type { StudentAcceptedLetterData } from '../types/letter';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

export function formatCityTitleCase(value: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/(^|[\s./-])(\p{L})/gu, (_, sep: string, ch: string) => {
      return `${sep}${ch.toUpperCase()}`;
    });
}

export function formatIndonesianFullDate(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  // Match YYYY-MM-DD
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (m) {
    const year = m[1];
    const monthIdx = Number.parseInt(m[2], 10) - 1;
    const day = m[3].padStart(2, '0');
    const monthName = INDONESIAN_MONTHS[monthIdx];
    if (monthName) {
      return `${day} ${monthName} ${year}`;
    }
  }

  // Match DD-MM-YYYY or DD/MM/YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (m) {
    const day = m[1].padStart(2, '0');
    const monthIdx = Number.parseInt(m[2], 10) - 1;
    const year = m[3];
    const monthName = INDONESIAN_MONTHS[monthIdx];
    if (monthName) {
      return `${day} ${monthName} ${year}`;
    }
  }

  return trimmed;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeLetterNumberKey(letterNumber: string): string {
  return (letterNumber || '')
    .trim()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const ROMAN_SCHOOL_NUM_MAP: Record<string, string> = {
  I: '01',
  II: '02',
  III: '03',
  IV: '04',
  V: '05',
  VI: '06',
  VII: '07',
  VIII: '08',
  IX: '09',
  X: '10',
  XI: '11',
  XII: '12',
};

function normalizeCompositeSchoolTokens(text: string): string {
  return text
    .replace(/\bCIKETING\s*UDIK\b/gi, 'CIKETING UDIK')
    .replace(/\bSUMUR\s*BATU\b/gi, 'SUMUR BATU')
    .replace(/\bPANGKALAN\s*JATI\b/gi, 'PANGKALAN JATI')
    .replace(/\bBOJONG\s*MENTENG\b/gi, 'BOJONG MENTENG')
    .replace(/\bRAWALUMBU\b/gi, 'RAWA LUMBU')
    .replace(/\bBANTARGEBANG\b/gi, 'BANTAR GEBANG')
    .replace(/\bJATIASIH\b/gi, 'JATI ASIH')
    .replace(/\bJATIRASA\b/gi, 'JATI RASA')
    .replace(/\bJATILUHUR\b/gi, 'JATI LUHUR')
    .replace(/\bJATISAMPURNA\b/gi, 'JATI SAMPURNA')
    .replace(/\bMUSTIKAJAYA\b/gi, 'MUSTIKA JAYA')
    .replace(/\bMUSTIKASARI\b/gi, 'MUSTIKA SARI')
    .replace(/\bPONDOKMELATI\b/gi, 'PONDOK MELATI')
    .replace(/\bPONDOKGEDE\b/gi, 'PONDOK GEDE');
}

export function buildSchoolCodeAbbrev(schoolName: string): string {
  const clean = (schoolName || '').trim().toUpperCase();
  if (!clean) return 'SDN.CU04';

  const compactUpper = clean.replace(/\s+/g, '');
  if (compactUpper === 'SDN.C04' || compactUpper === 'SDN.CU4' || compactUpper === 'SDN.CU04') {
    return 'SDN.CU04';
  }
  if (/^SDN\.[A-Z0-9]+$/.test(clean)) {
    return clean;
  }

  const normalizedText = normalizeCompositeSchoolTokens(
    clean
      .replace(/^(?:UPTD|UPT)\s+/i, '')
      .replace(/[.,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );

  // Detect SDN / SD NEGERI pattern like "SDN CIKETINGUDIK 4" or "SD NEGERI CIKETING UDIK 4" -> SDN.CU04
  const sdnMatch = /^(?:SDN|SD\s+NEGERI|SD)\s+(.+)$/.exec(normalizedText);
  if (sdnMatch) {
    const tokens = sdnMatch[1].split(/\s+/).filter(Boolean);
    const letters: string[] = [];
    let numPart = '';
    for (let idx = 0; idx < tokens.length; idx += 1) {
      const token = tokens[idx];
      const mixedMatch = /^([A-Z]+)(\d+)$/.exec(token);
      if (mixedMatch) {
        letters.push(mixedMatch[1][0]);
        numPart = mixedMatch[2].padStart(2, '0');
      } else if (/^\d+$/.test(token)) {
        numPart = token.padStart(2, '0');
      } else if (idx === tokens.length - 1 && ROMAN_SCHOOL_NUM_MAP[token]) {
        numPart = ROMAN_SCHOOL_NUM_MAP[token];
      } else if (token.length > 0) {
        letters.push(token[0]);
      }
    }
    const initials = letters.join('');
    if (initials || numPart) {
      const built = `SDN.${initials}${numPart}`;
      if (built === 'SDN.C04' || built === 'SDN.CU4') {
        return 'SDN.CU04';
      }
      return built;
    }
  }

  // Generic school acronym
  const words = normalizedText.replace(/[^A-Z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return (
    words
      .map((w) => (/^\d+$/.test(w) ? w.padStart(2, '0') : w[0]))
      .join('')
      .slice(0, 12) || 'SDN.CU04'
  );
}

export function isStandardLetterNumberStale(
  currentNumber: string,
  schoolName: string
): boolean {
  const trimmed = (currentNumber || '').trim();
  if (!trimmed) return true;
  if (/^421\//.test(trimmed)) return true;
  if (/\/(?:SEKOLAH|SDN\.C04|SDN\.CU4)\//i.test(trimmed)) return true;
  const expectedCode = buildSchoolCodeAbbrev(schoolName);
  const match = /^421\.2\/\d{1,4}\/([^/]+)\/[IVX]+\/\d{4}$/i.exec(trimmed);
  if (!match) return false;
  return match[1].toUpperCase() !== expectedCode.toUpperCase();
}

export function generateDefaultLetterNumber(
  sequenceNumber: number,
  schoolName: string,
  letterDateIso?: string,
  existingNumbers: string[] = []
): string {
  const dateObj =
    letterDateIso && /^\d{4}-\d{2}-\d{2}$/.test(letterDateIso)
      ? new Date(`${letterDateIso}T00:00:00`)
      : new Date();
  const romanMonth = ROMAN_MONTHS[dateObj.getMonth()] || 'I';
  const year = dateObj.getFullYear();
  const schoolCode = buildSchoolCodeAbbrev(schoolName);

  const usedKeys = new Set(existingNumbers.map(normalizeLetterNumberKey));
  let seqNum = Math.max(1, sequenceNumber || 1);
  while (seqNum < 99999) {
    const seq = String(seqNum).padStart(3, '0');
    const candidate = `421.2/${seq}/${schoolCode}/${romanMonth}/${year}`;
    if (!usedKeys.has(normalizeLetterNumberKey(candidate))) {
      return candidate;
    }
    seqNum += 1;
  }
  return `421.2/${String(seqNum).padStart(3, '0')}/${schoolCode}/${romanMonth}/${year}`;
}

export function syncStandardLetterNumberDate(
  currentNumber: string,
  dateIso: string,
  schoolName: string
): string {
  const trimmed = (currentNumber || '').trim();
  const match = /^(421(?:\.2)?)\/(\d{1,4})\/([^/]+)\/([IVX]+)\/(\d{4})$/i.exec(
    trimmed
  );
  if (!match) return currentNumber;
  const dateObj =
    dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso.trim())
      ? new Date(`${dateIso.trim()}T00:00:00`)
      : new Date();
  const romanMonth = ROMAN_MONTHS[dateObj.getMonth()] || match[4].toUpperCase();
  const year = dateObj.getFullYear();
  const seq = match[2].padStart(3, '0');
  const rawCode = match[3].toUpperCase();
  const schoolCode = schoolName.trim()
    ? buildSchoolCodeAbbrev(schoolName)
    : rawCode === 'SDN.C04' || rawCode === 'SDN.CU4' || rawCode === 'SEKOLAH'
      ? 'SDN.CU04'
      : rawCode;
  return `421.2/${seq}/${schoolCode}/${romanMonth}/${year}`;
}

export function mapGenderForLetter(jk: string): string {
  const normalized = (jk || '').trim().toUpperCase();
  if (normalized === 'L' || normalized.includes('LAKI')) {
    return 'Laki - Laki';
  }
  if (normalized === 'P' || normalized.includes('PEREMPUAN')) {
    return 'Perempuan';
  }
  return (jk || '').trim();
}

export function extractRomanClassForLetter(rombel: string): string {
  const trimmed = (rombel || '').trim();
  if (!trimmed) return '';

  const romanMap: Record<number, string> = {
    1: 'I',
    2: 'II',
    3: 'III',
    4: 'IV',
    5: 'V',
    6: 'VI',
    7: 'VII',
    8: 'VIII',
    9: 'IX',
    10: 'X',
    11: 'XI',
    12: 'XII',
  };

  const digitMatch = /(\d{1,2})/.exec(trimmed);
  if (digitMatch) {
    const grade = Number.parseInt(digitMatch[1], 10);
    if (romanMap[grade]) return romanMap[grade];
  }

  return trimmed;
}

export function buildAddressForLetter(student: StudentRecord): string {
  const parts: string[] = [];
  if (student.alamat?.trim()) {
    parts.push(student.alamat.trim());
  }
  if (student.rt?.trim() || student.rw?.trim()) {
    const rt = student.rt?.trim() ? `RT ${student.rt.trim()}` : '';
    const rw = student.rw?.trim() ? `RW ${student.rw.trim()}` : '';
    const rtrw = [rt, rw].filter(Boolean).join('/');
    if (rtrw && !parts.join(' ').toUpperCase().includes(rtrw.toUpperCase())) {
      parts.push(rtrw);
    }
  }
  if (
    student.kelurahan?.trim() &&
    !parts.join(' ').toLowerCase().includes(student.kelurahan.trim().toLowerCase())
  ) {
    parts.push(`Kel. ${student.kelurahan.trim()}`);
  }
  if (
    student.kecamatan?.trim() &&
    !parts.join(' ').toLowerCase().includes(student.kecamatan.trim().toLowerCase())
  ) {
    parts.push(`Kec. ${student.kecamatan.trim()}`);
  }
  return parts.join(', ');
}

export function createDefaultLetterData(
  settings: SchoolSettings,
  nextSequenceNumber: number
): StudentAcceptedLetterData {
  const today = getTodayIsoDate();
  return {
    letterNumber: generateDefaultLetterNumber(
      nextSequenceNumber,
      settings.identity.schoolName,
      today
    ),
    letterDate: today,
    letterCity: settings.identity.city?.trim() || '',
    schoolLocationLine: settings.identity.city?.trim() || '',
    studentId: null,
    studentName: '',
    birthPlace: '',
    birthDate: '',
    gender: 'Laki - Laki',
    religion: 'Islam',
    address: '',
    originSchool: '',
    targetClass: '',
    requirementClause:
      'Dengan ketentuan memenuhi syarat yang dibutuhkan sekolah yang dituju.',
    closingClause:
      'Demikian surat keterangan ini dibuat dengan sebenarnya dan dapat dipergunakan oleh yang bersangkutan dengan sebaik-baiknya.',
    nipdNisn: '',
    parentName: '',
    parentJob: '',
    destinationSchool: '',
    transferReason: 'permintaan orang tua / wali siswa',
    paperSize: 'F4',
    showKop: Boolean(settings.files.kop?.url || settings.files.logo?.url || settings.identity.schoolName?.trim()),
    showSignatureAssets: Boolean(
      settings.files.ttd?.url || settings.files.stempel?.url
    ),
    customTitle: '',
    customSubject: '',
    customAttachment: '',
    customRecipient: '',
    customBody: '',
    customCc: '',
    customUseSettingsSigner: true,
    customSignerPosition: '',
    customSignerName: '',
    customSignerNip: '',
    signerRankGrade: '',
    assigneeTeacherId: null,
    assigneeName: '',
    assigneeNipNik: '',
    assigneePosition: '',
    taskDescription: '',
    taskStartDate: today,
    taskEndDate: today,
    taskClosingClause:
      'Demikian surat tugas ini saya buat dengan sebenarnya dengan harapan dapat melaksanakan tugas tersebut dengan sebaik – baiknya dan penuh rasa tanggung jawab.',
    nisn: '',
    nipd: '',
    autoGenerateNipd: true,
    mutationDate: today,
    syncedStudentId: null,
  };
}

export const DEFAULT_SURAT_TUGAS_CLOSING =
  'Demikian surat tugas ini saya buat dengan sebenarnya dengan harapan dapat melaksanakan tugas tersebut dengan sebaik – baiknya dan penuh rasa tanggung jawab.';

export function resolveSuratTugasSigner(
  data: StudentAcceptedLetterData,
  settings: SchoolSettings
): {
  name: string;
  nip: string;
  rankGrade: string;
  positionLine: string;
  signatureTitle: string;
} {
  const base = resolveCustomLetterSigner(data, settings);
  const schoolName = settings.identity.schoolName?.trim() || '';
  const rawPos = base.position.trim() || 'Kepala Sekolah';
  const hasSchoolInPos =
    schoolName && rawPos.toLowerCase().includes(schoolName.toLowerCase());
  const positionLine = hasSchoolInPos
    ? rawPos
    : schoolName
      ? `${rawPos.replace(/\s+sekolah$/i, '')} ${schoolName}`.trim()
      : rawPos;
  return {
    name: base.name,
    nip: base.nip,
    rankGrade: data.signerRankGrade?.trim() || '-',
    positionLine,
    signatureTitle: rawPos,
  };
}

export function buildSuratTugasParagraph(data: StudentAcceptedLetterData): string {
  const rawTask = (data.taskDescription || '').trim().replace(/[.\s]+$/, '');
  const taskClause = rawTask
    ? /^untuk\b/i.test(rawTask)
      ? rawTask
      : `Untuk ${rawTask}`
    : 'Untuk melaksanakan tugas kedinasan sesuai ketentuan yang berlaku';

  const start = formatIndonesianFullDate(data.taskStartDate || '');
  const end = formatIndonesianFullDate(data.taskEndDate || '');
  if (start && end) {
    return `${taskClause}, terhitung mulai tanggal ${start} – ${end}.`;
  }
  if (start) {
    return `${taskClause}, terhitung mulai tanggal ${start}.`;
  }
  return `${taskClause}.`;
}

export function applyTeacherToSuratTugasData(
  current: StudentAcceptedLetterData,
  teacher: Partial<TeacherRecord>
): StudentAcceptedLetterData {
  const nipNik =
    teacher.nip?.trim() ||
    teacher.nik?.trim() ||
    teacher.nuptk?.trim() ||
    '';
  const position =
    teacher.jabatan?.trim() ||
    teacher.jenisPtk?.trim() ||
    'Guru Kelas';

  return {
    ...current,
    paperSize: 'A4',
    assigneeTeacherId: teacher.id || null,
    assigneeName: teacher.nama?.trim() || '',
    assigneeNipNik: nipNik,
    assigneePosition: position,
  };
}

export function resolveCustomLetterSigner(
  data: StudentAcceptedLetterData,
  settings: SchoolSettings
): {
  position: string;
  name: string;
  nip: string;
  usesSettings: boolean;
} {
  const usesSettings = data.customUseSettingsSigner !== false;
  if (usesSettings) {
    return {
      position: settings.principal.position?.trim() || 'Kepala Sekolah',
      name: settings.principal.name?.trim() || '........................................',
      nip: settings.principal.nip?.trim() || '',
      usesSettings: true,
    };
  }
  return {
    position:
      data.customSignerPosition?.trim() ||
      settings.principal.position?.trim() ||
      'Kepala Sekolah',
    name:
      data.customSignerName?.trim() ||
      settings.principal.name?.trim() ||
      '........................................',
    nip: data.customSignerNip?.trim() || '',
    usesSettings: false,
  };
}

export function applyStudentToLetterData(
  current: StudentAcceptedLetterData,
  student: StudentRecord
): StudentAcceptedLetterData {
  const nipd = student.nipd?.trim() || '';
  const nisn = student.nisn?.trim() || '';
  const nipdNisn =
    nipd && nisn ? `${nipd} / ${nisn}` : nipd || nisn || current.nipdNisn;

  const parentName =
    student.ayah?.nama?.trim() ||
    student.ibu?.nama?.trim() ||
    student.wali?.nama?.trim() ||
    current.parentName;
  const parentJob =
    student.ayah?.pekerjaan?.trim() ||
    student.ibu?.pekerjaan?.trim() ||
    student.wali?.pekerjaan?.trim() ||
    current.parentJob;

  return {
    ...current,
    studentId: student.id,
    studentName: student.nama || '',
    birthPlace: student.tempatLahir || '',
    birthDate: student.tanggalLahir || '',
    gender: mapGenderForLetter(student.jk) || current.gender,
    religion: student.agama?.trim() || current.religion || 'Islam',
    address: buildAddressForLetter(student),
    originSchool: student.sekolahAsal || '',
    targetClass:
      student.rombelSaatIni?.trim() ||
      extractRomanClassForLetter(student.rombelSaatIni) ||
      current.targetClass,
    nipdNisn,
    nisn,
    nipd,
    syncedStudentId: student.id,
    parentName,
    parentJob,
  };
}
