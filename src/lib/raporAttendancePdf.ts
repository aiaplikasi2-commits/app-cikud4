import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { SppdKopContext } from '../types/sppd';
import type { SchoolPaperSize, SchoolSemester } from '../types/settings';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
} from './sppdHelpers';
import { resolveAssetUrl } from './authApi';

export type RaporAttendanceSignatureStyle = 'ZIGZAG' | 'SINGLE';
export type RaporAttendanceRowHeight = 'STANDAR' | 'LEGA';

export interface RaporAttendanceStudentItem {
  studentId: string;
  studentName: string;
  nisn: string;
  nipd: string;
  rombel: string;
}

export interface RaporAttendanceClassGroup {
  rombel: string;
  homeroomTeacherName: string;
  homeroomTeacherNip: string;
  students: RaporAttendanceStudentItem[];
}

export interface RaporAttendancePdfOptions {
  academicYear: string;
  semester: SchoolSemester;
  distributionDate: string; // YYYY-MM-DD
  cityLabel: string;
  paperSize: SchoolPaperSize;
  signatureStyle: RaporAttendanceSignatureStyle;
  rowHeightMode: RaporAttendanceRowHeight;
  showKop: boolean;
  showNisn: boolean;
  showNotes: boolean;
  showPrincipalSignatureImg: boolean;
  titleText?: string;
}

interface LoadedImageInfo {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
}

const DEFAULT_PEMDA_LOGO = '/assets/aistudio/LOGO_KOTA_44c6ccf7.png';
const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/logo_1128ead8.png';

async function loadImageForPdf(
  url: string | null | undefined
): Promise<LoadedImageInfo | null> {
  const raw = (url || '').trim();
  if (!raw) return null;
  const resolvedUrl = raw.startsWith('/assets/') ? raw : resolveAssetUrl(raw);
  if (!resolvedUrl) return null;
  try {
    const response = await fetch(resolvedUrl, { credentials: 'include' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca gambar'));
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;

    const dims = await new Promise<{ width: number; height: number }>(
      (resolve) => {
        const img = new Image();
        img.onload = () =>
          resolve({
            width: img.naturalWidth || 300,
            height: img.naturalHeight || 300,
          });
        img.onerror = () => resolve({ width: 300, height: 300 });
        img.src = dataUrl;
      }
    );

    const format: 'PNG' | 'JPEG' = dataUrl.startsWith('data:image/png')
      ? 'PNG'
      : 'JPEG';
    return {
      dataUrl,
      format,
      width: dims.width,
      height: dims.height,
    };
  } catch {
    return null;
  }
}

function drawFittedImage(
  doc: jsPDF,
  img: LoadedImageInfo,
  boxX: number,
  boxY: number,
  maxW: number,
  maxH: number
): void {
  const ratio = img.width / Math.max(1, img.height);
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  const x = boxX + (maxW - w) / 2;
  const y = boxY + (maxH - h) / 2;
  doc.addImage(img.dataUrl, img.format, x, y, w, h);
}

function drawKopHeader(
  doc: jsPDF,
  kop: SppdKopContext,
  marginX: number,
  pageWidth: number,
  pemdaImg: LoadedImageInfo | null,
  schoolImg: LoadedImageInfo | null
): number {
  const contentW = pageWidth - marginX * 2;
  const centerX = pageWidth / 2;
  const y = 10;

  if (pemdaImg) {
    drawFittedImage(doc, pemdaImg, marginX + 1, y, 17, 20);
  }
  if (schoolImg) {
    drawFittedImage(doc, schoolImg, pageWidth - marginX - 18, y, 17, 20);
  }

  const pemdaCity = (kop.city || 'KOTA BEKASI').trim().toUpperCase();
  const headerGov = pemdaCity.startsWith('PEMERINTAH')
    ? pemdaCity
    : `PEMERINTAH ${pemdaCity}`;
  const headerDept = (kop.department || 'DINAS PENDIDIKAN')
    .trim()
    .toUpperCase();
  const schoolName = (kop.schoolName || 'NAMA SEKOLAH').trim().toUpperCase();
  const addressLine = (kop.address || formatCityDisplay(kop.city || '')).trim();

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text(headerGov, centerX, y + 3.8, { align: 'center' });

  doc.setFontSize(10);
  doc.text(headerDept, centerX, y + 8.3, { align: 'center' });

  doc.setFontSize(14);
  const schoolLines = doc.splitTextToSize(schoolName, contentW - 42) as string[];
  doc.text(schoolLines[0] || schoolName, centerX, y + 13.8, {
    align: 'center',
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  const addrLines = doc.splitTextToSize(addressLine, contentW - 40) as string[];
  doc.text(addrLines.slice(0, 2), centerX, y + 18.1, { align: 'center' });

  const dividerY = y + 21.8 + (addrLines.length > 1 ? 2.6 : 0);
  doc.setDrawColor(27, 52, 41);
  doc.setLineWidth(0.35);
  doc.line(marginX, dividerY, pageWidth - marginX, dividerY);
  doc.setLineWidth(0.85);
  doc.line(marginX, dividerY + 1.1, pageWidth - marginX, dividerY + 1.1);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);

  return dividerY + 4.8;
}

function drawSignatureDots(
  doc: jsPDF,
  numberLabel: number,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const numStr = `${numberLabel}. `;
  const paddingX = 2.2;
  const lineY = y + h - 2.3;
  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(35, 35, 35);
  doc.text(numStr, x + paddingX, lineY);
  const numW = doc.getTextWidth(numStr);
  const startX = x + paddingX + numW;
  const endX = x + w - paddingX;
  if (endX > startX + 4) {
    doc.setDrawColor(110, 110, 110);
    doc.setLineWidth(0.22);
    doc.setLineDashPattern([0.65, 0.75], 0);
    doc.line(startX, lineY, endX, lineY);
    doc.setLineDashPattern([], 0);
  }
}

export function buildSafePdfFilename(
  groups: RaporAttendanceClassGroup[],
  academicYear: string,
  semester: SchoolSemester
): string {
  const ayClean = (academicYear || '').replace(/[^\d]+/g, '-').replace(/^-|-$/g, '');
  const classTag =
    groups.length === 1
      ? `Kelas_${groups[0].rombel.replace(/[^a-zA-Z0-9_-]+/g, '_')}`
      : 'Semua_Kelas';
  return `Daftar_Hadir_Pengambilan_Rapor_${classTag}_${ayClean}_${semester}.pdf`;
}

export async function generateRaporAttendancePdf(
  groups: RaporAttendanceClassGroup[],
  kop: SppdKopContext,
  options: RaporAttendancePdfOptions
): Promise<void> {
  if (groups.length === 0) {
    throw new Error('Tidak ada data kelas untuk dicetak.');
  }

  const format: 'a4' | [number, number] =
    options.paperSize === 'F4' ? [215, 330] : 'a4';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentW = pageWidth - marginX * 2;
  const centerX = pageWidth / 2;

  const [pemdaImg, schoolImg, ttdImg, stempelImg] = await Promise.all([
    options.showKop
      ? loadImageForPdf(kop.logoPemdaUrl || DEFAULT_PEMDA_LOGO)
      : Promise.resolve(null),
    options.showKop
      ? loadImageForPdf(kop.logoUrl || DEFAULT_SCHOOL_LOGO)
      : Promise.resolve(null),
    options.showPrincipalSignatureImg
      ? loadImageForPdf(kop.ttdUrl)
      : Promise.resolve(null),
    options.showPrincipalSignatureImg
      ? loadImageForPdf(kop.stempelUrl)
      : Promise.resolve(null),
  ]);

  const titleLine = (
    options.titleText || 'DAFTAR HADIR PENGAMBILAN RAPOR'
  ).toUpperCase();
  const formattedDayDate = options.distributionDate
    ? formatIndonesianDayAndDate(options.distributionDate)
    : '........................................';
  const formattedDateOnly = options.distributionDate
    ? formatIndonesianDateOnly(options.distributionDate)
    : '........................';
  const cityText = formatCityDisplay(
    options.cityLabel || kop.city || 'Kota Bekasi'
  );
  const rowMinH = options.rowHeightMode === 'LEGA' ? 12.2 : 9.4;

  groups.forEach((group, groupIdx) => {
    if (groupIdx > 0) {
      doc.addPage(format, 'portrait');
    }

    let cursorY = options.showKop
      ? drawKopHeader(doc, kop, marginX, pageWidth, pemdaImg, schoolImg)
      : 14;

    // Formal Title Block
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(titleLine, centerX, cursorY + 1, { align: 'center' });

    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `TAHUN PELAJARAN ${options.academicYear}  ·  SEMESTER ${options.semester.toUpperCase()}`,
      centerX,
      cursorY + 5.8,
      { align: 'center' }
    );
    cursorY += 10.5;

    // Two-column metadata block
    doc.setFontSize(9);
    const leftLabelX = marginX;
    const leftColonX = marginX + 24;
    const leftValX = marginX + 26.5;

    const rightLabelX = marginX + contentW * 0.56;
    const rightColonX = rightLabelX + 24;
    const rightValX = rightColonX + 2.5;

    const drawMetaRow = (
      y: number,
      lLabel: string,
      lVal: string,
      rLabel: string,
      rVal: string
    ) => {
      doc.setFont('times', 'normal');
      doc.text(lLabel, leftLabelX, y);
      doc.text(':', leftColonX, y);
      doc.setFont('times', 'bold');
      doc.text(lVal, leftValX, y);

      doc.setFont('times', 'normal');
      doc.text(rLabel, rightLabelX, y);
      doc.text(':', rightColonX, y);
      doc.setFont('times', 'bold');
      doc.text(rVal, rightValX, y);
    };

    drawMetaRow(
      cursorY,
      'Kelas / Rombel',
      group.rombel || '-',
      'Hari / Tanggal',
      formattedDayDate
    );
    cursorY += 4.8;
    drawMetaRow(
      cursorY,
      'Wali Kelas',
      group.homeroomTeacherName || '....................................',
      'Jumlah Siswa',
      `${group.students.length} Orang`
    );
    cursorY += 4.6;
    doc.setFont('times', 'normal');
    doc.text('NIP', leftLabelX, cursorY);
    doc.text(':', leftColonX, cursorY);
    doc.setFont('times', 'bold');
    doc.text(
      group.homeroomTeacherNip?.trim() || '...............................',
      leftValX,
      cursorY
    );
    cursorY += 4.2;

    // Compute balanced column widths so total === contentW
    const noW = 9;
    const nisnW = options.showNisn ? 24 : 0;
    const notesW = options.showNotes ? 18 : 0;
    const sigTotalW = options.signatureStyle === 'ZIGZAG' ? 50 : 38;
    const remainingW = contentW - noW - nisnW - notesW - sigTotalW;
    const nameW = Math.round(remainingW * 0.56 * 10) / 10;
    const parentW = Math.max(28, Math.round((remainingW - nameW) * 10) / 10);

    // Header & column config
    const headRow: RowInput = [
      { content: 'NO', styles: { halign: 'center', valign: 'middle' } },
      { content: 'NAMA SISWA', styles: { halign: 'center', valign: 'middle' } },
    ];
    if (options.showNisn) {
      headRow.push({
        content: 'NISN',
        styles: { halign: 'center', valign: 'middle' },
      });
    }
    headRow.push({
      content: 'NAMA ORANG TUA / WALI',
      styles: { halign: 'center', valign: 'middle' },
    });
    if (options.signatureStyle === 'ZIGZAG') {
      headRow.push({
        content: 'TANDA TANGAN',
        colSpan: 2,
        styles: { halign: 'center', valign: 'middle' },
      });
    } else {
      headRow.push({
        content: 'TANDA TANGAN',
        styles: { halign: 'center', valign: 'middle' },
      });
    }
    if (options.showNotes) {
      headRow.push({
        content: 'KET.',
        styles: { halign: 'center', valign: 'middle' },
      });
    }

    const sigStartColIdx = 2 + (options.showNisn ? 1 : 0) + 1;
    const sigColCount = options.signatureStyle === 'ZIGZAG' ? 2 : 1;

    const columnStyles: Record<number, { cellWidth: number; halign?: 'left' | 'center' | 'right' }> = {};
    let ci = 0;
    columnStyles[ci++] = { cellWidth: noW, halign: 'center' };
    columnStyles[ci++] = { cellWidth: nameW, halign: 'left' };
    if (options.showNisn) {
      columnStyles[ci++] = { cellWidth: nisnW, halign: 'center' };
    }
    columnStyles[ci++] = { cellWidth: parentW, halign: 'left' };
    if (options.signatureStyle === 'ZIGZAG') {
      const half = sigTotalW / 2;
      columnStyles[ci++] = { cellWidth: half, halign: 'left' };
      columnStyles[ci++] = { cellWidth: half, halign: 'left' };
    } else {
      columnStyles[ci++] = { cellWidth: sigTotalW, halign: 'left' };
    }
    if (options.showNotes) {
      columnStyles[ci++] = { cellWidth: notesW, halign: 'center' };
    }

    const bodyRows: RowInput[] = group.students.map((st, idx) => {
      const row: RowInput = [
        String(idx + 1),
        (st.studentName || '').toUpperCase(),
      ];
      if (options.showNisn) {
        row.push(st.nisn || st.nipd || '-');
      }
      row.push(''); // Blank parent/guardian name for neat handwriting
      if (options.signatureStyle === 'ZIGZAG') {
        row.push('');
        row.push('');
      } else {
        row.push('');
      }
      if (options.showNotes) {
        row.push('');
      }
      return row;
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 12, bottom: 14 },
      tableWidth: contentW,
      head: [headRow],
      body: bodyRows,
      showHead: 'everyPage',
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 8.5,
        textColor: [0, 0, 0],
        lineColor: [30, 30, 30],
        lineWidth: 0.22,
        cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
        valign: 'middle',
        minCellHeight: rowMinH,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [232, 238, 246],
        textColor: [18, 32, 54],
        fontStyle: 'bold',
        fontSize: 8.2,
        minCellHeight: 8.5,
        lineColor: [30, 30, 30],
        lineWidth: 0.28,
      },
      alternateRowStyles: {
        fillColor: [252, 253, 254],
      },
      columnStyles,
      didDrawCell: (data) => {
        if (data.section !== 'body') return;
        const rowNumber = data.row.index + 1;
        if (options.signatureStyle === 'ZIGZAG') {
          const isOdd = rowNumber % 2 === 1;
          if (data.column.index === sigStartColIdx && isOdd) {
            drawSignatureDots(
              doc,
              rowNumber,
              data.cell.x,
              data.cell.y,
              data.cell.width,
              data.cell.height
            );
          } else if (data.column.index === sigStartColIdx + 1 && !isOdd) {
            drawSignatureDots(
              doc,
              rowNumber,
              data.cell.x,
              data.cell.y,
              data.cell.width,
              data.cell.height
            );
          }
        } else if (
          sigColCount === 1 &&
          data.column.index === sigStartColIdx
        ) {
          drawSignatureDots(
            doc,
            rowNumber,
            data.cell.x,
            data.cell.y,
            data.cell.width,
            data.cell.height
          );
        }
      },
    });

    const lastAutoTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } })
      .lastAutoTable;
    let sigY = (lastAutoTable?.finalY ?? cursorY + 20) + 7;

    // Ensure signature block stays neatly on one page
    if (sigY + 42 > pageHeight - 12) {
      doc.addPage(format, 'portrait');
      sigY = 20;
    }

    // Compact summary line
    doc.setFont('times', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    doc.text(
      `Catatan: Orang tua/wali yang telah menerima buku rapor dimohon menandatangani pada kolom tanda tangan sesuai nomor urut siswa.`,
      marginX,
      sigY
    );
    sigY += 6;

    doc.setTextColor(0, 0, 0);
    const leftSigCenterX = marginX + contentW * 0.24;
    const rightSigCenterX = marginX + contentW * 0.76;

    doc.setFont('times', 'normal');
    doc.setFontSize(9.2);
    doc.text('Mengetahui,', leftSigCenterX, sigY, { align: 'center' });
    doc.text(
      kop.principalPosition?.trim() || 'Kepala Sekolah',
      leftSigCenterX,
      sigY + 4.4,
      { align: 'center' }
    );

    doc.text(
      `${cityText}, ${formattedDateOnly}`,
      rightSigCenterX,
      sigY,
      { align: 'center' }
    );
    doc.text(
      `Wali Kelas ${group.rombel || ''}`.trim(),
      rightSigCenterX,
      sigY + 4.4,
      { align: 'center' }
    );

    // Optional Principal stamp + signature images
    if (options.showPrincipalSignatureImg) {
      if (stempelImg) {
        drawFittedImage(doc, stempelImg, leftSigCenterX - 24, sigY + 4.5, 22, 22);
      }
      if (ttdImg) {
        drawFittedImage(doc, ttdImg, leftSigCenterX - 15, sigY + 5.5, 30, 18);
      }
    }

    const nameY = sigY + 25.5;
    const drawUnderlinedName = (name: string, cx: number) => {
      const display = name.trim() || '........................................';
      doc.setFont('times', name.trim() ? 'bold' : 'normal');
      doc.setFontSize(9.2);
      doc.text(display, cx, nameY, { align: 'center' });
      if (name.trim()) {
        const w = doc.getTextWidth(display);
        doc.setLineWidth(0.28);
        doc.setDrawColor(0, 0, 0);
        doc.line(cx - w / 2, nameY + 0.8, cx + w / 2, nameY + 0.8);
      }
    };

    drawUnderlinedName(kop.principalName || '', leftSigCenterX);
    drawUnderlinedName(group.homeroomTeacherName || '', rightSigCenterX);

    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    const pNip = (kop.principalNip || '').trim();
    const wNip = (group.homeroomTeacherNip || '').trim();
    doc.text(
      pNip ? `NIP. ${pNip}` : 'NIP. ...............................',
      leftSigCenterX,
      nameY + 4.4,
      { align: 'center' }
    );
    doc.text(
      wNip ? `NIP. ${wNip}` : 'NIP. ...............................',
      rightSigCenterX,
      nameY + 4.4,
      { align: 'center' }
    );
  });

  // Page numbers at bottom right
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 110);
    doc.text(
      `Daftar Hadir Pengambilan Rapor · TA ${options.academicYear} ${options.semester}`,
      marginX,
      pageHeight - 6.5
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 6.5,
      { align: 'right' }
    );
  }

  doc.save(
    buildSafePdfFilename(groups, options.academicYear, options.semester)
  );
}
