import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  DinasReportRecord,
  DinasReportStatus,
} from '../types/dashboardInfo';
import {
  createDinasReport,
  deleteDinasReport,
  listDinasReports,
  updateDinasReport,
} from '../lib/dashboardInfoApi';
import { ModalShell } from './ModalShell';

interface DinasReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STATUS_OPTIONS: Array<{ value: DinasReportStatus; label: string }> = [
  { value: 'BELUM_DIKERJAKAN', label: 'Belum Dikerjakan' },
  { value: 'SEDANG_DIKERJAKAN', label: 'Sedang Dikerjakan' },
  { value: 'SUDAH_SELESAI', label: 'Sudah Selesai Dikerjakan' },
  { value: 'SUDAH_DIKIRIM', label: 'Sudah Dikirim ke Dinas' },
];

function getStatusBadgeClasses(status: DinasReportStatus): string {
  switch (status) {
    case 'SUDAH_DIKIRIM':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'SUDAH_SELESAI':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'SEDANG_DIKERJAKAN':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-rose-50 text-rose-800 border-rose-200';
  }
}

export const DinasReportModal: React.FC<DinasReportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [reports, setReports] = useState<DinasReportRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [documentName, setDocumentName] = useState('');
  const [recipient, setRecipient] = useState('Dinas Pendidikan');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [status, setStatus] = useState<DinasReportStatus>('BELUM_DIKERJAKAN');
  const [notes, setNotes] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listDinasReports();
      setReports(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar laporan Dinas.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSuccessMsg(null);
      setErrorMsg(null);
      void loadReports();
    }
  }, [isOpen, loadReports]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentName.trim()) {
      setErrorMsg('Nama dokumen atau laporan Dinas wajib diisi.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createDinasReport({
        documentName: documentName.trim(),
        recipient: recipient.trim() || 'Dinas Pendidikan',
        deadlineDate: deadlineDate.trim(),
        status,
        notes: notes.trim(),
      });
      setReports((prev) => [created, ...prev]);
      setDocumentName('');
      setRecipient('Dinas Pendidikan');
      setDeadlineDate('');
      setStatus('BELUM_DIKERJAKAN');
      setNotes('');
      setSuccessMsg(
        'Laporan dokumen Dinas ditambahkan dan langsung tampil di Menu Laporan serta Dashboard Informasi.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan laporan Dinas.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    item: DinasReportRecord,
    nextStatus: DinasReportStatus
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await updateDinasReport(item.id, { status: nextStatus });
      setReports((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
      setSuccessMsg(`Status "${item.documentName}" diperbarui.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui status dokumen.'
      );
    }
  };

  const handleDelete = async (item: DinasReportRecord) => {
    setDeletingId(item.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteDinasReport(item.id);
      setReports((prev) => prev.filter((r) => r.id !== item.id));
      setSuccessMsg(`Laporan "${item.documentName}" dihapus.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus laporan Dinas.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      titleId="dinas-report-modal-title"
      title="Laporan Dokumen ke Dinas"
      subtitle="Kelola daftar laporan Dinas agar tampil otomatis di Dashboard Informasi."
      headerIcon={
        <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
          <ClipboardCheck className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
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

        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            Tambah Dokumen / Laporan Dinas
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label
                htmlFor="dinas-doc-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Nama Dokumen / Laporan
              </label>
              <input
                id="dinas-doc-name"
                type="text"
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="Contoh: Laporan Bulanan Sekolah / SPJ BOS"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label
                htmlFor="dinas-recipient"
                className="block text-xs font-semibold text-slate-700"
              >
                Tujuan Pengiriman
              </label>
              <input
                id="dinas-recipient"
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Contoh: Dinas Pendidikan / Korwil Pendidikan"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="dinas-deadline"
                className="block text-xs font-semibold text-slate-700"
              >
                Batas Waktu (Opsional)
              </label>
              <input
                id="dinas-deadline"
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="dinas-status"
                className="block text-xs font-semibold text-slate-700"
              >
                Status Pengerjaan
              </label>
              <select
                id="dinas-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as DinasReportStatus)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label
                htmlFor="dinas-notes"
                className="block text-xs font-semibold text-slate-700"
              >
                Keterangan Tambahan (Opsional)
              </label>
              <input
                id="dinas-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Diserahkan ke Korwil Pendidikan"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1854B8] disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'Menyimpan...' : 'Simpan Laporan'}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Daftar Laporan Dinas Tersimpan ({reports.length})
            </h3>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
              Memuat data laporan Dinas...
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 text-center text-xs sm:text-sm text-slate-500">
              Belum ada laporan Dinas khusus yang ditambahkan. Agenda bertema Dinas, surat ke Dinas, dan berkas KGB jatuh tempo juga otomatis muncul di Dashboard Informasi.
            </div>
          ) : (
            <div className="space-y-2">
              {reports.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-slate-900 break-words">
                      {item.documentName}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {item.recipient && (
                        <span>
                          Tujuan:{' '}
                          <strong className="text-slate-700">
                            {item.recipient}
                          </strong>
                        </span>
                      )}
                      <span>
                        Deadline:{' '}
                        <strong className="text-slate-700 tabular-nums">
                          {item.deadlineDate || 'Tidak ditentukan'}
                        </strong>
                      </span>
                      {item.notes && (
                        <span className="truncate max-w-xs">{item.notes}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Ubah status ${item.documentName}`}
                      value={item.status}
                      onChange={(e) =>
                        void handleQuickStatusChange(
                          item,
                          e.target.value as DinasReportStatus
                        )
                      }
                      className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer focus:outline-none ${getStatusBadgeClasses(
                        item.status
                      )}`}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item)}
                      aria-label={`Hapus ${item.documentName}`}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
