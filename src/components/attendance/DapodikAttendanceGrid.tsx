import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  MessageCircle,
  Pencil,
  Search,
  Sparkles,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AttendanceAuditLogEntry,
  AttendanceImportPreviewResponse,
  AttendancePaperSize,
  AttendanceStatus,
  AttendanceStudentEntry,
  ClassHomeroomAssignment,
  MonthlyAttendanceResponse,
  MonthlyCellStatus,
  MonthlySchoolDaysMode,
} from '../../types/attendance';
import type { TeacherListItem } from '../../types/teacher';
import {
  commitAttendanceExcelImport,
  downloadAllAttendanceSheetsExcel,
  getAttendanceAudits,
  previewAttendanceExcelImport,
  saveBulkAttendance,
} from '../../lib/attendanceApi';
import { generateMonthlyAttendancePdf } from '../../lib/attendancePdf';
import { formatWhatsAppReport } from '../../lib/exportAndShare';
import { ModalShell } from '../ModalShell';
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

function recomputeStudentRowTotals(
  statuses: Record<string, MonthlyCellStatus>,
  days: MonthlyAttendanceResponse['days'],
  todayIso: string
) {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;
  let belum = 0;
  for (const d of days) {
    const raw = statuses[d.date] ?? '';
    if (raw === 'H') hadir++;
    else if (raw === 'S') sakit++;
    else if (raw === 'I') izin++;
    else if (raw === 'A') alpa++;
    else if (!d.isHoliday && d.date <= todayIso) belum++;
  }
  const recorded = hadir + sakit + izin + alpa;
  const percentage = recorded > 0 ? Math.round((hadir / recorded) * 1000) / 10 : 0;
  return { hadir, sakit, izin, alpa, belum, recorded, percentage };
}

function getTodayJakartaIso(): string {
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
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

function cellSelectStyle(status: MonthlyCellStatus, isHoliday: boolean): string {
  if (status === 'H') return 'bg-emerald-50 text-emerald-800 font-bold';
  if (status === 'S') return 'bg-amber-100 text-amber-900 font-bold';
  if (status === 'I') return 'bg-blue-100 text-blue-900 font-bold';
  if (status === 'A') return 'bg-rose-100 text-rose-900 font-bold';
  if (status === 'LIBUR' || isHoliday) return 'bg-slate-100 text-slate-400';
  return 'bg-white text-slate-500';
}

interface DapodikAttendanceGridProps {
  mode: 'CLASS' | 'EXTRACURRICULAR';
  data: MonthlyAttendanceResponse | null;
  loading: boolean;
  errorMsg: string | null;
  month: string;
  onMonthChange: (nextMonth: string) => void;
  schoolDaysMode: MonthlySchoolDaysMode;
  onSchoolDaysModeChange: (nextMode: MonthlySchoolDaysMode) => void;
  selectedTargetId: string;
  onTargetChange?: (nextId: string) => void;
  targetOptions?: Array<{ id: string; label: string }>;
  canManageAllTargets?: boolean;
  teachers?: TeacherListItem[];
  onSaveHomeroom?: (payload: {
    rombel: string;
    teacherId: string | null;
    teacherName: string;
    teacherNip: string;
  }) => Promise<ClassHomeroomAssignment>;
  onSaveChanges: (
    changes: Array<{ date: string; entries: Record<string, AttendanceStudentEntry> }>
  ) => Promise<void>;
  onDownloadExcel: (opts: { includeRecap: boolean }) => Promise<void>;
  onRefresh: () => Promise<void>;
  paperSize?: AttendancePaperSize;
  extraControls?: React.ReactNode;
}

export const DapodikAttendanceGrid: React.FC<DapodikAttendanceGridProps> = ({
  mode,
  data,
  loading,
  errorMsg,
  month,
  onMonthChange,
  schoolDaysMode,
  onSchoolDaysModeChange,
  selectedTargetId,
  onTargetChange,
  targetOptions = [],
  canManageAllTargets = false,
  teachers = [],
  onSaveHomeroom,
  onSaveChanges,
  onDownloadExcel,
  onRefresh,
  paperSize,
  extraControls,
}) => {
  const todayIso = useMemo(() => getTodayJakartaIso(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRecapCols, setShowRecapCols] = useState(true);
  const [inputMode, setInputMode] = useState<'DROPDOWN' | 'CYCLE'>('DROPDOWN');
  const [localData, setLocalData] = useState<MonthlyAttendanceResponse | null>(null);
  const [savingAuto, setSavingAuto] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Pending debounced cell changes keyed by `${date}::${studentId}`
  const pendingMapRef = useRef<
    Map<string, { date: string; studentId: string; entry: AttendanceStudentEntry }>
  >(new Map());
  const debounceTimerRef = useRef<number | null>(null);

  // Modals
  const [noteModal, setNoteModal] = useState<{
    studentId: string;
    studentName: string;
    date: string;
    status: AttendanceStatus;
    note: string;
  } | null>(null);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDateFrom, setBulkDateFrom] = useState('');
  const [bulkDateTo, setBulkDateTo] = useState('');
  const [bulkStatus, setBulkStatus] = useState<AttendanceStatus>('H');
  const [bulkNote, setBulkNote] = useState('');
  const [bulkOverwrite, setBulkOverwrite] = useState(true);
  const [bulkSelectedStudentIds, setBulkSelectedStudentIds] = useState<string[]>([]);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const [homeroomOpen, setHomeroomOpen] = useState(false);
  const [homeroomTeacherId, setHomeroomTeacherId] = useState<string>('');
  const [homeroomTeacherName, setHomeroomTeacherName] = useState('');
  const [homeroomTeacherNip, setHomeroomTeacherNip] = useState('');
  const [savingHomeroom, setSavingHomeroom] = useState(false);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [audits, setAudits] = useState<AttendanceAuditLogEntry[]>([]);

  const [importOpen, setImportOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importPreview, setImportPreview] =
    useState<AttendanceImportPreviewResponse | null>(null);
  const [selectedImportSheets, setSelectedImportSheets] = useState<string[]>([]);
  const [createMissingEkskul, setCreateMissingEkskul] = useState(false);
  const [committingImport, setCommittingImport] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingAllExcel, setExportingAllExcel] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  useEffect(() => {
    setLocalData(data);
    pendingMapRef.current.clear();
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, [data]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const flushPendingChanges = useCallback(async () => {
    if (pendingMapRef.current.size === 0) return;
    const batch = Array.from(pendingMapRef.current.values());
    pendingMapRef.current.clear();

    const byDate = new Map<string, Record<string, AttendanceStudentEntry>>();
    for (const item of batch) {
      const existing = byDate.get(item.date) || {};
      existing[item.studentId] = item.entry;
      byDate.set(item.date, existing);
    }

    const changes = Array.from(byDate.entries()).map(([date, entries]) => ({
      date,
      entries,
    }));

    setSavingAuto(true);
    setActionError(null);
    try {
      await onSaveChanges(changes);
      setSavedNotice('Tersimpan otomatis ke database');
      window.setTimeout(() => {
        setSavedNotice((prev) =>
          prev === 'Tersimpan otomatis ke database' ? null : prev
        );
      }, 2400);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan absensi.'
      );
    } finally {
      setSavingAuto(false);
    }
  }, [onSaveChanges]);

  const scheduleAutoSave = useCallback(
    (date: string, studentId: string, status: AttendanceStatus, note: string) => {
      pendingMapRef.current.set(`${date}::${studentId}`, {
        date,
        studentId,
        entry: { status, note },
      });
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void flushPendingChanges();
      }, 550);
    },
    [flushPendingChanges]
  );

  const handleCellUpdate = (
    studentId: string,
    date: string,
    nextStatus: AttendanceStatus,
    nextNote?: string
  ) => {
    setLocalData((prev) => {
      if (!prev) return prev;
      let totalHadir = 0;
      let totalSakit = 0;
      let totalIzin = 0;
      let totalAlpa = 0;
      let totalBelum = 0;

      const updatedStudents = prev.students.map((st) => {
        if (st.id !== studentId) {
          totalHadir += st.totals.hadir;
          totalSakit += st.totals.sakit;
          totalIzin += st.totals.izin;
          totalAlpa += st.totals.alpa;
          totalBelum += st.totals.belum;
          return st;
        }
        const resolvedNote =
          typeof nextNote === 'string' ? nextNote : st.notes[date] || '';
        const nextStatuses: Record<string, MonthlyCellStatus> = {
          ...st.statuses,
          [date]: nextStatus,
        };
        const nextNotes = {
          ...st.notes,
          [date]: resolvedNote,
        };
        const totals = recomputeStudentRowTotals(nextStatuses, prev.days, todayIso);
        totalHadir += totals.hadir;
        totalSakit += totals.sakit;
        totalIzin += totals.izin;
        totalAlpa += totals.alpa;
        totalBelum += totals.belum;

        scheduleAutoSave(date, studentId, nextStatus, resolvedNote);
        return {
          ...st,
          statuses: nextStatuses,
          notes: nextNotes,
          totals,
        };
      });

      const recorded = totalHadir + totalSakit + totalIzin + totalAlpa;
      const attendanceRate =
        recorded > 0 ? Math.round((totalHadir / recorded) * 1000) / 10 : 0;

      return {
        ...prev,
        students: updatedStudents,
        summary: {
          ...prev.summary,
          totalHadir,
          totalSakit,
          totalIzin,
          totalAlpa,
          totalBelum,
          attendanceRate,
        },
      };
    });
  };

  const handleCycleCell = (
    studentId: string,
    date: string,
    currentStatus: MonthlyCellStatus
  ) => {
    const order: AttendanceStatus[] = ['H', 'S', 'I', 'A', ''];
    const cur =
      currentStatus === 'H' ||
      currentStatus === 'S' ||
      currentStatus === 'I' ||
      currentStatus === 'A'
        ? currentStatus
        : '';
    const idx = order.indexOf(cur);
    const next = order[(idx + 1) % order.length];
    handleCellUpdate(studentId, date, next);
  };

  const openBulkModal = () => {
    if (!localData) return;
    const defaultDay = localData.days.find((d) => d.date === todayIso)?.date || localData.days[0]?.date || `${month}-01`;
    setBulkDateFrom(defaultDay);
    setBulkDateTo(defaultDay);
    setBulkStatus('H');
    setBulkNote('');
    setBulkOverwrite(true);
    setBulkSelectedStudentIds(localData.students.map((s) => s.id));
    setBulkOpen(true);
  };

  const handleSubmitBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localData || !bulkDateFrom) return;
    const endDate = bulkDateTo && bulkDateTo >= bulkDateFrom ? bulkDateTo : bulkDateFrom;
    const dates = localData.days
      .filter((d) => d.date >= bulkDateFrom && d.date <= endDate && !d.isHoliday)
      .map((d) => d.date);
    const fallbackDates =
      dates.length > 0
        ? dates
        : localData.days
            .filter((d) => d.date >= bulkDateFrom && d.date <= endDate)
            .map((d) => d.date);

    if (fallbackDates.length === 0) {
      setActionError('Rentang tanggal tidak cocok dengan bulan yang dipilih.');
      return;
    }

    setBulkSubmitting(true);
    setActionError(null);
    try {
      const res = await saveBulkAttendance({
        targetType: mode,
        rombel: mode === 'CLASS' ? localData.selectedRombel : undefined,
        ekskulId: mode === 'EXTRACURRICULAR' ? localData.ekskul?.id : undefined,
        dates: fallbackDates,
        studentIds: bulkSelectedStudentIds,
        status: bulkStatus,
        note: bulkNote.trim(),
        overwriteExisting: bulkOverwrite,
      });
      setBulkOpen(false);
      setSavedNotice(
        `Input massal berhasil diterapkan ke ${res.appliedCount} sel (${res.updatedDates} tanggal).`
      );
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memproses input massal.'
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  const openHomeroomModal = () => {
    if (!localData) return;
    setHomeroomTeacherId(localData.waliKelas.teacherId || '');
    setHomeroomTeacherName(localData.waliKelas.teacherName || '');
    setHomeroomTeacherNip(localData.waliKelas.teacherNip || '');
    setHomeroomOpen(true);
  };

  const handleSaveHomeroomForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localData || !onSaveHomeroom) return;
    setSavingHomeroom(true);
    setActionError(null);
    try {
      await onSaveHomeroom({
        rombel: localData.selectedRombel,
        teacherId: homeroomTeacherId || null,
        teacherName: homeroomTeacherName.trim(),
        teacherNip: homeroomTeacherNip.trim(),
      });
      setHomeroomOpen(false);
      setSavedNotice('Wali kelas berhasil diperbarui.');
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan wali kelas.'
      );
    } finally {
      setSavingHomeroom(false);
    }
  };

  const openAuditModal = async () => {
    setAuditOpen(true);
    setAuditLoading(true);
    try {
      const rows = await getAttendanceAudits({
        targetType: mode,
        targetId: selectedTargetId || undefined,
        limit: 80,
      });
      setAudits(rows);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memuat riwayat aktivitas.'
      );
    } finally {
      setAuditLoading(false);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportLoading(true);
    setActionError(null);
    try {
      const preview = await previewAttendanceExcelImport({
        file,
        fallbackMonth: month,
      });
      setImportPreview(preview);
      setSelectedImportSheets(
        preview.sheets
          .filter((s) => s.entriesCount > 0)
          .map((s) => s.sheetName)
      );
      setImportOpen(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal membaca file Excel.'
      );
    } finally {
      setImportLoading(false);
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview || selectedImportSheets.length === 0) return;
    setCommittingImport(true);
    setActionError(null);
    try {
      const res = await commitAttendanceExcelImport({
        previewId: importPreview.previewId,
        sheetNames: selectedImportSheets,
        createMissingEkskul,
      });
      setImportOpen(false);
      setImportPreview(null);
      setSavedNotice(
        `Berhasil mengimpor ${res.importedSheets} sheet (${res.importedEntries} catatan kehadiran).`
      );
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan hasil impor.'
      );
    } finally {
      setCommittingImport(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!localData) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return localData.students;
    return localData.students.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.nipd.toLowerCase().includes(q)
    );
  }, [localData, searchQuery]);

  const handleShareWa = () => {
    if (!localData) return;
    const isEkskul = mode === 'EXTRACURRICULAR';
    const titleLabel = isEkskul
      ? `REKAP KEHADIRAN EKSTRAKURIKULER ${localData.ekskul?.name || localData.selectedRombel}`
      : `REKAP KEHADIRAN SISWA KELAS ${localData.selectedRombel}`;
    const topAbsent = localData.students
      .filter((s) => s.totals.sakit + s.totals.izin + s.totals.alpa > 0)
      .slice(0, 10)
      .map(
        (s) =>
          `• ${s.nama}: H=${s.totals.hadir}, S=${s.totals.sakit}, I=${s.totals.izin}, A=${s.totals.alpa}`
      );
    const msg = formatWhatsAppReport({
      title: titleLabel,
      schoolName: localData.context.schoolName,
      subtitle: `${formatIndonesianMonth(localData.month)} · TA ${localData.context.academicYear} · Semester ${localData.context.semester}`,
      lines: [
        `Jumlah Peserta: ${localData.summary.totalStudents} (L: ${localData.summary.male}, P: ${localData.summary.female})`,
        `Total Hadir: ${localData.summary.totalHadir} | Sakit: ${localData.summary.totalSakit} | Izin: ${localData.summary.totalIzin} | Alpa: ${localData.summary.totalAlpa}`,
        `Belum Diisi: ${localData.summary.totalBelum} | Persentase Kehadiran: ${localData.summary.attendanceRate}%`,
        ...(topAbsent.length > 0 ? ['', 'Catatan Sakit/Izin/Alpa:', ...topAbsent] : []),
      ],
      footer: 'Daftar Hadir Dapodik',
    });
    setSharePayload({
      title: 'Kirim Rekap Kehadiran ke WhatsApp',
      subtitle: `${localData.selectedRombel} · ${formatIndonesianMonth(localData.month)}`,
      message: msg,
      downloadFilename: `absensi-${localData.selectedRombel}-${localData.month}`,
    });
  };

  const monthLabel = formatIndonesianMonth(localData?.month || month);
  const isEkskul = mode === 'EXTRACURRICULAR';

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              {isEkskul ? 'Kegiatan Ekstrakurikuler' : 'Kelas / Rombel'}
            </label>
            {targetOptions.length > 0 && onTargetChange ? (
              <select
                value={selectedTargetId}
                onChange={(e) => onTargetChange(e.target.value)}
                disabled={loading || (!canManageAllTargets && targetOptions.length <= 1)}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              >
                {targetOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 flex items-center">
                {localData?.selectedRombel || '—'}
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Bulan &amp; Tahun
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && onMonthChange(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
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
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="5">5 Hari (Senin–Jumat)</option>
              <option value="6">6 Hari (Senin–Sabtu)</option>
              <option value="7">7 Hari (Penuh)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Cari Siswa / NISN / NIPD
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama atau NISN..."
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {extraControls}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openBulkModal}
              disabled={!localData || localData.students.length === 0}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Input Massal
            </button>

            <button
              type="button"
              onClick={() =>
                setInputMode((m) => (m === 'DROPDOWN' ? 'CYCLE' : 'DROPDOWN'))
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              {inputMode === 'DROPDOWN'
                ? 'Mode: Pilih Dropdown'
                : 'Mode: Klik Cepat H/S/I/A'}
            </button>

            <button
              type="button"
              onClick={() => setShowRecapCols((v) => !v)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#1D63D8]" />
              {showRecapCols ? 'Sembunyikan Kolom Rekap' : 'Tampilkan Kolom Rekap'}
            </button>

            {mode === 'CLASS' && canManageAllTargets && onSaveHomeroom && localData && (
              <button
                type="button"
                onClick={openHomeroomModal}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-bold text-[#1D63D8] cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Atur Wali Kelas
              </button>
            )}

            <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              {importLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>Impor Excel</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleSelectImportFile(e)}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => void openAuditModal()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-slate-600" />
              Riwayat
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!localData || exportingExcel}
              onClick={async () => {
                setExportingExcel(true);
                try {
                  await onDownloadExcel({ includeRecap: showRecapCols });
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : 'Gagal mengunduh Excel.'
                  );
                } finally {
                  setExportingExcel(false);
                }
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {exportingExcel ? 'Mengunduh...' : 'Excel (.xlsx)'}
            </button>

            <button
              type="button"
              disabled={!localData || exportingAllExcel}
              onClick={async () => {
                setExportingAllExcel(true);
                try {
                  await downloadAllAttendanceSheetsExcel({
                    month,
                    schoolDays: schoolDaysMode,
                    includeRecap: showRecapCols,
                  });
                } catch (err) {
                  setActionError(
                    err instanceof Error
                      ? err.message
                      : 'Gagal mengunduh seluruh sheet Excel.'
                  );
                } finally {
                  setExportingAllExcel(false);
                }
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#1D63D8]" />
              {exportingAllExcel ? 'Menyiapkan...' : 'Semua Sheet'}
            </button>

            <button
              type="button"
              disabled={!localData}
              onClick={() =>
                localData &&
                generateMonthlyAttendancePdf(localData, {
                  includeRecapCols: showRecapCols,
                  paperSize: paperSize || localData.context.paperSize,
                })
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-[#17325C] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              PDF
            </button>

            <button
              type="button"
              disabled={!localData}
              onClick={handleShareWa}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WA
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Notifications */}
      {(errorMsg || actionError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError || errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {(savingAuto || savedNotice) && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800"
        >
          {savingAuto ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              <span>Menyimpan perubahan ke database...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{savedNotice}</span>
            </>
          )}
        </div>
      )}

      {/* Summary Stats */}
      {localData && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div className="rounded-xl bg-white border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Peserta</div>
            <div className="text-base font-extrabold text-[#17325C] tabular-nums">
              {localData.summary.totalStudents}{' '}
              <span className="text-[11px] font-semibold text-slate-500">
                (L {localData.summary.male} · P {localData.summary.female})
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2">
            <div className="text-[11px] font-bold text-emerald-700 uppercase">Hadir (H)</div>
            <div className="text-base font-extrabold text-emerald-800 tabular-nums">
              {localData.summary.totalHadir}
            </div>
          </div>
          <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2">
            <div className="text-[11px] font-bold text-amber-800 uppercase">Sakit (S)</div>
            <div className="text-base font-extrabold text-amber-900 tabular-nums">
              {localData.summary.totalSakit}
            </div>
          </div>
          <div className="rounded-xl bg-blue-50/80 border border-blue-200 px-3 py-2">
            <div className="text-[11px] font-bold text-blue-800 uppercase">Izin (I)</div>
            <div className="text-base font-extrabold text-blue-900 tabular-nums">
              {localData.summary.totalIzin}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/80 border border-rose-200 px-3 py-2">
            <div className="text-[11px] font-bold text-rose-800 uppercase">Alpa (A)</div>
            <div className="text-base font-extrabold text-rose-900 tabular-nums">
              {localData.summary.totalAlpa}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-bold text-slate-600 uppercase">
              Kehadiran · Belum Diisi
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              {localData.summary.attendanceRate}%{' '}
              <span className="text-[11px] font-semibold text-slate-500">
                ({localData.summary.totalBelum} blm)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Dapodik Reference Table Card */}
      {loading && !localData ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
          <span className="text-sm font-medium">Memuat daftar hadir Dapodik...</span>
        </div>
      ) : localData ? (
        <section className="rounded-2xl bg-white border border-slate-300 shadow-xs overflow-hidden">
          {/* Exact Dapodik Identity Header */}
          <div className="px-4 py-4 border-b border-slate-300 bg-white space-y-1 text-center font-serif">
            <h2 className="text-sm sm:text-base font-bold tracking-wide text-slate-950 uppercase">
              {isEkskul ? 'DAFTAR HADIR PESERTA EKSTRAKURIKULER' : 'DAFTAR HADIR SISWA'}
            </h2>
            <p className="text-sm sm:text-base font-bold text-slate-950 uppercase">
              {(localData.context.schoolName || 'SEKOLAH').toUpperCase()}
            </p>
            <p className="text-xs sm:text-sm font-bold text-slate-900 uppercase">
              TAHUN PELAJARAN {localData.context.academicYear || '2026/2027'}
            </p>
            <div className="pt-2 text-left text-xs sm:text-[13px] font-bold text-slate-900">
              {isEkskul ? (
                <>
                  Jenis Kegiatan: Ekstrakurikuler - Nama Ekstrakurikuler:{' '}
                  {localData.ekskul?.name || localData.selectedRombel || '-'} - Semester{' '}
                  {localData.context.semester || 'Ganjil'} - Pembina:{' '}
                  {localData.ekskul?.pembinaName || localData.waliKelas.teacherName || 'Belum ditentukan'}
                </>
              ) : (
                <>
                  Jenis Rombel: Kelas Utama - Nama Rombel:{' '}
                  {localData.selectedRombel || '-'} - Semester{' '}
                  {localData.context.semester || 'Ganjil'} - Wali Kelas:{' '}
                  {localData.waliKelas.teacherName || 'Belum ditentukan'}
                </>
              )}
            </div>
          </div>

          {/* Interactive Dapodik Matrix */}
          {localData.students.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {isEkskul
                ? 'Belum ada peserta terdaftar pada ekstrakurikuler ini.'
                : 'Belum ada siswa aktif pada rombel ini.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-slate-900 tabular-nums">
                <thead>
                  {/* Row 1 */}
                  <tr className="bg-[#D9D9D9] text-slate-950 font-bold">
                    <th
                      colSpan={2}
                      className="border border-slate-500 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#D9D9D9]"
                    >
                      NOMOR
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-500 px-2.5 py-1.5 text-center sticky left-[204px] z-20 bg-[#D9D9D9] min-w-[230px]"
                    >
                      NAMA SISWA
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-500 px-1.5 py-1.5 text-center sticky left-[434px] z-20 bg-[#D9D9D9] min-w-[38px]"
                    >
                      L/P
                    </th>
                    <th
                      colSpan={localData.days.length}
                      className="border border-slate-500 px-2 py-1.5 text-center"
                    >
                      Bulan {monthLabel}
                    </th>
                    {showRecapCols && (
                      <th
                        colSpan={6}
                        className="border border-slate-500 px-2 py-1.5 text-center"
                      >
                        REKAPITULASI
                      </th>
                    )}
                  </tr>

                  {/* Row 2 */}
                  <tr className="bg-[#D9D9D9] text-slate-950 font-bold">
                    <th
                      rowSpan={2}
                      className="border border-slate-500 px-1.5 py-1 text-center sticky left-0 z-20 bg-[#D9D9D9] w-[44px] min-w-[44px]"
                    >
                      URUT
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-500 px-2 py-1 text-center sticky left-[44px] z-20 bg-[#D9D9D9] w-[160px] min-w-[160px]"
                    >
                      NISN / NIS
                    </th>
                    <th
                      colSpan={localData.days.length}
                      className="border border-slate-500 px-2 py-1 text-center"
                    >
                      Tanggal
                    </th>
                    {showRecapCols && (
                      <>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[32px]">
                          H
                        </th>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[32px]">
                          S
                        </th>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[32px]">
                          I
                        </th>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[32px]">
                          A
                        </th>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[42px]">
                          Blm
                        </th>
                        <th rowSpan={2} className="border border-slate-500 px-1.5 py-1 text-center min-w-[46px]">
                          %
                        </th>
                      </>
                    )}
                  </tr>

                  {/* Row 3: 1..daysInMonth */}
                  <tr className="bg-[#D9D9D9] text-slate-950 font-bold">
                    {localData.days.map((d) => (
                      <th
                        key={d.date}
                        title={`${d.weekdayShort}, ${d.date}${d.isHoliday ? ' (Hari Libur)' : ''}`}
                        className={`border border-slate-500 px-0.5 py-1 text-center min-w-[34px] ${
                          d.isHoliday ? 'text-rose-700 bg-rose-100/70' : ''
                        } ${d.date === todayIso ? 'ring-1 ring-inset ring-blue-600' : ''}`}
                      >
                        <div>{d.day}</div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredStudents.map((student, idx) => (
                    <tr key={student.id} className="hover:bg-blue-50/40">
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-medium sticky left-0 z-10 bg-white w-[44px] min-w-[44px]">
                        {student.noUrut || idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono text-[11px] sticky left-[44px] z-10 bg-white w-[160px] min-w-[160px] whitespace-nowrap">
                        {formatNisnNis(student.nisn, student.nipd)}
                      </td>
                      <td className="border border-slate-400 px-2.5 py-1 text-left font-semibold sticky left-[204px] z-10 bg-white min-w-[230px] whitespace-nowrap">
                        {student.nama}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center sticky left-[434px] z-10 bg-white min-w-[38px]">
                        {(student.jk || '').toUpperCase()}
                      </td>

                      {localData.days.map((d) => {
                        const rawVal = student.statuses[d.date] ?? '';
                        const selectVal: AttendanceStatus =
                          rawVal === 'H' || rawVal === 'S' || rawVal === 'I' || rawVal === 'A'
                            ? rawVal
                            : '';
                        const hasNote = Boolean((student.notes[d.date] || '').trim());

                        return (
                          <td
                            key={d.date}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setNoteModal({
                                studentId: student.id,
                                studentName: student.nama,
                                date: d.date,
                                status: selectVal,
                                note: student.notes[d.date] || '',
                              });
                            }}
                            className={`border border-slate-400 p-0 text-center relative min-w-[34px] ${cellSelectStyle(
                              rawVal,
                              d.isHoliday
                            )}`}
                          >
                            {inputMode === 'DROPDOWN' ? (
                              <select
                                aria-label={`Absensi ${student.nama} tanggal ${d.day}`}
                                value={selectVal}
                                onChange={(e) =>
                                  handleCellUpdate(
                                    student.id,
                                    d.date,
                                    e.target.value as AttendanceStatus
                                  )
                                }
                                className="w-full h-7 bg-transparent text-center text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 cursor-pointer appearance-none px-0.5"
                              >
                                <option value=""> </option>
                                <option value="H">H</option>
                                <option value="S">S</option>
                                <option value="I">I</option>
                                <option value="A">A</option>
                              </select>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCycleCell(student.id, d.date, rawVal)
                                }
                                className="w-full h-7 text-[11px] font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600"
                              >
                                {rawVal === 'LIBUR' ? '-' : selectVal || ''}
                              </button>
                            )}
                            {hasNote && (
                              <button
                                type="button"
                                title={`Catatan: ${student.notes[d.date]}`}
                                onClick={() =>
                                  setNoteModal({
                                    studentId: student.id,
                                    studentName: student.nama,
                                    date: d.date,
                                    status: selectVal,
                                    note: student.notes[d.date] || '',
                                  })
                                }
                                className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-600 cursor-pointer"
                              />
                            )}
                          </td>
                        );
                      })}

                      {showRecapCols && (
                        <>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-bold text-emerald-700">
                            {student.totals.hadir}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-bold text-amber-800">
                            {student.totals.sakit}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-bold text-blue-800">
                            {student.totals.izin}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-bold text-rose-700">
                            {student.totals.alpa}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center text-slate-600">
                            {student.totals.belum}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-bold text-slate-900">
                            {student.totals.percentage}%
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Legend */}
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                <strong className="text-emerald-700">H</strong> = Hadir
              </span>
              <span>
                <strong className="text-amber-800">S</strong> = Sakit
              </span>
              <span>
                <strong className="text-blue-800">I</strong> = Izin
              </span>
              <span>
                <strong className="text-rose-700">A</strong> = Alpa
              </span>
              <span>
                <strong>Kosong</strong> = Belum diisi (tidak otomatis Hadir/Alpa)
              </span>
            </div>
            <span className="text-slate-500">
              Klik kanan pada sel tanggal untuk menambahkan keterangan / koreksi.
            </span>
          </div>
        </section>
      ) : null}

      {/* Note & Correction Modal */}
      <ModalShell
        isOpen={Boolean(noteModal)}
        onClose={() => setNoteModal(null)}
        title="Koreksi & Keterangan Absensi"
        subtitle={noteModal ? `${noteModal.studentName} · ${noteModal.date}` : ''}
        titleId="attendance-note-modal"
        maxWidthClass="max-w-md"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <Pencil className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNoteModal(null)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                if (!noteModal) return;
                handleCellUpdate(
                  noteModal.studentId,
                  noteModal.date,
                  noteModal.status,
                  noteModal.note
                );
                setNoteModal(null);
              }}
              className="min-h-[38px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Terapkan &amp; Simpan
            </button>
          </div>
        }
      >
        {noteModal && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Status Kehadiran
              </label>
              <select
                value={noteModal.status}
                onChange={(e) =>
                  setNoteModal((prev) =>
                    prev
                      ? { ...prev, status: e.target.value as AttendanceStatus }
                      : prev
                  )
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Belum Diisi (Kosong)</option>
                <option value="H">H — Hadir</option>
                <option value="S">S — Sakit</option>
                <option value="I">I — Izin</option>
                <option value="A">A — Alpa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Keterangan Tambahan / Alasan Koreksi
              </label>
              <textarea
                rows={3}
                value={noteModal.note}
                onChange={(e) =>
                  setNoteModal((prev) =>
                    prev ? { ...prev, note: e.target.value } : prev
                  )
                }
                placeholder="Contoh: Surat keterangan dokter / Izin keluarga"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </ModalShell>

      {/* Bulk Input Modal */}
      <ModalShell
        isOpen={bulkOpen}
        onClose={() => !bulkSubmitting && setBulkOpen(false)}
        title="Input Absensi Massal"
        subtitle={localData ? `${localData.selectedRombel} · ${monthLabel}` : ''}
        titleId="attendance-bulk-modal"
        maxWidthClass="max-w-lg"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <CalendarDays className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={bulkSubmitting}
              onClick={() => setBulkOpen(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="bulk-attendance-form"
              disabled={bulkSubmitting || bulkSelectedStudentIds.length === 0}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-50 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {bulkSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Terapkan ke {bulkSelectedStudentIds.length} Siswa
            </button>
          </div>
        }
      >
        <form id="bulk-attendance-form" onSubmit={handleSubmitBulk} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dari Tanggal
              </label>
              <input
                type="date"
                required
                value={bulkDateFrom}
                onChange={(e) => setBulkDateFrom(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sampai Tanggal
              </label>
              <input
                type="date"
                required
                value={bulkDateTo}
                onChange={(e) => setBulkDateTo(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Status Kehadiran
              </label>
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as AttendanceStatus)}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="H">H — Hadir</option>
                <option value="S">S — Sakit</option>
                <option value="I">I — Izin</option>
                <option value="A">A — Alpa</option>
                <option value="">Kosongkan (Belum Diisi)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Keterangan (Opsional)
              </label>
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="Misal: Kegiatan sekolah"
                className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkOverwrite}
              onChange={(e) => setBulkOverwrite(e.target.checked)}
              className="rounded border-slate-300"
            />
            Timpa status tanggal yang sudah terisi sebelumnya
          </label>

          <div className="border border-slate-200 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Pilih Peserta ({bulkSelectedStudentIds.length})</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    localData &&
                    setBulkSelectedStudentIds(localData.students.map((s) => s.id))
                  }
                  className="text-[#1D63D8] hover:underline cursor-pointer"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setBulkSelectedStudentIds([])}
                  className="text-slate-500 hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
              {(localData?.students || []).map((s) => {
                const checked = bulkSelectedStudentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex items-center gap-2 py-1.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setBulkSelectedStudentIds((prev) => [...prev, s.id]);
                        } else {
                          setBulkSelectedStudentIds((prev) =>
                            prev.filter((id) => id !== s.id)
                          );
                        }
                      }}
                    />
                    <span className="font-semibold text-slate-800">{s.nama}</span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {s.nisn || s.nipd}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Homeroom Teacher Modal */}
      <ModalShell
        isOpen={homeroomOpen}
        onClose={() => !savingHomeroom && setHomeroomOpen(false)}
        title={`Wali Kelas ${localData?.selectedRombel || ''}`}
        subtitle="Pilih dari Data Guru agar otomatis sinkron dengan absensi dan cetak."
        titleId="homeroom-modal"
        maxWidthClass="max-w-md"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <UserCheck className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHomeroomOpen(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="homeroom-assign-form"
              disabled={savingHomeroom}
              className="min-h-[38px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {savingHomeroom ? 'Menyimpan...' : 'Simpan Wali Kelas'}
            </button>
          </div>
        }
      >
        <form id="homeroom-assign-form" onSubmit={handleSaveHomeroomForm} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Pilih dari Data Guru
            </label>
            <select
              value={homeroomTeacherId}
              onChange={(e) => {
                const tid = e.target.value;
                setHomeroomTeacherId(tid);
                const found = teachers.find((t) => t.id === tid);
                if (found) {
                  setHomeroomTeacherName(found.nama);
                  setHomeroomTeacherNip(found.nip || '');
                }
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Isi Manual / Pilih Guru --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama} {t.nip ? `(NIP. ${t.nip})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Wali Kelas
            </label>
            <input
              type="text"
              required
              value={homeroomTeacherName}
              onChange={(e) => setHomeroomTeacherName(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              NIP Wali Kelas
            </label>
            <input
              type="text"
              value={homeroomTeacherNip}
              onChange={(e) => setHomeroomTeacherNip(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
        </form>
      </ModalShell>

      {/* Audit History Modal */}
      <ModalShell
        isOpen={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Riwayat Aktivitas Absensi"
        subtitle="Catatan pengisian, koreksi, input massal, dan impor Excel"
        titleId="attendance-audit-modal"
        maxWidthClass="max-w-2xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center">
            <History className="w-4 h-4" />
          </div>
        }
        footer={
          <button
            type="button"
            onClick={() => setAuditOpen(false)}
            className="min-h-[38px] rounded-xl bg-[#1D63D8] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            Tutup
          </button>
        }
      >
        {auditLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Memuat riwayat aktivitas...
          </div>
        ) : audits.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Belum ada riwayat perubahan absensi.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {audits.map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {a.actorName}{' '}
                    <span className="font-normal text-slate-500">({a.actorRole})</span> ·{' '}
                    <span className="text-[#1D63D8]">{a.targetName}</span>
                  </div>
                  <p className="text-slate-700">{a.details}</p>
                </div>
                <div className="text-right shrink-0 text-[11px] text-slate-500">
                  <div>{a.date}</div>
                  <div>{new Date(a.timestamp).toLocaleString('id-ID')}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalShell>

      {/* Multi-Sheet Excel Import Preview Modal */}
      <ModalShell
        isOpen={importOpen}
        onClose={() => !committingImport && setImportOpen(false)}
        title="Pratinjau Impor Excel Dapodik Multi-Sheet"
        subtitle={importPreview ? `${importPreview.filename} · ${importPreview.totalSheets} sheet terdeteksi` : ''}
        titleId="attendance-import-modal"
        maxWidthClass="max-w-2xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
            <Upload className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={committingImport}
              onClick={() => setImportOpen(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={committingImport || selectedImportSheets.length === 0}
              onClick={() => void handleCommitImport()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {committingImport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Impor {selectedImportSheets.length} Sheet Terpilih
            </button>
          </div>
        }
      >
        {importPreview && (
          <div className="space-y-3">
            {canManageAllTargets && (
              <label className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#17325C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createMissingEkskul}
                  onChange={(e) => setCreateMissingEkskul(e.target.checked)}
                />
                Daftarkan otomatis sheet Ekstrakurikuler yang belum ada di Data Ekstrakurikuler
              </label>
            )}

            <div className="max-h-80 overflow-y-auto space-y-2">
              {importPreview.sheets.map((sh) => {
                const checked = selectedImportSheets.includes(sh.sheetName);
                return (
                  <label
                    key={sh.sheetName}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs cursor-pointer hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={sh.entriesCount === 0}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedImportSheets((p) => [...p, sh.sheetName]);
                          } else {
                            setSelectedImportSheets((p) =>
                              p.filter((s) => s !== sh.sheetName)
                            );
                          }
                        }}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-bold text-slate-900">
                          {sh.sheetName}{' '}
                          <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {sh.detectedType === 'EXTRACURRICULAR' ? 'Ekskul' : 'Kelas'} ·{' '}
                            {sh.targetName}
                          </span>
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          Bulan: {sh.month} · Cocok: {sh.matchedStudentsCount}/{sh.totalRows} siswa ·{' '}
                          <strong>{sh.entriesCount} sel absensi</strong>
                        </div>
                        {!sh.matchedTargetExists && sh.detectedType === 'EXTRACURRICULAR' && (
                          <div className="text-amber-700 font-semibold mt-0.5">
                            Ekstrakurikuler belum terdaftar di aplikasi.
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setSelectedImportSheets((p) =>
                          p.includes(sh.sheetName)
                            ? p.filter((x) => x !== sh.sheetName)
                            : [...p, sh.sheetName]
                        );
                      }}
                      className="text-slate-400"
                    >
                      <X className="w-3.5 h-3.5 hidden" />
                    </button>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
