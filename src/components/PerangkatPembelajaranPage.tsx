import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type {
  LearningMaterialInput,
  LearningMaterialRecord,
  LearningMaterialStatus,
  LearningMaterialType,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import {
  createLearningMaterial,
  deleteLearningMaterial,
  listLearningMaterials,
  updateLearningMaterial,
} from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface PerangkatPembelajaranPageProps {
  onBack: () => void;
  canEdit?: boolean;
  canApprove?: boolean;
  defaultTeacherId?: string | null;
}

const TYPE_LABELS: Record<LearningMaterialType, string> = {
  TP_ATP: 'TP & ATP',
  MODUL_AJAR: 'Modul Ajar',
  PROTA: 'Program Tahunan',
  PROMES: 'Program Semester',
};

const STATUS_META: Record<
  LearningMaterialStatus,
  { label: string; toneClass: string }
> = {
  DRAFT: { label: 'Draft', toneClass: 'text-slate-600' },
  DIAJUKAN: { label: 'Diajukan Review', toneClass: 'text-amber-700' },
  DISETUJUI: { label: 'Disetujui Kepala Sekolah', toneClass: 'text-emerald-700' },
  REVISI: { label: 'Perlu Revisi', toneClass: 'text-rose-700' },
};

function createEmptyMaterial(
  type: LearningMaterialType,
  academicYear: string,
  semester: SchoolSemester,
  teacherId = ''
): LearningMaterialInput {
  return {
    type,
    academicYear,
    semester,
    teacherId,
    subjectName: '',
    phaseOrClass: '',
    title: '',
    summary: '',
    objectives: '',
    contentOutline: '',
    allocationHours: 4,
    approvalStatus: 'DRAFT',
    approvalNote: '',
  };
}

export const PerangkatPembelajaranPage: React.FC<
  PerangkatPembelajaranPageProps
> = ({ onBack, canEdit = true, canApprove = false, defaultTeacherId = null }) => {
  const [materials, setMaterials] = useState<LearningMaterialRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [activeType, setActiveType] = useState<'ALL' | LearningMaterialType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LearningMaterialStatus>('ALL');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LearningMaterialRecord | null>(null);
  const [form, setForm] = useState<LearningMaterialInput>(() =>
    createEmptyMaterial('TP_ATP', '2026/2027', 'Ganjil', defaultTeacherId || '')
  );
  const [saving, setSaving] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<LearningMaterialRecord | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewStatus, setReviewStatus] = useState<LearningMaterialStatus>('DISETUJUI');
  const [reviewing, setReviewing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<LearningMaterialRecord | null>(null);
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
      const [matList, teacherRes] = await Promise.all([
        listLearningMaterials({
          type: activeType === 'ALL' ? undefined : activeType,
          academicYear: academicYear.trim() || undefined,
        }),
        listTeachers().catch(() => ({ teachers: [] as TeacherListItem[] })),
      ]);
      setMaterials(matList);
      setTeachers(teacherRes.teachers);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat perangkat pembelajaran.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeType, academicYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredMaterials = useMemo(() => {
    if (statusFilter === 'ALL') return materials;
    return materials.filter((m) => m.approvalStatus === statusFilter);
  }, [materials, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    const chosenType: LearningMaterialType =
      activeType === 'ALL' ? 'TP_ATP' : activeType;
    setForm(
      createEmptyMaterial(
        chosenType,
        academicYear,
        semester,
        defaultTeacherId || teachers[0]?.id || ''
      )
    );
    setFormOpen(true);
  };

  const openEdit = (m: LearningMaterialRecord) => {
    setEditing(m);
    setForm({
      type: m.type,
      academicYear: m.academicYear,
      semester: m.semester,
      teacherId: m.teacherId,
      subjectName: m.subjectName,
      phaseOrClass: m.phaseOrClass,
      title: m.title,
      summary: m.summary,
      objectives: m.objectives,
      contentOutline: m.contentOutline,
      allocationHours: m.allocationHours,
      approvalStatus: m.approvalStatus,
      approvalNote: m.approvalNote,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.subjectName.trim()) {
      setError('Judul perangkat dan mata pelajaran wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editing) {
        await updateLearningMaterial(editing.id, form);
        setNotice(`Perangkat ajar "${form.title}" diperbarui.`);
      } else {
        await createLearningMaterial(form);
        setNotice(`Perangkat ajar "${form.title}" berhasil disimpan.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan perangkat ajar.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    setError(null);
    try {
      await updateLearningMaterial(reviewTarget.id, {
        approvalStatus: reviewStatus,
        approvalNote: reviewNote,
      });
      setNotice(
        `Status perangkat "${reviewTarget.title}" diubah menjadi ${STATUS_META[reviewStatus].label}.`
      );
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan hasil review.'
      );
    } finally {
      setReviewing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteLearningMaterial(deleteTarget.id);
      setNotice('Perangkat pembelajaran dihapus.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghapus perangkat ajar.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `perangkat-pembelajaran-${academicYear.replace(/\//g, '-')}.xlsx`,
      sheets: [
        {
          name: 'Perangkat Ajar',
          title: 'DAFTAR PERANGKAT PEMBELAJARAN (TP/ATP, MODUL AJAR, PROTA, PROMES)',
          subtitle: `${schoolName ? `${schoolName} · ` : ''}TA ${academicYear}`,
          headers: [
            'No',
            'Jenis',
            'Judul',
            'Guru Penyusun',
            'Mata Pelajaran',
            'Fase / Kelas',
            'Semester',
            'Alokasi (JP)',
            'Status Persetujuan',
            'Catatan Kepala Sekolah',
          ],
          rows: filteredMaterials.map((m, idx) => [
            idx + 1,
            TYPE_LABELS[m.type],
            m.title,
            m.teacherNameSnapshot,
            m.subjectName,
            m.phaseOrClass,
            m.semester,
            m.allocationHours,
            STATUS_META[m.approvalStatus].label,
            m.approvalNote,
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
              Perangkat Pembelajaran
            </h1>
            <p className="text-xs text-slate-500 truncate">
              TP & ATP, Modul Ajar, Program Tahunan (Prota), dan Program Semester (Promes)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            disabled={filteredMaterials.length === 0}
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
              <span>Buat Perangkat</span>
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

      {/* Tabs & Filter */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'Semua' },
              { id: 'TP_ATP', label: 'TP & ATP' },
              { id: 'MODUL_AJAR', label: 'Modul Ajar' },
              { id: 'PROTA', label: 'Prota' },
              { id: 'PROMES', label: 'Promes' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveType(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeType === t.id
                  ? 'bg-[#17325C] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | LearningMaterialStatus)
            }
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
          >
            <option value="ALL">Semua Status</option>
            {Object.entries(STATUS_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-28 px-3 py-1.5 rounded-xl border border-slate-200 text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat perangkat pembelajaran...</span>
          </div>
        ) : filteredMaterials.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada perangkat pembelajaran pada kategori ini
            </p>
            <p className="text-xs text-slate-500">
              Susun TP/ATP, Modul Ajar, Prota, atau Promes lalu ajukan persetujuan Kepala Sekolah.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">Jenis</th>
                  <th className="py-2.5 px-3">Judul & Tujuan</th>
                  <th className="py-2.5 px-3">Mapel & Fase/Kelas</th>
                  <th className="py-2.5 px-3">Guru Penyusun</th>
                  <th className="py-2.5 px-3 text-right">JP</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMaterials.map((m) => {
                  const st = STATUS_META[m.approvalStatus];
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-[#1D63D8] whitespace-nowrap">
                        {TYPE_LABELS[m.type]}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#17325C]">{m.title}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          {m.summary || m.objectives || '-'}
                        </div>
                        {m.approvalNote && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            Catatan: {m.approvalNote}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">
                          {m.subjectName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {m.phaseOrClass || '-'} · {m.semester}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {m.teacherNameSnapshot || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-800">
                        {m.allocationHours}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`font-bold ${st.toneClass}`}>{st.label}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget(m);
                                setReviewStatus(
                                  m.approvalStatus === 'REVISI'
                                    ? 'REVISI'
                                    : 'DISETUJUI'
                                );
                                setReviewNote(m.approvalNote || '');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Verifikasi
                            </button>
                          )}
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(m)}
                                aria-label={`Edit ${m.title}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(m)}
                                aria-label={`Hapus ${m.title}`}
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
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit Perangkat Pembelajaran' : 'Buat Perangkat Pembelajaran'}
        maxWidthClass="max-w-2xl"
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
              <span>Simpan Perangkat</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Jenis Dokumen</label>
            <select
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as LearningMaterialType })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Guru Penyusun</label>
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
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Judul Perangkat Pembelajaran *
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
            <label className="block font-bold text-slate-700 mb-1">
              Mata Pelajaran *
            </label>
            <input
              type="text"
              required
              value={form.subjectName}
              onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
              placeholder="Matematika, Bahasa Indonesia, IPAS..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Fase / Kelas</label>
            <input
              type="text"
              value={form.phaseOrClass}
              onChange={(e) => setForm({ ...form, phaseOrClass: e.target.value })}
              placeholder="Fase A / Kelas II"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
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
            <label className="block font-bold text-slate-700 mb-1">Alokasi Waktu (JP)</label>
            <input
              type="number"
              min={0}
              value={form.allocationHours}
              onChange={(e) =>
                setForm({ ...form, allocationHours: Number(e.target.value || 0) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Status Pengajuan</label>
            <select
              value={form.approvalStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  approvalStatus: e.target.value as LearningMaterialStatus,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="DRAFT">Draft</option>
              <option value="DIAJUKAN">Ajukan ke Kepala Sekolah</option>
              {canApprove && <option value="DISETUJUI">Disetujui</option>}
              {canApprove && <option value="REVISI">Perlu Revisi</option>}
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
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Tujuan Pembelajaran / Capaian
            </label>
            <textarea
              rows={2}
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">
              Ringkasan & Langkah Kegiatan / Asesmen
            </label>
            <textarea
              rows={3}
              value={form.contentOutline}
              onChange={(e) => setForm({ ...form, contentOutline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      {/* Approval Modal */}
      <ModalShell
        isOpen={Boolean(reviewTarget)}
        onClose={() => !reviewing && setReviewTarget(null)}
        title="Verifikasi Kepala Sekolah"
        subtitle={reviewTarget?.title}
        maxWidthClass="max-w-md"
        onSubmit={handleSubmitReview}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={reviewing}
              onClick={() => setReviewTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={reviewing}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {reviewing ? 'Menyimpan...' : 'Simpan Keputusan'}
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Keputusan</label>
            <select
              value={reviewStatus}
              onChange={(e) =>
                setReviewStatus(e.target.value as LearningMaterialStatus)
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              <option value="DISETUJUI">Setujui Perangkat Ajar</option>
              <option value="REVISI">Kembalikan untuk Revisi</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Catatan Supervisi / Revisi
            </label>
            <textarea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Perangkat Pembelajaran"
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
          Hapus perangkat <span className="font-bold">{deleteTarget?.title}</span>?
        </p>
      </ModalShell>
    </div>
  );
};
