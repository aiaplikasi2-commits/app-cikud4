import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { TeacherRecord } from '../types/teacher';
import type { KgbRecord, KgbReminderConfig, KgbTeacherSummary } from '../types/kgb';
import {
  deleteKgbRecord,
  downloadKgbDocument,
  downloadTeacherKgbPdf,
  fetchKgbDocumentBlobUrl,
  fetchTeacherKgb,
} from '../lib/kgbApi';
import {
  buildTeacherCareerShareText,
  getTeacherCareerSummary,
} from '../lib/teacherCareer';
import { KgbFormModal } from './KgbFormModal';
import type { KgbPrintRequest } from './KgbPrintReports';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface TeacherKgbProfileModalProps {
  teacherId: string;
  onClose: () => void;
  onEditTeacherIdentity: (teacher: TeacherRecord) => void;
  onPrintReport: (request: KgbPrintRequest) => void;
  onKgbChanged: () => void;
}

function formatDateId(value?: string | null): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function formatRupiah(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export const TeacherKgbProfileModal: React.FC<TeacherKgbProfileModalProps> = ({
  teacherId,
  onClose,
  onEditTeacherIdentity,
  onPrintReport,
  onKgbChanged,
}) => {
  const [teacher, setTeacher] = useState<TeacherRecord | null>(null);
  const [records, setRecords] = useState<KgbRecord[]>([]);
  const [summary, setSummary] = useState<KgbTeacherSummary | null>(null);
  const [config, setConfig] = useState<KgbReminderConfig | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [kgbFormOpen, setKgbFormOpen] = useState(false);
  const [editingKgb, setEditingKgb] = useState<KgbRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<KgbRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    record: KgbRecord;
    objectUrl: string;
    mimeType: string;
    filename: string;
  } | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [waShareOpen, setWaShareOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchTeacherKgb(teacherId, sortOrder);
      setTeacher(res.teacher);
      setRecords(res.records);
      setSummary(res.summary);
      setConfig(res.config);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat profil & riwayat KGB guru.'
      );
    } finally {
      setLoading(false);
    }
  }, [teacherId, sortOrder]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (previewDoc?.objectUrl) {
        window.URL.revokeObjectURL(previewDoc.objectUrl);
      }
    };
  }, [previewDoc]);

  const handleClosePreview = () => {
    if (previewDoc?.objectUrl) {
      window.URL.revokeObjectURL(previewDoc.objectUrl);
    }
    setPreviewDoc(null);
  };

  const handleOpenPreview = async (rec: KgbRecord) => {
    if (!rec.fileSk) return;
    setErrorMsg(null);
    setLoadingPreviewId(rec.id);
    try {
      const res = await fetchKgbDocumentBlobUrl(rec.id);
      if (previewDoc?.objectUrl) {
        window.URL.revokeObjectURL(previewDoc.objectUrl);
      }
      setPreviewDoc({
        record: rec,
        objectUrl: res.objectUrl,
        mimeType: res.mimeType,
        filename: rec.fileSk.originalName || res.filename,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuka pratinjau dokumen SK.'
      );
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleDownloadDoc = async (rec: KgbRecord) => {
    if (!rec.fileSk) return;
    setErrorMsg(null);
    try {
      await downloadKgbDocument(rec.id, rec.fileSk.originalName || rec.fileSk.filename);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh dokumen SK.'
      );
    }
  };

  const handleDownloadPdf = async () => {
    if (!teacher) return;
    setErrorMsg(null);
    setDownloadingPdf(true);
    try {
      await downloadTeacherKgbPdf(teacher.id, teacher.nama);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh PDF riwayat KGB.'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteKgbRecord(deleteTarget.id);
      setSuccessMsg(`Riwayat SK KGB "${deleteTarget.nomorSk}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData();
      onKgbChanged();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus riwayat SK KGB.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const latest = summary?.latestKgb || null;

  return (
    <ModalShell
      onClose={onClose}
      title={teacher?.nama || 'Profil & Riwayat SK Berkala (KGB)'}
      titleId="kgb-profile-modal-title"
      closeLabel="Tutup profil KGB guru"
      maxWidthClass="max-w-5xl"
      surfaceClass="bg-[#F4F7FC]"
      bodyClassName="p-3.5 sm:p-5 space-y-4"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
          <User className="w-5 h-5" />
        </div>
      }
      subtitle={
        teacher ? (
          <span>
            NIP: <span className="font-mono font-semibold">{teacher.nip || '—'}</span>
            <span aria-hidden="true"> · </span>
            {teacher.jabatan || teacher.jenisPtk || 'Guru'}
            <span aria-hidden="true"> · </span>
            {teacher.statusKepegawaian || '—'}
          </span>
        ) : undefined
      }
      subHeader={
        teacher && summary ? (
          <div className="flex items-center gap-2 overflow-x-auto px-4 sm:px-5 py-2 bg-slate-50/80">
            <button
              type="button"
              onClick={() => onEditTeacherIdentity(teacher)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Identitas
            </button>
            <button
              type="button"
              onClick={() =>
                onPrintReport({
                  kind: 'profil-guru',
                  teacher,
                  summary,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Profil
            </button>
            <button
              type="button"
              onClick={() =>
                onPrintReport({
                  kind: 'riwayat-kgb',
                  teacher,
                  records:
                    sortOrder === 'asc'
                      ? records
                      : [...records].reverse(),
                  summary,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Riwayat KGB
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              {downloadingPdf ? 'Menyiapkan...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={() => setWaShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Bagikan WA
            </button>
          </div>
        ) : undefined
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            {records.length > 0
              ? `Tercatat ${records.length} SK Kenaikan Gaji Berkala`
              : 'Belum ada riwayat SK KGB'}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            {teacher && (
              <button
                type="button"
                onClick={() => {
                  setEditingKgb(null);
                  setKgbFormOpen(true);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah SK KGB
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              Tutup
            </button>
          </div>
        </div>
      }
    >
          {successMsg && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm text-emerald-800"
            >
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {successMsg}
              </span>
              <button
                type="button"
                onClick={() => setSuccessMsg(null)}
                className="text-emerald-700 cursor-pointer"
                aria-label="Tutup pesan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs sm:text-sm text-rose-700"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                {errorMsg}
              </span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-700 cursor-pointer"
                aria-label="Tutup pesan error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading || !teacher || !summary ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              Memuat profil dan riwayat SK Kenaikan Gaji Berkala...
            </div>
          ) : (
            <>
              {/* IDENTITAS GURU */}
              <section className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#17325C]">
                    IDENTITAS GURU
                  </h3>
                  <span className="text-xs text-slate-500">
                    Edit identitas kapan saja tanpa memengaruhi riwayat SK KGB
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-500 block">Nama Lengkap</span>
                    <span className="font-bold text-slate-900">{teacher.nama}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">NIP / NUPTK</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {teacher.nip || '—'} / {teacher.nuptk || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Tempat, Tanggal Lahir</span>
                    <span className="font-semibold text-slate-900">
                      {[teacher.tempatLahir, formatDateId(teacher.tanggalLahir)]
                        .filter((x) => x && x !== '—')
                        .join(', ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Jenis Kelamin</span>
                    <span className="font-semibold text-slate-900">
                      {teacher.jk === 'L'
                        ? 'Laki-laki'
                        : teacher.jk === 'P'
                          ? 'Perempuan'
                          : teacher.jk || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Pangkat / Golongan</span>
                    <span className="font-semibold text-slate-900">
                      {latest?.golonganSesudah || teacher.pangkatGolongan || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Jabatan</span>
                    <span className="font-semibold text-slate-900">
                      {teacher.jabatan || teacher.jenisPtk || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Status Kepegawaian</span>
                    <span className="font-semibold text-slate-900">
                      {teacher.statusKepegawaian || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Unit Kerja / Sekolah</span>
                    <span className="font-semibold text-slate-900">
                      {teacher.unitKerja || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">TMT Bekerja</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatDateId(teacher.tmtBekerja || teacher.tmtPengangkatan)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Pendidikan Terakhir</span>
                    <span className="font-semibold text-slate-900">
                      {teacher.pendidikanTerakhir || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Nomor Telepon / HP</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {[teacher.telepon, teacher.hp].filter(Boolean).join(' / ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Alamat</span>
                    <span className="font-semibold text-slate-900">
                      {[teacher.alamatJalan, teacher.desaKelurahan, teacher.kecamatan]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </span>
                  </div>
                  {teacher.catatan && (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <span className="text-slate-500 block">Catatan Tambahan</span>
                      <span className="font-medium text-slate-800">{teacher.catatan}</span>
                    </div>
                  )}
                </div>

                {(() => {
                  const career = getTeacherCareerSummary(teacher);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-slate-100 text-xs">
                      <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 px-3 py-2">
                        <span className="text-[11px] text-slate-500 block">
                          SK Awal Pertama
                        </span>
                        <span className="font-extrabold text-[#17325C]">
                          {career.skAwal ? career.skAwal.periodLabel : 'Belum diisi'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2">
                        <span className="text-[11px] text-slate-500 block">
                          Masa Kerja Otomatis
                        </span>
                        <span className="font-extrabold text-emerald-700 tabular-nums">
                          {career.masaKerja ? career.masaKerja.longLabel : '—'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2">
                        <span className="text-[11px] text-slate-500 block">
                          Bulan &amp; Tahun Pensiun (BUP {career.pensiun?.bup ?? (career.roleCategory === 'TENDIK' ? 58 : 60)} thn)
                        </span>
                        <span className="font-extrabold text-amber-800">
                          {career.pensiun
                            ? `${career.pensiun.pensiunLabel} (${career.pensiun.sisaLabel})`
                            : 'Tanggal lahir kosong'}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* GAJI TERAKHIR */}
              <section className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#17325C]">
                    GAJI TERAKHIR
                  </h3>
                  {summary.nextKgbDate && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-slate-600">
                        Estimasi KGB Berikutnya ({config?.cycleMonths || 24} bln):{' '}
                        <strong className="text-[#17325C] tabular-nums">
                          {formatDateId(summary.nextKgbDate)}
                        </strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`font-bold ${
                          summary.reminderStatus === 'JATUH_TEMPO'
                            ? 'text-rose-700'
                            : summary.reminderStatus === 'MENDEKATI'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {summary.reminderStatus === 'JATUH_TEMPO'
                          ? 'Sudah Jatuh Tempo'
                          : summary.reminderStatus === 'MENDEKATI'
                            ? `Mendekati (${summary.daysUntilNextKgb} hari lagi)`
                            : 'Terjadwal'}
                      </span>
                    </div>
                  )}
                </div>

                {latest ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor SK Terakhir</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                        {latest.nomorSk}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">TMT KGB Terakhir</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                        {formatDateId(latest.tmtKgb)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Golongan</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900">
                        {latest.golonganSesudah || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Masa Kerja</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                        {latest.masaKerjaTahun} th {latest.masaKerjaBulan} bln
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Gaji Pokok Terakhir</span>
                      <span className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums">
                        {formatRupiah(latest.gajiPokokSesudah)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Total Gaji / Kenaikan
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                        {latest.totalGajiSesudah !== null
                          ? formatRupiah(latest.totalGajiSesudah)
                          : `+${latest.persentaseKenaikan}%`}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Belum ada SK Kenaikan Gaji Berkala yang dicatat untuk guru ini.
                  </p>
                )}
              </section>

              {/* RIWAYAT SK BERKALA */}
              <section className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#17325C]">
                      RIWAYAT SK BERKALA ({records.length} SK)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Seluruh SK lama tersimpan permanen dan ditampilkan secara kronologis.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      {sortOrder === 'asc'
                        ? 'Terlama → Terbaru'
                        : 'Terbaru → Terlama'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingKgb(null);
                        setKgbFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah SK KGB
                    </button>
                  </div>
                </div>

                {records.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      Belum ada riwayat SK Kenaikan Gaji Berkala.
                    </p>
                    <p className="text-xs text-slate-500">
                      Klik tombol &ldquo;Tambah SK KGB&rdquo; untuk mencatat SK pertama hingga SK terbaru guru ini.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Desktop / Tablet Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            <th className="px-3.5 py-2.5">No</th>
                            <th className="px-3.5 py-2.5">Nomor SK</th>
                            <th className="px-3.5 py-2.5">Tanggal SK</th>
                            <th className="px-3.5 py-2.5">TMT KGB</th>
                            <th className="px-3.5 py-2.5">Golongan</th>
                            <th className="px-3.5 py-2.5 text-right">Gaji Pokok</th>
                            <th className="px-3.5 py-2.5">Detail &amp; Pejabat</th>
                            <th className="px-3.5 py-2.5">Dokumen SK</th>
                            <th className="px-3.5 py-2.5 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {records.map((rec, idx) => (
                            <tr
                              key={rec.id}
                              className="hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="px-3.5 py-3 font-mono text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-3.5 py-3 font-bold text-slate-900">
                                {rec.nomorSk}
                              </td>
                              <td className="px-3.5 py-3 tabular-nums text-slate-700">
                                {formatDateId(rec.tanggalSk)}
                              </td>
                              <td className="px-3.5 py-3 tabular-nums font-semibold text-[#17325C]">
                                {formatDateId(rec.tmtKgb)}
                              </td>
                              <td className="px-3.5 py-3 text-slate-800">
                                {rec.golonganSebelum &&
                                rec.golonganSebelum !== rec.golonganSesudah
                                  ? `${rec.golonganSebelum} → ${rec.golonganSesudah}`
                                  : rec.golonganSesudah || '—'}
                              </td>
                              <td className="px-3.5 py-3 text-right tabular-nums">
                                <div className="font-bold text-emerald-700">
                                  {formatRupiah(rec.gajiPokokSesudah)}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Sblm: {formatRupiah(rec.gajiPokokSebelum)} (+{rec.persentaseKenaikan}%)
                                </div>
                              </td>
                              <td className="px-3.5 py-3 text-slate-600">
                                <div className="tabular-nums">
                                  MKG: {rec.masaKerjaTahun} th {rec.masaKerjaBulan} bln
                                </div>
                                {rec.pejabatPenetap && (
                                  <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                                    {rec.pejabatPenetap}
                                  </div>
                                )}
                              </td>
                              <td className="px-3.5 py-3">
                                {rec.fileSk ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={loadingPreviewId === rec.id}
                                      onClick={() => handleOpenPreview(rec)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <FileText className="w-3 h-3" />
                                      {loadingPreviewId === rec.id ? 'Membuka...' : 'Lihat'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadDoc(rec)}
                                      title={`Unduh ${rec.fileSk.originalName}`}
                                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 p-1.5 text-slate-700 cursor-pointer"
                                      aria-label={`Unduh dokumen ${rec.nomorSk}`}
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    Belum ada file
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingKgb(rec);
                                      setKgbFormOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(rec)}
                                    className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 p-1.5 text-rose-700 cursor-pointer"
                                    aria-label={`Hapus SK ${rec.nomorSk}`}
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

                    {/* Mobile Cards */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {records.map((rec, idx) => (
                        <div key={rec.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[11px] font-mono text-slate-400">
                                #{idx + 1} · TMT {formatDateId(rec.tmtKgb)}
                              </span>
                              <div className="font-bold text-slate-900">
                                {rec.nomorSk}
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className="font-extrabold text-emerald-700">
                                {formatRupiah(rec.gajiPokokSesudah)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                +{rec.persentaseKenaikan}%
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-600">
                            Tanggal SK: {formatDateId(rec.tanggalSk)} · Gol:{' '}
                            {rec.golonganSesudah || '—'} · MKG: {rec.masaKerjaTahun} th{' '}
                            {rec.masaKerjaBulan} bln
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {rec.fileSk && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(rec)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-bold text-blue-700 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  Lihat SK
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(rec)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Unduh
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKgb(rec);
                                setKgbFormOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </>
          )}

      {/* Modal Tambah / Edit SK KGB */}
      {kgbFormOpen && teacher && (
        <KgbFormModal
          teacherId={teacher.id}
          teacherName={teacher.nama}
          teacher={teacher}
          defaultGolongan={latest?.golonganSesudah || teacher.pangkatGolongan || ''}
          defaultPrevGaji={latest?.gajiPokokSesudah ?? null}
          existingRecord={editingKgb}
          onClose={() => {
            setKgbFormOpen(false);
            setEditingKgb(null);
          }}
          onSaved={async (saved) => {
            setKgbFormOpen(false);
            setEditingKgb(null);
            setSuccessMsg(`Riwayat SK KGB "${saved.nomorSk}" berhasil disimpan.`);
            await loadData();
            onKgbChanged();
          }}
        />
      )}

      {/* Modal Pratinjau Dokumen SK (PDF / Gambar) */}
      {previewDoc && (
        <ModalShell
          onClose={handleClosePreview}
          zIndexClass="z-[70]"
          title={`Dokumen SK: ${previewDoc.record.nomorSk}`}
          subtitle={previewDoc.filename}
          titleId="kgb-doc-preview-title"
          closeLabel="Tutup pratinjau dokumen"
          maxWidthClass="max-w-4xl"
          heightClass="h-[calc(100dvh-1.5rem)] sm:h-[88dvh]"
          headerClassName="bg-slate-50 border-b border-slate-200"
          bodyClassName="bg-slate-100 p-2.5 sm:p-4 flex items-center justify-center"
          footerClassName="bg-white border-t border-slate-200"
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <a
                href={previewDoc.objectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Tab Baru
              </a>
              <button
                type="button"
                onClick={() => handleDownloadDoc(previewDoc.record)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </button>
              <button
                type="button"
                onClick={handleClosePreview}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          }
        >
          {previewDoc.mimeType.includes('pdf') ? (
            <iframe
              src={previewDoc.objectUrl}
              title={`Dokumen SK ${previewDoc.record.nomorSk}`}
              className="w-full h-full rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <img
              src={previewDoc.objectUrl}
              alt={`Dokumen SK ${previewDoc.record.nomorSk}`}
              className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
            />
          )}
        </ModalShell>
      )}

      {/* Modal Konfirmasi Hapus SK KGB */}
      {deleteTarget && (
        <ModalShell
          onClose={() => setDeleteTarget(null)}
          disableClose={deleting}
          zIndexClass="z-[70]"
          title="Hapus Riwayat SK KGB"
          titleId="kgb-delete-confirm-title"
          closeLabel="Tutup konfirmasi"
          maxWidthClass="max-w-md"
          headerIcon={
            <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </div>
          }
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Hapus SK'}
              </button>
            </div>
          }
        >
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            Hapus SK nomor <strong>{deleteTarget.nomorSk}</strong> (TMT{' '}
            {formatDateId(deleteTarget.tmtKgb)})? File dokumen SK yang terlampir
            juga akan dihapus permanen.
          </p>
        </ModalShell>
      )}
      {teacher && summary && (
        <WhatsAppShareModal
          isOpen={waShareOpen}
          onClose={() => setWaShareOpen(false)}
          payload={{
            title: `Profil & KGB ${teacher.nama}`,
            subtitle: `NIP: ${teacher.nip || '-'} · ${teacher.jabatan || teacher.jenisPtk || ''}`,
            defaultPhone: teacher.hp || teacher.telepon || '',
            downloadFilename: `kgb-profil-${teacher.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            message: [
              buildTeacherCareerShareText(teacher, teacher.unitKerja),
              latest
                ? `\n*SK KGB TERAKHIR*\nNomor SK: ${latest.nomorSk}\nTMT KGB: ${formatDateId(latest.tmtKgb)}\nGaji Pokok Terakhir: ${formatRupiah(latest.gajiPokokSesudah)}${summary.nextKgbDate ? `\nEstimasi KGB Berikutnya: ${formatDateId(summary.nextKgbDate)}` : ''}`
                : '\nBelum terdapat riwayat SK KGB tercatat.',
            ].join('\n'),
          }}
        />
      )}
    </ModalShell>
  );
};
