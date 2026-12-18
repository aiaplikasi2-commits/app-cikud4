import * as XLSX from 'xlsx';

export interface SheetExportConfig {
  name: string;
  title?: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'Data').slice(0, 31);
}

function normalizeCellValue(val: string | number | boolean | null | undefined): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'Ya' : 'Tidak';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : '';
  }
  return String(val);
}

export function downloadWorkbookXlsx(params: {
  filename: string;
  sheets: SheetExportConfig[];
}): void {
  const wb = XLSX.utils.book_new();

  for (const sheet of params.sheets) {
    const aoa: Array<Array<string | number>> = [];
    if (sheet.title) {
      aoa.push([sheet.title]);
    }
    if (sheet.subtitle) {
      aoa.push([sheet.subtitle]);
    }
    if (sheet.title || sheet.subtitle) {
      aoa.push([]);
    }

    aoa.push(sheet.headers);
    for (const row of sheet.rows) {
      aoa.push(row.map(normalizeCellValue));
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Compute readable column widths across headers + data rows
    const headerRowOffset = (sheet.title ? 1 : 0) + (sheet.subtitle ? 1 : 0) + (sheet.title || sheet.subtitle ? 1 : 0);
    const colCount = sheet.headers.length;
    const widths: Array<{ wch: number }> = [];
    for (let c = 0; c < colCount; c++) {
      let maxLen = String(sheet.headers[c] || '').length;
      for (let r = headerRowOffset + 1; r < aoa.length; r++) {
        const cellVal = String(aoa[r]?.[c] ?? '');
        if (cellVal.length > maxLen) {
          maxLen = cellVal.length;
        }
      }
      widths.push({ wch: Math.min(48, Math.max(10, maxLen + 3)) });
    }
    ws['!cols'] = widths;

    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheet.name));
  }

  const finalName = params.filename.toLowerCase().endsWith('.xlsx')
    ? params.filename
    : `${params.filename}.xlsx`;
  XLSX.writeFile(wb, finalName);
}

export function downloadTextFile(params: {
  filename: string;
  content: string;
  mimeType?: string;
}): void {
  const blob = new Blob([params.content], {
    type: params.mimeType || 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function normalizeIndonesianWhatsAppNumber(raw?: string | null): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWhatsAppUrl(message: string, phoneNumber?: string): string {
  const normalizedPhone = normalizeIndonesianWhatsAppNumber(phoneNumber);
  const encodedText = encodeURIComponent(message.trim());
  if (normalizedPhone) {
    return `https://wa.me/${normalizedPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export function formatTodayId(): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatWhatsAppReport(params: {
  title: string;
  schoolName?: string;
  subtitle?: string;
  lines: Array<string | null | undefined | false>;
  footer?: string;
}): string {
  const parts: string[] = [];
  parts.push(`*${params.title.toUpperCase()}*`);
  if (params.schoolName?.trim()) {
    parts.push(`Sekolah: ${params.schoolName.trim()}`);
  }
  if (params.subtitle?.trim()) {
    parts.push(params.subtitle.trim());
  }
  parts.push(`Tanggal: ${formatTodayId()}`);
  parts.push('----------------------------------');
  let prevBlank = false;
  for (const line of params.lines) {
    if (typeof line !== 'string') continue;
    if (!line.trim()) {
      if (!prevBlank && parts.length > 0) {
        parts.push('');
        prevBlank = true;
      }
      continue;
    }
    parts.push(line);
    prevBlank = false;
  }
  while (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }
  if (params.footer?.trim()) {
    parts.push('----------------------------------');
    parts.push(params.footer.trim());
  }
  return parts.join('\n');
}
