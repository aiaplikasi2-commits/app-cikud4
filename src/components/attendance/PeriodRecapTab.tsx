import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  Search,
} from 'lucide-react';
import type {
  AttendancePaperSize,
  AttendanceSemester,
  AttendanceTargetType,
  ExtracurricularActivity,
  MonthlyAttendanceResponse,
  MonthlySchoolDaysMode,
  PeriodAttendanceRecapResponse,
} from '../../types/attendance';
import {
  downloadExtracurricularMonthlyExcel,
  downloadMonthlyAttendanceExcel,
  downloadPeriodAttendanceRecapExcel,
  getExtracurricularMonthlyAttendance,
  getExtracurricularOverview,
  getMonthlyAttendance,
  getPeriodAttendanceRecap,
} from '../../lib/attendanceApi';
import {
  generateMonthlyAttendancePdf,
  generatePeriodRecapPdf,
} from '../../lib/attendancePdf';
import {
  buildMonthlyAttendanceShareText,
  buildPeriodRecapShareText,
  formatIndonesianDateFull,
  formatIndonesianMonthLabel,
} from '../../lib/attendanceShare';
import { WhatsAppShareModal, type WhatsAppSharePayload } from '../WhatsAppShareModal';

function formatNisnNis(nisn: string, nipd: string): string {
  const a = (nisn || '').trim();
  const b = (nipd || '').trim();
  if (a && b) return `${a} / ${b}`;
  return a || b || '-';
}

interface PeriodRecapTabProps {
  mode: 'BULANAN_REKAP' | 'SEMESTER' | 'TAHUNAN';
  month: string;
  onMonthChange: (nextMonth: string) => void;
  schoolDaysMode: MonthlySchoolDaysMode;
  onSchoolDaysModeChange: (nextMode: MonthlySchoolDaysMode) => void;
  defaultAcademicYear?: string;
  defaultSemester?: AttendanceSemester;
  assignedClass?: string;
  userRole: 'OPERATOR' | 'GURU';
}

export const PeriodRecapTab: React.FC<PeriodRecapTabProps> = ({
  mode,
  month,
  onMonthChange,
  schoolDaysMode,
  onSchoolDaysModeChange,
  defaultAcademicYear = '2026/2027',
  defaultSemester = 'Ganjil',
  assignedClass = '',
  userRole,
}) => {
  const [targetType, setTargetType] = useState<AttendanceTargetType>(
    userRole === 'GURU' && !assignedClass ? 'EXTRACURRICULAR' : 'CLASS'
  );
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [semester, setSemester] = useState<AttendanceSemester>(defaultSemester);
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [paperSize, setPaperSize] = useState<AttendancePaperSize>('F4');
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const [ekskulList, setEkskulList] = useState<ExtracurricularActivity[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyAttendanceResponse | null>(
    null
  );
  const [periodData, setPeriodData] =
    useState<PeriodAttendanceRecapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (defaultAcademicYear) setAcademicYear(defaultAcademicYear);
  }, [defaultAcademicYear]);

  useEffect(() => {
    if (defaultSemester) setSemester(defaultSemester);
  }, [defaultSemester]);

  useEffect(() => {
    const preferred =
      monthlyData?.context?.paperSize || periodData?.context?.paperSize;
    if (preferred === 'A4' || preferred === 'F4') {
      setPaperSize(preferred);
    }
  }, [monthlyData?.context?.paperSize, periodData?.context?.paperSize]);

  const loadMonthly = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (targetType === 'EXTRACURRICULAR') {
        const overview = await getExtracurricularOverview();
        setEkskulList(overview.activities);
        const targetId =
          selectedTargetId &&
          overview.activities.some((a) => a.id === selectedTargetId)
            ? selectedTargetId
            : overview.activities[0]?.id || '';
        setSelectedTargetId(targetId);
        if (!targetId) {
          setMonthlyData(null);
          return;
        }
        const data = await getExtracurricularMonthlyAttendance({
          ekskulId: targetId,
          month,
          schoolDays: schoolDaysMode,
        });
        setMonthlyData(data);
      } else {
        const data = await getMonthlyAttendance({
          rombel: userRole === 'GURU' ? assignedClass : selectedTargetId || undefined,
          month,
          schoolDays: schoolDaysMode,
        });
        setMonthlyData(data);
        if (data.selectedRombel) {
          setSelectedTargetId(data.selectedRombel);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat rekap absensi bulanan.'
      );
      setMonthlyData(null);
    } finally {
      setLoading(false);
    }
  }, [targetType, selectedTargetId, month, schoolDaysMode, userRole, assignedClass]);

  const loadPeriod = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const recap = await getPeriodAttendanceRecap({
        periodKind: mode === 'TAHUNAN' ? 'ANNUAL' : 'SEMESTER',
        targetType,
        targetId: selectedTargetId || undefined,
        academicYear,
        semester,
      });
      setPeriodData(recap);
      if (recap.selectedTargetId && recap.selectedTargetId !== selectedTargetId) {
        setSelectedTargetId(recap.selectedTargetId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat rekap absensi periode.'
      );
      setPeriodData(null);
    } finally {
      setLoading(false);
    }
  }, [mode, targetType, selectedTargetId, academicYear, semester]);

  useEffect(() => {
    if (mode === 'BULANAN_REKAP') {
      void loadMonthly();
    } else {
      void loadPeriod();
    }
  }, [mode, loadMonthly, loadPeriod]);

  const filteredMonthlyRows = useMemo(() => {
    if (!monthlyData) return [];
    const seen = new Set<string>();
    const unique = monthlyData.students.filter((s) => {
      if (!s?.id || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unique;
    return unique.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.nipd.toLowerCase().includes(q)
    );
  }, [monthlyData, searchQuery]);

  const filteredPeriodRows = useMemo(() => {
    if (!periodData) return [];
    const seen = new Set<string>();
    const unique = periodData.students.filter((s) => {
      if (!s?.id || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unique;
    return unique.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.nipd.toLowerCase().includes(q)
    );
  }, [periodData, searchQuery]);

  const targetDropdownOptions = useMemo(() => {
    if (mode === 'BULANAN_REKAP') {
      if (targetType === 'EXTRACURRICULAR') {
        return ekskulList.map((e) => ({ id: e.id, label: e.name }));
      }
      return (monthlyData?.rombels || []).map((r) => ({ id: r, label: r }));
    }
    return (periodData?.availableTargets || []).map((t) => ({
      id: t.id,
      label: t.label,
    }));
  }, [mode, targetType, ekskulList, monthlyData, periodData]);

  const activeSummary =
    mode === 'BULANAN_REKAP' ? monthlyData?.summary : periodData?.summary;

  const hasExportableData =
    mode === 'BULANAN_REKAP'
      ? Boolean(monthlyData && monthlyData.students.length > 0)
      : Boolean(periodData && periodData.students.length > 0);

  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    setErrorMsg(null);
    try {
      if (mode === 'BULANAN_REKAP' && monthlyData) {
        if (targetType === 'EXTRACURRICULAR' && monthlyData.ekskul?.id) {
          await downloadExtracurricularMonthlyExcel({
            ekskulId: monthlyData.ekskul.id,
            ekskulName: monthlyData.ekskul.name,
            month,
            schoolDays: schoolDaysMode,
            includeRecap: true,
          });
        } else {
          await downloadMonthlyAttendanceExcel({
            rombel: monthlyData.selectedRombel,
            month,
            schoolDays: schoolDaysMode,
            includeRecap: true,
          });
        }
      } else if (periodData) {
        await downloadPeriodAttendanceRecapExcel({
          periodKind: mode === 'TAHUNAN' ? 'ANNUAL' : 'SEMESTER',
          targetType,
          targetId: periodData.selectedTargetId,
          academicYear,
          semester,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh file Excel absensi.'
      );
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleDownloadPdf = () => {
    setErrorMsg(null);
    try {
      if (mode === 'BULANAN_REKAP' && monthlyData) {
        generateMonthlyAttendancePdf(monthlyData, {
          includeRecapCols: true,
          paperSize,
        });
      } else if (periodData) {
        generatePeriodRecapPdf(periodData, { paperSize });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh file PDF absensi.'
      );
    }
  };

  const handleShareWa = () => {
    if (mode === 'BULANAN_REKAP' && monthlyData) {
      const targetName =
        monthlyData.ekskul?.name || monthlyData.selectedRombel || 'Kelas';
      setSharePayload({
        title: `Rekap Absensi ${formatIndonesianMonthLabel(monthlyData.month)} (${targetName})`,
        subtitle: `${monthlyData.students.length} siswa · Kehadiran ${monthlyData.summary.attendanceRate}%`,
        downloadFilename: `rekap-absensi-${targetName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${monthlyData.month}`,
        message: buildMonthlyAttendanceShareText(monthlyData),
      });
    } else if (periodData) {
      const periodTitle =
        periodData.periodKind === 'ANNUAL'
          ? `Tahunan TA ${periodData.academicYear}`
          : `Semester ${periodData.semester} TA ${periodData.academicYear}`;
      setSharePayload({
        title: `Rekap Absensi ${periodTitle} (${periodData.selectedTargetLabel})`,
        subtitle: `${periodData.students.length} siswa · Kehadiran ${periodData.summary.attendanceRate}%`,
        downloadFilename: `rekap-${periodData.periodKind === 'ANNUAL' ? 'tahunan' : `semester-${periodData.semester.toLowerCase()}`}-${periodData.selectedTargetLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        message: buildPeriodRecapShareText(periodData),
      });
    }
  };

  const todayDateFull = useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return formatIndonesianDateFull(`${y}-${m}-${d}`);
    } catch {
      // fallback below
    }
    return formatIndonesianDateFull(new Date().toISOString().slice(0, 10));
  }, []);

  const printPageCss =
    paperSize === 'F4'
      ? '@media print { @page { size: 330mm 215mm; margin: 8mm; } }'
      : '@media print { @page { size: A4 landscape; margin: 8mm; } }';

  return (
    <div className="space-y-4">
      <style>{printPageCss}</style>

      {/* Filter Toolbar */}
      <div className="print-hidden rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Sumber Absensi
            </label>
            <select
              value={targetType}
              onChange={(e) => {
                setSelectedTargetId('');
                setTargetType(e.target.value as AttendanceTargetType);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
            >
              <option value="CLASS">Kelas / Rombel</option>
              <option value="EXTRACURRICULAR">Ekstrakurikuler</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              {targetType === 'EXTRACURRICULAR' ? 'Ekstrakurikuler' : 'Kelas / Rombel'}
            </label>
            <select
              value={selectedTargetId}
              onChange={(e) => setSelectedTargetId(e.target.value)}
              disabled={targetDropdownOptions.length === 0}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 disabled:bg-slate-50"
            >
              {targetDropdownOptions.length === 0 ? (
                <option value="">Belum ada data</option>
              ) : (
                targetDropdownOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))
              )}
            </select>
          </div>

          {mode === 'BULANAN_REKAP' ? (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                  Bulan
                </label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => e.target.value && onMonthChange(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                  Hari Sekolah
                </label>
                <select
                  value={schoolDaysMode}
                  onChange={(e) =>
                    onSchoolDaysModeChange(e.target.value as MonthlySchoolDaysMode)
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                >
                  <option value="5">5 Hari (Sen–Jum)</option>
                  <option value="6">6 Hari (Sen–Sab)</option>
                  <option value="7">7 Hari</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                  Tahun Pelajaran
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2026/2027"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                />
              </div>
              {mode === 'SEMESTER' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                    Semester
                  </label>
                  <select
                    value={semester}
                    onChange={(e) =>
                      setSemester(e.target.value as AttendanceSemester)
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
                  >
                    <option value="Ganjil">Ganjil (Jul–Des)</option>
                    <option value="Genap">Genap (Jan–Jun)</option>
                  </select>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Cari Siswa
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama / NISN..."
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs sm:text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-500">Kertas:</span>
            <select
              aria-label="Ukuran Kertas Cetak"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as AttendancePaperSize)}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
            >
              <option value="A4">A4 Landscape</option>
              <option value="F4">F4 / Folio Landscape</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={loading || !hasExportableData}
              onClick={handleShareWa}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Bagikan WA
            </button>
            <button
              type="button"
              disabled={loading || !hasExportableData}
              onClick={() => window.print()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              disabled={downloadingExcel || loading || !hasExportableData}
              onClick={() => void handleDownloadExcel()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
            >
              {downloadingExcel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              {downloadingExcel ? 'Mengunduh...' : 'Excel (.xlsx)'}
            </button>
            <button
              type="button"
              disabled={loading || !hasExportableData}
              onClick={handleDownloadPdf}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-[#17325C] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              PDF
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Summary Bar */}
      {activeSummary && (
        <div className="print-hidden grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="rounded-xl bg-white border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Peserta</div>
            <div className="text-base font-extrabold text-[#17325C] tabular-nums">
              {activeSummary.totalStudents}{' '}
              <span className="text-[11px] font-semibold text-slate-500">
                (L {activeSummary.male} · P {activeSummary.female})
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2">
            <div className="text-[11px] font-bold text-emerald-700 uppercase">Hadir</div>
            <div className="text-base font-extrabold text-emerald-800 tabular-nums">
              {activeSummary.totalHadir}
            </div>
          </div>
          <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2">
            <div className="text-[11px] font-bold text-amber-800 uppercase">Sakit</div>
            <div className="text-base font-extrabold text-amber-900 tabular-nums">
              {activeSummary.totalSakit}
            </div>
          </div>
          <div className="rounded-xl bg-blue-50/80 border border-blue-200 px-3 py-2">
            <div className="text-[11px] font-bold text-blue-800 uppercase">Izin</div>
            <div className="text-base font-extrabold text-blue-900 tabular-nums">
              {activeSummary.totalIzin}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/80 border border-rose-200 px-3 py-2">
            <div className="text-[11px] font-bold text-rose-800 uppercase">Alpa</div>
            <div className="text-base font-extrabold text-rose-900 tabular-nums">
              {activeSummary.totalAlpa}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-bold text-slate-600 uppercase">
              % Kehadiran · Blm
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              {activeSummary.attendanceRate}%{' '}
              <span className="text-[11px] font-semibold text-slate-500">
                ({activeSummary.totalBelum})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Recap Table */}
      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
          <span className="text-sm font-medium">Menghitung rekap kehadiran...</span>
        </div>
      ) : mode === 'BULANAN_REKAP' ? (
        monthlyData && monthlyData.students.length > 0 ? (
          <div className="print-sheet rounded-2xl bg-white border border-slate-300 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-300 bg-white text-center font-serif">
              <h2 className="text-sm font-bold text-slate-950 uppercase">
                REKAPITULASI ABSENSI BULANAN ({monthlyData.ekskul?.name || monthlyData.selectedRombel})
              </h2>
              <p className="text-xs font-bold text-slate-800">
                {(monthlyData.context.schoolName || '').toUpperCase()} · TAHUN PELAJARAN{' '}
                {monthlyData.context.academicYear} · BULAN{' '}
                {formatIndonesianMonthLabel(monthlyData.month).toUpperCase()}
              </p>
              <p className="text-left text-[11px] font-bold text-slate-900 pt-1.5">
                {monthlyData.targetType === 'EXTRACURRICULAR'
                  ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${monthlyData.ekskul?.name || monthlyData.selectedRombel} - Semester ${monthlyData.context.semester} - Pembina: ${monthlyData.ekskul?.pembinaName || '-'}`
                  : `Jenis Rombel: Kelas Utama - Nama Rombel: ${monthlyData.selectedRombel} - Semester ${monthlyData.context.semester} - Wali Kelas: ${monthlyData.waliKelas.teacherName || '-'}`}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs print:text-[9.5px] text-slate-900 tabular-nums">
                <thead className="print-repeat-thead">
                  <tr className="bg-[#D9D9D9] font-bold text-slate-950">
                    <th className="border border-slate-500 px-2 py-2 text-center w-12">URUT</th>
                    <th className="border border-slate-500 px-3 py-2 text-center">NISN / NIS</th>
                    <th className="border border-slate-500 px-3 py-2 text-left min-w-[230px]">
                      NAMA SISWA
                    </th>
                    <th className="border border-slate-500 px-2 py-2 text-center w-12">L/P</th>
                    <th className="border border-slate-500 px-3 py-2 text-center text-emerald-900">
                      Hadir (H)
                    </th>
                    <th className="border border-slate-500 px-3 py-2 text-center text-amber-900">
                      Sakit (S)
                    </th>
                    <th className="border border-slate-500 px-3 py-2 text-center text-blue-900">
                      Izin (I)
                    </th>
                    <th className="border border-slate-500 px-3 py-2 text-center text-rose-900">
                      Alpa (A)
                    </th>
                    <th className="border border-slate-500 px-3 py-2 text-center">
                      Belum Diisi
                    </th>
                    <th className="border border-slate-500 px-3 py-2 text-center">
                      % Kehadiran
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMonthlyRows.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-blue-50/40">
                      <td className="border border-slate-300 px-2 py-1.5 text-center">
                        {st.noUrut || idx + 1}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-mono text-[11px] whitespace-nowrap">
                        {formatNisnNis(st.nisn, st.nipd)}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 font-semibold whitespace-nowrap print:whitespace-normal">
                        {st.nama}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-2 py-1.5 text-center">
                        {st.jk}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center font-bold text-emerald-700 print:text-black">
                        {st.totals.hadir}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center font-bold text-amber-800 print:text-black">
                        {st.totals.sakit}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center font-bold text-blue-800 print:text-black">
                        {st.totals.izin}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center font-bold text-rose-700 print:text-black">
                        {st.totals.alpa}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center text-slate-500 print:text-black">
                        {st.totals.belum}
                      </td>
                      <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 text-center font-extrabold text-[#17325C] print:text-black">
                        {st.totals.percentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Print-Only Signature Footer */}
            <div className="hidden print:block px-4 py-4 font-serif text-[10px] text-black break-inside-avoid">
              <div className="mb-3 font-semibold">
                Jumlah Peserta: L = {monthlyData.summary.male} | P = {monthlyData.summary.female} | Total = {monthlyData.summary.totalStudents} · Rekap: H={monthlyData.summary.totalHadir}, S={monthlyData.summary.totalSakit}, I={monthlyData.summary.totalIzin}, A={monthlyData.summary.totalAlpa}, Blm={monthlyData.summary.totalBelum} ({monthlyData.summary.attendanceRate}%)
              </div>
              <div className="grid grid-cols-2 gap-8">
                <div>
                  <p>Mengetahui,</p>
                  <p>{monthlyData.context.principalPosition || 'Kepala Sekolah'}</p>
                  <div className="h-12" />
                  <p className="font-bold underline">
                    {monthlyData.context.principalName || '........................................'}
                  </p>
                  <p>NIP. {monthlyData.context.principalNip || '-'}</p>
                </div>
                <div className="justify-self-end min-w-[210px]">
                  <p>
                    {monthlyData.context.city || 'Bekasi'}, {formatIndonesianMonthLabel(monthlyData.month)}
                  </p>
                  <p>
                    {monthlyData.targetType === 'EXTRACURRICULAR'
                      ? `Pembina ${monthlyData.ekskul?.name || ''}`
                      : `Wali Kelas ${monthlyData.selectedRombel}`}
                  </p>
                  <div className="h-12" />
                  <p className="font-bold underline">
                    {(monthlyData.targetType === 'EXTRACURRICULAR'
                      ? monthlyData.ekskul?.pembinaName
                      : monthlyData.waliKelas.teacherName) || '........................................'}
                  </p>
                  <p>
                    NIP.{' '}
                    {(monthlyData.targetType === 'EXTRACURRICULAR'
                      ? monthlyData.ekskul?.pembinaNip
                      : monthlyData.waliKelas.teacherNip) || '-'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
            Belum ada data siswa atau kegiatan untuk filter yang dipilih.
          </div>
        )
      ) : periodData && periodData.students.length > 0 ? (
        <div className="print-sheet rounded-2xl bg-white border border-slate-300 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-300 bg-white text-center font-serif space-y-0.5">
            <h2 className="text-sm font-bold text-slate-950 uppercase">
              {mode === 'TAHUNAN'
                ? 'REKAPITULASI ABSENSI TAHUNAN'
                : `REKAPITULASI ABSENSI SEMESTER ${periodData.semester.toUpperCase()}`}
            </h2>
            <p className="text-xs font-bold text-slate-900 uppercase">
              {(periodData.context.schoolName || '').toUpperCase()} · TAHUN PELAJARAN{' '}
              {periodData.academicYear}
            </p>
            <p className="text-left text-xs font-bold text-slate-900 pt-1">
              {periodData.targetType === 'EXTRACURRICULAR'
                ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${periodData.selectedTargetLabel} - Pembina: ${periodData.leaderName || '-'}`
                : `Jenis Rombel: Kelas Utama - Nama Rombel: ${periodData.selectedTargetLabel} - ${periodData.leaderLabel}: ${periodData.leaderName || '-'}`}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs print:text-[8.5px] text-slate-900 tabular-nums">
              <thead className="print-repeat-thead">
                <tr className="bg-[#D9D9D9] font-bold text-slate-950">
                  <th rowSpan={2} className="border border-slate-500 px-2 py-1.5 text-center">
                    URUT
                  </th>
                  <th rowSpan={2} className="border border-slate-500 px-2.5 py-1.5 text-center">
                    NISN / NIS
                  </th>
                  <th rowSpan={2} className="border border-slate-500 px-3 py-1.5 text-left min-w-[220px]">
                    NAMA SISWA
                  </th>
                  <th rowSpan={2} className="border border-slate-500 px-1.5 py-1.5 text-center">
                    L/P
                  </th>
                  <th
                    colSpan={periodData.months.length}
                    className="border border-slate-500 px-2 py-1 text-center"
                  >
                    REKAP BULANAN (Hadir / %)
                  </th>
                  {mode === 'TAHUNAN' && (
                    <>
                      <th rowSpan={2} className="border border-slate-500 px-2 py-1 text-center">
                        Smt 1
                      </th>
                      <th rowSpan={2} className="border border-slate-500 px-2 py-1 text-center">
                        Smt 2
                      </th>
                    </>
                  )}
                  <th colSpan={6} className="border border-slate-500 px-2 py-1 text-center">
                    TOTAL PERIODE
                  </th>
                </tr>
                <tr className="bg-[#D9D9D9] font-bold text-slate-950">
                  {periodData.months.map((m) => (
                    <th
                      key={m.month}
                      className="border border-slate-500 px-2 py-1 text-center whitespace-nowrap"
                    >
                      {m.shortLabel}
                    </th>
                  ))}
                  <th className="border border-slate-500 px-2 py-1 text-center">H</th>
                  <th className="border border-slate-500 px-2 py-1 text-center">S</th>
                  <th className="border border-slate-500 px-2 py-1 text-center">I</th>
                  <th className="border border-slate-500 px-2 py-1 text-center">A</th>
                  <th className="border border-slate-500 px-2 py-1 text-center">Blm</th>
                  <th className="border border-slate-500 px-2 py-1 text-center">%</th>
                </tr>
              </thead>
              <tbody>
                {filteredPeriodRows.map((st, idx) => (
                  <tr key={st.id} className="hover:bg-blue-50/40">
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {st.noUrut || idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono text-[11px] whitespace-nowrap">
                      {formatNisnNis(st.nisn, st.nipd)}
                    </td>
                    <td className="border border-slate-300 print:border-slate-700 px-3 py-1.5 font-semibold whitespace-nowrap print:whitespace-normal">
                      {st.nama}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                      {st.jk}
                    </td>
                    {periodData.months.map((m) => {
                      const c = st.monthlyBreakdown[m.month];
                      return (
                        <td
                          key={m.month}
                          className="border border-slate-300 px-1.5 py-1.5 text-center whitespace-nowrap"
                        >
                          {!c || c.recorded === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span>
                              {c.hadir}{' '}
                              <span className="text-[10px] text-slate-500">
                                ({c.percentage}%)
                              </span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                    {mode === 'TAHUNAN' && (
                      <>
                        <td className="border border-slate-300 px-2 py-1.5 text-center whitespace-nowrap">
                          {st.semester1?.recorded
                            ? `${st.semester1.hadir} (${st.semester1.percentage}%)`
                            : '—'}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-center whitespace-nowrap">
                          {st.semester2?.recorded
                            ? `${st.semester2.hadir} (${st.semester2.percentage}%)`
                            : '—'}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-emerald-700">
                      {st.totals.hadir}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-amber-800">
                      {st.totals.sakit}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-blue-800">
                      {st.totals.izin}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-rose-700">
                      {st.totals.alpa}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-500">
                      {st.totals.belum}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-extrabold text-[#17325C]">
                      {st.totals.percentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Print-Only Signature Footer */}
          <div className="hidden print:block px-4 py-4 font-serif text-[10px] text-black break-inside-avoid">
            <div className="mb-3 font-semibold">
              Total Siswa: {periodData.summary.totalStudents} (L: {periodData.summary.male}, P: {periodData.summary.female}) · H: {periodData.summary.totalHadir} | S: {periodData.summary.totalSakit} | I: {periodData.summary.totalIzin} | A: {periodData.summary.totalAlpa} | Blm: {periodData.summary.totalBelum} | Kehadiran: {periodData.summary.attendanceRate}%
            </div>
            <div className="grid grid-cols-2 gap-8">
              <div>
                <p>Mengetahui,</p>
                <p>{periodData.context.principalPosition || 'Kepala Sekolah'}</p>
                <div className="h-12" />
                <p className="font-bold underline">
                  {periodData.context.principalName || '........................................'}
                </p>
                <p>NIP. {periodData.context.principalNip || '-'}</p>
              </div>
              <div className="justify-self-end min-w-[210px]">
                <p>
                  {periodData.context.city || 'Bekasi'}, {todayDateFull}
                </p>
                <p>
                  {periodData.leaderLabel} {periodData.selectedTargetLabel}
                </p>
                <div className="h-12" />
                <p className="font-bold underline">
                  {periodData.leaderName || '........................................'}
                </p>
                <p>NIP. {periodData.leaderNip || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
          Belum ada data untuk filter yang dipilih.
        </div>
      )}

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
