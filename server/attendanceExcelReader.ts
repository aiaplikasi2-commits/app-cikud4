import crypto from 'crypto';
import * as XLSX from 'xlsx';
import type {
  AttendanceImportPreviewResponse,
  AttendanceImportPreviewSheet,
  AttendanceStatus,
  AttendanceTargetType,
  ExtracurricularActivity,
} from '../src/types/attendance.ts';
import type { StudentRecord } from '../src/types/student.ts';

export class AttendanceExcelImportError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface ParsedSheetAttendanceCommit {
  sheetName: string;
  detectedType: AttendanceTargetType;
  targetName: string;
  month: string;
  leaderName: string;
  matchedTargetId: string | null;
  entries: Array<{
    studentId: string;
    studentName: string;
    date: string;
    status: AttendanceStatus;
    note: string;
  }>;
}

export interface CachedAttendanceImportPreview {
  id: string;
  createdAtMs: number;
  filename: string;
  sheets: ParsedSheetAttendanceCommit[];
  response: AttendanceImportPreviewResponse;
}

const PREVIEW_TTL_MS = 15 * 60 * 1000;
const previewCache = new Map<string, CachedAttendanceImportPreview>();

function prunePreviewCache(): void {
  const now = Date.now();
  for (const [id, entry] of previewCache.entries()) {
    if (now - entry.createdAtMs > PREVIEW_TTL_MS) {
      previewCache.delete(id);
    }
  }
}

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1,
  january: 1,
  jan: 1,
  februari: 2,
  february: 2,
  feb: 2,
  maret: 3,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  june: 6,
  jun: 6,
  juli: 7,
  july: 7,
  jul: 7,
  agustus: 8,
  august: 8,
  agu: 8,
  ags: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  october: 10,
  okt: 10,
  november: 11,
  nov: 11,
  desember: 12,
  december: 12,
  des: 12,
};

function normalizeText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function normalizeNameKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeClassMatchKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function parseMonthFromLabel(text: string, fallbackMonth?: string): string {
  const clean = normalizeText(text).toLowerCase();
  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])\b/.exec(clean);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  for (const [name, num] of Object.entries(MONTH_NAME_MAP)) {
    const regex = new RegExp(`\\b${name}\\b\\s*(20\\d{2})?`, 'i');
    const m = regex.exec(clean);
    if (m) {
      const yearMatch = /\b(20\d{2})\b/.exec(clean);
      const year = m[1] || yearMatch?.[1] || (fallbackMonth?.slice(0, 4) || String(new Date().getFullYear()));
      return `${year}-${String(num).padStart(2, '0')}`;
    }
  }
  return fallbackMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(fallbackMonth)
    ? fallbackMonth
    : new Date().toISOString().slice(0, 7);
}

function parseStatusToken(raw: unknown): AttendanceStatus | null {
  const val = normalizeText(raw).toUpperCase();
  if (!val || val === '-' || val === 'LIBUR' || val === 'LBR') return null;
  if (val === 'H' || val === 'HADIR' || val === 'V' || val === '✓' || val === '✔' || val === '1') return 'H';
  if (val === 'S' || val === 'SAKIT') return 'S';
  if (val === 'I' || val === 'IZIN') return 'I';
  if (val === 'A' || val === 'ALPA' || val === 'ALPHA' || val === 'TK') return 'A';
  return null;
}

function extractSheetTargetFallback(sheetName: string): string {
  return sheetName.replace(/^\d+\s*[.)-]?\s*/, '').trim() || sheetName.trim();
}

function resolveStudentFromRow(
  nisnNisText: string,
  nameText: string,
  targetRombelKey: string,
  studentsByNisn: Map<string, StudentRecord[]>,
  studentsByNipd: Map<string, StudentRecord[]>,
  studentsByName: Map<string, StudentRecord[]>
): StudentRecord | null {
  const nameKey = normalizeNameKey(nameText);
  const pickBestCandidate = (candidates: StudentRecord[], allowDifferentName: boolean): StudentRecord | null => {
    if (!candidates || candidates.length === 0) return null;
    const byName = nameKey
      ? candidates.filter((s) => normalizeNameKey(s.nama || '') === nameKey)
      : [];
    if (byName.length > 0) {
      if (targetRombelKey) {
        const byNameAndClass = byName.find(
          (s) => normalizeClassMatchKey(s.rombelSaatIni || '') === targetRombelKey
        );
        if (byNameAndClass) return byNameAndClass;
      }
      return byName[0];
    }
    if (!allowDifferentName) return null;
    if (targetRombelKey) {
      const byClass = candidates.filter(
        (s) => normalizeClassMatchKey(s.rombelSaatIni || '') === targetRombelKey
      );
      if (byClass.length === 1) return byClass[0];
    }
    return candidates.length === 1 ? candidates[0] : null;
  };

  const tokens = nisnNisText
    .split(/[\/|,;\s]+/)
    .map((t) => t.replace(/[^0-9A-Za-z]/g, '').trim())
    .filter(Boolean);

  for (const tok of tokens) {
    const byNisn = studentsByNisn.get(tok);
    const nisnMatch = byNisn ? pickBestCandidate(byNisn, true) : null;
    if (nisnMatch) return nisnMatch;

    const byNipd = studentsByNipd.get(tok);
    // For NIPD, require compatible name if multiple students share a typo NIPD
    const nipdMatch = byNipd ? pickBestCandidate(byNipd, byNipd.length === 1 && !nameKey) : null;
    if (nipdMatch) return nipdMatch;
  }

  if (!nameKey) return null;
  const candidates = studentsByName.get(nameKey);
  if (candidates && candidates.length > 0) {
    if (targetRombelKey) {
      const inClass = candidates.find(
        (s) => normalizeClassMatchKey(s.rombelSaatIni || '') === targetRombelKey
      );
      if (inClass) return inClass;
    }
    return candidates[0];
  }
  return null;
}

export function previewMultiSheetAttendanceExcel(params: {
  buffer: Buffer;
  filename: string;
  students: StudentRecord[];
  extracurriculars: ExtracurricularActivity[];
  fallbackMonth?: string;
}): CachedAttendanceImportPreview {
  prunePreviewCache();

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(params.buffer, { type: 'buffer', cellDates: false });
  } catch {
    throw new AttendanceExcelImportError(
      400,
      'File Excel tidak dapat dibaca. Pastikan format file adalah .xlsx atau .xls yang valid.'
    );
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new AttendanceExcelImportError(400, 'File Excel tidak memiliki sheet sama sekali.');
  }

  const studentsByNisn = new Map<string, StudentRecord[]>();
  const studentsByNipd = new Map<string, StudentRecord[]>();
  const studentsByName = new Map<string, StudentRecord[]>();

  for (const st of params.students) {
    const nisn = String(st.nisn ?? '').replace(/\s+/g, '').trim();
    const nipd = String(st.nipd ?? '').replace(/\s+/g, '').trim();
    const nameKey = normalizeNameKey(st.nama || '');
    if (nisn) {
      const arr = studentsByNisn.get(nisn) || [];
      arr.push(st);
      studentsByNisn.set(nisn, arr);
    }
    if (nipd) {
      const arr = studentsByNipd.get(nipd) || [];
      arr.push(st);
      studentsByNipd.set(nipd, arr);
    }
    if (nameKey) {
      const arr = studentsByName.get(nameKey) || [];
      arr.push(st);
      studentsByName.set(nameKey, arr);
    }
  }

  const existingRombels = new Map<string, string>();
  for (const st of params.students) {
    const r = (st.rombelSaatIni || '').trim();
    if (r) existingRombels.set(normalizeClassMatchKey(r), r);
  }

  const existingEkskulsByName = new Map<string, ExtracurricularActivity>();
  for (const ex of params.extracurriculars) {
    existingEkskulsByName.set(normalizeNameKey(ex.name), ex);
  }

  const parsedSheets: ParsedSheetAttendanceCommit[] = [];
  const previewSheets: AttendanceImportPreviewSheet[] = [];
  let totalMatchedRecords = 0;

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
    });
    if (!matrix || matrix.length < 4) continue;

    // Scan top rows for metadata
    let detectedType: AttendanceTargetType = 'CLASS';
    let targetName = extractSheetTargetFallback(sheetName);
    let leaderName = '';
    let monthText = '';

    for (let r = 0; r < Math.min(10, matrix.length); r++) {
      const rowTexts = (matrix[r] || []).map((v) => normalizeText(v)).filter(Boolean);
      const joined = rowTexts.join(' ');
      if (/EKSTRAKURIKULER/i.test(joined)) {
        detectedType = 'EXTRACURRICULAR';
      }
      const rombelMatch = /Nama Rombel\s*:\s*([^\-\n]+)/i.exec(joined);
      if (rombelMatch?.[1]) {
        targetName = rombelMatch[1].trim();
      }
      const ekskulMatch = /Nama Ekstrakurikuler\s*:\s*([^\-\n]+)/i.exec(joined);
      if (ekskulMatch?.[1]) {
        detectedType = 'EXTRACURRICULAR';
        targetName = ekskulMatch[1].trim();
      }
      const waliMatch = /(?:Wali Kelas|Pembina)\s*:\s*([^\n]+)$/i.exec(joined);
      if (waliMatch?.[1]) {
        leaderName = waliMatch[1].trim();
      }
      if (/Bulan\s+/i.test(joined) || /\b(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\b/i.test(joined)) {
        monthText = joined;
      }
    }

    // Locate header row containing day numbers 1..31 OR daily 6-column table
    let dayRowIdx = -1;
    let dayColumns: Array<{ colIdx: number; day: number }> = [];
    let nameColIdx = -1;
    let nisColIdx = -1;
    let nisnColIdx = -1;
    let nipdColIdx = -1;

    for (let r = 0; r < Math.min(14, matrix.length); r++) {
      const row = matrix[r] || [];
      const foundDays: Array<{ colIdx: number; day: number }> = [];
      for (let c = 0; c < row.length; c++) {
        const val = normalizeText(row[c]);
        if (/^(?:[1-9]|[12][0-9]|3[01])$/.test(val)) {
          foundDays.push({ colIdx: c, day: Number.parseInt(val, 10) });
        }
        if (/^NAMA\s*(?:SISWA)?$/i.test(val) && nameColIdx === -1) {
          nameColIdx = c;
        }
        if (/^NISN\s*\/\s*NIS$/i.test(val) && nisColIdx === -1) {
          nisColIdx = c;
        }
        if (/^NISN$/i.test(val) && nisnColIdx === -1) {
          nisnColIdx = c;
        }
        if (/^(?:NIPD|NIS)$/i.test(val) && nipdColIdx === -1) {
          nipdColIdx = c;
        }
      }
      // Require at least day 1, 2, 3 sequentially to identify Dapodik date row
      if (
        foundDays.length >= 10 &&
        foundDays.some((d) => d.day === 1) &&
        foundDays.some((d) => d.day === 10)
      ) {
        dayRowIdx = r;
        dayColumns = foundDays;
        break;
      }
    }

    // Look back 3 rows for NAMA SISWA / NISN / NIS if dayRowIdx was found
    if (dayRowIdx >= 0) {
      for (let r = Math.max(0, dayRowIdx - 4); r <= dayRowIdx; r++) {
        const row = matrix[r] || [];
        for (let c = 0; c < row.length; c++) {
          const val = normalizeText(row[c]);
          if (nameColIdx === -1 && /NAMA/i.test(val)) nameColIdx = c;
          if (nisColIdx === -1 && /NISN\s*\/\s*NIS/i.test(val)) nisColIdx = c;
          if (nisnColIdx === -1 && /^NISN$/i.test(val)) nisnColIdx = c;
          if (nipdColIdx === -1 && /^(?:NIPD|NIS)$/i.test(val)) nipdColIdx = c;
          if (!monthText && /Bulan/i.test(val)) monthText = val;
        }
      }
      if (nameColIdx === -1) nameColIdx = 2;
      if (nisColIdx === -1 && nisnColIdx === -1) nisColIdx = 1;

      const resolvedMonth = parseMonthFromLabel(monthText, params.fallbackMonth);
      const [yStr, mStr] = resolvedMonth.split('-');
      const daysInMonth = new Date(
        Date.UTC(Number.parseInt(yStr, 10), Number.parseInt(mStr, 10), 0)
      ).getUTCDate();

      // Match target entity
      let matchedTargetId: string | null = null;
      let matchedTargetExists = false;
      if (detectedType === 'EXTRACURRICULAR') {
        const ex = existingEkskulsByName.get(normalizeNameKey(targetName));
        if (ex) {
          matchedTargetExists = true;
          matchedTargetId = ex.id;
          targetName = ex.name;
        }
      } else {
        const canonicalRombel = existingRombels.get(normalizeClassMatchKey(targetName));
        if (canonicalRombel) {
          matchedTargetExists = true;
          matchedTargetId = canonicalRombel;
          targetName = canonicalRombel;
        } else {
          // Also check if sheet name matches an extracurricular when not explicitly labeled
          const ex = existingEkskulsByName.get(normalizeNameKey(targetName));
          if (ex) {
            detectedType = 'EXTRACURRICULAR';
            matchedTargetExists = true;
            matchedTargetId = ex.id;
            targetName = ex.name;
          }
        }
      }

      const entriesByKey = new Map<string, ParsedSheetAttendanceCommit['entries'][number]>();
      const unmatchedNames: string[] = [];
      const matchedStudentIds = new Set<string>();
      const targetRombelKey =
        detectedType === 'CLASS' ? normalizeClassMatchKey(targetName) : '';
      let totalRows = 0;

      for (let r = dayRowIdx + 1; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const rawName = normalizeText(row[nameColIdx]);
        const rawNis = nisColIdx >= 0
          ? normalizeText(row[nisColIdx])
          : `${nisnColIdx >= 0 ? normalizeText(row[nisnColIdx]) : ''} ${
              nipdColIdx >= 0 ? normalizeText(row[nipdColIdx]) : ''
            }`;

        const firstCol = normalizeText(row[0]);
        if (!rawName && !rawNis) continue;
        if (/^(?:Jumlah|Total|Keterangan|Mengetahui|Wali Kelas|Pembina|NIP\.|Bekasi)/i.test(firstCol) ||
            /^(?:Jumlah|Total|Keterangan|Mengetahui|Wali Kelas|Pembina|NIP\.|Bekasi)/i.test(rawName)) {
          break;
        }
        // Skip header-only or empty number rows without name
        if (!rawName) continue;

        totalRows++;
        const student = resolveStudentFromRow(
          rawNis,
          rawName,
          targetRombelKey,
          studentsByNisn,
          studentsByNipd,
          studentsByName
        );
        if (!student) {
          if (unmatchedNames.length < 25) unmatchedNames.push(rawName);
          continue;
        }
        matchedStudentIds.add(student.id);

        for (const dc of dayColumns) {
          if (dc.day < 1 || dc.day > daysInMonth) continue;
          const st = parseStatusToken(row[dc.colIdx]);
          if (!st) continue;
          const dateIso = `${resolvedMonth}-${String(dc.day).padStart(2, '0')}`;
          entriesByKey.set(`${student.id}::${dateIso}`, {
            studentId: student.id,
            studentName: student.nama,
            date: dateIso,
            status: st,
            note: '',
          });
        }
      }

      const entries = Array.from(entriesByKey.values());
      totalMatchedRecords += entries.length;
      parsedSheets.push({
        sheetName,
        detectedType,
        targetName,
        month: resolvedMonth,
        leaderName,
        matchedTargetId,
        entries,
      });
      previewSheets.push({
        sheetName,
        detectedType,
        targetName,
        month: resolvedMonth,
        leaderName,
        matchedTargetExists,
        matchedTargetId,
        totalRows,
        matchedStudentsCount: matchedStudentIds.size,
        unmatchedNames,
        entriesCount: entries.length,
        sampleEntries: entries.slice(0, 5).map((e) => ({
          studentId: e.studentId,
          studentName: e.studentName,
          date: e.date,
          status: e.status,
        })),
      });
    }
  }

  if (parsedSheets.length === 0) {
    throw new AttendanceExcelImportError(
      400,
      'Tidak ditemukan sheet absensi berformat Dapodik (dengan kolom NAMA SISWA dan tanggal 1–31) pada file Excel ini.'
    );
  }

  const previewId = crypto.randomUUID();
  const response: AttendanceImportPreviewResponse = {
    previewId,
    filename: params.filename,
    totalSheets: previewSheets.length,
    totalMatchedRecords,
    sheets: previewSheets,
  };

  const cached: CachedAttendanceImportPreview = {
    id: previewId,
    createdAtMs: Date.now(),
    filename: params.filename,
    sheets: parsedSheets,
    response,
  };
  previewCache.set(previewId, cached);
  return cached;
}

export function getCachedAttendanceImportPreview(
  previewId: string
): CachedAttendanceImportPreview | null {
  prunePreviewCache();
  return previewCache.get(previewId) || null;
}

export function consumeCachedAttendanceImportPreview(previewId: string): void {
  previewCache.delete(previewId);
}
