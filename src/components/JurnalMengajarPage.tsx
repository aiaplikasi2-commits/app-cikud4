import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  LearningMaterialRecord,
  TeachingJournalInput,
  TeachingJournalRecord,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import {
  createTeachingJournal,
  deleteTeachingJournal,
  fetchGradebookRombelStudents,
  listLearningMaterials,
  listTeachingJournals,
  lookupJournalAttendance,
  updateTeachingJournal,
} from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface JurnalMengajarPageProps {
  onBack: () => void;
  canEdit?: boolean;
  canApprove?: boolean;
  defaultTeacherId?: string | null;
  defaultRombel?: string;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyJournal(
  academicYear: string,
  semester: SchoolSemester,
  teacherId = '',
  rombel = ''
): TeachingJournalInput {
  return {
    academicYear,
    semester,
    date: getTodayIso(),
    periodStart: 1,
    periodEnd: 2,
    rombel,
    subjectName: '',
    teacherId,
    topic: '',
    learningObjective: '',
    teachingMethod: '',
    hadirCount: 0,
    sakitCount: 0,
    izinCount: 0,
    alpaCount: 0,
    reflection: '',
    followUp: '',
    status: 'TERCATAT',
    supervisorNote: '',
  };
}

export const JurnalMengajarPage: React.FC<JurnalMengajarPageProps> = ({
  onBack,
  canEdit = true,
  canApprove = false,
  defaultTeacherId = null,
  defaultRombel = '',
}) => {
  const [journals, setJournals] = useState<TeachingJournalRecord[]>([]);
  const [materials, setMaterials] = useState<LearningMaterialRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);

  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [schoolName, setSchoolName] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [principalNip, setPrincipalNip] = useState('');

  const [monthFilter, setMonthFilter] = useState(() => getTodayIso().slice(0, 7));
  const [rombelFilter, setRombelFilter] = useState('ALL');
  const [teacherFilter, setTeacherFilter] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TeachingJournalRecord | null>(null);
  const [form, setForm] = useState<TeachingJournalInput>(() =>
    createEmptyJournal('2026/2027', 'Ganjil', defaultTeacherId || '', defaultRombel)
  );
  const [saving, setSaving] = useState(false);
  const [pullingAttendance, setPullingAttendance] = useState(false);

  const [verifyTarget, setVerifyTarget] = useState<TeachingJournalRecord | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeachingJournalRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) setAcademicYear(s.identity.academicYear.trim());
        if (s.identity.semester) setSemester(s.identity.semester);
        if (s.identity.schoolName?.trim()) setSchoolName(s.identity.schoolName.trim());
        if (s.principal.name?.trim()) setPrincipalName(s.principal.name.trim());
        if (s.principal.nip?.trim()) setPrincipalNip(s.principal.nip.trim());
      })
      .catch(() => {});

    listTeachers()
      .then((r) => setTeachers(r.teachers || []))
      .catch(() => {});

    fetchGradebookRombelStudents()
      .then((r) => setRombels(r.rombels || []))
      .catch(() => {});

    listLearningMaterials()
      .then((list) => setMaterials(list))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listTeachingJournals({
        academicYear,
        semester,
        month: monthFilter || undefined,
        rombel: rombelFilter !== 'ALL' ? rombelFilter : undefined,
        teacherId: teacherFilter !== 'ALL' ? teacherFilter : undefined,
      });
      setJournals(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jurnal mengajar.');
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, monthFilter, rombelFilter, teacherFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let verified = 0;
    let totalJp = 0;
    for (const j of journals) {
      if (j.status === 'DIVERIFIKASI_KS') verified++;
      totalJp += Math.max(1, (j.periodEnd || j.periodStart) - j.periodStart + 1);
    }
    return { total: journals.length, verified, totalJp };
  }, [journals]);

  const openCreate = () => {
    setEditing(null);
    setForm(
      createEmptyJournal(
        academicYear,
        semester,
        defaultTeacherId || teachers[0]?.id || '',
        defaultRombel || rombels[0] || ''
      )
    );
    setFormOpen(true);
  };

  const openEdit = (item: TeachingJournalRecord) => {
    setEditing(item);
    setForm({
      academicYear: item.academicYear,
      semester: item.semester,
      date: item.date,
      periodStart: item.periodStart,
      periodEnd: item.periodEnd,
      rombel: item.rombel,
      subjectName: item.subjectName,
      teacherId: item.teacherId,
      topic: item.topic,
      learningObjective: item.learningObjective,
      teachingMethod: item.teachingMethod,
      hadirCount: item.hadirCount,
      sakitCount: item.sakitCount,
      izinCount: item.izinCount,
      alpaCount: item.alpaCount,
      reflection: item.reflection,
      followUp: item.followUp,
      status: item.status,
      supervisorNote: item.supervisorNote,
    });
    setFormOpen(true);
  };

  const handlePullAttendance = async () => {
    if (!form.date || !form.rombel.trim()) {
      setError('Pilih tanggal dan rombel terlebih dahulu untuk menarik kehadiran.');
      return;
    }
    setPullingAttendance(true);
    setError(null);
    try {
      const res = await lookupJournalAttendance(form.date, form.rombel.trim());
      if (!res.found) {
        setNotice(
          `Belum ada rekap absensi kelas ${form.rombel} pada tanggal ${form.date}. Total siswa aktif: ${res.totalStudents}.`
        );
      } else {
        setForm((prev) => ({
          ...prev,
          hadirCount: res.hadir,
          sakitCount: res.sakit,
          izinCount: res.izin,
          alpaCount: res.alpa,
        }));
        setNotice(
          `Kehadiran kelas ${form.rombel} (${form.date}) berhasil ditarik: H ${res.hadir}, S ${res.sakit}, I ${res.izin}, A ${res.alpa}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil kehadiran.');
    } finally {
      setPullingAttendance(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateTeachingJournal(editing.id, form);
        setNotice('Jurnal mengajar diperbarui.');
      } else {
        await createTeachingJournal(form);
        setNotice('Jurnal mengajar ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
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
      await updateTeachingJournal(verifyTarget.id, {
        status: 'DIVERIFIKASI_KS',
        supervisorNote: verifyNote,
      });
      setVerifyTarget(null);
      setNotice('Jurnal mengajar telah diverifikasi.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi jurnal.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTeachingJournal(deleteTarget.id);
      setDeleteTarget(null);
      setNotice('Jurnal mengajar dihapus.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus jurnal.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `jurnal-mengajar-${monthFilter || 'semua'}.xlsx`,
      sheets: [
        {
          name: 'Jurnal Mengajar',
          title: `JURNAL MENGAJAR HARIAN - ${schoolName || 'SEKOLAH'}`,
          subtitle: `TA ${academicYear} Semester ${semester}`,
          headers: [
            'No',
            'Tanggal',
            'Jam Ke',
            'Rombel',
            'Mata Pelajaran',
            'Guru',
            'Materi Pokok',
            'Tujuan Pembelajaran',
            'H',
            'S',
            'I',
            'A',
            'Refleksi / Tindak Lanjut',
            'Status',
          ],
          rows: journals.map((j, i) => [
            i + 1,
            j.date,
            `${j.periodStart}-${j.periodEnd}`,
            j.rombel,
            j.subjectName,
            j.teacherNameSnapshot,
            j.topic,
            j.learningObjective || '-',
            j.hadirCount,
            j.sakitCount,
            j.izinCount,
            j.alpaCount,
            [j.reflection, j.followUp].filter(Boolean).join(' | ') || '-',
            j.status === 'DIVERIFIKASI_KS' ? 'Diverifikasi KS' : 'Tercatat',
          ]),
        },
      ],
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      <div className="print:hidden relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#2DD4BF] via-[#0D9488] to-[#115E59] border-[#99F6E4]/80 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(13,148,136,0.44)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            <BookOpenCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
              Jurnal Mengajar Harian
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={journals.length === 0}
            onClick={handleExportExcel}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/92 hover:bg-white disabled:opacity-50 px-3 text-xs sm:text-sm font-bold text-[#17325C] cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            disabled={journals.length === 0}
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
              Catat Jurnal
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan Angka */}
      <div className="print:hidden grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-slate-500">Total Pertemuan</div>
          <div className="text-xl font-extrabold text-[#17325C] tabular-nums">{counts.total}</div>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-teal-800">Total Jam Pelajaran</div>
          <div className="text-xl font-extrabold text-teal-900 tabular-nums">{counts.totalJp} JP</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <div className="text-[11px] font-bold text-emerald-800">Terverifikasi KS</div>
          <div className="text-xl font-extrabold text-emerald-900 tabular-nums">{counts.verified}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="print:hidden rounded-2xl bg-white border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Bulan</label>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Tahun Pelajaran</label>
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Semester</label>
          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value === 'Genap' ? 'Genap' : 'Ganjil')}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Rombel</label>
          <select
            value={rombelFilter}
            onChange={(e) => setRombelFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="ALL">Semua Rombel</option>
            {rombels.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Guru</label>
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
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

      {/* Print Header */}
      <div className="hidden print:block text-center border-b-2 border-slate-800 pb-3 mb-4">
        <h2 className="text-base font-bold uppercase">{schoolName || 'SEKOLAH'}</h2>
        <div className="text-sm font-bold mt-0.5">JURNAL MENGAJAR HARIAN GURU</div>
        <div className="text-xs text-slate-600">
          Tahun Pelajaran {academicYear} · Semester {semester} {monthFilter ? `· Periode ${monthFilter}` : ''}
        </div>
      </div>

      {/* Daftar Jurnal */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden print:border-0 print:shadow-none">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat jurnal mengajar...</span>
          </div>
        ) : journals.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada catatan jurnal mengajar pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Tanggal / Jam</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Rombel & Mapel</th>
                  <th className="px-3 py-2.5 font-bold">Materi Pokok & TP</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">H/S/I/A</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="print:hidden px-3 py-2.5 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journals.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900 tabular-nums">{item.date}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Jam ke-{item.periodStart} s.d. {item.periodEnd}
                      </div>
                      <div className="text-[11px] font-semibold text-teal-700 mt-0.5">
                        {item.teacherNameSnapshot}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-[#17325C]">{item.rombel}</div>
                      <div className="text-xs text-slate-700 font-medium">{item.subjectName}</div>
                      {item.teachingMethod && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.teachingMethod}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 min-w-[220px]">
                      <div className="font-bold text-slate-900">{item.topic}</div>
                      {item.learningObjective && (
                        <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                          TP: {item.learningObjective}
                        </div>
                      )}
                      {(item.reflection || item.followUp) && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          {item.reflection && <span>Refleksi: {item.reflection}. </span>}
                          {item.followUp && <span>Tindak lanjut: {item.followUp}</span>}
                        </div>
                      )}
                      {item.supervisorNote && (
                        <div className="mt-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 rounded-lg px-2 py-1">
                          Catatan KS: {item.supervisorNote}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-xs">
                      <span className="font-semibold text-emerald-700">H:{item.hadirCount}</span>{' '}
                      <span className="text-amber-700">S:{item.sakitCount}</span>{' '}
                      <span className="text-sky-700">I:{item.izinCount}</span>{' '}
                      <span className="text-rose-700">A:{item.alpaCount}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {item.status === 'DIVERIFIKASI_KS' ? (
                        <span className="text-xs font-bold text-emerald-700">Diverifikasi KS</span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-600">Tercatat</span>
                      )}
                    </td>
                    <td className="print:hidden px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canApprove && item.status !== 'DIVERIFIKASI_KS' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyTarget(item);
                              setVerifyNote(item.supervisorNote || '');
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
                              aria-label="Edit Jurnal"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                              aria-label="Hapus Jurnal"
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

      {/* Print Signature */}
      <div className="hidden print:grid grid-cols-2 gap-8 mt-8 text-xs">
        <div className="text-center">
          <div>Mengetahui,</div>
          <div>Kepala Sekolah</div>
          <div className="h-16" />
          <div className="font-bold underline">{principalName || '.........................'}</div>
          <div>NIP. {principalNip || '-'}</div>
        </div>
        <div className="text-center">
          <div>Guru Mata Pelajaran / Kelas</div>
          <div className="h-20" />
          <div className="font-bold underline">
            {journals[0]?.teacherNameSnapshot || '.........................'}
          </div>
        </div>
      </div>

      {/* Modal Tambah/Edit Jurnal */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Jurnal Mengajar' : 'Catat Jurnal Mengajar'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jam Ke (Mulai - Selesai)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.periodStart}
                  onChange={(e) => setForm({ ...form, periodStart: Number(e.target.value) || 1 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.periodEnd}
                  onChange={(e) => setForm({ ...form, periodEnd: Number(e.target.value) || 1 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Rombel / Kelas</label>
              <input
                list="jurnal-rombel-list"
                required
                value={form.rombel}
                onChange={(e) => setForm({ ...form, rombel: e.target.value })}
                placeholder="Misal: 4A"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="jurnal-rombel-list">
                {rombels.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={form.subjectName}
                onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                placeholder="Misal: Matematika / Tematik"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Metode / Media</label>
              <input
                type="text"
                value={form.teachingMethod}
                onChange={(e) => setForm({ ...form, teachingMethod: e.target.value })}
                placeholder="Diskusi, LKPD, Proyek..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-700">Materi Pokok / Topik</label>
              {materials.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const m = materials.find((x) => x.id === e.target.value);
                    if (m) {
                      setForm((prev) => ({
                        ...prev,
                        subjectName: prev.subjectName || m.subjectName,
                        topic: m.title,
                        learningObjective: m.objectives || m.summary || prev.learningObjective,
                      }));
                    }
                  }}
                  className="rounded-lg border border-teal-300 bg-teal-50 px-2 py-1 text-[11px] font-bold text-teal-800"
                >
                  <option value="">+ Ambil dari Perangkat Ajar</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.subjectName} — {m.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              type="text"
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="Uraian materi pembelajaran hari ini"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tujuan Pembelajaran</label>
            <textarea
              rows={2}
              value={form.learningObjective}
              onChange={(e) => setForm({ ...form, learningObjective: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">Kehadiran Siswa di Kelas</span>
              <button
                type="button"
                disabled={pullingAttendance}
                onClick={handlePullAttendance}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pullingAttendance ? 'animate-spin' : ''}`} />
                Ambil dari Absensi Kelas
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-emerald-700">Hadir</label>
                <input
                  type="number"
                  min={0}
                  value={form.hadirCount}
                  onChange={(e) => setForm({ ...form, hadirCount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-700">Sakit</label>
                <input
                  type="number"
                  min={0}
                  value={form.sakitCount}
                  onChange={(e) => setForm({ ...form, sakitCount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-sky-700">Izin</label>
                <input
                  type="number"
                  min={0}
                  value={form.izinCount}
                  onChange={(e) => setForm({ ...form, izinCount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-rose-700">Alpa</label>
                <input
                  type="number"
                  min={0}
                  value={form.alpaCount}
                  onChange={(e) => setForm({ ...form, alpaCount: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Refleksi / Kejadian Kelas</label>
              <textarea
                rows={2}
                value={form.reflection}
                onChange={(e) => setForm({ ...form, reflection: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tindak Lanjut (Remedial/Pengayaan)</label>
              <textarea
                rows={2}
                value={form.followUp}
                onChange={(e) => setForm({ ...form, followUp: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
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
              className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Jurnal'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Verifikasi KS */}
      <ModalShell
        isOpen={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title="Verifikasi Jurnal Mengajar"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleVerify} className="space-y-3">
          <div className="text-xs text-slate-700 font-semibold">
            {verifyTarget?.teacherNameSnapshot} · {verifyTarget?.rombel} · {verifyTarget?.subjectName} ({verifyTarget?.date})
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Supervisi Kepala Sekolah</label>
            <textarea
              rows={3}
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="Catatan pembinaan atau apresiasi..."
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
              {verifying ? 'Menyimpan...' : 'Verifikasi Sekarang'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Konfirmasi Hapus */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Jurnal Mengajar"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <div className="text-sm text-slate-700">
            Hapus catatan jurnal <strong>{deleteTarget?.topic}</strong> ({deleteTarget?.date})?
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
