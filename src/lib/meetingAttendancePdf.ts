import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { SppdKopContext } from '../types/sppd';
import type { SchoolPaperSize } from '../types/settings';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
} from './sppdHelpers';
import { resolveAssetUrl } from './authApi';

export type MeetingRoleGroup =
  | 'KEPALA_SEKOLAH'
  | 'GURU_PNS'
  | 'GURU_PPPK'
  | 'GURU_LAINNYA'
  | 'TENDIK'
  | 'PENJAGA'
  | 'MANUAL';

export const MEETING_ROLE_GROUP_ORDER: Record<MeetingRoleGroup, number> = {
  KEPALA_SEKOLAH: 1,
  GURU_PNS: 2,
  GURU_PPPK: 3,
  GURU_LAINNYA: 4,
  TENDIK: 5,
  PENJAGA: 6,
  MANUAL: 7,
};

export const MEETING_ROLE_GROUP_LABELS: Record<MeetingRoleGroup, string> = {
  KEPALA_SEKOLAH: 'Kepala Sekolah / Plt.',
  GURU_PNS: 'Guru PNS',
  GURU_PPPK: 'Guru PPPK / P3K',
  GURU_LAINNYA: 'Guru Lainnya',
  TENDIK: 'Tendik',
  PENJAGA: 'Penjaga Sekolah',
  MANUAL: 'Tamu / Manual',
};

export type MeetingSignatureStyle = 'ZIGZAG' | 'SINGLE';
export type MeetingRowHeight = 'STANDAR' | 'LEGA';

export interface MeetingAttendancePerson {
  id: string;
  name: string;
  nip: string;
  positionLabel: string;
  group: MeetingRoleGroup;
  statusLabel: string;
  isBlankRow?: boolean;
}

export interface MeetingAttendancePdfOptions {
  titleText: string;
  meetingDate: string; // YYYY-MM-DD or ''
  meetingTime: string;
  location: string;
  agenda: string;
  cityLabel: string;
  paperSize: SchoolPaperSize;
  signatureStyle: MeetingSignatureStyle;
  rowHeightMode: MeetingRowHeight;
  showKop: boolean;
  showNip: boolean;
  showStatus: boolean;
  showNotes: boolean;
  showPrincipalSignatureImg: boolean;
  principalLabelOverride?: string;
  principalNameOverride?: string;
  principalNipOverride?: string;
  notulisName?: string;
  notulisNip?: string;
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

export function buildMeetingAttendanceFilename(meetingDate: string): string {
  const tag = (meetingDate || 'rapat').replace(/[^0-9a-zA-Z_-]+/g, '-');
  return `Daftar_Hadir_Rapat_Sekolah_${tag}.pdf`;
}

export async function generateMeetingAttendancePdf(
  attendees: MeetingAttendancePerson[],
  kop: SppdKopContext,
  options: MeetingAttendancePdfOptions
): Promise<void> {
  if (attendees.length === 0) {
    throw new Error('Tidak ada peserta rapat untuk dicetak.');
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
    options.titleText || 'DAFTAR HADIR RAPAT SEKOLAH'
  ).toUpperCase();
  const formattedDayDate = options.meetingDate
    ? formatIndonesianDayAndDate(options.meetingDate)
    : '........................................';
  const formattedDateOnly = options.meetingDate
    ? formatIndonesianDateOnly(options.meetingDate)
    : '........................';
  const cityText = formatCityDisplay(
    options.cityLabel || kop.city || 'Kota Bekasi'
  );
  const rowMinH = options.rowHeightMode === 'LEGA' ? 12.2 : 9.4;

  let cursorY = options.showKop
    ? drawKopHeader(doc, kop, marginX, pageWidth, pemdaImg, schoolImg)
    : 14;

  // Title Block
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text(titleLine, centerX, cursorY + 1, { align: 'center' });
  const titleW = doc.getTextWidth(titleLine);
  doc.setLineWidth(0.32);
  doc.line(centerX - titleW / 2, cursorY + 1.8, centerX + titleW / 2, cursorY + 1.8);
  cursorY += 7.2;

  // Metadata 2-column block
  const namedCount = attendees.filter((p) => !p.isBlankRow).length;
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
    'Hari / Tanggal',
    formattedDayDate,
    'Waktu / Pukul',
    options.meetingTime?.trim() || '..............................'
  );
  cursorY += 4.8;
  drawMetaRow(
    cursorY,
    'Tempat',
    options.location?.trim() || (kop.schoolName || '..............................'),
    'Jumlah Peserta',
    `${namedCount} Orang`
  );
  cursorY += 4.8;

  // Agenda full-width line
  doc.setFont('times', 'normal');
  doc.text('Agenda / Acara', leftLabelX, cursorY);
  doc.text(':', leftColonX, cursorY);
  doc.setFont('times', 'bold');
  const agendaText = options.agenda?.trim() || '............................................................................';
  const agendaLines = doc.splitTextToSize(agendaText, contentW - 28) as string[];
  doc.text(agendaLines.slice(0, 2), leftValX, cursorY);
  cursorY += agendaLines.length > 1 ? 8.2 : 4.8;

  // Column widths
  const noW = 9;
  const statusW = options.showStatus ? 24 : 0;
  const notesW = options.showNotes ? 16 : 0;
  const sigTotalW = options.signatureStyle === 'ZIGZAG' ? 48 : 36;
  const remainingW = contentW - noW - statusW - notesW - sigTotalW;
  const nameW = Math.round(remainingW * 0.6 * 10) / 10;
  const roleW = Math.max(28, Math.round((remainingW - nameW) * 10) / 10);

  const headRow: RowInput = [
    { content: 'NO', styles: { halign: 'center', valign: 'middle' } },
    {
      content: options.showNip ? 'NAMA LENGKAP / NIP' : 'NAMA LENGKAP',
      styles: { halign: 'center', valign: 'middle' },
    },
    {
      content: 'JABATAN / UNSUR',
      styles: { halign: 'center', valign: 'middle' },
    },
  ];
  if (options.showStatus) {
    headRow.push({
      content: 'STATUS',
      styles: { halign: 'center', valign: 'middle' },
    });
  }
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

  const sigStartColIdx = 3 + (options.showStatus ? 1 : 0);

  const columnStyles: Record<
    number,
    { cellWidth: number; halign?: 'left' | 'center' | 'right' }
  > = {};
  let ci = 0;
  columnStyles[ci++] = { cellWidth: noW, halign: 'center' };
  columnStyles[ci++] = { cellWidth: nameW, halign: 'left' };
  columnStyles[ci++] = { cellWidth: roleW, halign: 'center' };
  if (options.showStatus) {
    columnStyles[ci++] = { cellWidth: statusW, halign: 'center' };
  }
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

  const bodyRows: RowInput[] = attendees.map((p, idx) => {
    const displayName = p.isBlankRow
      ? ''
      : options.showNip && p.nip.trim()
        ? `${p.name}\nNIP. ${p.nip.trim()}`
        : p.name;

    const row: RowInput = [
      String(idx + 1),
      displayName,
      p.isBlankRow ? '' : p.positionLabel || MEETING_ROLE_GROUP_LABELS[p.group],
    ];
    if (options.showStatus) {
      row.push(p.isBlankRow ? '' : p.statusLabel || '-');
    }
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
      cellPadding: { top: 1.6, right: 2, bottom: 1.6, left: 2 },
      valign: 'middle',
      minCellHeight: rowMinH,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [232, 238, 246],
      textColor: [18, 32, 54],
      fontStyle: 'bold',
      fontSize: 8.1,
      minCellHeight: 8.5,
      lineColor: [30, 30, 30],
      lineWidth: 0.28,
    },
    alternateRowStyles: {
      fillColor: [252, 253, 254],
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        const p = attendees[data.row.index];
        if (p && p.group === 'KEPALA_SEKOLAH' && !p.isBlankRow) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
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
      } else if (data.column.index === sigStartColIdx) {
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
  let sigY = (lastAutoTable?.finalY ?? cursorY + 20) + 8;

  if (sigY + 40 > pageHeight - 12) {
    doc.addPage(format, 'portrait');
    sigY = 20;
  }

  const headAttendee = attendees.find(
    (a) => a.group === 'KEPALA_SEKOLAH' && !a.isBlankRow
  );
  const principalLabel =
    options.principalLabelOverride?.trim() ||
    headAttendee?.positionLabel?.trim() ||
    kop.principalPosition?.trim() ||
    'Kepala Sekolah';
  const principalName =
    options.principalNameOverride?.trim() ||
    headAttendee?.name?.trim() ||
    kop.principalName?.trim() ||
    '';
  const principalNip =
    options.principalNipOverride?.trim() ||
    headAttendee?.nip?.trim() ||
    kop.principalNip?.trim() ||
    '';

  const leftSigCenterX = marginX + contentW * 0.24;
  const rightSigCenterX = marginX + contentW * 0.76;

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'normal');
  doc.setFontSize(9.2);
  doc.text('Mengetahui,', leftSigCenterX, sigY, { align: 'center' });
  doc.text(principalLabel, leftSigCenterX, sigY + 4.4, { align: 'center' });

  doc.text(`${cityText}, ${formattedDateOnly}`, rightSigCenterX, sigY, {
    align: 'center',
  });
  doc.text('Notulis / Sekretaris Rapat,', rightSigCenterX, sigY + 4.4, {
    align: 'center',
  });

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

  drawUnderlinedName(principalName, leftSigCenterX);
  drawUnderlinedName(options.notulisName || '', rightSigCenterX);

  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    principalNip ? `NIP. ${principalNip}` : 'NIP. ...............................',
    leftSigCenterX,
    nameY + 4.4,
    { align: 'center' }
  );
  doc.text(
    options.notulisNip?.trim()
      ? `NIP. ${options.notulisNip.trim()}`
      : 'NIP. ...............................',
    rightSigCenterX,
    nameY + 4.4,
    { align: 'center' }
  );

  // Page footer numbering
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 110);
    doc.text(
      `Daftar Hadir Rapat Sekolah · ${formattedDateOnly}`,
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

  doc.save(buildMeetingAttendanceFilename(options.meetingDate));
}
