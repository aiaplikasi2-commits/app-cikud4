import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceContextInfo,
  AttendanceKetColumnMode,
  AttendancePaperSize,
  AttendanceStatus,
  AttendanceStudentRow,
  ClassHomeroomAssignment,
  MonthlyAttendanceResponse,
  PeriodAttendanceRecapResponse,
} from '../types/attendance';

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

function formatNisnNis(nisn: string, nipd: string): string {
  const a = (nisn || '').trim();
  const b = (nipd || '').trim();
  if (a && b) return `${a} / ${b}`;
  return a || b || '-';
}

function getLandscapePdfFormat(paperSize?: AttendancePaperSize): 'a4' | [number, number] {
  return paperSize === 'F4' ? [330, 215] : 'a4';
}

function getTodayJakartaIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

function drawSignatureWithLine(
  doc: jsPDF,
  name: string,
  x: number,
  y: number
): void {
  const displayName = name.trim() || '........................................';
  doc.setFont('times', 'bold');
  doc.text(displayName, x, y);
  const w = Math.max(36, doc.getTextWidth(displayName));
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.25);
  doc.line(x, y + 0.8, x + w, y + 0.8);
}

function appendPageNumbersIfMultiPage(doc: jsPDF, marginX: number): void {
  const totalPages = doc.getNumberOfPages();
  if (totalPages <= 1) return;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 4.2,
      { align: 'right' }
    );
  }
}

function formatKetPdfValue(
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
    return cleanNote || 'Belum diisi';
  }
  const label = labelMap[row.status];
  return cleanNote ? `${label} (${cleanNote})` : label;
}

export function generateAttendancePdf(params: {
  context: AttendanceContextInfo;
  rombel: string;
  date: string;
  waliKelas: ClassHomeroomAssignment;
  students: AttendanceStudentRow[];
  ketMode: AttendanceKetColumnMode;
}): void {
  const { context, rombel, date, waliKelas, students, ketMode } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  let cursorY = 14;

  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('DAFTAR HADIR SISWA', pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5.5;

  doc.setFontSize(12);
  doc.text((context.schoolName || 'SEKOLAH').trim().toUpperCase(), pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 5;

  doc.setFontSize(11);
  doc.text(
    `TAHUN PELAJARAN ${context.academicYear?.trim() || '2026/2027'}`,
    pageWidth / 2,
    cursorY,
    { align: 'center' }
  );
  cursorY += 6;

  const formattedDate = formatIndonesianDate(date);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Jenis Rombel: Kelas Utama - Nama Rombel: ${rombel || '-'} - Semester ${context.semester || 'Ganjil'} - Tanggal: ${formattedDate}`,
    marginX,
    cursorY
  );
  cursorY += 4;

  let maleCount = 0;
  let femaleCount = 0;
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;
  let belum = 0;

  const bodyRows = students.map((student, idx) => {
    const jkClean = (student.jk || '').trim().toUpperCase();
    if (jkClean === 'L') maleCount++;
    if (jkClean === 'P') femaleCount++;

    if (student.status === 'H') hadir++;
    else if (student.status === 'S') sakit++;
    else if (student.status === 'I') izin++;
    else if (student.status === 'A') alpa++;
    else belum++;

    return [
      String(idx + 1),
      formatNisnNis(student.nisn, student.nipd),
      student.nama || '',
      jkClean || '',
      formatKetPdfValue(student, ketMode),
    ];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, top: 14, bottom: 14 },
    head: [['URUT', 'NISN / NIS', 'NAMA SISWA', 'L/P', 'KETERANGAN']],
    body: bodyRows,
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 9,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
      textColor: [15, 23, 42],
      lineColor: [30, 41, 59],
      lineWidth: 0.25,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [217, 217, 217],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 13, halign: 'center' },
      1: { cellWidth: 42, halign: 'center' },
      2: { cellWidth: 74, halign: 'left' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 41, halign: 'left' },
    },
  });

  const finalY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
    cursorY + 20;

  let footerY = finalY + 7;
  if (footerY + 42 > pageHeight - 12) {
    doc.addPage();
    footerY = 18;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Jumlah Siswa : L = ${maleCount} | P = ${femaleCount} | Total = ${students.length}`,
    marginX,
    footerY
  );
  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    `Rekap : Hadir ${hadir} | Sakit ${sakit} | Izin ${izin} | Alpa ${alpa} | Belum diisi ${belum}`,
    marginX,
    footerY + 5
  );

  const rightColX = 128;
  const cityFormatted = formatCityTitleCase(context.city || 'Bekasi');

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${cityFormatted}, ${formattedDate}`, rightColX, footerY);
  doc.text(`Wali Kelas ${rombel || ''}`.trim(), rightColX, footerY + 5);

  const signNameY = footerY + 23;
  const waliName = waliKelas.teacherName?.trim() || '........................................';
  doc.setFont('times', 'bold');
  doc.text(waliName, rightColX, signNameY);
  const nameWidth = doc.getTextWidth(waliName);
  doc.line(rightColX, signNameY + 0.8, rightColX + nameWidth, signNameY + 0.8);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${waliKelas.teacherNip?.trim() || '-'}`, rightColX, signNameY + 5);

  const safeRombel = (rombel || 'semua')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  doc.save(`daftar-hadir-${safeRombel || 'kelas'}-${date}.pdf`);
}

function drawDapodikMonthlyPageHeader(
  doc: jsPDF,
  data: MonthlyAttendanceResponse,
  marginX: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const { context, targetType = 'CLASS', selectedRombel, waliKelas, ekskul } = data;
  const isEkskul = targetType === 'EXTRACURRICULAR' || Boolean(ekskul);
  const semesterLabel = context.semester || 'Ganjil';
  const academicYearLabel = context.academicYear?.trim() || '2026/2027';

  let y = 9.5;
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isEkskul ? 'DAFTAR HADIR PESERTA EKSTRAKURIKULER' : 'DAFTAR HADIR SISWA',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4.6;

  doc.setFontSize(11);
  doc.text((context.schoolName || 'SEKOLAH').trim().toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.4;

  doc.setFontSize(10);
  doc.text(`TAHUN PELAJARAN ${academicYearLabel}`, pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;

  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  const metaLine = isEkskul
    ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${ekskul?.name || selectedRombel || '-'} - Semester ${semesterLabel} - Pembina: ${ekskul?.pembinaName?.trim() || waliKelas.teacherName?.trim() || '-'}`
    : `Jenis Rombel: Kelas Utama - Nama Rombel: ${selectedRombel || '-'} - Semester ${semesterLabel} - Wali Kelas: ${waliKelas.teacherName?.trim() || '-'}`;
  const wrappedMeta = doc.splitTextToSize(metaLine, pageWidth - marginX * 2) as string[];
  doc.text(wrappedMeta, marginX, y);
  return y + wrappedMeta.length * 3.8 + 1.2;
}

export function generateMonthlyAttendancePdf(
  data: MonthlyAttendanceResponse,
  opts?: {
    includeRecapCols?: boolean;
    paperSize?: AttendancePaperSize;
  }
): void {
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

  const isEkskul = targetType === 'EXTRACURRICULAR' || Boolean(ekskul);
  const includeRecapCols = Boolean(opts?.includeRecapCols);
  const paperSize = opts?.paperSize || context.paperSize || 'A4';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: getLandscapePdfFormat(paperSize),
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const usableWidth = pageWidth - marginX * 2;
  const topContentY = drawDapodikMonthlyPageHeader(doc, data, marginX);
  const monthLabel = formatIndonesianMonth(month);

  // Proportional column layout sized cleanly so names and percentages never wrap awkwardly
  const urutW = 8;
  const nisnW = paperSize === 'F4' ? 37 : 34;
  const namaW = paperSize === 'F4' ? 56 : 46;
  const lpW = 7;
  const recapW = includeRecapCols ? 38.5 : 0; // 5.5*4 + 7 + 9.5 = 38.5
  const dayAreaW = Math.max(90, usableWidth - (urutW + nisnW + namaW + lpW + recapW));
  const dayColWidth = dayAreaW / Math.max(1, days.length);

  const headRow1: any[] = [
    { content: 'NOMOR', colSpan: 2, rowSpan: 1 },
    { content: 'NAMA SISWA', rowSpan: 3 },
    { content: 'L/P', rowSpan: 3 },
    { content: `Bulan ${monthLabel}`, colSpan: Math.max(1, days.length) },
  ];
  if (includeRecapCols) {
    headRow1.push({ content: 'REKAPITULASI', colSpan: 6 });
  }

  const headRow2: any[] = [
    { content: 'URUT', rowSpan: 2 },
    { content: 'NISN / NIS', rowSpan: 2 },
    { content: 'Tanggal', colSpan: Math.max(1, days.length) },
  ];
  if (includeRecapCols) {
    ['H', 'S', 'I', 'A', 'Blm', '%'].forEach((label) => {
      headRow2.push({ content: label, rowSpan: 2 });
    });
  }

  const headRow3: any[] = days.map((d) => ({
    content: String(d.day),
    styles: d.isHoliday
      ? {
          fillColor: [254, 226, 226] as [number, number, number],
          textColor: [159, 18, 57] as [number, number, number],
        }
      : undefined,
  }));

  const bodyRows = students.map((student, idx) => {
    const base = [
      String(student.noUrut || idx + 1),
      formatNisnNis(student.nisn, student.nipd),
      student.nama || '',
      (student.jk || '').trim().toUpperCase(),
      ...days.map((d) => {
        // NEVER coerce empty status to 'H'
        const st = student.statuses[d.date] ?? '';
        return st === 'LIBUR' ? '-' : st;
      }),
    ];
    if (includeRecapCols) {
      base.push(
        String(student.totals.hadir),
        String(student.totals.sakit),
        String(student.totals.izin),
        String(student.totals.alpa),
        String(student.totals.belum),
        `${student.totals.percentage ?? 0}%`
      );
    }
    return base;
  });

  const columnStyles: Record<number, { cellWidth: number; halign: 'left' | 'center' | 'right' }> = {
    0: { cellWidth: urutW, halign: 'center' },
    1: { cellWidth: nisnW, halign: 'center' },
    2: { cellWidth: namaW, halign: 'left' },
    3: { cellWidth: lpW, halign: 'center' },
  };
  for (let i = 0; i < days.length; i++) {
    columnStyles[4 + i] = { cellWidth: dayColWidth, halign: 'center' };
  }
  const recapStartIdx = 4 + days.length;
  if (includeRecapCols) {
    columnStyles[recapStartIdx] = { cellWidth: 5.5, halign: 'center' };
    columnStyles[recapStartIdx + 1] = { cellWidth: 5.5, halign: 'center' };
    columnStyles[recapStartIdx + 2] = { cellWidth: 5.5, halign: 'center' };
    columnStyles[recapStartIdx + 3] = { cellWidth: 5.5, halign: 'center' };
    columnStyles[recapStartIdx + 4] = { cellWidth: 7, halign: 'center' };
    columnStyles[recapStartIdx + 5] = { cellWidth: 9.5, halign: 'center' };
  }

  autoTable(doc, {
    startY: topContentY,
    margin: { left: marginX, right: marginX, top: topContentY, bottom: 11 },
    head: [headRow1, headRow2, headRow3],
    body: bodyRows,
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 6.5,
      cellPadding: { top: 1.05, right: 0.6, bottom: 1.05, left: 0.6 },
      textColor: [15, 23, 42],
      lineColor: [30, 41, 59],
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [217, 217, 217],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 6.8,
      lineColor: [30, 41, 59],
      lineWidth: 0.2,
    },
    columnStyles,
    didDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        drawDapodikMonthlyPageHeader(doc, data, marginX);
      }
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      const col = hookData.column.index;
      const isOddRow = hookData.row.index % 2 === 1;
      if (isOddRow) {
        hookData.cell.styles.fillColor = [248, 250, 252];
      }
      if (col >= 4 && col < recapStartIdx) {
        const dayMeta = days[col - 4];
        const val = String(hookData.cell.raw ?? '');
        if (val === 'S') {
          hookData.cell.styles.fillColor = [254, 243, 199];
          hookData.cell.styles.textColor = [146, 64, 14];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'I') {
          hookData.cell.styles.fillColor = [219, 234, 254];
          hookData.cell.styles.textColor = [30, 64, 175];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'A') {
          hookData.cell.styles.fillColor = [254, 226, 226];
          hookData.cell.styles.textColor = [159, 18, 57];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'H') {
          hookData.cell.styles.textColor = [6, 95, 70];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === '-' || dayMeta?.isHoliday) {
          hookData.cell.styles.fillColor = [241, 245, 249];
          hookData.cell.styles.textColor = [148, 163, 184];
        }
      } else if (includeRecapCols && col >= recapStartIdx) {
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
    topContentY + 20;

  let footerY = finalY + 5;
  if (footerY + 38 > pageHeight - 9) {
    doc.addPage();
    footerY = drawDapodikMonthlyPageHeader(doc, data, marginX) + 4;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Jumlah Peserta : L = ${summary.male}  |  P = ${summary.female}  |  Total = ${summary.totalStudents}`,
    marginX,
    footerY
  );
  doc.setFont('times', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    `Rekapitulasi : H = ${summary.totalHadir} | S = ${summary.totalSakit} | I = ${summary.totalIzin} | A = ${summary.totalAlpa} | Belum diisi = ${summary.totalBelum} | Tingkat Kehadiran = ${summary.attendanceRate ?? 0}%`,
    marginX,
    footerY + 4.2
  );
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Keterangan : H = Hadir, S = Sakit, I = Izin, A = Alpa, Kosong = Belum diisi, - = Hari Libur',
    marginX,
    footerY + 8.2
  );

  // Signature block (Left: Kepala Sekolah, Right: Wali Kelas / Pembina)
  const leftSignX = marginX + 12;
  const rightSignX = pageWidth - marginX - 68;
  const cityFormatted = formatCityTitleCase(context.city || 'Bekasi');
  const lastDayIso = days.length > 0 ? days[days.length - 1].date : `${month}-01`;
  const footerDateLabel = formatIndonesianDate(lastDayIso);

  doc.setFont('times', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);

  doc.text('Mengetahui,', leftSignX, footerY + 13);
  doc.text(context.principalPosition || 'Kepala Sekolah', leftSignX, footerY + 17);
  drawSignatureWithLine(doc, context.principalName || '', leftSignX, footerY + 30);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${context.principalNip?.trim() || '-'}`, leftSignX, footerY + 34.5);

  doc.text(`${cityFormatted}, ${footerDateLabel}`, rightSignX, footerY + 13);
  const leaderRoleText = isEkskul
    ? `Pembina ${ekskul?.name || selectedRombel || ''}`.trim()
    : `Wali Kelas ${selectedRombel || ''}`.trim();
  doc.text(leaderRoleText, rightSignX, footerY + 17);

  const leaderName = isEkskul
    ? ekskul?.pembinaName?.trim() || waliKelas.teacherName?.trim() || ''
    : waliKelas.teacherName?.trim() || '';
  const leaderNip = isEkskul
    ? ekskul?.pembinaNip?.trim() || waliKelas.teacherNip?.trim() || '-'
    : waliKelas.teacherNip?.trim() || '-';

  drawSignatureWithLine(doc, leaderName, rightSignX, footerY + 30);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${leaderNip}`, rightSignX, footerY + 34.5);

  appendPageNumbersIfMultiPage(doc, marginX);

  const safeTarget = (ekskul?.name || selectedRombel || 'kelas')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const prefix = isEkskul ? 'daftar-hadir-ekskul' : 'daftar-hadir';
  doc.save(`${prefix}-${safeTarget}-${month}.pdf`);
}

function drawPeriodRecapHeader(
  doc: jsPDF,
  recap: PeriodAttendanceRecapResponse,
  marginX: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const isAnnual = recap.periodKind === 'ANNUAL';
  const isEkskul = recap.targetType === 'EXTRACURRICULAR';

  let y = 10;
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isAnnual
      ? isEkskul
        ? 'REKAPITULASI KEHADIRAN EKSTRAKURIKULER TAHUNAN'
        : 'REKAPITULASI KEHADIRAN SISWA TAHUNAN'
      : isEkskul
        ? `REKAPITULASI KEHADIRAN EKSTRAKURIKULER SEMESTER ${recap.semester.toUpperCase()}`
        : `REKAPITULASI KEHADIRAN SISWA SEMESTER ${recap.semester.toUpperCase()}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4.6;

  doc.text((recap.context.schoolName || 'SEKOLAH').trim().toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.4;

  doc.setFontSize(10);
  doc.text(`TAHUN PELAJARAN ${recap.academicYear || '2026/2027'}`, pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;

  doc.setFontSize(8.5);
  const meta = isEkskul
    ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${recap.selectedTargetLabel || '-'} - Pembina: ${recap.leaderName || '-'}`
    : `Jenis Rombel: Kelas Utama - Nama Rombel: ${recap.selectedTargetLabel || '-'} - ${recap.leaderLabel}: ${recap.leaderName || '-'}`;
  const wrappedMeta = doc.splitTextToSize(meta, pageWidth - marginX * 2) as string[];
  doc.text(wrappedMeta, marginX, y);
  return y + wrappedMeta.length * 3.8 + 1.2;
}

export function generatePeriodRecapPdf(
  recap: PeriodAttendanceRecapResponse,
  opts?: { paperSize?: AttendancePaperSize }
): void {
  const paperSize = opts?.paperSize || recap.context.paperSize || 'A4';
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: getLandscapePdfFormat(paperSize),
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const usableWidth = pageWidth - marginX * 2;
  const topY = drawPeriodRecapHeader(doc, recap, marginX);

  const monthColsCount = recap.months.length;
  const compactTwoLineMonths = monthColsCount > 6;
  const urutW = 8;
  const nisnW = paperSize === 'F4' ? 37 : 34;
  const namaW = paperSize === 'F4' ? 54 : 45;
  const lpW = 7;
  const totalColsW = 41; // 6*4 + 7.5 + 9.5 = 41
  const monthAreaW = Math.max(80, usableWidth - (urutW + nisnW + namaW + lpW + totalColsW));
  const monthColW = monthAreaW / Math.max(1, monthColsCount);

  const headRow1: any[] = [
    { content: 'NOMOR', colSpan: 2 },
    { content: 'NAMA SISWA', rowSpan: 2 },
    { content: 'L/P', rowSpan: 2 },
    { content: 'RINGKASAN KEHADIRAN PER BULAN (H / %)', colSpan: Math.max(1, monthColsCount) },
    { content: 'TOTAL PERIODE', colSpan: 6 },
  ];
  const headRow2: any[] = [
    { content: 'URUT' },
    { content: 'NISN / NIS' },
    ...recap.months.map((m) => ({ content: m.shortLabel })),
    { content: 'H' },
    { content: 'S' },
    { content: 'I' },
    { content: 'A' },
    { content: 'Blm' },
    { content: '%' },
  ];

  const bodyRows = recap.students.map((st, idx) => [
    String(st.noUrut || idx + 1),
    formatNisnNis(st.nisn, st.nipd),
    st.nama || '',
    st.jk || '',
    ...recap.months.map((m) => {
      const cell = st.monthlyBreakdown[m.month];
      if (!cell || cell.recorded === 0) return '-';
      return compactTwoLineMonths
        ? `${cell.hadir}\n(${cell.percentage}%)`
        : `${cell.hadir} (${cell.percentage}%)`;
    }),
    String(st.totals.hadir),
    String(st.totals.sakit),
    String(st.totals.izin),
    String(st.totals.alpa),
    String(st.totals.belum),
    `${st.totals.percentage}%`,
  ]);

  const columnStyles: Record<number, { cellWidth: number; halign: 'left' | 'center' | 'right' }> = {
    0: { cellWidth: urutW, halign: 'center' },
    1: { cellWidth: nisnW, halign: 'center' },
    2: { cellWidth: namaW, halign: 'left' },
    3: { cellWidth: lpW, halign: 'center' },
  };
  for (let i = 0; i < monthColsCount; i++) {
    columnStyles[4 + i] = { cellWidth: monthColW, halign: 'center' };
  }
  const baseSum = 4 + monthColsCount;
  columnStyles[baseSum] = { cellWidth: 6, halign: 'center' };
  columnStyles[baseSum + 1] = { cellWidth: 6, halign: 'center' };
  columnStyles[baseSum + 2] = { cellWidth: 6, halign: 'center' };
  columnStyles[baseSum + 3] = { cellWidth: 6, halign: 'center' };
  columnStyles[baseSum + 4] = { cellWidth: 7.5, halign: 'center' };
  columnStyles[baseSum + 5] = { cellWidth: 9.5, halign: 'center' };

  autoTable(doc, {
    startY: topY,
    margin: { left: marginX, right: marginX, top: topY, bottom: 11 },
    head: [headRow1, headRow2],
    body: bodyRows,
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: compactTwoLineMonths ? 6.2 : 6.8,
      cellPadding: { top: 1.15, right: 0.65, bottom: 1.15, left: 0.65 },
      textColor: [15, 23, 42],
      lineColor: [30, 41, 59],
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [217, 217, 217],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 6.9,
      lineColor: [30, 41, 59],
      lineWidth: 0.2,
    },
    columnStyles,
    didDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        drawPeriodRecapHeader(doc, recap, marginX);
      }
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      if (hookData.row.index % 2 === 1) {
        hookData.cell.styles.fillColor = [248, 250, 252];
      }
      if (hookData.column.index >= baseSum) {
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? topY + 20;

  let footerY = finalY + 5;
  if (footerY + 35 > pageHeight - 9) {
    doc.addPage();
    footerY = drawPeriodRecapHeader(doc, recap, marginX) + 4;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total Siswa: ${recap.summary.totalStudents} (L: ${recap.summary.male}, P: ${recap.summary.female})  |  H: ${recap.summary.totalHadir}  |  S: ${recap.summary.totalSakit}  |  I: ${recap.summary.totalIzin}  |  A: ${recap.summary.totalAlpa}  |  Belum diisi: ${recap.summary.totalBelum}  |  Kehadiran: ${recap.summary.attendanceRate}%`,
    marginX,
    footerY
  );

  const leftSignX = marginX + 12;
  const rightSignX = pageWidth - marginX - 68;
  const cityFormatted = formatCityTitleCase(recap.context.city || 'Bekasi');

  doc.setFont('times', 'normal');
  doc.setFontSize(8.4);
  doc.text('Mengetahui,', leftSignX, footerY + 10);
  doc.text(recap.context.principalPosition || 'Kepala Sekolah', leftSignX, footerY + 14);
  drawSignatureWithLine(doc, recap.context.principalName || '', leftSignX, footerY + 27);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${recap.context.principalNip?.trim() || '-'}`, leftSignX, footerY + 31.5);

  doc.text(`${cityFormatted}, ${formatIndonesianDate(getTodayJakartaIso())}`, rightSignX, footerY + 10);
  doc.text(`${recap.leaderLabel} ${recap.selectedTargetLabel || ''}`.trim(), rightSignX, footerY + 14);
  drawSignatureWithLine(doc, recap.leaderName || '', rightSignX, footerY + 27);
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${recap.leaderNip?.trim() || '-'}`, rightSignX, footerY + 31.5);

  appendPageNumbersIfMultiPage(doc, marginX);

  const safeTarget = (recap.selectedTargetLabel || 'semua')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const periodLabel =
    recap.periodKind === 'ANNUAL'
      ? 'tahunan'
      : `semester-${recap.semester.toLowerCase()}`;
  doc.save(`rekap-${periodLabel}-${safeTarget}.pdf`);
}
