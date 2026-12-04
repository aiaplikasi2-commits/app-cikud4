import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSettings } from '../types/settings';
import type {
  StudentMutationRecord,
  StudentMutationSummary,
} from '../types/mutation';
import { formatCityTitleCase, formatIndonesianFullDate } from './letterHelpers';

function formatBirthInfo(birthPlace: string, birthDate: string): string {
  const place = (birthPlace || '').trim();
  const dateStr = formatIndonesianFullDate(birthDate);
  if (place && dateStr) return `${place}, ${dateStr}`;
  return place || dateStr || '—';
}

function formatGenderShort(jk: string): string {
  const clean = (jk || '').trim().toUpperCase();
  if (clean === 'L' || clean.includes('LAKI')) return 'L';
  if (clean === 'P' || clean.includes('PEREMPUAN')) return 'P';
  return jk || '—';
}

export function generateMutationPdf(params: {
  settings: SchoolSettings;
  items: StudentMutationRecord[];
  summary: StudentMutationSummary;
  filterLabel: string;
  activeTab: 'ALL' | 'MASUK' | 'KELUAR';
}): void {
  const { settings, items, filterLabel, activeTab } = params;

  const masukItems = items.filter((i) => i.mutationType === 'MASUK');
  const keluarItems = items.filter((i) => i.mutationType === 'KELUAR');

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 12; // usable width = 273mm
  let cursorY = 13;

  const department = settings.identity.department?.trim();
  const schoolName = settings.identity.schoolName?.trim() || 'SEKOLAH';
  const schoolAddress = settings.identity.address?.trim();

  if (department) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(department.toUpperCase(), pageWidth / 2, cursorY, {
      align: 'center',
    });
    cursorY += 4.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(23, 50, 92);
  doc.text(schoolName.toUpperCase(), pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 4;

  if (schoolAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(schoolAddress, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 3.5;
  }

  doc.setDrawColor(23, 50, 92);
  doc.setLineWidth(0.55);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  doc.setLineWidth(0.2);
  doc.line(marginX, cursorY + 0.9, pageWidth - marginX, cursorY + 0.9);
  cursorY += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('REKAPITULASI MUTASI SISWA (KELUAR & MASUK)', pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const rekapMeta = `Filter: ${filterLabel || 'Semua Periode'}   |   Siswa Masuk: ${masukItems.length}   |   Siswa Keluar: ${keluarItems.length}   |   Total: ${items.length}`;
  doc.text(rekapMeta, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 5.5;

  const showMasuk = activeTab === 'ALL' || activeTab === 'MASUK';
  const showKeluar = activeTab === 'ALL' || activeTab === 'KELUAR';

  if (showMasuk) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text(`A. DATA SISWA MASUK (${masukItems.length})`, marginX, cursorY);
    cursorY += 2.5;

    const masukBody =
      masukItems.length > 0
        ? masukItems.map((item, idx) => [
            String(idx + 1),
            item.studentName || '—',
            item.nisn || '—',
            item.nipd || '—',
            formatBirthInfo(item.birthPlace, item.birthDate),
            formatGenderShort(item.gender),
            item.originSchool || '—',
            formatIndonesianFullDate(item.mutationDate) || item.mutationDate || '—',
            item.letterNumber || '—',
            item.targetClass || '—',
            item.reasonOrNote || '—',
          ])
        : [['', 'Belum ada data siswa masuk.', '', '', '', '', '', '', '', '', '']];

    // Total usable width = 273mm:
    // 9 + 36 + 21 + 21 + 32 + 9 + 34 + 25 + 32 + 18 + 36 = 273mm
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 12, bottom: 12 },
      head: [
        [
          'No',
          'Nama Lengkap Siswa',
          'NISN',
          'NIPD',
          'Tempat & Tgl Lahir',
          'JK',
          'Asal Sekolah Sebelumnya',
          'Tgl Diterima',
          'No. Surat Diterima',
          'Kelas / Rombel Tujuan',
          'Keterangan',
        ],
      ],
      body: masukBody,
      showHead: 'everyPage',
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.4,
        cellPadding: { top: 1.6, right: 1.5, bottom: 1.6, left: 1.5 },
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
        valign: 'middle',
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [209, 250, 229],
        textColor: [6, 95, 70],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 7.4,
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 36, halign: 'left' },
        2: { cellWidth: 21, halign: 'center' },
        3: { cellWidth: 21, halign: 'center' },
        4: { cellWidth: 32, halign: 'left' },
        5: { cellWidth: 9, halign: 'center' },
        6: { cellWidth: 34, halign: 'left' },
        7: { cellWidth: 25, halign: 'center' },
        8: { cellWidth: 32, halign: 'left' },
        9: { cellWidth: 18, halign: 'center' },
        10: { cellWidth: 36, halign: 'left' },
      },
    });

    cursorY =
      ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? cursorY + 18) + 7;
  }

  if (showKeluar) {
    if (cursorY + 30 > pageHeight - 14) {
      doc.addPage();
      cursorY = 14;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(146, 64, 14);
    doc.text(`B. DATA SISWA KELUAR (${keluarItems.length})`, marginX, cursorY);
    cursorY += 2.5;

    const keluarBody =
      keluarItems.length > 0
        ? keluarItems.map((item, idx) => [
            String(idx + 1),
            item.studentName || '—',
            item.nisn || '—',
            item.nipd || '—',
            item.targetClass || '—',
            formatIndonesianFullDate(item.mutationDate) || item.mutationDate || '—',
            item.destinationSchool || '—',
            item.letterNumber || '—',
            item.reasonOrNote || '—',
          ])
        : [['', 'Belum ada data siswa keluar.', '', '', '', '', '', '', '']];

    // Total usable width = 273mm:
    // 10 + 44 + 24 + 24 + 26 + 28 + 42 + 35 + 40 = 273mm
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 12, bottom: 12 },
      head: [
        [
          'No',
          'Nama Lengkap Siswa',
          'NISN',
          'NIPD',
          'Kelas / Rombel Terakhir',
          'Tanggal Keluar',
          'Sekolah Tujuan',
          'No. Surat Keluar',
          'Alasan / Keterangan Mutasi',
        ],
      ],
      body: keluarBody,
      showHead: 'everyPage',
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: { top: 1.6, right: 1.6, bottom: 1.6, left: 1.6 },
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
        valign: 'middle',
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [254, 243, 199],
        textColor: [146, 64, 14],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 7.6,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 44, halign: 'left' },
        2: { cellWidth: 24, halign: 'center' },
        3: { cellWidth: 24, halign: 'center' },
        4: { cellWidth: 26, halign: 'center' },
        5: { cellWidth: 28, halign: 'center' },
        6: { cellWidth: 42, halign: 'left' },
        7: { cellWidth: 35, halign: 'left' },
        8: { cellWidth: 40, halign: 'left' },
      },
    });

    cursorY =
      ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? cursorY + 18) + 8;
  }

  let footerY = cursorY + 2;
  if (footerY + 34 > pageHeight - 10) {
    doc.addPage();
    footerY = 16;
  }

  const rightColX = 205;
  const city = formatCityTitleCase(settings.identity.city || 'Bekasi');
  const todayStr = formatIndonesianFullDate(new Date().toISOString().slice(0, 10));
  const principalPos = settings.principal.position?.trim() || 'Kepala Sekolah';
  const principalName =
    settings.principal.name?.trim() || '........................................';
  const principalNip = settings.principal.nip?.trim() || '—';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`${city}, ${todayStr}`, rightColX, footerY);
  doc.text(principalPos, rightColX, footerY + 5);

  const signY = footerY + 22;
  doc.setFont('helvetica', 'bold');
  doc.text(principalName, rightColX, signY);
  const nameWidth = doc.getTextWidth(principalName);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(rightColX, signY + 0.8, rightColX + nameWidth, signY + 0.8);

  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${principalNip}`, rightColX, signY + 4.8);

  const todayIso = new Date().toISOString().slice(0, 10);
  doc.save(`Rekap-Mutasi-Siswa-${todayIso}.pdf`);
}
