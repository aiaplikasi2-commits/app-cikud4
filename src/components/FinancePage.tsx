import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  BellPlus,
  CheckCircle2,
  FileSpreadsheet,
  FileWarning,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  FinanceCategory,
  FinanceFundSource,
  FinanceInputPayload,
  FinanceRecord,
  FinanceSummary,
  FinanceTxType,
} from '../types/finance';
import type { SchoolSettings } from '../types/settings';
import { EMPTY_SCHOOL_SETTINGS } from '../types/settings';
import {
  createFinanceEntry,
  deleteFinanceEntry,
  downloadFinanceExcel,
  listFinanceEntries,
  updateFinanceEntry,
} from '../lib/financeApi';
import { createDinasReport } from '../lib/dashboardInfoApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { resolveAssetUrl } from '../lib/authApi';
import { formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { subscribeAppDataUpdated } from '../lib/liveSync';

interface FinancePageProps {
  onBack: () => void;
  onNavigateReports?: () => void;
}

const FUND_SOURCE_OPTIONS: Array<{ value: FinanceFundSource; label: string }> = [
  { value: 'BOS_REGULER', label: 'BOS Reguler' },
  { value: 'BOP_DAERAH', label: 'BOP Daerah' },
  { value: 'KOMITE', label: 'Dana Komite' },
  { value: 'LAINNYA', label: 'Sumber Lainnya' },
];

const CATEGORY_OPTIONS: Array<{ value: FinanceCategory; label: string }> = [
  { value: 'PENERIMAAN_DANA', label: 'Penerimaan / Pencairan Dana' },
  { value: 'OPERASIONAL_SEKOLAH', label: 'Operasional Sekolah' },
  { value: 'BELANJA_BARANG_JASA', label: 'Belanja Barang & Jasa' },
  { value: 'BELANJA_MODAL_SARPRAS', label: 'Belanja Modal / Sarpras' },
  { value: 'HONOR_PEGAWAI', label: 'Honor / Jasa Pegawai' },
  { value: 'PEMELIHARAAN', label: 'Pemeliharaan Gedung / Alat' },
  { value: 'KEGIATAN_SISWA', label: 'Kegiatan Kesiswaan / Lomba' },
  { value: 'LAINNYA', label: 'Pengeluaran Lainnya' },
];

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function getTodayJakartaIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback
  }
  return new Date().toISOString().slice(0, 10);
}

function formatRupiah(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

function formatDateId(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return iso || '-';
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${m[3]} ${monthName.slice(0, 3)} ${m[1]}`;
}

function formatMonthId(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec((monthIso || '').trim());
  if (!m) return 'Semua Periode';
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${monthName} ${m[1]}`;
}

function getFundLabel(value: FinanceFundSource): string {
  return FUND_SOURCE_OPTIONS.find((x) => x.value === value)?.label || value;
}

function getCategoryLabel(value: FinanceCategory): string {
  return CATEGORY_OPTIONS.find((x) => x.value === value)?.label || value;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlViaIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      iframe.remove();
    }, 800);
  };

  iframe.onload = () => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        cleanup();
      }
    }, 250);
  };
}

interface FinanceFormState {
  txDate: string;
  type: FinanceTxType;
  fundSource: FinanceFundSource;
  category: FinanceCategory;
  description: string;
  proofNumber: string;
  amount: string;
  notes: string;
}

function createEmptyForm(todayIso: string): FinanceFormState {
  return {
    txDate: todayIso,
    type: 'KELUAR',
    fundSource: 'BOS_REGULER',
    category: 'OPERASIONAL_SEKOLAH',
    description: '',
    proofNumber: '',
    amount: '',
    notes: '',
  };
}

const EMPTY_SUMMARY: FinanceSummary = {
  totalIncome: 0,
  totalExpense: 0,
  balance: 0,
  totalCount: 0,
};

export const FinancePage: React.FC<FinancePageProps> = ({
  onBack,
  onNavigateReports,
}) => {
  const todayIso = getTodayJakartaIso();
  const [entries, setEntries] = useState<FinanceRecord[]>([]);
  const [summary, setSummary] = useState<FinanceSummary>(EMPTY_SUMMARY);
  const [overallSummary, setOverallSummary] =
    useState<FinanceSummary>(EMPTY_SUMMARY);
  const [settings, setSettings] = useState<SchoolSettings>(EMPTY_SCHOOL_SETTINGS);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [monthFilter, setMonthFilter] = useState(todayIso.slice(0, 7));
  const [fundSourceFilter, setFundSourceFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FinanceRecord | null>(null);
  const [formState, setFormState] = useState<FinanceFormState>(() =>
    createEmptyForm(todayIso)
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<FinanceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const [isSpjModalOpen, setIsSpjModalOpen] = useState(false);
  const [spjName, setSpjName] = useState('');
  const [spjDeadline, setSpjDeadline] = useState(todayIso);
  const [spjRecipient, setSpjRecipient] = useState(
    'Dinas Pendidikan / Tim Manajemen BOS'
  );
  const [creatingSpj, setCreatingSpj] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    const isSilent = silent === true;
    if (!isSilent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const data = await listFinanceEntries({
        month: monthFilter,
        fundSource: fundSourceFilter,
        type: typeFilter,
        search: searchQuery.trim(),
      });
      setEntries(data.entries);
      setSummary(data.summary);
      setOverallSummary(data.overallSummary);
    } catch (err) {
      if (!isSilent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat data keuangan BOS.'
        );
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  }, [monthFilter, fundSourceFilter, typeFilter, searchQuery]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void loadSchoolSettings()
      .then((res) => setSettings(res))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        void loadData(true);
        void loadSchoolSettings()
          .then((res) => setSettings(res))
          .catch(() => undefined);
      },
      { intervalMs: 25_000 }
    );
  }, [loadData]);

  const openCreateModal = (defaultType: FinanceTxType = 'KELUAR') => {
    setEditingEntry(null);
    setFormState({
      ...createEmptyForm(todayIso),
      type: defaultType,
      category:
        defaultType === 'MASUK' ? 'PENERIMAAN_DANA' : 'OPERASIONAL_SEKOLAH',
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (item: FinanceRecord) => {
    setEditingEntry(item);
    setFormState({
      txDate: item.txDate || todayIso,
      type: item.type,
      fundSource: item.fundSource,
      category: item.category,
      description: item.description,
      proofNumber: item.proofNumber || '',
      amount: String(item.amount || ''),
      notes: item.notes || '',
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(formState.amount.replace(/[^\d]/g, ''));
    if (!formState.txDate.trim()) {
      setFormError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (!formState.description.trim()) {
      setFormError('Uraian transaksi wajib diisi.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Nominal transaksi harus lebih besar dari Rp 0.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: FinanceInputPayload = {
      txDate: formState.txDate.trim(),
      type: formState.type,
      fundSource: formState.fundSource,
      category: formState.category,
      description: formState.description.trim(),
      proofNumber: formState.proofNumber.trim(),
      amount: numericAmount,
      notes: formState.notes.trim(),
    };

    try {
      if (editingEntry) {
        const updated = await updateFinanceEntry(editingEntry.id, payload);
        setSuccessMsg(`Transaksi "${updated.description}" berhasil diperbarui.`);
      } else {
        const created = await createFinanceEntry(payload);
        setSuccessMsg(`Transaksi "${created.description}" berhasil dicatat ke BKU.`);
      }
      setIsFormOpen(false);
      setEditingEntry(null);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteFinanceEntry(deleteTarget.id);
      setSuccessMsg(`Transaksi "${deleteTarget.description}" dihapus.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus transaksi.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await downloadFinanceExcel({
        month: monthFilter,
        fundSource: fundSourceFilter,
        type: typeFilter,
      });
      setSuccessMsg('File Excel Buku Kas Umum (BKU) berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor Excel BKU.'
      );
    } finally {
      setExporting(false);
    }
  };

  const runningEntries = useMemo(() => {
    // Compute chronological running balance for display
    const asc = [...entries].sort((a, b) => a.txDate.localeCompare(b.txDate));
    let running = 0;
    const withBalance = asc.map((item) => {
      running += item.type === 'MASUK' ? item.amount : -item.amount;
      return { ...item, runningBalance: running };
    });
    return withBalance.reverse();
  }, [entries]);

  const handleShareWhatsApp = () => {
    const periodeLabel = monthFilter ? formatMonthId(monthFilter) : 'Semua Periode';
    const fundLabel = fundSourceFilter
      ? getFundLabel(fundSourceFilter as FinanceFundSource)
      : 'Semua Sumber Dana';
    const recentLines = runningEntries.slice(0, 10).map((item, idx) => {
      const sign = item.type === 'MASUK' ? '+' : '-';
      return `${idx + 1}. ${formatDateId(item.txDate)} | ${item.description} | ${sign}${formatRupiah(item.amount)}`;
    });

    const message = formatWhatsAppReport({
      title: 'RINGKASAN KEUANGAN & BKU BOS',
      schoolName: settings.identity.schoolName,
      subtitle: `Periode: ${periodeLabel} · ${fundLabel}`,
      lines: [
        `Pemasukan Periode: ${formatRupiah(summary.totalIncome)}`,
        `Pengeluaran Periode: ${formatRupiah(summary.totalExpense)}`,
        `Selisih Periode Filter: ${formatRupiah(summary.balance)}`,
        `Saldo Kas Keseluruhan: ${formatRupiah(overallSummary.balance)} (${overallSummary.totalCount} transaksi)`,
        '',
        recentLines.length > 0
          ? '*Transaksi Terfilter Terbaru:*'
          : 'Belum ada transaksi pada filter ini.',
        ...recentLines,
        runningEntries.length > 10
          ? `... dan ${runningEntries.length - 10} transaksi lainnya.`
          : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });

    setSharePayload({
      title: 'Bagikan Ringkasan Keuangan BOS ke WhatsApp',
      subtitle: `${periodeLabel} • Saldo Kas: ${formatRupiah(overallSummary.balance)}`,
      message,
      downloadFilename: `ringkasan-bku-${monthFilter || 'semua'}`,
    });
  };

  const handlePrintBku = () => {
    const schoolName = settings.identity.schoolName || 'SEKOLAH';
    const department = settings.identity.department || '';
    const city = settings.identity.city || '';
    const kopUrl = resolveAssetUrl(settings.files.kop?.url);
    const ttdUrl = resolveAssetUrl(settings.files.ttd?.url);
    const principalName = settings.principal.name || '................................';
    const principalNip = settings.principal.nip
      ? `NIP. ${settings.principal.nip}`
      : '';
    const operatorName = settings.operator.name || 'Bendahara / Operator';

    const asc = [...entries].sort((a, b) => a.txDate.localeCompare(b.txDate));
    let running = 0;
    const rowsHtml = asc
      .map((item, idx) => {
        running += item.type === 'MASUK' ? item.amount : -item.amount;
        const masuk = item.type === 'MASUK' ? formatRupiah(item.amount) : '-';
        const keluar = item.type === 'KELUAR' ? formatRupiah(item.amount) : '-';
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escapeHtml(formatDateId(item.txDate))}</td>
            <td>${escapeHtml(item.proofNumber || '-')}</td>
            <td>
              <strong>${escapeHtml(item.description)}</strong><br/>
              <span style="font-size:10px;color:#475569;">${escapeHtml(
                getFundLabel(item.fundSource)
              )} &bull; ${escapeHtml(getCategoryLabel(item.category))}</span>
            </td>
            <td style="text-align:right;">${escapeHtml(masuk)}</td>
            <td style="text-align:right;">${escapeHtml(keluar)}</td>
            <td style="text-align:right;font-weight:700;">${escapeHtml(
              formatRupiah(running)
            )}</td>
          </tr>
        `;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Buku Kas Umum (BKU) - ${escapeHtml(schoolName)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
    .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    .kop img { max-width: 100%; max-height: 95px; object-fit: contain; }
    .title { text-align: center; margin: 10px 0 12px; }
    .title h1 { margin: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.4px; }
    .title p { margin: 3px 0 0; font-size: 11px; color: #334155; }
    .summary { display: flex; gap: 10px; margin-bottom: 12px; }
    .sum-box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; }
    .sum-label { font-size: 10px; color: #475569; text-transform: uppercase; }
    .sum-val { font-size: 13px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
    th, td { border: 1px solid #94a3b8; padding: 6px 7px; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; font-size: 10.5px; }
    .ttd-row { display: flex; justify-content: space-between; margin-top: 20px; page-break-inside: avoid; }
    .ttd-box { width: 42%; text-align: center; }
    .ttd-img { height: 52px; object-fit: contain; display: block; margin: 4px auto; }
  </style>
</head>
<body>
  <div class="kop">
    ${
      kopUrl
        ? `<img src="${escapeHtml(kopUrl)}" alt="Kop Sekolah" />`
        : `${department ? `<div style="font-size:11px;font-weight:700;">${escapeHtml(department.toUpperCase())}</div>` : ''}
           <div style="font-size:15px;font-weight:800;">${escapeHtml(schoolName.toUpperCase())}</div>`
    }
  </div>
  <div class="title">
    <h1>Buku Kas Umum (BKU) Keuangan Sekolah</h1>
    <p>Periode: ${escapeHtml(formatMonthId(monthFilter))}${
      fundSourceFilter
        ? ` &bull; Sumber Dana: ${escapeHtml(
            getFundLabel(fundSourceFilter as FinanceFundSource)
          )}`
        : ''
    }</p>
  </div>
  <div class="summary">
    <div class="sum-box"><div class="sum-label">Total Penerimaan</div><div class="sum-val">${escapeHtml(formatRupiah(summary.totalIncome))}</div></div>
    <div class="sum-box"><div class="sum-label">Total Pengeluaran</div><div class="sum-val">${escapeHtml(formatRupiah(summary.totalExpense))}</div></div>
    <div class="sum-box"><div class="sum-label">Selisih / Saldo Filter</div><div class="sum-val">${escapeHtml(formatRupiah(summary.balance))}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th style="width:82px;">Tanggal</th>
        <th style="width:80px;">No. Bukti</th>
        <th>Uraian &amp; Kategori</th>
        <th style="width:92px;text-align:right;">Pemasukan</th>
        <th style="width:92px;text-align:right;">Pengeluaran</th>
        <th style="width:96px;text-align:right;">Saldo</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="text-align:center;color:#64748b;">Tidak ada transaksi pada periode ini.</td></tr>'}
    </tbody>
  </table>
  <div class="ttd-row">
    <div class="ttd-box">
      <div>Mengetahui,</div>
      <div>${escapeHtml(settings.principal.position || 'Kepala Sekolah')}</div>
      ${ttdUrl ? `<img class="ttd-img" src="${escapeHtml(ttdUrl)}" alt="TTD" />` : '<div style="height:56px;"></div>'}
      <div style="font-weight:700;text-decoration:underline;">${escapeHtml(principalName)}</div>
      ${principalNip ? `<div style="font-size:10px;">${escapeHtml(principalNip)}</div>` : ''}
    </div>
    <div class="ttd-box">
      <div>${escapeHtml(city ? `${city}, ` : '')}${escapeHtml(formatDateId(todayIso))}</div>
      <div>Bendahara / Operator Sekolah</div>
      <div style="height:56px;"></div>
      <div style="font-weight:700;text-decoration:underline;">${escapeHtml(operatorName)}</div>
    </div>
  </div>
</body>
</html>`;

    printHtmlViaIframe(html);
  };

  const openSpjReminderModal = () => {
    const label = monthFilter ? formatMonthId(monthFilter) : 'Bulan Berjalan';
    setSpjName(`Pelaporan SPJ & Realisasi BOS (${label})`);
    setSpjDeadline(todayIso);
    setSpjRecipient('Dinas Pendidikan / Tim Manajemen BOS');
    setIsSpjModalOpen(true);
  };

  const handleCreateSpjReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spjName.trim()) return;
    setCreatingSpj(true);
    setErrorMsg(null);
    try {
      await createDinasReport({
        documentName: spjName.trim(),
        recipient: spjRecipient.trim() || 'Dinas Pendidikan',
        reportDate: todayIso,
        deadlineDate: spjDeadline || todayIso,
        status: 'BELUM_DIKERJAKAN',
        notes: `Total penerimaan terfilter: ${formatRupiah(
          summary.totalIncome
        )}, pengeluaran: ${formatRupiah(summary.totalExpense)}, saldo kas total: ${formatRupiah(
          overallSummary.balance
        )}.`,
      });
      setIsSpjModalOpen(false);
      setSuccessMsg(
        `Pengingat "${spjName.trim()}" berhasil dikirim ke Menu Laporan & Dashboard TV.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim pengingat SPJ ke Menu Laporan.'
      );
    } finally {
      setCreatingSpj(false);
    }
  };

  return (
    <div className="py-5 sm:py-7 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
            aria-label="Kembali ke Menu Utama"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#17325C]">
              Keuangan &amp; BKU BOS
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openSpjReminderModal}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 text-xs font-bold text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BellPlus className="w-4 h-4 text-amber-700" />
            <span>Pengingat SPJ</span>
          </button>

          <button
            type="button"
            onClick={handlePrintBku}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 text-xs font-bold text-[#17325C] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Cetak BKU</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3.5 text-xs font-bold text-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            )}
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 text-xs font-bold text-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-emerald-700" />
            <span>Bagikan WA</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('KELUAR')}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Transaksi</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Kas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Pemasukan ({monthFilter ? formatMonthId(monthFilter) : 'Semua'})
            </span>
            <ArrowDownCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-emerald-700 tabular-nums">
            {formatRupiah(summary.totalIncome)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Pengeluaran ({monthFilter ? formatMonthId(monthFilter) : 'Semua'})
            </span>
            <ArrowUpCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-rose-700 tabular-nums">
            {formatRupiah(summary.totalExpense)}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Selisih Periode Filter
            </span>
            <Wallet className="w-4 h-4 text-sky-700" />
          </div>
          <div
            className={`mt-1.5 text-xl font-extrabold tabular-nums ${
              summary.balance >= 0 ? 'text-[#17325C]' : 'text-rose-700'
            }`}
          >
            {formatRupiah(summary.balance)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
              Saldo Kas Keseluruhan
            </span>
            <Wallet className="w-4 h-4 text-amber-700" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-amber-950 tabular-nums">
            {formatRupiah(overallSummary.balance)}
          </div>
          <div className="text-[11px] text-amber-800 mt-0.5 tabular-nums">
            {overallSummary.totalCount} total transaksi BKU
          </div>
        </div>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            {onNavigateReports && successMsg.includes('Menu Laporan') && (
              <button
                type="button"
                onClick={onNavigateReports}
                className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
              >
                Buka Menu Laporan
              </button>
            )}
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Bar & Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian belanja, nomor bukti / kuitansi..."
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="month"
              aria-label="Filter bulan BKU"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:outline-none tabular-nums"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 cursor-pointer whitespace-nowrap"
              >
                Semua
              </button>
            )}
          </div>

          <select
            aria-label="Filter sumber dana"
            value={fundSourceFilter}
            onChange={(e) => setFundSourceFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Semua Sumber Dana</option>
            {FUND_SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenis transaksi"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Masuk &amp; Keluar</option>
            <option value="MASUK">Hanya Pemasukan</option>
            <option value="KELUAR">Hanya Pengeluaran</option>
          </select>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
            <span className="text-sm font-medium">Memuat buku kas umum...</span>
          </div>
        ) : runningEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center space-y-2">
            <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada transaksi keuangan pada filter ini
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Catat pencairan dana BOS atau bukti pengeluaran operasional sekolah agar saldo kas dan rekap Excel BKU selalu siap diaudit.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => openCreateModal('MASUK')}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Dana Masuk
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('KELUAR')}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Belanja / Keluar
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50/80">
                  <th className="py-2.5 px-3">Tanggal &amp; Bukti</th>
                  <th className="py-2.5 px-3">Uraian Transaksi</th>
                  <th className="py-2.5 px-3">Sumber &amp; Kategori</th>
                  <th className="py-2.5 px-3 text-right">Nominal</th>
                  <th className="py-2.5 px-3 text-right">Saldo Berjalan</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {runningEntries.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 whitespace-nowrap align-top tabular-nums">
                      <div className="font-bold text-slate-800">
                        {formatDateId(item.txDate)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.proofNumber || 'Tanpa no. bukti'}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className="font-bold text-slate-900">
                        {item.description}
                      </div>
                      {item.notes && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 align-top">
                      <div className="font-semibold text-[#17325C]">
                        {getFundLabel(item.fundSource)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {getCategoryLabel(item.category)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap align-top tabular-nums">
                      <span
                        className={`font-extrabold ${
                          item.type === 'MASUK'
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {item.type === 'MASUK' ? '+ ' : '- '}
                        {formatRupiah(item.amount)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap align-top tabular-nums font-bold text-slate-800">
                      {formatRupiah(item.runningBalance)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.description}`}
                          className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Hapus ${item.description}`}
                          className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Transaksi */}
      <ModalShell
        isOpen={isFormOpen}
        onClose={() => !saving && setIsFormOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="finance-form-modal-title"
        title={
          editingEntry ? 'Edit Transaksi Keuangan' : 'Catat Transaksi BKU Baru'
        }
        subtitle="Semua perubahan tersimpan ke database sekolah dan cadangan cloud."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              form="finance-crud-form"
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
            </button>
          </div>
        }
      >
        <form
          id="finance-crud-form"
          onSubmit={handleSubmitForm}
          className="space-y-3.5"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jenis Arus Kas
              </label>
              <select
                value={formState.type}
                onChange={(e) => {
                  const nextType = e.target.value as FinanceTxType;
                  setFormState((p) => ({
                    ...p,
                    type: nextType,
                    category:
                      nextType === 'MASUK'
                        ? 'PENERIMAAN_DANA'
                        : p.category === 'PENERIMAAN_DANA'
                          ? 'OPERASIONAL_SEKOLAH'
                          : p.category,
                  }));
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="KELUAR">Pengeluaran / Belanja</option>
                <option value="MASUK">Pemasukan / Penerimaan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                required
                value={formState.txDate}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, txDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sumber Dana
              </label>
              <select
                value={formState.fundSource}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    fundSource: e.target.value as FinanceFundSource,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {FUND_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori Belanja / Kas
              </label>
              <select
                value={formState.category}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    category: e.target.value as FinanceCategory,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Uraian Transaksi <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={formState.description}
              onChange={(e) =>
                setFormState((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Contoh: Belanja ATK & Kertas HVS Semester Ganjil"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nominal (Rp) <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={formState.amount}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, amount: e.target.value }))
                }
                placeholder="Contoh: 450000"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nomor Bukti / Kuitansi
              </label>
              <input
                type="text"
                value={formState.proofNumber}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, proofNumber: e.target.value }))
                }
                placeholder="Contoh: BKU-014 / KWT-09"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Tambahan
            </label>
            <textarea
              rows={2}
              value={formState.notes}
              onChange={(e) =>
                setFormState((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="Nama toko, pajak, atau rincian singkat..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Pengingat SPJ ke Menu Laporan */}
      <ModalShell
        isOpen={isSpjModalOpen}
        onClose={() => !creatingSpj && setIsSpjModalOpen(false)}
        maxWidthClass="max-w-md"
        titleId="spj-reminder-modal-title"
        title="Kirim Pengingat SPJ ke Menu Laporan"
        subtitle="Akan muncul di Menu Laporan & Dashboard Informasi TV sekolah."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsSpjModalOpen(false)}
              disabled={creatingSpj}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="spj-reminder-form"
              disabled={creatingSpj}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {creatingSpj ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BellPlus className="w-4 h-4" />
              )}
              Buat Pengingat
            </button>
          </div>
        }
      >
        <form
          id="spj-reminder-form"
          onSubmit={handleCreateSpjReminder}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Laporan / SPJ
            </label>
            <input
              type="text"
              required
              value={spjName}
              onChange={(e) => setSpjName(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tujuan Pengiriman
            </label>
            <input
              type="text"
              required
              value={spjRecipient}
              onChange={(e) => setSpjRecipient(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Batas Waktu / Deadline
            </label>
            <input
              type="date"
              required
              value={spjDeadline}
              onChange={(e) => setSpjDeadline(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Hapus Transaksi */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidthClass="max-w-md"
        titleId="finance-delete-modal-title"
        title="Hapus Transaksi Keuangan"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
            <FileWarning className="w-5 h-5" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700">
          Apakah Anda yakin ingin menghapus transaksi{' '}
          <strong className="text-slate-900">{deleteTarget?.description}</strong>{' '}
          ({deleteTarget ? formatRupiah(deleteTarget.amount) : ''})?
        </p>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
