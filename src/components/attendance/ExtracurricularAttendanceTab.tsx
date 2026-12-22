import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DownloadCloud,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AttendanceStudentEntry,
  EkskulFromLegerPreviewResponse,
  ExtracurricularActivity,
  ExtracurricularOverviewResponse,
  MonthlyAttendanceResponse,
  MonthlySchoolDaysMode,
} from '../../types/attendance';
import {
  createExtracurricular,
  deleteExtracurricular,
  downloadExtracurricularMonthlyExcel,
  getExtracurricularMonthlyAttendance,
  getExtracurricularOverview,
  previewExtracurricularsFromLeger,
  saveExtracurricularMonthlyAttendance,
  syncExtracurricularsFromLeger,
  updateExtracurricular,
} from '../../lib/attendanceApi';
import { ModalShell } from '../ModalShell';
import { DapodikAttendanceGrid } from './DapodikAttendanceGrid';

interface ExtracurricularAttendanceTabProps {
  month: string;
  onMonthChange: (nextMonth: string) => void;
  schoolDaysMode: MonthlySchoolDaysMode;
  onSchoolDaysModeChange: (nextMode: MonthlySchoolDaysMode) => void;
}

export const ExtracurricularAttendanceTab: React.FC<
  ExtracurricularAttendanceTabProps
> = ({
  month,
  onMonthChange,
  schoolDaysMode,
  onSchoolDaysModeChange,
}) => {
  const [overview, setOverview] = useState<ExtracurricularOverviewResponse | null>(
    null
  );
  const [selectedEkskulId, setSelectedEkskulId] = useState('');
  const [attendanceData, setAttendanceData] =
    useState<MonthlyAttendanceResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Master CRUD modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] =
    useState<ExtracurricularActivity | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formSchedule, setFormSchedule] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPembinaTeacherId, setFormPembinaTeacherId] = useState<string>('');
  const [formPembinaName, setFormPembinaName] = useState('');
  const [formPembinaNip, setFormPembinaNip] = useState('');
  const [formMemberIds, setFormMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRombelFilter, setMemberRombelFilter] = useState('');
  const [savingMaster, setSavingMaster] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<ExtracurricularActivity | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Pull from Leger state
  const [legerModalOpen, setLegerModalOpen] = useState(false);
  const [legerLoading, setLegerLoading] = useState(false);
  const [legerSyncing, setLegerSyncing] = useState(false);
  const [legerError, setLegerError] = useState<string | null>(null);
  const [legerPreview, setLegerPreview] =
    useState<EkskulFromLegerPreviewResponse | null>(null);
  const [legerYear, setLegerYear] = useState('');
  const [legerSemester, setLegerSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [legerMode, setLegerMode] = useState<'MERGE' | 'REPLACE'>('MERGE');
  const [legerSelectedKeys, setLegerSelectedKeys] = useState<string[]>([]);
  const [legerExpandedKey, setLegerExpandedKey] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setErrorMsg(null);
    try {
      const res = await getExtracurricularOverview();
      setOverview(res);
      setSelectedEkskulId((prev) => {
        if (prev && res.activities.some((a) => a.id === prev)) return prev;
        return res.activities[0]?.id || '';
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data ekstrakurikuler.'
      );
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadSheet = useCallback(async () => {
    if (!selectedEkskulId) {
      setAttendanceData(null);
      return;
    }
    setLoadingSheet(true);
    setErrorMsg(null);
    try {
      const res = await getExtracurricularMonthlyAttendance({
        ekskulId: selectedEkskulId,
        month,
        schoolDays: schoolDaysMode,
      });
      setAttendanceData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar hadir ekskul.'
      );
    } finally {
      setLoadingSheet(false);
    }
  }, [selectedEkskulId, month, schoolDaysMode]);

  useEffect(() => {
    void loadSheet();
  }, [loadSheet]);

  const selectedActivity = useMemo(
    () =>
      overview?.activities.find((a) => a.id === selectedEkskulId) || null,
    [overview, selectedEkskulId]
  );

  const availableRombelsForMemberPicker = useMemo(() => {
    const set = new Set<string>();
    for (const st of overview?.students || []) {
      if (st.rombelSaatIni?.trim()) set.add(st.rombelSaatIni.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [overview]);

  const filteredMemberCandidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (overview?.students || []).filter((st) => {
      if (memberRombelFilter && st.rombelSaatIni !== memberRombelFilter) {
        return false;
      }
      if (!q) return true;
      return (
        st.nama.toLowerCase().includes(q) ||
        st.nisn.toLowerCase().includes(q) ||
        st.nipd.toLowerCase().includes(q) ||
        st.rombelSaatIni.toLowerCase().includes(q)
      );
    });
  }, [overview, memberSearch, memberRombelFilter]);

  const openCreateModal = () => {
    setEditingActivity(null);
    setFormName('');
    setFormCategory('Ekstrakurikuler');
    setFormSchedule('');
    setFormLocation('');
    setFormDescription('');
    setFormPembinaTeacherId('');
    setFormPembinaName('');
    setFormPembinaNip('');
    setFormMemberIds([]);
    setMemberSearch('');
    setMemberRombelFilter('');
    setModalOpen(true);
  };

  const openEditModal = (act: ExtracurricularActivity) => {
    setEditingActivity(act);
    setFormName(act.name);
    setFormCategory(act.category || 'Ekstrakurikuler');
    setFormSchedule(act.schedule || '');
    setFormLocation(act.location || '');
    setFormDescription(act.description || '');
    setFormPembinaTeacherId(act.pembinaTeacherId || '');
    setFormPembinaName(act.pembinaName || '');
    setFormPembinaNip(act.pembinaNip || '');
    setFormMemberIds(act.memberStudentIds || []);
    setMemberSearch('');
    setMemberRombelFilter('');
    setModalOpen(true);
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSavingMaster(true);
    setErrorMsg(null);
    try {
      const payload = {
        name: formName.trim(),
        category: formCategory.trim(),
        schedule: formSchedule.trim(),
        location: formLocation.trim(),
        description: formDescription.trim(),
        pembinaTeacherId: formPembinaTeacherId || null,
        pembinaName: formPembinaName.trim(),
        pembinaNip: formPembinaNip.trim(),
        memberStudentIds: formMemberIds,
        active: true,
      };
      const saved = editingActivity
        ? await updateExtracurricular(editingActivity.id, payload)
        : await createExtracurricular(payload);
      setModalOpen(false);
      await loadOverview();
      setSelectedEkskulId(saved.id);
      await loadSheet();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan ekstrakurikuler.'
      );
    } finally {
      setSavingMaster(false);
    }
  };

  const handleDeleteMaster = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteExtracurricular(deleteTarget.id);
      setDeleteTarget(null);
      await loadOverview();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus ekstrakurikuler.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const fetchLegerPreview = useCallback(
    async (opts?: { academicYear?: string; semester?: 'Ganjil' | 'Genap' }) => {
      setLegerLoading(true);
      setLegerError(null);
      try {
        const res = await previewExtracurricularsFromLeger(opts);
        setLegerPreview(res);
        setLegerYear(res.academicYear);
        setLegerSemester(res.semester);
        setLegerSelectedKeys(res.items.map((it) => it.key));
        setLegerExpandedKey(null);
      } catch (err) {
        setLegerError(
          err instanceof Error
            ? err.message
            : 'Gagal membaca data ekstrakurikuler dari leger.'
        );
      } finally {
        setLegerLoading(false);
      }
    },
    []
  );

  const openPullFromLegerModal = () => {
    setSuccessMsg(null);
    setLegerError(null);
    setLegerMode('MERGE');
    setLegerModalOpen(true);
    void fetchLegerPreview();
  };

  const handleConfirmPullFromLeger = async () => {
    if (!legerPreview || legerSelectedKeys.length === 0) return;
    setLegerSyncing(true);
    setLegerError(null);
    try {
      const res = await syncExtracurricularsFromLeger({
        academicYear: legerYear || legerPreview.academicYear,
        semester: legerSemester,
        selectedKeys: legerSelectedKeys,
        mode: legerMode,
      });
      setLegerModalOpen(false);
      const summaryParts: string[] = [];
      if (res.createdCount > 0) summaryParts.push(`${res.createdCount} ekskul baru dibuat`);
      if (res.updatedCount > 0) summaryParts.push(`${res.updatedCount} ekskul diperbarui`);
      setSuccessMsg(
        `Berhasil menarik data ekstrakurikuler dari Leger ${legerYear || legerPreview.academicYear} ${legerSemester}: ${summaryParts.join(', ')} (${res.totalMembersSynced} total peserta).`
      );
      await loadOverview();
      await loadSheet();
    } catch (err) {
      setLegerError(
        err instanceof Error
          ? err.message
          : 'Gagal menarik data ekstrakurikuler dari leger.'
      );
    } finally {
      setLegerSyncing(false);
    }
  };

  if (loadingOverview && !overview) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
        <span className="text-sm font-medium">Memuat data ekstrakurikuler...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold text-xs cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Activity Management Header Bar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#17325C]">
              Daftar Kegiatan Ekstrakurikuler ({overview?.activities.length || 0})
            </h2>
            <p className="text-xs text-slate-500">
              {overview?.canManageMaster
                ? 'Kelola kegiatan, Pembina dari Data Guru, serta anggota peserta lintas kelas.'
                : 'Menampilkan kegiatan ekstrakurikuler yang Anda bina.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview?.canManageMaster && (
            <>
              {selectedActivity && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedActivity)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Kegiatan &amp; Peserta
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedActivity)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={openPullFromLegerModal}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#1D63D8]/30 bg-blue-50 hover:bg-blue-100 px-3.5 py-1.5 text-xs font-bold text-[#1D63D8] cursor-pointer"
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                Tarik dari Leger
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Ekstrakurikuler
              </button>
            </>
          )}
        </div>
      </div>

      {/* Empty State when no extracurriculars registered */}
      {overview && overview.activities.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center space-y-3">
          <Users className="w-9 h-9 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#17325C]">
              {overview.canManageMaster
                ? 'Belum ada data kegiatan ekstrakurikuler'
                : 'Anda belum ditugaskan sebagai Pembina ekstrakurikuler'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {overview.canManageMaster
                ? 'Tambahkan kegiatan ekstrakurikuler (misal: Badminton, Degung, Futsal, Hadroh, atau Marching Band) dan pilih pesertanya dari Data Siswa.'
                : 'Hubungi Operator sekolah untuk memetakan nama Anda sebagai Pembina pada kegiatan ekstrakurikuler.'}
            </p>
          </div>
          {overview.canManageMaster && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={openPullFromLegerModal}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#1D63D8]/30 bg-blue-50 hover:bg-blue-100 px-4 py-2 text-xs font-bold text-[#1D63D8] cursor-pointer"
              >
                <DownloadCloud className="w-4 h-4" />
                Tarik dari Leger Nilai
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Ekstrakurikuler Pertama
              </button>
            </div>
          )}
        </div>
      ) : (
        <DapodikAttendanceGrid
          mode="EXTRACURRICULAR"
          data={attendanceData}
          loading={loadingSheet}
          errorMsg={errorMsg}
          month={month}
          onMonthChange={onMonthChange}
          schoolDaysMode={schoolDaysMode}
          onSchoolDaysModeChange={onSchoolDaysModeChange}
          selectedTargetId={selectedEkskulId}
          onTargetChange={setSelectedEkskulId}
          targetOptions={(overview?.activities || []).map((a) => ({
            id: a.id,
            label: `${a.name} (${a.memberStudentIds.length} peserta)`,
          }))}
          canManageAllTargets={Boolean(overview?.canManageMaster)}
          onSaveChanges={async (
            changes: Array<{
              date: string;
              entries: Record<string, AttendanceStudentEntry>;
            }>
          ) => {
            if (!selectedEkskulId) return;
            await saveExtracurricularMonthlyAttendance({
              ekskulId: selectedEkskulId,
              changes,
            });
          }}
          onRefresh={loadSheet}
          onDownloadExcel={async () => {
            if (!selectedEkskulId) {
              throw new Error('Pilih kegiatan ekstrakurikuler terlebih dahulu.');
            }
            await downloadExtracurricularMonthlyExcel({
              ekskulId: selectedEkskulId,
              ekskulName: selectedActivity?.name,
              month,
              schoolDays: schoolDaysMode,
              includeRecap: true,
            });
          }}
        />
      )}

      {/* Create / Edit Extracurricular Modal */}
      <ModalShell
        isOpen={modalOpen}
        onClose={() => !savingMaster && setModalOpen(false)}
        title={
          editingActivity
            ? `Edit Ekstrakurikuler: ${editingActivity.name}`
            : 'Tambah Ekstrakurikuler Baru'
        }
        subtitle="Pembina diambil dari Data Guru dan peserta diambil dari Data Siswa."
        titleId="ekskul-crud-modal"
        maxWidthClass="max-w-2xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={savingMaster}
              onClick={() => setModalOpen(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="ekskul-crud-form"
              disabled={savingMaster}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {savingMaster && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingActivity ? 'Simpan Perubahan' : 'Simpan Ekstrakurikuler'}
            </button>
          </div>
        }
      >
        <form id="ekskul-crud-form" onSubmit={handleSaveMaster} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Ekstrakurikuler <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Contoh: Badminton, Futsal, Hadroh, Degung"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori
              </label>
              <input
                type="text"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder="Olahraga / Seni / Keagamaan"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pembina (dari Data Guru)
              </label>
              <select
                value={formPembinaTeacherId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFormPembinaTeacherId(id);
                  const found = overview?.teachers.find((t) => t.id === id);
                  if (found) {
                    setFormPembinaName(found.nama);
                    setFormPembinaNip(found.nip || '');
                  }
                }}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">-- Pilih Guru Pembina / Isi Manual --</option>
                {(overview?.teachers || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama} {t.nip ? `(NIP. ${t.nip})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Pembina
              </label>
              <input
                type="text"
                value={formPembinaName}
                onChange={(e) => setFormPembinaName(e.target.value)}
                placeholder="Nama lengkap Pembina"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jadwal Latihan
              </label>
              <input
                type="text"
                value={formSchedule}
                onChange={(e) => setFormSchedule(e.target.value)}
                placeholder="Misal: Sabtu, 08:00–10:00"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tempat / Lokasi
              </label>
              <input
                type="text"
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder="Misal: Lapangan Sekolah"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Member Picker */}
          <div className="rounded-xl border border-slate-200 p-3 space-y-2.5 bg-slate-50/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#17325C]">
                Anggota Peserta ({formMemberIds.length} siswa dipilih)
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const visibleIds = filteredMemberCandidates.map((s) => s.id);
                    setFormMemberIds((prev) =>
                      Array.from(new Set([...prev, ...visibleIds]))
                    );
                  }}
                  className="font-bold text-[#1D63D8] hover:underline cursor-pointer"
                >
                  Pilih Yang Tampil
                </button>
                <button
                  type="button"
                  onClick={() => setFormMemberIds([])}
                  className="font-bold text-slate-500 hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Cari nama / NISN siswa..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs"
                />
              </div>
              <select
                value={memberRombelFilter}
                onChange={(e) => setMemberRombelFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Semua Kelas</option>
                {availableRombelsForMemberPicker.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredMemberCandidates.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-500">
                  Tidak ada siswa yang cocok.
                </p>
              ) : (
                filteredMemberCandidates.map((st) => {
                  const checked = formMemberIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-blue-50/40"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormMemberIds((prev) => [...prev, st.id]);
                            } else {
                              setFormMemberIds((prev) =>
                                prev.filter((id) => id !== st.id)
                              );
                            }
                          }}
                        />
                        <span className="font-semibold text-slate-900 truncate">
                          {st.nama}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                        Kelas {st.rombelSaatIni || '-'}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Kegiatan Ekstrakurikuler"
        subtitle="Seluruh lembar absensi kegiatan ini ikut dihapus."
        titleId="ekskul-delete-modal"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteMaster()}
              className="min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus Permanen'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700">
          Yakin ingin menghapus ekstrakurikuler{' '}
          <strong>{deleteTarget?.name}</strong>?
        </p>
      </ModalShell>

      {/* Pull Extracurriculars from Leger Modal */}
      <ModalShell
        isOpen={legerModalOpen}
        onClose={() => !legerSyncing && setLegerModalOpen(false)}
        title="Tarik Data Ekstrakurikuler dari Leger"
        subtitle="Ambil nama kegiatan dan daftar peserta otomatis dari data nilai ekstrakurikuler pada Leger Nilai Rapor."
        titleId="ekskul-pull-leger-modal"
        maxWidthClass="max-w-3xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <DownloadCloud className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <span className="text-xs font-semibold text-slate-600">
              {legerSelectedKeys.length} dari {legerPreview?.items.length || 0} ekstrakurikuler dipilih
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={legerSyncing}
                onClick={() => setLegerModalOpen(false)}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  legerSyncing ||
                  legerLoading ||
                  legerSelectedKeys.length === 0 ||
                  !legerPreview ||
                  legerPreview.items.length === 0
                }
                onClick={() => void handleConfirmPullFromLeger()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                {legerSyncing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {legerSyncing ? 'Menarik Data...' : 'Tarik Data Ekskul'}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-3.5">
          {legerError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 font-medium"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{legerError}</span>
            </div>
          )}

          {/* Period & Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Tahun Pelajaran Leger
              </label>
              <select
                value={legerYear}
                disabled={legerLoading || legerSyncing}
                onChange={(e) => {
                  const nextY = e.target.value;
                  setLegerYear(nextY);
                  void fetchLegerPreview({ academicYear: nextY, semester: legerSemester });
                }}
                className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                {(legerPreview?.availableAcademicYears || [legerYear || '2026/2027']).map(
                  (y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Semester Leger
              </label>
              <select
                value={legerSemester}
                disabled={legerLoading || legerSyncing}
                onChange={(e) => {
                  const nextS: 'Ganjil' | 'Genap' =
                    e.target.value === 'Genap' ? 'Genap' : 'Ganjil';
                  setLegerSemester(nextS);
                  void fetchLegerPreview({
                    academicYear: legerYear || legerPreview?.academicYear,
                    semester: nextS,
                  });
                }}
                className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div className="sm:col-span-2 pt-1 border-t border-slate-200/80">
              <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                Cara Pembaruan Peserta (untuk ekskul yang sudah terdaftar)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 cursor-pointer text-xs ${
                    legerMode === 'MERGE'
                      ? 'border-[#1D63D8] bg-blue-50/70 text-[#17325C]'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="leger-sync-mode"
                    checked={legerMode === 'MERGE'}
                    onChange={() => setLegerMode('MERGE')}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="font-bold">Gabungkan Peserta (Disarankan)</p>
                    <p className="text-[11px] text-slate-500">
                      Tambah siswa baru dari leger tanpa menghapus peserta lama &amp; pembina.
                    </p>
                  </div>
                </label>
                <label
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 cursor-pointer text-xs ${
                    legerMode === 'REPLACE'
                      ? 'border-amber-500 bg-amber-50/70 text-amber-950'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="leger-sync-mode"
                    checked={legerMode === 'REPLACE'}
                    onChange={() => setLegerMode('REPLACE')}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="font-bold">Ganti Daftar Peserta</p>
                    <p className="text-[11px] text-slate-500">
                      Samakan persis daftar peserta dengan leger (pembina &amp; jadwal tetap aman).
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Detected Ekskul List */}
          {legerLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#1D63D8]" />
              <span className="text-xs font-medium">
                Membaca data ekstrakurikuler dari Leger...
              </span>
            </div>
          ) : !legerPreview || legerPreview.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center space-y-1">
              <p className="text-sm font-bold text-slate-700">
                Tidak ada data ekstrakurikuler pada periode ini
              </p>
              <p className="text-xs text-slate-500">
                Pastikan Leger Nilai untuk {legerYear || 'tahun pelajaran ini'} Semester{' '}
                {legerSemester} sudah diimpor dan memiliki predikat ekstrakurikuler (SB/B/C/K).
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-bold text-[#17325C]">
                  Ditemukan {legerPreview.items.length} Kegiatan Ekstrakurikuler
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setLegerSelectedKeys(legerPreview.items.map((it) => it.key))
                    }
                    className="font-bold text-[#1D63D8] hover:underline cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegerSelectedKeys([])}
                    className="font-bold text-slate-500 hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden bg-white max-h-[340px] overflow-y-auto">
                {legerPreview.items.map((item) => {
                  const checked = legerSelectedKeys.includes(item.key);
                  const expanded = legerExpandedKey === item.key;
                  const predText = Object.entries(item.predicateCounts)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ');
                  const targetCount = item.existingActivityId
                    ? legerMode === 'REPLACE'
                      ? item.legerStudentCount
                      : item.mergedMemberCount
                    : item.legerStudentCount;

                  return (
                    <div
                      key={item.key}
                      className={`p-3 transition-colors ${checked ? 'bg-blue-50/25' : 'bg-white'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setLegerSelectedKeys((prev) =>
                                  prev.includes(item.key) ? prev : [...prev, item.key]
                                );
                              } else {
                                setLegerSelectedKeys((prev) =>
                                  prev.filter((k) => k !== item.key)
                                );
                              }
                            }}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-extrabold text-[#17325C]">
                                {item.name}
                              </span>
                              {item.existingActivityId ? (
                                <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Sudah ada ({item.existingMemberCount} peserta)
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                  Baru · {item.suggestedCategory}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                              <span>
                                Leger:{' '}
                                <strong className="text-slate-900">
                                  {item.legerStudentCount} siswa aktif
                                </strong>
                              </span>
                              {predText && (
                                <span className="text-[11px] font-semibold text-slate-500">
                                  ({predText})
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                              <span className="font-bold text-[#1D63D8]">
                                Hasil akhir: {targetCount} peserta
                                {item.existingActivityId && legerMode === 'MERGE' && item.newStudentsCount > 0
                                  ? ` (+${item.newStudentsCount} baru)`
                                  : ''}
                                {item.existingActivityId && legerMode === 'REPLACE' && item.removedStudentsCount > 0
                                  ? ` (-${item.removedStudentsCount} diganti)`
                                  : ''}
                              </span>
                              {item.unlinkedCount > 0 && (
                                <span className="text-amber-700 font-semibold">
                                  {item.unlinkedCount} baris belum/tidak cocok Data Siswa (dilewati)
                                </span>
                              )}
                            </div>
                          </div>
                        </label>

                        {item.sampleStudents.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLegerExpandedKey(expanded ? null : item.key)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600 cursor-pointer shrink-0"
                          >
                            {expanded ? 'Tutup' : 'Lihat Contoh'}
                            {expanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>

                      {expanded && (
                        <div className="mt-2.5 ml-6 rounded-lg border border-slate-200 bg-slate-50/80 p-2">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                            Contoh Peserta Terdeteksi (maks. 6 nama)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                            {item.sampleStudents.map((st) => (
                              <div
                                key={st.id}
                                className="flex items-center justify-between gap-2 rounded bg-white border border-slate-100 px-2 py-1 text-[11px]"
                              >
                                <span className="font-semibold text-slate-800 truncate">
                                  {st.nama}
                                </span>
                                <span className="text-slate-500 shrink-0 font-semibold">
                                  {st.rombel || '-'} ·{' '}
                                  <span className="text-[#1D63D8]">{st.predicate}</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </ModalShell>
    </div>
  );
};
