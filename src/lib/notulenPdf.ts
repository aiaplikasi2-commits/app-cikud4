import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSettings } from '../types/settings';
import type { NotulenRecord } from '../types/notulen';
import { resolveAssetUrl } from './authApi';
import { formatCityTitleCase, formatIndonesianFullDate } from './letterHelpers';
import { formatNotulenDayAndDate } from './notulenHelpers';

interface LoadedPdfImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
}

async function loadImageForPdf(
  url: string | null | undefined
): Promise<LoadedPdfImage | null> {
  const resolvedUrl = resolveAssetUrl(url);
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
        if (typeof Image === 'undefined') {
          resolve({ width: 320, height: 120 });
          return;
        }
        const img = new Image();
        img.onload = () =>
          resolve({
            width: img.naturalWidth || 320,
            height: img.naturalHeight || 120,
          });
        img.onerror = () => resolve({ width: 320, height: 120 });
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

function sanitizeFileSlug(text: string): string {
  const cleaned = (text || 'Notulen-Rapat')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return cleaned || 'Notulen-Rapat';
}

export async function downloadNotulenPdf(
  record: NotulenRecord,
  settings: SchoolSettings
): Promise<void> {
  const paperFormat: 'a4' | [number, number] =
    record.paperSize === 'F4' ? [215, 330] : 'a4';

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pdfFont = 'times';
  const baseFontSize = 11;
  const lineHeightMm = 5.4;

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginTop = 16;
  const marginBottom = 16;
  const marginLeft = 20;
  const marginRight = 18;
  const contentWidth = pageWidth - marginLeft - marginRight;
  const maxBodyY = pageHeight - marginBottom;

  const schoolName =
    settings.identity.schoolName?.trim() || 'SATUAN PENDIDIKAN';
  const department = settings.identity.department?.trim() || '';
  const address = settings.identity.address?.trim() || '';
  const city = formatCityTitleCase(settings.identity.city || '') || 'Tempat';

  const [kopImg, logoImg, logoPemdaImg, ttdImg, stempelImg] = await Promise.all([
    record.showKop && settings.files.kop?.url
      ? loadImageForPdf(settings.files.kop?.url)
      : Promise.resolve(null),
    record.showKop && settings.files.logo?.url
      ? loadImageForPdf(settings.files.logo?.url)
      : Promise.resolve(null),
    record.showKop && settings.files.logoPemda?.url
      ? loadImageForPdf(settings.files.logoPemda?.url)
      : Promise.resolve(null),
    record.showSignatureAssets && settings.files.ttd?.url
      ? loadImageForPdf(settings.files.ttd?.url)
      : Promise.resolve(null),
    record.showSignatureAssets && settings.files.stempel?.url
      ? loadImageForPdf(settings.files.stempel?.url)
      : Promise.resolve(null),
  ]);

  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxBodyY) {
      pdf.addPage();
      y = marginTop;
    }
  };

  // 1. KOP SEKOLAH OTOMATIS
  if (record.showKop) {
    if (kopImg) {
      const rawH = (kopImg.height / Math.max(1, kopImg.width)) * contentWidth;
      const drawH = Math.min(34, rawH);
      const drawW = (kopImg.width / Math.max(1, kopImg.height)) * drawH;
      pdf.addImage(
        kopImg.dataUrl,
        kopImg.format,
        marginLeft + (contentWidth - drawW) / 2,
        y,
        drawW,
        drawH
      );
      y += drawH + 5;
    } else {
      const startKopY = y;
      const leftLogo = logoPemdaImg || logoImg;
      const rightLogo = logoPemdaImg && logoImg ? logoImg : null;
      const logoBoxW = 20;

      if (leftLogo) {
        const h = 20;
        const w = (leftLogo.width / Math.max(1, leftLogo.height)) * h;
        const drawW = Math.min(21, w);
        const drawH = (leftLogo.height / Math.max(1, leftLogo.width)) * drawW;
        pdf.addImage(
          leftLogo.dataUrl,
          leftLogo.format,
          marginLeft,
          startKopY,
          drawW,
          drawH
        );
      }
      if (rightLogo) {
        const h = 20;
        const w = (rightLogo.width / Math.max(1, rightLogo.height)) * h;
        const drawW = Math.min(21, w);
        const drawH = (rightLogo.height / Math.max(1, rightLogo.width)) * drawW;
        pdf.addImage(
          rightLogo.dataUrl,
          rightLogo.format,
          pageWidth - marginRight - drawW,
          startKopY,
          drawW,
          drawH
        );
      }

      const maxKopTextW =
        contentWidth -
        (leftLogo ? logoBoxW + 4 : 0) -
        (rightLogo ? logoBoxW + 4 : 0);
      const textCenterX = pageWidth / 2;

      let textY = startKopY + 4;
      if (department) {
        pdf.setFont(pdfFont, 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(15, 23, 42);
        const deptLines = pdf.splitTextToSize(
          department.toUpperCase(),
          maxKopTextW
        ) as string[];
        pdf.text(deptLines, textCenterX, textY, { align: 'center' });
        textY += deptLines.length * 4.5;
      }

      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(13.5);
      pdf.setTextColor(15, 23, 42);
      const schoolLines = pdf.splitTextToSize(
        schoolName.toUpperCase(),
        maxKopTextW
      ) as string[];
      pdf.text(schoolLines, textCenterX, textY, { align: 'center' });
      textY += schoolLines.length * 5.4;

      if (address || settings.identity.city) {
        pdf.setFont(pdfFont, 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(51, 65, 85);
        const addrLines = pdf.splitTextToSize(
          address || city,
          maxKopTextW
        ) as string[];
        pdf.text(addrLines, textCenterX, textY, { align: 'center' });
        textY += addrLines.length * 4;
      }

      const lineY = Math.max(startKopY + 22, textY + 1.5);
      pdf.setDrawColor(15, 23, 42);
      pdf.setLineWidth(0.75);
      pdf.line(marginLeft, lineY, pageWidth - marginRight, lineY);
      pdf.setLineWidth(0.25);
      pdf.line(marginLeft, lineY + 1.1, pageWidth - marginRight, lineY + 1.1);
      y = lineY + 7;
    }
  }

  // 2. JUDUL NOTULEN RAPAT & NOMOR
  pdf.setFont(pdfFont, 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(0, 0, 0);
  const headingText = 'NOTULEN RAPAT';
  pdf.text(headingText, pageWidth / 2, y, { align: 'center' });
  const headingWidth = pdf.getTextWidth(headingText);
  pdf.setLineWidth(0.35);
  pdf.line(
    pageWidth / 2 - headingWidth / 2,
    y + 1,
    pageWidth / 2 + headingWidth / 2,
    y + 1
  );
  y += 6;

  pdf.setFont(pdfFont, 'normal');
  pdf.setFontSize(11);
  pdf.text(`Nomor : ${record.notulenNumber || '—'}`, pageWidth / 2, y, {
    align: 'center',
  });
  y += 7;

  // 3. TABEL INFORMASI RAPAT
  const infoRows: Array<[string, string]> = [
    ['Agenda / Judul Rapat', record.title || '—'],
    [
      'Hari / Tanggal',
      formatNotulenDayAndDate(record.meetingDay, record.meetingDate),
    ],
    ['Waktu', record.meetingTime || '—'],
    ['Tempat', record.location || '—'],
    [
      'Pimpinan Rapat',
      record.leaderName
        ? [
            record.leaderName,
            record.leaderRole ? `(${record.leaderRole})` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : '—',
    ],
    [
      'Notulis',
      record.notulisName
        ? [
            record.notulisName,
            record.notulisRole ? `(${record.notulisRole})` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : '—',
    ],
  ];

  autoTable(pdf, {
    startY: y,
    margin: {
      left: marginLeft,
      right: marginRight,
      top: marginTop,
      bottom: marginBottom,
    },
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: 10.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentWidth - 46 },
    },
    body: infoRows,
  });

  y =
    ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 20) + 6;

  // 4. DAFTAR PESERTA RAPAT
  ensureSpace(14);
  pdf.setFont(pdfFont, 'bold');
  pdf.setFontSize(11.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text('A. Daftar Peserta Rapat', marginLeft, y);
  y += 4;

  if (record.participants.length > 0) {
    autoTable(pdf, {
      startY: y,
      margin: {
        left: marginLeft,
        right: marginRight,
        top: marginTop,
        bottom: marginBottom,
      },
      theme: 'grid',
      headStyles: {
        font: pdfFont,
        fontSize: 10,
        fontStyle: 'bold',
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      styles: {
        font: pdfFont,
        fontSize: 10,
        cellPadding: 2,
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { cellWidth: (contentWidth - 12) * 0.42 },
        2: { cellWidth: (contentWidth - 12) * 0.33 },
        3: { cellWidth: (contentWidth - 12) * 0.25 },
      },
      head: [['No.', 'Nama Peserta', 'Jabatan / Unsur', 'NIP / Keterangan']],
      body: record.participants.map((p, idx) => [
        String(idx + 1),
        p.name || '—',
        p.role || '—',
        p.nip || '—',
      ]),
    });

    y =
      ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 14) + 6;
  } else {
    y += 2;
    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(baseFontSize);
    pdf.text('Daftar peserta terlampir.', marginLeft, y);
    y += 7;
  }

  const writeSection = (heading: string, content: string) => {
    ensureSpace(14);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(11.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(heading, marginLeft, y);
    y += 5.5;

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(baseFontSize);
    pdf.setTextColor(15, 23, 42);

    const paragraphs = (content || '').replace(/\r\n/g, '\n').trim().split('\n');
    if (paragraphs.length === 1 && !paragraphs[0]) {
      ensureSpace(lineHeightMm);
      pdf.text('—', marginLeft, y);
      y += lineHeightMm + 2;
      return;
    }

    for (const para of paragraphs) {
      if (!para.trim()) {
        y += 3;
        continue;
      }
      const wrapped = pdf.splitTextToSize(para, contentWidth) as string[];
      for (const line of wrapped) {
        ensureSpace(lineHeightMm + 1);
        pdf.text(line, marginLeft, y);
        y += lineHeightMm;
      }
      y += 1.5;
    }
    y += 3;
  };

  // 5. PEMBAHASAN, KEPUTUSAN, TINDAK LANJUT, CATATAN
  writeSection('B. Uraian Pembahasan Rapat', record.discussion);
  writeSection('C. Hasil Keputusan Rapat', record.decisions);
  writeSection('D. Kesimpulan / Tindak Lanjut', record.followUp);
  if ((record.notes || '').trim()) {
    writeSection('E. Catatan Tambahan', record.notes);
  }

  // 6. BLOK TANDA TANGAN PIMPINAN RAPAT & NOTULIS
  ensureSpace(46);
  y += 4;
  const leftX = marginLeft;
  const rightX = marginLeft + contentWidth * 0.54;
  const sigTopY = y;

  const formattedDate = formatIndonesianFullDate(record.meetingDate);
  const placeDateLine = formattedDate ? `${city}, ${formattedDate}` : city;

  pdf.setFont(pdfFont, 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);
  pdf.text('Mengetahui,', leftX, sigTopY);
  pdf.text(placeDateLine, rightX, sigTopY);

  pdf.setFont(pdfFont, 'bold');
  const leaderLabel = record.leaderRole
    ? `Pimpinan Rapat (${record.leaderRole})`
    : 'Pimpinan Rapat';
  const notulisLabel = record.notulisRole
    ? `Notulis (${record.notulisRole})`
    : 'Notulis';
  pdf.text(leaderLabel, leftX, sigTopY + 5);
  pdf.text(notulisLabel, rightX, sigTopY + 5);

  const assetY = sigTopY + 7;
  if (stempelImg) {
    const h = 19;
    const w = (stempelImg.width / Math.max(1, stempelImg.height)) * h;
    pdf.addImage(stempelImg.dataUrl, stempelImg.format, leftX, assetY, Math.min(24, w), h);
  }
  if (ttdImg) {
    const h = 18;
    const w = (ttdImg.width / Math.max(1, ttdImg.height)) * h;
    pdf.addImage(
      ttdImg.dataUrl,
      ttdImg.format,
      leftX + (stempelImg ? 14 : 4),
      assetY + 1,
      Math.min(28, w),
      h
    );
  }

  const nameY = sigTopY + 29;
  pdf.setFont(pdfFont, 'bold');
  pdf.setFontSize(11);
  const leaderName = record.leaderName || '—';
  const notulisName = record.notulisName || '—';
  pdf.text(leaderName, leftX, nameY);
  pdf.text(notulisName, rightX, nameY);

  pdf.setLineWidth(0.3);
  pdf.line(leftX, nameY + 0.9, leftX + pdf.getTextWidth(leaderName), nameY + 0.9);
  pdf.line(rightX, nameY + 0.9, rightX + pdf.getTextWidth(notulisName), nameY + 0.9);

  pdf.setFont(pdfFont, 'normal');
  pdf.setFontSize(10);
  if (record.leaderNip) {
    pdf.text(`NIP. ${record.leaderNip}`, leftX, nameY + 5);
  }
  if (record.notulisNip) {
    pdf.text(`NIP. ${record.notulisNip}`, rightX, nameY + 5);
  }

  pdf.save(`Notulen-Rapat-${sanitizeFileSlug(record.title)}.pdf`);
}
