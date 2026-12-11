import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  EduCalendarCategory,
  EduCalendarEventInput,
  EduCalendarEventRecord,
} from '../types/calendar';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarEvents,
  updateCalendarEvent,
} from '../lib/calendarApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface KalenderPendidikanPageProps {
  onBack: () => void;
  canEdit?: boolean;
}

const CATEGORY_META: Record<
  EduCalendarCategory,
  { label: string; toneClass: string }
> = {
  HARI_EFEKTIF: { label: 'Hari Efektif', toneClass: 'text-emerald-700' },
  LIBUR_NASIONAL: { label: 'Libur Nasional', toneClass: 'text-rose-700' },
  LIBUR_SEMESTER: { label: 'Libur Semester', toneClass: 'text-amber-700' },
  UJIAN_PENILAIAN: { label: 'Ujian & Penilaian', toneClass: 'text-[#1D63D8]' },
  KEGIATAN_SEKOLAH: { label: 'Kegiatan Sekolah', toneClass: 'text-indigo-700' },
  RAPAT_DINAS: { label: 'Rapat Dinas', toneClass: 'text-slate-700' },
};

function createEmptyEvent(
  academicYear: string,
  semester: 'Ganjil' | 'Genap' | 'Semua'
): EduCalendarEventInput {
  const today = new Date().toISOString().slice(0, 10);
  return {
    academicYear,
    semester,
    title: '',
    startDate: today,
    endDate: today,
    category: 'KEGIATAN_SEKOLAH',
    syncToAgenda: true,
    description: '',
  };
}

export const KalenderPendidikanPage: React.FC<KalenderPendidikanPageProps> = ({
  onBack,
  canEdit = true,
}) => {
  const [events, setEvents] = useState<EduCalendarEventRecord[]>([]);
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semesterFilter, setSemesterFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | EduCalendarCategory>('ALL');
  const [monthFilter, setMonthFilter] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EduCalendarEventRecord | null>(null);
  const [form, setForm] = useState<EduCalendarEventInput>(() =>
    createEmptyEvent('2026/2027', 'Ganjil')
  );
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EduCalendarEventRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) {
          setAcademicYear(s.identity.academicYear.trim());
        }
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
      const list = await listCalendarEvents({
        academicYear: academicYear.trim() || undefined,
        semester: semesterFilter || undefined,
        category: categoryFilter === 'ALL' ? undefined : categoryFilter,
        month: monthFilter || undefined,
      });
      setEvents(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat kalender pendidikan.'
      );
    } finally {
      setLoading(false);
    }
  }, [academicYear, semesterFilter, categoryFilter, monthFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    return {
      total: events.length,
      exams: events.filter((e) => e.category === 'UJIAN_PENILAIAN').length,
      holidays: events.filter(
        (e) =>
          e.category === 'LIBUR_NASIONAL' || e.category === 'LIBUR_SEMESTER'
      ).length,
      synced: events.filter((e) => e.syncToAgenda).length,
    };
  }, [events]);

  const openCreate = () => {
    setEditing(null);
    setForm(createEmptyEvent(academicYear, 'Ganjil'));
    setFormOpen(true);
  };

  const openEdit = (ev: EduCalendarEventRecord) => {
    setEditing(ev);
    setForm({
      academicYear: ev.academicYear,
      semester: ev.semester,
      title: ev.title,
      startDate: ev.startDate,
      endDate: ev.endDate,
      category: ev.category,
      syncToAgenda: ev.syncToAgenda,
      description: ev.description,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.startDate) {
      setError('Judul kegiatan dan tanggal mulai wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateCalendarEvent(editing.id, form);
        setNotice('Agenda kalender pendidikan diperbarui.');
      } else {
        await createCalendarEvent(form);
        setNotice('Agenda kalender pendidikan ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan kalender pendidikan.'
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
      await deleteCalendarEvent(deleteTarget.id);
      setNotice('Agenda kalender dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus agenda.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `kalender-pendidikan-${academicYear.replace(/\//g, '-')}.xlsx`,
      sheets: [
        {
          name: 'Kalender Pendidikan',
          title: 'KALENDER PENDIDIKAN SEKOLAH',
          subtitle: `${schoolName ? `${schoolName} · ` : ''}TA ${academicYear}`,
          headers: [
            'No',
            'Tanggal Mulai',
            'Tanggal Selesai',
            'Kategori',
            'Semester',
            'Judul Kegiatan',
            'Sinkron Agenda Harian',
            'Keterangan',
          ],
          rows: events.map((ev, idx) => [
            idx + 1,
            ev.startDate,
            ev.endDate || ev.startDate,
            CATEGORY_META[ev.category].label,
            ev.semester,
            ev.title,
            ev.syncToAgenda ? 'Ya' : 'Tidak',
            ev.description,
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
              Kalender Pendidikan
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Hari efektif belajar, jadwal ujian/penilaian, libur nasional, dan sinkronisasi Agenda Harian
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={events.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Kegiatan</span>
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

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Total Agenda</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#17325C] tabular-nums">
            {counts.total}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Ujian & Penilaian</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1D63D8] tabular-nums">
            {counts.exams}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Hari Libur</div>
          <div className="mt-0.5 text-xl font-extrabold text-rose-700 tabular-nums">
            {counts.holidays}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Tersinkron ke Agenda</div>
          <div className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums">
            {counts.synced}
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
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200"
          >
            <option value="">Semua Semester</option>
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
            <option value="Semua">Sepanjang Tahun</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Kategori
          </label>
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | EduCalendarCategory)
            }
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200"
          >
            <option value="ALL">Semua Kategori</option>
            {Object.entries(CATEGORY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            Filter Bulan
          </label>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 tabular-nums"
          />
        </div>
      </div>

      {/* Events List */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat kalender pendidikan...</span>
          </div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada agenda pada filter kalender ini
            </p>
            <p className="text-xs text-slate-500">
              Tambahkan jadwal hari efektif, PTS/PAS/Sumatif, atau libur resmi agar guru dan kepala sekolah terinformasi.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Kegiatan</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Semester</th>
                  <th className="py-2.5 px-3">Sinkron Agenda</th>
                  {canEdit && <th className="py-2.5 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {events.map((ev) => {
                  const cat = CATEGORY_META[ev.category];
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {ev.startDate}
                        {ev.endDate && ev.endDate !== ev.startDate
                          ? ` s.d. ${ev.endDate}`
                          : ''}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#17325C]">{ev.title}</div>
                        {ev.description && (
                          <div className="text-[11px] text-slate-500">
                            {ev.description}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`font-bold ${cat.toneClass}`}>
                          {cat.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{ev.semester}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {ev.syncToAgenda ? 'Aktif di Agenda Harian' : 'Tidak disinkronkan'}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(ev)}
                              aria-label={`Edit ${ev.title}`}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ev)}
                              aria-label={`Hapus ${ev.title}`}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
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
          editing ? 'Edit Kalender Pendidikan' : 'Tambah Agenda Kalender Pendidikan'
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
              <span>Simpan Kegiatan</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Judul Kegiatan / Agenda *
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
                setForm({
                  ...form,
                  semester: e.target.value as 'Ganjil' | 'Genap' | 'Semua',
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
              <option value="Semua">Semua</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tanggal Mulai *</label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tanggal Selesai</label>
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Kategori</label>
            <select
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value as EduCalendarCategory })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.syncToAgenda}
                onChange={(e) =>
                  setForm({ ...form, syncToAgenda: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#1D63D8]"
              />
              <span>
                <span className="font-bold text-slate-800 block">
                  Sinkronkan otomatis ke Agenda Harian Sekolah
                </span>
                <span className="text-[11px] text-slate-500">
                  Kegiatan ini akan muncul di modul Agenda Harian dan widget beranda.
                </span>
              </span>
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Keterangan</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Agenda Kalender"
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
          Hapus agenda <span className="font-bold">{deleteTarget?.title}</span>?
        </p>
      </ModalShell>
    </div>
  );
};
