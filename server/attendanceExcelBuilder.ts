import ExcelJS from 'exceljs';
import type {
  AttendanceContextInfo,
  AttendanceKetColumnMode,
  AttendanceStatus,
  AttendanceStudentRow,
  ClassHomeroomAssignment,
  MonthlyAttendanceResponse,
  PeriodAttendanceRecapResponse,
} from '../src/types/attendance.ts';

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

function formatIndonesianDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '—';
  const year = m[1];
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  const day = m[3].padStart(2, '0');
  return `${day} ${monthName} ${year}`;
}

function formatIndonesianMonth(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec((monthIso || '').trim());
  if (!m) return monthIso || '—';
  const year = m[1];
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${monthName} ${year}`;
}

function formatCityTitleCase(value: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/(^|[\s./-])(\p{L})/gu, (_, sep: string, ch: string) => {
      return `${sep}${ch.toUpperCase()}`;
    });
}

function sanitizeExcelSheetName(raw: string, fallback = 'Absensi'): string {
  const cleaned = (raw || '')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || fallback).slice(0, 31);
}

function formatNisnNis(nisn: string, nipd: string): string {
  const a = (nisn || '').trim();
  const b = (nipd || '').trim();
  if (a && b) return `${a} / ${b}`;
  return a || b || '-';
}

function formatKetCellValue(
  row: AttendanceStudentRow,
  mode: AttendanceKetColumnMode
): string {
  if (mode === 'KOSONG') return '';
  const cleanNote = (row.note || '').trim();
  if (mode === 'NOTE_ONLY') {
    if (cleanNote) return cleanNote;
    if (row.status === 'S') return 'Sakit';
    if (row.status === 'I') return 'Izin';
    if (row.status === 'A') return 'Alpa';
    if (row.status === 'H') return 'Hadir';
    return '';
  }

  const labelMap: Record<Exclude<AttendanceStatus, ''>, string> = {
    H: 'Hadir',
    S: 'Sakit',
    I: 'Izin',
    A: 'Alpa',
  };
  if (!row.status) {
    return cleanNote;
  }
  const label = labelMap[row.status];
  return cleanNote ? `${label} (${cleanNote})` : label;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF1E293B' } },
  bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF1E293B' } },
};

const DAPODIK_HEADER_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFD9D9D9' },
};

function applyGridBorderToRange(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number
): void {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const cell = sheet.getCell(r, c);
      cell.border = {
        top: { style: r === startRow ? 'medium' : 'thin', color: { argb: 'FF0F172A' } },
        bottom: { style: r === endRow ? 'medium' : 'thin', color: { argb: 'FF0F172A' } },
        left: { style: c === startCol ? 'medium' : 'thin', color: { argb: 'FF0F172A' } },
        right: { style: c === endCol ? 'medium' : 'thin', color: { argb: 'FF0F172A' } },
      };
    }
  }
}

export function appendDapodikMonthlyWorksheet(
  workbook: ExcelJS.Workbook,
  sheetTitle: string,
  data: MonthlyAttendanceResponse,
  opts?: { includeRecapCols?: boolean }
): ExcelJS.Worksheet {
  const {
    context,
    targetType = 'CLASS',
    selectedRombel,
    month,
    waliKelas,
    ekskul,
    days,
    students,
    summary,
  } = data;
  const includeRecapCols = Boolean(opts?.includeRecapCols);
  const paperCode = context.paperSize === 'F4' ? 14 : 9;

  const sheet = workbook.addWorksheet(sanitizeExcelSheetName(sheetTitle), {
    pageSetup: {
      paperSize: paperCode as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.35,
        bottom: 0.35,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  const dayCount = days.length || 31;
  const recapColCount = includeRecapCols ? 6 : 0;
  const totalCols = 4 + dayCount + recapColCount;

  const columns: Array<{ key: string; width: number }> = [
    { key: 'urut', width: 7 },
    { key: 'nisn_nis', width: 24 },
    { key: 'nama', width: 38 },
    { key: 'lp', width: 5.5 },
  ];
  for (const d of days) {
    columns.push({ key: `d_${d.day}`, width: 3.5 });
  }
  if (includeRecapCols) {
    columns.push(
      { key: 'h', width: 4.5 },
      { key: 's', width: 4.5 },
      { key: 'i', width: 4.5 },
      { key: 'a', width: 4.5 },
      { key: 'belum', width: 6 },
      { key: 'pct', width: 7.5 }
    );
  }
  sheet.columns = columns;

  const isEkskul = targetType === 'EXTRACURRICULAR' || Boolean(ekskul);
  const semesterLabel = context.semester || 'Ganjil';
  const academicYearLabel = context.academicYear?.trim() || '2026/2027';
  const schoolNameUpper = (context.schoolName || 'SEKOLAH').trim().toUpperCase();
  const monthLabel = formatIndonesianMonth(month);

  // Row 1: DAFTAR HADIR SISWA / PESERTA EKSTRAKURIKULER
  sheet.mergeCells(1, 1, 1, totalCols);
  const r1 = sheet.getCell(1, 1);
  r1.value = isEkskul
    ? 'DAFTAR HADIR PESERTA EKSTRAKURIKULER'
    : 'DAFTAR HADIR SISWA';
  r1.font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 20;

  // Row 2: Nama Sekolah
  sheet.mergeCells(2, 1, 2, totalCols);
  const r2 = sheet.getCell(2, 1);
  r2.value = schoolNameUpper;
  r2.font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  // Row 3: Tahun Pelajaran
  sheet.mergeCells(3, 1, 3, totalCols);
  const r3 = sheet.getCell(3, 1);
  r3.value = `TAHUN PELAJARAN ${academicYearLabel}`;
  r3.font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(3).height = 19;

  // Row 4: Metadata bar (matches screenshot exactly)
  sheet.mergeCells(4, 1, 4, totalCols);
  const r4 = sheet.getCell(4, 1);
  if (isEkskul) {
    const ekskulName = ekskul?.name || selectedRombel || '-';
    const pembinaName = ekskul?.pembinaName?.trim() || waliKelas.teacherName?.trim() || '-';
    r4.value = `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${ekskulName} - Semester ${semesterLabel} - Pembina: ${pembinaName}`;
  } else {
    const leaderName = waliKelas.teacherName?.trim() || '-';
    r4.value = `Jenis Rombel: Kelas Utama - Nama Rombel: ${selectedRombel || '-'} - Semester ${semesterLabel} - Wali Kelas: ${leaderName}`;
  }
  r4.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  r4.alignment = { horizontal: 'left', vertical: 'middle' };
  sheet.getRow(4).height = 18;

  // Row 5: Spacer
  sheet.getRow(5).height = 8;

  // Rows 6-9: Exact 4-row Dapodik header structure
  sheet.getRow(6).height = 18;
  sheet.getRow(7).height = 18;
  sheet.getRow(8).height = 18;
  sheet.getRow(9).height = 18;

  // A6:B7 = NOMOR
  sheet.mergeCells(6, 1, 7, 2);
  const nomorCell = sheet.getCell(6, 1);
  nomorCell.value = 'NOMOR';
  nomorCell.font = { name: 'Times New Roman', size: 10.5, bold: true };
  nomorCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // A8:A9 = URUT
  sheet.mergeCells(8, 1, 9, 1);
  const urutCell = sheet.getCell(8, 1);
  urutCell.value = 'URUT';
  urutCell.font = { name: 'Times New Roman', size: 9.5, bold: true };
  urutCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // B8:B9 = NISN / NIS
  sheet.mergeCells(8, 2, 9, 2);
  const nisCell = sheet.getCell(8, 2);
  nisCell.value = 'NISN / NIS';
  nisCell.font = { name: 'Times New Roman', size: 9.5, bold: true };
  nisCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // C6:C9 = NAMA SISWA
  sheet.mergeCells(6, 3, 9, 3);
  const namaHdr = sheet.getCell(6, 3);
  namaHdr.value = 'NAMA SISWA';
  namaHdr.font = { name: 'Times New Roman', size: 10.5, bold: true };
  namaHdr.alignment = { horizontal: 'center', vertical: 'middle' };

  // D6:D9 = L/P
  sheet.mergeCells(6, 4, 9, 4);
  const lpHdr = sheet.getCell(6, 4);
  lpHdr.value = 'L/P';
  lpHdr.font = { name: 'Times New Roman', size: 10.5, bold: true };
  lpHdr.alignment = { horizontal: 'center', vertical: 'middle' };

  // E6:..7 = Bulan <Bulan> <Tahun>
  const firstDayCol = 5;
  const lastDayCol = 4 + days.length;
  if (days.length > 0) {
    sheet.mergeCells(6, firstDayCol, 7, lastDayCol);
    const monthHdr = sheet.getCell(6, firstDayCol);
    monthHdr.value = `Bulan ${monthLabel}`;
    monthHdr.font = { name: 'Times New Roman', size: 11, bold: true };
    monthHdr.alignment = { horizontal: 'center', vertical: 'middle' };

    sheet.mergeCells(8, firstDayCol, 8, lastDayCol);
    const tglHdr = sheet.getCell(8, firstDayCol);
    tglHdr.value = 'Tanggal';
    tglHdr.font = { name: 'Times New Roman', size: 10, bold: true };
    tglHdr.alignment = { horizontal: 'center', vertical: 'middle' };

    days.forEach((d, idx) => {
      const c = firstDayCol + idx;
      const dayCell = sheet.getCell(9, c);
      dayCell.value = d.day;
      dayCell.font = {
        name: 'Times New Roman',
        size: 9.5,
        bold: true,
        color: { argb: d.isHoliday ? 'FF9F1239' : 'FF0F172A' },
      };
      dayCell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  }

  // Optional Recap columns on right
  if (includeRecapCols) {
    const sumStartCol = lastDayCol + 1;
    sheet.mergeCells(6, sumStartCol, 7, totalCols);
    const rekapHdr = sheet.getCell(6, sumStartCol);
    rekapHdr.value = 'REKAPITULASI';
    rekapHdr.font = { name: 'Times New Roman', size: 9.5, bold: true };
    rekapHdr.alignment = { horizontal: 'center', vertical: 'middle' };

    const sumCols = ['H', 'S', 'I', 'A', 'Belum', '%'];
    sumCols.forEach((label, idx) => {
      const col = sumStartCol + idx;
      sheet.mergeCells(8, col, 9, col);
      const cell = sheet.getCell(8, col);
      cell.value = label;
      cell.font = { name: 'Times New Roman', size: 9, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  }

  // Apply uniform Dapodik #D9D9D9 fill & crisp border on rows 6..9
  for (let r = 6; r <= 9; r++) {
    for (let c = 1; c <= totalCols; c++) {
      const cell = sheet.getCell(r, c);
      cell.fill = DAPODIK_HEADER_FILL;
      cell.border = THIN_BORDER;
    }
  }
  applyGridBorderToRange(sheet, 6, 1, 9, totalCols);

  // Repeat header rows 1..9 on every printed page!
  sheet.pageSetup.printTitlesRow = '1:9';

  let rowIdx = 10;
  students.forEach((student, idx) => {
    const r = sheet.getRow(rowIdx);
    r.height = 19;

    const c1 = r.getCell(1);
    c1.value = student.noUrut || idx + 1;
    c1.font = { name: 'Times New Roman', size: 10 };
    c1.alignment = { horizontal: 'center', vertical: 'middle' };

    const c2 = r.getCell(2);
    c2.value = formatNisnNis(student.nisn, student.nipd);
    c2.numFmt = '@';
    c2.font = { name: 'Times New Roman', size: 9.5 };
    c2.alignment = { horizontal: 'center', vertical: 'middle' };

    const c3 = r.getCell(3);
    c3.value = student.nama || '';
    c3.font = { name: 'Times New Roman', size: 10 };
    c3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const c4 = r.getCell(4);
    c4.value = (student.jk || '').trim().toUpperCase();
    c4.font = { name: 'Times New Roman', size: 10 };
    c4.alignment = { horizontal: 'center', vertical: 'middle' };

    days.forEach((d, dIdx) => {
      const col = firstDayCol + dIdx;
      const cell = r.getCell(col);
      // NEVER coerce empty status to 'H'
      const st = student.statuses[d.date] ?? '';
      cell.value = st === 'LIBUR' ? '-' : st;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.font = {
        name: 'Times New Roman',
        size: 9.5,
        bold: st === 'S' || st === 'I' || st === 'A',
        color: {
          argb:
            st === 'S'
              ? 'FF92400E'
              : st === 'I'
                ? 'FF1E40AF'
                : st === 'A'
                  ? 'FF9F1239'
                  : st === 'H'
                    ? 'FF065F46'
                    : st === 'LIBUR'
                      ? 'FF94A3B8'
                      : 'FF0F172A',
        },
      };
      if (st === 'S') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      } else if (st === 'I') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      } else if (st === 'A') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      } else if (st === 'LIBUR' || d.isHoliday) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      }
    });

    if (includeRecapCols) {
      const sumStartCol = lastDayCol + 1;
      const recapVals = [
        student.totals.hadir,
        student.totals.sakit,
        student.totals.izin,
        student.totals.alpa,
        student.totals.belum,
        `${student.totals.percentage ?? 0}%`,
      ];
      recapVals.forEach((val, rIdx) => {
        const cell = r.getCell(sumStartCol + rIdx);
        cell.value = val;
        cell.font = { name: 'Times New Roman', size: 9.5, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });
    }

    for (let c = 1; c <= totalCols; c++) {
      r.getCell(c).border = THIN_BORDER;
    }

    rowIdx++;
  });

  if (students.length === 0) {
    sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const emptyCell = sheet.getCell(rowIdx, 1);
    emptyCell.value = 'Belum ada peserta/siswa terdaftar.';
    emptyCell.font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(rowIdx).height = 24;
    for (let c = 1; c <= totalCols; c++) {
      sheet.getCell(rowIdx, c).border = THIN_BORDER;
    }
    rowIdx++;
  }

  // Footer Summary + Signatures
  sheet.getRow(rowIdx).height = 10;
  rowIdx++;

  const cityFormatted = formatCityTitleCase(context.city || 'Bekasi');
  const lastDayIso =
    days.length > 0 ? days[days.length - 1].date : `${month}-01`;
  const footerDateLabel = formatIndonesianDate(lastDayIso);
  const footerRow = rowIdx;

  const leaderTitle = isEkskul
    ? `Pembina ${ekskul?.name || ''}`.trim()
    : `Wali Kelas ${selectedRombel || ''}`.trim();
  const leaderName = isEkskul
    ? ekskul?.pembinaName?.trim() || waliKelas.teacherName?.trim() || '........................................'
    : waliKelas.teacherName?.trim() || '........................................';
  const leaderNip = isEkskul
    ? ekskul?.pembinaNip?.trim() || waliKelas.teacherNip?.trim() || '-'
    : waliKelas.teacherNip?.trim() || '-';

  sheet.mergeCells(footerRow, 1, footerRow, 3);
  sheet.getCell(footerRow, 1).value = `Jumlah: L = ${summary.male} | P = ${summary.female} | Total = ${summary.totalStudents} siswa`;
  sheet.getCell(footerRow, 1).font = { name: 'Times New Roman', size: 10, bold: true };

  sheet.mergeCells(footerRow + 1, 1, footerRow + 1, 3);
  sheet.getCell(footerRow + 1, 1).value = `Tercatat: H=${summary.totalHadir}, S=${summary.totalSakit}, I=${summary.totalIzin}, A=${summary.totalAlpa}, Belum diisi=${summary.totalBelum}`;
  sheet.getCell(footerRow + 1, 1).font = { name: 'Times New Roman', size: 9.5 };

  sheet.mergeCells(footerRow + 2, 1, footerRow + 2, 3);
  sheet.getCell(footerRow + 2, 1).value = 'Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alpa, Kosong = Belum diisi, - = Hari Libur';
  sheet.getCell(footerRow + 2, 1).font = { name: 'Times New Roman', size: 9, italic: true, color: { argb: 'FF475569' } };

  // Kepala Sekolah on Center-Left (around cols 5..14) if enough cols, and Wali Kelas / Pembina on Right
  const midStart = Math.min(8, Math.max(5, Math.floor(totalCols * 0.35)));
  const midEnd = Math.min(totalCols - 10, midStart + 9);
  const rightStart = Math.max(midEnd + 2, totalCols - 9);

  if (midEnd > midStart) {
    sheet.mergeCells(footerRow, midStart, footerRow, midEnd);
    sheet.getCell(footerRow, midStart).value = 'Mengetahui,';
    sheet.getCell(footerRow, midStart).font = { name: 'Times New Roman', size: 10 };

    sheet.mergeCells(footerRow + 1, midStart, footerRow + 1, midEnd);
    sheet.getCell(footerRow + 1, midStart).value =
      context.principalPosition?.trim() || 'Kepala Sekolah';
    sheet.getCell(footerRow + 1, midStart).font = { name: 'Times New Roman', size: 10 };

    sheet.mergeCells(footerRow + 5, midStart, footerRow + 5, midEnd);
    sheet.getCell(footerRow + 5, midStart).value =
      context.principalName?.trim() || '........................................';
    sheet.getCell(footerRow + 5, midStart).font = {
      name: 'Times New Roman',
      size: 10,
      bold: true,
      underline: true,
    };

    sheet.mergeCells(footerRow + 6, midStart, footerRow + 6, midEnd);
    sheet.getCell(footerRow + 6, midStart).value = `NIP. ${
      context.principalNip?.trim() || '-'
    }`;
    sheet.getCell(footerRow + 6, midStart).font = { name: 'Times New Roman', size: 9.5 };
  }

  sheet.mergeCells(footerRow, rightStart, footerRow, totalCols);
  sheet.getCell(footerRow, rightStart).value = `${cityFormatted}, ${footerDateLabel}`;
  sheet.getCell(footerRow, rightStart).font = { name: 'Times New Roman', size: 10 };

  sheet.mergeCells(footerRow + 1, rightStart, footerRow + 1, totalCols);
  sheet.getCell(footerRow + 1, rightStart).value = leaderTitle;
  sheet.getCell(footerRow + 1, rightStart).font = { name: 'Times New Roman', size: 10 };

  sheet.getRow(footerRow + 2).height = 18;
  sheet.getRow(footerRow + 3).height = 18;
  sheet.getRow(footerRow + 4).height = 18;

  sheet.mergeCells(footerRow + 5, rightStart, footerRow + 5, totalCols);
  sheet.getCell(footerRow + 5, rightStart).value = leaderName;
  sheet.getCell(footerRow + 5, rightStart).font = {
    name: 'Times New Roman',
    size: 10,
    bold: true,
    underline: true,
  };

  sheet.mergeCells(footerRow + 6, rightStart, footerRow + 6, totalCols);
  sheet.getCell(footerRow + 6, rightStart).value = `NIP. ${leaderNip}`;
  sheet.getCell(footerRow + 6, rightStart).font = { name: 'Times New Roman', size: 9.5 };

  return sheet;
}

export async function buildMonthlyAttendanceExcelBuffer(
  data: MonthlyAttendanceResponse,
  opts?: { includeRecapCols?: boolean }
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = data.context.schoolName || 'Sistem Administrasi Sekolah';
  workbook.created = new Date();

  const sheetTitle = data.ekskul
    ? data.ekskul.name
    : data.selectedRombel || `Absensi ${data.month}`;
  appendDapodikMonthlyWorksheet(workbook, sheetTitle, data, opts);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildAllAttendanceWorkbookBuffer(
  sheetsData: Array<{ tabName: string; data: MonthlyAttendanceResponse }>,
  schoolName: string,
  opts?: { includeRecapCols?: boolean }
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = schoolName || 'Sistem Administrasi Sekolah';
  workbook.created = new Date();

  const usedNames = new Set<string>();
  sheetsData.forEach((item, idx) => {
    let candidate = sanitizeExcelSheetName(item.tabName, `Sheet ${idx + 1}`);
    let suffix = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      const tag = ` (${suffix++})`;
      candidate = `${candidate.slice(0, 31 - tag.length)}${tag}`;
    }
    usedNames.add(candidate.toLowerCase());
    appendDapodikMonthlyWorksheet(workbook, candidate, item.data, opts);
  });

  if (sheetsData.length === 0) {
    const empty = workbook.addWorksheet('Info');
    empty.getCell(1, 1).value = 'Belum ada data kelas atau ekstrakurikuler yang tersedia.';
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildAttendanceExcelBuffer(params: {
  context: AttendanceContextInfo;
  rombel: string;
  date: string;
  waliKelas: ClassHomeroomAssignment;
  students: AttendanceStudentRow[];
  ketMode: AttendanceKetColumnMode;
}): Promise<Buffer> {
  const { context, rombel, date, waliKelas, students, ketMode } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = context.schoolName || 'Sistem Administrasi Sekolah';
  workbook.created = new Date();

  const safeSheetName = sanitizeExcelSheetName(
    `Absen ${rombel || 'Semua'}`,
    'Absen Siswa'
  );

  const sheet = workbook.addWorksheet(safeSheetName, {
    pageSetup: {
      paperSize: (context.paperSize === 'F4' ? 14 : 9) as ExcelJS.PaperSize,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.45,
        right: 0.45,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  sheet.columns = [
    { key: 'no', width: 5.5 },
    { key: 'nisn', width: 16 },
    { key: 'nipd', width: 14 },
    { key: 'nama', width: 38 },
    { key: 'jk', width: 6.5 },
    { key: 'ket', width: 32 },
  ];

  const totalCols = 6;
  let rowIdx = 1;

  if (context.department?.trim()) {
    sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const cell = sheet.getCell(rowIdx, 1);
    cell.value = context.department.trim().toUpperCase();
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(rowIdx).height = 18;
    rowIdx++;
  }

  sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const schoolCell = sheet.getCell(rowIdx, 1);
  schoolCell.value = (context.schoolName || 'SEKOLAH').trim().toUpperCase();
  schoolCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF17325C' } };
  schoolCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(rowIdx).height = 22;
  rowIdx++;

  sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const titleCell = sheet.getCell(rowIdx, 1);
  titleCell.value = 'DAFTAR HADIR SISWA HARIAN';
  titleCell.font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(rowIdx).height = 20;
  rowIdx++;

  const formattedDate = formatIndonesianDate(date);
  const metaParts = [
    `Kelas / Rombel : ${rombel || 'Semua Kelas'}`,
    `Tanggal : ${formattedDate}`,
    `Semester : ${context.semester || 'Ganjil'}`,
  ];
  if (context.academicYear?.trim()) {
    metaParts.push(`Tahun Pelajaran : ${context.academicYear.trim()}`);
  }
  sheet.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const metaCell = sheet.getCell(rowIdx, 1);
  metaCell.value = metaParts.join('   |   ');
  metaCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  metaCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(rowIdx).height = 18;
  rowIdx++;

  sheet.getRow(rowIdx).height = 8;
  rowIdx++;

  const headerRowNum = rowIdx;
  const headerLabels = ['No', 'NISN', 'NIPD', 'Nama Siswa', 'JK', 'Ket.'];
  const headerRow = sheet.getRow(headerRowNum);
  headerRow.height = 24;

  headerLabels.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = DAPODIK_HEADER_FILL;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BORDER;
  });

  sheet.pageSetup.printTitlesRow = `${headerRowNum}:${headerRowNum}`;
  rowIdx++;

  let maleCount = 0;
  let femaleCount = 0;

  students.forEach((student, idx) => {
    const jkClean = (student.jk || '').trim().toUpperCase();
    if (jkClean === 'L') maleCount++;
    if (jkClean === 'P') femaleCount++;

    const r = sheet.getRow(rowIdx);
    r.height = 20;

    const values = [
      idx + 1,
      student.nisn || '',
      student.nipd || '',
      student.nama || '',
      jkClean || '',
      formatKetCellValue(student, ketMode),
    ];

    values.forEach((val, colIdx) => {
      const cell = r.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;

      if (colIdx === 1 || colIdx === 2) {
        cell.numFmt = '@';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colIdx === 0 || colIdx === 4) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });

    rowIdx++;
  });

  sheet.getRow(rowIdx).height = 12;
  rowIdx++;

  const cityFormatted = formatCityTitleCase(context.city || 'Bekasi');
  const footerStartRow = rowIdx;

  sheet.mergeCells(footerStartRow, 1, footerStartRow, 3);
  sheet.getCell(footerStartRow, 1).value = 'Jumlah Siswa';
  sheet.getCell(footerStartRow, 1).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF17325C' } };

  sheet.mergeCells(footerStartRow + 1, 1, footerStartRow + 1, 2);
  sheet.getCell(footerStartRow + 1, 1).value = 'Laki-laki (L)';
  sheet.getCell(footerStartRow + 1, 3).value = `: ${maleCount} siswa`;

  sheet.mergeCells(footerStartRow + 2, 1, footerStartRow + 2, 2);
  sheet.getCell(footerStartRow + 2, 1).value = 'Perempuan (P)';
  sheet.getCell(footerStartRow + 2, 3).value = `: ${femaleCount} siswa`;

  sheet.mergeCells(footerStartRow + 3, 1, footerStartRow + 3, 2);
  sheet.getCell(footerStartRow + 3, 1).value = 'Total (L + P)';
  sheet.getCell(footerStartRow + 3, 1).font = { name: 'Calibri', size: 10, bold: true };
  sheet.getCell(footerStartRow + 3, 3).value = `: ${students.length} siswa`;
  sheet.getCell(footerStartRow + 3, 3).font = { name: 'Calibri', size: 10, bold: true };

  sheet.mergeCells(footerStartRow, 5, footerStartRow, 6);
  sheet.getCell(footerStartRow, 5).value = `${cityFormatted}, ${formattedDate}`;
  sheet.mergeCells(footerStartRow + 1, 5, footerStartRow + 1, 6);
  sheet.getCell(footerStartRow + 1, 5).value = `Wali Kelas ${rombel || ''}`.trim();

  sheet.getRow(footerStartRow + 2).height = 20;
  sheet.getRow(footerStartRow + 3).height = 20;

  sheet.mergeCells(footerStartRow + 4, 5, footerStartRow + 4, 6);
  const waliNameCell = sheet.getCell(footerStartRow + 4, 5);
  waliNameCell.value = waliKelas.teacherName?.trim() || '........................................';
  waliNameCell.font = { name: 'Calibri', size: 10.5, bold: true, underline: true };

  sheet.mergeCells(footerStartRow + 5, 5, footerStartRow + 5, 6);
  sheet.getCell(footerStartRow + 5, 5).value = `NIP. ${waliKelas.teacherNip?.trim() || '—'}`;

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildPeriodRecapExcelBuffer(
  data: PeriodAttendanceRecapResponse
): Promise<Buffer> {
  const {
    periodKind,
    context,
    targetType,
    selectedTargetLabel,
    leaderLabel,
    leaderName,
    leaderNip,
    academicYear,
    semester,
    months,
    students,
    summary,
  } = data;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = context.schoolName || 'Sistem Administrasi Sekolah';
  workbook.created = new Date();

  const sheetTitle = sanitizeExcelSheetName(
    `Rekap ${periodKind === 'ANNUAL' ? 'Tahunan' : semester} ${selectedTargetLabel}`,
    'Rekap Absensi'
  );

  const sheet = workbook.addWorksheet(sheetTitle, {
    pageSetup: {
      paperSize: (context.paperSize === 'F4' ? 14 : 9) as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 },
    },
  });

  // Columns: Urut, NISN/NIS, Nama Siswa, L/P, month summary cols (1 per month: H/S/I/A), + Final Totals H, S, I, A, Belum, %
  const totalCols = 4 + months.length + 6;
  const cols: Array<{ key: string; width: number }> = [
    { key: 'urut', width: 7 },
    { key: 'nisn_nis', width: 24 },
    { key: 'nama', width: 38 },
    { key: 'lp', width: 5.5 },
  ];
  for (const m of months) {
    cols.push({ key: `m_${m.month}`, width: 12 });
  }
  cols.push(
    { key: 'h', width: 6 },
    { key: 's', width: 6 },
    { key: 'i', width: 6 },
    { key: 'a', width: 6 },
    { key: 'belum', width: 8 },
    { key: 'pct', width: 9 }
  );
  sheet.columns = cols;

  sheet.mergeCells(1, 1, 1, totalCols);
  sheet.getCell(1, 1).value =
    periodKind === 'ANNUAL'
      ? `REKAPITULASI KEHADIRAN TAHUNAN ${targetType === 'EXTRACURRICULAR' ? 'EKSTRAKURIKULER' : 'SISWA'}`
      : `REKAPITULASI KEHADIRAN SEMESTER ${semester.toUpperCase()} ${targetType === 'EXTRACURRICULAR' ? 'EKSTRAKURIKULER' : 'SISWA'}`;
  sheet.getCell(1, 1).font = { name: 'Times New Roman', size: 13, bold: true };
  sheet.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 20;

  sheet.mergeCells(2, 1, 2, totalCols);
  sheet.getCell(2, 1).value = (context.schoolName || 'SEKOLAH').trim().toUpperCase();
  sheet.getCell(2, 1).font = { name: 'Times New Roman', size: 13, bold: true };
  sheet.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  sheet.mergeCells(3, 1, 3, totalCols);
  sheet.getCell(3, 1).value = `TAHUN PELAJARAN ${academicYear || '2026/2027'}`;
  sheet.getCell(3, 1).font = { name: 'Times New Roman', size: 12, bold: true };
  sheet.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(3).height = 18;

  sheet.mergeCells(4, 1, 4, totalCols);
  sheet.getCell(4, 1).value =
    targetType === 'EXTRACURRICULAR'
      ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${selectedTargetLabel} - ${leaderLabel}: ${leaderName || '-'}`
      : `Jenis Rombel: Kelas Utama - Nama Rombel: ${selectedTargetLabel} - Semester ${semester} - ${leaderLabel}: ${leaderName || '-'}`;
  sheet.getCell(4, 1).font = { name: 'Times New Roman', size: 11, bold: true };
  sheet.getCell(4, 1).alignment = { horizontal: 'left', vertical: 'middle' };
  sheet.getRow(4).height = 18;

  sheet.getRow(5).height = 8;

  // Table Headers (Rows 6-7)
  sheet.getRow(6).height = 20;
  sheet.getRow(7).height = 20;

  sheet.mergeCells(6, 1, 6, 2);
  sheet.getCell(6, 1).value = 'NOMOR';
  sheet.getCell(6, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell(7, 1).value = 'URUT';
  sheet.getCell(7, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell(7, 2).value = 'NISN / NIS';
  sheet.getCell(7, 2).alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(6, 3, 7, 3);
  sheet.getCell(6, 3).value = 'NAMA SISWA';
  sheet.getCell(6, 3).alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(6, 4, 7, 4);
  sheet.getCell(6, 4).value = 'L/P';
  sheet.getCell(6, 4).alignment = { horizontal: 'center', vertical: 'middle' };

  const firstMonthCol = 5;
  const lastMonthCol = 4 + months.length;
  if (months.length > 0) {
    sheet.mergeCells(6, firstMonthCol, 6, lastMonthCol);
    sheet.getCell(6, firstMonthCol).value = 'RINGKASAN PER BULAN (H / S / I / A)';
    sheet.getCell(6, firstMonthCol).alignment = { horizontal: 'center', vertical: 'middle' };
    months.forEach((m, idx) => {
      const c = sheet.getCell(7, firstMonthCol + idx);
      c.value = m.shortLabel;
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  }

  const totalBaseCol = lastMonthCol + 1;
  sheet.mergeCells(6, totalBaseCol, 6, totalCols);
  sheet.getCell(6, totalBaseCol).value = 'TOTAL KEHADIRAN';
  sheet.getCell(6, totalBaseCol).alignment = { horizontal: 'center', vertical: 'middle' };
  ['H', 'S', 'I', 'A', 'Belum', '% Hadir'].forEach((lbl, idx) => {
    const c = sheet.getCell(7, totalBaseCol + idx);
    c.value = lbl;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (let r = 6; r <= 7; r++) {
    for (let c = 1; c <= totalCols; c++) {
      const cell = sheet.getCell(r, c);
      cell.fill = DAPODIK_HEADER_FILL;
      cell.font = { name: 'Times New Roman', size: 9.5, bold: true };
      cell.border = THIN_BORDER;
    }
  }
  applyGridBorderToRange(sheet, 6, 1, 7, totalCols);
  sheet.pageSetup.printTitlesRow = '1:7';

  let rowIdx = 8;
  students.forEach((st, idx) => {
    const r = sheet.getRow(rowIdx);
    r.height = 19;
    r.getCell(1).value = st.noUrut || idx + 1;
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

    r.getCell(2).value = formatNisnNis(st.nisn, st.nipd);
    r.getCell(2).numFmt = '@';
    r.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

    r.getCell(3).value = st.nama;
    r.getCell(3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    r.getCell(4).value = (st.jk || '').toUpperCase();
    r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

    months.forEach((m, mIdx) => {
      const mb = st.monthlyBreakdown[m.month];
      const cell = r.getCell(firstMonthCol + mIdx);
      cell.value =
        mb && mb.recorded > 0
          ? `${mb.hadir}/${mb.sakit}/${mb.izin}/${mb.alpa}`
          : '-';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const vals = [
      st.totals.hadir,
      st.totals.sakit,
      st.totals.izin,
      st.totals.alpa,
      st.totals.belum,
      `${st.totals.percentage}%`,
    ];
    vals.forEach((v, vIdx) => {
      const cell = r.getCell(totalBaseCol + vIdx);
      cell.value = v;
      cell.font = { name: 'Times New Roman', size: 9.5, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    for (let c = 1; c <= totalCols; c++) {
      r.getCell(c).border = THIN_BORDER;
      if (c <= 4 + months.length) {
        r.getCell(c).font = { name: 'Times New Roman', size: 9.5 };
      }
    }
    rowIdx++;
  });

  sheet.getRow(rowIdx).height = 10;
  rowIdx++;

  const cityFormatted = formatCityTitleCase(context.city || 'Bekasi');
  const todayLabel = formatIndonesianDate(new Date().toISOString().slice(0, 10));
  const footerRow = rowIdx;

  sheet.mergeCells(footerRow, 1, footerRow, 3);
  sheet.getCell(footerRow, 1).value = `Jumlah Peserta: L=${summary.male} | P=${summary.female} | Total=${summary.totalStudents} siswa`;
  sheet.getCell(footerRow, 1).font = { name: 'Times New Roman', size: 10, bold: true };

  sheet.mergeCells(footerRow + 1, 1, footerRow + 1, 3);
  sheet.getCell(footerRow + 1, 1).value = `Total: H=${summary.totalHadir}, S=${summary.totalSakit}, I=${summary.totalIzin}, A=${summary.totalAlpa} (${summary.attendanceRate}% Kehadiran)`;
  sheet.getCell(footerRow + 1, 1).font = { name: 'Times New Roman', size: 9.5 };

  const rightStart = Math.max(5, totalCols - 4);
  sheet.mergeCells(footerRow, rightStart, footerRow, totalCols);
  sheet.getCell(footerRow, rightStart).value = `${cityFormatted}, ${todayLabel}`;
  sheet.mergeCells(footerRow + 1, rightStart, footerRow + 1, totalCols);
  sheet.getCell(footerRow + 1, rightStart).value = `${leaderLabel} ${selectedTargetLabel}`.trim();
  sheet.getRow(footerRow + 2).height = 18;
  sheet.getRow(footerRow + 3).height = 18;
  sheet.getRow(footerRow + 4).height = 18;
  sheet.mergeCells(footerRow + 5, rightStart, footerRow + 5, totalCols);
  sheet.getCell(footerRow + 5, rightStart).value = leaderName?.trim() || '........................................';
  sheet.getCell(footerRow + 5, rightStart).font = { name: 'Times New Roman', size: 10, bold: true, underline: true };
  sheet.mergeCells(footerRow + 6, rightStart, footerRow + 6, totalCols);
  sheet.getCell(footerRow + 6, rightStart).value = `NIP. ${leaderNip?.trim() || '-'}`;

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
