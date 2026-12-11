import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type {
  RaporPromotionStatus,
  RaporSubjectScore,
  StudentRaporLiveRow,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import { fetchRaporList, saveStudentRapor } from '../lib/academicApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface ERaporPageProps {
  onBack: () => void;
  canEdit?: boolean;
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
}) => {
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

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `rekap-e-rapor-${selectedRombel || 'rombel'}-${semester}.xlsx`,
      sheets: [
        {
          name: 'Rekap e-Rapor',
          title: 'REKAPITULASI PENILAIAN e-RAPOR SISWA',
          subtitle: `${schoolName ? `${schoolName} · ` : ''}Rombel ${selectedRombel} · TA ${academicYear} · Semester ${semester}`,
          headers: [
            'No',
            'NISN / NIPD',
            'Nama Siswa',
            'L/P',
            'Mapel Dinilai',
            'Rata-rata Akhir',
            'Hadir',
            'Sakit',
            'Izin',
            'Alpa',
            'Ekstrakurikuler',
            'Keputusan',
          ],
          rows: rows.map((r, idx) => {
            const scored = (r.rapor?.subjects || []).filter(
              (s) => s.finalScore !== null
            );
            const avg =
              scored.length > 0
                ? (
                    scored.reduce((acc, s) => acc + (s.finalScore || 0), 0) /
                    scored.length
                  ).toFixed(1)
                : '-';
            return [
              idx + 1,
              `${r.nisn || '-'} / ${r.nipd || '-'}`,
              r.studentName,
              r.jk,
              scored.length,
              avg,
              r.attendanceSummary.hadir,
              r.attendanceSummary.sakit,
              r.attendanceSummary.izin,
              r.attendanceSummary.alpa,
              r.extracurriculars.map((e) => `${e.name} (${e.presentCount}x)`).join(', ') || '-',
              PROMOTION_LABELS[r.rapor?.promotionStatus || 'BELUM_DITETAPKAN'],
            ];
          }),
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
              e-Rapor & Penilaian Siswa
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Terintegrasi otomatis dengan rekap kehadiran kelas dan ekstrakurikuler siswa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Leger Excel</span>
          </button>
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

      {/* Students Table */}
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
                        H {r.attendanceSummary.hadir} · S {r.attendanceSummary.sakit} · I{' '}
                        {r.attendanceSummary.izin} · A {r.attendanceSummary.alpa}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {r.extracurriculars.length > 0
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
                            <Printer className="w-3.5 h-3.5" />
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
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17325C] text-white text-xs font-extrabold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Lembar Rapor</span>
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

            <table className="w-full border border-slate-300 border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 py-1.5 px-2">No</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-left">
                    Mata Pelajaran
                  </th>
                  <th className="border border-slate-300 py-1.5 px-2">Nilai</th>
                  <th className="border border-slate-300 py-1.5 px-2">Predikat</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-left">
                    Capaian Kompetensi
                  </th>
                </tr>
              </thead>
              <tbody>
                {(previewRow.rapor?.subjects || []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="border border-slate-300 py-3 text-center text-slate-500"
                    >
                      Belum ada nilai mata pelajaran diinput.
                    </td>
                  </tr>
                ) : (
                  (previewRow.rapor?.subjects || []).map((s, i) => (
                    <tr key={i}>
                      <td className="border border-slate-300 py-1.5 px-2 text-center tabular-nums">
                        {i + 1}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 font-semibold">
                        {s.subjectName}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-bold tabular-nums">
                        {s.finalScore ?? '-'}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-bold">
                        {s.predicate || '-'}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2">
                        {s.competencyDesc || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-3">
              <div className="border border-slate-300 rounded-lg p-2.5">
                <div className="font-bold mb-1">Ketidakhadiran (Otomatis dari Absensi)</div>
                <div className="tabular-nums">
                  Sakit: {previewRow.attendanceSummary.sakit} hari · Izin:{' '}
                  {previewRow.attendanceSummary.izin} hari · Tanpa Keterangan:{' '}
                  {previewRow.attendanceSummary.alpa} hari
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-2.5">
                <div className="font-bold mb-1">Keikutsertaan Ekstrakurikuler</div>
                <div>
                  {previewRow.extracurriculars.length > 0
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
