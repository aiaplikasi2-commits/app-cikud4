import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { UserRole } from '../types/auth';
import {
  extractWorkLinkHost,
  formatWorkLinkCategoryLabel,
  normalizeSafeExternalUrl,
  WORK_LINK_CATEGORIES,
  type WorkLinkCategory,
  type WorkLinkInputPayload,
  type WorkLinkRecord,
} from '../types/workLink';
import {
  createWorkLink,
  deleteWorkLink,
  fetchWorkLinks,
  updateWorkLink,
} from '../lib/workLinkApi';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface WorkLinksPageProps {
  userRole: UserRole;
  onBack: () => void;
}

interface FormState {
  title: string;
  url: string;
  category: WorkLinkCategory;
  notes: string;
}

function createEmptyForm(): FormState {
  return {
    title: '',
    url: '',
    category: 'DAPODIK',
    notes: '',
  };
}

function getCategoryAccent(category: WorkLinkCategory): string {
  switch (category) {
    case 'DAPODIK':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'VERVAL':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'DINAS':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'KEPEGAWAIAN':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export const WorkLinksPage: React.FC<WorkLinksPageProps> = ({
  userRole,
  onBack,
}) => {
  const isOperator = userRole === 'OPERATOR';

  const [items, setItems] = useState<WorkLinkRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkLinkRecord | null>(null);
  const [form, setForm] = useState<FormState>(() => createEmptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<WorkLinkRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWorkLinks({
        category: categoryFilter,
        search: searchQuery,
      });
      setItems(res.items);
      setTotalCount(res.total);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar link terkait.'
      );
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, searchQuery]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setForm(createEmptyForm());
    setFormError(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (record: WorkLinkRecord) => {
    setEditingItem(record);
    setForm({
      title: record.title,
      url: record.url,
      category: record.category,
      notes: record.notes,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOperator) return;

    const title = form.title.trim();
    if (!title) {
      setFormError('Nama link pekerjaan wajib diisi.');
      return;
    }

    const safeUrl = normalizeSafeExternalUrl(form.url);
    if (!safeUrl) {
      setFormError(
        'Alamat URL tidak valid. Gunakan format https://... atau http://...'
      );
      return;
    }

    setSaving(true);
    setFormError(null);
    setErrorMsg(null);
    try {
      const payload: WorkLinkInputPayload = {
        title,
        url: safeUrl,
        category: form.category,
        notes: form.notes.trim(),
      };
      if (editingItem) {
        await updateWorkLink(editingItem.id, payload);
        setSuccessMsg('Link terkait berhasil diperbarui.');
      } else {
        await createWorkLink(payload);
        setSuccessMsg('Link terkait baru berhasil disimpan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan link terkait.'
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
      await deleteWorkLink(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMsg('Link terkait berhasil dihapus.');
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus link terkait.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyUrl = async (item: WorkLinkRecord) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.url);
        setCopiedId(item.id);
        window.setTimeout(() => {
          setCopiedId((curr) => (curr === item.id ? null : curr));
        }, 1800);
      }
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (categoryFilter !== 'ALL') count += 1;
    if (searchQuery.trim()) count += 1;
    return count;
  }, [categoryFilter, searchQuery]);

  const handleDownloadExcel = () => {
    downloadWorkbookXlsx({
      filename: 'link-terkait-sekolah.xlsx',
      sheets: [
        {
          name: 'Link Terkait',
          title: 'DAFTAR LINK PORTAL & PEKERJAAN SEKOLAH',
          subtitle: `Jumlah Link Tersimpan: ${items.length}`,
          headers: ['No', 'Nama Link', 'Kategori', 'Alamat URL', 'Domain', 'Catatan'],
          rows: items.map((item, idx) => [
            idx + 1,
            item.title,
            formatWorkLinkCategoryLabel(item.category),
            item.url,
            extractWorkLinkHost(item.url),
            item.notes || '-',
          ]),
        },
      ],
    });
    setSuccessMsg('Daftar link terkait berhasil diunduh (.xlsx).');
  };

  const handleShareAllWa = () => {
    const lines = items.slice(0, 15).map((item, idx) => {
      const note = item.notes ? `\n   Catatan: ${item.notes}` : '';
      return `${idx + 1}. *${item.title}* [${formatWorkLinkCategoryLabel(item.category)}]\n   ${item.url}${note}`;
    });
    const message = formatWhatsAppReport({
      title: 'DAFTAR LINK PORTAL PEKERJAAN SEKOLAH',
      subtitle: `Total Link Terfilter: ${items.length}`,
      lines: [
        ...(lines.length > 0 ? lines : ['Belum ada link terkait yang tersimpan.']),
        items.length > 15 ? `... dan ${items.length - 15} link lainnya.` : '',
      ],
      footer: 'Dikirim dari Aplikasi Administrasi Sekolah',
    });
    setSharePayload({
      title: 'Bagikan Daftar Link Terkait ke WhatsApp',
      subtitle: `${items.length} tautan portal kerja sekolah`,
      message,
      downloadFilename: 'daftar-link-terkait-sekolah',
    });
  };

  const handleShareSingleWa = (item: WorkLinkRecord) => {
    const message = formatWhatsAppReport({
      title: item.title,
      subtitle: `Kategori: ${formatWorkLinkCategoryLabel(item.category)}`,
      lines: [
        `Link Akses: ${item.url}`,
        item.notes ? `Keterangan: ${item.notes}` : '',
      ],
      footer: 'Tautan Portal Kerja Sekolah',
    });
    setSharePayload({
      title: 'Bagikan Link via WhatsApp',
      subtitle: item.title,
      message,
      downloadFilename: `link-${item.id}`,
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
              Link Terkait
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 truncate">
              {isOperator
                ? 'Simpan & buka cepat link kerja seperti Verval PD, Dapodik, Verval PTK, dan portal dinas'
                : 'Daftar tautan portal pekerjaan dan layanan sekolah'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
            {totalCount} Link Tersimpan
          </div>

          <button
            type="button"
            onClick={handleDownloadExcel}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-bold text-[#17325C] hover:bg-slate-50 active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Unduh Excel</span>
          </button>

          <button
            type="button"
            onClick={handleShareAllWa}
            className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs sm:text-sm font-bold text-emerald-800 hover:bg-emerald-100 active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bagikan WA</span>
          </button>

          {isOperator && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#17325C] px-3.5 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D] active:scale-[0.98] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Tambah Link</span>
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

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Category Segmented Filter */}
          <div
            role="tablist"
            aria-label="Filter Kategori Link"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'ALL'}
              onClick={() => setCategoryFilter('ALL')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-white text-[#17325C] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            {WORK_LINK_CATEGORIES.map((cat) => {
              const active = categoryFilter === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#17325C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Search & Refresh */}
          <div className="flex items-center gap-2 flex-1 lg:max-w-md">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari link (misal: Verval PD, Dapodik)..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              title="Muat ulang daftar link"
              aria-label="Muat ulang daftar link"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>

      {/* Links Grid / List */}
      {loading && items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/90 p-10 text-center text-sm text-slate-500">
          Memuat daftar link terkait...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/90 p-8 sm:p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <Link2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900">
              {activeFilterCount > 0
                ? 'Tidak ada link yang cocok'
                : 'Belum ada link terkait'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {activeFilterCount > 0
                ? 'Ubah kata kunci pencarian atau pilih kategori lain untuk menampilkan link yang tersimpan.'
                : isOperator
                  ? 'Tambahkan tautan pekerjaan seperti Verval PD, Dapodik, Verval PTK, atau portal dinas agar mudah diklik dan dibuka kapan saja.'
                  : 'Link pekerjaan terkait yang ditambahkan Operator akan tampil dan dapat diklik langsung dari halaman ini.'}
            </p>
          </div>
          {isOperator && activeFilterCount === 0 && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#17325C] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D274D] cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Link Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => {
            const safeUrl = normalizeSafeExternalUrl(item.url);
            const hostLabel = extractWorkLinkHost(item.url);
            const isCopied = copiedId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-2xl bg-white border border-slate-200/90 p-4 flex flex-col justify-between gap-3 hover:border-indigo-300/80 transition-colors"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Globe className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-[#17325C] hover:text-indigo-700 leading-snug break-words"
                          >
                            <span>{item.title}</span>
                            <ExternalLink
                              className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        ) : (
                          <h2 className="text-sm sm:text-base font-extrabold text-[#17325C] leading-snug break-words">
                            {item.title}
                          </h2>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getCategoryAccent(
                              item.category
                            )}`}
                          >
                            {formatWorkLinkCategoryLabel(item.category)}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 truncate max-w-[200px]">
                            {hostLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 font-mono text-xs text-indigo-700 hover:bg-indigo-50/60 hover:text-indigo-900 break-all transition-colors"
                    >
                      {safeUrl}
                    </a>
                  )}

                  {item.notes && (
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {item.notes}
                    </p>
                  )}
                </div>

                {/* Action Row (One-handed friendly >=44px touch targets) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-[#17325C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0D274D] active:scale-[0.98] transition-colors whitespace-nowrap"
                      >
                        <span>Buka Link</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(item)}
                      aria-label={`Salin alamat ${item.title}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareSingleWa(item)}
                      aria-label={`Bagikan link ${item.title} ke WhatsApp`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Bagikan WA</span>
                    </button>
                  </div>

                  {isOperator && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        aria-label={`Edit link ${item.title}`}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Hapus link ${item.title}`}
                        className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => {
          if (!saving) setFormOpen(false);
        }}
        title={editingItem ? 'Edit Link Terkait' : 'Tambah Link Terkait'}
        subtitle="Simpan alamat situs pekerjaan sekolah agar langsung bisa diklik"
        maxWidthClass="max-w-lg"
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
                  : 'Simpan Link'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="wlink-title"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Nama Link / Portal Pekerjaan *
            </label>
            <input
              id="wlink-title"
              type="text"
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Contoh: Verval PD, Dapodik, Verval PTK"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            />
          </div>

          <div>
            <label
              htmlFor="wlink-url"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Alamat Link (URL) *
            </label>
            <input
              id="wlink-url"
              type="text"
              inputMode="url"
              required
              maxLength={500}
              value={form.url}
              onChange={(e) => setForm((p) => ({ ...p, url: e.target.value }))}
              placeholder="Contoh: https://vervalpd.data.kemdikbud.go.id"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Mendukung alamat HTTPS maupun server lokal (misal http://localhost:5774).
            </p>
          </div>

          <div>
            <label
              htmlFor="wlink-category"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Kategori
            </label>
            <select
              id="wlink-category"
              value={form.category}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  category: e.target.value as WorkLinkCategory,
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            >
              {WORK_LINK_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="wlink-notes"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Catatan / Keterangan (Opsional)
            </label>
            <textarea
              id="wlink-notes"
              rows={3}
              maxLength={400}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Contoh: Login menggunakan akun SSO Dapodik Operator sekolah"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#17325C]/25"
            />
          </div>
        </div>
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Hapus Link Terkait"
        subtitle="Link ini akan dihapus dari daftar pekerjaan"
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
          Anda yakin ingin menghapus link{' '}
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
