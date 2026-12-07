import { jsPDF } from 'jspdf';
import {
  DEFAULT_SPPD_ATTENTION_TEXT,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdInputPayload,
  type SppdKopContext,
  type SppdTransitStage,
} from '../types/sppd';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
  resolveSyncedBackPageStage1,
} from './sppdHelpers';
import { resolveAssetUrl } from './authApi';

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
  let y = 13;

  if (pemdaImg) {
    drawFittedImage(doc, pemdaImg, marginX + 1, y - 1, 18, 22);
  }
  if (schoolImg) {
    drawFittedImage(
      doc,
      schoolImg,
      pageWidth - marginX - 19,
      y - 1,
      18,
      22
    );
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
  doc.setFontSize(11.5);
  doc.text(headerGov, centerX, y + 3.5, { align: 'center' });

  doc.setFontSize(11);
  doc.text(headerDept, centerX, y + 8.5, { align: 'center' });

  doc.setFontSize(15.5);
  const schoolLines = doc.splitTextToSize(schoolName, contentW - 44) as string[];
  doc.text(schoolLines[0] || schoolName, centerX, y + 14.5, {
    align: 'center',
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  const addrLines = doc.splitTextToSize(addressLine, contentW - 42) as string[];
  doc.text(addrLines.slice(0, 2), centerX, y + 19.2, { align: 'center' });

  const dividerY = y + 23.5 + (addrLines.length > 1 ? 2.5 : 0);
  doc.setDrawColor(32, 68, 128);
  doc.setLineWidth(0.45);
  doc.line(marginX, dividerY, pageWidth - marginX, dividerY);
  doc.setLineWidth(0.85);
  doc.line(marginX, dividerY + 1.2, pageWidth - marginX, dividerY + 1.2);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.25);

  return dividerY + 5.5;
}

export async function generateSppdPdf(
  sppd: SppdInputPayload,
  kop: SppdKopContext
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const marginX = 14;
  const contentW = pageWidth - marginX * 2; // 182 mm

  const [pemdaImg, schoolImg, ttdImg, stempelImg] = await Promise.all([
    sppd.showKop
      ? loadImageForPdf(kop.logoPemdaUrl || DEFAULT_PEMDA_LOGO)
      : Promise.resolve(null),
    sppd.showKop
      ? loadImageForPdf(kop.logoUrl || DEFAULT_SCHOOL_LOGO)
      : Promise.resolve(null),
    sppd.showSignatureAssets
      ? loadImageForPdf(kop.ttdUrl)
      : Promise.resolve(null),
    sppd.showSignatureAssets
      ? loadImageForPdf(kop.stempelUrl)
      : Promise.resolve(null),
  ]);

  // =========================================================================
  // HALAMAN 1 (DEPAN)
  // =========================================================================
  let y = sppd.showKop
    ? drawKopHeader(doc, kop, marginX, pageWidth, pemdaImg, schoolImg)
    : 18;

  // Metadata top-right block
  const metaLabelX = marginX + 86;
  const metaColonX = marginX + 116;
  const metaValueX = marginX + 119;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('Lembar ke', metaLabelX, y);
  doc.text(':', metaColonX, y);
  doc.text(sppd.sheetNumber || '01', metaValueX, y);
  y += 4.3;

  doc.text('Kode No', metaLabelX, y);
  doc.text(':', metaColonX, y);
  doc.text(sppd.codeNumber || '', metaValueX, y);
  y += 4.3;

  doc.text('Nomor', metaLabelX, y);
  doc.text(':', metaColonX, y);
  doc.text(sppd.sppdNumber || '', metaValueX, y);
  y += 6.5;

  // Document Title
  const titleText = 'SURAT PERINTAH PERJALANAN DINAS';
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text(titleText, pageWidth / 2, y, { align: 'center' });
  const titleW = doc.getTextWidth(titleText);
  doc.setLineWidth(0.35);
  doc.line(
    pageWidth / 2 - titleW / 2,
    y + 0.9,
    pageWidth / 2 + titleW / 2,
    y + 0.9
  );
  y += 4.2;

  // Main Table Geometry
  const tableTop = y;
  const col1W = 8; // No (1..10)
  const col2W = 78; // Label
  const col3W = contentW - col1W - col2W; // 96mm
  const x0 = marginX;
  const x1 = x0 + col1W;
  const x2 = x1 + col2W;
  const x3 = x2 + col3W;
  const lineH = 4.1;

  const drawSingleRow = (
    num: string,
    labelLines: string[],
    valueText: string,
    minHeight = 7.2
  ) => {
    doc.setFontSize(9.5);
    doc.setFont('times', 'normal');
    const valLines = doc.splitTextToSize(
      valueText || '',
      col3W - 8
    ) as string[];
    const rowsCount = Math.max(labelLines.length, valLines.length, 1);
    const h = Math.max(minHeight, rowsCount * lineH + 3.2);

    doc.setLineWidth(0.25);
    doc.rect(x0, y, col1W, h);
    doc.rect(x1, y, col2W, h);
    doc.rect(x2, y, col3W, h);

    doc.setFont('times', 'bold');
    doc.text(num, x0 + col1W / 2, y + 4.4, { align: 'center' });

    doc.setFont('times', 'normal');
    doc.text(labelLines, x1 + 2, y + 4.4);
    doc.text(':', x2 + 2, y + 4.4);
    doc.text(valLines, x2 + 5.5, y + 4.4);

    y += h;
  };

  // Row 1
  drawSingleRow(
    '1',
    doc.splitTextToSize(
      'Pejabat berwenang yang memberi perintah',
      col2W - 4
    ) as string[],
    sppd.authorizingOfficer
  );

  // Row 2
  const empDisplay = sppd.employeeNip
    ? `${sppd.employeeName}\nNIP. ${sppd.employeeNip}`
    : sppd.employeeName;
  drawSingleRow(
    '2',
    doc.splitTextToSize(
      'Nama/NIP Pegawai yang melaksanakan Perjalanan Dinas',
      col2W - 4
    ) as string[],
    empDisplay
  );

  // Row 3 (a, b, c)
  {
    const r3Top = y;
    const subItems = [
      {
        letter: 'a',
        label: 'Pangkat dan Golongan ruang gaji\nMenurut PP Nomor 6 tahun 1977',
        val: sppd.rankGrade || '-',
      },
      {
        letter: 'b',
        label: 'Jabatan/ Instansi',
        val: sppd.positionInstitution || '',
      },
      {
        letter: 'c',
        label: 'Tingkat biaya perjalanan dinas',
        val: sppd.travelCostLevel || '',
      },
    ];
    let innerOffset = 0;
    doc.setFontSize(9.5);
    const prepared = subItems.map((sub) => {
      const lLines = doc.splitTextToSize(sub.label, col2W - 9) as string[];
      const vLines = doc.splitTextToSize(sub.val, col3W - 12) as string[];
      const subH = Math.max(lLines.length, vLines.length, 1) * lineH + 1.8;
      const startOffset = innerOffset;
      innerOffset += subH;
      return { ...sub, lLines, vLines, startOffset };
    });
    const totalH = Math.max(18, innerOffset + 2);
    doc.rect(x0, r3Top, col1W, totalH);
    doc.rect(x1, r3Top, col2W, totalH);
    doc.rect(x2, r3Top, col3W, totalH);

    doc.setFont('times', 'bold');
    doc.text('3', x0 + col1W / 2, r3Top + 4.4, { align: 'center' });
    doc.setFont('times', 'normal');
    for (const item of prepared) {
      const sy = r3Top + 4.2 + item.startOffset;
      doc.text(item.letter, x1 + 2, sy);
      doc.text(item.lLines, x1 + 6.5, sy);
      doc.text(':', x2 + 2, sy);
      doc.text(item.letter, x2 + 5.2, sy);
      doc.text(item.vLines, x2 + 9.5, sy);
    }
    y += totalH;
  }

  // Row 4
  drawSingleRow(
    '4',
    doc.splitTextToSize('Maksud Perjalanan Dinas', col2W - 4) as string[],
    sppd.purpose,
    9.5
  );

  // Row 5
  drawSingleRow(
    '5',
    doc.splitTextToSize(
      'Alat angkutan yang dipergunakan',
      col2W - 4
    ) as string[],
    sppd.transportMode
  );

  // Row 6 (a, b)
  {
    const r6Top = y;
    const subItems = [
      { letter: 'a', label: 'Tempat berangkat', val: sppd.departurePlace || '' },
      { letter: 'b', label: 'Tempat tujuan', val: sppd.destinationPlace || '' },
    ];
    let innerOffset = 0;
    doc.setFontSize(9.5);
    const prepared = subItems.map((sub) => {
      const lLines = doc.splitTextToSize(sub.label, col2W - 9) as string[];
      const vLines = doc.splitTextToSize(sub.val, col3W - 12) as string[];
      const subH = Math.max(lLines.length, vLines.length, 1) * lineH + 2;
      const startOffset = innerOffset;
      innerOffset += subH;
      return { ...sub, lLines, vLines, startOffset };
    });
    const totalH = Math.max(13, innerOffset + 2);
    doc.rect(x0, r6Top, col1W, totalH);
    doc.rect(x1, r6Top, col2W, totalH);
    doc.rect(x2, r6Top, col3W, totalH);

    doc.setFont('times', 'bold');
    doc.text('6', x0 + col1W / 2, r6Top + 4.4, { align: 'center' });
    doc.setFont('times', 'normal');
    for (const item of prepared) {
      const sy = r6Top + 4.3 + item.startOffset;
      doc.text(item.letter, x1 + 2, sy);
      doc.text(item.lLines, x1 + 6.5, sy);
      doc.text(':', x2 + 2, sy);
      doc.text(item.letter, x2 + 5.2, sy);
      doc.text(item.vLines, x2 + 9.5, sy);
    }
    y += totalH;
  }

  // Row 7 (a, b, c)
  {
    const r7Top = y;
    const subItems = [
      {
        letter: 'a',
        label: 'Lamanya Perjalanan Dinas',
        val: sppd.durationText || `${sppd.durationDays || 1} Hari`,
      },
      {
        letter: 'b',
        label: 'Tanggal berangkat',
        val: formatIndonesianDayAndDate(sppd.departureDate),
      },
      {
        letter: 'c',
        label: 'Tanggal harus kembali/Tiba di tempat baru*)',
        val: formatIndonesianDayAndDate(sppd.returnDate),
      },
    ];
    let innerOffset = 0;
    doc.setFontSize(9.5);
    const prepared = subItems.map((sub) => {
      const lLines = doc.splitTextToSize(sub.label, col2W - 9) as string[];
      const vLines = doc.splitTextToSize(sub.val, col3W - 12) as string[];
      const subH = Math.max(lLines.length, vLines.length, 1) * lineH + 2;
      const startOffset = innerOffset;
      innerOffset += subH;
      return { ...sub, lLines, vLines, startOffset };
    });
    const totalH = Math.max(18, innerOffset + 2);
    doc.rect(x0, r7Top, col1W, totalH);
    doc.rect(x1, r7Top, col2W, totalH);
    doc.rect(x2, r7Top, col3W, totalH);

    doc.setFont('times', 'bold');
    doc.text('7', x0 + col1W / 2, r7Top + 4.4, { align: 'center' });
    doc.setFont('times', 'normal');
    for (const item of prepared) {
      const sy = r7Top + 4.3 + item.startOffset;
      doc.text(item.letter, x1 + 2, sy);
      doc.text(item.lLines, x1 + 6.5, sy);
      doc.text(':', x2 + 2, sy);
      doc.text(item.letter, x2 + 5.2, sy);
      doc.text(item.vLines, x2 + 9.5, sy);
    }
    y += totalH;
  }

  // Row 8 (Pengikut)
  {
    const r8Top = y;
    const followerRowsCount = Math.max(3, sppd.followers.length);
    const headerH = 5.4;
    const rowStep = 4.6;
    const totalH = headerH + followerRowsCount * rowStep + 2.2;

    doc.rect(x0, r8Top, col1W, totalH);
    doc.rect(x1, r8Top, col2W, totalH);
    doc.rect(x2, r8Top, col3W, totalH);

    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.text('8', x0 + col1W / 2, r8Top + 4.2, { align: 'center' });

    doc.setFont('times', 'normal');
    doc.text('Pengikut', x1 + 2, r8Top + 4.2);
    doc.text('Nama', x1 + 42, r8Top + 4.2);

    const birthX = x2 + 6;
    const ketX = x2 + 44;
    doc.text(':', x2 + 2, r8Top + 4.2);
    doc.text('Tanggal Lahir', birthX, r8Top + 4.2);
    doc.text('Keterangan', ketX, r8Top + 4.2);

    // Subtle boxed grid for Tanggal Lahir / Keterangan matching screenshot
    const boxTop = r8Top + headerH;
    const boxH = followerRowsCount * rowStep + 0.5;
    doc.setLineWidth(0.2);
    doc.rect(birthX - 1, boxTop, ketX - birthX - 1, boxH);
    doc.line(ketX - 2, boxTop, x3 - 2, boxTop);
    doc.line(x3 - 2, boxTop, x3 - 2, boxTop + boxH);
    doc.line(ketX - 2, boxTop + boxH, x3 - 2, boxTop + boxH);

    for (let idx = 0; idx < followerRowsCount; idx++) {
      const f = sppd.followers[idx];
      const ry = boxTop + 3.6 + idx * rowStep;
      doc.setFont('times', 'bold');
      doc.text(String(idx + 1), x1 + 3.5, ry);
      doc.setFont('times', 'normal');
      if (f?.name) {
        const nameSlice = (
          doc.splitTextToSize(f.name, col2W - 14) as string[]
        )[0];
        doc.text(nameSlice || '', x1 + 10, ry);
      }
      doc.text(':', x2 + 2, ry);
      if (f?.birthDate) {
        const bdSlice = (doc.splitTextToSize(f.birthDate, 34) as string[])[0];
        doc.text(bdSlice || '', birthX + 1, ry);
      }
      if (f?.notes) {
        const nSlice = (doc.splitTextToSize(f.notes, 48) as string[])[0];
        doc.text(nSlice || '', ketX, ry);
      }
    }
    doc.setLineWidth(0.25);
    y += totalH;
  }

  // Row 9 (Pembebanan Anggaran: a SKPD, b Kode Rekening)
  {
    const r9Top = y;
    const headerH = 4.8;
    const subItems = [
      { letter: 'a', label: 'SKPD', val: sppd.budgetSkpd || '' },
      {
        letter: 'b',
        label: 'Kode Rekening',
        val: sppd.budgetAccountCode || '',
      },
    ];
    let innerOffset = headerH;
    doc.setFontSize(9.5);
    const prepared = subItems.map((sub) => {
      const lLines = doc.splitTextToSize(sub.label, col2W - 9) as string[];
      const vLines = doc.splitTextToSize(sub.val, col3W - 12) as string[];
      const subH = Math.max(lLines.length, vLines.length, 1) * lineH + 1.8;
      const startOffset = innerOffset;
      innerOffset += subH;
      return { ...sub, lLines, vLines, startOffset };
    });
    const totalH = Math.max(17, innerOffset + 1.8);
    doc.rect(x0, r9Top, col1W, totalH);
    doc.rect(x1, r9Top, col2W, totalH);
    doc.rect(x2, r9Top, col3W, totalH);

    doc.setFont('times', 'bold');
    doc.text('9', x0 + col1W / 2, r9Top + 4.2, { align: 'center' });
    doc.setFont('times', 'normal');
    doc.text('Pembebanan  Anggaran', x1 + 2, r9Top + 4.2);

    for (const item of prepared) {
      const sy = r9Top + 4.2 + item.startOffset;
      doc.text(item.letter, x1 + 2, sy);
      doc.text(item.lLines, x1 + 6.5, sy);
      doc.text(':', x2 + 2, sy);
      doc.text(item.letter, x2 + 5.2, sy);
      doc.text(item.vLines, x2 + 9.5, sy);
    }
    y += totalH;
  }

  // Row 10 (Keterangan Lain-Lain)
  drawSingleRow(
    '10',
    ['Keterangan Lain-Lain'],
    sppd.otherNotes,
    7.4
  );

  // Outer crisp border around entire table
  doc.setLineWidth(0.45);
  doc.rect(x0, tableTop, contentW, y - tableTop);
  doc.setLineWidth(0.25);

  // Footer note & Dikeluarkan di / Tanggal
  y += 4.3;
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text('Coret Yang tidak perlu', x1, y);
  y += 4.2;

  const issuedLabelX = marginX + 60;
  const issuedColonX = marginX + 92;
  const issuedValX = marginX + 96;
  doc.setFontSize(9.5);
  doc.text('Dikeluarkan di', issuedLabelX, y);
  doc.text(':', issuedColonX, y);
  doc.text(sppd.issuedPlace || 'Bekasi', issuedValX, y);
  y += 4.4;

  const issuedDateStr = formatIndonesianDayAndDate(sppd.issuedDate);
  doc.text('Tanggal', issuedLabelX, y);
  doc.text(':', issuedColonX, y);
  doc.text(issuedDateStr, issuedValX, y);
  doc.setLineWidth(0.25);
  doc.line(issuedLabelX, y + 0.9, issuedValX + 20, y + 0.9);
  y += 6.5;

  // Signature block on bottom-right
  const sigCenterX = pageWidth - marginX - 34;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(sppd.signerPosition || 'Kepala Sekolah', sigCenterX, y, {
    align: 'center',
  });
  y += 4.3;
  if (kop.schoolName) {
    doc.text(kop.schoolName, sigCenterX, y, { align: 'center' });
  }

  const assetTopY = y + 1.5;
  if (sppd.showSignatureAssets) {
    if (stempelImg) {
      drawFittedImage(doc, stempelImg, sigCenterX - 24, assetTopY, 22, 18);
    }
    if (ttdImg) {
      drawFittedImage(doc, ttdImg, sigCenterX - 15, assetTopY + 1, 32, 16);
    }
  }

  const signerNameY = Math.min(280, assetTopY + 19.5);
  const signerName = (sppd.signerName || kop.principalName || '').trim();
  doc.setFont('times', 'bold');
  doc.text(signerName || '........................', sigCenterX, signerNameY, {
    align: 'center',
  });
  const sNameW = Math.max(
    42,
    doc.getTextWidth(signerName || '........................') + 6
  );
  doc.setLineWidth(0.35);
  doc.line(
    sigCenterX - sNameW / 2,
    signerNameY + 0.8,
    sigCenterX + sNameW / 2,
    signerNameY + 0.8
  );

  doc.setFont('times', 'normal');
  doc.text(
    `NIP. ${sppd.signerNip || kop.principalNip || ''}`,
    sigCenterX,
    signerNameY + 4.8,
    { align: 'center' }
  );

  // =========================================================================
  // HALAMAN 2 (BELAKANG) - DALAM 1 FILE PDF YANG SAMA
  // =========================================================================
  doc.addPage('a4', 'portrait');
  const p2Top = 14;
  let py = p2Top;
  const colHalf = contentW / 2; // 91 mm
  const p2Mid = marginX + colHalf;
  const p2Right = marginX + contentW;

  const drawStageTransitRow = (
    roman: string,
    stage: SppdTransitStage,
    rowH: number
  ) => {
    doc.setLineWidth(0.25);
    doc.rect(marginX, py, colHalf, rowH);
    doc.rect(p2Mid, py, colHalf, rowH);

    const lx = marginX + 2;
    const lTextX = marginX + 10;
    const lColonX = marginX + 35;
    const lValX = marginX + 38;

    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.text(roman, lx, py + 4.3);
    doc.text('Tiba Di', lTextX, py + 4.3);
    doc.text(':', lColonX, py + 4.3);
    if (stage.arrivedAt) {
      doc.text(
        (doc.splitTextToSize(stage.arrivedAt, colHalf - 40) as string[])[0] || '',
        lValX,
        py + 4.3
      );
    }

    doc.text('Pada Tanggal', lTextX, py + 8.6);
    doc.text(':', lColonX, py + 8.6);
    if (stage.arrivedDate) {
      doc.text(stage.arrivedDate, lValX, py + 8.6);
    }
    doc.text(stage.arrivedHeadTitle || 'Kepala', lTextX, py + 12.9);

    const leftSigX = marginX + colHalf / 2 + 2;
    const leftNameText =
      stage.arrivedHeadName?.trim() || '........................................';
    const leftNipText = `NIP. ${
      stage.arrivedHeadNip?.trim() || '........................................'
    }`;
    doc.setFont(
      'times',
      stage.arrivedHeadName?.trim() ? 'bold' : 'normal'
    );
    doc.text(leftNameText, leftSigX, py + rowH - 6.5, { align: 'center' });
    doc.setFont('times', 'normal');
    doc.text(leftNipText, leftSigX, py + rowH - 2.3, { align: 'center' });

    // Right column
    const rTextX = p2Mid + 6;
    const rColonX = p2Mid + 33;
    const rValX = p2Mid + 36;
    doc.text('Berangkat dari', rTextX, py + 4.3);
    doc.text(':', rColonX, py + 4.3);
    if (stage.departedFrom) {
      doc.text(
        (doc.splitTextToSize(stage.departedFrom, colHalf - 38) as string[])[0] || '',
        rValX,
        py + 4.3
      );
    }
    doc.text('Ke', rTextX, py + 8.3);
    doc.text(':', rColonX, py + 8.3);
    if (stage.departedTo) {
      doc.text(
        (doc.splitTextToSize(stage.departedTo, colHalf - 38) as string[])[0] || '',
        rValX,
        py + 8.3
      );
    }
    doc.text('Pada Tanggal', rTextX, py + 12.3);
    doc.text(':', rColonX, py + 12.3);
    if (stage.departedDate) {
      doc.text(stage.departedDate, rValX, py + 12.3);
    }
    doc.text(stage.departedHeadTitle || 'Kepala', rTextX, py + 16.3);

    const rightSigX = p2Mid + colHalf / 2 + 2;
    const rightNameText =
      stage.departedHeadName?.trim() ||
      '........................................';
    const rightNipText = `NIP. ${
      stage.departedHeadNip?.trim() || '........................................'
    }`;
    doc.setFont(
      'times',
      stage.departedHeadName?.trim() ? 'bold' : 'normal'
    );
    doc.text(rightNameText, rightSigX, py + rowH - 6.5, { align: 'center' });
    doc.setFont('times', 'normal');
    doc.text(rightNipText, rightSigX, py + rowH - 2.3, { align: 'center' });

    py += rowH;
  };

  // Stage I
  {
    const row1H = 44;
    doc.setLineWidth(0.25);
    doc.rect(marginX, py, colHalf, row1H);
    doc.rect(p2Mid, py, colHalf, row1H);

    const bp1 = resolveSyncedBackPageStage1(sppd, kop);
    const rNumX = p2Mid + 2.5;
    const rLabelX = p2Mid + 7;
    const rColonX = p2Mid + 34;
    const rValX = p2Mid + 37;
    const valMaxW = colHalf - 39;

    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.text('I', rNumX, py + 4.3);
    doc.text('Berangkat dari', rLabelX, py + 4.3);
    doc.text(':', rColonX, py + 4.3);
    doc.text(
      (doc.splitTextToSize(bp1.departFrom || '', valMaxW) as string[])[0] || '',
      rValX,
      py + 4.3
    );

    doc.text('(tempat', rLabelX, py + 8.3);
    doc.text('kedudukan)', rLabelX, py + 12.1);
    doc.text(':', rColonX, py + 10.2);
    const domLines = doc.splitTextToSize(bp1.domicile || '', valMaxW) as string[];
    doc.text(domLines.slice(0, 2), rValX, py + 8.3);

    doc.text('Ke', rLabelX, py + 16.5);
    doc.text(':', rColonX, py + 16.5);
    doc.text(
      (doc.splitTextToSize(bp1.destination || '', valMaxW) as string[])[0] || '',
      rValX,
      py + 16.5
    );

    doc.text('Pada Tanggal', rLabelX, py + 20.8);
    doc.text(':', rColonX, py + 20.8);
    doc.text(bp1.departDate || '', rValX, py + 20.8);

    // Subtle divider line below Pada Tanggal
    doc.setLineWidth(0.2);
    doc.line(rLabelX, py + 22.3, p2Right - 2, py + 22.3);
    doc.setLineWidth(0.25);

    const sig1X = p2Mid + colHalf / 2 + 4;
    doc.text(bp1.signerTitle || kop.principalPosition || 'Kepala Sekolah', sig1X, py + 25.8, {
      align: 'center',
    });

    if (sppd.showSignatureAssets) {
      if (stempelImg) {
        drawFittedImage(doc, stempelImg, sig1X - 18, py + 26.5, 16, 12);
      }
      if (ttdImg) {
        drawFittedImage(doc, ttdImg, sig1X - 10, py + 27, 24, 11);
      }
    }

    doc.setFont('times', 'bold');
    doc.text(
      (bp1.signerName || kop.principalName || '').trim(),
      sig1X,
      py + row1H - 5.2,
      { align: 'center' }
    );
    doc.setFont('times', 'normal');
    doc.text(
      `NIP. ${(bp1.signerNip || kop.principalNip || '').trim()}`,
      sig1X,
      py + row1H - 1.5,
      { align: 'center' }
    );

    py += row1H;
  }

  // Stages II, III, IV, V
  drawStageTransitRow('II', sppd.backPage.stage2, 34);
  drawStageTransitRow('III', sppd.backPage.stage3, 34);
  drawStageTransitRow('IV', sppd.backPage.stage4, 34);
  drawStageTransitRow('V', sppd.backPage.stage5, 34);

  // Stage VI
  {
    const row6H = 42;
    const rawBp6 = sppd.backPage.stage6;
    const bp6 = {
      ...rawBp6,
      arrivedAt:
        (rawBp6.arrivedAt || '').trim() ||
        (sppd.departurePlace || '').trim() ||
        (kop.schoolName || '').trim(),
      arrivedDate:
        (rawBp6.arrivedDate || '').trim() ||
        formatIndonesianDateOnly(sppd.returnDate),
    };
    doc.setLineWidth(0.25);
    doc.rect(marginX, py, colHalf, row6H);
    doc.rect(p2Mid, py, colHalf, row6H);

    const lx = marginX + 2;
    const lTextX = marginX + 10;
    const lColonX = marginX + 35;
    const lValX = marginX + 38;

    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.text('VI', lx, py + 4.3);
    doc.text('Tiba Di', lTextX, py + 4.3);
    doc.text(':', lColonX, py + 4.3);
    doc.text(
      (doc.splitTextToSize(bp6.arrivedAt || '', colHalf - 40) as string[])[0] || '',
      lValX,
      py + 4.3
    );

    doc.text('Pada Tanggal', lTextX, py + 8.6);
    doc.text(':', lColonX, py + 8.6);
    doc.text(bp6.arrivedDate || '', lValX, py + 8.6);

    doc.text(
      bp6.signerTitle || 'Pejabat yang memberi perintah',
      lTextX,
      py + 16
    );

    const sig6X = marginX + colHalf / 2;
    if (sppd.showSignatureAssets) {
      if (stempelImg) {
        drawFittedImage(doc, stempelImg, sig6X - 18, py + 19, 16, 13);
      }
      if (ttdImg) {
        drawFittedImage(doc, ttdImg, sig6X - 10, py + 20, 24, 12);
      }
    }

    doc.setFont('times', 'bold');
    doc.text(
      (bp6.signerName || kop.principalName || '').trim(),
      sig6X,
      py + row6H - 5.5,
      { align: 'center' }
    );
    doc.setFont('times', 'normal');
    doc.text(
      `NIP. ${(bp6.signerNip || kop.principalNip || '').trim()}`,
      sig6X,
      py + row6H - 1.5,
      { align: 'center' }
    );

    // Right cell: Examination statement
    const examText = bp6.examinationNote || DEFAULT_SPPD_EXAMINATION_NOTE;
    const examLines = doc.splitTextToSize(examText, colHalf - 10) as string[];
    doc.setFontSize(9.5);
    doc.text(examLines, p2Mid + 5, py + 15);

    py += row6H;
  }

  // Row VII (Catatan Lain-Lain)
  {
    const notesText = (sppd.backPage.section7Notes || '').trim();
    const noteLines = notesText
      ? (doc.splitTextToSize(notesText, contentW - 14) as string[])
      : [];
    const row7H = Math.max(7.5, 6.5 + noteLines.length * 4);
    doc.rect(marginX, py, contentW, row7H);
    doc.setFont('times', 'bold');
    doc.setFontSize(9);
    doc.text('VII', marginX + 2, py + 4.6);
    doc.setFont('times', 'normal');
    doc.text('Catatan Lain - Lain', marginX + 10, py + 4.6);
    if (noteLines.length > 0) {
      doc.text(noteLines, marginX + 44, py + 4.6);
    }
    py += row7H;
  }

  // Outer border for Back Page table
  doc.setLineWidth(0.4);
  doc.rect(marginX, p2Top, contentW, py - p2Top);
  doc.setLineWidth(0.25);

  // Bagian VIII: PERHATIAN
  py += 5;
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('VIII. PERHATIAN :', marginX, py);
  py += 4.5;

  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  const attentionLines = doc.splitTextToSize(
    DEFAULT_SPPD_ATTENTION_TEXT,
    contentW - 4
  ) as string[];
  doc.text(attentionLines, marginX + 3, py);

  const safeNum = (sppd.sppdNumber || 'SPPD')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const safeEmp = (sppd.employeeName || '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const fileName = [safeNum || 'SPPD', safeEmp].filter(Boolean).join('_');
  doc.save(`${fileName}.pdf`);
}
