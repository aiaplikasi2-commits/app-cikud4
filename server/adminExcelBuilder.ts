import ExcelJS from 'exceljs';
import type { SchoolSettings } from '../src/types/settings.ts';
import type { FinanceRecord, FinanceSummary } from '../src/types/finance.ts';
import type { InventoryItemRecord } from '../src/types/sarpras.ts';
import type { StaffAttendanceSheet } from '../src/types/schoolOps.ts';
import type { TeacherRecord } from '../src/types/teacher.ts';

function applyThinBorder(cell: ExcelJS.Cell): void {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };
}

function addSchoolTitleBlock(
  ws: ExcelJS.Worksheet,
  settings: SchoolSettings,
  title: string,
  subtitle: string,
  colCount: number
): number {
  const schoolName = (settings.identity.schoolName || 'SEKOLAH').toUpperCase();
  const dept = (settings.identity.department || 'DINAS PENDIDIKAN').toUpperCase();
  const lastCol = ws.getColumn(colCount).letter;

  ws.mergeCells(`A1:${lastCol}1`);
  const r1 = ws.getCell('A1');
  r1.value = dept;
  r1.font = { name: 'Calibri', size: 11, bold: true };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A2:${lastCol}2`);
  const r2 = ws.getCell('A2');
  r2.value = schoolName;
  r2.font = { name: 'Calibri', size: 14, bold: true };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A3:${lastCol}3`);
  const r3 = ws.getCell('A3');
  r3.value = title;
  r3.font = { name: 'Calibri', size: 12, bold: true };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A4:${lastCol}4`);
  const r4 = ws.getCell('A4');
  r4.value = subtitle;
  r4.font = { name: 'Calibri', size: 10, italic: true };
  r4.alignment = { horizontal: 'center', vertical: 'middle' };

  return 6;
}

export async function buildFinanceExcelBuffer(params: {
  settings: SchoolSettings;
  entries: FinanceRecord[];
  summary: FinanceSummary;
  filterLabel: string;
}): Promise<Buffer> {
  const { settings, entries, summary, filterLabel } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.identity.schoolName || 'Administrasi Sekolah';
  const ws = wb.addWorksheet('Buku Kas Umum');

  ws.columns = [
    { width: 6 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
    { width: 22 },
    { width: 38 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
  ];

  const startRow = addSchoolTitleBlock(
    ws,
    settings,
    'BUKU KAS UMUM (BKU) & REALISASI ANGGARAN SEKOLAH',
    `${filterLabel} · Tahun Ajaran ${settings.identity.academicYear || '-'}`,
    9
  );

  const headers = [
    'No',
    'Tanggal',
    'No. Bukti',
    'Sumber Dana',
    'Kategori',
    'Uraian Transaksi',
    'Pemasukan (Rp)',
    'Pengeluaran (Rp)',
    'Catatan',
  ];
  const headerRow = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D274D' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell);
  });
  headerRow.height = 24;

  const chrono = [...entries].sort((a, b) => a.txDate.localeCompare(b.txDate));
  let rowIdx = startRow + 1;
  chrono.forEach((item, idx) => {
    const row = ws.getRow(rowIdx++);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = item.txDate;
    row.getCell(3).value = item.proofNumber || '-';
    row.getCell(4).value = item.fundSource.replace(/_/g, ' ');
    row.getCell(5).value = item.category.replace(/_/g, ' ');
    row.getCell(6).value = item.description;
    row.getCell(7).value = item.type === 'MASUK' ? item.amount : 0;
    row.getCell(8).value = item.type === 'KELUAR' ? item.amount : 0;
    row.getCell(9).value = item.notes || '';

    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = {
        horizontal: c === 1 || c === 2 ? 'center' : c === 7 || c === 8 ? 'right' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
      if (c === 7 || c === 8) {
        cell.numFmt = '#,##0';
      }
      applyThinBorder(cell);
    }
  });

  const totalRow = ws.getRow(rowIdx++);
  ws.mergeCells(`A${totalRow.number}:F${totalRow.number}`);
  totalRow.getCell(1).value = `TOTAL (Saldo Akhir: Rp ${summary.balance.toLocaleString('id-ID')})`;
  totalRow.getCell(7).value = summary.totalIncome;
  totalRow.getCell(8).value = summary.totalExpense;
  totalRow.getCell(9).value = `Saldo: ${summary.balance.toLocaleString('id-ID')}`;
  for (let c = 1; c <= 9; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    if (c === 7 || c === 8) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    applyThinBorder(cell);
  }

  const signRow = rowIdx + 2;
  ws.getCell(`B${signRow}`).value = 'Mengetahui,';
  ws.getCell(`B${signRow + 1}`).value = settings.principal.position || 'Kepala Sekolah';
  ws.getCell(`B${signRow + 5}`).value = settings.principal.name || '................................';
  ws.getCell(`B${signRow + 5}`).font = { bold: true, underline: true };
  ws.getCell(`B${signRow + 6}`).value = `NIP. ${settings.principal.nip || '-'}`;

  ws.getCell(`G${signRow}`).value = `${settings.identity.city || ''}`;
  ws.getCell(`G${signRow + 1}`).value = settings.operator.position || 'Operator / Bendahara';
  ws.getCell(`G${signRow + 5}`).value = settings.operator.name || '................................';
  ws.getCell(`G${signRow + 5}`).font = { bold: true, underline: true };
  ws.getCell(`G${signRow + 6}`).value = `NIP. ${settings.operator.nip || '-'}`;

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildInventoryExcelBuffer(params: {
  settings: SchoolSettings;
  items: InventoryItemRecord[];
  filterLabel: string;
}): Promise<Buffer> {
  const { settings, items, filterLabel } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.identity.schoolName || 'Administrasi Sekolah';
  const ws = wb.addWorksheet('Inventaris Sarpras');

  ws.columns = [
    { width: 6 },
    { width: 14 },
    { width: 28 },
    { width: 18 },
    { width: 18 },
    { width: 10 },
    { width: 10 },
    { width: 16 },
    { width: 12 },
    { width: 16 },
  ];

  const startRow = addSchoolTitleBlock(
    ws,
    settings,
    'DAFTAR INVENTARIS SARANA & PRASARANA SEKOLAH',
    `${filterLabel} · Tahun Ajaran ${settings.identity.academicYear || '-'}`,
    10
  );

  const headers = [
    'No',
    'Kode Barang',
    'Nama Barang / Aset',
    'Kategori',
    'Lokasi / Ruang',
    'Jumlah',
    'Satuan',
    'Kondisi',
    'Tahun',
    'Nilai Satuan (Rp)',
  ];
  const headerRow = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F53BD' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell);
  });
  headerRow.height = 24;

  let rowIdx = startRow + 1;
  items.forEach((item, idx) => {
    const row = ws.getRow(rowIdx++);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = item.itemCode;
    row.getCell(3).value = item.name;
    row.getCell(4).value = item.category.replace(/_/g, ' ');
    row.getCell(5).value = item.roomLocation;
    row.getCell(6).value = item.quantity;
    row.getCell(7).value = item.unit;
    row.getCell(8).value = item.condition.replace(/_/g, ' ');
    row.getCell(9).value = item.acquisitionYear;
    row.getCell(10).value = item.unitValue || 0;

    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = {
        horizontal: c === 1 || c === 6 || c === 9 ? 'center' : c === 10 ? 'right' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
      if (c === 10) cell.numFmt = '#,##0';
      applyThinBorder(cell);
    }
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildStaffAttendanceExcelBuffer(params: {
  settings: SchoolSettings;
  month: string;
  teachers: TeacherRecord[];
  sheets: StaffAttendanceSheet[];
}): Promise<Buffer> {
  const { settings, month, teachers, sheets } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.identity.schoolName || 'Administrasi Sekolah';
  const ws = wb.addWorksheet('Rekap Absen PTK');

  ws.columns = [
    { width: 6 },
    { width: 30 },
    { width: 22 },
    { width: 18 },
    { width: 10 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 12 },
  ];

  const startRow = addSchoolTitleBlock(
    ws,
    settings,
    'REKAP KEHADIRAN GURU & TENAGA KEPENDIDIKAN (PTK)',
    `Periode Bulan: ${month} · Tahun Ajaran ${settings.identity.academicYear || '-'}`,
    10
  );

  const headers = [
    'No',
    'Nama PTK',
    'NIP',
    'Jenis PTK / Jabatan',
    'Hadir',
    'Dinas Luar',
    'Sakit',
    'Izin',
    'Cuti',
    'Tugas Piket',
  ];
  const headerRow = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087338' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell);
  });
  headerRow.height = 24;

  const sortedTeachers = [...teachers].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  let rowIdx = startRow + 1;
  sortedTeachers.forEach((t, idx) => {
    let hadir = 0;
    let dl = 0;
    let sakit = 0;
    let izin = 0;
    let cuti = 0;
    let piket = 0;
    for (const s of sheets) {
      const entry = s.entries?.[t.id];
      if (!entry) continue;
      if (entry.status === 'HADIR') hadir++;
      else if (entry.status === 'DINAS_LUAR') dl++;
      else if (entry.status === 'SAKIT') sakit++;
      else if (entry.status === 'IZIN') izin++;
      else if (entry.status === 'CUTI') cuti++;
      if (entry.isDutyOfficer) piket++;
    }

    const row = ws.getRow(rowIdx++);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = t.nama;
    row.getCell(3).value = t.nip || '-';
    row.getCell(4).value = t.jenisPtk || t.jabatan || '-';
    row.getCell(5).value = hadir;
    row.getCell(6).value = dl;
    row.getCell(7).value = sakit;
    row.getCell(8).value = izin;
    row.getCell(9).value = cuti;
    row.getCell(10).value = piket;

    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = {
        horizontal: c === 1 || c >= 5 ? 'center' : 'left',
        vertical: 'middle',
      };
      applyThinBorder(cell);
    }
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
