import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type {
  PpdbRegistrationInput,
  PpdbRegistrationPath,
  PpdbRegistrationRecord,
  PpdbRegistrationStatus,
} from '../types/studentAffairs';
import {
  createPpdbRegistration,
  deletePpdbRegistration,
  enrollPpdbStudent,
  listPpdbRegistrations,
  updatePpdbRegistration,
} from '../lib/studentAffairsApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface PpdbPageProps {
  onBack: () => void;
  canEdit?: boolean;
  canEnroll?: boolean;
}

const PATH_LABELS: Record<PpdbRegistrationPath, string> = {
  ZONASI: 'Zonasi',
  AFIRMASI: 'Afirmasi',
  PERPINDAHAN: 'Perpindahan Tugas Orang Tua',
  PRESTASI: 'Prestasi',
};

const STATUS_META: Record<
  PpdbRegistrationStatus,
  { label: string; textClass: string }
> = {
  MENUNGGU_VERIFIKASI: {
    label: 'Menunggu Verifikasi',
    textClass: 'text-amber-700',
  },
  LULUS_SELEKSI: {
    label: 'Lulus Seleksi',
    textClass: 'text-emerald-700',
  },
  TIDAK_DITERIMA: {
    label: 'Tidak Diterima',
    textClass: 'text-rose-700',
  },
  SUDAH_MASUK_DAPODIK: {
    label: 'Sudah Masuk Data Induk',
    textClass: 'text-[#1D63D8]',
  },
};

function createEmptyForm(academicYear: string): PpdbRegistrationInput {
  return {
    academicYear,
    targetRombel: '',
    fullName: '',
    nik: '',
    nisn: '',
    jk: 'L',
    birthPlace: '',
    birthDate: '',
    parentName: '',
    parentPhone: '',
    address: '',
    originSchool: '',
    registrationPath: 'ZONASI',
    status: 'MENUNGGU_VERIFIKASI',
    notes: '',
  };
}

export const PpdbPage: React.FC<PpdbPageProps> = ({
  onBack,
  canEdit = true,
  canEnroll = true,
}) => {
  const [registrations, setRegistrations] = useState<PpdbRegistrationRecord[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);
  const [defaultAcademicYear, setDefaultAcademicYear] = useState('2026/2027');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PpdbRegistrationStatus>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PpdbRegistrationRecord | null>(null);
  const [form, setForm] = useState<PpdbRegistrationInput>(() =>
    createEmptyForm('2026/2027')
  );
  const [submitting, setSubmitting] = useState(false);

  const [enrollTarget, setEnrollTarget] = useState<PpdbRegistrationRecord | null>(null);
  const [enrollRombel, setEnrollRombel] = useState('');
  const [enrollAutoNipd, setEnrollAutoNipd] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PpdbRegistrationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settings, res] = await Promise.all([
        loadSchoolSettings(),
        listPpdbRegistrations({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          search: search.trim() || undefined,
        }),
      ]);
      if (settings.identity.academicYear?.trim()) {
        setDefaultAcademicYear(settings.identity.academicYear.trim());
      }
      setRegistrations(res.registrations);
      setRombels(res.rombels);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data PPDB / SPMB.'
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let enrolled = 0;
    for (const r of registrations) {
      if (r.status === 'MENUNGGU_VERIFIKASI') pending += 1;
      else if (r.status === 'LULUS_SELEKSI') accepted += 1;
      else if (r.status === 'SUDAH_MASUK_DAPODIK') enrolled += 1;
    }
    return {
      total: registrations.length,
      pending,
      accepted,
      enrolled,
    };
  }, [registrations]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(createEmptyForm(defaultAcademicYear));
    setFormOpen(true);
  };

  const openEditModal = (rec: PpdbRegistrationRecord) => {
    setEditing(rec);
    setForm({
      academicYear: rec.academicYear,
      targetRombel: rec.targetRombel,
      fullName: rec.fullName,
      nik: rec.nik,
      nisn: rec.nisn,
      jk: rec.jk,
      birthPlace: rec.birthPlace,
      birthDate: rec.birthDate,
      parentName: rec.parentName,
      parentPhone: rec.parentPhone,
      address: rec.address,
      originSchool: rec.originSchool,
      registrationPath: rec.registrationPath,
      status: rec.status,
      notes: rec.notes,
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      setError('Nama lengkap calon siswa wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updatePpdbRegistration(editing.id, form);
        setNotice(`Data pendaftar ${form.fullName} diperbarui.`);
      } else {
        await createPpdbRegistration(form);
        setNotice(`Pendaftar ${form.fullName} berhasil ditambahkan.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data pendaftar.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTarget || !enrollRombel.trim()) return;
    setEnrolling(true);
    setError(null);
    setNotice(null);
    try {
      const res = await enrollPpdbStudent(enrollTarget.id, {
        targetRombel: enrollRombel.trim(),
        autoGenerateNipd: enrollAutoNipd,
      });
      setNotice(
        `${res.student.nama} resmi dimasukkan ke Data Induk Siswa rombel ${res.student.rombelSaatIni}${
          res.student.nipd ? ` (NIPD ${res.student.nipd})` : ''
        }.`
      );
      setEnrollTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses penerimaan ke Data Induk Siswa.'
      );
    } finally {
      setEnrolling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deletePpdbRegistration(deleteTarget.id);
      setNotice(`Data pendaftar ${deleteTarget.fullName} dihapus.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pendaftar.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `ppdb-spmb-${defaultAcademicYear.replace(/\//g, '-')}.xlsx`,
      sheets: [
        {
          name: 'PPDB SPMB',
          title: 'REKAP PENDAFTARAN PESERTA DIDIK BARU (PPDB / SPMB)',
          subtitle: `Tahun Pelajaran ${defaultAcademicYear}`,
          headers: [
            'No',
            'No. Pendaftaran',
            'Nama Lengkap',
            'L/P',
            'NIK',
            'NISN',
            'Tempat, Tgl Lahir',
            'Jalur',
            'Asal TK/Sekolah',
            'Orang Tua',
            'No. HP',
            'Target Rombel',
            'Status',
          ],
          rows: registrations.map((r, idx) => [
            idx + 1,
            r.registrationNumber,
            r.fullName,
            r.jk,
            r.nik,
            r.nisn,
            `${r.birthPlace}${r.birthDate ? `, ${r.birthDate}` : ''}`,
            PATH_LABELS[r.registrationPath],
            r.originSchool,
            r.parentName,
            r.parentPhone,
            r.targetRombel,
            STATUS_META[r.status].label,
          ]),
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-[#17325C] truncate">
              PPDB / SPMB Peserta Didik Baru
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Pendaftaran, seleksi jalur masuk, dan aktivasi otomatis ke Data Induk Siswa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={registrations.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Pendaftar</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Total Pendaftar</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#17325C] tabular-nums">
            {counts.total}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Menunggu Verifikasi</div>
          <div className="mt-0.5 text-xl font-extrabold text-amber-700 tabular-nums">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Lulus Seleksi</div>
          <div className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums">
            {counts.accepted}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Masuk Data Induk</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1D63D8] tabular-nums">
            {counts.enrolled}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'Semua Status' },
              { id: 'MENUNGGU_VERIFIKASI', label: 'Menunggu' },
              { id: 'LULUS_SELEKSI', label: 'Lulus Seleksi' },
              { id: 'SUDAH_MASUK_DAPODIK', label: 'Sudah Masuk Induk' },
              { id: 'TIDAK_DITERIMA', label: 'Tidak Diterima' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#17325C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, no. daftar, NIK..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat data PPDB / SPMB...</span>
          </div>
        ) : registrations.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <UserPlus className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada data pendaftar PPDB / SPMB
            </p>
            <p className="text-xs text-slate-500">
              Tambahkan calon peserta didik baru untuk melakukan seleksi dan sinkronisasi ke Data Induk Siswa.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Pendaftar Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">No. Pendaftaran</th>
                  <th className="py-2.5 px-3">Calon Siswa</th>
                  <th className="py-2.5 px-3">Jalur & Asal</th>
                  <th className="py-2.5 px-3">Orang Tua & Kontak</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {registrations.map((rec) => {
                  const meta = STATUS_META[rec.status];
                  const canBeEnrolled =
                    canEnroll &&
                    !rec.enrolledStudentId &&
                    rec.status !== 'SUDAH_MASUK_DAPODIK';
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        <div>{rec.registrationNumber}</div>
                        <div className="text-[11px] text-slate-400">
                          TA {rec.academicYear}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#17325C]">
                          {rec.fullName} ({rec.jk})
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          NIK {rec.nik || '-'} · NISN {rec.nisn || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">
                          {PATH_LABELS[rec.registrationPath]}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.originSchool || 'Tanpa keterangan asal'}
                          {rec.targetRombel ? ` · Target ${rec.targetRombel}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800">{rec.parentName || '-'}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {rec.parentPhone || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`font-bold ${meta.textClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canBeEnrolled && (
                            <button
                              type="button"
                              onClick={() => {
                                setEnrollTarget(rec);
                                setEnrollRombel(rec.targetRombel || rombels[0] || 'I A');
                                setEnrollAutoNipd(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Terima ke Induk</span>
                            </button>
                          )}
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(rec)}
                                aria-label={`Edit ${rec.fullName}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                aria-label={`Hapus ${rec.fullName}`}
                                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={editing ? 'Edit Pendaftar PPDB / SPMB' : 'Tambah Pendaftar PPDB / SPMB'}
        maxWidthClass="max-w-2xl"
        onSubmit={handleSaveForm}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editing ? 'Simpan Perubahan' : 'Simpan Pendaftar'}</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Nama Lengkap Calon Siswa *
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tahun Ajaran</label>
            <input
              type="text"
              value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jenis Kelamin</label>
            <select
              value={form.jk}
              onChange={(e) =>
                setForm({ ...form, jk: e.target.value === 'P' ? 'P' : 'L' })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">NIK</label>
            <input
              type="text"
              value={form.nik}
              onChange={(e) => setForm({ ...form, nik: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">NISN (Jika ada)</label>
            <input
              type="text"
              value={form.nisn}
              onChange={(e) => setForm({ ...form, nisn: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tempat Lahir</label>
            <input
              type="text"
              value={form.birthPlace}
              onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tanggal Lahir</label>
            <input
              type="date"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jalur Masuk</label>
            <select
              value={form.registrationPath}
              onChange={(e) =>
                setForm({
                  ...form,
                  registrationPath: e.target.value as PpdbRegistrationPath,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(PATH_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Target Rombel</label>
            <input
              type="text"
              list="ppdb-rombel-list"
              value={form.targetRombel}
              onChange={(e) => setForm({ ...form, targetRombel: e.target.value })}
              placeholder="Contoh: I A"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <datalist id="ppdb-rombel-list">
              {rombels.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nama Orang Tua / Wali</label>
            <input
              type="text"
              value={form.parentName}
              onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">No. HP Orang Tua</label>
            <input
              type="tel"
              value={form.parentPhone}
              onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Asal TK / PAUD / Sekolah</label>
            <input
              type="text"
              value={form.originSchool}
              onChange={(e) => setForm({ ...form, originSchool: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Status Seleksi</label>
            <select
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as PpdbRegistrationStatus,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(STATUS_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Alamat Domisili</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Catatan Verifikasi</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      {/* Enroll to Student Master Modal */}
      <ModalShell
        isOpen={Boolean(enrollTarget)}
        onClose={() => !enrolling && setEnrollTarget(null)}
        title="Masukkan ke Data Induk Siswa"
        subtitle={enrollTarget ? `${enrollTarget.fullName} · ${enrollTarget.registrationNumber}` : undefined}
        maxWidthClass="max-w-md"
        onSubmit={handleConfirmEnroll}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={enrolling}
              onClick={() => setEnrollTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={enrolling || !enrollRombel.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {enrolling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Aktivasi Siswa</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">
            Calon peserta didik akan dicatat ke Data Induk Siswa dengan status{' '}
            <span className="font-bold text-slate-900">AKTIF</span>.
          </p>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Rombel Penempatan *
            </label>
            <input
              type="text"
              required
              list="enroll-rombel-list"
              value={enrollRombel}
              onChange={(e) => setEnrollRombel(e.target.value)}
              placeholder="Contoh: I A"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <datalist id="enroll-rombel-list">
              {rombels.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={enrollAutoNipd}
              onChange={(e) => setEnrollAutoNipd(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600"
            />
            <span>
              <span className="font-bold text-slate-800 block">
                Generate NIPD 10 digit otomatis
              </span>
              <span className="text-[11px] text-slate-500">
                Menggunakan format tahun ajaran + kode rombel + nomor urut 4 digit.
              </span>
            </span>
          </label>
        </div>
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Pendaftar PPDB"
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        <p className="text-xs text-slate-600">
          Hapus data pendaftaran atas nama{' '}
          <span className="font-bold text-slate-900">{deleteTarget?.fullName}</span>?
        </p>
      </ModalShell>
    </div>
  );
};
