import type { SchoolSettings } from '../types/settings';
import type { TeacherRecord } from '../types/teacher';
import {
  createEmptySppdTransitStage,
  DEFAULT_SPPD_BUDGET_ACCOUNT_CODE,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdInputPayload,
  type SppdKopContext,
  type SppdStage1Data,
} from '../types/sppd';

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

const INDONESIAN_WEEKDAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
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

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIndonesianDateOnly(isoDate: string): string {
  const trimmed = (isoDate || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = INDONESIAN_MONTHS[monthIdx];
  if (!monthName) return trimmed;
  return `${day} ${monthName} ${year}`;
}

export function formatIndonesianDayAndDate(isoDate: string): string {
  const trimmed = (isoDate || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = INDONESIAN_MONTHS[monthIdx];
  if (!monthName) return trimmed;
  const dt = new Date(Date.UTC(year, monthIdx, day));
  const weekday = INDONESIAN_WEEKDAYS[dt.getUTCDay()];
  if (!weekday) return `${day} ${monthName} ${year}`;
  return `${weekday}, ${day} ${monthName} ${year}`;
}

export function calculateTravelDays(startIso: string, endIso: string): number {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec((startIso || '').trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec((endIso || '').trim());
  if (!m1 || !m2) return 1;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  if (Number.isNaN(t1) || Number.isNaN(t2) || t2 < t1) return 1;
  return Math.max(1, Math.floor((t2 - t1) / 86400000) + 1);
}

export function formatSchoolCodeFromName(schoolName: string): string {
  const upper = (schoolName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  if (!upper) return 'SDN.CU04';
  const tokens = upper.split(/\s+/).filter(Boolean);
  const filtered: string[] = [];
  let hasSdn = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'SDN') {
      hasSdn = true;
      continue;
    }
    if (t === 'SD' && tokens[i + 1] === 'NEGERI') {
      hasSdn = true;
      i += 1;
      continue;
    }
    if (t === 'SD') {
      hasSdn = true;
      continue;
    }
    filtered.push(t);
  }
  const letters = filtered
    .filter((t) => !/^\d+$/.test(t))
    .map((t) => t[0])
    .join('');
  const numbers = filtered
    .filter((t) => /^\d+$/.test(t))
    .map((t) => t.padStart(2, '0'))
    .join('');
  if (hasSdn) {
    const suffix = `${letters}${numbers}` || '01';
    return `SDN.${suffix}`;
  }
  return `${letters}${numbers}` || 'SEKOLAH';
}

export function generateAutoSppdNumber(
  nextSequenceNumber: number,
  schoolName: string,
  dateIso: string,
  existingNumbers: string[] = []
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  const year = m ? m[1] : String(new Date().getFullYear());
  const monthIdx = m ? Math.max(0, Math.min(11, Number(m[2]) - 1)) : new Date().getMonth();
  const roman = ROMAN_MONTHS[monthIdx] || 'I';
  const schoolCode = formatSchoolCodeFromName(schoolName);

  const normalizedExisting = new Set(
    existingNumbers.map((n) => n.trim().replace(/\s+/g, ' ').toLowerCase())
  );

  let seq = Math.max(1, nextSequenceNumber || 1);
  while (seq < 99999) {
    const seqStr = String(seq).padStart(3, '0');
    const candidate = `421/${seqStr}/${schoolCode}/${roman}/${year}`;
    if (!normalizedExisting.has(candidate.toLowerCase())) {
      return candidate;
    }
    seq += 1;
  }
  return `421/${String(seq).padStart(3, '0')}/${schoolCode}/${roman}/${year}`;
}

export function formatCityDisplay(city: string): string {
  const trimmed = (city || '').trim();
  if (!trimmed) return 'Bekasi';
  return trimmed
    .split(/\s+/)
    .map((part) => {
      const upper = part.toUpperCase();
      if (upper === 'KOTA' || upper === 'KAB.' || upper === 'KABUPATEN') {
        return upper === 'KABUPATEN' ? 'Kabupaten' : upper === 'KAB.' ? 'Kab.' : 'Kota';
      }
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(' ');
}

export function resolveKopContext(
  settings?: SchoolSettings | null,
  fallback?: SppdKopContext | null
): SppdKopContext {
  return {
    schoolName:
      settings?.identity.schoolName?.trim() ||
      fallback?.schoolName?.trim() ||
      '',
    department:
      settings?.identity.department?.trim() ||
      fallback?.department?.trim() ||
      'DINAS PENDIDIKAN',
    city:
      settings?.identity.city?.trim() ||
      fallback?.city?.trim() ||
      'KOTA BEKASI',
    address:
      settings?.identity.address?.trim() ||
      fallback?.address?.trim() ||
      '',
    principalName:
      settings?.principal.name?.trim() ||
      fallback?.principalName?.trim() ||
      '',
    principalPosition:
      settings?.principal.position?.trim() ||
      fallback?.principalPosition?.trim() ||
      'Kepala Sekolah',
    principalNip:
      settings?.principal.nip?.trim() ||
      fallback?.principalNip?.trim() ||
      '',
    logoUrl: settings?.files.logo?.url ?? fallback?.logoUrl ?? null,
    logoPemdaUrl:
      settings?.files.logoPemda?.url ?? fallback?.logoPemdaUrl ?? null,
    ttdUrl: settings?.files.ttd?.url ?? fallback?.ttdUrl ?? null,
    stempelUrl: settings?.files.stempel?.url ?? fallback?.stempelUrl ?? null,
  };
}

export function createDefaultSppdPayload(
  kop: SppdKopContext,
  nextSequenceNumber: number,
  existingNumbers: string[] = []
): SppdInputPayload {
  const today = getTodayIsoDate();
  const schoolName = kop.schoolName || '';
  const principalTitle = kop.principalPosition || 'Kepala Sekolah';
  const authorizing = schoolName
    ? `${principalTitle} ${schoolName}`
    : principalTitle;
  const cityLabel = formatCityDisplay(kop.city).replace(/^Kota\s+/i, '');
  const formattedDepartDate = formatIndonesianDateOnly(today);

  return {
    sheetNumber: '01',
    codeNumber: '',
    sppdNumber: generateAutoSppdNumber(
      nextSequenceNumber,
      schoolName,
      today,
      existingNumbers
    ),
    teacherId: null,
    authorizingOfficer: authorizing,
    employeeName: '',
    employeeNip: '',
    rankGrade: '-',
    positionInstitution: '',
    travelCostLevel: '',
    purpose: '',
    transportMode: 'Kendaraan Pribadi',
    departurePlace: schoolName,
    destinationPlace: '',
    departureDate: today,
    returnDate: today,
    durationDays: 1,
    durationText: '1 Hari',
    followers: [],
    budgetSkpd: schoolName,
    budgetAccountCode: DEFAULT_SPPD_BUDGET_ACCOUNT_CODE,
    otherNotes: '',
    issuedPlace: cityLabel || 'Bekasi',
    issuedDate: today,
    signerPosition: principalTitle,
    signerName: kop.principalName || '',
    signerNip: kop.principalNip || '',
    showKop: true,
    showSignatureAssets: true,
    backPage: {
      stage1: {
        departFrom: schoolName,
        domicile: kop.address || '',
        destination: '',
        departDate: formattedDepartDate,
        signerTitle: authorizing,
        signerName: kop.principalName || '',
        signerNip: kop.principalNip || '',
      },
      stage2: createEmptySppdTransitStage(),
      stage3: createEmptySppdTransitStage(),
      stage4: createEmptySppdTransitStage(),
      stage5: createEmptySppdTransitStage(),
      stage6: {
        arrivedAt: schoolName,
        arrivedDate: formattedDepartDate,
        signerTitle: 'Pejabat yang memberi perintah',
        signerName: kop.principalName || '',
        signerNip: kop.principalNip || '',
        examinationNote: DEFAULT_SPPD_EXAMINATION_NOTE,
      },
      section7Notes: '',
    },
  };
}

export function applyTeacherToSppdPayload(
  current: SppdInputPayload,
  teacher: TeacherRecord,
  kop: SppdKopContext
): SppdInputPayload {
  const rankGrade = (teacher.pangkatGolongan || '').trim() || '-';
  const roleLabel =
    (teacher.jabatan || '').trim() ||
    (teacher.jenisPtk || '').trim() ||
    'Guru';
  const unitLabel =
    (teacher.unitKerja || '').trim() || (kop.schoolName || '').trim();
  const positionInstitution =
    unitLabel && !roleLabel.toLowerCase().includes(unitLabel.toLowerCase())
      ? `${roleLabel} / ${unitLabel}`
      : roleLabel;

  return {
    ...current,
    teacherId: teacher.id,
    employeeName: teacher.nama || '',
    employeeNip: teacher.nip || '',
    rankGrade,
    positionInstitution,
  };
}

export function resolveSyncedBackPageStage1(
  sppd: SppdInputPayload,
  kop: SppdKopContext
): SppdStage1Data {
  const bp1 = sppd.backPage.stage1;
  const frontDepart = (sppd.departurePlace || '').trim();
  const frontDest = (sppd.destinationPlace || '').trim();
  const frontDate = formatIndonesianDateOnly(sppd.departureDate);
  const frontDomicile =
    (kop.address || '').trim() ||
    formatCityDisplay(kop.city || '') ||
    (sppd.issuedPlace || '').trim();

  return {
    departFrom: frontDepart || (bp1.departFrom || '').trim() || (kop.schoolName || '').trim(),
    domicile: (bp1.domicile || '').trim() || frontDomicile,
    destination: frontDest || (bp1.destination || '').trim(),
    departDate: frontDate || (bp1.departDate || '').trim(),
    signerTitle:
      (sppd.authorizingOfficer || '').trim() ||
      (bp1.signerTitle || '').trim() ||
      (kop.principalPosition || '').trim() ||
      'Kepala Sekolah',
    signerName:
      (sppd.signerName || '').trim() ||
      (bp1.signerName || '').trim() ||
      (kop.principalName || '').trim(),
    signerNip:
      (sppd.signerNip || '').trim() ||
      (bp1.signerNip || '').trim() ||
      (kop.principalNip || '').trim(),
  };
}
