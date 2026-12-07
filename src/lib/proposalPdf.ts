import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSettings } from '../types/settings';
import type {
  ProposalFontFamily,
  ProposalRecord,
} from '../types/proposal';
import { resolveAssetUrl } from './authApi';
import {
  computeBudgetSectionTotal,
  computeDocumentTotalBudget,
  formatIndonesianDate,
  formatRupiahCurrency,
  formatRupiahNumber,
  resolveEffectiveProposalIdentity,
  resolveEffectiveProposalSigner,
} from './proposalHelpers';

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

    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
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
    });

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

function mapPdfFont(family: ProposalFontFamily): 'times' | 'helvetica' {
  if (family === 'Calibri' || family === 'Arial') return 'helvetica';
  return 'times';
}

function sanitizeFileSlug(text: string): string {
  const cleaned = (text || 'Proposal-Sekolah')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return cleaned || 'Proposal-Sekolah';
}

export async function downloadProposalPdf(
  proposal: ProposalRecord,
  settings: SchoolSettings
): Promise<void> {
  const docData = proposal.documentData;
  const style = docData.styleConfig;
  const identity = resolveEffectiveProposalIdentity(
    settings,
    docData.supplementalIdentity
  );
  const signer = resolveEffectiveProposalSigner(settings, docData.approval);

  const paperFormat: 'a4' | [number, number] =
    style.paperSize === 'F4' ? [215, 330] : 'a4';

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pdfFont = mapPdfFont(style.fontFamily);
  const baseFontSize = Math.max(9, Math.min(14, style.fontSizePt || 11.5));
  const lineHeightMm = (baseFontSize * 0.352778) * Math.max(1.15, style.lineSpacing || 1.45);

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginTop = Math.max(10, Math.min(40, (style.marginTopCm || 2) * 10));
  const marginBottom = Math.max(10, Math.min(40, (style.marginBottomCm || 2) * 10));
  const marginLeft = Math.max(10, Math.min(40, (style.marginLeftCm || 2.5) * 10));
  const marginRight = Math.max(10, Math.min(40, (style.marginRightCm || 2) * 10));
  const contentWidth = pageWidth - marginLeft - marginRight;
  const maxBodyY = pageHeight - marginBottom;

  const [kopImg, logoImg, logoPemdaImg, ttdImg, stempelImg] = await Promise.all([
    style.kopMode === 'CUSTOM_KOP_IMAGE'
      ? loadImageForPdf(settings.files.kop?.url)
      : Promise.resolve(null),
    style.showSchoolLogo
      ? loadImageForPdf(settings.files.logo?.url)
      : Promise.resolve(null),
    style.showLogoPemda
      ? loadImageForPdf(settings.files.logoPemda?.url)
      : Promise.resolve(null),
    style.showSignatureAssets
      ? loadImageForPdf(settings.files.ttd?.url)
      : Promise.resolve(null),
    style.showSignatureAssets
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

  // =========================================================================
  // 1. COVER PAGE (IF ENABLED)
  // =========================================================================
  if (docData.cover.enabled) {
    const centerX = pageWidth / 2;
    let coverY = marginTop + 12;

    if (identity.department) {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(11);
      pdf.setTextColor(30, 41, 59);
      const deptLines = pdf.splitTextToSize(
        identity.department.toUpperCase(),
        contentWidth - 10
      ) as string[];
      pdf.text(deptLines, centerX, coverY, { align: 'center' });
      coverY += deptLines.length * 5.2 + 1;
    }

    if (identity.schoolName) {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(14);
      pdf.setTextColor(15, 23, 42);
      const schLines = pdf.splitTextToSize(
        identity.schoolName.toUpperCase(),
        contentWidth - 10
      ) as string[];
      pdf.text(schLines, centerX, coverY, { align: 'center' });
      coverY += schLines.length * 6.2;
    }

    if (identity.npsn) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(10);
      pdf.text(`NPSN: ${identity.npsn}`, centerX, coverY + 2, { align: 'center' });
      coverY += 7;
    }

    coverY += 14;
    const coverLogo = logoImg || logoPemdaImg;
    if (coverLogo) {
      const targetH = 34;
      const targetW = (coverLogo.width / Math.max(1, coverLogo.height)) * targetH;
      const drawW = Math.min(42, targetW);
      const drawH = (coverLogo.height / Math.max(1, coverLogo.width)) * drawW;
      pdf.addImage(
        coverLogo.dataUrl,
        coverLogo.format,
        centerX - drawW / 2,
        coverY,
        drawW,
        drawH
      );
      coverY += drawH + 14;
    } else {
      coverY += 10;
    }

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(17);
    pdf.setTextColor(15, 23, 42);
    const coverMain =
      (docData.cover.mainTitle || proposal.title || 'PROPOSAL').toUpperCase();
    const coverMainLines = pdf.splitTextToSize(
      coverMain,
      contentWidth - 12
    ) as string[];
    pdf.text(coverMainLines, centerX, coverY, { align: 'center' });
    coverY += coverMainLines.length * 7.8 + 4;

    if (docData.cover.subtitle) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(12);
      pdf.setTextColor(51, 65, 85);
      const subLines = pdf.splitTextToSize(
        docData.cover.subtitle,
        contentWidth - 16
      ) as string[];
      pdf.text(subLines, centerX, coverY, { align: 'center' });
      coverY += subLines.length * 6 + 4;
    }

    if (proposal.proposalNumber && proposal.proposalNumber !== '-') {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`Nomor: ${proposal.proposalNumber}`, centerX, coverY + 4, {
        align: 'center',
      });
      coverY += 12;
    }

    const recipientText = docData.cover.recipientLine || proposal.recipient;
    if (recipientText) {
      coverY = Math.max(coverY + 12, pageHeight * 0.56);
      pdf.setDrawColor(148, 163, 184);
      pdf.setLineWidth(0.35);
      const boxW = Math.min(contentWidth - 20, 128);
      const boxX = centerX - boxW / 2;
      const recLines = pdf.splitTextToSize(recipientText, boxW - 12) as string[];
      const boxH = 14 + recLines.length * 5.5;
      pdf.roundedRect(boxX, coverY, boxW, boxH, 2, 2);
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(71, 85, 105);
      pdf.text('Diajukan Kepada:', centerX, coverY + 6.5, { align: 'center' });
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(11);
      pdf.setTextColor(15, 23, 42);
      pdf.text(recLines, centerX, coverY + 12.5, { align: 'center' });
    }

    // Cover Footer
    let footY = pageHeight - marginBottom - 18;
    pdf.setDrawColor(30, 41, 59);
    pdf.setLineWidth(0.5);
    pdf.line(marginLeft + 18, footY - 4, pageWidth - marginRight - 18, footY - 4);

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(11);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      (identity.schoolName || 'SEKOLAH').toUpperCase(),
      centerX,
      footY,
      { align: 'center' }
    );
    footY += 5;

    if (identity.address) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(51, 65, 85);
      const addrLines = pdf.splitTextToSize(identity.address, contentWidth - 16) as string[];
      pdf.text(addrLines[0] || '', centerX, footY, { align: 'center' });
      footY += 4.8;
    }

    const placeYear = [
      docData.cover.placeLine || identity.city,
      docData.cover.yearLabel || identity.academicYear,
    ]
      .filter(Boolean)
      .join(' • ');
    if (placeYear) {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(15, 23, 42);
      pdf.text(placeYear, centerX, footY, { align: 'center' });
    }

    pdf.addPage();
    y = marginTop;
  }

  // =========================================================================
  // 2. KOP SURAT RESMI
  // =========================================================================
  if (style.kopMode === 'CUSTOM_KOP_IMAGE' && kopImg) {
    const rawH = (kopImg.height / Math.max(1, kopImg.width)) * contentWidth;
    const drawH = Math.min(36, rawH);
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
  } else if (style.kopMode !== 'NONE') {
    const startKopY = y;
    const leftLogo =
      style.kopMode === 'LOGO_KIRI'
        ? logoImg || logoPemdaImg
        : logoPemdaImg || null;
    const rightLogo = style.kopMode === 'STANDARD_DUAL_LOGO' ? logoImg : null;

    const logoBoxW = 21;
    if (leftLogo) {
      const h = 21;
      const w = (leftLogo.width / Math.max(1, leftLogo.height)) * h;
      const drawW = Math.min(22, w);
      const drawH = (leftLogo.height / Math.max(1, leftLogo.width)) * drawW;
      pdf.addImage(leftLogo.dataUrl, leftLogo.format, marginLeft, startKopY, drawW, drawH);
    }
    if (rightLogo) {
      const h = 21;
      const w = (rightLogo.width / Math.max(1, rightLogo.height)) * h;
      const drawW = Math.min(22, w);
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

    const textCenterX =
      style.kopMode === 'LOGO_KIRI' && leftLogo
        ? marginLeft + logoBoxW + (contentWidth - logoBoxW) / 2
        : pageWidth / 2;
    const maxKopTextW =
      style.kopMode === 'LOGO_KIRI'
        ? contentWidth - logoBoxW - 6
        : contentWidth - (leftLogo ? logoBoxW + 4 : 0) - (rightLogo ? logoBoxW + 4 : 0);

    let textY = startKopY + 4;
    if (identity.department) {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(15, 23, 42);
      const lines = pdf.splitTextToSize(identity.department.toUpperCase(), maxKopTextW) as string[];
      pdf.text(lines, textCenterX, textY, { align: 'center' });
      textY += lines.length * 4.6;
    }

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(13.5);
    pdf.setTextColor(15, 23, 42);
    const schoolLines = pdf.splitTextToSize(
      (identity.schoolName || 'NAMA SEKOLAH').toUpperCase(),
      maxKopTextW
    ) as string[];
    pdf.text(schoolLines, textCenterX, textY, { align: 'center' });
    textY += schoolLines.length * 5.6;

    const subMetaParts: string[] = [];
    if (identity.npsn) subMetaParts.push(`NPSN: ${identity.npsn}`);
    if (identity.phone) subMetaParts.push(`Telp. ${identity.phone}`);
    if (identity.email) subMetaParts.push(`Email: ${identity.email}`);

    if (identity.address) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(8.8);
      pdf.setTextColor(51, 65, 85);
      const addrLines = pdf.splitTextToSize(identity.address, maxKopTextW) as string[];
      pdf.text(addrLines, textCenterX, textY, { align: 'center' });
      textY += addrLines.length * 4;
    }

    if (subMetaParts.length > 0) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      const contactLines = pdf.splitTextToSize(subMetaParts.join('  |  '), maxKopTextW) as string[];
      pdf.text(contactLines, textCenterX, textY, { align: 'center' });
      textY += contactLines.length * 3.8;
    }

    const lineY = Math.max(startKopY + 23, textY + 1.5);
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(0.7);
    pdf.line(marginLeft, lineY, pageWidth - marginRight, lineY);
    pdf.setLineWidth(0.25);
    pdf.line(marginLeft, lineY + 1.1, pageWidth - marginRight, lineY + 1.1);
    y = lineY + 7;
  }

  // =========================================================================
  // 3. JUDUL DOKUMEN & NOMOR PROPOSAL
  // =========================================================================
  pdf.setFont(pdfFont, 'bold');
  pdf.setFontSize(Math.max(12.5, baseFontSize + 1.5));
  pdf.setTextColor(15, 23, 42);
  const bodyTitleLines = pdf.splitTextToSize(
    (proposal.title || 'PROPOSAL SEKOLAH').toUpperCase(),
    contentWidth
  ) as string[];
  pdf.text(bodyTitleLines, pageWidth / 2, y, { align: 'center' });
  y += bodyTitleLines.length * 5.8 + 1;

  if (proposal.proposalNumber && proposal.proposalNumber !== '-') {
    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(baseFontSize - 0.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`Nomor: ${proposal.proposalNumber}`, pageWidth / 2, y, {
      align: 'center',
    });
    y += 6.5;
  } else {
    y += 4;
  }

  // =========================================================================
  // 4. IDENTITAS PENGUSUL (OPTIONAL)
  // =========================================================================
  if (docData.showIdentitySection) {
    const totalDocBudget = computeDocumentTotalBudget(docData) || proposal.targetBudget;
    const infoRows: Array<[string, string]> = [
      ['Satuan Pendidikan', identity.schoolName || '—'],
    ];
    if (identity.npsn) infoRows.push(['NPSN', identity.npsn]);
    if (identity.address) infoRows.push(['Alamat Sekolah', identity.address]);
    if (identity.phone || identity.email) {
      infoRows.push([
        'Kontak Resmi',
        [identity.phone, identity.email].filter(Boolean).join(' / '),
      ]);
    }
    if (proposal.recipient) infoRows.push(['Ditujukan Kepada', proposal.recipient]);
    infoRows.push(['Tanggal Pengajuan', formatIndonesianDate(proposal.createdDate)]);
    if (totalDocBudget > 0) {
      infoRows.push(['Estimasi Kebutuhan Dana', formatRupiahCurrency(totalDocBudget)]);
    }
    if (signer.name) {
      infoRows.push([
        signer.position || 'Kepala Sekolah',
        signer.nip ? `${signer.name} (NIP. ${signer.nip})` : signer.name,
      ]);
    }

    autoTable(pdf, {
      startY: y,
      margin: { left: marginLeft, right: marginRight, top: marginTop, bottom: marginBottom },
      theme: 'grid',
      styles: {
        font: pdfFont,
        fontSize: Math.max(9, baseFontSize - 1),
        cellPadding: 2.2,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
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
  }

  // =========================================================================
  // 5. SECTIONS, PARAGRAPHS, TABLES & RAB
  // =========================================================================
  const activeSections = docData.sections.filter((sec) => sec.enabled);
  for (const sec of activeSections) {
    ensureSpace(14);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(baseFontSize + 0.8);
    pdf.setTextColor(15, 23, 42);
    const titleLines = pdf.splitTextToSize(sec.title, contentWidth) as string[];
    pdf.text(titleLines, marginLeft, y);
    y += titleLines.length * (lineHeightMm + 0.5) + 1;

    if (sec.subtitle) {
      ensureSpace(8);
      pdf.setFont(pdfFont, 'italic');
      pdf.setFontSize(baseFontSize - 0.5);
      pdf.setTextColor(71, 85, 105);
      const subLines = pdf.splitTextToSize(sec.subtitle, contentWidth) as string[];
      pdf.text(subLines, marginLeft, y);
      y += subLines.length * lineHeightMm + 1;
    }

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(baseFontSize);
    pdf.setTextColor(15, 23, 42);

    for (const para of sec.paragraphs) {
      const cleanPara = (para || '').trim();
      if (!cleanPara) continue;
      const lines = pdf.splitTextToSize(cleanPara, contentWidth) as string[];
      for (const line of lines) {
        ensureSpace(lineHeightMm + 2);
        pdf.text(line, marginLeft, y);
        y += lineHeightMm;
      }
      y += 2.2;
    }

    for (const tbl of sec.tables) {
      if (!tbl.columns.length) continue;
      ensureSpace(22);
      if (tbl.title) {
        pdf.setFont(pdfFont, 'bold');
        pdf.setFontSize(baseFontSize - 0.5);
        pdf.text(tbl.title, marginLeft, y);
        y += 4.5;
      }
      autoTable(pdf, {
        startY: y,
        margin: { left: marginLeft, right: marginRight, top: marginTop, bottom: marginBottom },
        head: [tbl.columns],
        body: tbl.rows.length > 0 ? tbl.rows : [tbl.columns.map(() => '—')],
        styles: {
          font: pdfFont,
          fontSize: Math.max(8.5, baseFontSize - 1.2),
          cellPadding: 2.2,
          textColor: [15, 23, 42],
          lineColor: [148, 163, 184],
          lineWidth: 0.25,
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
      });
      y =
        ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? y + 18) + 5;
    }

    if ((sec.isBudgetSection || sec.budgetItems.length > 0) && sec.budgetItems.length > 0) {
      ensureSpace(24);
      const secTotal = computeBudgetSectionTotal(sec.budgetItems);
      const rabBody = sec.budgetItems.map((item, idx) => {
        const subtotal = Math.round(
          Math.max(0, item.volume || 0) * Math.max(0, item.hargaSatuan || 0)
        );
        return [
          String(idx + 1),
          item.uraian,
          `${item.volume} ${item.satuan}`,
          `Rp ${formatRupiahNumber(item.hargaSatuan)}`,
          `Rp ${formatRupiahNumber(subtotal)}`,
          item.keterangan || '-',
        ];
      });

      rabBody.push([
        '',
        'TOTAL RENCANA ANGGARAN BIAYA',
        '',
        '',
        formatRupiahCurrency(secTotal),
        '',
      ]);

      autoTable(pdf, {
        startY: y,
        margin: { left: marginLeft, right: marginRight, top: marginTop, bottom: marginBottom },
        head: [['No', 'Uraian Kebutuhan', 'Volume', 'Harga Satuan', 'Jumlah', 'Ket.']],
        body: rabBody,
        styles: {
          font: pdfFont,
          fontSize: Math.max(8.5, baseFontSize - 1.3),
          cellPadding: 2.1,
          textColor: [15, 23, 42],
          lineColor: [148, 163, 184],
          lineWidth: 0.25,
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          halign: 'center',
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          2: { cellWidth: 23, halign: 'center' },
          3: { cellWidth: 29, halign: 'right' },
          4: { cellWidth: 31, halign: 'right' },
          5: { cellWidth: 25, halign: 'left' },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.row.index === rabBody.length - 1) {
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.fillColor = [248, 250, 252];
          }
        },
      });

      y =
        ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? y + 20) + 6;
    }

    y += 2;
  }

  // =========================================================================
  // 6. PENUTUP & LEMBAR PENGESAHAN
  // =========================================================================
  if (docData.approval.enabled) {
    ensureSpace(58);
    y += 2;

    if (docData.approval.title) {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(baseFontSize + 0.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(docData.approval.title.toUpperCase(), pageWidth / 2, y, {
        align: 'center',
      });
      y += 6;
    }

    if (docData.approval.introText) {
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(baseFontSize);
      const introLines = pdf.splitTextToSize(
        docData.approval.introText,
        contentWidth
      ) as string[];
      for (const line of introLines) {
        ensureSpace(lineHeightMm + 2);
        pdf.text(line, marginLeft, y);
        y += lineHeightMm;
      }
      y += 6;
    }

    ensureSpace(44);
    const placeLabel = docData.approval.place || identity.city || 'Tempat';
    const dateLabel = formatIndonesianDate(
      docData.approval.date || proposal.createdDate
    );
    const rightColX = pageWidth - marginRight - 66;
    const leftColX = marginLeft + 4;

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(baseFontSize - 0.2);
    pdf.setTextColor(15, 23, 42);

    if (docData.approval.coSignerEnabled) {
      pdf.text('Mengetahui,', leftColX, y);
      pdf.text(`${placeLabel}, ${dateLabel}`, rightColX, y);
      y += 5;
      pdf.text(docData.approval.coSignerPosition || 'Ketua Pelaksana', leftColX, y);
      pdf.text(signer.position || 'Kepala Sekolah', rightColX, y);
    } else {
      pdf.text(`${placeLabel}, ${dateLabel}`, rightColX, y);
      y += 5;
      pdf.text(signer.position || 'Kepala Sekolah', rightColX, y);
    }

    const assetTopY = y + 2;
    if (style.showSignatureAssets) {
      if (stempelImg) {
        const h = 21;
        const w = (stempelImg.width / Math.max(1, stempelImg.height)) * h;
        pdf.addImage(
          stempelImg.dataUrl,
          stempelImg.format,
          rightColX - 5,
          assetTopY,
          Math.min(28, w),
          h
        );
      }
      if (ttdImg) {
        const h = 19;
        const w = (ttdImg.width / Math.max(1, ttdImg.height)) * h;
        pdf.addImage(
          ttdImg.dataUrl,
          ttdImg.format,
          rightColX + (stempelImg ? 6 : 2),
          assetTopY + 1,
          Math.min(36, w),
          h
        );
      }
    }

    y = assetTopY + 23;
    pdf.setFont(pdfFont, 'bold');
    const rightSignerName = signer.name || '........................................';
    pdf.text(rightSignerName, rightColX, y);
    const rNameW = pdf.getTextWidth(rightSignerName);
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(0.35);
    pdf.line(rightColX, y + 0.8, rightColX + rNameW, y + 0.8);

    if (docData.approval.coSignerEnabled) {
      const leftSignerName =
        docData.approval.coSignerName || '........................................';
      pdf.text(leftSignerName, leftColX, y);
      const lNameW = pdf.getTextWidth(leftSignerName);
      pdf.line(leftColX, y + 0.8, leftColX + lNameW, y + 0.8);
    }

    y += 5;
    pdf.setFont(pdfFont, 'normal');
    pdf.text(`NIP. ${signer.nip || '—'}`, rightColX, y);
    if (docData.approval.coSignerEnabled && docData.approval.coSignerNip) {
      pdf.text(`NIP. ${docData.approval.coSignerNip}`, leftColX, y);
    }
  }

  const fileSlug = sanitizeFileSlug(proposal.title);
  pdf.save(`${fileSlug}.pdf`);
}
