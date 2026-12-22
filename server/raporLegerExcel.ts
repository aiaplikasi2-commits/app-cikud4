import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import type { SchoolSemester } from '../src/types/settings.ts';
import type { StudentRecord } from '../src/types/student.ts';
import {
  DEFAULT_LEGER_CONFIG,
  type LegerConfig,
  type LegerEkskulConfigItem,
  type LegerSubjectConfigItem,
  type RaporAttendanceSnapshot,
  type RaporImportBatchRecord,
  type RaporImportCellIssue,
  type RaporImportPreviewRow,
  type RaporImportPreviewSummary,
  type StudentRaporRecord,
} from '../src/types/academic.ts';

const VALID_EKSKUL_PREDICATES = new Set(['SB', 'B', 'C', 'K']);

export const EKSKUL_PREDICATE_LABELS: Record<string, string> = {
  SB: 'Sangat Baik',
  B: 'Baik',
  C: 'Cukup',
  K: 'Kurang',
};

function stripForMatch(val: string): string {
  return String(val || '')
    .toUpperCase()
    .replace(/[\r\n\t\s.\-_/()]+/g, '')
    .trim();
}

function normalizeName(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nameSimilarity(a: string, b: string): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const setA = new Set(na.split(' ').filter(Boolean));
  const setB = new Set(nb.split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let common = 0;
  for (const w of setA) {
    if (setB.has(w)) common++;
  }
  return common / Math.max(setA.size, setB.size);
}

function normalizeRombel(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^kelas\s+/i, '')
    .replace(/\s+/g, '');
}

function formatSafeIdString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') {
    const t = val.replace(/^'/, '').trim();
    if (!t) return '';
    // Guard against scientific notation string like "1.42007523E+08"
    if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(t)) {
      const n = Number(t);
      if (Number.isFinite(n) && Math.abs(n) < Number.MAX_SAFE_INTEGER) {
        return Math.round(n).toString();
      }
    }
    return t;
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    if (Number.isInteger(val)) return val.toFixed(0);
    return String(val).trim();
  }
  return String(val).trim();
}

function extractExcelJsCellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '';
    // Keep exact formatted text when numFmt is text or has leading zero pattern
    if (typeof cell.text === 'string' && cell.text.trim() && /^0\d+$/.test(cell.text.trim())) {
      return cell.text.trim();
    }
    return Number.isInteger(v) ? v.toFixed(0) : String(v);
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((part) => part.text || '').join('').trim();
    }
    if ('result' in v) {
      const res = v.result;
      if (res === null || res === undefined) return '';
      if (typeof res === 'number' && Number.isFinite(res)) {
        return Number.isInteger(res) ? res.toFixed(0) : String(res);
      }
      return String(res).trim();
    }
    if ('text' in v && typeof v.text === 'string') {
      return v.text.trim();
    }
  }
  return String(cell.text || '').trim();
}

function parseNumericScore(raw: string): { value: number | null; invalid: boolean; message?: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '—' || trimmed === '–') {
    // Blank MUST remain null, never 0
    return { value: null, invalid: false };
  }
  // Support Indonesian decimal comma e.g. "85,5"
  const normalized = trimmed.replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
    return { value: null, invalid: true, message: `Nilai "${trimmed}" bukan angka yang valid.` };
  }
  const n = Number(normalized);
  if (!Number.isFinite(n)) {
    return { value: null, invalid: true, message: `Nilai "${trimmed}" tidak valid.` };
  }
  return { value: Math.round(n * 10) / 10, invalid: false };
}

function parseAttendanceInt(raw: string): { value: number | null; invalid: boolean; message?: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '—' || trimmed === '–') {
    return { value: null, invalid: false };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, invalid: true, message: `Jumlah "${trimmed}" harus berupa bilangan bulat >= 0.` };
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 366) {
    return { value: null, invalid: true, message: `Jumlah hari "${trimmed}" di luar rentang wajar (0–366).` };
  }
  return { value: n, invalid: false };
}

function normalizeEkskulPredicate(raw: string): { value: string; invalid: boolean; message?: string } {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed || trimmed === '-' || trimmed === '—') {
    return { value: '', invalid: false };
  }
  if (VALID_EKSKUL_PREDICATES.has(trimmed)) {
    return { value: trimmed, invalid: false };
  }
  if (trimmed === 'SANGAT BAIK') return { value: 'SB', invalid: false };
  if (trimmed === 'BAIK') return { value: 'B', invalid: false };
  if (trimmed === 'CUKUP') return { value: 'C', invalid: false };
  if (trimmed === 'KURANG') return { value: 'K', invalid: false };
  return {
    value: trimmed,
    invalid: true,
    message: `Predikat "${raw.trim()}" tidak valid. Gunakan SB, B, C, atau K.`,
  };
}

function buildSubjectAliases(item: LegerSubjectConfigItem): string[] {
  const aliases = new Set<string>();
  const codeKey = stripForMatch(item.code);
  const labelKey = stripForMatch(item.label);
  const keyClean = stripForMatch(item.key);
  if (codeKey) aliases.add(codeKey);
  if (labelKey) aliases.add(labelKey);
  if (keyClean) aliases.add(keyClean);

  // Common screenshot/wrap-text aliases
  if (item.key === 'PAIDBP' || codeKey === 'PAIDBP') {
    aliases.add('PAI');
    aliases.add('PAIDBP');
    aliases.add('AGAMAISLAM');
    aliases.add('PAIAGAMAISLAM');
    aliases.add('PENDIDIKANAGAMAISLAM');
    aliases.add('PENDIDIKANAGAMAISLAMBUDIPEKERTI');
    aliases.add('PENDIDIKANAGAMAISLAM&BUDIPEKERTI');
  }
  if (item.key === 'PAKDBP' || codeKey === 'PAKDBP') {
    aliases.add('PAK');
    aliases.add('PAKDBP');
    aliases.add('KRISTEN');
    aliases.add('AGAMAKRISTEN');
    aliases.add('PENDIDIKANAGAMAKRISTEN');
    aliases.add('PENDIDIKANAGAMAKRISTEN&BUDIPEKERTI');
  }
  if (item.key === 'PPDK' || codeKey === 'PPDK') {
    aliases.add('PP');
    aliases.add('PKN');
    aliases.add('PPKN');
    aliases.add('PENDIDIKANPANCASILA');
  }
  if (item.key === 'BI_IND') {
    aliases.add('BAHASAINDONESIA');
    aliases.add('BIND');
    aliases.add('BINDO');
    aliases.add('BIN');
  }
  if (item.key === 'MU' || codeKey === 'MU') {
    aliases.add('MTK');
    aliases.add('MAT');
    aliases.add('MATEMATIKA');
  }
  if (item.key === 'IPADSI' || codeKey === 'IPADSI') {
    aliases.add('IPAS');
    aliases.add('IPA');
    aliases.add('IPS');
    aliases.add('IPADANSI');
  }
  if (
    item.key === 'PJODK' ||
    item.key === 'PJOK' ||
    codeKey === 'PJODK' ||
    codeKey === 'PJOK'
  ) {
    aliases.add('PJODK');
    aliases.add('PJOK');
    aliases.add('PENJAS');
    aliases.add('PENJASORKES');
    aliases.add('OLAHRAGA');
  }
  if (item.key === 'SB' || codeKey === 'SB') {
    aliases.add('SBDP');
    aliases.add('SENIBUDAYA');
    aliases.add('SENIRUPA');
    aliases.add('SENI');
  }
  if (item.key === 'BI_ENG') {
    aliases.add('BAHASAINGGRIS');
    aliases.add('BING');
    aliases.add('BINGGRIS');
    aliases.add('ENGLISH');
  }
  if (item.key === 'BS' || codeKey === 'BS') {
    aliases.add('BAHASASUNDA');
    aliases.add('BSUNDA');
    aliases.add('SUNDA');
  }
  return Array.from(aliases);
}

function buildEkskulAliases(item: LegerEkskulConfigItem): string[] {
  const aliases = new Set<string>();
  const norm = stripForMatch(item.label);
  aliases.add(norm);
  aliases.add(stripForMatch(item.key));
  if (norm.includes('VOLLY') || norm.includes('VOLI') || norm.includes('VOLLEY')) {
    aliases.add('VOLLY');
    aliases.add('VOLI');
    aliases.add('VOLLEY');
    aliases.add('BOLAVOLI');
    aliases.add('BOLAVOLLY');
  }
  if (norm.includes('PENCAK') || norm.includes('SILAT')) {
    aliases.add('PENCAKSILAT');
    aliases.add('PENCAK');
    aliases.add('SILAT');
  }
  if (norm.includes('BADMINTON') || norm.includes('BULUTANGKIS')) {
    aliases.add('BADMINTON');
    aliases.add('BULUTANGKIS');
  }
  if (norm.includes('FUTSAL')) {
    aliases.add('FUTSAL');
  }
  if (norm.includes('PRAMUKA')) {
    aliases.add('PRAMUKA');
  }
  return Array.from(aliases).filter(Boolean);
}

// =========================================================================
// 1. TEMPLATE BUILDER (ExcelJS — exact match to screenshot blue merged header)
// =========================================================================

export async function buildLegerTemplateWorkbook(params: {
  schoolName: string;
  rombel: string;
  academicYear: string;
  semester: SchoolSemester;
  config?: LegerConfig;
  includeExamples: boolean;
  sampleStudents?: Array<{ nama: string; nisn: string; nipd: string }>;
}): Promise<Buffer> {
  const config = params.config || DEFAULT_LEGER_CONFIG;
  const enabledSubjects = config.subjects.filter((s) => s.enabled);
  const enabledEkskuls = config.extracurriculars.filter((e) => e.enabled);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Administrasi Sekolah';
  wb.created = new Date();

  const ws = wb.addWorksheet('Worksheet', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 6 }],
  });

  const totalCols = 4 + enabledSubjects.length + 3 + enabledEkskuls.length;
  const subjStart = 5;
  const subjEnd = 4 + enabledSubjects.length;
  const attStart = subjEnd + 1;
  const attEnd = attStart + 2;
  const eksStart = attEnd + 1;
  const eksEnd = eksStart + enabledEkskuls.length - 1;

  // Title & Identity rows (matching screenshot rows 1–3)
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `LEGER NILAI RAPOR SISWA TAHUN PELAJARAN ${params.academicYear} ${params.semester.toUpperCase()}`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(1).height = 24;

  ws.getCell(2, 1).value = 'SEKOLAH';
  ws.getCell(2, 1).font = { name: 'Calibri', size: 11, bold: false };
  ws.mergeCells(2, 1, 2, 2);
  ws.getCell(2, 3).value = `: ${(params.schoolName || 'SD NEGERI ...').toUpperCase()}`;
  ws.getCell(2, 3).font = { name: 'Calibri', size: 11, bold: true };
  ws.mergeCells(2, 3, 2, Math.min(totalCols, 10));
  ws.getRow(2).height = 19;

  ws.getCell(3, 1).value = 'Kelas';
  ws.getCell(3, 1).font = { name: 'Calibri', size: 11, bold: false };
  ws.mergeCells(3, 1, 3, 2);
  ws.getCell(3, 3).value = `: ${params.rombel || 'VI B'}`;
  ws.getCell(3, 3).font = { name: 'Calibri', size: 11, bold: true };
  ws.mergeCells(3, 3, 3, Math.min(totalCols, 10));
  ws.getRow(3).height = 19;

  const headerBlueFill: ExcelJS.FillPattern = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F81BD' },
  };
  const headerDarkBlueFill: ExcelJS.FillPattern = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF3B6EB5' },
  };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF1E293B' } },
    left: { style: 'thin', color: { argb: 'FF1E293B' } },
    bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
    right: { style: 'thin', color: { argb: 'FF1E293B' } },
  };
  const headerFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 10,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };

  const applyHeaderStyle = (
    cell: ExcelJS.Cell,
    fill: ExcelJS.FillPattern = headerBlueFill,
    font: Partial<ExcelJS.Font> = headerFont
  ) => {
    cell.fill = fill;
    cell.font = font;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  };

  ws.getRow(4).height = 22;
  ws.getRow(5).height = 30;
  ws.getRow(6).height = 20;

  // Identity headers merged rows 4–6
  const idHeaders = ['NO', 'NAMA SISWA', 'NISN', 'NIS'];
  idHeaders.forEach((title, idx) => {
    const col = idx + 1;
    ws.mergeCells(4, col, 6, col);
    const cell = ws.getCell(4, col);
    cell.value = title;
    applyHeaderStyle(cell, headerBlueFill);
  });

  // Subject banner row 4 + individual codes rows 5–6
  if (enabledSubjects.length > 0) {
    ws.mergeCells(4, subjStart, 4, subjEnd);
    const subjBanner = ws.getCell(4, subjStart);
    subjBanner.value = 'MATA PELAJARAN';
    applyHeaderStyle(subjBanner, headerDarkBlueFill);

    enabledSubjects.forEach((subj, i) => {
      const col = subjStart + i;
      ws.mergeCells(5, col, 6, col);
      const c = ws.getCell(5, col);
      c.value = subj.code;
      applyHeaderStyle(c, headerBlueFill);
      c.note = subj.label;
    });
  }

  // Ketidakhadiran merged rows 4–5 + Sakit / Izin / Alpa row 6 (matching screenshot)
  ws.mergeCells(4, attStart, 5, attEnd);
  const attBanner = ws.getCell(4, attStart);
  attBanner.value = 'Ketidakhadiran';
  applyHeaderStyle(attBanner, headerDarkBlueFill);
  ['Sakit', 'Izin', 'Alpa'].forEach((label, i) => {
    const col = attStart + i;
    const c = ws.getCell(6, col);
    c.value = label;
    applyHeaderStyle(c, headerBlueFill);
  });

  // Ekstra Kurikuler banner row 4 + items rows 5–6
  if (enabledEkskuls.length > 0) {
    ws.mergeCells(4, eksStart, 4, eksEnd);
    const eksBanner = ws.getCell(4, eksStart);
    eksBanner.value = 'Ekstra Kurikuler';
    applyHeaderStyle(eksBanner, headerDarkBlueFill);

    enabledEkskuls.forEach((eks, i) => {
      const col = eksStart + i;
      ws.mergeCells(5, col, 6, col);
      const c = ws.getCell(5, col);
      c.value = eks.label;
      applyHeaderStyle(c, headerBlueFill);
    });
  }

  // Apply borders across all merged header cells so Excel renders cleanly
  for (let r = 4; r <= 6; r++) {
    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(r, c).border = thinBorder;
    }
  }

  // Column widths
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 32;
  ws.getColumn(3).width = 15;
  ws.getColumn(4).width = 14;
  for (let c = subjStart; c <= subjEnd; c++) ws.getColumn(c).width = 8.5;
  for (let c = attStart; c <= attEnd; c++) ws.getColumn(c).width = 7;
  for (let c = eksStart; c <= eksEnd; c++) ws.getColumn(c).width = 10.5;

  // Enforce text format '@' on NISN and NIS columns
  ws.getColumn(3).numFmt = '@';
  ws.getColumn(4).numFmt = '@';

  // Data rows
  const totalDataRows = params.includeExamples ? 30 : 35;
  const exampleRows: Array<{ nama: string; nisn: string; nipd: string; isSecond?: boolean }> = [];
  if (params.includeExamples) {
    if (params.sampleStudents && params.sampleStudents.length > 0) {
      for (const s of params.sampleStudents.slice(0, 2)) {
        exampleRows.push({
          nama: s.nama,
          nisn: s.nisn || '0142007523',
          nipd: s.nipd || '262706072',
          isSecond: exampleRows.length === 1,
        });
      }
    } else {
      exampleRows.push(
        {
          nama: 'CONTOH SISWA PERTAMA',
          nisn: '0142007523',
          nipd: '262706072',
        },
        {
          nama: 'CONTOH SISWA KEDUA',
          nisn: '3142630221',
          nipd: '212201029',
          isSecond: true,
        }
      );
    }
  }

  for (let i = 0; i < totalDataRows; i++) {
    const r = 7 + i;
    const row = ws.getRow(r);
    row.height = 19;
    const example = exampleRows[i];

    const cNo = ws.getCell(r, 1);
    cNo.value = example ? i + 1 : i + 1;
    cNo.alignment = { horizontal: 'center', vertical: 'middle' };

    const cName = ws.getCell(r, 2);
    cName.value = example ? example.nama : '';
    cName.alignment = { horizontal: 'left', vertical: 'middle' };

    const cNisn = ws.getCell(r, 3);
    cNisn.value = example ? String(example.nisn) : '';
    cNisn.numFmt = '@';
    cNisn.alignment = { horizontal: 'center', vertical: 'middle' };

    const cNis = ws.getCell(r, 4);
    cNis.value = example ? String(example.nipd) : '';
    cNis.numFmt = '@';
    cNis.alignment = { horizontal: 'center', vertical: 'middle' };

    enabledSubjects.forEach((subj, sIdx) => {
      const col = subjStart + sIdx;
      const cell = ws.getCell(r, col);
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (example) {
        // Leave PAKDBP intentionally blank in example to demonstrate blank != 0
        if (subj.key === 'PAKDBP') {
          cell.value = null;
        } else {
          cell.value = example.isSecond ? 85 + (sIdx % 5) : 84 + (sIdx % 7);
        }
      }
      cell.dataValidation = {
        type: 'decimal',
        operator: 'between',
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Nilai di Luar Rentang',
        error: `Nilai harus berupa angka antara ${config.minScore} dan ${config.maxScore}.`,
        formulae: [config.minScore, config.maxScore],
      };
    });

    for (let aIdx = 0; aIdx < 3; aIdx++) {
      const col = attStart + aIdx;
      const cell = ws.getCell(r, col);
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (example) {
        cell.value = aIdx === 0 ? (example.isSecond ? 1 : 2) : 0;
      }
      cell.dataValidation = {
        type: 'whole',
        operator: 'greaterThanOrEqual',
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: 'warning',
        formulae: [0],
      };
    }

    enabledEkskuls.forEach((eks, eIdx) => {
      const col = eksStart + eIdx;
      const cell = ws.getCell(r, col);
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (example) {
        if (eks.key === 'PRAMUKA') cell.value = example.isSecond ? 'B' : 'SB';
        else if (eks.key === 'FUTSAL' && !example.isSecond) cell.value = 'SB';
      }
      cell.dataValidation = {
        type: 'list',
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Predikat Ekskul',
        error: 'Gunakan predikat SB (Sangat Baik), B (Baik), C (Cukup), atau K (Kurang).',
        formulae: ['"SB,B,C,K"'],
      };
    });

    for (let c = 1; c <= totalCols; c++) {
      const cell = ws.getCell(r, c);
      cell.border = thinBorder;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      if (example) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    }
  }

  // Guide Sheet: Petunjuk Pengisian
  const guide = wb.addWorksheet('Petunjuk');
  guide.getColumn(1).width = 18;
  guide.getColumn(2).width = 48;
  guide.getCell('A1').value = 'PETUNJUK PENGISIAN TEMPLATE LEGER NILAI RAPOR';
  guide.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF1E3A8A' } };
  guide.mergeCells('A1:B1');

  const tips: Array<[string, string]> = [
    ['Format NISN & NIS', 'Kolom NISN & NIS berformat TEKS (@). Jangan ubah ke General agar angka nol di depan tidak hilang.'],
    ['Rentang Nilai', `Masukkan nilai angka ${config.minScore} s.d. ${config.maxScore}. Biarkan kosong jika siswa tidak mengikuti mapel (tidak akan dianggap 0).`],
    ['Ketidakhadiran', 'Masukkan angka bilangan bulat >= 0 pada kolom Sakit, Izin, dan Alpa.'],
    ['Predikat Ekskul', 'SB = Sangat Baik, B = Baik, C = Cukup, K = Kurang. Biarkan kosong jika tidak mengikuti.'],
    ['Kode Mapel Duplikat', 'Dua kolom berkode "BI" dibedakan berdasarkan urutan: kolom BI pertama = Bahasa Indonesia, kolom BI kedua = Bahasa Inggris.'],
  ];
  tips.forEach(([k, v], idx) => {
    const row = guide.getRow(3 + idx);
    row.getCell(1).value = k;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = v;
    row.getCell(2).alignment = { wrapText: true };
  });

  const subjTitleRow = 3 + tips.length + 2;
  guide.getCell(subjTitleRow, 1).value = 'KODE MAPEL';
  guide.getCell(subjTitleRow, 2).value = 'NAMA MATA PELAJARAN';
  guide.getCell(subjTitleRow, 1).font = { bold: true };
  guide.getCell(subjTitleRow, 2).font = { bold: true };
  enabledSubjects.forEach((s, i) => {
    const r = subjTitleRow + 1 + i;
    guide.getCell(r, 1).value = s.code;
    guide.getCell(r, 2).value = s.label;
  });

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

// =========================================================================
// 2. REPORT BUILDER (Downloadable Excel report for Riwayat Import Nilai)
// =========================================================================

export async function buildLegerImportReportWorkbook(
  batch: RaporImportBatchRecord,
  config?: LegerConfig
): Promise<Buffer> {
  const cfg = config || DEFAULT_LEGER_CONFIG;
  const subjects = cfg.subjects.filter((s) => s.enabled);
  const ekskuls = cfg.extracurriculars.filter((e) => e.enabled);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Laporan Import');

  ws.mergeCells(1, 1, 1, 8 + subjects.length + 3 + ekskuls.length);
  const t = ws.getCell(1, 1);
  t.value = `LAPORAN HASIL IMPORT NILAI RAPOR — ${batch.fileName}`;
  t.font = { bold: true, size: 13 };

  ws.getCell(2, 1).value = `TA / Semester: ${batch.academicYear} ${batch.semester} | Kelas: ${batch.rombel} | Status: ${batch.status}`;
  ws.mergeCells(2, 1, 2, 10);
  ws.getCell(3, 1).value = `Tanggal: ${batch.createdAt} | Pengimpor: ${batch.actorName} | Total: ${batch.totalStudents} | Berhasil: ${batch.successCount} (Baru: ${batch.addedCount}, Update: ${batch.updatedCount}) | Dilewati: ${batch.skippedCount} | Gagal: ${batch.failedCount}`;
  ws.mergeCells(3, 1, 3, 14);

  const headers = [
    'NO',
    'BARIS EXCEL',
    'NAMA SISWA',
    'NISN',
    'NIS',
    'KELAS',
    'HASIL',
    'KETERANGAN',
    ...subjects.map((s) => `${s.code} (${s.label})`),
    'Sakit',
    'Izin',
    'Alpa',
    ...ekskuls.map((e) => e.label),
  ];

  const headerRow = ws.getRow(5);
  headerRow.height = 28;
  headers.forEach((h, i) => {
    const c = headerRow.getCell(i + 1);
    c.value = h;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F6347' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  const outcomeLabel: Record<string, string> = {
    ADDED: 'Ditambah',
    UPDATED: 'Diperbarui',
    SKIPPED: 'Dilewati',
    FAILED: 'Gagal',
  };

  batch.results.forEach((row, idx) => {
    const r = ws.getRow(6 + idx);
    const values: Array<string | number | null> = [
      row.rowIndex,
      row.excelRowNumber,
      row.namaSiswa,
      row.nisn,
      row.nis,
      row.rombel,
      outcomeLabel[row.outcome] || row.outcome,
      row.reason,
      ...subjects.map((s) => row.scores[s.key] ?? null),
      row.attendance?.sakit ?? null,
      row.attendance?.izin ?? null,
      row.attendance?.alpa ?? null,
      ...ekskuls.map((e) => row.extracurriculars[e.key] || ''),
    ];
    values.forEach((val, ci) => {
      const c = r.getCell(ci + 1);
      c.value = val;
      if (ci === 3 || ci === 4) c.numFmt = '@';
      c.alignment = {
        horizontal: ci === 2 || ci === 7 ? 'left' : 'center',
        vertical: 'middle',
      };
      c.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      };
    });
  });

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 11;
  ws.getColumn(3).width = 28;
  ws.getColumn(4).width = 14;
  ws.getColumn(5).width = 13;
  ws.getColumn(6).width = 10;
  ws.getColumn(7).width = 12;
  ws.getColumn(8).width = 36;
  for (let i = 9; i <= headers.length; i++) ws.getColumn(i).width = 10;

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

// =========================================================================
// 3. SPREADSHEET PARSER (.xlsx via exceljs, .xls & .csv via xlsx)
// =========================================================================

export interface ParsedLegerRowRaw {
  rowIndex: number;
  excelRowNumber: number;
  no: string;
  namaSiswa: string;
  nisn: string;
  nis: string;
  rawScores: Record<string, string>;
  rawAttendance: { sakit: string; izin: string; alpa: string };
  rawEkskuls: Record<string, string>;
}

export interface ParsedLegerResult {
  sheetName: string;
  detectedTitle: string;
  detectedSchool: string;
  detectedRombel: string;
  detectedAcademicYear: string;
  detectedSemester: SchoolSemester | '';
  headerRowCount: number;
  unmappedColumns: string[];
  detectedEkskulColumns: LegerEkskulConfigItem[];
  newEkskulColumns: LegerEkskulConfigItem[];
  hasEkskulBanner: boolean;
  rows: ParsedLegerRowRaw[];
  warnings: string[];
}

function makeDynamicEkskulKey(label: string, taken: Set<string>): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'EKSKUL';
  let key = base;
  let i = 2;
  while (taken.has(key)) {
    key = `${base.slice(0, 36)}_${i++}`;
  }
  taken.add(key);
  return key;
}

function cleanDynamicEkskulLabel(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 80);
}

function readGridFromSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string
): Promise<{ sheetName: string; grid: string[][] }> {
  const ext = fileName.toLowerCase().split('.').pop() || '';
  if (ext === 'xlsx') {
    return readGridViaExcelJs(buffer);
  }
  // Legacy .xls or .csv
  const wb = XLSX.read(buffer, {
    type: 'buffer',
    raw: false,
    cellText: true,
    cellDates: false,
  });
  const sheetName = wb.SheetNames[0] || 'Sheet1';
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) {
    return Promise.resolve({ sheetName, grid: [] });
  }
  const range = XLSX.utils.decode_range(ws['!ref']);
  const maxRows = Math.min(range.e.r + 1, 1500);
  const maxCols = Math.min(range.e.c + 1, 80);

  const grid: string[][] = Array.from({ length: maxRows }, () =>
    Array.from({ length: maxCols }, () => '')
  );

  for (let r = range.s.r; r < maxRows; r++) {
    for (let c = range.s.c; c < maxCols; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell) continue;
      if (cell.w !== undefined && cell.w !== null && String(cell.w).trim() !== '') {
        grid[r][c] = formatSafeIdString(cell.w);
      } else {
        grid[r][c] = formatSafeIdString(cell.v);
      }
    }
  }

  // Propagate merged header text into top-left only, or keep for banner detection
  if (Array.isArray(ws['!merges'])) {
    for (const m of ws['!merges']) {
      if (m.s.r < maxRows && m.s.c < maxCols && m.s.r <= 10) {
        const val = grid[m.s.r][m.s.c];
        if (!val) continue;
        // Propagate horizontally for top banner rows (row span 1) or vertically within header block
        for (let r = m.s.r; r <= Math.min(m.e.r, maxRows - 1, 10); r++) {
          for (let c = m.s.c; c <= Math.min(m.e.c, maxCols - 1); c++) {
            if (!grid[r][c]) grid[r][c] = val;
          }
        }
      }
    }
  }

  return Promise.resolve({ sheetName, grid });
}

async function readGridViaExcelJs(
  buffer: Buffer
): Promise<{ sheetName: string; grid: string[][] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return { sheetName: 'Worksheet', grid: [] };

  const maxRows = Math.min(ws.rowCount || 0, 1500);
  const maxCols = Math.min(ws.columnCount || 0, 80);
  const grid: string[][] = Array.from({ length: maxRows }, () =>
    Array.from({ length: maxCols }, () => '')
  );

  for (let r = 1; r <= maxRows; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= maxCols; c++) {
      const cell = row.getCell(c);
      // Always read from master cell when merged so multi-row headers (Ketidakhadiran / Ekstra Kurikuler) never lose text
      const targetCell = cell.isMerged && cell.master ? cell.master : cell;
      grid[r - 1][c - 1] = extractExcelJsCellText(targetCell);
    }
  }

  return { sheetName: ws.name || 'Worksheet', grid };
}

export function isLegerLegendRowText(rawName: string): boolean {
  const s = (rawName || '').trim();
  if (!s) return false;
  if (
    /^(JUMLAH|RATA|TOTAL|MENGETAHUI|KEPALA\s+SEKOLAH|WALI\s+KELAS|CATATAN|KETERANGAN|LEGENDA|BEKASI|JAKARTA|BANDUNG|BOGOR|DEPOK|TANGERANG|NIP\.?\s*[:\d])/i.test(
      s
    )
  ) {
    return true;
  }
  if (
    /^(PAIDBP|PAKDBP|PPDK|BI|MU|IPADSI|IPAS|PJODK|PJOK|SB|BS|GKS|PAI|PAK|PKN|PPKN|MTK|SENI|BING|BSUN|S|I|A|K|C|B)\s*[:=]\s*.+/i.test(
      s
    )
  ) {
    return true;
  }
  if (/^[A-Z0-9/]{2,10}\s*:\s*\S+/.test(s)) {
    return true;
  }
  return false;
}

export async function parseLegerSpreadsheetBuffer(params: {
  buffer: Buffer;
  fileName: string;
  config?: LegerConfig;
  extraKnownEkskulNames?: string[];
}): Promise<ParsedLegerResult> {
  const config = params.config || DEFAULT_LEGER_CONFIG;
  const enabledSubjects = config.subjects.filter((s) => s.enabled);
  const allConfiguredEkskuls = config.extracurriculars || [];
  const enabledEkskuls = allConfiguredEkskuls.filter((e) => e.enabled);
  const warnings: string[] = [];

  const { sheetName, grid } = await readGridFromSpreadsheetBuffer(
    params.buffer,
    params.fileName
  );
  if (grid.length === 0) {
    return {
      sheetName,
      detectedTitle: '',
      detectedSchool: '',
      detectedRombel: '',
      detectedAcademicYear: '',
      detectedSemester: '',
      headerRowCount: 0,
      unmappedColumns: [],
      detectedEkskulColumns: [],
      newEkskulColumns: [],
      hasEkskulBanner: false,
      rows: [],
      warnings: ['File Excel/CSV kosong atau tidak memiliki lembar kerja yang terbaca.'],
    };
  }

  // 1. Detect metadata from top rows
  let detectedTitle = '';
  let detectedSchool = '';
  let detectedRombel = '';
  let detectedAcademicYear = '';
  let detectedSemester: SchoolSemester | '' = '';

  const metaScanLimit = Math.min(grid.length, 6);
  for (let r = 0; r < metaScanLimit; r++) {
    const nonEmpty = grid[r].map((x) => x.trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;
    const joined = nonEmpty.join(' ');
    if (!detectedTitle && /LEGER|NILAI RAPOR/i.test(joined)) {
      detectedTitle = nonEmpty[0];
    }
    const ayMatch = /\b(20\d{2}\s*[/\-]\s*20\d{2})\b/.exec(joined);
    if (!detectedAcademicYear && ayMatch) {
      detectedAcademicYear = ayMatch[1].replace(/\s+/g, '').replace('-', '/');
    }
    if (!detectedSemester) {
      if (/\bGANJIL\b/i.test(joined)) detectedSemester = 'Ganjil';
      else if (/\bGENAP\b/i.test(joined)) detectedSemester = 'Genap';
    }
    const first = nonEmpty[0].toUpperCase();
    if (!detectedSchool && first.startsWith('SEKOLAH')) {
      const rest = nonEmpty.slice(1).find((v) => v !== ':') || '';
      detectedSchool = rest.replace(/^:\s*/, '').trim() || joined.replace(/^SEKOLAH\s*:?\s*/i, '').trim();
    }
    if (!detectedRombel && (first === 'KELAS' || first.startsWith('KELAS:') || first === 'ROMBEL')) {
      const rest = nonEmpty.slice(1).find((v) => v !== ':') || '';
      detectedRombel = rest.replace(/^:\s*/, '').trim() || joined.replace(/^(?:KELAS|ROMBEL)\s*:?\s*/i, '').trim();
    }
  }

  // 2. Find header start row (contains NAMA SISWA or NAMA + NISN/NIS)
  let headerStartRow = -1;
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const rowStripped = grid[r].map(stripForMatch);
    const hasName = rowStripped.some((c) => c === 'NAMASISWA' || c === 'NAMA');
    const hasId = rowStripped.some((c) => c === 'NISN' || c === 'NIS' || c === 'NIPD');
    if (hasName && hasId) {
      headerStartRow = r;
      break;
    }
  }
  if (headerStartRow === -1) {
    // Fallback: row with NAMA
    for (let r = 0; r < Math.min(grid.length, 15); r++) {
      if (grid[r].some((c) => /NAMA\s*SISWA/i.test(c))) {
        headerStartRow = r;
        break;
      }
    }
  }
  if (headerStartRow === -1) {
    return {
      sheetName,
      detectedTitle,
      detectedSchool,
      detectedRombel,
      detectedAcademicYear,
      detectedSemester,
      headerRowCount: 0,
      unmappedColumns: [],
      detectedEkskulColumns: [],
      newEkskulColumns: [],
      hasEkskulBanner: false,
      rows: [],
      warnings: [
        'Header tabel tidak ditemukan. Pastikan terdapat kolom NAMA SISWA, NISN, dan NIS sesuai template Leger.',
      ],
    };
  }

  // 3. Find first student data row after headerStartRow
  let dataStartRow = headerStartRow + 1;
  const maxCols = Math.max(...grid.map((r) => r.length), 0);
  // Look for nameCol first
  const findColByExact = (patterns: string[], rowIdx: number): number => {
    const row = grid[rowIdx] || [];
    for (let c = 0; c < row.length; c++) {
      const s = stripForMatch(row[c]);
      if (patterns.includes(s)) return c;
    }
    return -1;
  };
  const noColCandidate = findColByExact(['NO', 'NOMOR'], headerStartRow);
  const nameColCandidate = findColByExact(['NAMASISWA', 'NAMA', 'NAMAPESERTADIDIK'], headerStartRow);
  const nisnColCandidate = findColByExact(['NISN'], headerStartRow);
  const nisColCandidate = findColByExact(['NIS', 'NIPD'], headerStartRow);

  const HEADER_KEYWORDS_STRIPPED = [
    'SAKIT',
    'IZIN',
    'IJIN',
    'ALPA',
    'ALPHA',
    'TANPAKETERANGAN',
    'KETIDAKHADIRAN',
    'MATAPELAJARAN',
    'EKSTRAKURIKULER',
    'EKSTRA',
    'PENCAKSILAT',
    'BADMINTON',
    'BULUTANGKIS',
    'VOLLY',
    'VOLI',
    'VOLLEY',
    'FUTSAL',
    'PRAMUKA',
    'PAIDBP',
    'PAKDBP',
    'PPDK',
    'IPADSI',
    'PJODK',
    'PJOK',
    'GKS',
  ];

  for (let r = headerStartRow + 1; r < Math.min(grid.length, headerStartRow + 10); r++) {
    const row = grid[r];
    const noVal = noColCandidate >= 0 ? row[noColCandidate]?.trim() : '';
    const nameVal = nameColCandidate >= 0 ? row[nameColCandidate]?.trim() : '';
    const nisnVal = nisnColCandidate >= 0 ? row[nisnColCandidate]?.trim() : '';
    const nameStripped = stripForMatch(nameVal);
    const nisnStripped = stripForMatch(nisnVal);
    const noStripped = stripForMatch(noVal);

    const isLikelyRepeatedHeader =
      nameStripped === 'NAMASISWA' ||
      nameStripped === 'NAMA' ||
      nisnStripped === 'NISN' ||
      noStripped === 'NO';

    // Strip ALL whitespace/newlines before checking keywords so wrapped headers like "Penc\nak\nSilat", "Bad\nmint\non", "Futsa\nl", "Pram\nuka" match 100%!
    const rowHasHeaderKeyword = row.some((v) => {
      const s = stripForMatch(v);
      if (!s) return false;
      return HEADER_KEYWORDS_STRIPPED.some((kw) => s === kw || (kw.length >= 6 && s.includes(kw)));
    });

    // Real student row MUST have a non-header name AND either numeric NO or >= 4 digit NISN/NIS
    const hasNumericNo = /^\d+$/.test(noVal);
    const hasDigitsId = /\d{4,}/.test(nisnVal) || (nisColCandidate >= 0 && /\d{4,}/.test(row[nisColCandidate] || ''));
    const hasRealName = nameVal.length >= 2 && /[a-zA-Z]{2,}/.test(nameVal) && !isLikelyRepeatedHeader;

    if ((hasRealName && hasDigitsId && !rowHasHeaderKeyword) || (hasNumericNo && hasRealName && !rowHasHeaderKeyword)) {
      dataStartRow = r;
      break;
    }

    if (rowHasHeaderKeyword || isLikelyRepeatedHeader) {
      dataStartRow = r + 1;
      continue;
    }
  }

  const headerEndRow = Math.max(headerStartRow, dataStartRow - 1);
  const headerRowCount = headerEndRow - headerStartRow + 1;

  // 4. Build combined column header info (group banner + leaf header)
  type ColRole =
    | { kind: 'NO' }
    | { kind: 'NAME' }
    | { kind: 'NISN' }
    | { kind: 'NIS' }
    | { kind: 'SUBJECT'; key: string; label: string }
    | { kind: 'ATT'; field: 'sakit' | 'izin' | 'alpa' }
    | { kind: 'EKSKUL'; key: string; label: string }
    | { kind: 'IGNORED' }
    | { kind: 'UNKNOWN'; raw: string };

  const colMap: ColRole[] = new Array(maxCols).fill({ kind: 'UNKNOWN', raw: '' });
  const assignedSubjectKeys = new Set<string>();
  const assignedEkskulKeys = new Set<string>();
  const assignedAttFields = new Set<'sakit' | 'izin' | 'alpa'>();
  const unmappedColumns: string[] = [];

  // Track group context per column by inspecting headerStartRow..headerEndRow
  const groupRowStr = (col: number): string => {
    const parts: string[] = [];
    for (let r = headerStartRow; r <= headerEndRow; r++) {
      const val = (grid[r]?.[col] || '').trim();
      if (val && !parts.includes(val)) parts.push(val);
    }
    return parts.join(' | ');
  };

  // Extract leaf header (bottom-most non-empty cell value that isn't just a repeating banner when a child exists)
  const leafHeader = (col: number): string => {
    for (let r = headerEndRow; r >= headerStartRow; r--) {
      const val = (grid[r]?.[col] || '').trim();
      if (val) return val;
    }
    return '';
  };

  const subjectAliasList = enabledSubjects.map((s) => ({
    item: s,
    aliases: buildSubjectAliases(s),
    codeNorm: stripForMatch(s.code),
  }));
  const takenEkskulKeys = new Set(allConfiguredEkskuls.map((e) => e.key.toUpperCase()));
  const knownEkskulPool: Array<{ item: LegerEkskulConfigItem; isConfigured: boolean }> = [
    ...allConfiguredEkskuls.map((e) => ({ item: e, isConfigured: true })),
  ];
  const configuredNormLabels = new Set(
    allConfiguredEkskuls.map((e) => stripForMatch(e.label))
  );
  for (const extraName of params.extraKnownEkskulNames || []) {
    const clean = cleanDynamicEkskulLabel(extraName);
    const norm = stripForMatch(clean);
    if (!clean || !norm || configuredNormLabels.has(norm)) continue;
    configuredNormLabels.add(norm);
    knownEkskulPool.push({
      item: {
        key: makeDynamicEkskulKey(clean, takenEkskulKeys),
        label: clean,
        enabled: true,
      },
      isConfigured: false,
    });
  }
  const ekskulAliasList = knownEkskulPool.map(({ item, isConfigured }) => ({
    item,
    isConfigured,
    aliases: buildEkskulAliases(item),
  }));
  const detectedEkskulColumns: LegerEkskulConfigItem[] = [];
  const newEkskulColumns: LegerEkskulConfigItem[] = [];
  const configuredKeySet = new Set(allConfiguredEkskuls.map((e) => e.key.toUpperCase()));
  let hasEkskulBanner = false;

  const isInAttendanceBanner = (col: number): boolean =>
    stripForMatch(groupRowStr(col)).includes('KETIDAKHADIRAN') ||
    stripForMatch(groupRowStr(col)).includes('ABSENSI');

  const isInEkskulBanner = (col: number): boolean => {
    const ctx = stripForMatch(groupRowStr(col));
    return (
      ctx.includes('EKSTRA') ||
      ctx.includes('EXKUL') ||
      ctx.includes('EXTRACURR')
    );
  };

  for (let c = 0; c < maxCols; c++) {
    const rawLeaf = leafHeader(c);
    const fullContext = groupRowStr(c);
    const leafNorm = stripForMatch(rawLeaf);
    const contextNorm = stripForMatch(fullContext);
    if (!leafNorm && !contextNorm) continue;

    // Identity columns
    if (c === noColCandidate || leafNorm === 'NO' || leafNorm === 'NOMOR') {
      colMap[c] = { kind: 'NO' };
      continue;
    }
    if (
      c === nameColCandidate ||
      leafNorm === 'NAMASISWA' ||
      leafNorm === 'NAMA' ||
      leafNorm === 'NAMAPESERTADIDIK'
    ) {
      colMap[c] = { kind: 'NAME' };
      continue;
    }
    if (c === nisnColCandidate || leafNorm === 'NISN') {
      colMap[c] = { kind: 'NISN' };
      continue;
    }
    if (c === nisColCandidate || leafNorm === 'NIS' || leafNorm === 'NIPD') {
      colMap[c] = { kind: 'NIS' };
      continue;
    }

    // Explicitly ignore GKS column silently (user instruction: "GKS tidak usah di Baca")
    if (leafNorm === 'GKS' || leafNorm === 'MUATANLOKALGKS') {
      colMap[c] = { kind: 'IGNORED' };
      continue;
    }

    // Attendance columns (exact subheader OR under Ketidakhadiran banner)
    if (leafNorm === 'SAKIT' || (isInAttendanceBanner(c) && leafNorm === 'S')) {
      assignedAttFields.add('sakit');
      colMap[c] = { kind: 'ATT', field: 'sakit' };
      continue;
    }
    if (leafNorm === 'IZIN' || leafNorm === 'IJIN' || (isInAttendanceBanner(c) && leafNorm === 'I')) {
      assignedAttFields.add('izin');
      colMap[c] = { kind: 'ATT', field: 'izin' };
      continue;
    }
    if (
      leafNorm === 'ALPA' ||
      leafNorm === 'ALPHA' ||
      leafNorm === 'TANPAKETERANGAN' ||
      (isInAttendanceBanner(c) && leafNorm === 'A')
    ) {
      assignedAttFields.add('alpa');
      colMap[c] = { kind: 'ATT', field: 'alpa' };
      continue;
    }
    if (leafNorm === 'S' && !assignedAttFields.has('sakit') && !contextNorm.includes('MATAPELAJARAN')) {
      assignedAttFields.add('sakit');
      colMap[c] = { kind: 'ATT', field: 'sakit' };
      continue;
    }
    if (leafNorm === 'I' && !assignedAttFields.has('izin') && !contextNorm.includes('MATAPELAJARAN')) {
      assignedAttFields.add('izin');
      colMap[c] = { kind: 'ATT', field: 'izin' };
      continue;
    }
    if (leafNorm === 'A' && !assignedAttFields.has('alpa') && !contextNorm.includes('MATAPELAJARAN')) {
      assignedAttFields.add('alpa');
      colMap[c] = { kind: 'ATT', field: 'alpa' };
      continue;
    }

    // Ekskul columns (under Ekstra Kurikuler banner OR matching ekskul alias)
    const inEkskul = isInEkskulBanner(c);
    if (inEkskul) hasEkskulBanner = true;
    let ekskulMatch = ekskulAliasList.find(
      (ea) => !assignedEkskulKeys.has(ea.item.key) && ea.aliases.includes(leafNorm)
    );
    // Fuzzy substring fallback when inside Ekstra Kurikuler banner (handles wrapped/typo headers)
    if (!ekskulMatch && inEkskul) {
      ekskulMatch = ekskulAliasList.find((ea) => {
        if (assignedEkskulKeys.has(ea.item.key)) return false;
        const k = stripForMatch(ea.item.label);
        if (k.includes('PENCAK') && (leafNorm.includes('PENCAK') || leafNorm.includes('SILAT'))) return true;
        if (k.includes('BADMINTON') && (leafNorm.includes('BADMINT') || leafNorm.includes('BULUTANGK'))) return true;
        if ((k.includes('VOLLY') || k.includes('VOLI')) && (leafNorm.includes('VOLL') || leafNorm.includes('VOLI') || leafNorm.includes('VOLLEY'))) return true;
        if (k.includes('FUTSAL') && leafNorm.includes('FUTS')) return true;
        if (k.includes('PRAMUKA') && leafNorm.includes('PRAM')) return true;
        if (k.length >= 4 && leafNorm.length >= 4 && (leafNorm.includes(k) || k.includes(leafNorm))) return true;
        return false;
      });
    }
    if (ekskulMatch && (inEkskul || !contextNorm.includes('MATAPELAJARAN'))) {
      assignedEkskulKeys.add(ekskulMatch.item.key);
      const colItem: LegerEkskulConfigItem = {
        key: ekskulMatch.item.key,
        label: ekskulMatch.item.label,
        enabled: true,
      };
      detectedEkskulColumns.push(colItem);
      if (!configuredKeySet.has(ekskulMatch.item.key.toUpperCase())) {
        newEkskulColumns.push(colItem);
      }
      colMap[c] = {
        kind: 'EKSKUL',
        key: ekskulMatch.item.key,
        label: ekskulMatch.item.label,
      };
      continue;
    }

    // Dynamic NEW extracurricular column under the Ekstra Kurikuler banner!
    if (
      inEkskul &&
      rawLeaf &&
      !/^(EKSTRAKURIKULER|EKSTRA|EXKUL|EXTRACURRICULAR|RATARATA|RATA|JUMLAH|TOTAL|KET|KETERANGAN|RANK|PERINGKAT)$/i.test(
        leafNorm
      )
    ) {
      const cleanLabel = cleanDynamicEkskulLabel(rawLeaf);
      if (cleanLabel) {
        const dynamicKey = makeDynamicEkskulKey(cleanLabel, takenEkskulKeys);
        assignedEkskulKeys.add(dynamicKey);
        const colItem: LegerEkskulConfigItem = {
          key: dynamicKey,
          label: cleanLabel,
          enabled: true,
        };
        detectedEkskulColumns.push(colItem);
        newEkskulColumns.push(colItem);
        colMap[c] = {
          kind: 'EKSKUL',
          key: dynamicKey,
          label: cleanLabel,
        };
        continue;
      }
    }

    // Subject columns (handles duplicate 'BI' code in left-to-right order!)
    let subjMatch = subjectAliasList.find(
      (sa) => !assignedSubjectKeys.has(sa.item.key) && sa.aliases.includes(leafNorm)
    );
    if (!subjMatch) {
      subjMatch = subjectAliasList.find(
        (sa) => !assignedSubjectKeys.has(sa.item.key) && sa.codeNorm === leafNorm
      );
    }
    if (subjMatch) {
      assignedSubjectKeys.add(subjMatch.item.key);
      colMap[c] = {
        kind: 'SUBJECT',
        key: subjMatch.item.key,
        label: subjMatch.item.label,
      };
      continue;
    }

    if (rawLeaf && !/^(MATAPELAJARAN|KETIDAKHADIRAN|EKSTRAKURIKULER)$/i.test(leafNorm)) {
      unmappedColumns.push(rawLeaf.replace(/[\r\n]+/g, ' '));
      colMap[c] = { kind: 'UNKNOWN', raw: rawLeaf };
    }
  }

  // Fallback positional pass for Ketidakhadiran banner if subheaders were hidden/merged awkwardly
  if (assignedAttFields.size < 3) {
    const attBannerCols: number[] = [];
    for (let c = 0; c < maxCols; c++) {
      if (isInAttendanceBanner(c) && (colMap[c].kind === 'UNKNOWN' || colMap[c].kind === 'ATT')) {
        attBannerCols.push(c);
      }
    }
    if (attBannerCols.length === 3) {
      const order: Array<'sakit' | 'izin' | 'alpa'> = ['sakit', 'izin', 'alpa'];
      attBannerCols.forEach((colIdx, i) => {
        if (colMap[colIdx].kind === 'UNKNOWN' && !assignedAttFields.has(order[i])) {
          colMap[colIdx] = { kind: 'ATT', field: order[i] };
          assignedAttFields.add(order[i]);
        }
      });
    }
  }

  const mappedSubjectCount = colMap.filter((x) => x.kind === 'SUBJECT').length;
  if (mappedSubjectCount === 0) {
    warnings.push(
      'Tidak ada kolom mata pelajaran yang cocok dengan pengaturan leger. Periksa nama header atau atur pemetaan mata pelajaran.'
    );
  }
  if (unmappedColumns.length > 0) {
    warnings.push(`Kolom tidak dikenali dan diabaikan: ${unmappedColumns.join(', ')}.`);
  }

  // 5. Parse student rows
  const rows: ParsedLegerRowRaw[] = [];
  for (let r = dataStartRow; r < grid.length; r++) {
    const line = grid[r];
    let no = '';
    let namaSiswa = '';
    let nisn = '';
    let nis = '';
    const rawScores: Record<string, string> = {};
    const rawAttendance = { sakit: '', izin: '', alpa: '' };
    const rawEkskuls: Record<string, string> = {};

    for (let c = 0; c < colMap.length; c++) {
      const role = colMap[c];
      const cellVal = (line[c] ?? '').trim();
      switch (role.kind) {
        case 'NO':
          no = cellVal;
          break;
        case 'NAME':
          namaSiswa = cellVal;
          break;
        case 'NISN':
          nisn = formatSafeIdString(cellVal);
          break;
        case 'NIS':
          nis = formatSafeIdString(cellVal);
          break;
        case 'SUBJECT':
          rawScores[role.key] = cellVal;
          break;
        case 'ATT':
          rawAttendance[role.field] = cellVal;
          break;
        case 'EKSKUL':
          rawEkskuls[role.key] = cellVal;
          break;
        default:
          break;
      }
    }

    // Stop or skip completely blank rows (or footer signature rows without NISN/NIS/scores)
    const hasAnyScore = Object.values(rawScores).some((v) => v !== '');
    const hasAnyAtt =
      rawAttendance.sakit !== '' ||
      rawAttendance.izin !== '' ||
      rawAttendance.alpa !== '';
    const hasAnyEkskul = Object.values(rawEkskuls).some((v) => v !== '');
    if (!namaSiswa && !nisn && !nis && !hasAnyScore && !hasAnyAtt && !hasAnyEkskul) {
      continue;
    }
    // Skip trailing template rows that only contain row number (1..35) with empty name & ids
    if (!namaSiswa && !nisn && !nis && !hasAnyScore && !hasAnyAtt && !hasAnyEkskul) {
      continue;
    }
    // Skip summary/footer/legend lines (e.g. "Jumlah", "Mengetahui", "PAIDBP : Pendidikan Agama...", "GKS : Guru Kelas SD/MI/SLB")
    if (!nisn && !nis && !hasAnyScore && !hasAnyAtt && !hasAnyEkskul && isLegerLegendRowText(namaSiswa)) {
      continue;
    }

    rows.push({
      rowIndex: rows.length + 1,
      excelRowNumber: r + 1,
      no,
      namaSiswa,
      nisn,
      nis,
      rawScores,
      rawAttendance,
      rawEkskuls,
    });
  }

  if (newEkskulColumns.length > 0) {
    warnings.push(
      `Terdeteksi jenis ekstrakurikuler baru di file: ${newEkskulColumns
        .map((e) => e.label)
        .join(', ')}. Jenis ini akan otomatis disimpan & disesuaikan ke seluruh menu saat import diproses.`
    );
  }
  if (hasEkskulBanner && detectedEkskulColumns.length > 0) {
    const missingFromFile = enabledEkskuls.filter(
      (cfg) => !detectedEkskulColumns.some((d) => d.key.toUpperCase() === cfg.key.toUpperCase())
    );
    if (missingFromFile.length > 0) {
      warnings.push(
        `Kolom ekstrakurikuler tidak ada di file ini (dilewati, nilai lama tidak berubah): ${missingFromFile
          .map((e) => e.label)
          .join(', ')}.`
      );
    }
  }

  return {
    sheetName,
    detectedTitle,
    detectedSchool,
    detectedRombel,
    detectedAcademicYear,
    detectedSemester,
    headerRowCount,
    unmappedColumns,
    detectedEkskulColumns,
    newEkskulColumns,
    hasEkskulBanner,
    rows,
    warnings,
  };
}

// =========================================================================
// 4. MATCHER & VALIDATOR
// =========================================================================

export function validateAndMatchLegerRows(params: {
  parsedRows: Array<{
    rowIndex: number;
    excelRowNumber: number;
    no?: string;
    namaSiswa: string;
    nisn: string;
    nis: string;
    rawScores: Record<string, string>;
    rawAttendance: { sakit: string; izin: string; alpa: string };
    rawEkskuls: Record<string, string>;
  }>;
  students: StudentRecord[];
  existingRaporEntries: StudentRaporRecord[];
  targetAcademicYear: string;
  targetSemester: SchoolSemester;
  targetRombel: string;
  config?: LegerConfig;
  ekskulColumns?: LegerEkskulConfigItem[];
}): { rows: RaporImportPreviewRow[]; summary: RaporImportPreviewSummary } {
  const config = params.config || DEFAULT_LEGER_CONFIG;
  const enabledSubjects = config.subjects.filter((s) => s.enabled);
  const enabledEkskuls =
    Array.isArray(params.ekskulColumns) && params.ekskulColumns.length > 0
      ? params.ekskulColumns
      : config.extracurriculars.filter((e) => e.enabled);
  const targetRombelNorm = normalizeRombel(params.targetRombel);

  // Build active student lookup maps
  const byNisnExact = new Map<string, StudentRecord>();
  const byNisnPadded = new Map<string, StudentRecord>();
  const byNipdExact = new Map<string, StudentRecord>();
  const byNameNorm = new Map<string, StudentRecord[]>();

  for (const s of params.students) {
    const nisnClean = formatSafeIdString(s.nisn);
    const nipdClean = formatSafeIdString(s.nipd);
    if (nisnClean) {
      byNisnExact.set(nisnClean, s);
      if (/^\d{8,10}$/.test(nisnClean)) {
        byNisnPadded.set(nisnClean.padStart(10, '0'), s);
      }
    }
    if (nipdClean) {
      byNipdExact.set(nipdClean, s);
    }
    const nameKey = normalizeName(s.nama);
    if (nameKey) {
      const list = byNameNorm.get(nameKey) || [];
      list.push(s);
      byNameNorm.set(nameKey, list);
    }
  }

  const existingByStudentId = new Map<string, StudentRaporRecord>();
  for (const r of params.existingRaporEntries) {
    if (r.academicYear === params.targetAcademicYear && r.semester === params.targetSemester) {
      existingByStudentId.set(r.studentId, r);
    }
  }

  const seenStudentIds = new Map<string, number>();
  const seenFallbackKeys = new Map<string, number>();

  let matchedCount = 0;
  let unmatchedCount = 0;
  let validCount = 0;
  let warningCount = 0;
  let errorCount = 0;
  let duplicateInFileCount = 0;
  let existingInDbCount = 0;
  let totalScoresToImport = 0;

  const previewRows: RaporImportPreviewRow[] = params.parsedRows.map((raw) => {
    const issues: RaporImportCellIssue[] = [];
    const nisnClean = formatSafeIdString(raw.nisn);
    const nisClean = formatSafeIdString(raw.nis);
    const namaClean = String(raw.namaSiswa || '').trim();

    if (!namaClean) {
      issues.push({
        field: 'namaSiswa',
        severity: 'ERROR',
        message: 'Nama siswa kosong.',
      });
    }

    // Match student by NISN exact -> NISN padded (leading zero recovered) -> NIS (NIPD) -> exact normalized name fallback
    let matched: StudentRecord | null = null;
    let matchMethod: RaporImportPreviewRow['matchMethod'] = 'NONE';
    let suggestedStudentName: string | null = null;
    let suggestedStudentRombel: string | null = null;
    let ambiguousNameCount = 0;

    if (nisnClean) {
      const exact = byNisnExact.get(nisnClean);
      if (exact) {
        matched = exact;
        matchMethod = 'NISN';
      } else if (/^\d{8,9}$/.test(nisnClean)) {
        const padded = nisnClean.padStart(10, '0');
        const byPad = byNisnPadded.get(padded);
        if (byPad) {
          matched = byPad;
          matchMethod = 'NISN_PADDED';
          issues.push({
            field: 'nisn',
            severity: 'WARNING',
            message: `Angka nol di depan NISN hilang di Excel ("${nisnClean}"), dicocokkan ke "${byPad.nisn}".`,
          });
        }
      }
    }

    if (!matched && nisClean) {
      const byNis = byNipdExact.get(nisClean);
      if (byNis) {
        matched = byNis;
        matchMethod = 'NIS';
        if (nisnClean && byNis.nisn && byNis.nisn !== nisnClean) {
          issues.push({
            field: 'nisn',
            severity: 'WARNING',
            message: `Dicocokkan via NIS/NIPD (${nisClean}), tetapi NISN file (${nisnClean}) berbeda dengan database (${byNis.nisn}).`,
          });
        }
      }
    }

    // Fallback: exact normalized name sync with DB when NISN/NIS doesn't match or is blank
    if (!matched && namaClean) {
      const exactNames = byNameNorm.get(normalizeName(namaClean)) || [];
      if (exactNames.length === 1) {
        matched = exactNames[0];
        matchMethod = 'NAME';
        issues.push({
          field: 'namaSiswa',
          severity: 'WARNING',
          message: `Disinkronkan lewat nama ke "${matched.nama}" (${matched.rombelSaatIni || '-'}). Cek kembali NISN/NIS di file (DB: ${matched.nisn || '-'} / ${matched.nipd || '-'}).`,
        });
      } else if (exactNames.length > 1) {
        const byRombel = targetRombelNorm
          ? exactNames.filter((s) => normalizeRombel(s.rombelSaatIni) === targetRombelNorm)
          : exactNames;
        if (byRombel.length === 1) {
          matched = byRombel[0];
          matchMethod = 'NAME';
          issues.push({
            field: 'namaSiswa',
            severity: 'WARNING',
            message: `Disinkronkan lewat nama & kelas ke "${matched.nama}" (${matched.rombelSaatIni}). Pastikan NISN/NIS di file sesuai database.`,
          });
        } else {
          ambiguousNameCount = exactNames.length;
        }
      }
    }

    if (!matched) {
      unmatchedCount++;
      // Try finding closest student name hint in DB for operator guidance
      if (namaClean) {
        let bestScore = 0;
        let bestStudent: StudentRecord | null = null;
        for (const s of params.students) {
          const sim = nameSimilarity(namaClean, s.nama);
          if (sim > bestScore) {
            bestScore = sim;
            bestStudent = s;
          }
        }
        if (bestStudent && bestScore >= 0.55) {
          suggestedStudentName = bestStudent.nama;
          suggestedStudentRombel = bestStudent.rombelSaatIni || null;
        }
      }
      if (ambiguousNameCount > 1) {
        issues.push({
          field: 'student',
          severity: 'ERROR',
          message: `Nama "${namaClean}" ditemukan ganda (${ambiguousNameCount} siswa) di database. Lengkapi NISN/NIS agar tidak salah orang.`,
        });
      } else {
        const hint = suggestedStudentName
          ? ` Mungkin maksud Anda: "${suggestedStudentName}" (${suggestedStudentRombel || '-'})?`
          : '';
        issues.push({
          field: 'student',
          severity: 'ERROR',
          message: `Nama anak "${namaClean || '-'}" tidak ada di database siswa (NISN: ${nisnClean || '-'}, NIS: ${nisClean || '-'}). Ditandai INVALID.${hint}`,
        });
      }
    } else {
      matchedCount++;
      // Strict name synchronization check when matched by NISN/NIS
      if (namaClean && matchMethod !== 'NAME') {
        const fileNorm = normalizeName(namaClean);
        const dbNorm = normalizeName(matched.nama);
        if (fileNorm !== dbNorm) {
          const sim = nameSimilarity(namaClean, matched.nama);
          if (sim < 0.7) {
            issues.push({
              field: 'namaSiswa',
              severity: 'ERROR',
              message: `Nama tidak cocok dengan database! Di file: "${namaClean}", pemilik NISN/NIS di DB: "${matched.nama}". Periksa kembali sebelum import.`,
            });
          } else {
            issues.push({
              field: 'namaSiswa',
              severity: 'WARNING',
              message: `Perbedaan ejaan nama: di file "${namaClean}", di database "${matched.nama}". Akan disinkronkan ke nama database.`,
            });
          }
        }
      }
      // Class check (only warn if targetRombel was explicitly selected)
      if (
        targetRombelNorm &&
        normalizeRombel(matched.rombelSaatIni) !== targetRombelNorm
      ) {
        issues.push({
          field: 'rombel',
          severity: 'WARNING',
          message: `Kelas siswa di database (${matched.rombelSaatIni}) berbeda dengan kelas terpilih (${params.targetRombel}).`,
        });
      }
    }

    // Duplicate detection within file
    let duplicateInFile = false;
    if (matched) {
      const prevRow = seenStudentIds.get(matched.id);
      if (prevRow !== undefined) {
        duplicateInFile = true;
        duplicateInFileCount++;
        issues.push({
          field: 'student',
          severity: 'ERROR',
          message: `Data siswa ganda dalam file (duplikat dengan baris ke-${prevRow}).`,
        });
      } else {
        seenStudentIds.set(matched.id, raw.excelRowNumber);
      }
    } else {
      const fallbackKey = nisnClean ? `nisn:${nisnClean}` : nisClean ? `nis:${nisClean}` : '';
      if (fallbackKey) {
        const prevRow = seenFallbackKeys.get(fallbackKey);
        if (prevRow !== undefined) {
          duplicateInFile = true;
          duplicateInFileCount++;
          issues.push({
            field: 'student',
            severity: 'ERROR',
            message: `Nomor identitas ganda dalam file (duplikat dengan baris ke-${prevRow}).`,
          });
        } else {
          seenFallbackKeys.set(fallbackKey, raw.excelRowNumber);
        }
      }
    }

    // Existing saved rapor check
    const existingInDb = Boolean(matched && existingByStudentId.has(matched.id));
    if (existingInDb) {
      existingInDbCount++;
      issues.push({
        field: 'existing',
        severity: 'WARNING',
        message: `Nilai rapor sudah tersimpan untuk ${params.targetAcademicYear} ${params.targetSemester}.`,
      });
    }

    // Validate subject scores
    const scores: Record<string, number | null> = {};
    const rawScoresOut: Record<string, string> = {};
    let rowScoreCount = 0;

    for (const subj of enabledSubjects) {
      const rawVal = String(raw.rawScores?.[subj.key] ?? '');
      rawScoresOut[subj.key] = rawVal;
      const parsed = parseNumericScore(rawVal);
      if (parsed.invalid) {
        scores[subj.key] = null;
        issues.push({
          field: `score:${subj.key}`,
          severity: 'ERROR',
          message: `${subj.code} (${subj.label}): ${parsed.message}`,
        });
      } else if (parsed.value !== null) {
        if (parsed.value < config.minScore || parsed.value > config.maxScore) {
          scores[subj.key] = parsed.value;
          issues.push({
            field: `score:${subj.key}`,
            severity: 'ERROR',
            message: `${subj.code} (${subj.label}): Nilai ${parsed.value} di luar rentang (${config.minScore}–${config.maxScore}).`,
          });
        } else {
          scores[subj.key] = parsed.value;
          rowScoreCount++;
        }
      } else {
        // Intentionally blank -> remain null
        scores[subj.key] = null;
      }
    }

    // Validate attendance (Sakit, Izin, Alpa)
    const attendance: RaporAttendanceSnapshot = { sakit: null, izin: null, alpa: null };
    const rawAttOut = {
      sakit: String(raw.rawAttendance?.sakit ?? ''),
      izin: String(raw.rawAttendance?.izin ?? ''),
      alpa: String(raw.rawAttendance?.alpa ?? ''),
    };
    (['sakit', 'izin', 'alpa'] as const).forEach((field) => {
      const parsed = parseAttendanceInt(rawAttOut[field]);
      if (parsed.invalid) {
        issues.push({
          field: `att:${field}`,
          severity: 'ERROR',
          message: `Ketidakhadiran ${field}: ${parsed.message}`,
        });
      } else {
        attendance[field] = parsed.value;
      }
    });

    // Validate ekskul predicates
    const extracurriculars: Record<string, string> = {};
    for (const eks of enabledEkskuls) {
      const rawVal = String(raw.rawEkskuls?.[eks.key] ?? '');
      const parsed = normalizeEkskulPredicate(rawVal);
      extracurriculars[eks.key] = parsed.value;
      if (parsed.invalid) {
        issues.push({
          field: `ekskul:${eks.key}`,
          severity: 'ERROR',
          message: `Ekskul ${eks.label}: ${parsed.message}`,
        });
      }
    }

    // Determine row status
    const hasError = issues.some((i) => i.severity === 'ERROR');
    const hasWarning = issues.some((i) => i.severity === 'WARNING');
    const status = hasError ? 'ERROR' : hasWarning ? 'WARNING' : 'VALID';

    if (status === 'ERROR') errorCount++;
    else if (status === 'WARNING') warningCount++;
    else validCount++;

    if (!hasError && matched) {
      totalScoresToImport += rowScoreCount;
    }

    return {
      rowIndex: raw.rowIndex,
      excelRowNumber: raw.excelRowNumber,
      no: raw.no || String(raw.rowIndex),
      namaSiswa: namaClean,
      nisn: nisnClean,
      nis: nisClean,
      scores,
      rawScores: rawScoresOut,
      attendance,
      rawAttendance: rawAttOut,
      extracurriculars,
      matchedStudentId: matched?.id || null,
      matchedStudentName: matched?.nama || null,
      matchedStudentNisn: matched?.nisn || null,
      matchedStudentNipd: matched?.nipd || null,
      matchedStudentRombel: matched?.rombelSaatIni || null,
      matchMethod,
      suggestedStudentName,
      suggestedStudentRombel,
      duplicateInFile,
      existingInDb,
      status,
      issues,
    };
  });

  return {
    rows: previewRows,
    summary: {
      totalRows: previewRows.length,
      matchedCount,
      unmatchedCount,
      validCount,
      warningCount,
      errorCount,
      duplicateInFileCount,
      existingInDbCount,
      totalScoresToImport,
    },
  };
}

// =========================================================================
// 5. LEGER EXPORT BUILDER (Single class OR Semua Kelas multi-sheet Excel)
// =========================================================================

export async function buildLegerExportWorkbook(params: {
  schoolName: string;
  academicYear: string;
  semester: SchoolSemester;
  rombelLabel: string;
  config?: LegerConfig;
  groups: Array<{
    rombel: string;
    rows: Array<{
      studentName: string;
      nisn: string;
      nipd: string;
      rombel: string;
      rapor: StudentRaporRecord | null;
      attendanceSummary: { sakit: number; izin: number; alpa: number };
    }>;
  }>;
}): Promise<Buffer> {
  const config = params.config || DEFAULT_LEGER_CONFIG;
  const enabledSubjects = config.subjects.filter((s) => s.enabled);
  const enabledEkskulsMap = new Map<string, LegerEkskulConfigItem>();
  for (const e of config.extracurriculars.filter((x) => x.enabled)) {
    enabledEkskulsMap.set(e.key.toUpperCase(), e);
  }
  for (const g of params.groups) {
    for (const row of g.rows) {
      for (const ex of row.rapor?.extracurricularScores || []) {
        if (!ex.predicate || !String(ex.predicate).trim()) continue;
        const k = (ex.key || ex.name || '').trim().toUpperCase();
        if (!k || enabledEkskulsMap.has(k)) continue;
        const existsByLabel = Array.from(enabledEkskulsMap.values()).some(
          (item) => item.label.trim().toLowerCase() === (ex.name || ex.key || '').trim().toLowerCase()
        );
        if (!existsByLabel) {
          enabledEkskulsMap.set(k, {
            key: ex.key || k,
            label: ex.name || ex.key || k,
            enabled: true,
          });
        }
      }
    }
  }
  const enabledEkskuls = Array.from(enabledEkskulsMap.values());
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Administrasi Sekolah';
  wb.created = new Date();

  const headerBlueFill: ExcelJS.FillPattern = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F81BD' },
  };
  const headerDarkBlueFill: ExcelJS.FillPattern = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF3B6EB5' },
  };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF1E293B' } },
    left: { style: 'thin', color: { argb: 'FF1E293B' } },
    bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
    right: { style: 'thin', color: { argb: 'FF1E293B' } },
  };
  const headerFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 10,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };

  const groupsToWrite =
    params.groups.length > 0
      ? params.groups
      : [{ rombel: params.rombelLabel || 'Semua Kelas', rows: [] }];

  const usedSheetNames = new Set<string>();
  const makeSafeSheetName = (raw: string): string => {
    const cleaned = (raw || 'Leger')
      .replace(/[\\/*?:[\]]/g, ' ')
      .trim()
      .slice(0, 28) || 'Leger';
    let candidate = cleaned;
    let i = 2;
    while (usedSheetNames.has(candidate.toLowerCase())) {
      candidate = `${cleaned.slice(0, 25)}_${i++}`;
    }
    usedSheetNames.add(candidate.toLowerCase());
    return candidate;
  };

  const writeSheet = (
    sheetTitle: string,
    rombelText: string,
    rows: typeof groupsToWrite[number]['rows'],
    showClassCol: boolean
  ) => {
    const ws = wb.addWorksheet(makeSafeSheetName(sheetTitle), {
      views: [{ state: 'frozen', xSplit: showClassCol ? 3 : 2, ySplit: 6 }],
    });

    const idColCount = showClassCol ? 5 : 4;
    const subjStart = idColCount + 1;
    const subjEnd = idColCount + enabledSubjects.length;
    const attStart = subjEnd + 1;
    const attEnd = attStart + 2;
    const eksStart = attEnd + 1;
    const eksEnd = eksStart + enabledEkskuls.length - 1;
    const avgCol = eksEnd + 1;
    const totalCols = avgCol;

    ws.mergeCells(1, 1, 1, totalCols);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = `LEGER NILAI RAPOR SISWA TAHUN PELAJARAN ${params.academicYear} ${params.semester.toUpperCase()}`;
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
    ws.getRow(1).height = 24;

    ws.mergeCells(2, 1, 2, 2);
    ws.getCell(2, 1).value = 'SEKOLAH';
    ws.mergeCells(2, 3, 2, Math.min(totalCols, 10));
    ws.getCell(2, 3).value = `: ${(params.schoolName || 'SD NEGERI').toUpperCase()}`;
    ws.getCell(2, 3).font = { bold: true };
    ws.getRow(2).height = 19;

    ws.mergeCells(3, 1, 3, 2);
    ws.getCell(3, 1).value = 'Kelas';
    ws.mergeCells(3, 3, 3, Math.min(totalCols, 10));
    ws.getCell(3, 3).value = `: ${rombelText}`;
    ws.getCell(3, 3).font = { bold: true };
    ws.getRow(3).height = 19;

    const applyHeaderStyle = (cell: ExcelJS.Cell, fill: ExcelJS.FillPattern) => {
      cell.fill = fill;
      cell.font = headerFont;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    };

    const idHeaders = showClassCol
      ? ['NO', 'KELAS', 'NAMA SISWA', 'NISN', 'NIS']
      : ['NO', 'NAMA SISWA', 'NISN', 'NIS'];
    idHeaders.forEach((h, i) => {
      ws.mergeCells(4, i + 1, 6, i + 1);
      const c = ws.getCell(4, i + 1);
      c.value = h;
      applyHeaderStyle(c, headerBlueFill);
    });

    if (enabledSubjects.length > 0) {
      ws.mergeCells(4, subjStart, 4, subjEnd);
      const b = ws.getCell(4, subjStart);
      b.value = 'MATA PELAJARAN';
      applyHeaderStyle(b, headerDarkBlueFill);
      enabledSubjects.forEach((s, i) => {
        ws.mergeCells(5, subjStart + i, 6, subjStart + i);
        const c = ws.getCell(5, subjStart + i);
        c.value = s.code;
        c.note = s.label;
        applyHeaderStyle(c, headerBlueFill);
      });
    }

    ws.mergeCells(4, attStart, 5, attEnd);
    const attB = ws.getCell(4, attStart);
    attB.value = 'Ketidakhadiran';
    applyHeaderStyle(attB, headerDarkBlueFill);
    ['Sakit', 'Izin', 'Alpa'].forEach((lbl, i) => {
      const c = ws.getCell(6, attStart + i);
      c.value = lbl;
      applyHeaderStyle(c, headerBlueFill);
    });

    if (enabledEkskuls.length > 0) {
      ws.mergeCells(4, eksStart, 4, eksEnd);
      const eksB = ws.getCell(4, eksStart);
      eksB.value = 'Ekstra Kurikuler';
      applyHeaderStyle(eksB, headerDarkBlueFill);
      enabledEkskuls.forEach((e, i) => {
        ws.mergeCells(5, eksStart + i, 6, eksStart + i);
        const c = ws.getCell(5, eksStart + i);
        c.value = e.label;
        applyHeaderStyle(c, headerBlueFill);
      });
    }

    ws.mergeCells(4, avgCol, 6, avgCol);
    const avgC = ws.getCell(4, avgCol);
    avgC.value = 'RATA-RATA';
    applyHeaderStyle(avgC, headerDarkBlueFill);

    for (let r = 4; r <= 6; r++) {
      for (let c = 1; c <= totalCols; c++) ws.getCell(r, c).border = thinBorder;
    }

    ws.getRow(4).height = 22;
    ws.getRow(5).height = 28;
    ws.getRow(6).height = 20;

    ws.getColumn(1).width = 5;
    if (showClassCol) {
      ws.getColumn(2).width = 10;
      ws.getColumn(3).width = 30;
      ws.getColumn(4).width = 14;
      ws.getColumn(5).width = 13;
      ws.getColumn(4).numFmt = '@';
      ws.getColumn(5).numFmt = '@';
    } else {
      ws.getColumn(2).width = 32;
      ws.getColumn(3).width = 14;
      ws.getColumn(4).width = 13;
      ws.getColumn(3).numFmt = '@';
      ws.getColumn(4).numFmt = '@';
    }
    for (let c = subjStart; c <= subjEnd; c++) ws.getColumn(c).width = 8.5;
    for (let c = attStart; c <= attEnd; c++) ws.getColumn(c).width = 7;
    for (let c = eksStart; c <= eksEnd; c++) ws.getColumn(c).width = 11;
    ws.getColumn(avgCol).width = 10.5;

    rows.forEach((row, idx) => {
      const r = 7 + idx;
      let col = 1;
      const setVal = (val: string | number | null, align: 'left' | 'center' = 'center', asText = false) => {
        const cell = ws.getCell(r, col++);
        cell.value = val;
        if (asText) cell.numFmt = '@';
        cell.alignment = { horizontal: align, vertical: 'middle' };
        cell.border = thinBorder;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      };

      setVal(idx + 1, 'center');
      if (showClassCol) setVal(row.rombel || '-', 'center');
      setVal(row.studentName, 'left');
      setVal(row.nisn || '', 'center', true);
      setVal(row.nipd || '', 'center', true);

      const vals: number[] = [];
      for (const s of enabledSubjects) {
        const sk = s.key.toUpperCase();
        const found = (row.rapor?.subjects || []).find((x) => {
          const xk = (x.subjectKey || '').toUpperCase();
          if (xk) return xk === sk || (sk === 'PJODK' && xk === 'PJOK');
          return x.subjectName.trim().toLowerCase() === s.label.trim().toLowerCase();
        });
        const sc = found?.finalScore ?? null;
        if (sc !== null && Number.isFinite(sc)) vals.push(sc);
        setVal(sc, 'center');
      }

      const snap = row.rapor?.attendanceSnapshot;
      setVal(snap?.sakit ?? row.attendanceSummary.sakit, 'center');
      setVal(snap?.izin ?? row.attendanceSummary.izin, 'center');
      setVal(snap?.alpa ?? row.attendanceSummary.alpa, 'center');

      for (const e of enabledEkskuls) {
        const found = (row.rapor?.extracurricularScores || []).find(
          (x) =>
            (x.key && x.key.toUpperCase() === e.key.toUpperCase()) ||
            x.name.trim().toLowerCase() === e.label.trim().toLowerCase()
        );
        setVal(found?.predicate || '', 'center');
      }

      const avg = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
      setVal(avg, 'center');
      ws.getRow(r).height = 19;
    });
  };

  if (groupsToWrite.length > 1) {
    const allRows = groupsToWrite.flatMap((g) => g.rows);
    writeSheet('Semua Kelas', 'SEMUA KELAS', allRows, true);
    for (const g of groupsToWrite) {
      writeSheet(`Kelas ${g.rombel || '-'}`, g.rombel || '-', g.rows, false);
    }
  } else {
    writeSheet(`Kelas ${groupsToWrite[0].rombel || 'Leger'}`, groupsToWrite[0].rombel || '-', groupsToWrite[0].rows, false);
  }

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}
