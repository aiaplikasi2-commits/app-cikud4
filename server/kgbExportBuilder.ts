import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolSettings } from '../src/types/settings.ts';
import type { TeacherRecord } from '../src/types/teacher.ts';
import type {
  KgbOverviewResponse,
  KgbRecord,
  KgbTeacherSummary,
} from '../src/types/kgb.ts';
import { getTeacherCareerSummary } from '../src/lib/teacherCareer.ts';

function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(value))}`;
}

function formatMasaKerja(tahun: number, bulan: number): string {
  return `${tahun} thn ${bulan} bln`;
}

function reminderLabel(status: KgbTeacherSummary['reminderStatus']): string {
  if (status === 'JATUH_TEMPO') return 'Sudah Jatuh Tempo';
  if (status === 'MENDEKATI') return 'Mendekati KGB';
  if (status === 'AMAN') return 'Terjadwal';
  return 'Belum Ada KGB';
}

export async function buildKgbExcelWorkbookBuffer(params: {
  teachers: TeacherRecord[];
  kgbItems: KgbRecord[];
  overview: KgbOverviewResponse;
  school: SchoolSettings;
}): Promise<Buffer> {
  const { teachers, kgbItems, overview, school } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = school.identity?.schoolName || 'Administrasi Sekolah';
  wb.created = new Date();

  const schoolName = school.identity?.schoolName?.trim() || 'Sekolah';
  const academicYear = school.identity?.academicYear?.trim() || '';
  const teacherMap = new Map<string, TeacherRecord>();
  for (const t of teachers) teacherMap.set(t.id, t);

  const sortedTeachers = teachers
    .slice()
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  // Sheet 1: Data Guru & Status KGB
  const wsGuru = wb.addWorksheet('Data Guru');
  wsGuru.addRow([`DATA GURU & STATUS KENAIKAN GAJI BERKALA - ${schoolName}`]);
  wsGuru.addRow([
    academicYear ? `Tahun Ajaran ${academicYear}` : 'Administrasi Kepegawaian Guru',
    `Tanggal Ekspor: ${formatDateId(new Date().toISOString().slice(0, 10))}`,
  ]);
  wsGuru.addRow([]);

  const guruHeaders = [
    'No',
    'Nama Lengkap Guru',
    'NIP',
    'NUPTK',
    'JK',
    'Tempat Lahir',
    'Tanggal Lahir',
    'Pangkat / Golongan',
    'Jabatan',
    'Status Kepegawaian',
    'Unit Kerja',
    'SK Awal Pertama',
    'Masa Kerja (Otomatis)',
    'Bulan & Tahun Pensiun',
    'TMT Bekerja',
    'Pendidikan Terakhir',
    'No. Telepon / HP',
    'Alamat',
    'Jumlah Riwayat SK KGB',
    'No. SK KGB Terakhir',
    'TMT KGB Terakhir',
    'Gaji Pokok Terakhir',
    'Estimasi KGB Berikutnya',
    'Status Pengingat KGB',
    'Catatan',
  ];
  const headerRow1 = wsGuru.addRow(guruHeaders);
  headerRow1.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF17325C' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  sortedTeachers.forEach((t, idx) => {
    const sum = overview.teacherSummaries[t.id];
    const latest = sum?.latestKgb;
    const career = getTeacherCareerSummary(t);
    const row = wsGuru.addRow([
      idx + 1,
      t.nama,
      t.nip || '-',
      t.nuptk || '-',
      t.jk || '-',
      t.tempatLahir || '-',
      formatDateId(t.tanggalLahir),
      latest?.golonganSesudah || t.pangkatGolongan || '-',
      t.jabatan || t.jenisPtk || '-',
      t.statusKepegawaian || '-',
      t.unitKerja || schoolName,
      career.skAwal ? career.skAwal.periodLabel : '-',
      career.masaKerja ? career.masaKerja.label : '-',
      career.pensiun ? `${career.pensiun.pensiunLabel} (BUP ${career.pensiun.bup} thn)` : '-',
      formatDateId(t.tmtBekerja || t.tmtPengangkatan),
      t.pendidikanTerakhir || '-',
      t.hp || t.telepon || '-',
      t.alamatJalan || '-',
      sum?.totalKgb ?? 0,
      latest?.nomorSk || '-',
      formatDateId(latest?.tmtKgb),
      latest ? latest.gajiPokokSesudah : null,
      formatDateId(sum?.nextKgbDate),
      reminderLabel(sum?.reminderStatus || 'BELUM_ADA_KGB'),
      t.catatan || '-',
    ]);
    const salaryCell = row.getCell(22);
    if (latest) {
      salaryCell.numFmt = '"Rp "#,##0';
    } else {
      salaryCell.value = '-';
    }
  });

  wsGuru.views = [{ state: 'frozen', ySplit: 4 }];
  wsGuru.columns.forEach((col, i) => {
    col.width = i === 1 ? 28 : i === 14 || i === 21 ? 26 : i === 2 || i === 3 ? 21 : 18;
  });

  // Sheet 2: Riwayat SK KGB Lengkap
  const wsKgb = wb.addWorksheet('Riwayat SK KGB');
  wsKgb.addRow([`RIWAYAT LENGKAP SK KENAIKAN GAJI BERKALA - ${schoolName}`]);
  wsKgb.addRow([`Total SK Tersimpan: ${kgbItems.length}`]);
  wsKgb.addRow([]);

  const kgbHeaders = [
    'No',
    'Nama Guru',
    'NIP',
    'Nomor SK KGB',
    'Tanggal SK',
    'TMT KGB',
    'Masa Kerja',
    'Golongan Sebelum',
    'Golongan Sesudah',
    'Gaji Pokok Sebelum',
    'Gaji Pokok Sesudah',
    'Total Gaji Sebelum',
    'Total Gaji Sesudah',
    'Kenaikan (%)',
    'Pejabat Penetap',
    'Dokumen SK',
    'Catatan',
  ];
  const headerRow2 = wsKgb.addRow(kgbHeaders);
  headerRow2.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F53BD' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  const sortedKgb = kgbItems.slice().sort((a, b) => {
    const nameA = teacherMap.get(a.teacherId)?.nama || '';
    const nameB = teacherMap.get(b.teacherId)?.nama || '';
    const nameCmp = nameA.localeCompare(nameB, 'id');
    if (nameCmp !== 0) return nameCmp;
    return (a.tmtKgb || '').localeCompare(b.tmtKgb || '');
  });

  sortedKgb.forEach((r, idx) => {
    const t = teacherMap.get(r.teacherId);
    const row = wsKgb.addRow([
      idx + 1,
      t?.nama || '(Guru Dihapus)',
      t?.nip || '-',
      r.nomorSk,
      formatDateId(r.tanggalSk),
      formatDateId(r.tmtKgb),
      formatMasaKerja(r.masaKerjaTahun, r.masaKerjaBulan),
      r.golonganSebelum || '-',
      r.golonganSesudah || '-',
      r.gajiPokokSebelum,
      r.gajiPokokSesudah,
      r.totalGajiSebelum ?? '-',
      r.totalGajiSesudah ?? '-',
      r.persentaseKenaikan,
      r.pejabatPenetap,
      r.fileSk ? r.fileSk.originalName : 'Belum diunggah',
      r.catatan || '-',
    ]);
    row.getCell(10).numFmt = '"Rp "#,##0';
    row.getCell(11).numFmt = '"Rp "#,##0';
    if (r.totalGajiSebelum !== null) row.getCell(12).numFmt = '"Rp "#,##0';
    if (r.totalGajiSesudah !== null) row.getCell(13).numFmt = '"Rp "#,##0';
    row.getCell(14).numFmt = '0.00"%"';
  });

  wsKgb.views = [{ state: 'frozen', ySplit: 4 }];
  wsKgb.columns.forEach((col, i) => {
    col.width = i === 1 || i === 14 ? 26 : i === 3 ? 24 : 17;
  });

  // Sheet 3: Rekap Gaji Pokok Terakhir Guru
  const wsRekap = wb.addWorksheet('Rekap Gaji Terakhir');
  wsRekap.addRow([`REKAP GAJI POKOK TERAKHIR GURU - ${schoolName}`]);
  wsRekap.addRow(['Berdasarkan SK Kenaikan Gaji Berkala Terbaru']);
  wsRekap.addRow([]);

  const rekapHeaders = [
    'No',
    'Nama Guru',
    'NIP',
    'Jabatan',
    'Status Kepegawaian',
    'Golongan Terakhir',
    'Nomor SK Terakhir',
    'TMT KGB Terakhir',
    'Gaji Pokok Terakhir',
    'Total Gaji Terakhir',
    'Estimasi KGB Berikutnya',
  ];
  const headerRow3 = wsRekap.addRow(rekapHeaders);
  headerRow3.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF087338' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  sortedTeachers.forEach((t, idx) => {
    const sum = overview.teacherSummaries[t.id];
    const latest = sum?.latestKgb;
    const row = wsRekap.addRow([
      idx + 1,
      t.nama,
      t.nip || '-',
      t.jabatan || t.jenisPtk || '-',
      t.statusKepegawaian || '-',
      latest?.golonganSesudah || t.pangkatGolongan || '-',
      latest?.nomorSk || '-',
      formatDateId(latest?.tmtKgb),
      latest ? latest.gajiPokokSesudah : '-',
      latest?.totalGajiSesudah !== null && latest?.totalGajiSesudah !== undefined
        ? latest.totalGajiSesudah
        : '-',
      formatDateId(sum?.nextKgbDate),
    ]);
    if (latest) row.getCell(9).numFmt = '"Rp "#,##0';
    if (latest?.totalGajiSesudah !== null && latest?.totalGajiSesudah !== undefined) {
      row.getCell(10).numFmt = '"Rp "#,##0';
    }
  });

  wsRekap.views = [{ state: 'frozen', ySplit: 4 }];
  wsRekap.columns.forEach((col, i) => {
    col.width = i === 1 ? 28 : i === 6 ? 24 : 18;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildTeacherKgbPdfBuffer(params: {
  teacher: TeacherRecord;
  records: KgbRecord[];
  summary: KgbTeacherSummary;
  school: SchoolSettings;
}): Buffer {
  const { teacher, records, summary, school } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const schoolName = school.identity?.schoolName?.trim() || 'SEKOLAH DASAR';
  const department = school.identity?.department?.trim() || 'DINAS PENDIDIKAN';
  const city = school.identity?.city?.trim() || '';

  // Kop Formal Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(department.toUpperCase(), pageWidth / 2, 14, { align: 'center' });
  doc.setFontSize(13);
  doc.text(schoolName.toUpperCase(), pageWidth / 2, 20, { align: 'center' });
  if (city) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(city, pageWidth / 2, 25, { align: 'center' });
  }
  doc.setLineWidth(0.7);
  doc.line(14, 28, pageWidth - 14, 28);
  doc.setLineWidth(0.2);
  doc.line(14, 29.2, pageWidth - 14, 29.2);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('RIWAYAT SK KENAIKAN GAJI BERKALA (KGB)', pageWidth / 2, 37, {
    align: 'center',
  });

  // Identitas Guru block
  let y = 45;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('IDENTITAS GURU', 14, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const career = getTeacherCareerSummary(teacher);
  const identityLines: Array<[string, string]> = [
    ['Nama Lengkap', teacher.nama || '-'],
    ['NIP / NUPTK', `${teacher.nip || '-'} / ${teacher.nuptk || '-'}`],
    [
      'Tempat, Tgl Lahir',
      `${teacher.tempatLahir || '-'}, ${formatDateId(teacher.tanggalLahir)}`,
    ],
    [
      'Pangkat / Golongan',
      summary.latestKgb?.golonganSesudah || teacher.pangkatGolongan || '-',
    ],
    ['Jabatan', teacher.jabatan || teacher.jenisPtk || '-'],
    ['Status Kepegawaian', teacher.statusKepegawaian || '-'],
    ['Unit Kerja', teacher.unitKerja || schoolName],
    [
      'SK Pertama & Masa Kerja',
      `${career.skAwal ? career.skAwal.periodLabel : '-'} (${career.masaKerja ? career.masaKerja.label : '-'})`,
    ],
    [
      'Perkiraan Pensiun',
      career.pensiun
        ? `${career.pensiun.pensiunLabel} (BUP ${career.pensiun.bup} thn · ${career.pensiun.sisaLabel})`
        : '-',
    ],
    ['Pendidikan Terakhir', teacher.pendidikanTerakhir || '-'],
  ];

  for (const [label, val] of identityLines) {
    doc.text(label, 14, y);
    doc.text(':', 56, y);
    doc.text(String(val), 60, y);
    y += 4.6;
  }

  // Gaji Terakhir box
  y += 2;
  doc.setDrawColor(200);
  doc.setFillColor(244, 248, 255);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('GAJI TERAKHIR (SK KGB TERBARU)', 18, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const latest = summary.latestKgb;
  if (latest) {
    doc.text(`Nomor SK: ${latest.nomorSk}`, 18, y + 12);
    doc.text(
      `TMT KGB: ${formatDateId(latest.tmtKgb)}   |   Golongan: ${
        latest.golonganSesudah || '-'
      }`,
      18,
      y + 17
    );
    doc.text(
      `Gaji Pokok Terakhir: ${formatRupiah(latest.gajiPokokSesudah)}${
        latest.totalGajiSesudah !== null
          ? `   |   Total Gaji: ${formatRupiah(latest.totalGajiSesudah)}`
          : ''
      }`,
      18,
      y + 21.8
    );
  } else {
    doc.text('Belum terdapat riwayat SK Kenaikan Gaji Berkala yang tercatat.', 18, y + 14);
  }

  y += 31;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('RIWAYAT KENAIKAN GAJI BERKALA', 14, y);

  autoTable(doc, {
    startY: y + 3,
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [23, 50, 92],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    head: [
      [
        'No',
        'Nomor SK',
        'Tgl SK',
        'TMT KGB',
        'Masa Kerja',
        'Golongan',
        'Gaji Pokok',
        'Kenaikan',
        'Pejabat Penetap',
      ],
    ],
    body:
      records.length > 0
        ? records.map((r, idx) => [
            String(idx + 1),
            r.nomorSk,
            formatDateId(r.tanggalSk),
            formatDateId(r.tmtKgb),
            formatMasaKerja(r.masaKerjaTahun, r.masaKerjaBulan),
            `${r.golonganSebelum || '-'} -> ${r.golonganSesudah || '-'}`,
            formatRupiah(r.gajiPokokSesudah),
            `${r.persentaseKenaikan.toFixed(2)}%`,
            r.pejabatPenetap,
          ])
        : [['-', 'Belum ada riwayat SK KGB', '-', '-', '-', '-', '-', '-', '-']],
  });

  // Footer signature
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? y + 25;
  const sigY = Math.min(doc.internal.pageSize.getHeight() - 38, finalY + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const sigX = pageWidth - 72;
  const todayText = `${city ? `${city}, ` : ''}${formatDateId(
    new Date().toISOString().slice(0, 10)
  )}`;
  doc.text(todayText, sigX, sigY);
  doc.text(school.principal?.position?.trim() || 'Kepala Sekolah', sigX, sigY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.principal?.name?.trim() || '____________________', sigX, sigY + 23);
  doc.setFont('helvetica', 'normal');
  doc.text(
    school.principal?.nip?.trim() ? `NIP. ${school.principal.nip.trim()}` : 'NIP. -',
    sigX,
    sigY + 27.5
  );

  const ab = doc.output('arraybuffer');
  return Buffer.from(ab);
}
