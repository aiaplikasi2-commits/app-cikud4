import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileWarning,
  HeartPulse,
  Loader2,
  MessageCircle,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  GuestVisitorType,
  GuestLogRecord,
  IncidentCategory,
  IncidentLogRecord,
  SchoolDocCategory,
  SchoolDocumentRecord,
  StaffAttendanceStatus,
} from '../types/schoolOps';
import type { StudentListItem } from '../types/student';
import {
  createGuestLog,
  createIncidentLog,
  deleteGuestLog,
  deleteIncidentLog,
  deleteSchoolDocument,
  downloadOrViewSchoolDocument,
  downloadStaffAttendanceExcel,
  getStaffAttendanceSheet,
  listGuestLogs,
  listIncidentLogs,
  listSchoolDocuments,
  saveStaffAttendanceSheet,
  uploadSchoolDocument,
} from '../lib/schoolOpsApi';
import { listStudents } from '../lib/studentApi';
import {
  downloadWorkbookXlsx,
  formatWhatsAppReport,
} from '../lib/exportAndShare';
import {
  generateDefaultLetterNumber,
  syncStandardLetterNumberDate,
} from '../lib/letterHelpers';
import { ModalShell } from './ModalShell';
import {
  WhatsAppShareModal,
  type WhatsAppSharePayload,
} from './WhatsAppShareModal';

interface SchoolOpsPageProps {
  onBack: () => void;
  userRole: 'OPERATOR' | 'GURU';
  schoolName?: string;
  academicYear?: string;
}

type SchoolOpsTab = 'PIKET_PTK' | 'TAMU_UKS' | 'BRANKAS_ARSIP';

const STAFF_STATUS_OPTIONS: Array<{
  value: StaffAttendanceStatus | '';
  label: string;
}> = [
  { value: '', label: 'Belum Diisi' },
  { value: 'HADIR', label: 'Hadir' },
  { value: 'DINAS_LUAR', label: 'Dinas Luar' },
  { value: 'SAKIT', label: 'Sakit' },
  { value: 'IZIN', label: 'Izin' },
  { value: 'CUTI', label: 'Cuti' },
];

const VISITOR_TYPES: Array<{ value: GuestVisitorType; label: string }> = [
  { value: 'PENGAWAS', label: 'Pengawas Sekolah' },
  { value: 'DINAS', label: 'Dinas / Instansi' },
  { value: 'WALI_MURID', label: 'Wali Murid' },
  { value: 'TAMU_UMUM', label: 'Tamu Umum' },
];

const INCIDENT_CATEGORIES: Array<{ value: IncidentCategory; label: string }> = [
  { value: 'UKS_KESEHATAN', label: 'UKS & Kesehatan' },
  { value: 'KEDISIPLINAN', label: 'Kedisiplinan' },
  { value: 'PRESTASI', label: 'Catatan Prestasi' },
  { value: 'KONSELING', label: 'Bimbingan / Konseling' },
  { value: 'LAINNYA', label: 'Kejadian Lainnya' },
];

const DOC_CATEGORIES: Array<{ value: SchoolDocCategory; label: string }> = [
  { value: 'SK_SEKOLAH', label: 'SK & Surat Keputusan' },
  { value: 'AKREDITASI', label: 'Akreditasi & Mutu' },
  { value: 'KURIKULUM_JADWAL', label: 'Kurikulum & Jadwal' },
  { value: 'KEPEGAWAIAN', label: 'Kepegawaian & PTK' },
  { value: 'KESISWAAN', label: 'Kesiswaan' },
  { value: 'SARPRAS_KEUANGAN', label: 'Sarpras & Keuangan' },
  { value: 'LAINNYA', label: 'Dokumen Lainnya' },
];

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
    // Fallback
  }
  return new Date().toISOString().slice(0, 10);
}

function getNowTimeJakarta(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '07:00';
  }
}

function formatBytes(size: number): string {
  if (!size) return '0 KB';
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

export const SchoolOpsPage: React.FC<SchoolOpsPageProps> = ({
  onBack,
  userRole,
  schoolName = '',
  academicYear = '',
}) => {
  const isOperator = userRole === 'OPERATOR';
  const todayIso = getTodayJakartaIso();

  const [activeTab, setActiveTab] = useState<SchoolOpsTab>('PIKET_PTK');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tab 1: PTK Attendance & Piket
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [dutyNotes, setDutyNotes] = useState('');
  const [staffRows, setStaffRows] = useState<
    Array<{
      teacherId: string;
      teacherName: string;
      teacherNip: string;
      roleLabel: string;
      status: StaffAttendanceStatus | '';
      checkInTime: string;
      isDutyOfficer: boolean;
      note: string;
    }>
  >([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);
  const [exportingStaff, setExportingStaff] = useState(false);

  // Tab 2: Guestbook & Incidents
  const [guests, setGuests] = useState<GuestLogRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentLogRecord[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [loadingOps, setLoadingOps] = useState(false);
  const [guestSearch, setGuestSearch] = useState('');
  const [incidentCategoryFilter, setIncidentCategoryFilter] = useState('');

  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [guestForm, setGuestForm] = useState({
    visitDate: todayIso,
    visitTime: getNowTimeJakarta(),
    guestName: '',
    institution: '',
    visitorType: 'TAMU_UMUM' as GuestVisitorType,
    purpose: '',
    metWith: '',
    phone: '',
    notes: '',
  });
  const [savingGuest, setSavingGuest] = useState(false);

  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    incidentDate: todayIso,
    studentId: '',
    studentName: '',
    className: '',
    category: 'UKS_KESEHATAN' as IncidentCategory,
    title: '',
    description: '',
    handling: '',
  });
  const [savingIncident, setSavingIncident] = useState(false);

  // Tab 3: Document Vault
  const [documents, setDocuments] = useState<SchoolDocumentRecord[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docCategoryFilter, setDocCategoryFilter] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    title: '',
    category: 'SK_SEKOLAH' as SchoolDocCategory,
    documentNumber: '',
    documentDate: todayIso,
    academicYear: '',
    notes: '',
  });
  const [selectedDocFile, setSelectedDocFile] = useState<{
    originalName: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [deleteDocTarget, setDeleteDocTarget] =
    useState<SchoolDocumentRecord | null>(null);
  const [sharePayload, setSharePayload] =
    useState<WhatsAppSharePayload | null>(null);

  const loadStaffSheet = useCallback(async () => {
    setLoadingStaff(true);
    setErrorMsg(null);
    try {
      const data = await getStaffAttendanceSheet(selectedDate);
      const existingEntries = data.sheet?.entries || {};
      setDutyNotes(data.sheet?.dutyNotes || '');
      const merged = data.staff.map((st) => {
        const saved = existingEntries[st.id];
        return {
          teacherId: st.id,
          teacherName: st.nama,
          teacherNip: st.nip || '',
          roleLabel: st.roleLabel || 'Guru',
          status: (saved?.status || '') as StaffAttendanceStatus | '',
          checkInTime: saved?.checkInTime || '',
          isDutyOfficer: Boolean(saved?.isDutyOfficer),
          note: saved?.note || '',
        };
      });
      setStaffRows(merged);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat presensi harian PTK.'
      );
    } finally {
      setLoadingStaff(false);
    }
  }, [selectedDate]);

  const loadTamuUks = useCallback(async () => {
    setLoadingOps(true);
    setErrorMsg(null);
    try {
      const [g, inc] = await Promise.all([
        listGuestLogs(guestSearch.trim()),
        listIncidentLogs({ category: incidentCategoryFilter }),
      ]);
      setGuests(g);
      setIncidents(inc);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat buku tamu & catatan piket.'
      );
    } finally {
      setLoadingOps(false);
    }
  }, [guestSearch, incidentCategoryFilter]);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    setErrorMsg(null);
    try {
      const list = await listSchoolDocuments({
        category: docCategoryFilter,
        search: docSearch.trim(),
      });
      setDocuments(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat brankas dokumen.'
      );
    } finally {
      setLoadingDocs(false);
    }
  }, [docCategoryFilter, docSearch]);

  useEffect(() => {
    void loadStaffSheet();
  }, [loadStaffSheet]);

  useEffect(() => {
    if (activeTab === 'TAMU_UKS') {
      void loadTamuUks();
    } else if (activeTab === 'BRANKAS_ARSIP') {
      void loadDocuments();
    }
  }, [activeTab, loadTamuUks, loadDocuments]);

  useEffect(() => {
    void listStudents()
      .then((res) => setStudents(res.students))
      .catch(() => undefined);
  }, []);

  const staffStats = useMemo(() => {
    return {
      total: staffRows.length,
      hadir: staffRows.filter((r) => r.status === 'HADIR').length,
      piket: staffRows.filter((r) => r.isDutyOfficer).length,
      lainnya: staffRows.filter(
        (r) =>
          r.status === 'DINAS_LUAR' ||
          r.status === 'SAKIT' ||
          r.status === 'IZIN' ||
          r.status === 'CUTI'
      ).length,
    };
  }, [staffRows]);

  const handleMarkAllPresent = () => {
    const nowTime = getNowTimeJakarta();
    setStaffRows((prev) =>
      prev.map((row) => ({
        ...row,
        status: row.status || 'HADIR',
        checkInTime: row.checkInTime || nowTime,
      }))
    );
  };

  const handleSaveStaffSheet = async () => {
    setSavingStaff(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await saveStaffAttendanceSheet({
        date: selectedDate,
        dutyNotes: dutyNotes.trim(),
        entries: staffRows,
      });
      setSuccessMsg(
        `Presensi PTK & Guru Piket tanggal ${selectedDate} tersimpan dan tersinkron ke Dashboard TV.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan presensi PTK.'
      );
    } finally {
      setSavingStaff(false);
    }
  };

  const handleExportStaffExcel = async () => {
    setExportingStaff(true);
    setErrorMsg(null);
    try {
      await downloadStaffAttendanceExcel(selectedDate.slice(0, 7));
      setSuccessMsg('Rekap Excel presensi PTK bulanan berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor Excel PTK.'
      );
    } finally {
      setExportingStaff(false);
    }
  };

  const handleCreateGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestForm.guestName.trim() || !guestForm.purpose.trim()) return;
    setSavingGuest(true);
    setErrorMsg(null);
    try {
      await createGuestLog({
        ...guestForm,
        guestName: guestForm.guestName.trim(),
        purpose: guestForm.purpose.trim(),
      });
      setIsGuestModalOpen(false);
      setGuestForm({
        visitDate: todayIso,
        visitTime: getNowTimeJakarta(),
        guestName: '',
        institution: '',
        visitorType: 'TAMU_UMUM',
        purpose: '',
        metWith: '',
        phone: '',
        notes: '',
      });
      setSuccessMsg('Data kunjungan tamu berhasil dicatat.');
      await loadTamuUks();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan buku tamu.'
      );
    } finally {
      setSavingGuest(false);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentForm.studentName.trim() || !incidentForm.title.trim()) return;
    setSavingIncident(true);
    setErrorMsg(null);
    try {
      await createIncidentLog({
        ...incidentForm,
        studentName: incidentForm.studentName.trim(),
        title: incidentForm.title.trim(),
      });
      setIsIncidentModalOpen(false);
      setIncidentForm({
        incidentDate: todayIso,
        studentId: '',
        studentName: '',
        className: '',
        category: 'UKS_KESEHATAN',
        title: '',
        description: '',
        handling: '',
      });
      setSuccessMsg('Catatan kejadian / UKS berhasil disimpan.');
      await loadTamuUks();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan catatan kejadian / UKS.'
      );
    } finally {
      setSavingIncident(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran berkas maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    const allowed = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
    ];
    if (!allowed.includes(file.type)) {
      setErrorMsg('Format berkas harus PDF, PNG, JPG, atau WEBP.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedDocFile({
        originalName: file.name,
        mimeType: file.type,
        dataUrl: String(reader.result || ''),
      });
      if (!docForm.title.trim()) {
        setDocForm((p) => ({
          ...p,
          title: file.name.replace(/\.[^/.]+$/, ''),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.title.trim() || !selectedDocFile) return;
    setUploadingDoc(true);
    setErrorMsg(null);
    try {
      await uploadSchoolDocument({
        ...docForm,
        title: docForm.title.trim(),
        originalName: selectedDocFile.originalName,
        mimeType: selectedDocFile.mimeType,
        dataUrl: selectedDocFile.dataUrl,
      });
      setIsDocModalOpen(false);
      setSelectedDocFile(null);
      setDocForm({
        title: '',
        category: 'SK_SEKOLAH',
        documentNumber: '',
        documentDate: todayIso,
        academicYear: '',
        notes: '',
      });
      setSuccessMsg('Dokumen berhasil disimpan ke Brankas Arsip Sekolah.');
      await loadDocuments();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah dokumen.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleConfirmDeleteDoc = async () => {
    if (!deleteDocTarget) return;
    try {
      await deleteSchoolDocument(deleteDocTarget.id);
      setSuccessMsg(`Dokumen "${deleteDocTarget.title}" dihapus.`);
      setDeleteDocTarget(null);
      await loadDocuments();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus dokumen.'
      );
    }
  };

  return (
    <div className="py-5 sm:py-7 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer shrink-0"
            aria-label="Kembali ke Menu Utama"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#17325C]">
              Piket, Tamu &amp; Arsip
            </h1>
          </div>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs shrink-0 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('PIKET_PTK')}
            className={`h-9 min-w-[124px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              activeTab === 'PIKET_PTK'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Absen PTK &amp; Piket</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('TAMU_UKS')}
            className={`h-9 min-w-[124px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              activeTab === 'TAMU_UKS'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HeartPulse className="w-4 h-4" />
            <span>Buku Tamu &amp; UKS</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('BRANKAS_ARSIP')}
            className={`h-9 min-w-[124px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
              activeTab === 'BRANKAS_ARSIP'
                ? 'bg-[#1D63D8] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileArchive className="w-4 h-4" />
            <span>Brankas Arsip</span>
          </button>
        </div>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-bold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: ABSEN PTK & PIKET */}
      {activeTab === 'PIKET_PTK' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Total Guru &amp; Tendik
              </div>
              <div className="mt-1 text-xl font-extrabold text-[#17325C] tabular-nums">
                {staffStats.total}
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-emerald-700">
                Hadir Hari Ini
              </div>
              <div className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
                {staffStats.hadir}
              </div>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-sky-700">
                Guru Piket Bertugas
              </div>
              <div className="mt-1 text-xl font-extrabold text-sky-800 tabular-nums">
                {staffStats.piket}
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-white p-3.5">
              <div className="text-[11px] font-bold uppercase text-amber-700">
                DL / Sakit / Izin / Cuti
              </div>
              <div className="mt-1 text-xl font-extrabold text-amber-800 tabular-nums">
                {staffStats.lainnya}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700">
                  Tanggal Piket:
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                  <span>Tandai Semua Hadir</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadWorkbookXlsx({
                      filename: `piket-ptk-${selectedDate}.xlsx`,
                      sheets: [
                        {
                          name: 'Presensi PTK',
                          title: `PRESENSI PIKET PTK (${selectedDate})`,
                          headers: [
                            'No',
                            'Tanggal',
                            'Nama PTK',
                            'NIP',
                            'Jabatan',
                            'Status',
                            'Jam Datang',
                            'Petugas Piket',
                            'Catatan',
                          ],
                          rows: staffRows.map((r, idx) => [
                            idx + 1,
                            selectedDate,
                            r.teacherName,
                            r.teacherNip || '-',
                            r.roleLabel || '-',
                            r.status || 'Belum Diisi',
                            r.checkInTime || '-',
                            r.isDutyOfficer ? 'Ya' : 'Tidak',
                            r.note || '-',
                          ]),
                        },
                      ],
                    });
                    setSuccessMsg('Presensi Piket PTK harian (.xlsx) berhasil diunduh.');
                  }}
                  disabled={staffRows.length === 0}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 py-2 text-xs font-bold text-emerald-900 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Harian (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const officers = staffRows
                      .filter((r) => r.isDutyOfficer)
                      .map((r) => r.teacherName);
                    const countBy = (code: StaffAttendanceStatus) =>
                      staffRows.filter((r) => r.status === code).length;
                    const unfilledCount = staffRows.filter((r) => !r.status).length;
                    const absent = staffRows.filter(
                      (r) => r.status && r.status !== 'HADIR'
                    );
                    const lines: string[] = [
                      `Tanggal: ${selectedDate}`,
                      `Petugas Piket: ${officers.length > 0 ? officers.join(', ') : '-'}`,
                      '',
                      `*Rekap Kehadiran PTK (${staffRows.length} Orang):*`,
                      `• Hadir: ${countBy('HADIR')}`,
                      `• Dinas Luar: ${countBy('DINAS_LUAR')}`,
                      `• Izin: ${countBy('IZIN')}`,
                      `• Sakit: ${countBy('SAKIT')}`,
                      `• Cuti: ${countBy('CUTI')}`,
                      `• Belum Diisi: ${unfilledCount}`,
                      ...(dutyNotes ? ['', `Catatan Piket: ${dutyNotes}`] : []),
                    ];
                    if (absent.length > 0) {
                      lines.push('', '*PTK Tidak Hadir / Dinas Luar:*');
                      absent.slice(0, 15).forEach((r, idx) => {
                        lines.push(
                          `${idx + 1}. ${r.teacherName} — ${r.status}${r.note ? ` (${r.note})` : ''}`
                        );
                      });
                    }
                    setSharePayload({
                      title: 'Bagikan Laporan Piket & PTK',
                      subtitle: `Tanggal ${selectedDate}`,
                      message: formatWhatsAppReport({
                        schoolName: schoolName || 'Sekolah',
                        title: 'LAPORAN PIKET HARIAN & PRESENSI PTK',
                        lines,
                      }),
                    });
                  }}
                  disabled={staffRows.length === 0}
                  className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Bagikan WA</span>
                </button>
                {isOperator && (
                  <button
                    type="button"
                    onClick={() => void handleExportStaffExcel()}
                    disabled={exportingStaff}
                    className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Rekap Excel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleSaveStaffSheet()}
                  disabled={savingStaff}
                  className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] disabled:opacity-50 px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  {savingStaff ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Simpan Presensi</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Kejadian Umum / Laporan Piket Harian
              </label>
              <input
                type="text"
                value={dutyNotes}
                onChange={(e) => setDutyNotes(e.target.value)}
                placeholder="Contoh: Upacara berjalan tertib, kelas 4B didampingi guru pengganti..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>

            {loadingStaff ? (
              <div className="py-10 flex justify-center text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
              </div>
            ) : staffRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                Belum ada data Guru/Tendik. Tambahkan melalui menu Data Guru terlebih dahulu.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-2.5 px-3">Nama Guru / Tendik</th>
                      <th className="py-2.5 px-3 text-center">Guru Piket</th>
                      <th className="py-2.5 px-3">Status Kehadiran</th>
                      <th className="py-2.5 px-3">Jam Datang</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {staffRows.map((row, idx) => (
                      <tr key={row.teacherId}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">
                            {row.teacherName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {row.roleLabel}
                            {row.teacherNip ? ` • NIP ${row.teacherNip}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Guru piket ${row.teacherName}`}
                            checked={row.isDutyOfficer}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setStaffRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, isDutyOfficer: checked } : r
                                )
                              );
                            }}
                            className="w-4 h-4 accent-[#1D63D8] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={row.status}
                            onChange={(e) => {
                              const val = e.target.value as
                                | StaffAttendanceStatus
                                | '';
                              setStaffRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        status: val,
                                        checkInTime:
                                          val === 'HADIR' && !r.checkInTime
                                            ? getNowTimeJakarta()
                                            : r.checkInTime,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                          >
                            {STAFF_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="time"
                            value={row.checkInTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStaffRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, checkInTime: val } : r
                                )
                              );
                            }}
                            className="min-h-[36px] rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={row.note}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStaffRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, note: val } : r
                                )
                              );
                            }}
                            placeholder="Catatan..."
                            className="w-full min-h-[36px] rounded-lg border border-slate-200 px-2.5 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BUKU TAMU & CATATAN UKS/KEJADIAN */}
      {activeTab === 'TAMU_UKS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Buku Tamu Digital */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1D63D8]" />
                <h2 className="text-base font-extrabold text-[#17325C]">
                  Buku Tamu Digital Sekolah
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    downloadWorkbookXlsx({
                      filename: `buku-tamu-${todayIso}.xlsx`,
                      sheets: [
                        {
                          name: 'Buku Tamu',
                          title: 'BUKU TAMU DIGITAL SEKOLAH',
                          headers: [
                            'No',
                            'Tanggal',
                            'Jam',
                            'Nama Tamu',
                            'Instansi',
                            'Kategori',
                            'Keperluan',
                            'Bertemu',
                            'Catatan',
                          ],
                          rows: guests.map((g, idx) => [
                            idx + 1,
                            g.visitDate,
                            g.visitTime,
                            g.guestName,
                            g.institution || 'Pribadi',
                            g.visitorType,
                            g.purpose,
                            g.metWith || '-',
                            g.notes || '-',
                          ]),
                        },
                      ],
                    });
                    setSuccessMsg('Buku Tamu (.xlsx) berhasil diunduh.');
                  }}
                  disabled={guests.length === 0}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const lines: string[] = [
                      `Total Kunjungan Tercatat: ${guests.length}`,
                      '',
                    ];
                    guests.slice(0, 12).forEach((g, idx) => {
                      lines.push(
                        `${idx + 1}. *${g.guestName}* (${g.institution || 'Pribadi'})`,
                        `   ${g.visitDate} ${g.visitTime} · Bertemu: ${g.metWith || '-'} · ${g.purpose}`
                      );
                    });
                    setSharePayload({
                      title: 'Bagikan Rekap Buku Tamu',
                      subtitle: `${guests.length} kunjungan`,
                      message: formatWhatsAppReport({
                        schoolName: schoolName || 'Sekolah',
                        title: 'REKAP BUKU TAMU DIGITAL SEKOLAH',
                        lines,
                      }),
                    });
                  }}
                  disabled={guests.length === 0}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Bagikan WA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsGuestModalOpen(true)}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Tamu</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={guestSearch}
                onChange={(e) => setGuestSearch(e.target.value)}
                placeholder="Cari nama tamu / instansi / keperluan..."
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            {loadingOps ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#1D63D8]" />
              </div>
            ) : guests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                Belum ada catatan kunjungan tamu.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {guests.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-slate-200 p-3 bg-slate-50/40 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">
                        {g.guestName}
                      </div>
                      <div className="text-xs text-[#17325C] font-semibold">
                        {g.institution || 'Pribadi'} &bull;{' '}
                        {VISITOR_TYPES.find((v) => v.value === g.visitorType)
                          ?.label || g.visitorType}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{g.purpose}</p>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {g.visitDate} {g.visitTime} &bull; Bertemu:{' '}
                        {g.metWith || '-'}
                      </div>
                    </div>
                    {isOperator && (
                      <button
                        type="button"
                        onClick={() =>
                          void deleteGuestLog(g.id).then(loadTamuUks)
                        }
                        aria-label={`Hapus tamu ${g.guestName}`}
                        className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Catatan Kejadian / UKS / Konseling */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-rose-600" />
                <h2 className="text-base font-extrabold text-[#17325C]">
                  Catatan Kejadian &amp; UKS Siswa
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    downloadWorkbookXlsx({
                      filename: `catatan-uks-kejadian-${todayIso}.xlsx`,
                      sheets: [
                        {
                          name: 'Catatan UKS & Kejadian',
                          title: 'CATATAN UKS & KEJADIAN SISWA',
                          headers: [
                            'No',
                            'Tanggal',
                            'Siswa',
                            'Kelas',
                            'Kategori',
                            'Judul',
                            'Keterangan',
                            'Penanganan',
                          ],
                          rows: incidents.map((i, idx) => [
                            idx + 1,
                            i.incidentDate,
                            i.studentName,
                            i.className || '-',
                            i.category,
                            i.title,
                            i.description,
                            i.handling || '-',
                          ]),
                        },
                      ],
                    });
                    setSuccessMsg('Catatan UKS & Kejadian (.xlsx) berhasil diunduh.');
                  }}
                  disabled={incidents.length === 0}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const lines: string[] = [
                      `Total Catatan: ${incidents.length}`,
                      '',
                    ];
                    incidents.slice(0, 12).forEach((i, idx) => {
                      lines.push(
                        `${idx + 1}. *${i.studentName}* (${i.className || '-'}) — ${i.title}`,
                        `   ${i.incidentDate} · ${i.category}${i.handling ? ` | Penanganan: ${i.handling}` : ''}`
                      );
                    });
                    setSharePayload({
                      title: 'Bagikan Catatan UKS & Kejadian',
                      subtitle: `${incidents.length} catatan`,
                      message: formatWhatsAppReport({
                        schoolName: schoolName || 'Sekolah',
                        title: 'LAPORAN CATATAN UKS & KEJADIAN SISWA',
                        lines,
                      }),
                    });
                  }}
                  disabled={incidents.length === 0}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Bagikan WA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsIncidentModalOpen(true)}
                  className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Catatan</span>
                </button>
              </div>
            </div>

            <select
              value={incidentCategoryFilter}
              onChange={(e) => setIncidentCategoryFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
            >
              <option value="">Semua Kategori Catatan</option>
              {INCIDENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            {loadingOps ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#1D63D8]" />
              </div>
            ) : incidents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                Belum ada catatan UKS / kejadian siswa.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-xl border border-slate-200 p-3 bg-slate-50/40 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-rose-700 uppercase">
                        {INCIDENT_CATEGORIES.find(
                          (c) => c.value === inc.category
                        )?.label || inc.category}{' '}
                        &bull; {inc.incidentDate}
                      </div>
                      <div className="font-bold text-sm text-slate-900 mt-0.5">
                        {inc.title} — {inc.studentName}{' '}
                        {inc.className ? `(${inc.className})` : ''}
                      </div>
                      {inc.description && (
                        <p className="text-xs text-slate-600 mt-1">
                          {inc.description}
                        </p>
                      )}
                      {inc.handling && (
                        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 mt-1.5">
                          Penanganan: {inc.handling}
                        </p>
                      )}
                    </div>
                    {isOperator && (
                      <button
                        type="button"
                        onClick={() =>
                          void deleteIncidentLog(inc.id).then(loadTamuUks)
                        }
                        aria-label={`Hapus catatan ${inc.title}`}
                        className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: BRANKAS DOKUMEN SEKOLAH */}
      {activeTab === 'BRANKAS_ARSIP' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-w-[260px]">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Cari judul SK / akreditasi / nomor dokumen..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={docCategoryFilter}
                onChange={(e) => setDocCategoryFilter(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
              >
                <option value="">Semua Kategori Arsip</option>
                {DOC_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  downloadWorkbookXlsx({
                    filename: `katalog-brankas-arsip-${todayIso}.xlsx`,
                    sheets: [
                      {
                        name: 'Brankas Arsip',
                        title: 'KATALOG BRANKAS ARSIP SEKOLAH',
                        headers: [
                          'No',
                          'Judul',
                          'Kategori',
                          'Nomor Dokumen',
                          'Tanggal',
                          'Tahun Ajaran',
                          'Nama File',
                          'Ukuran',
                          'Catatan',
                        ],
                        rows: documents.map((d, idx) => [
                          idx + 1,
                          d.title,
                          d.category,
                          d.documentNumber || '-',
                          d.documentDate || '-',
                          d.academicYear || '-',
                          d.fileName,
                          formatBytes(d.fileSize),
                          d.notes || '-',
                        ]),
                      },
                    ],
                  });
                  setSuccessMsg('Daftar arsip brankas (.xlsx) berhasil diunduh.');
                }}
                disabled={documents.length === 0}
                className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 px-3 text-xs font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const lines: string[] = [
                    `Total Dokumen di Brankas: ${documents.length}`,
                    '',
                  ];
                  documents.slice(0, 15).forEach((d, idx) => {
                    lines.push(
                      `${idx + 1}. *${d.title}* (${d.category}) — No: ${d.documentNumber || '-'} (${d.academicYear || d.documentDate || '-'})`
                    );
                  });
                  setSharePayload({
                    title: 'Bagikan Daftar Brankas Arsip',
                    subtitle: `${documents.length} dokumen`,
                    message: formatWhatsAppReport({
                      schoolName: schoolName || 'Sekolah',
                      title: 'KATALOG BRANKAS ARSIP DOKUMEN SEKOLAH',
                      lines,
                    }),
                  });
                }}
                disabled={documents.length === 0}
                className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Bagikan WA</span>
              </button>
              {isOperator && (
                <button
                  type="button"
                  onClick={() => {
                    const usedNumbers = documents
                      .map((d) => d.documentNumber)
                      .filter(Boolean);
                    setDocForm((prev) => ({
                      ...prev,
                      documentNumber:
                        prev.documentNumber ||
                        generateDefaultLetterNumber(
                          documents.length + 1,
                          schoolName,
                          prev.documentDate || todayIso,
                          usedNumbers
                        ),
                      academicYear: prev.academicYear || academicYear,
                    }));
                    setIsDocModalOpen(true);
                  }}
                  className="h-10 min-w-[118px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1752B5] px-3.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Unggah Arsip</span>
                </button>
              )}
            </div>
          </div>

          {loadingDocs ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D63D8]" />
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">
              Belum ada dokumen di brankas arsip.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/40 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#1D63D8] uppercase">
                      {DOC_CATEGORIES.find((c) => c.value === doc.category)
                        ?.label || doc.category}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5 truncate">
                      {doc.title}
                    </h3>
                    <div className="text-xs text-slate-600 mt-0.5">
                      No: {doc.documentNumber || '-'} &bull;{' '}
                      {doc.documentDate || '-'}
                      {doc.academicYear ? ` • TA ${doc.academicYear}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {doc.fileOriginalName} ({formatBytes(doc.fileSize)})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadOrViewSchoolDocument(doc, true).catch(
                          (e) =>
                            setErrorMsg(
                              e instanceof Error
                                ? e.message
                                : 'Gagal mengunduh berkas.'
                            )
                        )
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-[#17325C] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh</span>
                    </button>
                    {isOperator && (
                      <button
                        type="button"
                        onClick={() => setDeleteDocTarget(doc)}
                        aria-label={`Hapus ${doc.title}`}
                        className="w-9 h-9 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah Tamu */}
      <ModalShell
        isOpen={isGuestModalOpen}
        onClose={() => !savingGuest && setIsGuestModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="guest-modal-title"
        title="Catat Buku Tamu Sekolah"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsGuestModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="guest-crud-form"
              disabled={savingGuest}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingGuest ? 'Menyimpan...' : 'Simpan Tamu'}</span>
            </button>
          </div>
        }
      >
        <form
          id="guest-crud-form"
          onSubmit={handleCreateGuest}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={guestForm.visitDate}
                onChange={(e) =>
                  setGuestForm((p) => ({ ...p, visitDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jam Berkunjung
              </label>
              <input
                type="time"
                value={guestForm.visitTime}
                onChange={(e) =>
                  setGuestForm((p) => ({ ...p, visitTime: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Tamu <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={guestForm.guestName}
                onChange={(e) =>
                  setGuestForm((p) => ({ ...p, guestName: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori Tamu
              </label>
              <select
                value={guestForm.visitorType}
                onChange={(e) =>
                  setGuestForm((p) => ({
                    ...p,
                    visitorType: e.target.value as GuestVisitorType,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {VISITOR_TYPES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Instansi / Asal
              </label>
              <input
                type="text"
                value={guestForm.institution}
                onChange={(e) =>
                  setGuestForm((p) => ({ ...p, institution: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Menemui
              </label>
              <input
                type="text"
                value={guestForm.metWith}
                onChange={(e) =>
                  setGuestForm((p) => ({ ...p, metWith: e.target.value }))
                }
                placeholder="Kepala Sekolah / Guru Kelas"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Keperluan Kunjungan <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={guestForm.purpose}
              onChange={(e) =>
                setGuestForm((p) => ({ ...p, purpose: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Tambah Kejadian / UKS */}
      <ModalShell
        isOpen={isIncidentModalOpen}
        onClose={() => !savingIncident && setIsIncidentModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="incident-modal-title"
        title="Catatan Kejadian & UKS Siswa"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsIncidentModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="incident-crud-form"
              disabled={savingIncident}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingIncident ? 'Menyimpan...' : 'Simpan Catatan'}</span>
            </button>
          </div>
        }
      >
        <form
          id="incident-crud-form"
          onSubmit={handleCreateIncident}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={incidentForm.incidentDate}
                onChange={(e) =>
                  setIncidentForm((p) => ({ ...p, incidentDate: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={incidentForm.category}
                onChange={(e) =>
                  setIncidentForm((p) => ({
                    ...p,
                    category: e.target.value as IncidentCategory,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {students.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pilih Cepat dari Data Siswa
              </label>
              <select
                value={incidentForm.studentId}
                onChange={(e) => {
                  const st = students.find((s) => s.id === e.target.value);
                  if (st) {
                    setIncidentForm((p) => ({
                      ...p,
                      studentId: st.id,
                      studentName: st.nama,
                      className: st.rombelSaatIni || '',
                    }));
                  }
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="">-- Pilih Siswa --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nama} ({st.rombelSaatIni || '-'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Siswa <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={incidentForm.studentName}
                onChange={(e) =>
                  setIncidentForm((p) => ({ ...p, studentName: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kelas / Rombel
              </label>
              <input
                type="text"
                value={incidentForm.className}
                onChange={(e) =>
                  setIncidentForm((p) => ({ ...p, className: e.target.value }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Judul Kejadian / Keluhan <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={incidentForm.title}
              onChange={(e) =>
                setIncidentForm((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="Contoh: Demam saat jam olahraga / Terlambat hadir"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tindakan / Penanganan
            </label>
            <textarea
              rows={2}
              value={incidentForm.handling}
              onChange={(e) =>
                setIncidentForm((p) => ({ ...p, handling: e.target.value }))
              }
              placeholder="Contoh: Diistirahatkan di UKS & wali murid dihubungi"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Upload Dokumen Sekolah */}
      <ModalShell
        isOpen={isDocModalOpen}
        onClose={() => !uploadingDoc && setIsDocModalOpen(false)}
        maxWidthClass="max-w-lg"
        titleId="doc-upload-modal-title"
        title="Unggah Dokumen ke Brankas Sekolah"
        subtitle="Format PDF, PNG, JPG, atau WEBP maksimal 5 MB."
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsDocModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="doc-upload-form"
              disabled={uploadingDoc || !selectedDocFile}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{uploadingDoc ? 'Mengunggah...' : 'Simpan Dokumen'}</span>
            </button>
          </div>
        }
      >
        <form
          id="doc-upload-form"
          onSubmit={handleUploadDoc}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Pilih File (PDF / Gambar maks. 5 MB){' '}
              <span className="text-rose-600">*</span>
            </label>
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={handleFilePick}
              className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-[#1D63D8] file:font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Judul Dokumen <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={docForm.title}
              onChange={(e) =>
                setDocForm((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kategori Arsip
              </label>
              <select
                value={docForm.category}
                onChange={(e) =>
                  setDocForm((p) => ({
                    ...p,
                    category: e.target.value as SchoolDocCategory,
                  }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Nomor Dokumen / SK
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const usedNumbers = documents
                      .map((d) => d.documentNumber)
                      .filter(Boolean);
                    setDocForm((p) => ({
                      ...p,
                      documentNumber: generateDefaultLetterNumber(
                        documents.length + 1,
                        schoolName,
                        p.documentDate || todayIso,
                        usedNumbers
                      ),
                    }));
                  }}
                  className="text-[11px] font-bold text-[#1D63D8] hover:underline cursor-pointer"
                >
                  Otomatis
                </button>
              </div>
              <input
                type="text"
                value={docForm.documentNumber}
                onChange={(e) =>
                  setDocForm((p) => ({ ...p, documentNumber: e.target.value }))
                }
                placeholder="421.2/001/SDN.CU04/XII/2026"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Dokumen
              </label>
              <input
                type="date"
                value={docForm.documentDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setDocForm((p) => ({
                    ...p,
                    documentDate: nextDate,
                    documentNumber: p.documentNumber
                      ? syncStandardLetterNumberDate(
                          p.documentNumber,
                          nextDate,
                          schoolName
                        )
                      : p.documentNumber,
                  }));
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tahun Ajaran
              </label>
              <input
                type="text"
                value={docForm.academicYear}
                onChange={(e) =>
                  setDocForm((p) => ({ ...p, academicYear: e.target.value }))
                }
                placeholder="2025/2026"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Modal Konfirmasi Hapus Dokumen */}
      <ModalShell
        isOpen={Boolean(deleteDocTarget)}
        onClose={() => setDeleteDocTarget(null)}
        maxWidthClass="max-w-md"
        titleId="doc-delete-modal-title"
        title="Hapus Dokumen Arsip"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
            <FileWarning className="w-5 h-5" />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteDocTarget(null)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteDoc()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus</span>
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-700">
          Hapus dokumen <strong>{deleteDocTarget?.title}</strong> dari brankas?
        </p>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
