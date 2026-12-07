import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  BookPlus,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileWarning,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  AssetCategory,
  AssetCondition,
  AssetFundSource,
  BookBorrowerType,
  BookCategory,
  InventoryInputPayload,
  InventoryItemRecord,
  LibraryBookInputPayload,
  LibraryBookWithAvailability,
  LibraryLoanRecord,
} from '../types/sarpras';
import type { SchoolSettings } from '../types/settings';
import { EMPTY_SCHOOL_SETTINGS } from '../types/settings';
import type { StudentListItem } from '../types/student';
import type { TeacherListItem } from '../types/teacher';
import {
  createInventoryItem,
  createLibraryBook,
  createLibraryLoan,
  deleteInventoryItem,
  deleteLibraryBook,
  deleteLibraryLoan,
  downloadInventoryExcel,
  listInventory,
  listLibraryBooks,
  listLibraryLoans,
  updateInventoryItem,
  updateLibraryBook,
  updateLibraryLoanStatus,
} from '../lib/sarprasApi';
import { listStudents } from '../lib/studentApi';
import { listTeachers } from '../lib/teacherApi';
import { createDinasReport } from '../lib/dashboardInfoApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { resolveAssetUrl } from '../lib/authApi';
import {
  downloadWorkbookXlsx,
  formatWhatsAppReport,
} from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import {
  WhatsAppShareModal,
  type WhatsAppSharePayload,
} from './WhatsAppShareModal';

interface SarprasPageProps {
  onBack: () => void;
  userRole: 'OPERATOR' | 'GURU';
  onNavigateReports?: () => void;
}

type SarprasTab = 'INVENTARIS' | 'PERPUSTAKAAN';

const ASSET_CATEGORIES: Array<{ value: AssetCategory; label: string }> = [
  { value: 'MEBELAIR', label: 'Mebelair (Meja/Kursi/Lemari)' },
  { value: 'ELEKTRONIK_IT', label: 'Elektronik & Perangkat IT' },
  { value: 'ALAT_PERAGA', label: 'Alat Peraga & Praktikum' },
  { value: 'FASILITAS_RUANG', label: 'Fasilitas Ruang & Gedung' },
  { value: 'OLAHRAGA_SENI', label: 'Olahraga & Seni' },
  { value: 'LAINNYA', label: 'Sarpras Lainnya' },
];

const ASSET_CONDITIONS: Array<{ value: AssetCondition; label: string }> = [
  { value: 'BAIK', label: 'Baik' },
  { value: 'RUSAK_RINGAN', label: 'Rusak Ringan' },
  { value: 'RUSAK_BERAT', label: 'Rusak Berat' },
];

const ASSET_FUNDS: Array<{ value: AssetFundSource; label: string }> = [
  { value: 'BOS', label: 'Dana BOS' },
  { value: 'PEMDA', label: 'APBD / Pemda' },
  { value: 'HIBAH', label: 'Hibah / Sumbangan' },
  { value: 'LAINNYA', label: 'Sumber Lainnya' },
];

const BOOK_CATEGORIES: Array<{ value: BookCategory; label: string }> = [
  { value: 'BUKU_PAKET', label: 'Buku Paket Pelajaran' },
  { value: 'FIKSI', label: 'Buku Fiksi / Cerita' },
  { value: 'REFERENSI', label: 'Referensi / Kamus / Ensiklopedia' },
  { value: 'PENUNJANG', label: 'Buku Penunjang / Pengayaan' },
  { value: 'LAINNYA', label: 'Koleksi Lainnya' },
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

function addDaysIso(baseIso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  if (!m) return baseIso;
  const dt = new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days)
  );
  return dt.toISOString().slice(0, 10);
}

function formatRupiah(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);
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
  iframe.onload = () => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 800);
      }
    }, 250);
  };
}

export const SarprasPage: React.FC<SarprasPageProps> = ({
  onBack,
  userRole,
  onNavigateReports,
}) => {
  const isOperator = userRole === 'OPERATOR';
  const todayIso = getTodayJakartaIso();

  const [activeTab, setActiveTab] = useState<SarprasTab>('INVENTARIS');
  const [settings, setSettings] = useState<SchoolSettings>(EMPTY_SCHOOL_SETTINGS);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Inventory State
  const [inventoryItems, setInventoryItems] = useState<InventoryItemRecord[]>(
    []
  );
  const [rooms, setRooms] = useState<string[]>([]);
  const [loadingInv, setLoadingInv] = useState(true);
  const [invSearch, setInvSearch] = useState('');
  const [invRoom, setInvRoom] = useState('');
  const [invCategory, setInvCategory] = useState('');
  const [invCondition, setInvCondition] = useState('');
  const [exportingInv, setExportingInv] = useState(false);

  const [isInvModalOpen, setIsInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InventoryItemRecord | null>(null);
  const [invForm, setInvForm] = useState({
    itemCode: '',
    name: '',
    category: 'MEBELAIR' as AssetCategory,
    roomLocation: '',
    quantity: '1',
    unit: 'Unit',
    condition: 'BAIK' as AssetCondition,
    acquisitionYear: todayIso.slice(0, 4),
    fundSource: 'BOS' as AssetFundSource,
    unitValue: '0',
    notes: '',
  });
  const [savingInv, setSavingInv] = useState(false);
  const [deleteInvTarget, setDeleteInvTarget] =
    useState<InventoryItemRecord | null>(null);
  const [reportingBrokenId, setReportingBrokenId] = useState<string | null>(
    null
  );

  // Library State
  const [books, setBooks] = useState<LibraryBookWithAvailability[]>([]);
  const [loans, setLoans] = useState<LibraryLoanRecord[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [loadingLib, setLoadingLib] = useState(false);
  const [bookSearch, setBookSearch] = useState('');
  const [loanStatusFilter, setLoanStatusFilter] = useState('DIPINJAM');

  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] =
    useState<LibraryBookWithAvailability | null>(null);
  const [bookForm, setBookForm] = useState({
    bookCode: '',
    title: '',
    author: '',
    publisher: '',
    category: 'BUKU_PAKET' as BookCategory,
    totalStock: '1',
    shelfLocation: '',
    notes: '',
  });
  const [savingBook, setSavingBook] = useState(false);
  const [deleteBookTarget, setDeleteBookTarget] =
    useState<LibraryBookWithAvailability | null>(null);

  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [loanForm, setLoanForm] = useState({
    bookId: '',
    borrowerType: 'SISWA' as BookBorrowerType,
    borrowerId: '',
    borrowerName: '',
    borrowerClassOrRole: '',
    quantity: '1',
    loanDate: todayIso,
    dueDate: addDaysIso(todayIso, 7),
    notes: '',
  });
  const [savingLoan, setSavingLoan] = useState(false);
  const [sharePayload, setSharePayload] =
    useState<WhatsAppSharePayload | null>(null);

  const loadInventoryData = useCallback(async () => {
    setLoadingInv(true);
    setErrorMsg(null);
    try {
      const data = await listInventory({
        condition: invCondition,
        category: invCategory,
        room: invRoom,
        search: invSearch.trim(),
      });
      setInventoryItems(data.items);
      setRooms(data.rooms);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat inventaris sarpras.'
      );
    } finally {
      setLoadingInv(false);
    }
  }, [invCondition, invCategory, invRoom, invSearch]);

  const loadLibraryData = useCallback(async () => {
    setLoadingLib(true);
    setErrorMsg(null);
    try {
      const [bookList, loanList] = await Promise.all([
        listLibraryBooks(bookSearch.trim()),
        listLibraryLoans({ status: loanStatusFilter }),
      ]);
      setBooks(bookList);
      setLoans(loanList);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data perpustakaan.'
      );
    } finally {
      setLoadingLib(false);
    }
  }, [bookSearch, loanStatusFilter]);

  useEffect(() => {
    void loadInventoryData();
  }, [loadInventoryData]);

  useEffect(() => {
    if (activeTab === 'PERPUSTAKAAN') {
      void loadLibraryData();
    }
  }, [activeTab, loadLibraryData]);

  useEffect(() => {
    void loadSchoolSettings()
      .then((s) => setSettings(s))
      .catch(() => undefined);
    void listStudents()
      .then((r) => setStudents(r.students))
      .catch(() => undefined);
    void listTeachers()
      .then((r) => setTeachers(r.teachers))
      .catch(() => undefined);
  }, []);

  const invStats = useMemo(() => {
    return {
      totalItems: inventoryItems.length,
      totalUnits: inventoryItems.reduce((acc, i) => acc + (i.quantity || 0), 0),
      baik: inventoryItems.filter((i) => i.condition === 'BAIK').length,
      rusakRingan: inventoryItems.filter((i) => i.condition === 'RUSAK_RINGAN')
        .length,
      rusakBerat: inventoryItems.filter((i) => i.condition === 'RUSAK_BERAT')
        .length,
    };
  }, [inventoryItems]);

  const openCreateInvModal = () => {
    setEditingInv(null);
    setInvForm({
      itemCode: '',
      name: '',
      category: 'MEBELAIR',
      roomLocation: rooms[0] || 'Ruang Kelas 1',
      quantity: '1',
      unit: 'Unit',
      condition: 'BAIK',
      acquisitionYear: todayIso.slice(0, 4),
      fundSource: 'BOS',
      unitValue: '0',
      notes: '',
    });
    setIsInvModalOpen(true);
  };

  const openEditInvModal = (item: InventoryItemRecord) => {
    setEditingInv(item);
    setInvForm({
      itemCode: item.itemCode || '',
      name: item.name,
      category: item.category,
      roomLocation: item.roomLocation,
      quantity: String(item.quantity),
      unit: item.unit || 'Unit',
      condition: item.condition,
      acquisitionYear: item.acquisitionYear || '',
      fundSource: item.fundSource,
      unitValue: String(item.unitValue || 0),
      notes: item.notes || '',
    });
    setIsInvModalOpen(true);
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.name.trim() || !invForm.roomLocation.trim()) return;
    setSavingInv(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload: InventoryInputPayload = {
      itemCode: invForm.itemCode.trim(),
      name: invForm.name.trim(),
      category: invForm.category,
      roomLocation: invForm.roomLocation.trim(),
      quantity: Math.max(1, Number.parseInt(invForm.quantity, 10) || 1),
      unit: invForm.unit.trim() || 'Unit',
      condition: invForm.condition,
      acquisitionYear: invForm.acquisitionYear.trim(),
      fundSource: invForm.fundSource,
      unitValue: Math.max(0, Number.parseInt(invForm.unitValue, 10) || 0),
      notes: invForm.notes.trim(),
    };

    try {
      if (editingInv) {
        await updateInventoryItem(editingInv.id, payload);
        setSuccessMsg(`Barang "${payload.name}" berhasil diperbarui.`);
      } else {
        await createInventoryItem(payload);
        setSuccessMsg(`Barang "${payload.name}" ditambahkan ke inventaris.`);
      }
      setIsInvModalOpen(false);
      await loadInventoryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data barang.'
      );
    } finally {
      setSavingInv(false);
    }
  };

  const handleConfirmDeleteInv = async () => {
    if (!deleteInvTarget) return;
    setErrorMsg(null);
    try {
      await deleteInventoryItem(deleteInvTarget.id);
      setSuccessMsg(`Barang "${deleteInvTarget.name}" dihapus.`);
      setDeleteInvTarget(null);
      await loadInventoryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus barang inventaris.'
      );
    }
  };

  const handleReportBrokenToDinas = async (item: InventoryItemRecord) => {
    setReportingBrokenId(item.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await createDinasReport({
        documentName: `Laporan Kerusakan Sarpras: ${item.name} (${item.roomLocation})`,
        recipient: 'Dinas Pendidikan / Bidang Sarpras',
        reportDate: todayIso,
        deadlineDate: addDaysIso(todayIso, 7),
        status: 'BELUM_DIKERJAKAN',
        notes: `Kode: ${item.itemCode || '-'}, Jumlah: ${item.quantity} ${
          item.unit
        }, Kondisi: RUSAK BERAT. ${item.notes || ''}`.trim(),
      });
      setSuccessMsg(
        `Usulan perbaikan "${item.name}" berhasil dikirim ke Menu Laporan Dinas.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim laporan sarpras ke Dinas.'
      );
    } finally {
      setReportingBrokenId(null);
    }
  };

  const handleExportInvExcel = async () => {
    setExportingInv(true);
    setErrorMsg(null);
    try {
      await downloadInventoryExcel({
        condition: invCondition,
        category: invCategory,
        room: invRoom,
      });
      setSuccessMsg('Excel Daftar Inventaris Sarpras berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor Excel sarpras.'
      );
    } finally {
      setExportingInv(false);
    }
  };

  const handlePrintDir = () => {
    const schoolName = settings.identity.schoolName || 'SEKOLAH';
    const kopUrl = resolveAssetUrl(settings.files.kop?.url);
    const ttdUrl = resolveAssetUrl(settings.files.ttd?.url);
    const rowsHtml = inventoryItems
      .map(
        (item, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${escapeHtml(item.itemCode || '-')}</td>
        <td><strong>${escapeHtml(item.name)}</strong></td>
        <td>${escapeHtml(item.roomLocation)}</td>
        <td style="text-align:center;">${item.quantity} ${escapeHtml(item.unit)}</td>
        <td>${escapeHtml(
          ASSET_CONDITIONS.find((c) => c.value === item.condition)?.label ||
            item.condition
        )}</td>
        <td>${escapeHtml(item.acquisitionYear || '-')} / ${escapeHtml(
          item.fundSource
        )}</td>
      </tr>
    `
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>Daftar Inventaris Ruangan - ${escapeHtml(schoolName)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
  .kop { text-align:center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
  .kop img { max-width: 100%; max-height: 92px; object-fit: contain; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #94a3b8; padding: 6px; vertical-align: top; }
  th { background: #f1f5f9; text-align: left; }
</style></head>
<body>
  <div class="kop">${
    kopUrl
      ? `<img src="${escapeHtml(kopUrl)}" alt="Kop" />`
      : `<strong style="font-size:15px;">${escapeHtml(schoolName.toUpperCase())}</strong>`
  }</div>
  <h2 style="text-align:center;margin:8px 0 4px;font-size:14px;">DAFTAR INVENTARIS SARANA &amp; PRASARANA (DIR)</h2>
  <p style="text-align:center;margin:0 0 10px;color:#475569;">Ruangan: ${escapeHtml(
    invRoom || 'Semua Ruangan'
  )}</p>
  <table>
    <thead><tr><th>No</th><th>Kode</th><th>Nama Barang</th><th>Ruang</th><th>Jumlah</th><th>Kondisi</th><th>Tahun / Sumber</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;">Belum ada data inventaris.</td></tr>'}</tbody>
  </table>
  <div style="margin-top:24px;width:42%;margin-left:auto;text-align:center;">
    <div>Mengetahui, ${escapeHtml(settings.principal.position || 'Kepala Sekolah')}</div>
    ${ttdUrl ? `<img src="${escapeHtml(ttdUrl)}" style="height:50px;display:block;margin:4px auto;" />` : '<div style="height:52px;"></div>'}
    <div style="font-weight:700;text-decoration:underline;">${escapeHtml(settings.principal.name || '........................')}</div>
  </div>
</body></html>`;
    printHtmlViaIframe(html);
  };

  // Library handlers
  const openCreateBookModal = () => {
    setEditingBook(null);
    setBookForm({
      bookCode: '',
      title: '',
      author: '',
      publisher: '',
      category: 'BUKU_PAKET',
      totalStock: '10',
      shelfLocation: 'Rak A',
      notes: '',
    });
    setIsBookModalOpen(true);
  };

  const openEditBookModal = (book: LibraryBookWithAvailability) => {
    setEditingBook(book);
    setBookForm({
      bookCode: book.bookCode || '',
      title: book.title,
      author: book.author || '',
      publisher: book.publisher || '',
      category: book.category,
      totalStock: String(book.totalStock),
      shelfLocation: book.shelfLocation || '',
      notes: book.notes || '',
    });
    setIsBookModalOpen(true);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.title.trim()) return;
    setSavingBook(true);
    setErrorMsg(null);
    const payload: LibraryBookInputPayload = {
      bookCode: bookForm.bookCode.trim(),
      title: bookForm.title.trim(),
      author: bookForm.author.trim(),
      publisher: bookForm.publisher.trim(),
      category: bookForm.category,
      totalStock: Math.max(0, Number.parseInt(bookForm.totalStock, 10) || 0),
      shelfLocation: bookForm.shelfLocation.trim(),
      notes: bookForm.notes.trim(),
    };
    try {
      if (editingBook) {
        await updateLibraryBook(editingBook.id, payload);
        setSuccessMsg(`Data buku "${payload.title}" diperbarui.`);
      } else {
        await createLibraryBook(payload);
        setSuccessMsg(`Buku "${payload.title}" ditambahkan ke katalog.`);
      }
      setIsBookModalOpen(false);
      await loadLibraryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan katalog buku.'
      );
    } finally {
      setSavingBook(false);
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!deleteBookTarget) return;
    try {
      await deleteLibraryBook(deleteBookTarget.id);
      setSuccessMsg(`Buku "${deleteBookTarget.title}" dihapus dari katalog.`);
      setDeleteBookTarget(null);
      await loadLibraryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus data buku.'
      );
    }
  };

  const openLoanModal = (preselectedBook?: LibraryBookWithAvailability) => {
    const firstAvailable =
      preselectedBook || books.find((b) => b.availableStock > 0) || books[0];
    setLoanForm({
      bookId: firstAvailable?.id || '',
      borrowerType: 'SISWA',
      borrowerId: '',
      borrowerName: '',
      borrowerClassOrRole: '',
      quantity: '1',
      loanDate: todayIso,
      dueDate: addDaysIso(todayIso, 7),
      notes: '',
    });
    setIsLoanModalOpen(true);
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanForm.bookId || !loanForm.borrowerName.trim()) return;
    setSavingLoan(true);
    setErrorMsg(null);
    try {
      await createLibraryLoan({
        bookId: loanForm.bookId,
        borrowerType: loanForm.borrowerType,
        borrowerId: loanForm.borrowerId,
        borrowerName: loanForm.borrowerName.trim(),
        borrowerClassOrRole: loanForm.borrowerClassOrRole.trim(),
        quantity: Math.max(1, Number.parseInt(loanForm.quantity, 10) || 1),
        loanDate: loanForm.loanDate,
        dueDate: loanForm.dueDate,
        notes: loanForm.notes.trim(),
      });
      setIsLoanModalOpen(false);
      setSuccessMsg(
        `Peminjaman buku untuk "${loanForm.borrowerName.trim()}" berhasil dicatat.`
      );
      await loadLibraryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mencatat peminjaman buku.'
      );
    } finally {
      setSavingLoan(false);
    }
  };

  const handleReturnLoan = async (loan: LibraryLoanRecord) => {
    setErrorMsg(null);
    try {
      await updateLibraryLoanStatus(loan.id, {
        status: 'DIKEMBALIKAN',
        returnDate: todayIso,
      });
      setSuccessMsg(`Buku "${loan.bookTitle}" telah ditandai dikembalikan.`);
      await loadLibraryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status pengembalian.'
      );
    }
  };

  const handleDeleteLoan = async (loan: LibraryLoanRecord) => {
    setErrorMsg(null);
    try {
      await deleteLibraryLoan(loan.id);
      setSuccessMsg('Catatan peminjaman dihapus.');
      await loadLibraryData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus catatan peminjaman.'
      );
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
              Sarpras &amp; Perpustakaan
            </h1>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs shrink-0 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('INVENTARIS')}
            className={`h-9 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'INVENTARIS'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Inventaris Sarpras</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PERPUSTAKAAN')}
            className={`h-9 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'PERPUSTAKAAN'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Perpustakaan &amp; Buku</span>
          </button>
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
            {isOperator &&
              onNavigateReports &&
              successMsg.toLowerCase().includes('laporan') && (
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

      {activeTab === 'INVENTARIS' ? (
        <div className="space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Total Item / Unit
              </div>
              <div className="mt-1 text-xl font-extrabold text-[#17325C] tabular-nums">
                {invStats.totalItems} item / {invStats.totalUnits} unit
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-emerald-700">
                Kondisi Baik
              </div>
              <div className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
                {invStats.baik}
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-amber-700">
                Rusak Ringan
              </div>
              <div className="mt-1 text-xl font-extrabold text-amber-700 tabular-nums">
                {invStats.rusakRingan}
              </div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-rose-700">
                Rusak Berat
              </div>
              <div className="mt-1 text-xl font-extrabold text-rose-700 tabular-nums">
                {invStats.rusakBerat}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 flex-1 min-w-[260px]">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="Cari nama barang / kode..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm"
                  />
                </div>
                <select
                  value={invRoom}
                  onChange={(e) => setInvRoom(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
                >
                  <option value="">Semua Ruangan</option>
                  {rooms.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={invCategory}
                  onChange={(e) => setInvCategory(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
                >
                  <option value="">Semua Kategori</option>
                  {ASSET_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={invCondition}
                  onChange={(e) => setInvCondition(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
                >
                  <option value="">Semua Kondisi</option>
                  {ASSET_CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintDir}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-[#17325C] cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak DIR</span>
                </button>
                {!isOperator && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadWorkbookXlsx({
                        filename: `inventaris-sarpras-${todayIso}.xlsx`,
                        sheets: [
                          {
                            name: 'Inventaris Sarpras',
                            title: 'LAPORAN INVENTARIS SARPRAS SEKOLAH',
                            headers: [
                              'No',
                              'Kode Barang',
                              'Nama Barang',
                              'Kategori',
                              'Lokasi',
                              'Jumlah',
                              'Satuan',
                              'Kondisi',
                              'Tahun Perolehan',
                              'Sumber Dana',
                              'Nilai Satuan',
                              'Catatan',
                            ],
                            rows: inventoryItems.map((item, idx) => [
                              idx + 1,
                              item.itemCode,
                              item.name,
                              item.category,
                              item.roomLocation || '-',
                              item.quantity,
                              item.unit,
                              item.condition,
                              item.acquisitionYear,
                              item.fundSource,
                              item.unitValue,
                              item.notes || '-',
                            ]),
                          },
                        ],
                      });
                      setSuccessMsg('Daftar inventaris (.xlsx) berhasil diunduh.');
                    }}
                    disabled={inventoryItems.length === 0}
                    className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Excel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const totalQty = inventoryItems.reduce(
                      (acc, i) => acc + (Number(i.quantity) || 0),
                      0
                    );
                    const rusak = inventoryItems.filter(
                      (i) => i.condition !== 'BAIK'
                    );
                    const lines: string[] = [
                      `Total Jenis Barang: ${inventoryItems.length} (${totalQty} unit)`,
                      `Kondisi Baik: ${inventoryItems.length - rusak.length} jenis | Perlu Perbaikan/Rusak: ${rusak.length} jenis`,
                      '',
                      '*Daftar Barang (Filter Aktif):*',
                    ];
                    inventoryItems.slice(0, 15).forEach((item, idx) => {
                      lines.push(
                        `${idx + 1}. ${item.name} (${item.quantity} ${item.unit}) — ${item.condition} · ${item.roomLocation || 'Umum'}`
                      );
                    });
                    if (inventoryItems.length > 15) {
                      lines.push(
                        `...dan ${inventoryItems.length - 15} barang lainnya.`
                      );
                    }
                    setSharePayload({
                      title: 'Bagikan Inventaris Sarpras',
                      subtitle: `${inventoryItems.length} barang tercatat`,
                      message: formatWhatsAppReport({
                        schoolName: settings.identity.schoolName || 'Sekolah',
                        title: 'LAPORAN INVENTARIS SARPRAS SEKOLAH',
                        lines,
                      }),
                    });
                  }}
                  disabled={inventoryItems.length === 0}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Bagikan WA</span>
                </button>
                {isOperator && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleExportInvExcel()}
                      disabled={exportingInv}
                      className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Export Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={openCreateInvModal}
                      className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Barang</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {loadingInv ? (
              <div className="py-12 flex flex-col items-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
                <span className="text-sm">Memuat daftar inventaris...</span>
              </div>
            ) : inventoryItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center text-sm text-slate-600">
                Belum ada barang inventaris tercatat pada filter ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-2.5 px-3">Kode &amp; Nama Barang</th>
                      <th className="py-2.5 px-3">Ruangan</th>
                      <th className="py-2.5 px-3 text-center">Jumlah</th>
                      <th className="py-2.5 px-3">Kondisi</th>
                      <th className="py-2.5 px-3 text-right">Nilai Satuan</th>
                      {isOperator && (
                        <th className="py-2.5 px-3 text-right">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {inventoryItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 align-top">
                          <div className="font-bold text-slate-900">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.itemCode || 'Tanpa kode'} &bull;{' '}
                            {ASSET_CATEGORIES.find(
                              (c) => c.value === item.category
                            )?.label || item.category}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top font-semibold text-slate-700">
                          {item.roomLocation}
                        </td>
                        <td className="py-3 px-3 align-top text-center tabular-nums font-bold">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                              item.condition === 'BAIK'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : item.condition === 'RUSAK_RINGAN'
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            {ASSET_CONDITIONS.find(
                              (c) => c.value === item.condition
                            )?.label || item.condition}
                          </span>
                        </td>
                        <td className="py-3 px-3 align-top text-right tabular-nums text-slate-700">
                          {item.unitValue > 0 ? formatRupiah(item.unitValue) : '-'}
                        </td>
                        {isOperator && (
                          <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {item.condition === 'RUSAK_BERAT' && (
                                <button
                                  type="button"
                                  disabled={reportingBrokenId === item.id}
                                  onClick={() =>
                                    void handleReportBrokenToDinas(item)
                                  }
                                  title="Buat laporan kerusakan ke Menu Laporan Dinas"
                                  className="h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>Lapor Dinas</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditInvModal(item)}
                                aria-label={`Edit ${item.name}`}
                                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteInvTarget(item)}
                                aria-label={`Hapus ${item.name}`}
                                className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB PERPUSTAKAAN */
        <div className="space-y-4">
          {/* Katalog Buku */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-extrabold text-[#17325C]">
                  Katalog Buku &amp; Stok Tersedia
                </h2>
                <p className="text-xs text-slate-500">
                  Terhubung langsung ke data Siswa dan Guru/Tendik untuk pencatatan peminjaman.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="Cari judul / pengarang..."
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadWorkbookXlsx({
                      filename: `perpustakaan-sekolah-${todayIso}.xlsx`,
                      sheets: [
                        {
                          name: 'Katalog Buku',
                          title: 'KATALOG BUKU PERPUSTAKAAN',
                          headers: [
                            'No',
                            'Kode Buku',
                            'Judul',
                            'Pengarang',
                            'Penerbit',
                            'Kategori',
                            'Total Stok',
                            'Dipinjam',
                            'Tersedia',
                            'Lokasi Rak',
                          ],
                          rows: books.map((b, idx) => [
                            idx + 1,
                            b.bookCode,
                            b.title,
                            b.author || '-',
                            b.publisher || '-',
                            b.category,
                            b.totalStock,
                            b.borrowedCount,
                            b.availableStock,
                            b.shelfLocation || '-',
                          ]),
                        },
                        {
                          name: 'Sirkulasi Peminjaman',
                          title: 'SIRKULASI PEMINJAMAN BUKU',
                          headers: [
                            'No',
                            'Peminjam',
                            'Tipe',
                            'Kelas/Jabatan',
                            'Judul Buku',
                            'Jumlah',
                            'Tgl Pinjam',
                            'Jatuh Tempo',
                            'Status',
                            'Catatan',
                          ],
                          rows: loans.map((l, idx) => [
                            idx + 1,
                            l.borrowerName,
                            l.borrowerType,
                            l.borrowerClassOrRole || '-',
                            l.bookTitle,
                            l.quantity,
                            l.loanDate,
                            l.dueDate || '-',
                            l.status,
                            l.notes || '-',
                          ]),
                        },
                      ],
                    });
                    setSuccessMsg('Data katalog & peminjaman perpustakaan (.xlsx) berhasil diunduh.');
                  }}
                  disabled={books.length === 0 && loans.length === 0}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const activeLoans = loans.filter((l) => l.status === 'DIPINJAM');
                    const lines: string[] = [
                      `Total Judul Buku: ${books.length}`,
                      `Peminjaman Aktif (Filter): ${activeLoans.length}`,
                      '',
                      '*Peminjaman Aktif:*',
                    ];
                    if (activeLoans.length === 0) {
                      lines.push('Tidak ada buku yang sedang dipinjam pada filter ini.');
                    } else {
                      activeLoans.slice(0, 15).forEach((l, idx) => {
                        lines.push(
                          `${idx + 1}. ${l.borrowerName} (${l.borrowerClassOrRole || l.borrowerType}) — *${l.bookTitle}* (${l.quantity} eks, Tempo: ${l.dueDate || '-'})`
                        );
                      });
                    }
                    setSharePayload({
                      title: 'Bagikan Data Perpustakaan',
                      subtitle: `${books.length} judul · ${loans.length} transaksi`,
                      message: formatWhatsAppReport({
                        schoolName: settings.identity.schoolName || 'Sekolah',
                        title: 'LAPORAN KATALOG & SIRKULASI PERPUSTAKAAN',
                        lines,
                      }),
                    });
                  }}
                  disabled={books.length === 0 && loans.length === 0}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Bagikan WA</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLoanModal()}
                  disabled={books.length === 0}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 px-3 text-xs font-bold text-sky-900 cursor-pointer whitespace-nowrap"
                >
                  <BookPlus className="w-4 h-4" />
                  <span>Catat Pinjam</span>
                </button>
                {isOperator && (
                  <button
                    type="button"
                    onClick={openCreateBookModal}
                    className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Buku</span>
                  </button>
                )}
              </div>
            </div>

            {loadingLib ? (
              <div className="py-10 flex flex-col items-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
                <span className="text-sm">Memuat katalog perpustakaan...</span>
              </div>
            ) : books.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center text-sm text-slate-600">
                Belum ada koleksi buku di katalog perpustakaan.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {books.map((book) => (
                  <div
                    key={book.id}
                    className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/40 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                          {book.title}
                        </h3>
                        <span
                          className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            book.availableStock > 0
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          Sisa {book.availableStock}/{book.totalStock}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {book.author || 'Pengarang tidak dicatat'} &bull;{' '}
                        {BOOK_CATEGORIES.find((c) => c.value === book.category)
                          ?.label || book.category}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Kode: {book.bookCode || '-'} &bull; Rak:{' '}
                        {book.shelfLocation || '-'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                      <button
                        type="button"
                        disabled={book.availableStock <= 0}
                        onClick={() => openLoanModal(book)}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <BookPlus className="w-3.5 h-3.5" />
                        <span>Pinjamkan</span>
                      </button>

                      {isOperator && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditBookModal(book)}
                            aria-label={`Edit ${book.title}`}
                            className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteBookTarget(book)}
                            aria-label={`Hapus ${book.title}`}
                            className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sirkulasi Peminjaman */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#17325C]">
                Sirkulasi Peminjaman &amp; Pengembalian
              </h2>
              <select
                value={loanStatusFilter}
                onChange={(e) => setLoanStatusFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
              >
                <option value="">Semua Status</option>
                <option value="DIPINJAM">Sedang Dipinjam</option>
                <option value="DIKEMBALIKAN">Sudah Dikembalikan</option>
                <option value="HILANG">Hilang</option>
              </select>
            </div>

            {loans.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center text-sm text-slate-600">
                Belum ada transaksi peminjaman pada status ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-2.5 px-3">Peminjam</th>
                      <th className="py-2.5 px-3">Judul Buku</th>
                      <th className="py-2.5 px-3 text-center">Jml</th>
                      <th className="py-2.5 px-3">Pinjam / Jatuh Tempo</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {loans.map((loan) => (
                      <tr key={loan.id}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">
                            {loan.borrowerName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {loan.borrowerType}
                            {loan.borrowerClassOrRole
                              ? ` • ${loan.borrowerClassOrRole}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#17325C]">
                          {loan.bookTitle}
                        </td>
                        <td className="py-2.5 px-3 text-center tabular-nums font-bold">
                          {loan.quantity}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-xs text-slate-600">
                          <div>Pinjam: {loan.loanDate}</div>
                          <div>Tempo: {loan.dueDate || '-'}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                              loan.status === 'DIKEMBALIKAN'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : loan.status === 'HILANG'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {loan.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {loan.status === 'DIPINJAM' && (
                              <button
                                type="button"
                                onClick={() => void handleReturnLoan(loan)}
                                className="h-8 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Kembalikan</span>
                              </button>
                            )}
                            {isOperator && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteLoan(loan)}
                                aria-label={`Hapus peminjaman ${loan.bookTitle}`}
                                className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Barang Sarpras */}
      <ModalShell
        isOpen={isInvModalOpen}
        onClose={() => !savingInv && setIsInvModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="inv-crud-modal-title"
        title={editingInv ? 'Edit Barang Inventaris' : 'Tambah Barang Sarpras'}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsInvModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="inv-crud-form"
              disabled={savingInv}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingInv ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        }
      >
        <form id="inv-crud-form" onSubmit={handleSaveInv} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kode Barang
              </label>
              <input
                type="text"
                value={invForm.itemCode}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, itemCode: e.target.value }))
                }
                placeholder="Contoh: INV-KLS1-001"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Barang <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={invForm.name}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Contoh: Proyektor Epson EB-X500"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ruangan <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={invForm.roomLocation}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, roomLocation: e.target.value }))
                }
                placeholder="Contoh: Ruang Kelas 1 / Lab Komputer"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={invForm.category}
                onChange={(e) =>
                  setInvForm((p) => ({
                    ...p,
                    category: e.target.value as AssetCategory,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jumlah
              </label>
              <input
                type="number"
                min={1}
                value={invForm.quantity}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, quantity: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Satuan
              </label>
              <input
                type="text"
                value={invForm.unit}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, unit: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kondisi
              </label>
              <select
                value={invForm.condition}
                onChange={(e) =>
                  setInvForm((p) => ({
                    ...p,
                    condition: e.target.value as AssetCondition,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-sm"
              >
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tahun Perolehan
              </label>
              <input
                type="text"
                value={invForm.acquisitionYear}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, acquisitionYear: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sumber Dana
              </label>
              <select
                value={invForm.fundSource}
                onChange={(e) =>
                  setInvForm((p) => ({
                    ...p,
                    fundSource: e.target.value as AssetFundSource,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-sm"
              >
                {ASSET_FUNDS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nilai Satuan (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={invForm.unitValue}
                onChange={(e) =>
                  setInvForm((p) => ({ ...p, unitValue: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Keterangan
            </label>
            <textarea
              rows={2}
              value={invForm.notes}
              onChange={(e) =>
                setInvForm((p) => ({ ...p, notes: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Tambah / Edit Buku */}
      <ModalShell
        isOpen={isBookModalOpen}
        onClose={() => !savingBook && setIsBookModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="book-crud-modal-title"
        title={editingBook ? 'Edit Koleksi Buku' : 'Tambah Buku Perpustakaan'}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsBookModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="book-crud-form"
              disabled={savingBook}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingBook ? 'Menyimpan...' : 'Simpan Buku'}</span>
            </button>
          </div>
        }
      >
        <form id="book-crud-form" onSubmit={handleSaveBook} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kode / Nomor Induk Buku
              </label>
              <input
                type="text"
                value={bookForm.bookCode}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, bookCode: e.target.value }))
                }
                placeholder="Contoh: BPK-MTK-04"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori Buku
              </label>
              <select
                value={bookForm.category}
                onChange={(e) =>
                  setBookForm((p) => ({
                    ...p,
                    category: e.target.value as BookCategory,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {BOOK_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Judul Buku <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={bookForm.title}
              onChange={(e) =>
                setBookForm((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pengarang
              </label>
              <input
                type="text"
                value={bookForm.author}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, author: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Penerbit
              </label>
              <input
                type="text"
                value={bookForm.publisher}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, publisher: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jumlah Stok Total
              </label>
              <input
                type="number"
                min={0}
                value={bookForm.totalStock}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, totalStock: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Lokasi Rak
              </label>
              <input
                type="text"
                value={bookForm.shelfLocation}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, shelfLocation: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Modal Peminjaman Buku (terhubung Siswa & Guru/Tendik) */}
      <ModalShell
        isOpen={isLoanModalOpen}
        onClose={() => !savingLoan && setIsLoanModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="loan-crud-modal-title"
        title="Catat Peminjaman Buku"
        subtitle="Pilih judul buku dan peminjam dari data Siswa atau Guru/Tendik sekolah."
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsLoanModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="loan-crud-form"
              disabled={savingLoan}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <BookPlus className="w-4 h-4" />
              <span>{savingLoan ? 'Menyimpan...' : 'Catat Peminjaman'}</span>
            </button>
          </div>
        }
      >
        <form id="loan-crud-form" onSubmit={handleCreateLoan} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Buku yang Dipinjam
            </label>
            <select
              required
              value={loanForm.bookId}
              onChange={(e) =>
                setLoanForm((p) => ({ ...p, bookId: e.target.value }))
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id} disabled={b.availableStock <= 0}>
                  {b.title} (Tersedia: {b.availableStock})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jenis Peminjam
              </label>
              <select
                value={loanForm.borrowerType}
                onChange={(e) =>
                  setLoanForm((p) => ({
                    ...p,
                    borrowerType: e.target.value as BookBorrowerType,
                    borrowerId: '',
                    borrowerName: '',
                    borrowerClassOrRole: '',
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="SISWA">Siswa</option>
                <option value="GURU">Guru</option>
                <option value="TENDIK">Tendik / Staf</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pilih dari Data {loanForm.borrowerType === 'SISWA' ? 'Siswa' : 'PTK'}
              </label>
              {loanForm.borrowerType === 'SISWA' ? (
                <select
                  value={loanForm.borrowerId}
                  onChange={(e) => {
                    const st = students.find((s) => s.id === e.target.value);
                    if (st) {
                      setLoanForm((p) => ({
                        ...p,
                        borrowerId: st.id,
                        borrowerName: st.nama,
                        borrowerClassOrRole: st.rombelSaatIni || '',
                      }));
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.nama} ({st.rombelSaatIni || '-'})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={loanForm.borrowerId}
                  onChange={(e) => {
                    const tc = teachers.find((t) => t.id === e.target.value);
                    if (tc) {
                      setLoanForm((p) => ({
                        ...p,
                        borrowerId: tc.id,
                        borrowerName: tc.nama,
                        borrowerClassOrRole: tc.jabatan || tc.jenisPtk || '',
                      }));
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">-- Pilih Guru / Tendik --</option>
                  {teachers.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.nama}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Peminjam <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={loanForm.borrowerName}
                onChange={(e) =>
                  setLoanForm((p) => ({ ...p, borrowerName: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kelas / Jabatan
              </label>
              <input
                type="text"
                value={loanForm.borrowerClassOrRole}
                onChange={(e) =>
                  setLoanForm((p) => ({
                    ...p,
                    borrowerClassOrRole: e.target.value,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jumlah
              </label>
              <input
                type="number"
                min={1}
                value={loanForm.quantity}
                onChange={(e) =>
                  setLoanForm((p) => ({ ...p, quantity: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tgl Pinjam
              </label>
              <input
                type="date"
                value={loanForm.loanDate}
                onChange={(e) =>
                  setLoanForm((p) => ({ ...p, loanDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jatuh Tempo
              </label>
              <input
                type="date"
                value={loanForm.dueDate}
                onChange={(e) =>
                  setLoanForm((p) => ({ ...p, dueDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Modal Konfirmasi Hapus Barang / Buku */}
      <ModalShell
        isOpen={Boolean(deleteInvTarget || deleteBookTarget)}
        onClose={() => {
          setDeleteInvTarget(null);
          setDeleteBookTarget(null);
        }}
        maxWidthClass="max-w-md"
        titleId="sarpras-delete-modal-title"
        title={deleteInvTarget ? 'Hapus Barang Sarpras' : 'Hapus Koleksi Buku'}
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
            <FileWarning className="w-5 h-5" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteInvTarget(null);
                setDeleteBookTarget(null);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() =>
                void (deleteInvTarget
                  ? handleConfirmDeleteInv()
                  : handleConfirmDeleteBook())
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus</span>
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700">
          Apakah Anda yakin ingin menghapus{' '}
          <strong>
            {deleteInvTarget?.name || deleteBookTarget?.title}
          </strong>
          ?
        </p>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
