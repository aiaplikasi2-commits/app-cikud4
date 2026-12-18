import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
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
  downloadAllAttendanceSheetsExcel,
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
} from '../../lib/attendanceShare';
import { WhatsAppShareModal, type WhatsAppSharePayload } from '../WhatsAppShareModal';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatIndonesianMonth(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec((monthIso || '').trim());
  if (!m) return monthIso || '—';
  const year = m[1];
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${monthName} ${year}`;
}

function formatNisnNis(nisn: string, nipd: string): string {
  const a = (nisn || '').trim();
  const b = (nipd || '').trim();
  if (a && b) return `${a} / ${b}`;
  return a || b || '-';
}

interface AttendancePrintCenterTabProps {
  month: string;
  onMonthChange: (nextMonth: string) => void;
  schoolDaysMode: MonthlySchoolDaysMode;
  defaultAcademicYear?: string;
  defaultSemester?: AttendanceSemester;
  defaultPaperSize?: AttendancePaperSize;
  assignedClass?: string;
  userRole: 'OPERATOR' | 'GURU';
}

export const AttendancePrintCenterTab: React.FC<
  AttendancePrintCenterTabProps
> = ({
  month,
  onMonthChange,
  schoolDaysMode,
  defaultAcademicYear = '2026/2027',
  defaultSemester = 'Ganjil',
  defaultPaperSize = 'A4',
  assignedClass = '',
  userRole,
}) => {
  const [periodKind, setPeriodKind] = useState<'MONTHLY' | 'SEMESTER' | 'ANNUAL'>(
    'MONTHLY'
  );
  const [targetType, setTargetType] = useState<AttendanceTargetType>(
    userRole === 'GURU' && !assignedClass ? 'EXTRACURRICULAR' : 'CLASS'
  );
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [semester, setSemester] = useState<AttendanceSemester>(defaultSemester);
  const [paperSize, setPaperSize] = useState<AttendancePaperSize>(defaultPaperSize);
  const [includeRecapCols, setIncludeRecapCols] = useState(true);

  const [ekskulList, setEkskulList] = useState<ExtracurricularActivity[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyAttendanceResponse | null>(
    null
  );
  const [periodData, setPeriodData] =
    useState<PeriodAttendanceRecapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (periodKind === 'MONTHLY') {
        if (targetType === 'EXTRACURRICULAR') {
          const ov = await getExtracurricularOverview();
          setEkskulList(ov.activities);
          const id =
            selectedTargetId &&
            ov.activities.some((a) => a.id === selectedTargetId)
              ? selectedTargetId
              : ov.activities[0]?.id || '';
          setSelectedTargetId(id);
          if (!id) {
            setMonthlyData(null);
            return;
          }
          const res = await getExtracurricularMonthlyAttendance({
            ekskulId: id,
            month,
            schoolDays: schoolDaysMode,
          });
          setMonthlyData(res);
        } else {
          const res = await getMonthlyAttendance({
            rombel:
              userRole === 'GURU'
                ? assignedClass
                : selectedTargetId || undefined,
            month,
            schoolDays: schoolDaysMode,
          });
          setMonthlyData(res);
          if (res.selectedRombel) setSelectedTargetId(res.selectedRombel);
        }
      } else {
        const res = await getPeriodAttendanceRecap({
          periodKind: periodKind === 'ANNUAL' ? 'ANNUAL' : 'SEMESTER',
          targetType,
          targetId: selectedTargetId || undefined,
          academicYear,
          semester,
        });
        setPeriodData(res);
        if (res.selectedTargetId) setSelectedTargetId(res.selectedTargetId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat pratinjau cetak.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    periodKind,
    targetType,
    selectedTargetId,
    month,
    schoolDaysMode,
    academicYear,
    semester,
    userRole,
    assignedClass,
  ]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const targetOptions = useMemo(() => {
    if (periodKind === 'MONTHLY') {
      if (targetType === 'EXTRACURRICULAR') {
        return ekskulList.map((a) => ({ id: a.id, label: a.name }));
      }
      return (monthlyData?.rombels || []).map((r) => ({ id: r, label: r }));
    }
    return (periodData?.availableTargets || []).map((t) => ({
      id: t.id,
      label: t.label,
    }));
  }, [periodKind, targetType, ekskulList, monthlyData, periodData]);

  const handlePrint = () => {
    window.print();
  };

  const handleExcel = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      if (periodKind === 'MONTHLY' && monthlyData) {
        if (targetType === 'EXTRACURRICULAR' && monthlyData.ekskul?.id) {
          await downloadExtracurricularMonthlyExcel({
            ekskulId: monthlyData.ekskul.id,
            ekskulName: monthlyData.ekskul.name,
            month,
            schoolDays: schoolDaysMode,
            includeRecap: includeRecapCols,
          });
        } else {
          await downloadMonthlyAttendanceExcel({
            rombel: monthlyData.selectedRombel,
            month,
            schoolDays: schoolDaysMode,
            includeRecap: includeRecapCols,
            paperSize,
          });
        }
      } else if (periodData) {
        await downloadPeriodAttendanceRecapExcel({
          periodKind: periodKind === 'ANNUAL' ? 'ANNUAL' : 'SEMESTER',
          targetType,
          targetId: periodData.selectedTargetId,
          academicYear,
          semester,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh file Excel.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handlePdf = () => {
    if (periodKind === 'MONTHLY' && monthlyData) {
      generateMonthlyAttendancePdf(monthlyData, {
        includeRecapCols,
        paperSize,
      });
    } else if (periodData) {
      generatePeriodRecapPdf(periodData, { paperSize });
    }
  };

  const handleShareWa = () => {
    if (periodKind === 'MONTHLY' && monthlyData) {
      const targetName =
        monthlyData.ekskul?.name || monthlyData.selectedRombel || 'Kelas';
      setSharePayload({
        title: `Rekap Absensi ${formatIndonesianMonth(monthlyData.month)} (${targetName})`,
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

  const monthLabel = formatIndonesianMonth(monthlyData?.month || month);
  const printPageCss =
    paperSize === 'F4'
      ? '@media print { @page { size: 330mm 215mm; margin: 8mm; } }'
      : '@media print { @page { size: A4 landscape; margin: 8mm; } }';

  return (
    <div className="space-y-4">
      <style>{printPageCss}</style>

      {/* Print Center Controls (hidden during print) */}
      <div className="print-hidden rounded-2xl bg-white border border-slate-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Jenis Laporan
            </label>
            <select
              value={periodKind}
              onChange={(e) =>
                setPeriodKind(
                  e.target.value as 'MONTHLY' | 'SEMESTER' | 'ANNUAL'
                )
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              <option value="MONTHLY">Daftar Hadir Bulanan</option>
              <option value="SEMESTER">Rekap Semester</option>
              <option value="ANNUAL">Rekap Tahunan</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Sumber
            </label>
            <select
              value={targetType}
              onChange={(e) => {
                setSelectedTargetId('');
                setTargetType(e.target.value as AttendanceTargetType);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              <option value="CLASS">Kelas / Rombel</option>
              <option value="EXTRACURRICULAR">Ekstrakurikuler</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              {targetType === 'EXTRACURRICULAR' ? 'Ekstrakurikuler' : 'Rombel'}
            </label>
            <select
              value={selectedTargetId}
              onChange={(e) => setSelectedTargetId(e.target.value)}
              disabled={targetOptions.length === 0}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              {targetOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {periodKind === 'MONTHLY' ? (
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Bulan
              </label>
              <input
                type="month"
                value={month}
                onChange={(e) => e.target.value && onMonthChange(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Tahun Pelajaran
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
              />
            </div>
          )}

          {periodKind === 'SEMESTER' && (
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Semester
              </label>
              <select
                value={semester}
                onChange={(e) =>
                  setSemester(e.target.value as AttendanceSemester)
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Ukuran Kertas
            </label>
            <select
              value={paperSize}
              onChange={(e) =>
                setPaperSize(e.target.value as AttendancePaperSize)
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              <option value="A4">A4 Landscape</option>
              <option value="F4">F4 / Folio Landscape</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {periodKind === 'MONTHLY' ? (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRecapCols}
                onChange={(e) => setIncludeRecapCols(e.target.checked)}
              />
              Sertakan kolom rekap (H / S / I / A / Blm / %) pada hasil cetak
            </label>
          ) : (
            <span className="text-xs text-slate-500">
              Orientasi cetak otomatis Landscape ({paperSize}).
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || (!monthlyData && !periodData)}
              onClick={handleShareWa}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Bagikan WA
            </button>
            <button
              type="button"
              disabled={loading || (!monthlyData && !periodData)}
              onClick={handlePrint}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Langsung
            </button>
            <button
              type="button"
              disabled={loading || exporting || (!monthlyData && !periodData)}
              onClick={() => void handleExcel()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (.xlsx)
            </button>
            {periodKind === 'MONTHLY' && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void downloadAllAttendanceSheetsExcel({
                    month,
                    schoolDays: schoolDaysMode,
                    includeRecap: includeRecapCols,
                  })
                }
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#1D63D8]" />
                Semua Sheet Excel
              </button>
            )}
            <button
              type="button"
              disabled={loading || (!monthlyData && !periodData)}
              onClick={handlePdf}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-[#17325C] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              Download PDF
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

      {/* Printable Dapodik Sheet Preview */}
      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
          <span className="text-sm font-medium">Menyiapkan lembar cetak Dapodik...</span>
        </div>
      ) : periodKind === 'MONTHLY' && monthlyData ? (
        <div className="print-sheet rounded-2xl bg-white border border-slate-300 p-4 sm:p-6 shadow-xs overflow-x-auto font-serif text-slate-950">
          <table className="w-full border-collapse text-[10px] print:text-[8.5px] tabular-nums">
            <thead className="print-repeat-thead">
              <tr>
                <td
                  colSpan={
                    4 + monthlyData.days.length + (includeRecapCols ? 6 : 0)
                  }
                  className="pb-2 border-0 text-center"
                >
                  <div className="text-sm font-bold uppercase">
                    {targetType === 'EXTRACURRICULAR'
                      ? 'DAFTAR HADIR PESERTA EKSTRAKURIKULER'
                      : 'DAFTAR HADIR SISWA'}
                  </div>
                  <div className="text-sm font-bold uppercase">
                    {(monthlyData.context.schoolName || '').toUpperCase()}
                  </div>
                  <div className="text-xs font-bold uppercase">
                    TAHUN PELAJARAN {monthlyData.context.academicYear || '2026/2027'}
                  </div>
                  <div className="text-left text-[11px] font-bold pt-2">
                    {targetType === 'EXTRACURRICULAR'
                      ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${monthlyData.ekskul?.name || monthlyData.selectedRombel} - Semester ${monthlyData.context.semester} - Pembina: ${monthlyData.ekskul?.pembinaName || '-'}`
                      : `Jenis Rombel: Kelas Utama - Nama Rombel: ${monthlyData.selectedRombel} - Semester ${monthlyData.context.semester} - Wali Kelas: ${monthlyData.waliKelas.teacherName || '-'}`}
                  </div>
                </td>
              </tr>

              <tr className="bg-[#D9D9D9] font-bold">
                <th colSpan={2} className="border border-slate-800 px-1 py-1 text-center">
                  NOMOR
                </th>
                <th rowSpan={3} className="border border-slate-800 px-2 py-1 text-center min-w-[190px] print:min-w-[115px]">
                  NAMA SISWA
                </th>
                <th rowSpan={3} className="border border-slate-800 px-1 py-1 text-center">
                  L/P
                </th>
                <th
                  colSpan={monthlyData.days.length}
                  className="border border-slate-800 px-1 py-1 text-center"
                >
                  Bulan {monthLabel}
                </th>
                {includeRecapCols && (
                  <th colSpan={6} className="border border-slate-800 px-1 py-1 text-center">
                    REKAP
                  </th>
                )}
              </tr>
              <tr className="bg-[#D9D9D9] font-bold">
                <th rowSpan={2} className="border border-slate-800 px-1 py-1 text-center">
                  URUT
                </th>
                <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-center whitespace-nowrap">
                  NISN / NIS
                </th>
                <th
                  colSpan={monthlyData.days.length}
                  className="border border-slate-800 px-1 py-0.5 text-center"
                >
                  Tanggal
                </th>
                {includeRecapCols && (
                  <>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">H</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">S</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">I</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">A</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">Blm</th>
                    <th rowSpan={2} className="border border-slate-800 px-1 py-0.5 text-center">%</th>
                  </>
                )}
              </tr>
              <tr className="bg-[#D9D9D9] font-bold">
                {monthlyData.days.map((d) => (
                  <th
                    key={d.date}
                    className={`border border-slate-800 px-0.5 py-0.5 text-center ${
                      d.isHoliday ? 'bg-rose-100 text-rose-800' : ''
                    }`}
                  >
                    {d.day}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {monthlyData.students.map((st, idx) => (
                <tr
                  key={st.id}
                  className={`break-inside-avoid ${idx % 2 === 1 ? 'bg-slate-50/70' : ''}`}
                >
                  <td className="border border-slate-700 px-1 py-1 text-center">
                    {st.noUrut || idx + 1}
                  </td>
                  <td className="border border-slate-700 px-1.5 py-1 text-center whitespace-nowrap">
                    {formatNisnNis(st.nisn, st.nipd)}
                  </td>
                  <td className="border border-slate-700 px-2 py-1 text-left whitespace-nowrap print:whitespace-normal">
                    {st.nama}
                  </td>
                  <td className="border border-slate-700 px-1 py-1 text-center">
                    {st.jk}
                  </td>
                  {monthlyData.days.map((d) => {
                    const v = st.statuses[d.date] ?? '';
                    return (
                      <td
                        key={d.date}
                        className={`border border-slate-700 px-0.5 py-1 text-center font-semibold ${
                          d.isHoliday ? 'bg-slate-100 text-slate-400' : ''
                        }`}
                      >
                        {v === 'LIBUR' ? '-' : v}
                      </td>
                    );
                  })}
                  {includeRecapCols && (
                    <>
                      <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.hadir}</td>
                      <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.sakit}</td>
                      <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.izin}</td>
                      <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.alpa}</td>
                      <td className="border border-slate-700 px-1 py-1 text-center">{st.totals.belum}</td>
                      <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.percentage}%</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Signature Footer */}
          <div className="mt-5 grid grid-cols-2 gap-8 text-[11px] break-inside-avoid">
            <div>
              <p>Mengetahui,</p>
              <p>{monthlyData.context.principalPosition || 'Kepala Sekolah'}</p>
              <div className="h-14" />
              <p className="font-bold underline">
                {monthlyData.context.principalName || '........................................'}
              </p>
              <p>NIP. {monthlyData.context.principalNip || '-'}</p>
            </div>
            <div className="justify-self-end min-w-[220px]">
              <p>
                {monthlyData.context.city || 'Bekasi'},{' '}
                {monthLabel}
              </p>
              <p>
                {targetType === 'EXTRACURRICULAR'
                  ? `Pembina ${monthlyData.ekskul?.name || ''}`
                  : `Wali Kelas ${monthlyData.selectedRombel}`}
              </p>
              <div className="h-14" />
              <p className="font-bold underline">
                {(targetType === 'EXTRACURRICULAR'
                  ? monthlyData.ekskul?.pembinaName
                  : monthlyData.waliKelas.teacherName) ||
                  '........................................'}
              </p>
              <p>
                NIP.{' '}
                {(targetType === 'EXTRACURRICULAR'
                  ? monthlyData.ekskul?.pembinaNip
                  : monthlyData.waliKelas.teacherNip) || '-'}
              </p>
            </div>
          </div>
        </div>
      ) : periodData ? (
        <div className="print-sheet rounded-2xl bg-white border border-slate-300 p-4 sm:p-6 shadow-xs overflow-x-auto font-serif text-slate-950">
          <table className="w-full border-collapse text-[10px] print:text-[8.5px] tabular-nums">
            <thead className="print-repeat-thead">
              <tr>
                <td
                  colSpan={4 + periodData.months.length + 6}
                  className="pb-2 border-0 text-center"
                >
                  <div className="text-sm font-bold uppercase">
                    {periodKind === 'ANNUAL'
                      ? 'REKAPITULASI ABSENSI TAHUNAN'
                      : `REKAPITULASI ABSENSI SEMESTER ${periodData.semester.toUpperCase()}`}
                  </div>
                  <div className="text-sm font-bold uppercase">
                    {(periodData.context.schoolName || '').toUpperCase()}
                  </div>
                  <div className="text-xs font-bold uppercase">
                    TAHUN PELAJARAN {periodData.academicYear}
                  </div>
                  <div className="text-left text-[11px] font-bold pt-2">
                    {periodData.targetType === 'EXTRACURRICULAR'
                      ? `Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler: ${periodData.selectedTargetLabel} - Pembina: ${periodData.leaderName || '-'}`
                      : `Jenis Rombel: Kelas Utama - Nama Rombel: ${periodData.selectedTargetLabel} - ${periodData.leaderLabel}: ${periodData.leaderName || '-'}`}
                  </div>
                </td>
              </tr>
              <tr className="bg-[#D9D9D9] font-bold">
                <th rowSpan={2} className="border border-slate-800 px-1 py-1 text-center">URUT</th>
                <th rowSpan={2} className="border border-slate-800 px-1.5 py-1 text-center whitespace-nowrap">NISN / NIS</th>
                <th rowSpan={2} className="border border-slate-800 px-2 py-1 text-center min-w-[190px] print:min-w-[115px]">NAMA SISWA</th>
                <th rowSpan={2} className="border border-slate-800 px-1 py-1 text-center">L/P</th>
                <th colSpan={periodData.months.length} className="border border-slate-800 px-1 py-1 text-center">
                  RINGKASAN BULAN (H / %)
                </th>
                <th colSpan={6} className="border border-slate-800 px-1 py-1 text-center">
                  TOTAL PERIODE
                </th>
              </tr>
              <tr className="bg-[#D9D9D9] font-bold">
                {periodData.months.map((m) => (
                  <th key={m.month} className="border border-slate-800 px-1 py-0.5 text-center">
                    {m.shortLabel}
                  </th>
                ))}
                <th className="border border-slate-800 px-1 py-0.5 text-center">H</th>
                <th className="border border-slate-800 px-1 py-0.5 text-center">S</th>
                <th className="border border-slate-800 px-1 py-0.5 text-center">I</th>
                <th className="border border-slate-800 px-1 py-0.5 text-center">A</th>
                <th className="border border-slate-800 px-1 py-0.5 text-center">Blm</th>
                <th className="border border-slate-800 px-1 py-0.5 text-center">%</th>
              </tr>
            </thead>
            <tbody>
              {periodData.students.map((st, idx) => (
                <tr
                  key={st.id}
                  className={`break-inside-avoid ${idx % 2 === 1 ? 'bg-slate-50/70' : ''}`}
                >
                  <td className="border border-slate-700 px-1 py-1 text-center">{st.noUrut || idx + 1}</td>
                  <td className="border border-slate-700 px-1.5 py-1 text-center whitespace-nowrap">{formatNisnNis(st.nisn, st.nipd)}</td>
                  <td className="border border-slate-700 px-2 py-1 text-left whitespace-nowrap print:whitespace-normal">{st.nama}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center">{st.jk}</td>
                  {periodData.months.map((m) => {
                    const c = st.monthlyBreakdown[m.month];
                    return (
                      <td key={m.month} className="border border-slate-700 px-1 py-1 text-center">
                        {!c || c.recorded === 0 ? '-' : `${c.hadir} (${c.percentage}%)`}
                      </td>
                    );
                  })}
                  <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.hadir}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.sakit}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.izin}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.alpa}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center">{st.totals.belum}</td>
                  <td className="border border-slate-700 px-1 py-1 text-center font-bold">{st.totals.percentage}%</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 grid grid-cols-2 gap-8 text-[11px] break-inside-avoid">
            <div>
              <p>Mengetahui,</p>
              <p>{periodData.context.principalPosition || 'Kepala Sekolah'}</p>
              <div className="h-14" />
              <p className="font-bold underline">
                {periodData.context.principalName || '........................................'}
              </p>
              <p>NIP. {periodData.context.principalNip || '-'}</p>
            </div>
            <div className="justify-self-end min-w-[220px]">
              <p>
                {periodData.context.city || 'Bekasi'},{' '}
                {new Date().toLocaleDateString('id-ID', {
                  timeZone: 'Asia/Jakarta',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
              <p>
                {periodData.leaderLabel} {periodData.selectedTargetLabel}
              </p>
              <div className="h-14" />
              <p className="font-bold underline">
                {periodData.leaderName || '........................................'}
              </p>
              <p>NIP. {periodData.leaderNip || '-'}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
          Belum ada lembar absensi yang dapat dicetak.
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
