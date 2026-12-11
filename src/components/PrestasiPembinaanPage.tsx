import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { StudentListItem } from '../types/student';
import type { TeacherListItem } from '../types/teacher';
import type {
  StudentAchievementInput,
  StudentAchievementLevel,
  StudentAchievementRecord,
  StudentAchievementType,
} from '../types/studentAffairs';
import {
  createStudentAchievement,
  deleteStudentAchievement,
  listStudentAchievements,
  updateStudentAchievement,
} from '../lib/studentAffairsApi';
import { listStudents } from '../lib/studentApi';
import { listTeachers } from '../lib/teacherApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface PrestasiPembinaanPageProps {
  onBack: () => void;
  canEdit?: boolean;
}

const LEVEL_LABELS: Record<StudentAchievementLevel, string> = {
  SEKOLAH: 'Tingkat Sekolah',
  KECAMATAN: 'Tingkat Kecamatan',
  KABUPATEN: 'Tingkat Kabupaten / Kota',
  PROVINSI: 'Tingkat Provinsi',
  NASIONAL: 'Tingkat Nasional',
  INTERNASIONAL: 'Tingkat Internasional',
  PEMBINAAN: 'Pembinaan Karakter / Konseling',
};

function createEmptyForm(defaultStudentId = ''): StudentAchievementInput {
  return {
    studentId: defaultStudentId,
    type: 'PRESTASI',
    category: 'Akademik',
    title: '',
    level: 'SEKOLAH',
    rankOrAction: '',
    eventDate: new Date().toISOString().slice(0, 10),
    coachTeacherId: null,
    points: 10,
    followUp: '',
    certificateNumber: '',
    notes: '',
  };
}

export const PrestasiPembinaanPage: React.FC<PrestasiPembinaanPageProps> = ({
  onBack,
  canEdit = true,
}) => {
  const [records, setRecords] = useState<StudentAchievementRecord[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [schoolName, setSchoolName] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StudentAchievementType>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentAchievementRecord | null>(null);
  const [form, setForm] = useState<StudentAchievementInput>(() => createEmptyForm());
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StudentAchievementRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [waPayload, setWaPayload] = useState<WhatsAppSharePayload | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recRes, stuRes, teaRes, settings] = await Promise.all([
        listStudentAchievements({
          type: typeFilter === 'ALL' ? undefined : typeFilter,
          search: search.trim() || undefined,
        }),
        listStudents(),
        listTeachers().catch(() => ({ teachers: [] as TeacherListItem[] })),
        loadSchoolSettings(),
      ]);
      setRecords(recRes);
      setStudents(stuRes.students);
      setTeachers(teaRes.teachers);
      setSchoolName(settings.identity.schoolName || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data prestasi & pembinaan siswa.'
      );
    } finally {
      setLoading(false);
    }
  }, [typeFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const stats = useMemo(() => {
    let prestasi = 0;
    let pembinaan = 0;
    for (const r of records) {
      if (r.type === 'PRESTASI') prestasi += 1;
      else pembinaan += 1;
    }
    return { total: records.length, prestasi, pembinaan };
  }, [records]);

  const openCreate = () => {
    setEditing(null);
    setForm(createEmptyForm(students[0]?.id || ''));
    setFormOpen(true);
  };

  const openEdit = (rec: StudentAchievementRecord) => {
    setEditing(rec);
    setForm({
      studentId: rec.studentId,
      type: rec.type,
      category: rec.category,
      title: rec.title,
      level: rec.level,
      rankOrAction: rec.rankOrAction,
      eventDate: rec.eventDate,
      coachTeacherId: rec.coachTeacherId,
      points: rec.points,
      followUp: rec.followUp,
      certificateNumber: rec.certificateNumber,
      notes: rec.notes,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.studentId || !form.title.trim()) {
      setError('Siswa dan judul prestasi/pembinaan wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateStudentAchievement(editing.id, form);
        setNotice('Catatan prestasi/pembinaan berhasil diperbarui.');
      } else {
        await createStudentAchievement(form);
        setNotice('Catatan prestasi/pembinaan berhasil disimpan.');
      }
      setFormOpen(false);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan catatan siswa.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteStudentAchievement(deleteTarget.id);
      setNotice('Catatan berhasil dihapus.');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus catatan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: 'prestasi-pembinaan-siswa.xlsx',
      sheets: [
        {
          name: 'Prestasi & Pembinaan',
          title: 'CATATAN PRESTASI DAN PEMBINAAN SISWA',
          subtitle: schoolName,
          headers: [
            'No',
            'Jenis',
            'Nama Siswa',
            'Rombel',
            'Kategori',
            'Judul / Kegiatan',
            'Tingkat',
            'Capaian / Tindakan',
            'Tanggal',
            'Pembina',
            'Poin',
          ],
          rows: records.map((r, idx) => [
            idx + 1,
            r.type === 'PRESTASI' ? 'Prestasi' : 'Pembinaan',
            r.studentNameSnapshot,
            r.rombelSnapshot,
            r.category,
            r.title,
            LEVEL_LABELS[r.level],
            r.rankOrAction,
            r.eventDate,
            r.coachTeacherName || '-',
            r.points,
          ]),
        },
      ],
    });
  };

  const handleShareWa = () => {
    setWaPayload({
      title: 'Rekap Prestasi & Pembinaan Siswa',
      subtitle: `${records.length} catatan tercatat`,
      downloadFilename: 'rekap-prestasi-pembinaan',
      message: formatWhatsAppReport({
        title: 'REKAP PRESTASI & PEMBINAAN SISWA',
        schoolName,
        lines: records.slice(0, 25).map(
          (r, i) =>
            `${i + 1}. [${r.type}] ${r.studentNameSnapshot} (${r.rombelSnapshot}) - ${r.title} (${r.rankOrAction || LEVEL_LABELS[r.level]})`
        ),
      }),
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
              Prestasi & Pembinaan Siswa
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Pencatatan kejuaraan siswa, pembinaan karakter, tindak lanjut, dan poin
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleShareWa}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Catatan</span>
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

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Total Catatan</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#17325C] tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Prestasi / Lomba</div>
          <div className="mt-0.5 text-xl font-extrabold text-amber-700 tabular-nums">
            {stats.prestasi}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Pembinaan Karakter</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1D63D8] tabular-nums">
            {stats.pembinaan}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Semua' },
              { id: 'PRESTASI', label: 'Prestasi' },
              { id: 'PEMBINAAN', label: 'Pembinaan' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-[#17325C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, lomba, pembinaan..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat catatan prestasi & pembinaan...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Award className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada catatan prestasi atau pembinaan
            </p>
            <p className="text-xs text-slate-500">
              Catat prestasi lomba akademik/non-akademik maupun pembinaan siswa di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Siswa & Rombel</th>
                  <th className="py-2.5 px-3">Jenis & Judul</th>
                  <th className="py-2.5 px-3">Tingkat & Capaian</th>
                  <th className="py-2.5 px-3">Pembina</th>
                  <th className="py-2.5 px-3 text-right">Poin</th>
                  {canEdit && <th className="py-2.5 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {rec.eventDate || '-'}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#17325C]">
                        {rec.studentNameSnapshot}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Rombel {rec.rombelSnapshot || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">
                        {rec.type === 'PRESTASI' ? 'Prestasi' : 'Pembinaan'} · {rec.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rec.category}
                        {rec.followUp ? ` · Tindak lanjut: ${rec.followUp}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{LEVEL_LABELS[rec.level]}</div>
                      <div className="text-[11px] text-slate-500">
                        {rec.rankOrAction || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {rec.coachTeacherName || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-[#17325C]">
                      {rec.points}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(rec)}
                            aria-label={`Edit ${rec.title}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            aria-label={`Hapus ${rec.title}`}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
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

      {/* Create / Edit Modal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={editing ? 'Edit Catatan Siswa' : 'Tambah Catatan Prestasi / Pembinaan'}
        maxWidthClass="max-w-xl"
        onSubmit={handleSave}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Simpan Catatan</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Pilih Siswa *</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama} ({s.rombelSaatIni || 'Tanpa Rombel'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jenis Catatan</label>
            <select
              value={form.type}
              onChange={(e) =>
                setForm({
                  ...form,
                  type: e.target.value as StudentAchievementType,
                  level:
                    e.target.value === 'PEMBINAAN' && form.level === 'SEKOLAH'
                      ? 'PEMBINAAN'
                      : form.level,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="PRESTASI">Prestasi / Kejuaraan</option>
              <option value="PEMBINAAN">Pembinaan / Konseling</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Kategori</label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Akademik, Olahraga, Seni, Kedisiplinan..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Judul Prestasi / Topik Pembinaan *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tingkat</label>
            <select
              value={form.level}
              onChange={(e) =>
                setForm({ ...form, level: e.target.value as StudentAchievementLevel })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(LEVEL_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Capaian / Tindakan
            </label>
            <input
              type="text"
              value={form.rankOrAction}
              onChange={(e) => setForm({ ...form, rankOrAction: e.target.value })}
              placeholder="Juara 1, Konseling tahap 1..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              value={form.eventDate}
              onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Poin</label>
            <input
              type="number"
              value={form.points}
              onChange={(e) =>
                setForm({ ...form, points: Number(e.target.value || 0) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Guru Pembina</label>
            <select
              value={form.coachTeacherId || ''}
              onChange={(e) =>
                setForm({ ...form, coachTeacherId: e.target.value || null })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="">-- Tidak dipilih --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">No. Piagam / Dokumen</label>
            <input
              type="text"
              value={form.certificateNumber}
              onChange={(e) =>
                setForm({ ...form, certificateNumber: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Tindak Lanjut</label>
            <input
              type="text"
              value={form.followUp}
              onChange={(e) => setForm({ ...form, followUp: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Catatan</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Catatan"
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
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        <p className="text-xs text-slate-600">
          Hapus catatan <span className="font-bold">{deleteTarget?.title}</span> untuk{' '}
          <span className="font-bold">{deleteTarget?.studentNameSnapshot}</span>?
        </p>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(waPayload)}
        onClose={() => setWaPayload(null)}
        payload={waPayload}
      />
    </div>
  );
};
