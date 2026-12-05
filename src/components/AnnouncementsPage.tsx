import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Megaphone,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import type { UserRole } from '../types/auth';
import type {
  AnnouncementCategory,
  AnnouncementInputPayload,
  AnnouncementPriority,
  AnnouncementRecord,
  AnnouncementStatus,
} from '../types/announcement';
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncementAttachmentBlobUrl,
  fetchAnnouncements,
  updateAnnouncement,
} from '../lib/announcementApi';
import { formatIndonesianFullDate, getTodayIsoDate } from '../lib/letterHelpers';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface AnnouncementsPageProps {
  userRole: UserRole;
  onBack: () => void;
  onOpenTvBoard?: () => void;
}

const CATEGORIES: Array<{ value: AnnouncementCategory; label: string }> = [
  { value: 'UMUM', label: 'Umum' },
  { value: 'AKADEMIK', label: 'Akademik' },
  { value: 'KESISWAAN', label: 'Kesiswaan' },
  { value: 'KEGIATAN', label: 'Kegiatan' },
  { value: 'DINAS', label: 'Dinas' },
  { value: 'RAPAT', label: 'Rapat' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

const STATUS_TABS: Array<{ value: 'ALL' | AnnouncementStatus; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'AKTIF', label: 'Aktif' },
  { value: 'TERJADWAL', label: 'Terjadwal' },
  { value: 'KADALUARSA', label: 'Kadaluarsa' },
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
]);

function formatCategoryLabel(category: AnnouncementCategory): string {
  return CATEGORIES.find((c) => c.value === category)?.label || category;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getStatusBadgeClass(status?: AnnouncementStatus): string {
  switch (status) {
    case 'AKTIF':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'TERJADWAL':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function getStatusLabel(status?: AnnouncementStatus): string {
  switch (status) {
    case 'AKTIF':
      return 'Aktif';
    case 'TERJADWAL':
      return 'Terjadwal';
    default:
      return 'Kadaluarsa';
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas lampiran.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas lampiran.'));
    reader.readAsDataURL(file);
  });
}

interface FormState {
  title: string;
  content: string;
  category: AnnouncementCategory;
  priority: AnnouncementPriority;
  startDate: string;
  endDate: string;
  attachmentDataUrl: string;
  attachmentOriginalName: string;
  attachmentMimeType: string;
  removeAttachment: boolean;
}

function createEmptyForm(): FormState {
  const today = getTodayIsoDate();
  return {
    title: '',
    content: '',
    category: 'UMUM',
    priority: 'NORMAL',
    startDate: today,
    endDate: today,
    attachmentDataUrl: '',
    attachmentOriginalName: '',
    attachmentMimeType: '',
    removeAttachment: false,
  };
}

export const AnnouncementsPage: React.FC<AnnouncementsPageProps> = ({
  userRole,
  onBack,
  onOpenTvBoard,
}) => {
  const isOperator = userRole === 'OPERATOR';

  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    active: 0,
    scheduled: 0,
    expired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | AnnouncementStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementRecord | null>(null);
  const [form, setForm] = useState<FormState>(() => createEmptyForm());
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Attachment preview modal
  const [previewItem, setPreviewItem] = useState<AnnouncementRecord | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewBlobRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAnnouncements({
        status: statusFilter,
        category: categoryFilter,
        search: searchQuery,
      });
      setItems(res.items);
      setCounts(res.counts);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar pengumuman.'
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Cleanup preview blob URL on close or unmount
  const revokePreviewBlob = useCallback(() => {
    if (previewBlobRef.current) {
      URL.revokeObjectURL(previewBlobRef.current);
      previewBlobRef.current = null;
    }
    setPreviewBlobUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (previewBlobRef.current) {
        URL.revokeObjectURL(previewBlobRef.current);
        previewBlobRef.current = null;
      }
    };
  }, []);

  const handleOpenPreview = async (record: AnnouncementRecord) => {
    revokePreviewBlob();
    setPreviewItem(record);
    setPreviewMimeType(record.attachment?.mimeType || '');
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const { blobUrl, mimeType } = await fetchAnnouncementAttachmentBlobUrl(
        record.id
      );
      previewBlobRef.current = blobUrl;
      setPreviewBlobUrl(blobUrl);
      setPreviewMimeType(mimeType);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Gagal membuka lampiran pengumuman.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClosePreview = () => {
    revokePreviewBlob();
    setPreviewItem(null);
    setPreviewMimeType('');
    setPreviewError(null);
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setForm(createEmptyForm());
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (record: AnnouncementRecord) => {
    setEditingItem(record);
    setForm({
      title: record.title,
      content: record.content,
      category: record.category,
      priority: record.priority,
      startDate: record.startDate,
      endDate: record.endDate,
      attachmentDataUrl: '',
      attachmentOriginalName: '',
      attachmentMimeType: '',
      removeAttachment: false,
    });
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handlePickAttachment = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      setErrorMsg('Format lampiran harus PNG, JPG, WEBP, atau PDF.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      setErrorMsg('Ukuran lampiran maksimal 5 MB.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((prev) => ({
        ...prev,
        attachmentDataUrl: dataUrl,
        attachmentOriginalName: file.name,
        attachmentMimeType: mime,
        removeAttachment: false,
      }));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses berkas lampiran.'
      );
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOperator) return;

    const title = form.title.trim();
    const content = form.content.trim();
    if (!title) {
      setErrorMsg('Judul pengumuman wajib diisi.');
      return;
    }
    if (!content) {
      setErrorMsg('Isi pengumuman wajib diisi.');
      return;
    }
    if (!form.startDate || !form.endDate) {
      setErrorMsg('Tanggal mulai dan tanggal selesai tampil wajib diisi.');
      return;
    }
    if (form.endDate < form.startDate) {
      setErrorMsg(
        'Tanggal selesai tampil tidak boleh lebih awal dari tanggal mulai.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: AnnouncementInputPayload = {
        title,
        content,
        category: form.category,
        priority: form.priority,
        startDate: form.startDate,
        endDate: form.endDate,
      };
      if (form.attachmentDataUrl) {
        payload.attachmentDataUrl = form.attachmentDataUrl;
        payload.attachmentOriginalName = form.attachmentOriginalName;
        payload.attachmentMimeType = form.attachmentMimeType;
      } else if (editingItem && form.removeAttachment) {
        payload.removeAttachment = true;
      }

      if (editingItem) {
        await updateAnnouncement(
          editingItem.id,
          payload,
          editingItem.attachment?.fileId
        );
        setSuccessMsg('Pengumuman berhasil diperbarui.');
      } else {
        await createAnnouncement(payload);
        setSuccessMsg('Pengumuman baru berhasil dipublikasikan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isOperator) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteAnnouncement(deleteTarget.id, deleteTarget.attachment?.fileId);
      setDeleteTarget(null);
      setSuccessMsg('Pengumuman berhasil dihapus.');
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus pengumuman.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'ALL') count += 1;
    if (categoryFilter !== 'ALL') count += 1;
    if (searchQuery.trim()) count += 1;
    return count;
  }, [statusFilter, categoryFilter, searchQuery]);

  const handleDownloadExcel = () => {
    downloadWorkbookXlsx({
      filename: `pengumuman-sekolah-${getTodayIsoDate()}.xlsx`,
      sheets: [
        {
          name: 'Pengumuman Sekolah',
          title: 'DAFTAR PENGUMUMAN RESMI SEKOLAH',
          subtitle: `Total tampil: ${items.length} (Aktif: ${counts.active}, Terjadwal: ${counts.scheduled}, Kadaluarsa: ${counts.expired})`,
          headers: [
            'No',
            'Judul Pengumuman',
            'Kategori',
            'Prioritas',
            'Status',
            'Mulai Tampil',
            'Selesai Tampil',
            'Pembuat',
            'Isi Pengumuman',
            'Lampiran',
          ],
          rows: items.map((item, idx) => [
            idx + 1,
            item.title,
            formatCategoryLabel(item.category),
            item.priority,
            getStatusLabel(item.status),
            item.startDate,
            item.endDate,
            item.createdByName || 'Operator',
            item.content,
            item.attachment ? item.attachment.originalName : '-',
          ]),
        },
      ],
    });
    setSuccessMsg('Daftar pengumuman sekolah berhasil diunduh (.xlsx).');
  };

  const handleShareAllWa = () => {
    const previewLines = items.slice(0, 8).map((item, idx) => {
      const badge = item.priority === 'PENTING' ? '[PENTING] ' : '';
      return `${idx + 1}. ${badge}*${item.title}* (${getStatusLabel(item.status)} · ${formatCategoryLabel(item.category)})\n   Tampil: ${formatIndonesianFullDate(item.startDate)} s.d. ${formatIndonesianFullDate(item.endDate)}\n   ${item.content.replace(/\s+/g, ' ').slice(0, 140)}${item.content.length > 140 ? '...' : ''}`;
    });
    const message = formatWhatsAppReport({
      title: 'PENGUMUMAN RESMI SEKOLAH',
      subtitle: `Aktif: ${counts.active} · Terjadwal: ${counts.scheduled} · Total Terfilter: ${items.length}`,
      lines: [
        ...(previewLines.length > 0
          ? previewLines
          : ['Belum ada pengumuman pada filter saat ini.']),
        items.length > 8 ? `... dan ${items.length - 8} pengumuman lainnya.` : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });
    setSharePayload({
      title: 'Bagikan Pengumuman Sekolah ke WhatsApp',
      subtitle: `${items.length} pengumuman pada daftar`,
      message,
      downloadFilename: `pengumuman-sekolah-${getTodayIsoDate()}`,
    });
  };

  const handleShareSingleWa = (item: AnnouncementRecord) => {
    const message = formatWhatsAppReport({
      title: item.priority === 'PENTING' ? `PENGUMUMAN PENTING: ${item.title}` : item.title,
      subtitle: `${formatCategoryLabel(item.category)} · ${getStatusLabel(item.status)}`,
      lines: [
        `Masa Berlaku: ${formatIndonesianFullDate(item.startDate)} s.d. ${formatIndonesianFullDate(item.endDate)}`,
        '',
        item.content,
        item.attachment ? `\nLampiran: ${item.attachment.originalName}` : '',
      ],
      footer: 'Informasi Resmi Sekolah',
    });
    setSharePayload({
      title: 'Bagikan Pengumuman via WhatsApp',
      subtitle: item.title,
      message,
      downloadFilename: `pengumuman-${item.id}`,
    });
  };

  return (
    <div className="py-4 sm:py-6 space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200/90 px-4 py-3.5 sm:px-5 sm:py-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Beranda"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 text-[#17325C] hover:bg-slate-100 active:scale-95 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-extrabold text-[#17325C] tracking-tight truncate">
              Pengumuman Sekolah
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 truncate">
              {isOperator
                ? 'Kelola pengumuman aktif, terjadwal, dan tampilan Papan Pengumuman TV'
                : 'Daftar pengumuman resmi dan agenda informasi sekolah'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#17325C] hover:bg-slate-50 active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unduh (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleShareAllWa}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-emerald-800 hover:bg-emerald-100 active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bagikan WA</span>
          </button>

          {onOpenTvBoard && (
            <button
              type="button"
              onClick={onOpenTvBoard}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[#17325C]/25 bg-blue-50/70 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#17325C] hover:bg-blue-100/80 active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Buka Dashboard TV</span>
            </button>
          )}

          {isOperator && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#17325C] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D] active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Buat Pengumuman</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-bold text-rose-700 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-bold text-emerald-700 hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* KPI Ringkas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3">
          <div className="text-xs font-semibold text-slate-500">Aktif Sekarang</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            {counts.active}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3">
          <div className="text-xs font-semibold text-slate-500">Terjadwal</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-sky-700 tabular-nums">
            {counts.scheduled}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3">
          <div className="text-xs font-semibold text-slate-500">Kadaluarsa</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-600 tabular-nums">
            {counts.expired}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3">
          <div className="text-xs font-semibold text-slate-500">Total Pengumuman</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-[#17325C] tabular-nums">
            {counts.total}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Segmented Status Tabs */}
          <div
            role="tablist"
            aria-label="Filter Status Pengumuman"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.value)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#17325C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-lg">
            <select
              aria-label="Filter Kategori Pengumuman"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            >
              <option value="ALL">Semua Kategori</option>
              {CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau isi pengumuman..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              title="Muat ulang daftar pengumuman"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="sm:hidden">Segarkan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Announcements List */}
      {loading && items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/90 p-10 text-center text-sm text-slate-500">
          Memuat daftar pengumuman...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/90 p-8 sm:p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Megaphone className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900">
              {activeFilterCount > 0
                ? 'Tidak ada pengumuman yang cocok'
                : 'Belum ada pengumuman'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {activeFilterCount > 0
                ? 'Ubah kata kunci pencarian atau filter status untuk melihat pengumuman lainnya.'
                : isOperator
                  ? 'Buat pengumuman baru untuk menampilkannya di Dashboard Papan Pengumuman TV dan akun Guru.'
                  : 'Pengumuman resmi sekolah yang aktif akan tampil di halaman ini.'}
            </p>
          </div>
          {isOperator && activeFilterCount === 0 && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#17325C] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D] cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Buat Pengumuman Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isImportant = item.priority === 'PENTING';
            return (
              <article
                key={item.id}
                className={`rounded-2xl bg-white border p-4 sm:p-5 transition-colors ${
                  isImportant && item.status === 'AKTIF'
                    ? 'border-rose-300/90 bg-rose-50/20'
                    : 'border-slate-200/90'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    {/* Title first */}
                    <h2 className="text-base sm:text-lg font-extrabold text-[#17325C] leading-snug">
                      {item.title}
                    </h2>

                    {/* Clean typographic metadata + explicit semantic status */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeClass(
                          item.status
                        )}`}
                      >
                        {getStatusLabel(item.status)}
                      </span>
                      {isImportant && (
                        <span className="inline-flex items-center rounded-md border border-rose-300 bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          PENTING
                        </span>
                      )}
                      <span className="font-semibold text-slate-700">
                        {formatCategoryLabel(item.category)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        Tampil {formatIndonesianFullDate(item.startDate)} s.d.{' '}
                        {formatIndonesianFullDate(item.endDate)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Oleh {item.createdByName || 'Operator'}</span>
                    </div>

                    {/* Content */}
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {item.content}
                    </p>

                    {/* Attachment Action */}
                    {item.attachment && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(item)}
                          className="inline-flex items-center gap-2 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#17325C] hover:bg-slate-100 cursor-pointer"
                        >
                          {item.attachment.mimeType === 'application/pdf' ? (
                            <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />
                          )}
                          <span className="truncate max-w-[220px] sm:max-w-sm">
                            {item.attachment.originalName}
                          </span>
                          <span className="text-slate-500 font-medium tabular-nums shrink-0">
                            ({formatFileSize(item.attachment.size)})
                          </span>
                          <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card Controls (WA Share for all roles; Edit/Delete for Operator) */}
                  <div className="flex items-center gap-2 shrink-0 pt-1 sm:pt-0">
                    <button
                      type="button"
                      onClick={() => handleShareSingleWa(item)}
                      aria-label={`Bagikan pengumuman ${item.title} ke WhatsApp`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Bagikan WA</span>
                    </button>
                    {isOperator && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Hapus pengumuman ${item.title}`}
                          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => {
          if (!saving) setFormOpen(false);
        }}
        title={editingItem ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
        subtitle="Pengumuman aktif tampil otomatis pada Dashboard TV dan akun Guru"
        maxWidthClass="max-w-2xl"
        disableClose={saving}
        onSubmit={handleSubmitForm}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#17325C] px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D] cursor-pointer disabled:opacity-50"
            >
              {saving
                ? 'Menyimpan...'
                : editingItem
                  ? 'Simpan Perubahan'
                  : 'Publikasikan'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="ann-title"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Judul Pengumuman *
            </label>
            <input
              id="ann-title"
              type="text"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Contoh: Jadwal Pembagian Rapor Semester Genap"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ann-category"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Kategori
              </label>
              <select
                id="ann-category"
                value={form.category}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    category: e.target.value as AnnouncementCategory,
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ann-priority"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Prioritas Tampil
              </label>
              <select
                id="ann-priority"
                value={form.priority}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    priority: e.target.value as AnnouncementPriority,
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              >
                <option value="NORMAL">Normal</option>
                <option value="PENTING">Penting (Prioritas Utama)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ann-start"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Tanggal Mulai Tampil *
              </label>
              <input
                id="ann-start"
                type="date"
                required
                value={form.startDate}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    startDate: e.target.value,
                    endDate:
                      p.endDate && p.endDate < e.target.value
                        ? e.target.value
                        : p.endDate,
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              />
            </div>

            <div>
              <label
                htmlFor="ann-end"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Tanggal Selesai Tampil *
              </label>
              <input
                id="ann-end"
                type="date"
                required
                min={form.startDate || undefined}
                value={form.endDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, endDate: e.target.value }))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ann-content"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Isi Pengumuman *
            </label>
            <textarea
              id="ann-content"
              required
              rows={5}
              maxLength={4000}
              value={form.content}
              onChange={(e) =>
                setForm((p) => ({ ...p, content: e.target.value }))
              }
              placeholder="Tuliskan isi pengumuman secara ringkas dan jelas agar mudah dibaca pada layar TV sekolah..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            />
          </div>

          {/* Attachment Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Lampiran Gambar / PDF (Opsional, Maks 5 MB)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handlePickAttachment}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#17325C] hover:bg-slate-100 cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>
                  {form.attachmentOriginalName ||
                  (editingItem?.attachment && !form.removeAttachment)
                    ? 'Ganti Lampiran'
                    : 'Pilih Berkas'}
                </span>
              </button>

              {form.attachmentOriginalName ? (
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[200px]">
                    {form.attachmentOriginalName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        attachmentDataUrl: '',
                        attachmentOriginalName: '',
                        attachmentMimeType: '',
                      }))
                    }
                    aria-label="Batalkan lampiran baru"
                    className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : editingItem?.attachment && !form.removeAttachment ? (
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[200px]">
                    {editingItem.attachment.originalName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, removeAttachment: true }))
                    }
                    className="text-rose-700 font-bold hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              ) : editingItem?.attachment && form.removeAttachment ? (
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, removeAttachment: false }))
                  }
                  className="text-xs font-bold text-[#17325C] hover:underline cursor-pointer"
                >
                  Lampiran akan dihapus (Batalkan)
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  PNG, JPG, WEBP, atau PDF
                </span>
              )}
            </div>
          </div>
        </div>
      </ModalShell>

      {/* Attachment Preview Modal */}
      <ModalShell
        isOpen={Boolean(previewItem)}
        onClose={handleClosePreview}
        title={previewItem?.attachment?.originalName || 'Lampiran Pengumuman'}
        subtitle={previewItem?.title}
        maxWidthClass="max-w-4xl"
        footer={
          previewBlobUrl && previewItem?.attachment ? (
            <div className="flex items-center justify-end gap-2">
              <a
                href={previewBlobUrl}
                download={previewItem.attachment.originalName}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#17325C] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D]"
              >
                Unduh Lampiran
              </a>
            </div>
          ) : undefined
        }
      >
        {previewLoading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Memuat lampiran...
          </div>
        ) : previewError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {previewError}
          </div>
        ) : previewBlobUrl ? (
          previewMimeType === 'application/pdf' ? (
            <iframe
              src={previewBlobUrl}
              title={previewItem?.attachment?.originalName || 'PDF Lampiran'}
              className="w-full h-[65dvh] rounded-xl border border-slate-200 bg-slate-50"
            />
          ) : (
            <div className="flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200 p-2">
              <img
                src={previewBlobUrl}
                alt={previewItem?.title || 'Lampiran pengumuman'}
                referrerPolicy="no-referrer"
                className="max-h-[65dvh] w-auto object-contain rounded-lg"
              />
            </div>
          )
        ) : null}
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Hapus Pengumuman"
        subtitle="Tindakan ini akan menghapus pengumuman beserta lampirannya"
        maxWidthClass="max-w-md"
        disableClose={deleting}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="min-h-[44px] rounded-xl bg-rose-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
            >
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700 leading-relaxed">
          Anda yakin ingin menghapus pengumuman{' '}
          <span className="font-bold text-slate-900">
            {deleteTarget?.title}
          </span>
          ?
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
