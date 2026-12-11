import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { LessonScheduleInput, LessonScheduleRecord } from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import {
  createLessonSchedule,
  deleteLessonSchedule,
  listLessonSchedules,
  updateLessonSchedule,
} from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import { listStudents } from '../lib/studentApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface JadwalPelajaranPageProps {
  onBack: () => void;
  canManage?: boolean;
}

const DAYS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
];

function createEmptySchedule(
  academicYear: string,
  semester: SchoolSemester,
  rombel = '',
  teacherId = ''
): LessonScheduleInput {
  return {
    academicYear,
    semester,
    rombel,
    dayOfWeek: 1,
    periodOrder: 1,
    startTime: '07:00',
    endTime: '07:35',
    subjectName: '',
    teacherId,
    roomName: '',
  };
}

export const JadwalPelajaranPage: React.FC<JadwalPelajaranPageProps> = ({
  onBack,
  canManage = true,
}) => {
  const [schedules, setSchedules] = useState<LessonScheduleRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [selectedRombel, setSelectedRombel] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LessonScheduleRecord | null>(null);
  const [form, setForm] = useState<LessonScheduleInput>(() =>
    createEmptySchedule('2026/2027', 'Ganjil')
  );
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LessonScheduleRecord | null>(null);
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
      const [schedList, teacherRes, stuRes] = await Promise.all([
        listLessonSchedules({
          academicYear: academicYear.trim() || undefined,
          semester,
          rombel: selectedRombel || undefined,
          teacherId: selectedTeacher || undefined,
        }),
        listTeachers().catch(() => ({ teachers: [] as TeacherListItem[] })),
        listStudents().catch(() => ({ rombels: [] as string[] })),
      ]);
      setSchedules(schedList);
      setTeachers(teacherRes.teachers);
      setRombels(stuRes.rombels);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat jadwal pelajaran.'
      );
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, selectedRombel, selectedTeacher]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const byDay = useMemo(() => {
    return DAYS.map((d) => ({
      ...d,
      items: schedules
        .filter((s) => s.dayOfWeek === d.value)
        .sort((a, b) => a.periodOrder - b.periodOrder),
    }));
  }, [schedules]);

  const openCreate = (dayValue = 1) => {
    setEditing(null);
    setForm({
      ...createEmptySchedule(
        academicYear,
        semester,
        selectedRombel || rombels[0] || '',
        teachers[0]?.id || ''
      ),
      dayOfWeek: dayValue,
    });
    setFormOpen(true);
  };

  const openEdit = (rec: LessonScheduleRecord) => {
    setEditing(rec);
    setForm({
      academicYear: rec.academicYear,
      semester: rec.semester,
      rombel: rec.rombel,
      dayOfWeek: rec.dayOfWeek,
      periodOrder: rec.periodOrder,
      startTime: rec.startTime,
      endTime: rec.endTime,
      subjectName: rec.subjectName,
      teacherId: rec.teacherId,
      roomName: rec.roomName,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.rombel.trim() || !form.subjectName.trim()) {
      setError('Rombel dan mata pelajaran wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateLessonSchedule(editing.id, form);
        setNotice('Slot jadwal pelajaran diperbarui.');
      } else {
        await createLessonSchedule(form);
        setNotice('Slot jadwal pelajaran ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan jadwal pelajaran.'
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
      await deleteLessonSchedule(deleteTarget.id);
      setNotice('Slot jadwal dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `jadwal-pelajaran-${selectedRombel || 'semua'}-${semester}.xlsx`,
      sheets: [
        {
          name: 'Jadwal Pelajaran',
          title: 'JADWAL PELAJARAN MINGGUAN',
          subtitle: `${schoolName ? `${schoolName} · ` : ''}TA ${academicYear} · Semester ${semester}`,
          headers: [
            'Hari',
            'Jam Ke',
            'Waktu',
            'Rombel',
            'Mata Pelajaran',
            'Guru Pengampu',
            'Ruangan',
          ],
          rows: schedules.map((s) => [
            DAYS.find((d) => d.value === s.dayOfWeek)?.label || String(s.dayOfWeek),
            s.periodOrder,
            `${s.startTime} - ${s.endTime}`,
            s.rombel,
            s.subjectName,
            s.teacherNameSnapshot || '-',
            s.roomName || '-',
          ]),
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3.5 print:hidden">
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
              Jadwal Pelajaran Sekolah
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Jadwal tatap muka Senin–Sabtu per rombel dan guru pengampu
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            disabled={schedules.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => openCreate(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Slot Jadwal</span>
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

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs print:hidden">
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
            Rombel
          </label>
          <select
            value={selectedRombel}
            onChange={(e) => setSelectedRombel(e.target.value)}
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
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Guru Pengampu
          </label>
          <select
            value={selectedTeacher}
            onChange={(e) => setSelectedTeacher(e.target.value)}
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
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat jadwal pelajaran...</span>
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
          <Clock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Belum ada jadwal pelajaran tercatat
          </p>
          <p className="text-xs text-slate-500">
            Susun jadwal Senin hingga Sabtu per rombel agar guru dan siswa memiliki acuan jam belajar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {byDay.map((day) => (
            <div
              key={day.value}
              className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col"
            >
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-xs font-extrabold text-[#17325C]">
                  {day.label}
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {day.items.length} jam
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openCreate(day.value)}
                      className="text-[11px] font-bold text-[#1D63D8] hover:underline cursor-pointer print:hidden"
                    >
                      + Tambah
                    </button>
                  )}
                </div>
              </div>

              {day.items.length === 0 ? (
                <div className="p-4 text-[11px] text-slate-400">
                  Belum ada jadwal di hari {day.label}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {day.items.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          Jam {item.periodOrder} · {item.startTime}–{item.endTime} ·{' '}
                          {item.rombel}
                        </div>
                        <div className="font-bold text-[#17325C]">
                          {item.subjectName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.teacherNameSnapshot || 'Belum ada guru'}
                          {item.roomName ? ` · Ruang ${item.roomName}` : ''}
                        </div>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0 print:hidden">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.subjectName}`}
                            className="p-1 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Hapus ${item.subjectName}`}
                            className="p-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Form */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit Slot Jadwal' : 'Tambah Slot Jadwal Pelajaran'}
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
              <span>Simpan Jadwal</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Hari</label>
            <select
              value={form.dayOfWeek}
              onChange={(e) =>
                setForm({ ...form, dayOfWeek: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {DAYS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jam Ke-</label>
            <input
              type="number"
              min={1}
              max={12}
              value={form.periodOrder}
              onChange={(e) =>
                setForm({ ...form, periodOrder: Number(e.target.value || 1) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Waktu Mulai</label>
            <input
              type="time"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Waktu Selesai</label>
            <input
              type="time"
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Rombel *</label>
            <input
              type="text"
              required
              list="jadwal-rombel-list"
              value={form.rombel}
              onChange={(e) => setForm({ ...form, rombel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <datalist id="jadwal-rombel-list">
              {rombels.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Mata Pelajaran *
            </label>
            <input
              type="text"
              required
              value={form.subjectName}
              onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Guru Pengampu</label>
            <select
              value={form.teacherId}
              onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="">-- Pilih Guru --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Ruangan</label>
            <input
              type="text"
              value={form.roomName}
              onChange={(e) => setForm({ ...form, roomName: e.target.value })}
              placeholder="R. Kelas II D"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Slot Jadwal"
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
          Hapus jadwal <span className="font-bold">{deleteTarget?.subjectName}</span>{' '}
          rombel <span className="font-bold">{deleteTarget?.rombel}</span>?
        </p>
      </ModalShell>
    </div>
  );
};
