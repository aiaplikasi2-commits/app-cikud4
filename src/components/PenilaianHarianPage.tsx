import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileQuestion,
  Loader2,
  Plus,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  DailyAssessmentCategory,
  DailyAssessmentColumn,
  DailyGradebookRecord,
  QuestionBankInput,
  QuestionBankRecord,
  QuestionBankType,
  QuestionDifficulty,
} from '../types/academic';
import type { SchoolSemester } from '../types/settings';
import {
  createQuestionBankItem,
  deleteDailyGradebook,
  deleteQuestionBankItem,
  fetchGradebookRombelStudents,
  listDailyGradebooks,
  listQuestionBank,
  saveDailyGradebook,
  syncGradebookToRaporApi,
  updateQuestionBankItem,
  type RombelStudentMinimal,
} from '../lib/academicApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';

interface PenilaianHarianPageProps {
  onBack: () => void;
  canEdit?: boolean;
  defaultTeacherId?: string | null;
  defaultRombel?: string;
}

const DEFAULT_COLUMNS: DailyAssessmentColumn[] = [
  { id: 'fmt_1', title: 'Tugas 1', category: 'FORMATIF', date: '' },
  { id: 'fmt_2', title: 'UH 1', category: 'FORMATIF', date: '' },
  { id: 'sum_1', title: 'STS', category: 'SUMATIF', date: '' },
  { id: 'sum_2', title: 'SAS', category: 'SUMATIF', date: '' },
];

function avgCols(
  scores: Record<string, number | null> | undefined,
  cols: DailyAssessmentColumn[]
): number | null {
  if (!scores || cols.length === 0) return null;
  const vals = cols
    .map((c) => scores[c.id])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

function getPredicate(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '-';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

function createEmptyQuestion(
  academicYear: string,
  semester: SchoolSemester,
  teacherId: string
): QuestionBankInput {
  return {
    academicYear,
    semester,
    subjectName: '',
    gradeOrPhase: '',
    topic: '',
    questionType: 'PG',
    difficulty: 'SEDANG',
    questionText: '',
    options: ['', '', '', ''],
    answerKey: '',
    scoringRubric: '',
    teacherId,
  };
}

export const PenilaianHarianPage: React.FC<PenilaianHarianPageProps> = ({
  onBack,
  canEdit = true,
  defaultTeacherId = null,
  defaultRombel = '',
}) => {
  const [activeTab, setActiveTab] = useState<'NILAI' | 'BANK_SOAL'>('NILAI');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [semester, setSemester] = useState<SchoolSemester>('Ganjil');
  const [schoolName, setSchoolName] = useState('');

  const [rombels, setRombels] = useState<string[]>([]);
  const [selectedRombel, setSelectedRombel] = useState(defaultRombel);
  const [students, setStudents] = useState<RombelStudentMinimal[]>([]);
  const [gradebooks, setGradebooks] = useState<DailyGradebookRecord[]>([]);
  const [selectedGradebookId, setSelectedGradebookId] = useState<string>('NEW');

  const [subjectName, setSubjectName] = useState('Matematika');
  const [kktp, setKktp] = useState(75);
  const [columns, setColumns] = useState<DailyAssessmentColumn[]>(DEFAULT_COLUMNS);
  const [scores, setScores] = useState<Record<string, Record<string, number | null>>>({});
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [newColOpen, setNewColOpen] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [newColCategory, setNewColCategory] = useState<DailyAssessmentCategory>('FORMATIF');
  const [newColDate, setNewColDate] = useState('');

  const [questions, setQuestions] = useState<QuestionBankRecord[]>([]);
  const [qSubjectFilter, setQSubjectFilter] = useState('ALL');
  const [qGradeFilter, setQGradeFilter] = useState('ALL');
  const [showAnswerKeys, setShowAnswerKeys] = useState(true);
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<QuestionBankRecord | null>(null);
  const [qForm, setQForm] = useState<QuestionBankInput>(() =>
    createEmptyQuestion('2026/2027', 'Ganjil', defaultTeacherId || '')
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingRapor, setSyncingRapor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    loadSchoolSettings()
      .then((s) => {
        if (s.identity.academicYear?.trim()) setAcademicYear(s.identity.academicYear.trim());
        if (s.identity.semester) setSemester(s.identity.semester);
        if (s.identity.schoolName?.trim()) setSchoolName(s.identity.schoolName.trim());
      })
      .catch(() => {});
  }, []);

  const loadRombelStudents = useCallback(async (rombel: string) => {
    const res = await fetchGradebookRombelStudents(rombel || undefined);
    setRombels(res.rombels);
    setStudents(res.students);
    if (!rombel && res.selectedRombel) {
      setSelectedRombel(res.selectedRombel);
    }
  }, []);

  const loadGradebooksAndQuestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [gbList, qList] = await Promise.all([
        listDailyGradebooks({
          academicYear,
          semester,
          rombel: selectedRombel || undefined,
        }),
        listQuestionBank({ academicYear, semester }),
      ]);
      setGradebooks(gbList);
      setQuestions(qList);
      if (gbList.length > 0) {
        const active =
          gbList.find((g) => g.id === selectedGradebookId) || gbList[0];
        setSelectedGradebookId(active.id);
        setSubjectName(active.subjectName);
        setKktp(active.kktp);
        setColumns(active.columns.length > 0 ? active.columns : DEFAULT_COLUMNS);
        setScores(active.scores || {});
        setLastSyncedAt(active.lastSyncedRaporAt || null);
      } else {
        setSelectedGradebookId('NEW');
        setColumns(DEFAULT_COLUMNS);
        setScores({});
        setLastSyncedAt(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data penilaian.');
    } finally {
      setLoading(false);
    }
  }, [academicYear, semester, selectedRombel, selectedGradebookId]);

  useEffect(() => {
    loadRombelStudents(selectedRombel).catch(() => {});
  }, [loadRombelStudents, selectedRombel]);

  useEffect(() => {
    loadGradebooksAndQuestions();
  }, [loadGradebooksAndQuestions]);

  const handleSelectGradebook = (id: string) => {
    setSelectedGradebookId(id);
    setNotice(null);
    if (id === 'NEW') {
      setSubjectName('');
      setKktp(75);
      setColumns(DEFAULT_COLUMNS);
      setScores({});
      setLastSyncedAt(null);
      return;
    }
    const found = gradebooks.find((g) => g.id === id);
    if (found) {
      setSubjectName(found.subjectName);
      setKktp(found.kktp);
      setColumns(found.columns.length > 0 ? found.columns : DEFAULT_COLUMNS);
      setScores(found.scores || {});
      setLastSyncedAt(found.lastSyncedRaporAt || null);
    }
  };

  const formatifCols = useMemo(
    () => columns.filter((c) => c.category === 'FORMATIF'),
    [columns]
  );
  const sumatifCols = useMemo(
    () => columns.filter((c) => c.category === 'SUMATIF'),
    [columns]
  );

  const handleScoreChange = (studentId: string, colId: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    const num = trimmed === '' ? null : Math.max(0, Math.min(100, Number(trimmed)));
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [colId]: num !== null && Number.isFinite(num) ? Math.round(num * 10) / 10 : null,
      },
    }));
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newColTitle.trim();
    if (!title) return;
    const id = `col_${Date.now().toString(36)}`;
    setColumns((prev) => [
      ...prev,
      { id, title, category: newColCategory, date: newColDate },
    ]);
    setNewColTitle('');
    setNewColDate('');
    setNewColOpen(false);
  };

  const handleRemoveColumn = (colId: string) => {
    if (columns.length <= 1) return;
    setColumns((prev) => prev.filter((c) => c.id !== colId));
  };

  const handleSaveGradebook = async () => {
    if (!selectedRombel.trim() || !subjectName.trim()) {
      setError('Rombel dan mata pelajaran wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveDailyGradebook({
        id: selectedGradebookId !== 'NEW' ? selectedGradebookId : undefined,
        academicYear,
        semester,
        rombel: selectedRombel,
        subjectName: subjectName.trim(),
        teacherId: defaultTeacherId || '',
        kktp,
        columns,
        scores,
      });
      setSelectedGradebookId(saved.id);
      setNotice(`Buku nilai ${saved.subjectName} (${saved.rombel}) berhasil disimpan.`);
      await loadGradebooksAndQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan buku nilai.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncToRapor = async () => {
    if (selectedGradebookId === 'NEW') {
      setError('Simpan buku nilai terlebih dahulu sebelum sinkron ke e-Rapor.');
      return;
    }
    setSyncingRapor(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveDailyGradebook({
        id: selectedGradebookId,
        academicYear,
        semester,
        rombel: selectedRombel,
        subjectName: subjectName.trim(),
        teacherId: defaultTeacherId || '',
        kktp,
        columns,
        scores,
      });
      const res = await syncGradebookToRaporApi(saved.id);
      setLastSyncedAt(res.gradebook.lastSyncedRaporAt);
      setNotice(
        `Nilai ${saved.subjectName} untuk ${res.syncedStudents} siswa kelas ${saved.rombel} berhasil disinkronkan ke e-Rapor.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyinkronkan ke e-Rapor.');
    } finally {
      setSyncingRapor(false);
    }
  };

  const handleDeleteGradebook = async () => {
    if (selectedGradebookId === 'NEW') return;
    try {
      await deleteDailyGradebook(selectedGradebookId);
      setSelectedGradebookId('NEW');
      setNotice('Buku nilai dihapus.');
      await loadGradebooksAndQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus buku nilai.');
    }
  };

  const handleExportGradebookExcel = () => {
    downloadWorkbookXlsx({
      filename: `nilai-${selectedRombel || 'rombel'}-${subjectName || 'mapel'}.xlsx`,
      sheets: [
        {
          name: 'Daftar Nilai',
          title: `DAFTAR NILAI HARIAN - ${schoolName || 'SEKOLAH'}`,
          subtitle: `Kelas ${selectedRombel} · Mapel ${subjectName} · TA ${academicYear} (${semester})`,
          headers: [
            'No',
            'Nama Siswa',
            'NISN',
            ...columns.map((c) => `${c.title} (${c.category === 'FORMATIF' ? 'F' : 'S'})`),
            'Rata Formatif',
            'Rata Sumatif',
            'Nilai Akhir',
            'Predikat',
          ],
          rows: students.map((st, idx) => {
            const rScores = scores[st.id] || {};
            const fAvg = avgCols(rScores, formatifCols);
            const sAvg = avgCols(rScores, sumatifCols);
            const fin =
              fAvg !== null && sAvg !== null
                ? Math.round(((fAvg + sAvg) / 2) * 10) / 10
                : fAvg ?? sAvg;
            return [
              idx + 1,
              st.nama,
              st.nisn || '-',
              ...columns.map((c) => rScores[c.id] ?? ''),
              fAvg ?? '',
              sAvg ?? '',
              fin ?? '',
              getPredicate(fin),
            ];
          }),
        },
      ],
    });
  };

  // --- Bank Soal ---
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (qSubjectFilter !== 'ALL' && q.subjectName !== qSubjectFilter) return false;
      if (qGradeFilter !== 'ALL' && q.gradeOrPhase !== qGradeFilter) return false;
      return true;
    });
  }, [questions, qSubjectFilter, qGradeFilter]);

  const qSubjects = useMemo(
    () => Array.from(new Set(questions.map((q) => q.subjectName).filter(Boolean))).sort(),
    [questions]
  );
  const qGrades = useMemo(
    () => Array.from(new Set(questions.map((q) => q.gradeOrPhase).filter(Boolean))).sort(),
    [questions]
  );

  const openCreateQuestion = () => {
    setEditingQ(null);
    setQForm(createEmptyQuestion(academicYear, semester, defaultTeacherId || ''));
    setQModalOpen(true);
  };

  const openEditQuestion = (item: QuestionBankRecord) => {
    setEditingQ(item);
    setQForm({
      academicYear: item.academicYear,
      semester: item.semester,
      subjectName: item.subjectName,
      gradeOrPhase: item.gradeOrPhase,
      topic: item.topic,
      questionType: item.questionType,
      difficulty: item.difficulty,
      questionText: item.questionText,
      options: item.options.length > 0 ? item.options : ['', '', '', ''],
      answerKey: item.answerKey,
      scoringRubric: item.scoringRubric,
      teacherId: item.teacherId,
    });
    setQModalOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...qForm,
        options:
          qForm.questionType === 'PG'
            ? qForm.options.map((o) => o.trim()).filter(Boolean)
            : [],
      };
      if (editingQ) {
        await updateQuestionBankItem(editingQ.id, payload);
        setNotice('Butir soal diperbarui.');
      } else {
        await createQuestionBankItem(payload);
        setNotice('Butir soal ditambahkan ke Bank Soal.');
      }
      setQModalOpen(false);
      await loadGradebooksAndQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan butir soal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await deleteQuestionBankItem(id);
      setNotice('Butir soal dihapus.');
      await loadGradebooksAndQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus butir soal.');
    }
  };

  const handleExportQuestionsExcel = () => {
    downloadWorkbookXlsx({
      filename: `bank-soal-${academicYear.replace('/', '-')}.xlsx`,
      sheets: [
        {
          name: 'Bank Soal',
          title: `BANK SOAL & KISI-KISI - ${schoolName || 'SEKOLAH'}`,
          subtitle: `TA ${academicYear} Semester ${semester}`,
          headers: [
            'No',
            'Mata Pelajaran',
            'Kelas/Fase',
            'Topik / Materi',
            'Jenis',
            'Tingkat',
            'Butir Soal',
            'Opsi Jawaban',
            'Kunci Jawaban',
            'Rubrik Penilaian',
          ],
          rows: filteredQuestions.map((q, i) => [
            i + 1,
            q.subjectName,
            q.gradeOrPhase || '-',
            q.topic || '-',
            q.questionType,
            q.difficulty,
            q.questionText,
            q.options.join(' | ') || '-',
            q.answerKey || '-',
            q.scoringRubric || '-',
          ]),
        },
      ],
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      <div className="print:hidden relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#FB7185] via-[#E11D48] to-[#9F1239] border-[#FECDD3]/80 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(225,29,72,0.44)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
              Nilai Harian & Bank Soal
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={
              activeTab === 'NILAI'
                ? handleExportGradebookExcel
                : handleExportQuestionsExcel
            }
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/92 hover:bg-white px-3 text-xs sm:text-sm font-bold text-[#17325C] cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/92 hover:bg-white px-3 text-xs sm:text-sm font-bold text-[#17325C] cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#1D63D8]" />
            Cetak
          </button>
          {activeTab === 'BANK_SOAL' && canEdit && (
            <button
              type="button"
              onClick={openCreateQuestion}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2A4D] hover:bg-[#17325C] border border-white/20 px-3.5 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Soal
            </button>
          )}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="print:hidden flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('NILAI')}
          className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'NILAI'
              ? 'bg-[#17325C] border-[#17325C] text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Daftar Nilai Harian
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('BANK_SOAL')}
          className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'BANK_SOAL'
              ? 'bg-[#17325C] border-[#17325C] text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FileQuestion className="w-4 h-4" />
          Bank Soal & Kisi-Kisi ({questions.length})
        </button>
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

      {activeTab === 'NILAI' ? (
        <div className="space-y-4">
          {/* Controls Buku Nilai */}
          <div className="print:hidden rounded-2xl bg-white border border-slate-200 p-3.5 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Rombel</label>
                <select
                  value={selectedRombel}
                  onChange={(e) => setSelectedRombel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
                >
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Buku Nilai Tersimpan</label>
                <select
                  value={selectedGradebookId}
                  onChange={(e) => handleSelectGradebook(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
                >
                  <option value="NEW">+ Buat Baru / Mapel Baru</option>
                  {gradebooks.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.subjectName} ({g.rombel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Nama Mapel"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">KKTP</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={kktp}
                  onChange={(e) => setKktp(Number(e.target.value) || 75)}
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
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewColOpen(true)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Kolom Nilai
                  </button>
                  {selectedGradebookId !== 'NEW' && (
                    <button
                      type="button"
                      onClick={handleDeleteGradebook}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 text-xs font-bold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus Mapel Ini
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {lastSyncedAt && (
                    <span className="text-[11px] text-emerald-700 font-semibold">
                      Sinkron e-Rapor: {lastSyncedAt.slice(0, 10)}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveGradebook}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-blue-700 disabled:opacity-60 px-3.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Buku Nilai'}
                  </button>
                  <button
                    type="button"
                    disabled={syncingRapor || selectedGradebookId === 'NEW'}
                    onClick={handleSyncToRapor}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    {syncingRapor ? 'Menyinkronkan...' : 'Sinkron ke e-Rapor'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Print Header */}
          <div className="hidden print:block text-center border-b-2 border-slate-800 pb-2 mb-3">
            <h2 className="text-base font-bold uppercase">{schoolName || 'SEKOLAH'}</h2>
            <div className="text-sm font-bold">
              DAFTAR NILAI HARIAN — {subjectName} (Kelas {selectedRombel})
            </div>
            <div className="text-xs text-slate-600">
              TA {academicYear} Semester {semester} · KKTP: {kktp}
            </div>
          </div>

          {/* Tabel Nilai */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden print:border-0 print:shadow-none">
            {loading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat daftar nilai...</span>
              </div>
            ) : students.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada siswa aktif pada rombel {selectedRombel || '-'}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <th className="px-3 py-2.5 font-bold">No</th>
                      <th className="px-3 py-2.5 font-bold min-w-[170px]">Nama Siswa</th>
                      {columns.map((col) => (
                        <th key={col.id} className="px-2 py-2 font-bold text-center min-w-[82px]">
                          <div className="flex items-center justify-center gap-1">
                            <span>{col.title}</span>
                            {canEdit && columns.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveColumn(col.id)}
                                className="print:hidden text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Hapus kolom"
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <div
                            className={`text-[10px] font-semibold ${
                              col.category === 'FORMATIF' ? 'text-blue-600' : 'text-rose-600'
                            }`}
                          >
                            {col.category === 'FORMATIF' ? 'Formatif' : 'Sumatif'}
                          </div>
                        </th>
                      ))}
                      <th className="px-2.5 py-2.5 font-bold text-center bg-blue-50/70">R. Fmt</th>
                      <th className="px-2.5 py-2.5 font-bold text-center bg-rose-50/70">R. Smt</th>
                      <th className="px-2.5 py-2.5 font-bold text-center bg-emerald-50/70">Akhir</th>
                      <th className="px-2.5 py-2.5 font-bold text-center">Pred</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((st, idx) => {
                      const row = scores[st.id] || {};
                      const fAvg = avgCols(row, formatifCols);
                      const sAvg = avgCols(row, sumatifCols);
                      const fin =
                        fAvg !== null && sAvg !== null
                          ? Math.round(((fAvg + sAvg) / 2) * 10) / 10
                          : fAvg ?? sAvg;
                      const belowKktp = fin !== null && fin < kktp;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 tabular-nums text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="font-bold text-slate-900">{st.nama}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {st.nisn || st.nipd || '-'}
                            </div>
                          </td>
                          {columns.map((col) => (
                            <td key={col.id} className="px-1.5 py-1.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.1"
                                disabled={!canEdit}
                                value={row[col.id] ?? ''}
                                onChange={(e) => handleScoreChange(st.id, col.id, e.target.value)}
                                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-xs tabular-nums focus:border-blue-600 focus:outline-none print:border-0 print:bg-transparent"
                              />
                            </td>
                          ))}
                          <td className="px-2.5 py-2 text-center font-bold tabular-nums bg-blue-50/40">
                            {fAvg ?? '-'}
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold tabular-nums bg-rose-50/40">
                            {sAvg ?? '-'}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-center font-extrabold tabular-nums bg-emerald-50/40 ${
                              belowKktp ? 'text-rose-700' : 'text-emerald-800'
                            }`}
                          >
                            {fin ?? '-'}
                          </td>
                          <td className="px-2.5 py-2 text-center font-bold">
                            {getPredicate(fin)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filter Bank Soal */}
          <div className="print:hidden rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={qSubjectFilter}
                onChange={(e) => setQSubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
              >
                <option value="ALL">Semua Mapel</option>
                {qSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={qGradeFilter}
                onChange={(e) => setQGradeFilter(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
              >
                <option value="ALL">Semua Kelas / Fase</option>
                {qGrades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showAnswerKeys}
                onChange={(e) => setShowAnswerKeys(e.target.checked)}
              />
              Tampilkan Kunci & Rubrik
            </label>
          </div>

          <div className="hidden print:block text-center border-b-2 border-slate-800 pb-2 mb-3">
            <h2 className="text-base font-bold uppercase">{schoolName || 'SEKOLAH'}</h2>
            <div className="text-sm font-bold">BANK SOAL & KISI-KISI PENILAIAN</div>
            <div className="text-xs text-slate-600">
              TA {academicYear} Semester {semester}
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada butir soal tersimpan.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 print:border-slate-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-extrabold text-[#17325C]">#{idx + 1}</span>
                      <span className="font-bold text-rose-700">{q.subjectName}</span>
                      {q.gradeOrPhase && (
                        <span className="text-slate-600">· {q.gradeOrPhase}</span>
                      )}
                      {q.topic && <span className="text-slate-600">· {q.topic}</span>}
                      <span className="font-semibold text-blue-700">
                        [{q.questionType} · {q.difficulty}]
                      </span>
                    </div>
                    {canEdit && (
                      <div className="print:hidden flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditQuestion(q)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          aria-label="Edit Soal"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                          aria-label="Hapus Soal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="text-sm text-slate-900 whitespace-pre-wrap">
                    {q.questionText}
                  </div>

                  {q.options.length > 0 && (
                    <ol className="list-[upper-alpha] pl-5 space-y-0.5 text-xs sm:text-sm text-slate-700">
                      {q.options.map((opt, i) => (
                        <li key={i}>{opt}</li>
                      ))}
                    </ol>
                  )}

                  {showAnswerKeys && (q.answerKey || q.scoringRubric) && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 space-y-1">
                      {q.answerKey && (
                        <div>
                          <strong>Kunci:</strong> {q.answerKey}
                        </div>
                      )}
                      {q.scoringRubric && (
                        <div>
                          <strong>Rubrik:</strong> {q.scoringRubric}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah Kolom Nilai */}
      <ModalShell
        isOpen={newColOpen}
        onClose={() => setNewColOpen(false)}
        title="Tambah Kolom Asesmen"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleAddColumn} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Asesmen</label>
            <input
              type="text"
              required
              value={newColTitle}
              onChange={(e) => setNewColTitle(e.target.value)}
              placeholder="Misal: Tugas 2 / UH 2 / Praktik"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
            <select
              value={newColCategory}
              onChange={(e) =>
                setNewColCategory(e.target.value === 'SUMATIF' ? 'SUMATIF' : 'FORMATIF')
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="FORMATIF">Formatif (Tugas / Kuis / UH)</option>
              <option value="SUMATIF">Sumatif (Lingkup Materi / STS / SAS)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              value={newColDate}
              onChange={(e) => setNewColDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewColOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1D63D8] hover:bg-blue-700 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              Tambahkan
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Tambah/Edit Butir Soal */}
      <ModalShell
        isOpen={qModalOpen}
        onClose={() => setQModalOpen(false)}
        title={editingQ ? 'Edit Butir Soal' : 'Tambah Butir Soal'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={qForm.subjectName}
                onChange={(e) => setQForm({ ...qForm, subjectName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kelas / Fase</label>
              <input
                type="text"
                value={qForm.gradeOrPhase}
                onChange={(e) => setQForm({ ...qForm, gradeOrPhase: e.target.value })}
                placeholder="Kelas 4 / Fase B"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Topik / Materi</label>
              <input
                type="text"
                value={qForm.topic}
                onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Soal</label>
              <select
                value={qForm.questionType}
                onChange={(e) =>
                  setQForm({ ...qForm, questionType: e.target.value as QuestionBankType })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="PG">Pilihan Ganda</option>
                <option value="ISIAN">Isian Singkat</option>
                <option value="URAIAN">Uraian</option>
                <option value="PRAKTIK">Praktik / Kinerja</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tingkat Kesulitan</label>
              <select
                value={qForm.difficulty}
                onChange={(e) =>
                  setQForm({ ...qForm, difficulty: e.target.value as QuestionDifficulty })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="MUDAH">Mudah</option>
                <option value="SEDANG">Sedang</option>
                <option value="SUKAR">Sukar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Butir Soal</label>
            <textarea
              rows={3}
              required
              value={qForm.questionText}
              onChange={(e) => setQForm({ ...qForm, questionText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {qForm.questionType === 'PG' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {['A', 'B', 'C', 'D'].map((label, idx) => (
                <div key={label}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                    Opsi {label}
                  </label>
                  <input
                    type="text"
                    value={qForm.options[idx] || ''}
                    onChange={(e) => {
                      const next = [...qForm.options];
                      while (next.length <= idx) next.push('');
                      next[idx] = e.target.value;
                      setQForm({ ...qForm, options: next });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kunci Jawaban</label>
              <input
                type="text"
                value={qForm.answerKey}
                onChange={(e) => setQForm({ ...qForm, answerKey: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Rubrik / Skor</label>
              <input
                type="text"
                value={qForm.scoringRubric}
                onChange={(e) => setQForm({ ...qForm, scoringRubric: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-sm font-bold text-white cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Soal'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
