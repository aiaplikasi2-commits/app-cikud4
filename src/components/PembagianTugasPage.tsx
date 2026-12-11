import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  TeachingAssignmentInput,
  TeachingAssignmentRecord,
  TeachingRoleType,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import {
  createTeachingAssignment,
  deleteTeachingAssignment,
  listTeachingAssignments,
  updateTeachingAssignment,
} from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import { listStudents } from '../lib/studentApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface PembagianTugasPageProps {
  onBack: () => void;
  canManage?: boolean;
}

const ROLE_TYPE_LABELS: Record<TeachingRoleType, string> = {
  GURU_KELAS: 'Guru Kelas / Wali Kelas',
  GURU_MAPEL: 'Guru Mata Pelajaran',
  PEMBINA_EKSKUL: 'Pembina Ekstrakurikuler',
  TUGAS_TAMBAHAN: 'Tugas Tambahan',
};

function createEmptyForm(
  academicYear: string,
  semester: SchoolSemester,
  defaultTeacherId = ''
): TeachingAssignmentInput {
  return {
    academicYear,
    semester,
    teacherId: defaultTeacherId,
    roleType: 'GURU_KELAS',
    subjectName: '',
    rombel: '',
    weeklyHours: 24,
    skNumber: '',
    notes: '',
  };
}

export const PembagianTugasPage: React.FC<PembagianTugasPageProps> = ({
  onBack,
  canManage = true,
}) => {
  const [assignments, setAssignments] = useState<TeachingAssignmentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [rombelFilter, setRombelFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TeachingAssignmentRecord | null>(null);
  const [form, setForm] = useState<TeachingAssignmentInput>(() =>
    createEmptyForm('2026/2027', 'Ganjil')
  );
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeachingAssignmentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) {
          setAcademicYear(s.identity.academicYear.trim());
        }
        if (s.identity.semester) setSemester(s.identity.semester);
        if (s.identity.schoolName?.trim()) {
          setSchoolName(s.identity.schoolName.trim());
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assignList, teacherRes, stuRes] = await Promise.all([
        listTeachingAssignments({
          academicYear: academicYear.trim() || undefined,
          semester,
          rombel: rombelFilter || undefined,
          teacherId: teacherFilter || undefined,
        }),
        listTeachers().catch(() => ({ teachers: [] as TeacherListItem[] })),
        listStudents().catch(() => ({ rombels: [] as string[] })),
      ]);
      setAssignments(assignList);
      setTeachers(teacherRes.teachers);
      setRombels(stuRes.rombels);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat pembagian tugas mengajar.'
      );
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, rombelFilter, teacherFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const workloadByTeacher = useMemo(() => {
    const map = new Map<string, { name: string; totalJp: number; count: number }>();
    for (const a of assignments) {
      const existing = map.get(a.teacherId) || {
        name: a.teacherNameSnapshot || a.teacherId,
        totalJp: 0,
        count: 0,
      };
      existing.totalJp += Number(a.weeklyHours || 0);
      existing.count += 1;
      map.set(a.teacherId, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.totalJp - a.totalJp);
  }, [assignments]);

  const totalJp = useMemo(
    () => assignments.reduce((acc, a) => acc + Number(a.weeklyHours || 0), 0),
    [assignments]
  );

  const openCreate = () => {
    setEditing(null);
    setForm(createEmptyForm(academicYear, semester, teachers[0]?.id || ''));
    setFormOpen(true);
  };

  const openEdit = (rec: TeachingAssignmentRecord) => {
    setEditing(rec);
    setForm({
      academicYear: rec.academicYear,
      semester: rec.semester,
      teacherId: rec.teacherId,
      roleType: rec.roleType,
      subjectName: rec.subjectName,
      rombel: rec.rombel,
      weeklyHours: rec.weeklyHours,
      skNumber: rec.skNumber,
      notes: rec.notes,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.teacherId) {
      setError('Guru / PTK wajib dipilih.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateTeachingAssignment(editing.id, form);
        setNotice('Pembagian tugas mengajar diperbarui.');
      } else {
        await createTeachingAssignment(form);
        setNotice('Pembagian tugas mengajar ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pembagian tugas.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteTeachingAssignment(deleteTarget.id);
      setNotice('Penugasan guru dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus penugasan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `pembagian-tugas-${academicYear.replace(/\//g, '-')}-${semester}.xlsx`,
      sheets: [
        {
          name: 'Pembagian Tugas',
          title: 'PEMBAGIAN TUGAS MENGAJAR & TUGAS TAMBAHAN',
          subtitle: `${schoolName ? `${schoolName} · ` : ''}TA ${academicYear} · Semester ${semester}`,
          headers: [
            'No',
            'Nama Guru',
            'NIP',
            'Jenis Tugas',
            'Mata Pelajaran / Bidang',
            'Rombel',
            'Jam/Minggu',
            'No. SK',
            'Keterangan',
          ],
          rows: assignments.map((a, idx) => [
            idx + 1,
            a.teacherNameSnapshot,
            a.teacherNipSnapshot || '-',
            ROLE_TYPE_LABELS[a.roleType],
            a.subjectName,
            a.rombel || '-',
            a.weeklyHours,
            a.skNumber,
            a.notes,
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
              Pembagian Tugas Mengajar
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Penugasan wali kelas, guru mata pelajaran, pembina ekstrakurikuler, dan beban JP mingguan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={assignments.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Penugasan</span>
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
          <div className="text-[11px] font-bold text-slate-500">Total Penugasan</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#17325C] tabular-nums">
            {assignments.length}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Guru Terlibat</div>
          <div className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums">
            {workloadByTeacher.length}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Total Beban JP / Minggu</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1D63D8] tabular-nums">
            {totalJp} JP
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Tahun Ajaran
          </label>
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Semester
          </label>
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value as SchoolSemester)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200"
          >
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Filter Guru
          </label>
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200"
          >
            <option value="">Semua Guru</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nama}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Filter Rombel
          </label>
          <select
            value={rombelFilter}
            onChange={(e) => setRombelFilter(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200"
          >
            <option value="">Semua Rombel</option>
            {rombels.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Workload strip */}
      {workloadByTeacher.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2">
          <div className="text-xs font-extrabold text-[#17325C]">
            Rekap Beban Jam Mengajar (JP/Minggu)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {workloadByTeacher.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2"
              >
                <span className="font-semibold text-slate-800 truncate">
                  {item.name}
                </span>
                <span className="font-extrabold text-[#17325C] tabular-nums whitespace-nowrap">
                  {item.totalJp} JP · {item.count} tugas
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat pembagian tugas...</span>
          </div>
        ) : assignments.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada pembagian tugas untuk semester ini
            </p>
            <p className="text-xs text-slate-500">
              Tambahkan penugasan guru kelas, guru mapel, atau pembina ekstrakurikuler dari Data Guru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">Nama Guru & NIP</th>
                  <th className="py-2.5 px-3">Jenis Tugas</th>
                  <th className="py-2.5 px-3">Mapel / Bidang</th>
                  <th className="py-2.5 px-3">Rombel</th>
                  <th className="py-2.5 px-3 text-right">JP / Minggu</th>
                  <th className="py-2.5 px-3">No. SK</th>
                  {canManage && <th className="py-2.5 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#17325C]">
                        {a.teacherNameSnapshot}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        NIP {a.teacherNipSnapshot || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {ROLE_TYPE_LABELS[a.roleType]}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{a.subjectName || '-'}</div>
                      {a.notes && (
                        <div className="text-[11px] text-slate-500">{a.notes}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-700">
                      {a.rombel || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-[#17325C]">
                      {a.weeklyHours} JP
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-600">
                      {a.skNumber || '-'}
                    </td>
                    {canManage && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            aria-label={`Edit tugas ${a.teacherNameSnapshot}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(a)}
                            aria-label={`Hapus tugas ${a.teacherNameSnapshot}`}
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

      {/* Form Modal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={
          editing ? 'Edit Pembagian Tugas Mengajar' : 'Tambah Pembagian Tugas'
        }
        maxWidthClass="max-w-lg"
        onSubmit={handleSave}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Simpan Penugasan</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Guru / PTK *
            </label>
            <select
              required
              value={form.teacherId}
              onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="">-- Pilih Guru --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama} {t.assignedClass ? `(Wali ${t.assignedClass})` : ''}
                </option>
              ))}
            </select>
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
            <label className="block font-bold text-slate-700 mb-1">Semester</label>
            <select
              value={form.semester}
              onChange={(e) =>
                setForm({ ...form, semester: e.target.value as SchoolSemester })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jenis Tugas</label>
            <select
              value={form.roleType}
              onChange={(e) =>
                setForm({ ...form, roleType: e.target.value as TeachingRoleType })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(ROLE_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Rombel Binaan</label>
            <input
              type="text"
              list="tugas-rombel-list"
              value={form.rombel}
              onChange={(e) => setForm({ ...form, rombel: e.target.value })}
              placeholder="Contoh: II D"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <datalist id="tugas-rombel-list">
              {rombels.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Mata Pelajaran / Bidang
            </label>
            <input
              type="text"
              value={form.subjectName}
              onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
              placeholder="Tematik, PJOK, PAI, Pramuka..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Beban Jam (JP/Minggu)
            </label>
            <input
              type="number"
              min={0}
              value={form.weeklyHours}
              onChange={(e) =>
                setForm({ ...form, weeklyHours: Number(e.target.value || 0) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Nomor SK Pembagian Tugas
            </label>
            <input
              type="text"
              value={form.skNumber}
              onChange={(e) => setForm({ ...form, skNumber: e.target.value })}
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
        title="Hapus Pembagian Tugas"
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
          Hapus tugas mengajar untuk{' '}
          <span className="font-bold">{deleteTarget?.teacherNameSnapshot}</span>?
        </p>
      </ModalShell>
    </div>
  );
};
