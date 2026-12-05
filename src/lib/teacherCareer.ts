export interface TeacherCareerSourceFields {
  nama?: string;
  nip?: string;
  nuptk?: string;
  tanggalLahir?: string;
  jenisPtk?: string;
  jabatan?: string;
  statusKepegawaian?: string;
  pangkatGolongan?: string;
  unitKerja?: string;
  tanggalCpns?: string;
  tmtPengangkatan?: string;
  tmtPns?: string;
  tmtBekerja?: string;
  skAwalBulan?: string;
  skAwalTahun?: string;
  batasUsiaPensiun?: string;
}

export const MONTH_NAMES_ID = [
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
] as const;

export const MONTH_OPTIONS = MONTH_NAMES_ID.map((label, idx) => ({
  value: String(idx + 1).padStart(2, '0'),
  label,
}));

export const BUP_OPTIONS = [
  { value: '', label: 'Otomatis (Guru 60 thn / Tendik 58 thn)' },
  { value: '58', label: '58 Tahun (Tenaga Kependidikan / Pelaksana)' },
  { value: '60', label: '60 Tahun (Guru / Kepala Sekolah)' },
  { value: '65', label: '65 Tahun (Pengawas / Pejabat Fungsional Utama)' },
];

export interface ParsedDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type InitialSkSource =
  | 'SK_AWAL_MANUAL'
  | 'TMT_BEKERJA'
  | 'TMT_PENGANGKATAN'
  | 'TANGGAL_CPNS'
  | 'TMT_PNS';

export interface InitialSkPeriod {
  bulan: string; // "01".."12"
  tahun: string; // "YYYY"
  monthNum: number; // 1..12
  yearNum: number;
  source: InitialSkSource;
  sourceLabel: string;
  periodLabel: string; // e.g., "Juli 2005"
  shortPeriodLabel: string; // e.g., "07/2005"
}

export interface MasaKerjaResult {
  skAwal: InitialSkPeriod;
  tahun: number;
  bulan: number;
  totalBulan: number;
  label: string; // e.g., "21 thn 5 bln"
  longLabel: string; // e.g., "21 Tahun 5 Bulan"
  isFutureStart: boolean;
}

export type PensiunStatus =
  | 'SUDAH_PENSIUN'
  | 'MENDEKATI_1_TAHUN'
  | 'PERSIAPAN_2_TAHUN'
  | 'AKTIF';

export interface PensiunResult {
  roleCategory: 'GURU' | 'TENDIK';
  bup: number;
  isBupAuto: boolean;
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  pensiunBulan: number; // 1..12
  pensiunTahun: number;
  pensiunBulanNama: string;
  pensiunLabel: string; // e.g., "Juni 2032"
  tmtPensiunIso: string; // e.g., "2032-06-01"
  usiaTahun: number;
  usiaBulan: number;
  usiaLabel: string;
  sisaTotalBulan: number; // negative if already past retirement month
  sisaTahun: number;
  sisaBulan: number;
  sisaLabel: string;
  status: PensiunStatus;
  statusLabel: string;
}

export interface TeacherCareerSummary {
  roleCategory: 'GURU' | 'TENDIK';
  skAwal: InitialSkPeriod | null;
  masaKerja: MasaKerjaResult | null;
  pensiun: PensiunResult | null;
}

export function getMonthNameId(monthNum: number): string {
  if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) return '';
  return MONTH_NAMES_ID[monthNum - 1] || '';
}

export function parseMonthValue(raw: unknown): number | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^\d{1,2}$/.test(s)) {
    const num = Number.parseInt(s, 10);
    return num >= 1 && num <= 12 ? num : null;
  }
  const lower = s.toLowerCase();
  const monthIdx = MONTH_NAMES_ID.findIndex(
    (name) =>
      name.toLowerCase() === lower ||
      name.slice(0, 3).toLowerCase() === lower.slice(0, 3)
  );
  return monthIdx >= 0 ? monthIdx + 1 : null;
}

export function parseYearValue(raw: unknown): number | null {
  const s = String(raw ?? '').trim();
  if (!/^\d{4}$/.test(s)) return null;
  const num = Number.parseInt(s, 10);
  return num >= 1940 && num <= 2100 ? num : null;
}

export function parseFlexibleDateParts(raw?: string | null): ParsedDateParts | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (m) {
    const year = Number.parseInt(m[1], 10);
    const month = Number.parseInt(m[2], 10);
    const day = Number.parseInt(m[3], 10);
    if (year >= 1940 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  if (m) {
    const day = Number.parseInt(m[1], 10);
    const month = Number.parseInt(m[2], 10);
    const year = Number.parseInt(m[3], 10);
    if (year >= 1940 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // YYYY-MM or YYYY/MM
  m = /^(\d{4})[-/](\d{1,2})$/.exec(text);
  if (m) {
    const year = Number.parseInt(m[1], 10);
    const month = Number.parseInt(m[2], 10);
    if (year >= 1940 && year <= 2100 && month >= 1 && month <= 12) {
      return { year, month, day: 1 };
    }
  }

  // MM-YYYY or MM/YYYY
  m = /^(\d{1,2})[-/](\d{4})$/.exec(text);
  if (m) {
    const month = Number.parseInt(m[1], 10);
    const year = Number.parseInt(m[2], 10);
    if (year >= 1940 && year <= 2100 && month >= 1 && month <= 12) {
      return { year, month, day: 1 };
    }
  }

  return null;
}

export function getJakartaYearMonth(refDate: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(refDate);
    const parsed = parseFlexibleDateParts(formatted);
    if (parsed) return parsed;
  } catch {
    // Fallback below
  }
  return {
    year: refDate.getFullYear(),
    month: refDate.getMonth() + 1,
    day: refDate.getDate(),
  };
}

const GURU_KEYWORDS = [
  'guru',
  'wali kelas',
  'kepala sekolah',
  'kepsek',
  'pengawas',
  'pendidik',
  'wakil kepala',
];

const TENDIK_KEYWORDS = [
  'tenaga kependidikan',
  'tendik',
  'tata usaha',
  'operator',
  'pustakawan',
  'perpustakaan',
  'penjaga',
  'laboran',
  'administrasi',
  'pelaksana',
  'kebersihan',
  'keamanan',
  'satpam',
  'teknisi',
  'caraka',
  'sopir',
  'bendahara',
  'tas',
];

function classifyRoleText(text: string): 'GURU' | 'TENDIK' | null {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;
  // Check pure "tu" word boundary separately
  const isTu = /\btu\b/.test(normalized);
  const hasGuru = GURU_KEYWORDS.some((kw) => normalized.includes(kw));
  const hasTendik = isTu || TENDIK_KEYWORDS.some((kw) => normalized.includes(kw));

  if (hasGuru && !normalized.includes('tenaga kependidikan')) {
    return 'GURU';
  }
  if (hasTendik) {
    return 'TENDIK';
  }
  if (hasGuru) {
    return 'GURU';
  }
  return null;
}

export function isTendikRole(jenisPtk?: string, jabatan?: string): boolean {
  const fromJenis = classifyRoleText(jenisPtk || '');
  if (fromJenis !== null) {
    return fromJenis === 'TENDIK';
  }
  const fromJabatan = classifyRoleText(jabatan || '');
  if (fromJabatan !== null) {
    return fromJabatan === 'TENDIK';
  }
  return false;
}

export function getTeacherRoleCategory(
  teacher: Pick<TeacherCareerSourceFields, 'jenisPtk' | 'jabatan'>
): 'GURU' | 'TENDIK' {
  return isTendikRole(teacher.jenisPtk, teacher.jabatan) ? 'TENDIK' : 'GURU';
}

export function resolveInitialSkPeriod(
  teacher: Partial<TeacherCareerSourceFields>
): InitialSkPeriod | null {
  const explicitYear = parseYearValue(teacher.skAwalTahun);
  const explicitMonth = parseMonthValue(teacher.skAwalBulan);

  if (explicitYear !== null) {
    const fallbackFromDates =
      parseFlexibleDateParts(teacher.tmtBekerja) ||
      parseFlexibleDateParts(teacher.tmtPengangkatan) ||
      parseFlexibleDateParts(teacher.tanggalCpns) ||
      parseFlexibleDateParts(teacher.tmtPns);
    const monthNum = explicitMonth ?? fallbackFromDates?.month ?? 1;
    const bulan = String(monthNum).padStart(2, '0');
    const tahun = String(explicitYear);
    return {
      bulan,
      tahun,
      monthNum,
      yearNum: explicitYear,
      source: 'SK_AWAL_MANUAL',
      sourceLabel: 'SK Awal Pertama',
      periodLabel: `${getMonthNameId(monthNum)} ${tahun}`,
      shortPeriodLabel: `${bulan}/${tahun}`,
    };
  }

  const tmtBekerjaParts = parseFlexibleDateParts(teacher.tmtBekerja);
  if (tmtBekerjaParts) {
    const bulan = String(tmtBekerjaParts.month).padStart(2, '0');
    const tahun = String(tmtBekerjaParts.year);
    return {
      bulan,
      tahun,
      monthNum: tmtBekerjaParts.month,
      yearNum: tmtBekerjaParts.year,
      source: 'TMT_BEKERJA',
      sourceLabel: 'TMT Bekerja Awal',
      periodLabel: `${getMonthNameId(tmtBekerjaParts.month)} ${tahun}`,
      shortPeriodLabel: `${bulan}/${tahun}`,
    };
  }

  const candidates: Array<{
    parts: ParsedDateParts;
    source: InitialSkSource;
    sourceLabel: string;
  }> = [];

  const tmtPengangkatanParts = parseFlexibleDateParts(teacher.tmtPengangkatan);
  if (tmtPengangkatanParts) {
    candidates.push({
      parts: tmtPengangkatanParts,
      source: 'TMT_PENGANGKATAN',
      sourceLabel: 'TMT Pengangkatan Pertama',
    });
  }

  const cpnsParts = parseFlexibleDateParts(teacher.tanggalCpns);
  if (cpnsParts) {
    candidates.push({
      parts: cpnsParts,
      source: 'TANGGAL_CPNS',
      sourceLabel: 'SK/TMT CPNS',
    });
  }

  const pnsParts = parseFlexibleDateParts(teacher.tmtPns);
  if (pnsParts) {
    candidates.push({
      parts: pnsParts,
      source: 'TMT_PNS',
      sourceLabel: 'TMT PNS',
    });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aKey = a.parts.year * 10000 + a.parts.month * 100 + a.parts.day;
    const bKey = b.parts.year * 10000 + b.parts.month * 100 + b.parts.day;
    return aKey - bKey;
  });

  const earliest = candidates[0];
  const bulan = String(earliest.parts.month).padStart(2, '0');
  const tahun = String(earliest.parts.year);
  return {
    bulan,
    tahun,
    monthNum: earliest.parts.month,
    yearNum: earliest.parts.year,
    source: earliest.source,
    sourceLabel: earliest.sourceLabel,
    periodLabel: `${getMonthNameId(earliest.parts.month)} ${tahun}`,
    shortPeriodLabel: `${bulan}/${tahun}`,
  };
}

export function calculateMasaKerja(
  teacher: Partial<TeacherCareerSourceFields>,
  refDate: Date = new Date()
): MasaKerjaResult | null {
  const skAwal = resolveInitialSkPeriod(teacher);
  if (!skAwal) return null;

  const ref = getJakartaYearMonth(refDate);
  const rawTotal =
    (ref.year - skAwal.yearNum) * 12 + (ref.month - skAwal.monthNum);
  const isFutureStart = rawTotal < 0;
  const totalBulan = Math.max(0, rawTotal);
  const tahun = Math.floor(totalBulan / 12);
  const bulan = totalBulan % 12;

  return {
    skAwal,
    tahun,
    bulan,
    totalBulan,
    label: `${tahun} thn ${bulan} bln`,
    longLabel: `${tahun} Tahun ${bulan} Bulan`,
    isFutureStart,
  };
}

export function calculateMasaKerjaAtIsoDate(
  teacher: Partial<TeacherCareerSourceFields>,
  targetIso: string
): MasaKerjaResult | null {
  const skAwal = resolveInitialSkPeriod(teacher);
  const target = parseFlexibleDateParts(targetIso);
  if (!skAwal || !target) return null;

  const rawTotal =
    (target.year - skAwal.yearNum) * 12 + (target.month - skAwal.monthNum);
  const isFutureStart = rawTotal < 0;
  const totalBulan = Math.max(0, rawTotal);
  const tahun = Math.floor(totalBulan / 12);
  const bulan = totalBulan % 12;

  return {
    skAwal,
    tahun,
    bulan,
    totalBulan,
    label: `${tahun} thn ${bulan} bln`,
    longLabel: `${tahun} Tahun ${bulan} Bulan`,
    isFutureStart,
  };
}

export function resolveBup(
  teacher: Partial<TeacherCareerSourceFields>
): { bup: number; isBupAuto: boolean; roleCategory: 'GURU' | 'TENDIK' } {
  const roleCategory = getTeacherRoleCategory(teacher);
  const customRaw = String(teacher.batasUsiaPensiun ?? '').trim();
  if (/^\d{2}$/.test(customRaw)) {
    const parsed = Number.parseInt(customRaw, 10);
    if (parsed >= 50 && parsed <= 75) {
      return { bup: parsed, isBupAuto: false, roleCategory };
    }
  }
  return {
    bup: roleCategory === 'TENDIK' ? 58 : 60,
    isBupAuto: true,
    roleCategory,
  };
}

export function calculatePensiunInfo(
  teacher: Partial<TeacherCareerSourceFields>,
  refDate: Date = new Date()
): PensiunResult | null {
  const birth = parseFlexibleDateParts(teacher.tanggalLahir);
  if (!birth) return null;

  const { bup, isBupAuto, roleCategory } = resolveBup(teacher);
  const ref = getJakartaYearMonth(refDate);

  // Aturan Kepegawaian ASN: TMT Pensiun adalah tanggal 1 bulan berikutnya setelah mencapai BUP
  const pensiunBulan = (birth.month % 12) + 1;
  const pensiunTahun = birth.year + bup + (birth.month === 12 ? 1 : 0);
  const pensiunBulanNama = getMonthNameId(pensiunBulan);
  const pensiunLabel = `${pensiunBulanNama} ${pensiunTahun}`;
  const tmtPensiunIso = `${pensiunTahun}-${String(pensiunBulan).padStart(2, '0')}-01`;

  const rawUsiaMonths = Math.max(
    0,
    (ref.year - birth.year) * 12 + (ref.month - birth.month)
  );
  const usiaTahun = Math.floor(rawUsiaMonths / 12);
  const usiaBulan = rawUsiaMonths % 12;
  const usiaLabel = `${usiaTahun} thn ${usiaBulan} bln`;

  const sisaTotalBulan =
    (pensiunTahun - ref.year) * 12 + (pensiunBulan - ref.month);
  const absSisa = Math.abs(sisaTotalBulan);
  const sisaTahun = Math.floor(absSisa / 12);
  const sisaBulan = absSisa % 12;

  let sisaLabel = '';
  let status: PensiunStatus = 'AKTIF';
  let statusLabel = 'Aktif';

  if (sisaTotalBulan < 0) {
    status = 'SUDAH_PENSIUN';
    statusLabel = 'Sudah Masuk Pensiun';
    sisaLabel =
      sisaTahun > 0
        ? `Lewat ${sisaTahun} thn ${sisaBulan} bln`
        : `Lewat ${sisaBulan} bln`;
  } else if (sisaTotalBulan === 0) {
    status = 'SUDAH_PENSIUN';
    statusLabel = 'Masuk Pensiun Bulan Ini';
    sisaLabel = 'Bulan ini';
  } else {
    sisaLabel =
      sisaTahun > 0
        ? `${sisaTahun} thn ${sisaBulan} bln lagi`
        : `${sisaBulan} bln lagi`;
    if (sisaTotalBulan <= 12) {
      status = 'MENDEKATI_1_TAHUN';
      statusLabel = 'Mendekati Pensiun (<= 1 Thn)';
    } else if (sisaTotalBulan <= 24) {
      status = 'PERSIAPAN_2_TAHUN';
      statusLabel = 'Persiapan Pensiun (<= 2 Thn)';
    }
  }

  return {
    roleCategory,
    bup,
    isBupAuto,
    birthYear: birth.year,
    birthMonth: birth.month,
    birthDay: birth.day,
    pensiunBulan,
    pensiunTahun,
    pensiunBulanNama,
    pensiunLabel,
    tmtPensiunIso,
    usiaTahun,
    usiaBulan,
    usiaLabel,
    sisaTotalBulan,
    sisaTahun,
    sisaBulan,
    sisaLabel,
    status,
    statusLabel,
  };
}

export function getTeacherCareerSummary(
  teacher: Partial<TeacherCareerSourceFields>,
  refDate: Date = new Date()
): TeacherCareerSummary {
  const roleCategory = getTeacherRoleCategory(teacher);
  const skAwal = resolveInitialSkPeriod(teacher);
  const masaKerja = calculateMasaKerja(teacher, refDate);
  const pensiun = calculatePensiunInfo(teacher, refDate);
  return {
    roleCategory,
    skAwal,
    masaKerja,
    pensiun,
  };
}

export function buildTeacherCareerShareText(
  teacher: Partial<TeacherCareerSourceFields>,
  schoolName?: string
): string {
  const career = getTeacherCareerSummary(teacher);
  const kategori = career.roleCategory === 'TENDIK' ? 'Tenaga Kependidikan (Tendik)' : 'Guru';
  const lines: string[] = [
    `*DATA KEPEGAWAIAN, MASA KERJA & PENSIUN*`,
    schoolName ? `Sekolah: ${schoolName}` : '',
    `----------------------------------`,
    `Nama: ${teacher.nama || '-'}`,
    `NIP / NUPTK: ${teacher.nip || '-'} / ${teacher.nuptk || '-'}`,
    `Kategori: ${kategori}`,
    `Jabatan / PTK: ${teacher.jabatan || teacher.jenisPtk || '-'}`,
    `Status Kepegawaian: ${teacher.statusKepegawaian || '-'}`,
    `Pangkat / Golongan: ${teacher.pangkatGolongan || '-'}`,
    `SK Awal Pertama: ${
      career.skAwal ? `${career.skAwal.periodLabel} (${career.skAwal.sourceLabel})` : 'Belum diisi'
    }`,
    `Masa Kerja Otomatis: ${career.masaKerja ? career.masaKerja.longLabel : 'Belum dapat dihitung'}`,
    `Batas Usia Pensiun (BUP): ${career.pensiun ? `${career.pensiun.bup} Tahun` : '-'}`,
    `Perkiraan Pensiun: ${
      career.pensiun
        ? `${career.pensiun.pensiunLabel} (${career.pensiun.sisaLabel})`
        : 'Tanggal lahir belum diisi'
    }`,
  ].filter(Boolean);

  return lines.join('\n');
}
