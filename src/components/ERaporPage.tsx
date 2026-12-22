import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_LEGER_CONFIG,
  type LegerConfig,
  type RaporPromotionStatus,
  type RaporSubjectScore,
  type StudentRaporLiveRow,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import { fetchLegerConfig, fetchRaporList, saveStudentRapor } from '../lib/academicApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { ModalShell } from './ModalShell';
import { SubmenuTabs } from './SubmenuTabs';

interface ERaporPageProps {
  onBack: () => void;
  canEdit?: boolean;
  onOpenImportLeger?: () => void;
}

const DEFAULT_SUBJECTS = [
  'Pendidikan Agama & Budi Pekerti',
  'Pendidikan Pancasila',
  'Bahasa Indonesia',
  'Matematika',
  'IPAS',
  'PJOK',
  'Seni Budaya',
  'Bahasa Inggris',
];

const PROMOTION_LABELS: Record<RaporPromotionStatus, string> = {
  BELUM_DITETAPKAN: 'Belum Ditetapkan',
  NAIK_KELAS: 'Naik Kelas',
  TINGGAL_KELAS: 'Tinggal Kelas',
  LULUS: 'Lulus',
};

function computePredicate(score: number | null): string {
  if (score === null || Number.isNaN(score)) return '';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

function createSubjectRow(subjectName: string): RaporSubjectScore {
  return {
    subjectName,
    teacherId: '',
    formativeScore: null,
    summativeScore: null,
    finalScore: null,
    predicate: '',
    competencyDesc: '',
  };
}

export const ERaporPage: React.FC<ERaporPageProps> = ({
  onBack,
  canEdit = true,
  onOpenImportLeger,
}) => {
  const [viewMode, setViewMode] = useState<'daftar' | 'leger'>('daftar');
  const [legerConfig, setLegerConfig] = useState<LegerConfig>(DEFAULT_LEGER_CONFIG);
  const [rows, setRows] = useState<StudentRaporLiveRow[]>([]);
  const [rombels, setRombels] = useState<string[]>([]);
  const [selectedRombel, setSelectedRombel] = useState('');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingRow, setEditingRow] = useState<StudentRaporLiveRow | null>(null);
  const [subjectsDraft, setSubjectsDraft] = useState<RaporSubjectScore[]>([]);
  const [kokurikulerNote, setKokurikulerNote] = useState('');
  const [homeroomNote, setHomeroomNote] = useState('');
  const [promotionStatus, setPromotionStatus] =
    useState<RaporPromotionStatus>('BELUM_DITETAPKAN');
  const [saving, setSaving] = useState(false);

  const [previewRow, setPreviewRow] = useState<StudentRaporLiveRow | null>(null);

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
    fetchLegerConfig()
      .then((cfg) => setLegerConfig(cfg))
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRaporList({
        academicYear: academicYear.trim() || undefined,
        semester,
        rombel: selectedRombel || undefined,
      });
      setRows(res.rows);
      setRombels(res.rombels);
      if (!selectedRombel && res.selectedRombel) {
        setSelectedRombel(res.selectedRombel);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data e-Rapor siswa.'
      );
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, selectedRombel]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        if (!editingRow && !saving) {
          void loadData();
        }
      },
      { refreshOnFocus: false, refreshOnVisible: false }
    );
  }, [loadData, editingRow, saving]);

  const openEditModal = (row: StudentRaporLiveRow) => {
    setEditingRow(row);
    const existingSubjects = row.rapor?.subjects;
    setSubjectsDraft(
      existingSubjects && existingSubjects.length > 0
        ? existingSubjects.map((s) => ({ ...s }))
        : DEFAULT_SUBJECTS.map(createSubjectRow)
    );
    setKokurikulerNote(row.rapor?.kokurikulerNote || '');
    setHomeroomNote(row.rapor?.homeroomNote || '');
    setPromotionStatus(row.rapor?.promotionStatus || 'BELUM_DITETAPKAN');
  };

  const updateSubjectScore = (
    idx: number,
    field: 'formativeScore' | 'summativeScore' | 'subjectName' | 'competencyDesc',
    val: string
  ) => {
    setSubjectsDraft((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'subjectName' || field === 'competencyDesc') {
          return { ...item, [field]: val };
        }
        const parsed = val.trim() === '' ? null : Math.min(100, Math.max(0, Number(val)));
        const nextFormative = field === 'formativeScore' ? parsed : item.formativeScore;
        const nextSummative = field === 'summativeScore' ? parsed : item.summativeScore;
        const values = [nextFormative, nextSummative].filter(
          (v): v is number => v !== null && !Number.isNaN(v)
        );
        const finalScore =
          values.length > 0
            ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
            : null;
        return {
          ...item,
          formativeScore: nextFormative,
          summativeScore: nextSummative,
          finalScore,
          predicate: computePredicate(finalScore),
        };
      })
    );
  };

  const handleSaveRapor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveStudentRapor(editingRow.studentId, {
        academicYear,
        semester,
        rombel: editingRow.rombel,
        subjects: subjectsDraft.filter((s) => s.subjectName.trim()),
        kokurikulerNote,
        homeroomNote,
        promotionStatus,
      });
      setNotice(`Nilai e-Rapor untuk ${editingRow.studentName} berhasil disimpan.`);
      setEditingRow(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan penilaian e-Rapor.'
      );
    } finally {
      setSaving(false);
    }
  };

  const enabledLegerSubjects = legerConfig.subjects.filter((s) => s.enabled);
  const enabledLegerEkskuls = (() => {
    const map = new Map<string, { key: string; label: string; enabled: boolean }>();
    for (const e of legerConfig.extracurriculars.filter((item) => item.enabled)) {
      map.set(e.key.toUpperCase(), e);
    }
    for (const r of rows) {
      for (const ex of r.rapor?.extracurricularScores || []) {
        if (!ex.predicate || !String(ex.predicate).trim()) continue;
        const k = (ex.key || ex.name || '').trim().toUpperCase();
        if (!k || map.has(k)) continue;
        const existsByLabel = Array.from(map.values()).some(
          (item) => item.label.trim().toLowerCase() === (ex.name || ex.key || '').trim().toLowerCase()
        );
        if (!existsByLabel) {
          map.set(k, {
            key: ex.key || k,
            label: ex.name || ex.key || k,
            enabled: true,
          });
        }
      }
    }
    return Array.from(map.values());
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] px-4 py-3.5 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#1B3429] hover:bg-[#EAF1E8] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-[#1B3429] truncate">
              e-Rapor & Leger Nilai Siswa
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {viewMode === 'leger' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#1B3429] hover:bg-[#EAF1E8] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Leger</span>
            </button>
          )}
          {onOpenImportLeger && (
            <button
              type="button"
              onClick={onOpenImportLeger}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Import Leger Excel</span>
            </button>
          )}
        </div>
      </div>

      <SubmenuTabs<'daftar' | 'leger'>
        ariaLabel="Tampilan e-Rapor"
        activeId={viewMode}
        onChange={setViewMode}
        items={[
          {
            id: 'daftar',
            label: 'Daftar Rapor Siswa',
            count: rows.length,
            icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
          },
          {
            id: 'leger',
            label: 'Tampilan Leger Nilai',
            icon: <Table2 className="w-3.5 h-3.5" />,
          },
        ]}
      />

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

      {/* Selectors */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs print:hidden">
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
            {rombels.length === 0 && <option value="">-- Belum ada rombel --</option>}
            {rombels.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Students Table / Leger View */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat data penilaian e-Rapor...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada siswa pada rombel ini
            </p>
            <p className="text-xs text-slate-500">
              Pilih rombel yang memiliki siswa aktif untuk mengisi nilai rapor.
            </p>
          </div>
        ) : viewMode === 'leger' ? (
          <div className="p-3 sm:p-4 space-y-3">
            <div className="text-xs space-y-0.5 text-slate-800">
              <div className="font-extrabold text-sm uppercase">
                LEGER NILAI RAPOR SISWA TAHUN PELAJARAN {academicYear} {semester.toUpperCase()}
              </div>
              <div>
                SEKOLAH : <span className="font-bold">{schoolName || 'SD NEGERI'}</span>
              </div>
              <div>
                Kelas : <span className="font-bold">{selectedRombel || '-'}</span>
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#3B6EB5] text-white font-bold text-center">
                    <th rowSpan={2} className="border border-slate-400/70 px-1.5 py-2 w-9">
                      NO
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-400/70 px-2.5 py-2 min-w-[190px] text-left"
                    >
                      NAMA SISWA
                    </th>
                    <th rowSpan={2} className="border border-slate-400/70 px-2 py-2 min-w-[96px]">
                      NISN
                    </th>
                    <th rowSpan={2} className="border border-slate-400/70 px-2 py-2 min-w-[88px]">
                      NIS
                    </th>
                    <th
                      colSpan={enabledLegerSubjects.length}
                      className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]"
                    >
                      MATA PELAJARAN
                    </th>
                    <th colSpan={3} className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]">
                      Ketidakhadiran
                    </th>
                    <th
                      colSpan={enabledLegerEkskuls.length}
                      className="border border-slate-400/70 px-2 py-1.5 bg-[#2F5597]"
                    >
                      Ekstra Kurikuler
                    </th>
                  </tr>
                  <tr className="bg-[#4F81BD] text-white font-bold text-center">
                    {enabledLegerSubjects.map((s) => (
                      <th
                        key={s.key}
                        title={s.label}
                        className="border border-slate-400/70 px-1.5 py-1.5 min-w-[48px]"
                      >
                        {s.code}
                      </th>
                    ))}
                    <th className="border border-slate-400/70 px-1 py-1.5 min-w-[40px]">Sakit</th>
                    <th className="border border-slate-400/70 px-1 py-1.5 min-w-[40px]">Izin</th>
                    <th className="border border-slate-400/70 px-1 py-1.5 min-w-[40px]">Alpa</th>
                    {enabledLegerEkskuls.map((e) => (
                      <th key={e.key} className="border border-slate-400/70 px-1.5 py-1.5 min-w-[60px]">
                        {e.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const snap = r.rapor?.attendanceSnapshot;
                    const sakit = snap?.sakit ?? r.attendanceSummary.sakit;
                    const izin = snap?.izin ?? r.attendanceSummary.izin;
                    const alpa = snap?.alpa ?? r.attendanceSummary.alpa;
                    return (
                      <tr key={r.studentId} className="hover:bg-slate-50">
                        <td className="border border-slate-300 px-1.5 py-1.5 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-900">
                          {r.studentName}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1.5 text-center font-mono tabular-nums">
                          {r.nisn || ''}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1.5 text-center font-mono tabular-nums">
                          {r.nipd || ''}
                        </td>
                        {enabledLegerSubjects.map((subj) => {
                          const subjKeyUp = subj.key.toUpperCase();
                          const found = (r.rapor?.subjects || []).find((x) => {
                            const xKey = (x.subjectKey || '').toUpperCase();
                            if (xKey) {
                              if (xKey === subjKeyUp) return true;
                              if (subjKeyUp === 'PJODK' && xKey === 'PJOK') return true;
                              return false;
                            }
                            return (
                              x.subjectName.trim().toLowerCase() ===
                              subj.label.trim().toLowerCase()
                            );
                          });
                          return (
                            <td
                              key={subj.key}
                              className="border border-slate-300 px-1.5 py-1.5 text-center tabular-nums"
                            >
                              {found?.finalScore ?? ''}
                            </td>
                          );
                        })}
                        <td className="border border-slate-300 px-1 py-1.5 text-center tabular-nums">
                          {sakit}
                        </td>
                        <td className="border border-slate-300 px-1 py-1.5 text-center tabular-nums">
                          {izin}
                        </td>
                        <td className="border border-slate-300 px-1 py-1.5 text-center tabular-nums">
                          {alpa}
                        </td>
                        {enabledLegerEkskuls.map((eks) => {
                          const found = (r.rapor?.extracurricularScores || []).find(
                            (x) =>
                              (x.key && x.key.toUpperCase() === eks.key.toUpperCase()) ||
                              x.name.trim().toLowerCase() === eks.label.trim().toLowerCase()
                          );
                          return (
                            <td
                              key={eks.key}
                              className="border border-slate-300 px-1.5 py-1.5 text-center font-bold"
                            >
                              {found?.predicate || ''}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">Nama Siswa</th>
                  <th className="py-2.5 px-3">Kehadiran (H/S/I/A)</th>
                  <th className="py-2.5 px-3">Ekstrakurikuler</th>
                  <th className="py-2.5 px-3 text-right">Rata-rata</th>
                  <th className="py-2.5 px-3">Keputusan</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((r, idx) => {
                  const scored = (r.rapor?.subjects || []).filter(
                    (s) => s.finalScore !== null
                  );
                  const avg =
                    scored.length > 0
                      ? (
                          scored.reduce((a, b) => a + (b.finalScore || 0), 0) /
                          scored.length
                        ).toFixed(1)
                      : '-';
                  return (
                    <tr key={r.studentId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-[#17325C]">
                          {r.studentName} ({r.jk})
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          NISN {r.nisn || '-'} · NIPD {r.nipd || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-700 whitespace-nowrap">
                        {r.rapor?.attendanceSnapshot
                          ? `S ${r.rapor.attendanceSnapshot.sakit ?? 0} · I ${r.rapor.attendanceSnapshot.izin ?? 0} · A ${r.rapor.attendanceSnapshot.alpa ?? 0} (Leger)`
                          : `H ${r.attendanceSummary.hadir} · S ${r.attendanceSummary.sakit} · I ${r.attendanceSummary.izin} · A ${r.attendanceSummary.alpa}`}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {r.rapor?.extracurricularScores &&
                        r.rapor.extracurricularScores.length > 0
                          ? r.rapor.extracurricularScores
                              .map((e) => `${e.name} (${e.predicate})`)
                              .join(', ')
                          : r.extracurriculars.length > 0
                            ? r.extracurriculars
                                .map((e) => `${e.name} (${e.presentCount}x)`)
                                .join(', ')
                            : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-[#17325C]">
                        {avg}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {PROMOTION_LABELS[r.rapor?.promotionStatus || 'BELUM_DITETAPKAN']}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewRow(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Pratinjau</span>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D63D8] text-white text-[11px] font-bold hover:bg-[#1751B5] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Input Nilai</span>
                            </button>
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

      {/* Input Nilai Modal */}
      <ModalShell
        isOpen={Boolean(editingRow)}
        onClose={() => !saving && setEditingRow(null)}
        title="Input Nilai & Catatan e-Rapor"
        subtitle={
          editingRow
            ? `${editingRow.studentName} · Rombel ${editingRow.rombel} · Semester ${semester}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        onSubmit={handleSaveRapor}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditingRow(null)}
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
              <span>Simpan Rapor</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#17325C]">
              Daftar Nilai Mata Pelajaran
            </span>
            <button
              type="button"
              onClick={() =>
                setSubjectsDraft((prev) => [...prev, createSubjectRow('')])
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 font-bold text-[#1D63D8] hover:bg-blue-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Mapel</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2 px-2.5">Mata Pelajaran</th>
                  <th className="py-2 px-2 w-20 text-center">Formatif</th>
                  <th className="py-2 px-2 w-20 text-center">Sumatif</th>
                  <th className="py-2 px-2 w-16 text-center">Akhir</th>
                  <th className="py-2 px-2">Deskripsi Kompetensi</th>
                  <th className="py-2 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjectsDraft.map((subj, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <input
                        type="text"
                        value={subj.subjectName}
                        onChange={(e) =>
                          updateSubjectScore(idx, 'subjectName', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={subj.formativeScore ?? ''}
                        onChange={(e) =>
                          updateSubjectScore(idx, 'formativeScore', e.target.value)
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-center tabular-nums"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={subj.summativeScore ?? ''}
                        onChange={(e) =>
                          updateSubjectScore(idx, 'summativeScore', e.target.value)
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-center tabular-nums"
                      />
                    </td>
                    <td className="p-2 text-center font-extrabold text-[#17325C] tabular-nums">
                      {subj.finalScore ?? '-'} {subj.predicate ? `(${subj.predicate})` : ''}
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={subj.competencyDesc}
                        onChange={(e) =>
                          updateSubjectScore(idx, 'competencyDesc', e.target.value)
                        }
                        placeholder="Capaian kompetensi..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setSubjectsDraft((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Catatan Kokurikuler / P5
              </label>
              <textarea
                rows={2}
                value={kokurikulerNote}
                onChange={(e) => setKokurikulerNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Catatan Wali Kelas
              </label>
              <textarea
                rows={2}
                value={homeroomNote}
                onChange={(e) => setHomeroomNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Keputusan Kenaikan / Kelulusan
              </label>
              <select
                value={promotionStatus}
                onChange={(e) =>
                  setPromotionStatus(e.target.value as RaporPromotionStatus)
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              >
                {Object.entries(PROMOTION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </ModalShell>

      {/* Printable Preview Modal */}
      <ModalShell
        isOpen={Boolean(previewRow)}
        onClose={() => setPreviewRow(null)}
        title="Pratinjau Lembar e-Rapor"
        subtitle={
          previewRow
            ? `${previewRow.studentName} · ${previewRow.rombel}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex items-center justify-end gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setPreviewRow(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        }
      >
        {previewRow && (
          <div className="space-y-4 text-xs text-slate-800">
            <div className="text-center border-b border-slate-300 pb-3">
              <div className="text-sm font-extrabold uppercase">
                LAPORAN HASIL BELAJAR PESERTA DIDIK
              </div>
              <div className="font-bold">
                {schoolName || 'SEKOLAH DASAR NEGERI'} · TAHUN PELAJARAN{' '}
                {academicYear}
              </div>
              <div>Semester {semester}</div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                Nama Siswa: <span className="font-bold">{previewRow.studentName}</span>
              </div>
              <div>
                Rombel: <span className="font-bold">{previewRow.rombel}</span>
              </div>
              <div className="tabular-nums">
                NISN / NIPD: {previewRow.nisn || '-'} / {previewRow.nipd || '-'}
              </div>
              <div>
                Keputusan:{' '}
                <span className="font-bold">
                  {PROMOTION_LABELS[previewRow.rapor?.promotionStatus || 'BELUM_DITETAPKAN']}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border-b border-r border-slate-300 py-1.5 px-2">No</th>
                    <th className="border-b border-r border-slate-300 py-1.5 px-2 text-left">
                      Mata Pelajaran
                    </th>
                    <th className="border-b border-r border-slate-300 py-1.5 px-2">Nilai</th>
                    <th className="border-b border-r border-slate-300 py-1.5 px-2">Predikat</th>
                    <th className="border-b border-slate-300 py-1.5 px-2 text-left">
                      Capaian Kompetensi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(previewRow.rapor?.subjects || []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-3 text-center text-slate-500"
                      >
                        Belum ada nilai mata pelajaran diinput.
                      </td>
                    </tr>
                  ) : (
                    (previewRow.rapor?.subjects || []).map((s, i) => (
                      <tr key={i} className="border-t border-slate-200">
                        <td className="border-r border-slate-300 py-1.5 px-2 text-center tabular-nums">
                          {i + 1}
                        </td>
                        <td className="border-r border-slate-300 py-1.5 px-2 font-semibold">
                          {s.subjectName}
                        </td>
                        <td className="border-r border-slate-300 py-1.5 px-2 text-center font-bold tabular-nums">
                          {s.finalScore ?? '-'}
                        </td>
                        <td className="border-r border-slate-300 py-1.5 px-2 text-center font-bold">
                          {s.predicate || '-'}
                        </td>
                        <td className="py-1.5 px-2">
                          {s.competencyDesc || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-300 rounded-lg p-2.5">
                <div className="font-bold mb-1">
                  Ketidakhadiran{' '}
                  {previewRow.rapor?.attendanceSnapshot
                    ? '(Data Leger Rapor)'
                    : '(Otomatis dari Absensi)'}
                </div>
                <div className="tabular-nums">
                  Sakit:{' '}
                  {previewRow.rapor?.attendanceSnapshot?.sakit ??
                    previewRow.attendanceSummary.sakit}{' '}
                  hari · Izin:{' '}
                  {previewRow.rapor?.attendanceSnapshot?.izin ??
                    previewRow.attendanceSummary.izin}{' '}
                  hari · Tanpa Keterangan:{' '}
                  {previewRow.rapor?.attendanceSnapshot?.alpa ??
                    previewRow.attendanceSummary.alpa}{' '}
                  hari
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-2.5">
                <div className="font-bold mb-1">Keikutsertaan Ekstrakurikuler</div>
                <div>
                  {previewRow.rapor?.extracurricularScores &&
                  previewRow.rapor.extracurricularScores.length > 0
                    ? previewRow.rapor.extracurricularScores
                        .map((e) => `${e.name} (${e.predicate})`)
                        .join(', ')
                    : previewRow.extracurriculars.length > 0
                      ? previewRow.extracurriculars
                          .map((e) => `${e.name} (${e.presentCount} hadir)`)
                          .join(', ')
                      : 'Belum mengikuti ekstrakurikuler.'}
                </div>
              </div>
            </div>

            {previewRow.rapor?.homeroomNote && (
              <div className="border border-slate-300 rounded-lg p-2.5">
                <div className="font-bold mb-0.5">Catatan Wali Kelas</div>
                <div>{previewRow.rapor.homeroomNote}</div>
              </div>
            )}
          </div>
        )}
      </ModalShell>
    </div>
  );
};
