import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type {
  TeacherPortfolioCategory,
  TeacherPortfolioInput,
  TeacherPortfolioRecord,
} from '../types/academic';
import type { TeacherListItem } from '../types/teacher';
import {
  createTeacherPortfolio,
  deleteTeacherPortfolio,
  listTeacherPortfolios,
  updateTeacherPortfolio,
} from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface PortofolioGuruPageProps {
  onBack: () => void;
  canEdit?: boolean;
  canApprove?: boolean;
  defaultTeacherId?: string | null;
}

const CATEGORY_LABELS: Record<TeacherPortfolioCategory, string> = {
  DIKLAT_PMM: 'Diklat / Workshop / PMM',
  SUPERVISI: 'Supervisi Akademik',
  KARYA_INOVASI: 'Karya & Inovasi',
  SKP_PKG: 'SKP / PKG Tahunan',
};

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function createEmptyPortfolio(
  academicYear: string,
  teacherId = ''
): TeacherPortfolioInput {
  return {
    category: 'DIKLAT_PMM',
    academicYear,
    teacherId,
    title: '',
    organizer: '',
    eventDate: getTodayIso(),
    jpHours: 0,
    certificateNumber: '',
    scoreOrPredicate: '',
    summary: '',
    status: 'TERCATAT',
    verifierNote: '',
  };
}

export const PortofolioGuruPage: React.FC<PortofolioGuruPageProps> = ({
  onBack,
  canEdit = true,
  canApprove = false,
  defaultTeacherId = null,
}) => {
  const [items, setItems] = useState<TeacherPortfolioRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<'ALL' | TeacherPortfolioCategory>('ALL');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [teacherFilter, setTeacherFilter] = useState('ALL');
  const [schoolName, setSchoolName] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherPortfolioRecord | null>(null);
  const [form, setForm] = useState<TeacherPortfolioInput>(() =>
    createEmptyPortfolio('2026/2027', defaultTeacherId || '')
  );
  const [saving, setSaving] = useState(false);

  const [verifyTarget, setVerifyTarget] = useState<TeacherPortfolioRecord | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeacherPortfolioRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) setAcademicYear(s.identity.academicYear.trim());
        if (s.identity.schoolName?.trim()) setSchoolName(s.identity.schoolName.trim());
      })
      .catch(() => {});

    listTeachers()
      .then((r) => setTeachers(r.teachers || []))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listTeacherPortfolios({
        category: activeCategory !== 'ALL' ? activeCategory : undefined,
        academicYear,
        teacherId: teacherFilter !== 'ALL' ? teacherFilter : undefined,
      });
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat portofolio guru.');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, academicYear, teacherFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    let totalJp = 0;
    let verified = 0;
    let karyaOrPkg = 0;
    for (const item of items) {
      totalJp += Number(item.jpHours) || 0;
      if (item.status === 'DIVERIFIKASI') verified++;
      if (item.category === 'KARYA_INOVASI' || item.category === 'SKP_PKG') karyaOrPkg++;
    }
    return { total: items.length, totalJp, verified, karyaOrPkg };
  }, [items]);

  const openCreate = () => {
    setEditing(null);
    setForm(createEmptyPortfolio(academicYear, defaultTeacherId || teachers[0]?.id || ''));
    setFormOpen(true);
  };

  const openEdit = (item: TeacherPortfolioRecord) => {
    setEditing(item);
    setForm({
      category: item.category,
      academicYear: item.academicYear,
      teacherId: item.teacherId,
      title: item.title,
      organizer: item.organizer,
      eventDate: item.eventDate,
      jpHours: item.jpHours,
      certificateNumber: item.certificateNumber,
      scoreOrPredicate: item.scoreOrPredicate,
      summary: item.summary,
      status: item.status,
      verifierNote: item.verifierNote,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateTeacherPortfolio(editing.id, form);
        setNotice('Portofolio guru diperbarui.');
      } else {
        await createTeacherPortfolio(form);
        setNotice('Portofolio guru ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan portofolio.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifying(true);
    setError(null);
    try {
      await updateTeacherPortfolio(verifyTarget.id, {
        status: 'DIVERIFIKASI',
        verifierNote: verifyNote,
      });
      setVerifyTarget(null);
      setNotice('Portofolio diverifikasi.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi portofolio.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTeacherPortfolio(deleteTarget.id);
      setDeleteTarget(null);
      setNotice('Portofolio dihapus.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus portofolio.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `portofolio-guru-${academicYear.replace('/', '-')}.xlsx`,
      sheets: [
        {
          name: 'Portofolio Guru',
          title: `PORTOFOLIO, DIKLAT & KINERJA GURU - ${schoolName || 'SEKOLAH'}`,
          subtitle: `TA ${academicYear}`,
          headers: [
            'No',
            'Kategori',
            'Nama Guru',
            'Judul Kegiatan / Karya',
            'Penyelenggara',
            'Tanggal',
            'JP',
            'No. Sertifikat',
            'Nilai / Predikat',
            'Status',
          ],
          rows: items.map((item, i) => [
            i + 1,
            CATEGORY_LABELS[item.category],
            item.teacherNameSnapshot,
            item.title,
            item.organizer || '-',
            item.eventDate,
            item.jpHours || 0,
            item.certificateNumber || '-',
            item.scoreOrPredicate || '-',
            item.status === 'DIVERIFIKASI' ? 'Diverifikasi' : 'Tercatat',
          ]),
        },
      ],
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      <div className="print:hidden relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#F59E0B] via-[#D97706] to-[#78350F] border-[#FDE68A]/80 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(180,83,9,0.44)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/92 hover:bg-white text-slate-800 shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
              Portofolio, Diklat & Kinerja Guru
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportExcel}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/92 hover:bg-white disabled:opacity-50 px-3 text-xs sm:text-sm font-bold text-[#17325C] cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/92 hover:bg-white disabled:opacity-50 px-3 text-xs sm:text-sm font-bold text-[#17325C] cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#1D63D8]" />
            Cetak
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2A4D] hover:bg-[#17325C] border border-white/20 px-3.5 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Catatan
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-slate-500">Total Portofolio</div>
          <div className="text-xl font-extrabold text-[#17325C] tabular-nums">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-amber-800">Total Jam Diklat</div>
          <div className="text-xl font-extrabold text-amber-900 tabular-nums">{stats.totalJp} JP</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-emerald-800">Terverifikasi</div>
          <div className="text-xl font-extrabold text-emerald-900 tabular-nums">{stats.verified}</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-blue-800">Karya & SKP/PKG</div>
          <div className="text-xl font-extrabold text-blue-900 tabular-nums">{stats.karyaOrPkg}</div>
        </div>
      </div>

      {/* Tabs & Filter */}
      <div className="print:hidden rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'DIKLAT_PMM', 'SUPERVISI', 'KARYA_INOVASI', 'SKP_PKG'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-bold border transition-colors cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-[#17325C] border-[#17325C] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat === 'ALL' ? 'Semua' : CATEGORY_LABELS[cat]}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-28 rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:text-sm"
          />
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:text-sm bg-white"
          >
            <option value="ALL">Semua Guru</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nama}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="print:hidden flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="print:hidden flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="hidden print:block text-center border-b-2 border-slate-800 pb-2 mb-3">
        <h2 className="text-base font-bold uppercase">{schoolName || 'SEKOLAH'}</h2>
        <div className="text-sm font-bold">PORTOFOLIO, DIKLAT & KINERJA GURU</div>
        <div className="text-xs text-slate-600">Tahun Pelajaran {academicYear}</div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden print:border-0 print:shadow-none">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat portofolio guru...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada catatan portofolio guru pada kategori ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-3 py-2.5 font-bold">Tanggal & Kategori</th>
                  <th className="px-3 py-2.5 font-bold">Judul Kegiatan / Karya</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">JP / Predikat</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="print:hidden px-3 py-2.5 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900 tabular-nums">{item.eventDate}</div>
                      <div className="text-xs font-semibold text-amber-800">
                        {CATEGORY_LABELS[item.category]}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.teacherNameSnapshot}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 min-w-[220px]">
                      <div className="font-bold text-[#17325C]">{item.title}</div>
                      {(item.organizer || item.certificateNumber) && (
                        <div className="text-xs text-slate-600 mt-0.5">
                          {item.organizer}
                          {item.organizer && item.certificateNumber ? ' · ' : ''}
                          {item.certificateNumber && `No: ${item.certificateNumber}`}
                        </div>
                      )}
                      {item.summary && (
                        <div className="text-xs text-slate-500 mt-1">{item.summary}</div>
                      )}
                      {item.verifierNote && (
                        <div className="mt-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 rounded-lg px-2 py-1">
                          Catatan Penilai: {item.verifierNote}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {item.jpHours > 0 && (
                        <div className="font-bold text-amber-800">{item.jpHours} JP</div>
                      )}
                      {item.scoreOrPredicate && (
                        <div className="text-xs font-semibold text-slate-700">
                          {item.scoreOrPredicate}
                        </div>
                      )}
                      {!item.jpHours && !item.scoreOrPredicate && <span>-</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {item.status === 'DIVERIFIKASI' ? (
                        <span className="text-xs font-bold text-emerald-700">Diverifikasi</span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-600">Tercatat</span>
                      )}
                    </td>
                    <td className="print:hidden px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canApprove && item.status !== 'DIVERIFIKASI' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyTarget(item);
                              setVerifyNote(item.verifierNote || '');
                            }}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            Verifikasi
                          </button>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                              aria-label="Edit Portofolio"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                              aria-label="Hapus Portofolio"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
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

      {/* Modal Tambah/Edit */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Portofolio Guru' : 'Tambah Portofolio / Diklat Guru'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as TeacherPortfolioCategory })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="DIKLAT_PMM">Diklat / Workshop / PMM</option>
                <option value="SUPERVISI">Supervisi Akademik</option>
                <option value="KARYA_INOVASI">Karya & Inovasi Pembelajaran</option>
                <option value="SKP_PKG">SKP / PKG Tahunan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Judul Kegiatan / Karya / Penilaian</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Misal: Pelatihan Mandiri PMM Kurikulum Merdeka / PTK"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Penyelenggara / Pengawas</label>
              <input
                type="text"
                value={form.organizer}
                onChange={(e) => setForm({ ...form, organizer: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nomor Sertifikat / SK</label>
              <input
                type="text"
                value={form.certificateNumber}
                onChange={(e) => setForm({ ...form, certificateNumber: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jumlah JP (Jam Pelajaran)</label>
              <input
                type="number"
                min={0}
                value={form.jpHours}
                onChange={(e) => setForm({ ...form, jpHours: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Skor / Predikat Kinerja</label>
              <input
                type="text"
                value={form.scoreOrPredicate}
                onChange={(e) => setForm({ ...form, scoreOrPredicate: e.target.value })}
                placeholder="Misal: Baik / 92.5"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ringkasan / Tindak Lanjut</label>
            <textarea
              rows={2}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Verifikasi */}
      <ModalShell
        isOpen={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title="Verifikasi Portofolio Guru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleVerify} className="space-y-3">
          <div className="text-xs font-semibold text-slate-700">
            {verifyTarget?.teacherNameSnapshot} — {verifyTarget?.title}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Verifikator</label>
            <textarea
              rows={3}
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVerifyTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={verifying}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {verifying ? 'Memverifikasi...' : 'Verifikasi'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Hapus */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Catatan Portofolio"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <div className="text-sm text-slate-700">
            Hapus catatan <strong>{deleteTarget?.title}</strong>?
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
};
