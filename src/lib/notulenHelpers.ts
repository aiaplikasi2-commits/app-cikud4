import type { SchoolSettings } from '../types/settings';
import type { NotulenInputPayload, NotulenRecord } from '../types/notulen';
import {
  formatCityTitleCase,
  formatIndonesianFullDate,
  generateDefaultLetterNumber,
  getTodayIsoDate,
  normalizeLetterNumberKey,
} from './letterHelpers';

const INDONESIAN_WEEKDAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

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

export function getIndonesianWeekdayFromIso(isoDate: string): string {
  const clean = (isoDate || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!m) return '';
  const dt = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  return INDONESIAN_WEEKDAYS[dt.getDay()] || '';
}

export function formatNotulenDayAndDate(
  meetingDay: string,
  meetingDate: string
): string {
  const dateText = formatIndonesianFullDate(meetingDate);
  const dayText = (meetingDay || '').trim() || getIndonesianWeekdayFromIso(meetingDate);
  if (dayText && dateText) return `${dayText}, ${dateText}`;
  return dayText || dateText || '—';
}

export function generateNextNotulenNumber(
  existingRecords: NotulenRecord[],
  schoolName: string,
  isoDate?: string
): string {
  let maxSeq = existingRecords.length;
  for (const r of existingRecords) {
    const seqMatch = /\/(\d{1,4})\//.exec(r.notulenNumber || '');
    if (seqMatch) {
      const parsed = Number.parseInt(seqMatch[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  const existingNumbers = existingRecords.map((r) => r.notulenNumber);
  return generateDefaultLetterNumber(
    maxSeq + 1,
    schoolName,
    isoDate || getTodayIsoDate(),
    existingNumbers
  );
}

export function isNotulenNumberDuplicate(
  candidateNumber: string,
  existingRecords: NotulenRecord[],
  excludeId?: string
): NotulenRecord | undefined {
  const key = normalizeLetterNumberKey(candidateNumber);
  if (!key) return undefined;
  return existingRecords.find(
    (r) => r.id !== excludeId && normalizeLetterNumberKey(r.notulenNumber) === key
  );
}

export function createBlankNotulenForm(
  settings: SchoolSettings,
  existingRecords: NotulenRecord[] = []
): NotulenInputPayload {
  return {
    notulenNumber: generateNextNotulenNumber(
      existingRecords,
      settings.identity.schoolName || '',
      getTodayIsoDate()
    ),
    meetingDate: '',
    meetingDay: '',
    meetingTime: '',
    location: '',
    leaderTeacherId: '',
    leaderName: '',
    leaderNip: '',
    leaderRole: '',
    notulisTeacherId: '',
    notulisName: '',
    notulisNip: '',
    notulisRole: '',
    participants: [],
    title: '',
    discussion: '',
    decisions: '',
    followUp: '',
    notes: '',
    paperSize: 'A4',
    showKop: true,
    showSignatureAssets: false,
  };
}

export function formatSignatureCityDate(
  settings: SchoolSettings,
  meetingDate: string
): string {
  const city = formatCityTitleCase(settings.identity.city || '') || 'Tempat';
  const dateText = formatIndonesianFullDate(meetingDate);
  return dateText ? `${city}, ${dateText}` : city;
}

export interface NotulenMonthGroup {
  monthKey: string;
  monthLabel: string;
  items: NotulenRecord[];
}

export interface NotulenYearGroup {
  year: string;
  total: number;
  months: NotulenMonthGroup[];
}

export function groupNotulenByYearAndMonth(
  items: NotulenRecord[]
): NotulenYearGroup[] {
  const yearMap = new Map<string, Map<string, NotulenRecord[]>>();

  for (const item of items) {
    const cleanDate = (item.meetingDate || '').trim();
    const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(cleanDate);
    const year = m ? m[1] : (item.createdAt || '').slice(0, 4) || 'Tanpa Tahun';
    const month = m ? m[2] : '00';

    if (!yearMap.has(year)) {
      yearMap.set(year, new Map());
    }
    const monthMap = yearMap.get(year)!;
    if (!monthMap.has(month)) {
      monthMap.set(month, []);
    }
    monthMap.get(month)!.push(item);
  }

  const sortedYears = Array.from(yearMap.keys()).sort((a, b) => b.localeCompare(a));

  return sortedYears.map((year) => {
    const monthMap = yearMap.get(year)!;
    const sortedMonths = Array.from(monthMap.keys()).sort((a, b) =>
      b.localeCompare(a)
    );
    let total = 0;
    const months: NotulenMonthGroup[] = sortedMonths.map((monthKey) => {
      const list = monthMap.get(monthKey)!;
      total += list.length;
      const monthIdx = Number.parseInt(monthKey, 10) - 1;
      const monthLabel =
        monthIdx >= 0 && monthIdx < 12
          ? INDONESIAN_MONTHS[monthIdx]
          : 'Tanpa Bulan';
      return {
        monthKey,
        monthLabel,
        items: list,
      };
    });
    return { year, total, months };
  });
}
