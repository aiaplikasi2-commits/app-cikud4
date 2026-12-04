import ExcelJS from 'exceljs';
import type { StudentMutationRecord } from '../src/types/mutation.ts';
import type { SchoolSettings } from '../src/types/settings.ts';

function formatBirthCombined(birthPlace: string, birthDate: string): string {
  const p = (birthPlace || '').trim();
  const d = (birthDate || '').trim();
  if (p && d) return `${p}, ${d}`;
  return p || d || '-';
}

function applyHeaderStyle(row: ExcelJS.Row, fillArgb: string) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillArgb },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  row.height = 24;
}

export async function buildMutationExcelBuffer(params: {
  settings: SchoolSettings;
  items: StudentMutationRecord[];
  filterLabel?: string;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = params.settings.identity.schoolName || 'Administrasi Sekolah';
  wb.created = new Date();

  const masukList = params.items.filter((i) => i.mutationType === 'MASUK');
  const keluarList = params.items.filter((i) => i.mutationType === 'KELUAR');

  const schoolName = (params.settings.identity.schoolName || 'SEKOLAH').toUpperCase();
  const academicYear = params.settings.identity.academicYear || '-';

  // Sheet 1: Siswa Masuk
  const wsIn = wb.addWorksheet('Siswa Masuk');
  wsIn.mergeCells('A1:K1');
  wsIn.getCell('A1').value = `REKAPITULASI SISWA MASUK — ${schoolName}`;
  wsIn.getCell('A1').font = { bold: true, size: 13 };
  wsIn.mergeCells('A2:K2');
  wsIn.getCell('A2').value = `Tahun Pelajaran: ${academicYear}${
    params.filterLabel ? ` | Filter: ${params.filterLabel}` : ''
  }`;
  wsIn.getCell('A2').font = { size: 10, color: { argb: 'FF475569' } };

  const inHeader = wsIn.getRow(4);
  inHeader.values = [
    'No',
    'Nama Lengkap Siswa',
    'NISN',
    'NIPD',
    'Tempat & Tanggal Lahir',
    'JK',
    'Asal Sekolah Sebelumnya',
    'Tanggal Diterima',
    'Nomor Surat Diterima',
    'Kelas / Rombel Tujuan',
    'Keterangan',
  ];
  applyHeaderStyle(inHeader, 'FF047857');

  masukList.forEach((item, idx) => {
    const row = wsIn.addRow([
      idx + 1,
      item.studentName,
      item.nisn || '-',
      item.nipd || '-',
      formatBirthCombined(item.birthPlace, item.birthDate),
      item.gender || '-',
      item.originSchool || '-',
      item.mutationDate || '-',
      item.letterNumber || '-',
      item.targetClass || '-',
      item.reasonOrNote || '-',
    ]);
    row.eachCell((cell, colNum) => {
      cell.font = { size: 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 || colNum === 6 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  wsIn.columns = [
    { width: 6 },
    { width: 26 },
    { width: 14 },
    { width: 14 },
    { width: 24 },
    { width: 8 },
    { width: 26 },
    { width: 15 },
    { width: 24 },
    { width: 16 },
    { width: 28 },
  ];

  // Sheet 2: Siswa Keluar
  const wsOut = wb.addWorksheet('Siswa Keluar');
  wsOut.mergeCells('A1:I1');
  wsOut.getCell('A1').value = `REKAPITULASI SISWA KELUAR — ${schoolName}`;
  wsOut.getCell('A1').font = { bold: true, size: 13 };
  wsOut.mergeCells('A2:I2');
  wsOut.getCell('A2').value = `Tahun Pelajaran: ${academicYear}${
    params.filterLabel ? ` | Filter: ${params.filterLabel}` : ''
  }`;
  wsOut.getCell('A2').font = { size: 10, color: { argb: 'FF475569' } };

  const outHeader = wsOut.getRow(4);
  outHeader.values = [
    'No',
    'Nama Lengkap Siswa',
    'NISN',
    'NIPD',
    'Kelas / Rombel Terakhir',
    'Tanggal Keluar',
    'Sekolah Tujuan',
    'Nomor Surat Keterangan Keluar',
    'Alasan / Keterangan Mutasi',
  ];
  applyHeaderStyle(outHeader, 'FFB45309');

  keluarList.forEach((item, idx) => {
    const row = wsOut.addRow([
      idx + 1,
      item.studentName,
      item.nisn || '-',
      item.nipd || '-',
      item.targetClass || '-',
      item.mutationDate || '-',
      item.destinationSchool || '-',
      item.letterNumber || '-',
      item.reasonOrNote || '-',
    ]);
    row.eachCell((cell, colNum) => {
      cell.font = { size: 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  wsOut.columns = [
    { width: 6 },
    { width: 26 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 15 },
    { width: 28 },
    { width: 24 },
    { width: 30 },
  ];

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
