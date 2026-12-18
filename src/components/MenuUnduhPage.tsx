import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Landmark,
  Link2,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  NotebookPen,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import type { AuthUser, StaffAccount } from '../types/auth';
import type { SchoolSettings } from '../types/settings';
import type { StudentListItem } from '../types/student';
import type { TeacherListItem, TeacherRecord } from '../types/teacher';
import type { KgbRecord, KgbTeacherSummary } from '../types/kgb';
import type { PpdbRegistrationRecord, StudentAchievementRecord, AlumniLiveViewItem } from '../types/studentAffairs';
import type { StudentMutationRecord } from '../types/mutation';
import type { NipdValidationReport } from '../types/nipdValidation';
import type {
  DailyGradebookRecord,
  LearningMaterialRecord,
  LessonScheduleRecord,
  QuestionBankRecord,
  StudentRaporLiveRow,
  TeacherPortfolioRecord,
  TeachingAssignmentRecord,
  TeachingJournalRecord,
} from '../types/academic';
import type { LetterRecord } from '../types/letter';
import type { SppdRecord } from '../types/sppd';
import type { ProposalRecord } from '../types/proposal';
import type { NotulenRecord } from '../types/notulen';
import type { InventoryItemRecord, LibraryBookWithAvailability } from '../types/sarpras';
import type { GuestLogRecord, IncidentLogRecord, SchoolDocumentRecord, StaffAttendanceEntry } from '../types/schoolOps';
import type { AgendaRecord } from '../types/agenda';
import type { DinasReportRecord } from '../types/dashboardInfo';
import type { EduCalendarEventRecord } from '../types/calendar';
import type { AnnouncementRecord } from '../types/announcement';
import type { WorkLinkRecord } from '../types/workLink';
import type { AdminNotificationRecord } from '../types/notification';
import type { OfficialEduInfoItem } from '../types/officialEduInfo';
import { resolveAssetUrl, fetchMyProfile, listStaffAccounts } from '../lib/authApi';
import { listStudents } from '../lib/studentApi';
import { exportTeachersExcel, getTeacherDetail, listTeachers } from '../lib/teacherApi';
import { downloadTeacherKgbPdf, exportAllKgbExcel, fetchKgbOverview, fetchTeacherKgb } from '../lib/kgbApi';
import { buildTeacherCareerShareText, getTeacherCareerSummary } from '../lib/teacherCareer';
import { listPpdbRegistrations, listStudentAchievements, listAlumni } from '../lib/studentAffairsApi';
import { downloadMutationsExcel, fetchMutations } from '../lib/mutationApi';
import { generateMutationPdf } from '../lib/mutationPdf';
import { fetchValidationReport } from '../lib/nipdValidationApi';
import {
  fetchRaporList,
  listDailyGradebooks,
  listLearningMaterials,
  listLessonSchedules,
  listQuestionBank,
  listTeacherPortfolios,
  listTeachingAssignments,
  listTeachingJournals,
} from '../lib/academicApi';
import { getLetterDetail, listLetters } from '../lib/letterApi';
import { downloadLetterPdf } from '../lib/letterPdf';
import { buildSuratTugasParagraph, formatIndonesianFullDate } from '../lib/letterHelpers';
import { getSppdDetail, listSppds } from '../lib/sppdApi';
import { generateSppdPdf } from '../lib/sppdPdf';
import { resolveKopContext, formatIndonesianDateOnly, formatIndonesianDayAndDate } from '../lib/sppdHelpers';
import { getProposalDetail, listProposals } from '../lib/proposalApi';
import { getNotulenDetail, listNotulen } from '../lib/notulenApi';
import { downloadNotulenDocx } from '../lib/notulenDocx';
import { downloadNotulenPdf } from '../lib/notulenPdf';
import { formatNotulenDayAndDate } from '../lib/notulenHelpers';
import { downloadInventoryExcel, listInventory, listLibraryBooks, listLibraryLoans } from '../lib/sarprasApi';
import {
  downloadStaffAttendanceExcel,
  getStaffAttendanceSheet,
  listGuestLogs,
  listIncidentLogs,
  listSchoolDocuments,
} from '../lib/schoolOpsApi';
import { listAgendas } from '../lib/agendaApi';
import { listDinasReports } from '../lib/dashboardInfoApi';
import { fetchReportCenterCategory, type ReportCenterCategoryId } from '../lib/reportsCenterApi';
import { listCalendarEvents } from '../lib/calendarApi';
import { fetchAnnouncements } from '../lib/announcementApi';
import { fetchWorkLinks } from '../lib/workLinkApi';
import { listAdminNotifications } from '../lib/notificationApi';
import { fetchOfficialEduInfoState } from '../lib/officialEduInfoApi';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { AttendancePrintCenterTab } from './attendance/AttendancePrintCenterTab';
import { KgbPrintReports, type KgbPrintRequest } from './KgbPrintReports';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { SuratKeteranganDiterimaPreview } from './SuratKeteranganDiterimaPreview';
import { SuratPindahSekolahPreview } from './SuratPindahSekolahPreview';
import { SuratLainLainPreview } from './SuratLainLainPreview';
import { SuratTugasPreview } from './SuratTugasPreview';
import { SppdDocumentPreview } from './SppdDocumentPreview';
import { NotulenPreview } from './NotulenPreview';
import { ProposalPreview } from './ProposalPreview';
import { MenuUnduhIcon } from './MenuIcons';

interface MenuUnduhPageProps {
  currentUser: AuthUser;
  settings: SchoolSettings;
  allowedMenuIds: Set<string>;
  onBack: () => void;
}

type DownloadTabId = 'KESISWAAN' | 'GURU_AKADEMIK' | 'TATA_USAHA' | 'LAPORAN_INFO' | 'PROFIL';

const STAFF_ROLE_LABELS: Record<string, string> = {
  OPERATOR: 'Operator Sekolah',
  ADMIN_SISTEM: 'Admin Sistem',
  KEPALA_SEKOLAH: 'Kepala Sekolah',
  TATA_USAHA: 'Tata Usaha',
  GURU: 'Guru',
  DASHBOARD_INFO: 'Dashboard Informasi',
  SISWA: 'Siswa',
};

function getTodayJakartaIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printHtmlViaIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  };
  window.setTimeout(triggerPrint, 280);
}

function deduplicateByKey<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items || []) {
    const key = (getKey(item) || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const STAFF_ATTENDANCE_LABELS: Record<string, string> = {
  HADIR: 'Hadir',
  DINAS_LUAR: 'Dinas Luar',
  SAKIT: 'Sakit',
  IZIN: 'Izin',
  CUTI: 'Cuti',
};

type PrintTarget =
  | { kind: 'LETTER'; record: LetterRecord }
  | { kind: 'SPPD'; record: SppdRecord }
  | { kind: 'PROPOSAL'; record: ProposalRecord }
  | { kind: 'NOTULEN'; record: NotulenRecord }
  | { kind: 'ERAPOR'; row: StudentRaporLiveRow; academicYear: string; semester: string };

export const MenuUnduhPage: React.FC<MenuUnduhPageProps> = ({
  currentUser,
  settings,
  allowedMenuIds,
  onBack,
}) => {
  const isGuru = currentUser.role === 'GURU';
  const schoolName = settings.identity.schoolName?.trim() || 'Sekolah';
  const academicYear = settings.identity.academicYear?.trim() || '2026/2027';
  const semester = settings.identity.semester || 'Ganjil';
  const todayIso = useMemo(() => getTodayJakartaIso(), []);

  const [activeTab, setActiveTab] = useState<DownloadTabId>('KESISWAAN');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);
  const [kgbPrintRequest, setKgbPrintRequest] = useState<KgbPrintRequest | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintTarget | null>(null);

  // Attendance Print Center Month
  const [attMonth, setAttMonth] = useState(() => todayIso.slice(0, 7));

  // Lazy cached lists for document selectors (Surat, SPPD, Proposal, Notulen, e-Rapor, Guru/KGB)
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [selectedLetterId, setSelectedLetterId] = useState('');
  const [sppds, setSppds] = useState<SppdRecord[]>([]);
  const [selectedSppdId, setSelectedSppdId] = useState('');
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [selectedProposalId, setSelectedProposalId] = useState('');
  const [notulenList, setNotulenList] = useState<NotulenRecord[]>([]);
  const [selectedNotulenId, setSelectedNotulenId] = useState('');
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [kgbSummaries, setKgbSummaries] = useState<Record<string, KgbTeacherSummary>>({});
  const [raporRows, setRaporRows] = useState<StudentRaporLiveRow[]>([]);
  const [raporRombels, setRaporRombels] = useState<string[]>([]);
  const [selectedRaporRombel, setSelectedRaporRombel] = useState('');
  const [selectedRaporStudentId, setSelectedRaporStudentId] = useState('');
  const [reportCenterCat, setReportCenterCat] = useState<ReportCenterCategoryId>('kesiswaan');
  const [loadingSelectors, setLoadingSelectors] = useState(false);

  const canAccess = useCallback(
    (menuId: string) => allowedMenuIds.has(menuId),
    [allowedMenuIds]
  );

  // Clean up printTarget after browser finishes print dialog
  useEffect(() => {
    const onAfterPrint = () => {
      setPrintTarget(null);
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const triggerPrintNode = (target: PrintTarget) => {
    setPrintTarget(target);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  // Preload dropdown choices relevant to the active tab
  const loadTabSelectors = useCallback(async () => {
    setLoadingSelectors(true);
    try {
      if (activeTab === 'GURU_AKADEMIK') {
        if ((canAccess('guru') || canAccess('tendik')) && teachers.length === 0) {
          const [tRes, kRes] = await Promise.all([
            listTeachers().catch(() => null),
            fetchKgbOverview().catch(() => null),
          ]);
          if (tRes) {
            setTeachers(tRes.teachers);
            if (!selectedTeacherId && tRes.teachers[0]) {
              setSelectedTeacherId(tRes.teachers[0].id);
            }
          }
          if (kRes?.teacherSummaries) {
            const map: Record<string, KgbTeacherSummary> = {};
            Object.entries(kRes.teacherSummaries).forEach(([k, v]) => {
              map[k] = v;
            });
            setKgbSummaries(map);
          }
        }
        if (canAccess('e-rapor')) {
          const rRes = await fetchRaporList({
            academicYear,
            semester,
            rombel: selectedRaporRombel || undefined,
          }).catch(() => null);
          if (rRes) {
            setRaporRows(rRes.rows);
            setRaporRombels(rRes.rombels);
            if (!selectedRaporRombel && rRes.selectedRombel) {
              setSelectedRaporRombel(rRes.selectedRombel);
            }
            if (rRes.rows[0] && !rRes.rows.some((r) => r.studentId === selectedRaporStudentId)) {
              setSelectedRaporStudentId(rRes.rows[0].studentId);
            }
          }
        }
      } else if (activeTab === 'TATA_USAHA') {
        const jobs: Array<Promise<void>> = [];
        if (canAccess('surat') && letters.length === 0) {
          jobs.push(
            listLetters()
              .then((res) => {
                setLetters(res.letters);
                if (res.letters[0]) setSelectedLetterId(res.letters[0].id);
              })
              .catch(() => {})
          );
        }
        if (canAccess('sppd') && sppds.length === 0) {
          jobs.push(
            listSppds()
              .then((res) => {
                setSppds(res.sppds);
                if (res.sppds[0]) setSelectedSppdId(res.sppds[0].id);
              })
              .catch(() => {})
          );
        }
        if (canAccess('proposal') && proposals.length === 0) {
          jobs.push(
            listProposals()
              .then((res) => {
                setProposals(res.proposals);
                if (res.proposals[0]) setSelectedProposalId(res.proposals[0].id);
              })
              .catch(() => {})
          );
        }
        if (canAccess('notulen-rapat') && notulenList.length === 0) {
          jobs.push(
            listNotulen()
              .then((res) => {
                setNotulenList(res.items);
                if (res.items[0]) setSelectedNotulenId(res.items[0].id);
              })
              .catch(() => {})
          );
        }
        await Promise.all(jobs);
      }
    } finally {
      setLoadingSelectors(false);
    }
  }, [
    activeTab,
    academicYear,
    semester,
    canAccess,
    teachers.length,
    selectedTeacherId,
    selectedRaporRombel,
    selectedRaporStudentId,
    letters.length,
    sppds.length,
    proposals.length,
    notulenList.length,
  ]);

  useEffect(() => {
    void loadTabSelectors();
  }, [loadTabSelectors]);

  const runAction = async (key: string, fn: () => Promise<void>, doneText?: string) => {
    setBusyKey(key);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await fn();
      if (doneText) setSuccessMsg(doneText);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses permintaan unduh atau cetak.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  // ===========================================================================
  // HANDLERS — KESISWAAN
  // ===========================================================================

  const handleExportStudentsExcel = () =>
    runAction(
      'siswa-xlsx',
      async () => {
        const res = await listStudents();
        const items: StudentListItem[] = res.students;
        downloadWorkbookXlsx({
          filename: `data-siswa-${todayIso}`,
          sheets: [
            {
              name: 'Data Siswa',
              title: `DATA INDUK PESERTA DIDIK — ${schoolName}`,
              subtitle: `Total: ${items.length} siswa · TA ${academicYear}`,
              headers: ['No', 'Nama Siswa', 'NIPD', 'NISN', 'L/P', 'Rombel', 'Tempat, Tgl Lahir'],
              rows: items.map((s, i) => [
                i + 1,
                s.nama,
                s.nipd || '-',
                s.nisn || '-',
                s.jk || '-',
                s.rombelSaatIni || '-',
                [s.tempatLahir, s.tanggalLahir].filter(Boolean).join(', ') || '-',
              ]),
            },
          ],
        });
      },
      'Data siswa (.xlsx) berhasil diunduh.'
    );

  const handleShareStudentsWa = () =>
    runAction('siswa-wa', async () => {
      const res = await listStudents();
      const students = deduplicateByKey(res.students, (s) => s.id);
      let totalMale = 0;
      let totalFemale = 0;
      const byRombel = new Map<
        string,
        { label: string; total: number; male: number; female: number }
      >();

      for (const s of students) {
        const jk = (s.jk || '').trim().toUpperCase();
        if (jk === 'L') totalMale++;
        else if (jk === 'P') totalFemale++;

        const cleanLabel = (s.rombelSaatIni || '').trim().replace(/\s+/g, ' ') || 'Belum Diatur';
        const key = cleanLabel.toLowerCase();
        const entry = byRombel.get(key) || {
          label: cleanLabel,
          total: 0,
          male: 0,
          female: 0,
        };
        entry.total++;
        if (jk === 'L') entry.male++;
        else if (jk === 'P') entry.female++;
        byRombel.set(key, entry);
      }

      const rombelLines = Array.from(byRombel.values())
        .sort((a, b) => a.label.localeCompare(b.label, 'id', { numeric: true }))
        .map((r) => `• ${r.label}: ${r.total} siswa (L:${r.male} | P:${r.female})`);

      const lines: string[] = [
        `Total Peserta Didik Aktif: *${students.length} siswa* (L: ${totalMale} | P: ${totalFemale})`,
        `Jumlah Rombel: ${byRombel.size}`,
        '',
        '*Rincian Per Rombel:*',
        ...(rombelLines.length > 0 ? rombelLines : ['Belum ada data siswa.']),
      ];

      setSharePayload({
        title: 'Rekap Data Peserta Didik',
        subtitle: `${students.length} siswa tercatat`,
        downloadFilename: `rekap-siswa-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'REKAP DATA PESERTA DIDIK',
          schoolName,
          subtitle: `TA ${academicYear} · Total: ${students.length} siswa`,
          lines,
        }),
      });
    });

  const handleExportPpdbExcel = () =>
    runAction(
      'ppdb-xlsx',
      async () => {
        const res = await listPpdbRegistrations();
        const regs: PpdbRegistrationRecord[] = res.registrations;
        downloadWorkbookXlsx({
          filename: `ppdb-spmb-${academicYear.replace(/\//g, '-')}.xlsx`,
          sheets: [
            {
              name: 'PPDB SPMB',
              title: 'REKAP PENDAFTARAN PESERTA DIDIK BARU (PPDB / SPMB)',
              subtitle: `${schoolName} · Tahun Pelajaran ${academicYear}`,
              headers: [
                'No',
                'No. Pendaftaran',
                'Nama Lengkap',
                'L/P',
                'NIK',
                'NISN',
                'Tempat, Tgl Lahir',
                'Jalur',
                'Asal TK/Sekolah',
                'Orang Tua',
                'No. HP',
                'Target Rombel',
                'Status',
              ],
              rows: regs.map((r, idx) => [
                idx + 1,
                r.registrationNumber,
                r.fullName,
                r.jk,
                r.nik,
                r.nisn,
                `${r.birthPlace}${r.birthDate ? `, ${r.birthDate}` : ''}`,
                r.registrationPath,
                r.originSchool,
                r.parentName,
                r.parentPhone,
                r.targetRombel,
                r.status,
              ]),
            },
          ],
        });
      },
      'Data PPDB / SPMB (.xlsx) berhasil diunduh.'
    );

  const handleExportNipdExcel = () =>
    runAction(
      'nipd-xlsx',
      async () => {
        const report: NipdValidationReport = await fetchValidationReport();
        const withoutNipd = report.rows.filter((r) => !r.nipd.trim());
        downloadWorkbookXlsx({
          filename: `validasi-nipd-nisn-${todayIso}`,
          sheets: [
            {
              name: 'Hasil Validasi',
              title: 'LAPORAN VALIDASI NIPD & NISN',
              subtitle: `${schoolName} · Total Diperiksa: ${report.totalStudents}`,
              headers: ['No', 'Nama Siswa', 'Rombel', 'NIPD', 'NISN', 'Status', 'Catatan Masalah'],
              rows: report.rows.map((item, idx) => [
                idx + 1,
                item.nama,
                item.rombelSaatIni || '-',
                item.nipd || '-',
                item.nisn || '-',
                item.status,
                item.issues.map((is) => is.title || is.description).join('; ') || 'Valid',
              ]),
            },
            {
              name: 'Tanpa NIPD',
              title: 'DAFTAR SISWA TANPA NIPD',
              subtitle: `Total: ${withoutNipd.length} siswa`,
              headers: ['No', 'Nama Siswa', 'Rombel', 'NISN', 'Status'],
              rows: withoutNipd.map((w, idx) => [
                idx + 1,
                w.nama,
                w.rombelSaatIni || '-',
                w.nisn || '-',
                w.status,
              ]),
            },
          ],
        });
      },
      'Laporan Validasi & Tanpa NIPD (.xlsx) berhasil diunduh.'
    );

  const handleShareNipdWa = () =>
    runAction('nipd-wa', async () => {
      const report = await fetchValidationReport();
      const rows = deduplicateByKey(report.rows || [], (r) => r.studentId || r.nama);
      let validCount = 0;
      let invalidCount = 0;
      let warningCount = 0;
      let emptyNipdCount = 0;
      let dupNipdCount = 0;
      let dupNisnCount = 0;

      for (const r of rows) {
        if (r.status === 'VALID') validCount++;
        else if (r.status === 'INVALID') invalidCount++;
        else warningCount++;

        if (!r.nipd?.trim()) emptyNipdCount++;
        if (r.issues.some((is) => is.category === 'NIPD_GANDA')) dupNipdCount++;
        if (r.issues.some((is) => is.category === 'NISN_GANDA')) dupNisnCount++;
      }

      const flagged = rows.filter((r) => r.status !== 'VALID');
      const lines: string[] = [
        `Total Siswa Diperiksa: *${rows.length}*`,
        '',
        '*Status Validasi (Saling Eksklusif):*',
        `• Data Valid: ${validCount}`,
        `• Status Invalid: ${invalidCount}`,
        `• Status Peringatan: ${warningCount}`,
        '',
        '*Rincian Jenis Temuan:*',
        `• Siswa Tanpa NIPD: ${emptyNipdCount}`,
        `• NIPD Ganda: ${dupNipdCount}`,
        `• NISN Ganda: ${dupNisnCount}`,
      ];

      if (flagged.length > 0) {
        lines.push('');
        lines.push(`*Contoh Siswa Perlu Perbaikan (${flagged.length} total):*`);
        const maxShow = 15;
        flagged.slice(0, maxShow).forEach((r, idx) => {
          const reason = r.issues[0]?.title || r.status;
          lines.push(
            `${idx + 1}. ${r.nama} (${r.rombelSaatIni || '-'}) — ${reason}`
          );
        });
        if (flagged.length > maxShow) {
          lines.push(`... dan ${flagged.length - maxShow} siswa lainnya.`);
        }
      }

      setSharePayload({
        title: 'Ringkasan Validasi NIPD & NISN',
        subtitle: `${rows.length} siswa diperiksa`,
        downloadFilename: `validasi-nipd-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'LAPORAN VALIDASI NIPD & NISN',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportMutationsExcel = () =>
    runAction(
      'mutasi-xlsx',
      async () => {
        await downloadMutationsExcel();
      },
      'Data mutasi siswa (.xlsx) berhasil diunduh.'
    );

  const handleExportMutationsPdf = () =>
    runAction(
      'mutasi-pdf',
      async () => {
        const res = await fetchMutations();
        generateMutationPdf({
          settings,
          items: res.items,
          summary: res.summary,
          filterLabel: 'Semua Riwayat Mutasi Siswa',
          activeTab: 'ALL',
        });
      },
      'Laporan PDF mutasi siswa berhasil dibuat.'
    );

  const handleShareMutationsWa = () =>
    runAction('mutasi-wa', async () => {
      const res = await fetchMutations();
      const items = deduplicateByKey(res.items || [], (m) => m.id);
      let masukCount = 0;
      let keluarCount = 0;
      for (const m of items) {
        if (m.mutationType === 'MASUK') masukCount++;
        else if (m.mutationType === 'KELUAR') keluarCount++;
      }

      const maxShow = 15;
      const lines: string[] = [
        `Total Riwayat Mutasi: *${items.length}* (Masuk: ${masukCount} | Keluar: ${keluarCount})`,
        '',
      ];
      if (items.length > 0) {
        items.slice(0, maxShow).forEach((m: StudentMutationRecord, i: number) => {
          const typeLabel = m.mutationType === 'MASUK' ? 'Masuk' : m.mutationType === 'KELUAR' ? 'Keluar' : m.mutationType;
          lines.push(
            `${i + 1}. [${typeLabel}] ${m.studentName} (${m.targetClass || '-'}) · ${m.mutationDate}`
          );
        });
        if (items.length > maxShow) {
          lines.push(`... dan ${items.length - maxShow} riwayat mutasi lainnya.`);
        }
      } else {
        lines.push('Belum ada catatan mutasi siswa.');
      }

      setSharePayload({
        title: 'Rekap Mutasi Siswa',
        subtitle: `${items.length} riwayat mutasi`,
        downloadFilename: `rekap-mutasi-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'REKAP MUTASI SISWA',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportAchievementsExcel = () =>
    runAction(
      'prestasi-xlsx',
      async () => {
        const records: StudentAchievementRecord[] = await listStudentAchievements();
        downloadWorkbookXlsx({
          filename: 'prestasi-pembinaan-siswa.xlsx',
          sheets: [
            {
              name: 'Prestasi & Pembinaan',
              title: 'CATATAN PRESTASI DAN PEMBINAAN SISWA',
              subtitle: schoolName,
              headers: [
                'No',
                'Jenis',
                'Nama Siswa',
                'Rombel',
                'Kategori',
                'Judul / Kegiatan',
                'Tingkat',
                'Capaian / Tindakan',
                'Tanggal',
                'Pembina',
                'Poin',
              ],
              rows: records.map((r, idx) => [
                idx + 1,
                r.type === 'PRESTASI' ? 'Prestasi' : 'Pembinaan',
                r.studentNameSnapshot,
                r.rombelSnapshot,
                r.category,
                r.title,
                r.level,
                r.rankOrAction,
                r.eventDate,
                r.coachTeacherName || '-',
                r.points,
              ]),
            },
          ],
        });
      },
      'Data prestasi & pembinaan (.xlsx) berhasil diunduh.'
    );

  const handleShareAchievementsWa = () =>
    runAction('prestasi-wa', async () => {
      const raw = await listStudentAchievements();
      const records = deduplicateByKey(raw || [], (r) => r.id);
      const prestasiCount = records.filter((r) => r.type === 'PRESTASI').length;
      const pembinaanCount = records.length - prestasiCount;
      const maxShow = 20;
      const lines: string[] = [
        `Total Catatan: *${records.length}* (Prestasi: ${prestasiCount} | Pembinaan: ${pembinaanCount})`,
        '',
      ];
      if (records.length > 0) {
        records.slice(0, maxShow).forEach((r, i) => {
          const jenis = r.type === 'PRESTASI' ? 'Prestasi' : 'Pembinaan';
          lines.push(
            `${i + 1}. [${jenis}] ${r.studentNameSnapshot} (${r.rombelSnapshot || '-'}) — ${r.title}`
          );
        });
        if (records.length > maxShow) {
          lines.push(`... dan ${records.length - maxShow} catatan lainnya.`);
        }
      } else {
        lines.push('Belum ada catatan prestasi atau pembinaan.');
      }
      setSharePayload({
        title: 'Rekap Prestasi & Pembinaan Siswa',
        subtitle: `${records.length} catatan tercatat`,
        downloadFilename: `rekap-prestasi-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'REKAP PRESTASI & PEMBINAAN SISWA',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportAlumniExcel = () =>
    runAction(
      'alumni-xlsx',
      async () => {
        const res = await listAlumni();
        const alumni: AlumniLiveViewItem[] = res.alumni;
        downloadWorkbookXlsx({
          filename: 'alumni-kelulusan.xlsx',
          sheets: [
            {
              name: 'Alumni & Kelulusan',
              title: 'DATA ALUMNI, KELULUSAN & TRACER STUDY',
              subtitle: schoolName,
              headers: [
                'No',
                'Nama Lengkap',
                'NISN',
                'NIPD',
                'L/P',
                'Tahun Lulus',
                'Rombel Akhir',
                'No. Seri Ijazah',
                'No. SKL',
                'Rata-rata Nilai',
                'Status Lanjut',
                'Sekolah Tujuan',
                'No. HP',
              ],
              rows: alumni.map((a, idx) => [
                idx + 1,
                a.nama,
                a.nisn,
                a.nipd,
                a.jk,
                a.graduationYear,
                a.lastRombel,
                a.diplomaNumber,
                a.sklNumber,
                a.averageScore,
                a.continuationStatus,
                a.destinationSchool,
                a.phone,
              ]),
            },
          ],
        });
      },
      'Data alumni & kelulusan (.xlsx) berhasil diunduh.'
    );

  const handleShareAlumniWa = () =>
    runAction('alumni-wa', async () => {
      const res = await listAlumni();
      const alumni = deduplicateByKey(res.alumni || [], (a) => a.studentId || a.nama);
      let male = 0;
      let female = 0;
      for (const a of alumni) {
        const jk = (a.jk || '').trim().toUpperCase();
        if (jk === 'L') male++;
        else if (jk === 'P') female++;
      }
      const maxShow = 20;
      const lines: string[] = [
        `Total Alumni Tercatat: *${alumni.length}* (L: ${male} | P: ${female})`,
        '',
      ];
      if (alumni.length > 0) {
        alumni.slice(0, maxShow).forEach((a, i) => {
          lines.push(
            `${i + 1}. ${a.nama} (${a.graduationYear || '-'}) — ${a.destinationSchool || a.continuationStatus || '-'}`
          );
        });
        if (alumni.length > maxShow) {
          lines.push(`... dan ${alumni.length - maxShow} alumni lainnya.`);
        }
      } else {
        lines.push('Belum ada data alumni.');
      }
      setSharePayload({
        title: 'Rekap Alumni & Kelulusan',
        subtitle: `${alumni.length} alumni tercatat`,
        downloadFilename: `rekap-alumni-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'DATA ALUMNI & TRACER STUDY',
          schoolName,
          lines,
        }),
      });
    });

  // ===========================================================================
  // HANDLERS — GURU & PEMBELAJARAN
  // ===========================================================================

  const handleExportTeachersExcel = () =>
    runAction(
      'guru-xlsx',
      async () => {
        await exportTeachersExcel();
      },
      'Data Guru & Tendik (.xlsx) berhasil diunduh.'
    );

  const handleShareTeachersWa = () =>
    runAction('guru-wa', async () => {
      const res = await listTeachers();
      const list = deduplicateByKey(res.teachers || [], (t) => t.id);
      let male = 0;
      let female = 0;
      for (const t of list) {
        const jk = (t.jk || '').trim().toUpperCase();
        if (jk === 'L') male++;
        else if (jk === 'P') female++;
      }
      const maxShow = 25;
      const lines: string[] = [
        `Total PTK Aktif: *${list.length}* (L: ${male} | P: ${female})`,
        '',
      ];
      if (list.length > 0) {
        list.slice(0, maxShow).forEach((t, i) => {
          lines.push(`${i + 1}. ${t.nama} — ${t.jabatan || t.jenisPtk || '-'}`);
        });
        if (list.length > maxShow) {
          lines.push(`... dan ${list.length - maxShow} PTK lainnya.`);
        }
      } else {
        lines.push('Belum ada data guru/tendik.');
      }
      setSharePayload({
        title: 'Rekap Data Guru & Tendik',
        subtitle: `${list.length} PTK tercatat`,
        downloadFilename: `rekap-guru-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'REKAP DATA GURU & TENAGA KEPENDIDIKAN',
          schoolName,
          lines,
        }),
      });
    });

  const handlePrintTeachersDaftar = () =>
    runAction('guru-print', async () => {
      const activeTeachers =
        teachers.length > 0 ? teachers : (await listTeachers()).teachers;
      setKgbPrintRequest({
        kind: 'daftar-guru',
        teachers: activeTeachers,
        teacherSummaries: kgbSummaries,
        customTitle: 'DAFTAR GURU & TENAGA KEPENDIDIKAN',
      });
    });

  const handlePrintKgbRekapGaji = () =>
    runAction('kgb-gaji-print', async () => {
      const activeTeachers =
        teachers.length > 0 ? teachers : (await listTeachers()).teachers;
      setKgbPrintRequest({
        kind: 'rekap-gaji',
        teachers: activeTeachers,
        teacherSummaries: kgbSummaries,
      });
    });

  const handleExportKgbAllExcel = () =>
    runAction(
      'kgb-xlsx',
      async () => {
        await exportAllKgbExcel();
      },
      'Data Guru & Riwayat KGB (.xlsx) berhasil diunduh.'
    );

  const handleDownloadSelectedTeacherKgbPdf = () =>
    runAction(
      'kgb-teacher-pdf',
      async () => {
        if (!selectedTeacherId) throw new Error('Pilih guru/tendik terlebih dahulu.');
        const teacher = teachers.find((t) => t.id === selectedTeacherId);
        await downloadTeacherKgbPdf(selectedTeacherId, teacher?.nama);
      },
      'PDF riwayat KGB guru berhasil diunduh.'
    );

  const handlePrintSelectedTeacherProfile = (kind: 'profil-guru' | 'riwayat-kgb') =>
    runAction(`kgb-teacher-${kind}`, async () => {
      if (!selectedTeacherId) throw new Error('Pilih guru/tendik terlebih dahulu.');
      const [detailRes, kgbRes] = await Promise.all([
        getTeacherDetail(selectedTeacherId),
        fetchTeacherKgb(selectedTeacherId),
      ]);
      const teacherRec: TeacherRecord = detailRes;
      if (kind === 'profil-guru') {
        setKgbPrintRequest({
          kind: 'profil-guru',
          teacher: teacherRec,
          summary: kgbRes.summary,
        });
      } else {
        setKgbPrintRequest({
          kind: 'riwayat-kgb',
          teacher: teacherRec,
          records: kgbRes.records as KgbRecord[],
          summary: kgbRes.summary,
        });
      }
    });

  const handleExportPembagianTugasExcel = () =>
    runAction(
      'tugas-xlsx',
      async () => {
        const items: TeachingAssignmentRecord[] = await listTeachingAssignments();
        downloadWorkbookXlsx({
          filename: `pembagian-tugas-${academicYear.replace(/\//g, '-')}-${semester}.xlsx`,
          sheets: [
            {
              name: 'Pembagian Tugas',
              title: 'PEMBAGIAN TUGAS MENGAJAR & TUGAS TAMBAHAN',
              subtitle: `${schoolName} · TA ${academicYear} · Semester ${semester}`,
              headers: [
                'No',
                'Nama Guru',
                'NIP',
                'Jenis Tugas',
                'Mata Pelajaran / Bidang',
                'Rombel',
                'Jam/Minggu',
                'No. SK',
                'Keterangan',
              ],
              rows: items.map((a, idx) => [
                idx + 1,
                a.teacherNameSnapshot || '-',
                a.teacherNipSnapshot || '-',
                a.roleType,
                a.subjectName || '-',
                a.rombel || '-',
                a.weeklyHours,
                a.skNumber || '-',
                a.notes || '-',
              ]),
            },
          ],
        });
      },
      'Pembagian tugas mengajar (.xlsx) berhasil diunduh.'
    );

  const handleExportPerangkatExcel = () =>
    runAction(
      'perangkat-xlsx',
      async () => {
        const items: LearningMaterialRecord[] = await listLearningMaterials();
        downloadWorkbookXlsx({
          filename: `perangkat-pembelajaran-${academicYear.replace(/\//g, '-')}.xlsx`,
          sheets: [
            {
              name: 'Perangkat Ajar',
              title: 'DAFTAR PERANGKAT PEMBELAJARAN',
              subtitle: `${schoolName} · TA ${academicYear}`,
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
              rows: items.map((m, idx) => [
                idx + 1,
                m.type,
                m.title,
                m.teacherNameSnapshot,
                m.subjectName,
                m.phaseOrClass,
                m.semester,
                m.allocationHours,
                m.approvalStatus,
                m.approvalNote,
              ]),
            },
          ],
        });
      },
      'Perangkat pembelajaran (.xlsx) berhasil diunduh.'
    );

  const handleExportJurnalExcel = () =>
    runAction(
      'jurnal-xlsx',
      async () => {
        const items: TeachingJournalRecord[] = await listTeachingJournals();
        downloadWorkbookXlsx({
          filename: `jurnal-mengajar-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Jurnal Mengajar',
              title: `JURNAL MENGAJAR HARIAN — ${schoolName}`,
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
              rows: items.map((j, i) => [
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
      },
      'Jurnal mengajar (.xlsx) berhasil diunduh.'
    );

  const handleExportJadwalExcel = () =>
    runAction(
      'jadwal-xlsx',
      async () => {
        const items: LessonScheduleRecord[] = await listLessonSchedules();
        const dayNames = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
        downloadWorkbookXlsx({
          filename: `jadwal-pelajaran-${academicYear.replace(/\//g, '-')}-${semester}.xlsx`,
          sheets: [
            {
              name: 'Jadwal Pelajaran',
              title: 'JADWAL PELAJARAN MINGGUAN',
              subtitle: `${schoolName} · TA ${academicYear} · Semester ${semester}`,
              headers: ['Hari', 'Jam Ke', 'Waktu', 'Rombel', 'Mata Pelajaran', 'Guru Pengampu', 'Ruangan'],
              rows: items.map((s) => [
                dayNames[s.dayOfWeek] || String(s.dayOfWeek),
                s.periodOrder,
                `${s.startTime} - ${s.endTime}`,
                s.rombel,
                s.subjectName,
                s.teacherNameSnapshot || '-',
                s.roomName || '-',
              ]),
            },
          ],
        });
      },
      'Jadwal pelajaran (.xlsx) berhasil diunduh.'
    );

  const handleExportNilaiBankSoalExcel = () =>
    runAction(
      'nilai-xlsx',
      async () => {
        const [gradebooks, questions]: [DailyGradebookRecord[], QuestionBankRecord[]] =
          await Promise.all([listDailyGradebooks(), listQuestionBank()]);
        downloadWorkbookXlsx({
          filename: `nilai-harian-dan-bank-soal-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Rekap Buku Nilai',
              title: `REKAP BUKU NILAI HARIAN — ${schoolName}`,
              subtitle: `TA ${academicYear} Semester ${semester}`,
              headers: ['No', 'Rombel', 'Mata Pelajaran', 'Semester', 'Jumlah Kolom', 'Jumlah Siswa Dinilai'],
              rows: gradebooks.map((g, i) => [
                i + 1,
                g.rombel,
                g.subjectName,
                g.semester,
                g.columns.length,
                Object.keys(g.scores || {}).length,
              ]),
            },
            {
              name: 'Bank Soal',
              title: `BANK SOAL & KISI-KISI — ${schoolName}`,
              subtitle: `Total: ${questions.length} butir soal`,
              headers: ['No', 'Mata Pelajaran', 'Kelas/Fase', 'Topik', 'Jenis', 'Tingkat', 'Butir Soal', 'Kunci'],
              rows: questions.map((q, i) => [
                i + 1,
                q.subjectName,
                q.gradeOrPhase || '-',
                q.topic || '-',
                q.questionType,
                q.difficulty,
                q.questionText,
                q.answerKey || '-',
              ]),
            },
          ],
        });
      },
      'Rekap Nilai Harian & Bank Soal (.xlsx) berhasil diunduh.'
    );

  const handleExportRaporExcel = () =>
    runAction(
      'rapor-xlsx',
      async () => {
        const res = await fetchRaporList({
          academicYear,
          semester,
          rombel: selectedRaporRombel || undefined,
        });
        downloadWorkbookXlsx({
          filename: `rekap-e-rapor-${res.selectedRombel || 'rombel'}-${semester}.xlsx`,
          sheets: [
            {
              name: 'Rekap e-Rapor',
              title: 'REKAPITULASI PENILAIAN e-RAPOR SISWA',
              subtitle: `${schoolName} · Rombel ${res.selectedRombel} · TA ${academicYear} · Semester ${semester}`,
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
                'Keputusan',
              ],
              rows: res.rows.map((r, idx) => {
                const scored = (r.rapor?.subjects || []).filter((s) => s.finalScore !== null);
                const avg =
                  scored.length > 0
                    ? (scored.reduce((acc, s) => acc + (s.finalScore || 0), 0) / scored.length).toFixed(1)
                    : '-';
                return [
                  idx + 1,
                  [r.nisn, r.nipd].filter(Boolean).join(' / ') || '-',
                  r.studentName,
                  r.jk || '-',
                  scored.length,
                  avg,
                  r.attendanceSummary.hadir,
                  r.attendanceSummary.sakit,
                  r.attendanceSummary.izin,
                  r.attendanceSummary.alpa,
                  r.rapor?.promotionStatus || 'BELUM_DITETAPKAN',
                ];
              }),
            },
          ],
        });
      },
      'Leger e-Rapor (.xlsx) berhasil diunduh.'
    );

  const handlePrintSelectedRapor = () => {
    const row = raporRows.find((r) => r.studentId === selectedRaporStudentId);
    if (!row) {
      setErrorMsg('Pilih siswa pada rombel terlebih dahulu untuk mencetak lembar e-Rapor.');
      return;
    }
    triggerPrintNode({
      kind: 'ERAPOR',
      row,
      academicYear,
      semester,
    });
  };

  const handleExportPortofolioExcel = () =>
    runAction(
      'portofolio-xlsx',
      async () => {
        const items: TeacherPortfolioRecord[] = await listTeacherPortfolios();
        downloadWorkbookXlsx({
          filename: `portofolio-guru-${academicYear.replace(/\//g, '-')}.xlsx`,
          sheets: [
            {
              name: 'Portofolio Guru',
              title: `PORTOFOLIO, DIKLAT & KINERJA GURU — ${schoolName}`,
              subtitle: `TA ${academicYear}`,
              headers: [
                'No',
                'Kategori',
                'Nama Guru',
                'Judul Kegiatan / Karya',
                'Penyelenggara',
                'Tanggal',
                'JP',
                'No. Sertifikat',
                'Nilai / Predikat',
                'Status',
              ],
              rows: items.map((item, i) => [
                i + 1,
                item.category,
                item.teacherNameSnapshot,
                item.title,
                item.organizer || '-',
                item.eventDate,
                item.jpHours || 0,
                item.certificateNumber || '-',
                item.scoreOrPredicate || '-',
                item.status === 'DIVERIFIKASI' ? 'Diverifikasi' : 'Tercatat',
              ]),
            },
          ],
        });
      },
      'Portofolio & Diklat Guru (.xlsx) berhasil diunduh.'
    );

  // ===========================================================================
  // HANDLERS — TATA USAHA & PERSURATAN
  // ===========================================================================

  const handleDownloadLetterPdf = () =>
    runAction(
      'surat-pdf',
      async () => {
        if (!selectedLetterId) throw new Error('Pilih surat dari daftar terlebih dahulu.');
        const detail = await getLetterDetail(selectedLetterId);
        await downloadLetterPdf(detail.type, detail.data, settings);
      },
      'PDF surat berhasil diunduh.'
    );

  const handlePrintSelectedLetter = () =>
    runAction('surat-print', async () => {
      if (!selectedLetterId) throw new Error('Pilih surat dari daftar terlebih dahulu.');
      const detail = await getLetterDetail(selectedLetterId);
      triggerPrintNode({ kind: 'LETTER', record: detail });
    });

  const handleShareSelectedLetterWa = () =>
    runAction('surat-wa', async () => {
      if (!selectedLetterId) throw new Error('Pilih surat dari daftar terlebih dahulu.');
      const detail = await getLetterDetail(selectedLetterId);
      const data = detail.data;
      const lines = [
        `Nomor Surat: ${detail.letterNumber}`,
        `Tanggal Surat: ${formatIndonesianFullDate(detail.letterDate) || detail.letterDate}`,
        `Tujuan / Nama: ${detail.recipientName || '-'}`,
      ];
      if (detail.type === 'SURAT_TUGAS') {
        lines.push(`Yang Ditugaskan: ${data.assigneeName || '-'}`);
        lines.push(buildSuratTugasParagraph(data));
      } else if (detail.type === 'SURAT_LAIN_LAIN') {
        lines.push(`Perihal: ${data.customSubject || '-'}`);
        if (data.customBody?.trim()) lines.push(data.customBody.trim().slice(0, 600));
      }
      setSharePayload({
        title: `Surat ${detail.letterNumber}`,
        subtitle: detail.recipientName,
        downloadFilename: `surat-${detail.letterNumber.replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
        message: formatWhatsAppReport({
          title: detail.title || 'SURAT RESMI SEKOLAH',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportLettersExcel = () =>
    runAction(
      'surat-xlsx',
      async () => {
        const res = await listLetters();
        downloadWorkbookXlsx({
          filename: `arsip-surat-sekolah-${todayIso}`,
          sheets: [
            {
              name: 'Arsip Surat',
              title: 'ARSIP SURAT RESMI SEKOLAH',
              subtitle: schoolName,
              headers: ['No', 'Jenis Surat', 'Nomor Surat', 'Tujuan / Nama', 'Tanggal Surat'],
              rows: res.letters.map((l, idx) => [
                idx + 1,
                l.type,
                l.letterNumber,
                l.recipientName,
                formatIndonesianFullDate(l.letterDate) || l.letterDate || '-',
              ]),
            },
          ],
        });
      },
      'Rekap arsip surat (.xlsx) berhasil diunduh.'
    );

  const handleDownloadSppdPdf = () =>
    runAction(
      'sppd-pdf',
      async () => {
        if (!selectedSppdId) throw new Error('Pilih SPPD dari daftar terlebih dahulu.');
        const detail = await getSppdDetail(selectedSppdId);
        await generateSppdPdf(detail, resolveKopContext(settings));
      },
      'PDF SPPD berhasil diunduh.'
    );

  const handlePrintSelectedSppd = () =>
    runAction('sppd-print', async () => {
      if (!selectedSppdId) throw new Error('Pilih SPPD dari daftar terlebih dahulu.');
      const detail = await getSppdDetail(selectedSppdId);
      triggerPrintNode({ kind: 'SPPD', record: detail });
    });

  const handleShareSelectedSppdWa = () =>
    runAction('sppd-wa', async () => {
      if (!selectedSppdId) throw new Error('Pilih SPPD dari daftar terlebih dahulu.');
      const target = await getSppdDetail(selectedSppdId);
      setSharePayload({
        title: `SPPD No. ${target.sppdNumber || '-'}`,
        subtitle: `${target.employeeName || '-'} — ${target.destinationPlace || '-'}`,
        downloadFilename: `sppd-${(target.sppdNumber || 'arsip').replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
        message: formatWhatsAppReport({
          title: 'SURAT PERINTAH PERJALANAN DINAS (SPPD)',
          schoolName,
          lines: [
            `Nomor SPPD: ${target.sppdNumber || '-'}`,
            `Pegawai: ${target.employeeName || '-'}`,
            `Tujuan: ${target.destinationPlace || '-'}`,
            `Maksud: ${target.purpose || '-'}`,
            `Berangkat: ${formatIndonesianDayAndDate(target.departureDate) || target.departureDate || '-'}`,
            `Kembali: ${formatIndonesianDayAndDate(target.returnDate) || target.returnDate || '-'}`,
          ],
        }),
      });
    });

  const handleExportSppdExcel = () =>
    runAction(
      'sppd-xlsx',
      async () => {
        const res = await listSppds();
        downloadWorkbookXlsx({
          filename: `rekap-sppd-sekolah-${todayIso}`,
          sheets: [
            {
              name: 'Rekap SPPD',
              title: 'REKAPITULASI SURAT PERINTAH PERJALANAN DINAS (SPPD)',
              subtitle: schoolName,
              headers: [
                'No',
                'Nomor SPPD',
                'Nama Pegawai',
                'NIP',
                'Tujuan',
                'Maksud Perjalanan',
                'Berangkat',
                'Kembali',
              ],
              rows: res.sppds.map((item, idx) => [
                idx + 1,
                item.sppdNumber,
                item.employeeName,
                item.employeeNip || '-',
                item.destinationPlace,
                item.purpose,
                formatIndonesianDateOnly(item.departureDate) || item.departureDate || '-',
                formatIndonesianDateOnly(item.returnDate) || item.returnDate || '-',
              ]),
            },
          ],
        });
      },
      'Rekap SPPD (.xlsx) berhasil diunduh.'
    );

  const handleDownloadProposalFile = (format: 'docx' | 'pdf') =>
    runAction(
      `proposal-${format}`,
      async () => {
        if (!selectedProposalId) throw new Error('Pilih proposal terlebih dahulu.');
        const detail = await getProposalDetail(selectedProposalId);
        if (format === 'docx') {
          const { downloadProposalDocx } = await import('../lib/proposalDocx');
          await downloadProposalDocx(detail, settings);
        } else {
          const { downloadProposalPdf } = await import('../lib/proposalPdf');
          await downloadProposalPdf(detail, settings);
        }
      },
      `File Proposal (.${format}) berhasil diunduh.`
    );

  const handlePrintSelectedProposal = () =>
    runAction('proposal-print', async () => {
      if (!selectedProposalId) throw new Error('Pilih proposal terlebih dahulu.');
      const detail = await getProposalDetail(selectedProposalId);
      triggerPrintNode({ kind: 'PROPOSAL', record: detail });
    });

  const handleDownloadNotulenFile = (format: 'docx' | 'pdf') =>
    runAction(
      `notulen-${format}`,
      async () => {
        if (!selectedNotulenId) throw new Error('Pilih notulen rapat terlebih dahulu.');
        const detail = await getNotulenDetail(selectedNotulenId);
        if (format === 'docx') {
          await downloadNotulenDocx(detail, settings);
        } else {
          await downloadNotulenPdf(detail, settings);
        }
      },
      `File Notulen Rapat (.${format}) berhasil diunduh.`
    );

  const handlePrintSelectedNotulen = () =>
    runAction('notulen-print', async () => {
      if (!selectedNotulenId) throw new Error('Pilih notulen rapat terlebih dahulu.');
      const detail = await getNotulenDetail(selectedNotulenId);
      triggerPrintNode({ kind: 'NOTULEN', record: detail });
    });

  const handleShareSelectedNotulenWa = () =>
    runAction('notulen-wa', async () => {
      if (!selectedNotulenId) throw new Error('Pilih notulen rapat terlebih dahulu.');
      const record = await getNotulenDetail(selectedNotulenId);
      setSharePayload({
        title: `Notulen: ${record.title}`,
        subtitle: `${record.notulenNumber}`,
        downloadFilename: `notulen-${record.notulenNumber.replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
        message: formatWhatsAppReport({
          title: `NOTULEN RAPAT: ${record.title}`,
          schoolName,
          lines: [
            `Nomor: ${record.notulenNumber}`,
            `Hari/Tgl: ${formatNotulenDayAndDate(record.meetingDay, record.meetingDate)}`,
            `Waktu: ${record.meetingTime}`,
            `Tempat: ${record.location}`,
            `Pimpinan: ${record.leaderName}`,
            `Keputusan:\n${record.decisions}`,
          ],
        }),
      });
    });

  const handleExportSarprasExcel = () =>
    runAction(
      'sarpras-xlsx',
      async () => {
        await downloadInventoryExcel();
      },
      'Daftar Inventaris Sarpras (.xlsx) berhasil diunduh.'
    );

  const handlePrintSarprasDir = () =>
    runAction('sarpras-print', async () => {
      const { items }: { items: InventoryItemRecord[] } = await listInventory();
      const kopUrl = resolveAssetUrl(settings.files.kop?.url);
      const ttdUrl = resolveAssetUrl(settings.files.ttd?.url);
      const rowsHtml = items
        .map(
          (item, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escapeHtml(item.itemCode || '-')}</td>
            <td><strong>${escapeHtml(item.name)}</strong></td>
            <td>${escapeHtml(item.roomLocation)}</td>
            <td style="text-align:center;">${item.quantity} ${escapeHtml(item.unit)}</td>
            <td>${escapeHtml(item.condition)}</td>
            <td>${escapeHtml(item.acquisitionYear || '-')} / ${escapeHtml(item.fundSource)}</td>
          </tr>`
        )
        .join('');

      const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>Daftar Inventaris Ruangan - ${escapeHtml(schoolName)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
  .kop { text-align:center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
  .kop img { max-width: 100%; max-height: 92px; object-fit: contain; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #94a3b8; padding: 6px; vertical-align: top; }
  th { background: #f1f5f9; text-align: left; }
</style></head>
<body>
  <div class="kop">${kopUrl ? `<img src="${escapeHtml(kopUrl)}" alt="Kop" />` : `<strong style="font-size:15px;">${escapeHtml(schoolName.toUpperCase())}</strong>`}</div>
  <h2 style="text-align:center;margin:8px 0 4px;font-size:14px;">DAFTAR INVENTARIS SARANA &amp; PRASARANA (DIR)</h2>
  <table>
    <thead><tr><th>No</th><th>Kode</th><th>Nama Barang</th><th>Ruang</th><th>Jumlah</th><th>Kondisi</th><th>Tahun / Sumber</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;">Belum ada data inventaris.</td></tr>'}</tbody>
  </table>
  <div style="margin-top:24px;width:42%;margin-left:auto;text-align:center;">
    <div>Mengetahui, ${escapeHtml(settings.principal.position || 'Kepala Sekolah')}</div>
    ${ttdUrl ? `<img src="${escapeHtml(ttdUrl)}" style="height:50px;display:block;margin:4px auto;" />` : '<div style="height:52px;"></div>'}
    <div style="font-weight:700;text-decoration:underline;">${escapeHtml(settings.principal.name || '........................')}</div>
  </div>
</body></html>`;
      printHtmlViaIframe(html);
    });

  const handleExportPerpusExcel = () =>
    runAction(
      'perpus-xlsx',
      async () => {
        const [books, loans]: [LibraryBookWithAvailability[], Awaited<ReturnType<typeof listLibraryLoans>>] =
          await Promise.all([listLibraryBooks(), listLibraryLoans()]);
        downloadWorkbookXlsx({
          filename: `perpustakaan-sekolah-${todayIso}`,
          sheets: [
            {
              name: 'Koleksi Buku',
              title: `KATALOG BUKU PERPUSTAKAAN — ${schoolName}`,
              subtitle: `Total: ${books.length} judul`,
              headers: ['No', 'Kode', 'Judul Buku', 'Pengarang', 'Kategori', 'Stok Total', 'Tersedia', 'Rak'],
              rows: books.map((b, i) => [
                i + 1,
                b.bookCode,
                b.title,
                b.author,
                b.category,
                b.totalStock,
                b.availableStock,
                b.shelfLocation,
              ]),
            },
            {
              name: 'Sirkulasi Pinjam',
              title: 'RIWAYAT PEMINJAMAN BUKU',
              subtitle: `Total: ${loans.length} transaksi`,
              headers: ['No', 'Judul Buku', 'Peminjam', 'Kelas/Peran', 'Tgl Pinjam', 'Jatuh Tempo', 'Status'],
              rows: loans.map((l, i) => [
                i + 1,
                l.bookTitle,
                l.borrowerName,
                l.borrowerClassOrRole,
                l.loanDate,
                l.dueDate,
                l.status,
              ]),
            },
          ],
        });
      },
      'Data perpustakaan (.xlsx) berhasil diunduh.'
    );

  const handleExportSchoolOpsExcel = (part: 'PIKET' | 'TAMU' | 'UKS' | 'ARSIP') =>
    runAction(
      `ops-${part.toLowerCase()}`,
      async () => {
        if (part === 'PIKET') {
          await downloadStaffAttendanceExcel(todayIso.slice(0, 7));
          return;
        }
        if (part === 'TAMU') {
          const logs: GuestLogRecord[] = await listGuestLogs();
          downloadWorkbookXlsx({
            filename: `buku-tamu-${todayIso}`,
            sheets: [
              {
                name: 'Buku Tamu',
                title: `BUKU TAMU SEKOLAH — ${schoolName}`,
                subtitle: `Total: ${logs.length} kunjungan`,
                headers: ['No', 'Tanggal', 'Jam', 'Nama Tamu', 'Instansi', 'Keperluan', 'Diterima Oleh'],
                rows: logs.map((g, i) => [
                  i + 1,
                  g.visitDate,
                  g.visitTime,
                  g.guestName,
                  g.institution,
                  g.purpose,
                  g.metWith,
                ]),
              },
            ],
          });
          return;
        }
        if (part === 'UKS') {
          const logs: IncidentLogRecord[] = await listIncidentLogs();
          downloadWorkbookXlsx({
            filename: `uks-kejadian-${todayIso}`,
            sheets: [
              {
                name: 'UKS & Kejadian',
                title: `CATATAN UKS & KEJADIAN HARIAN — ${schoolName}`,
                subtitle: `Total: ${logs.length} catatan`,
                headers: ['No', 'Tanggal', 'Kategori', 'Siswa/Pihak', 'Kelas', 'Deskripsi', 'Tindakan', 'Petugas'],
                rows: logs.map((l, i) => [
                  i + 1,
                  l.incidentDate,
                  l.category,
                  l.studentName,
                  l.className,
                  l.description,
                  l.handling,
                  l.recordedByName,
                ]),
              },
            ],
          });
          return;
        }
        const docs: SchoolDocumentRecord[] = await listSchoolDocuments();
        downloadWorkbookXlsx({
          filename: `brankas-arsip-sekolah-${todayIso}`,
          sheets: [
            {
              name: 'Brankas Arsip',
              title: `DAFTAR DOKUMEN BRANKAS ARSIP — ${schoolName}`,
              subtitle: `Total: ${docs.length} dokumen`,
              headers: ['No', 'Judul Dokumen', 'Kategori', 'Nomor', 'Tanggal', 'Ukuran', 'Catatan'],
              rows: docs.map((d, i) => [
                i + 1,
                d.title,
                d.category,
                d.documentNumber || '-',
                d.documentDate || '-',
                `${Math.round(d.fileSize / 1024)} KB`,
                d.notes || '-',
              ]),
            },
          ],
        });
      },
      'File Excel Layanan & Arsip Sekolah berhasil diunduh.'
    );

  const handleShareStaffAttendanceWa = () =>
    runAction('ops-piket-wa', async () => {
      const res = await getStaffAttendanceSheet(todayIso);
      const rawEntries: StaffAttendanceEntry[] = Object.values(res.sheet?.entries || {});
      const entries = deduplicateByKey(rawEntries, (e) => e.teacherId || e.teacherName);

      const counts: Record<string, number> = {
        HADIR: 0,
        DINAS_LUAR: 0,
        SAKIT: 0,
        IZIN: 0,
        CUTI: 0,
      };
      for (const e of entries) {
        counts[e.status] = (counts[e.status] || 0) + 1;
      }

      const maxShow = 30;
      const lines: string[] = [
        `Tanggal Piket: *${todayIso}*`,
        `Total PTK Tercatat: *${entries.length}*`,
        `• Hadir: ${counts.HADIR} | Dinas Luar: ${counts.DINAS_LUAR} | Sakit: ${counts.SAKIT} | Izin: ${counts.IZIN} | Cuti: ${counts.CUTI}`,
        '',
      ];
      if (entries.length > 0) {
        entries.slice(0, maxShow).forEach((e, i) => {
          const label = STAFF_ATTENDANCE_LABELS[e.status] || e.status;
          const noteText = e.note?.trim() ? ` (${e.note.trim()})` : '';
          lines.push(`${i + 1}. ${e.teacherName} — *${label}*${noteText}`);
        });
        if (entries.length > maxShow) {
          lines.push(`... dan ${entries.length - maxShow} PTK lainnya.`);
        }
      } else {
        lines.push('Belum ada catatan piket PTK hari ini.');
      }

      setSharePayload({
        title: `Piket & Kehadiran PTK (${todayIso})`,
        subtitle: `${entries.length} PTK`,
        downloadFilename: `piket-ptk-${todayIso}`,
        message: formatWhatsAppReport({
          title: `LAPORAN PIKET & KEHADIRAN PTK (${todayIso})`,
          schoolName,
          lines,
        }),
      });
    });

  // ===========================================================================
  // HANDLERS — LAPORAN, INFO & AKUN
  // ===========================================================================

  const handleExportReportCenterExcel = () =>
    runAction(
      'report-center-xlsx',
      async () => {
        const data = await fetchReportCenterCategory(reportCenterCat);
        downloadWorkbookXlsx({
          filename: `pusat-laporan-${data.category}-${todayIso}.xlsx`,
          sheets: [
            {
              name: data.category.toUpperCase().slice(0, 31),
              title: data.title.toUpperCase(),
              subtitle: `${data.schoolName || schoolName} · TA ${data.academicYear || academicYear}`,
              headers: data.columns,
              rows: data.rows.map((row) => {
                const vals = Object.values(row);
                return data.columns.map((col, cIdx) => {
                  const val = row[col] !== undefined ? row[col] : vals[cIdx];
                  return val === undefined || val === null || val === '' ? '-' : val;
                });
              }),
            },
          ],
        });
      },
      'Pusat Laporan Terpadu (.xlsx) berhasil diunduh.'
    );

  const handlePrintReportCenter = () =>
    runAction('report-center-print', async () => {
      const data = await fetchReportCenterCategory(reportCenterCat);
      const ths = data.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
      const trs = data.rows
        .map((row) => {
          const vals = Object.values(row);
          const tds = data.columns
            .map((col, idx) => {
              const v = row[col] !== undefined ? row[col] : vals[idx];
              return `<td>${escapeHtml(v === undefined || v === null || v === '' ? '-' : String(v))}</td>`;
            })
            .join('');
          return `<tr>${tds}</tr>`;
        })
        .join('');
      printHtmlViaIframe(`<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>${escapeHtml(data.title)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
h2 { margin: 0 0 4px; font-size: 14px; }
p { margin: 0 0 10px; color: #475569; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
th { background: #f1f5f9; }
</style></head>
<body>
  <h2>${escapeHtml(data.title)}</h2>
  <p>${escapeHtml(data.schoolName || schoolName)} · Tahun Pelajaran ${escapeHtml(data.academicYear || academicYear)}</p>
  <table><thead><tr>${ths}</tr></thead><tbody>${trs || `<tr><td colspan="${Math.max(1, data.columns.length)}">Belum ada data.</td></tr>`}</tbody></table>
</body></html>`);
    });

  const handleExportDinasExcel = () =>
    runAction(
      'dinas-xlsx',
      async () => {
        const list: DinasReportRecord[] = await listDinasReports();
        downloadWorkbookXlsx({
          filename: `laporan-dinas-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Laporan Dinas',
              title: 'DAFTAR LAPORAN & DEADLINE DINAS',
              subtitle: schoolName,
              headers: ['No', 'Nama Laporan', 'Tujuan', 'Tgl Dibuat', 'Deadline', 'Tgl Dikirim', 'Status', 'Catatan'],
              rows: list.map((r, i) => [
                i + 1,
                r.documentName,
                r.recipient || '-',
                r.reportDate || '-',
                r.deadlineDate || '-',
                r.sentDate || '-',
                r.status,
                r.notes || '-',
              ]),
            },
          ],
        });
      },
      'Daftar Laporan Dinas (.xlsx) berhasil diunduh.'
    );

  const handleShareDinasWa = () =>
    runAction('dinas-wa', async () => {
      const raw = await listDinasReports();
      const list = deduplicateByKey(raw || [], (r) => r.id);
      const sentCount = list.filter((r) => String(r.status).toUpperCase().includes('KIRIM') || String(r.status).toUpperCase() === 'SELESAI').length;
      const pendingCount = list.length - sentCount;
      const maxShow = 15;
      const lines: string[] = [
        `Total Laporan Dinas: *${list.length}* (Selesai/Terkirim: ${sentCount} | Belum/Proses: ${pendingCount})`,
        '',
      ];
      if (list.length > 0) {
        list.slice(0, maxShow).forEach((r, i) => {
          lines.push(
            `${i + 1}. *${r.documentName}* (${r.status}) — Tujuan: ${r.recipient || '-'} · Deadline: ${r.deadlineDate || '-'}`
          );
        });
        if (list.length > maxShow) {
          lines.push(`... dan ${list.length - maxShow} laporan dinas lainnya.`);
        }
      } else {
        lines.push('Belum ada data laporan dinas.');
      }
      setSharePayload({
        title: 'Daftar Laporan & Deadline Dinas',
        subtitle: `${list.length} laporan tercatat`,
        downloadFilename: `laporan-dinas-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'LAPORAN & DEADLINE PENGIRIMAN DINAS',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportAgendaExcel = () =>
    runAction(
      'agenda-xlsx',
      async () => {
        const res = await listAgendas();
        const items: AgendaRecord[] = res.items;
        downloadWorkbookXlsx({
          filename: `agenda-harian-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Agenda Harian',
              title: `AGENDA HARIAN — ${schoolName}`,
              subtitle: `Total: ${items.length} agenda`,
              headers: ['No', 'Tanggal', 'Waktu', 'Judul', 'Kategori', 'Lokasi', 'PIC', 'Status'],
              rows: items.map((a, i) => [
                i + 1,
                a.date,
                a.startTime ? `${a.startTime}${a.endTime ? `-${a.endTime}` : ''}` : '-',
                a.title,
                a.category,
                a.location || '-',
                a.picName || '-',
                a.status,
              ]),
            },
          ],
        });
      },
      'Agenda harian (.xlsx) berhasil diunduh.'
    );

  const handleShareAgendaWa = () =>
    runAction('agenda-wa', async () => {
      const res = await listAgendas();
      const items = deduplicateByKey(res.items || [], (a) => a.id);
      const maxShow = 15;
      const lines: string[] = [`Total Agenda Tercatat: *${items.length}*`, ''];
      if (items.length > 0) {
        items.slice(0, maxShow).forEach((a, i) => {
          lines.push(
            `${i + 1}. ${a.date} — *${a.title}* (${a.location || 'Sekolah'}, PIC: ${a.picName || '-'})`
          );
        });
        if (items.length > maxShow) {
          lines.push(`... dan ${items.length - maxShow} agenda lainnya.`);
        }
      } else {
        lines.push('Belum ada agenda tercatat.');
      }
      setSharePayload({
        title: 'Rekap Agenda Harian',
        subtitle: `${items.length} agenda tercatat`,
        downloadFilename: `agenda-harian-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'AGENDA HARIAN SEKOLAH',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportKalenderExcel = () =>
    runAction(
      'kalender-xlsx',
      async () => {
        const events: EduCalendarEventRecord[] = await listCalendarEvents();
        downloadWorkbookXlsx({
          filename: `kalender-pendidikan-${academicYear.replace(/\//g, '-')}.xlsx`,
          sheets: [
            {
              name: 'Kalender Pendidikan',
              title: 'KALENDER PENDIDIKAN SEKOLAH',
              subtitle: `${schoolName} · TA ${academicYear}`,
              headers: ['No', 'Tanggal Mulai', 'Tanggal Selesai', 'Kategori', 'Semester', 'Judul Kegiatan', 'Keterangan'],
              rows: events.map((ev, i) => [
                i + 1,
                ev.startDate,
                ev.endDate || ev.startDate,
                ev.category,
                ev.semester,
                ev.title,
                ev.description || '-',
              ]),
            },
          ],
        });
      },
      'Kalender pendidikan (.xlsx) berhasil diunduh.'
    );

  const handleExportAnnouncementsExcel = () =>
    runAction(
      'pengumuman-xlsx',
      async () => {
        const res = await fetchAnnouncements();
        const items: AnnouncementRecord[] = res.items;
        downloadWorkbookXlsx({
          filename: `pengumuman-sekolah-${todayIso}`,
          sheets: [
            {
              name: 'Pengumuman',
              title: `PENGUMUMAN SEKOLAH — ${schoolName}`,
              subtitle: `Total: ${items.length} pengumuman`,
              headers: ['No', 'Judul', 'Kategori', 'Status', 'Tanggal Mulai', 'Tanggal Berakhir', 'Isi'],
              rows: items.map((a, i) => [
                i + 1,
                a.title,
                a.category,
                a.status,
                a.startDate || '-',
                a.endDate || '-',
                a.content,
              ]),
            },
          ],
        });
      },
      'Pengumuman sekolah (.xlsx) berhasil diunduh.'
    );

  const handleShareAnnouncementsWa = () =>
    runAction('pengumuman-wa', async () => {
      const res = await fetchAnnouncements();
      const items = deduplicateByKey(res.items || [], (a) => a.id);
      const maxShow = 12;
      const lines: string[] = [`Total Pengumuman: *${items.length}*`, ''];
      if (items.length > 0) {
        items.slice(0, maxShow).forEach((a, i) => {
          lines.push(`${i + 1}. *${a.title}* [${a.category}]\n   ${a.content.slice(0, 120)}`);
        });
        if (items.length > maxShow) {
          lines.push(`... dan ${items.length - maxShow} pengumuman lainnya.`);
        }
      } else {
        lines.push('Belum ada pengumuman aktif.');
      }
      setSharePayload({
        title: 'Pengumuman Sekolah',
        subtitle: `${items.length} pengumuman`,
        downloadFilename: `pengumuman-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'PENGUMUMAN SEKOLAH',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportWorkLinksExcel = () =>
    runAction(
      'links-xlsx',
      async () => {
        const res = await fetchWorkLinks();
        const items: WorkLinkRecord[] = res.items;
        downloadWorkbookXlsx({
          filename: `link-terkait-${todayIso}`,
          sheets: [
            {
              name: 'Link Terkait',
              title: `DAFTAR LINK KERJA & PORTAL RESMI — ${schoolName}`,
              subtitle: `Total: ${items.length} tautan`,
              headers: ['No', 'Judul Portal', 'Kategori', 'URL', 'Keterangan'],
              rows: items.map((l, i) => [i + 1, l.title, l.category, l.url, l.notes || '-']),
            },
          ],
        });
      },
      'Daftar link terkait (.xlsx) berhasil diunduh.'
    );

  const handleShareWorkLinksWa = () =>
    runAction('links-wa', async () => {
      const res = await fetchWorkLinks();
      const items = deduplicateByKey(res.items || [], (l) => l.id || l.url);
      const maxShow = 20;
      const lines: string[] = [`Total Tautan Resmi: *${items.length}*`, ''];
      if (items.length > 0) {
        items.slice(0, maxShow).forEach((l, i) => {
          lines.push(`${i + 1}. ${l.title}: ${l.url}`);
        });
        if (items.length > maxShow) {
          lines.push(`... dan ${items.length - maxShow} tautan lainnya.`);
        }
      } else {
        lines.push('Belum ada link terkait tersimpan.');
      }
      setSharePayload({
        title: 'Daftar Link Terkait Sekolah',
        subtitle: `${items.length} tautan`,
        downloadFilename: `link-terkait-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'DAFTAR LINK TERKAIT & PORTAL RESMI',
          schoolName,
          lines,
        }),
      });
    });

  const handleShareOfficialEduInfoWa = () =>
    runAction('official-info-wa', async () => {
      const state = await fetchOfficialEduInfoState();
      const items: OfficialEduInfoItem[] = deduplicateByKey(
        state.items || [],
        (it) => it.id || it.officialUrl
      );
      const maxShow = 12;
      const lines: string[] = [`Total Informasi Resmi: *${items.length}*`, ''];
      if (items.length > 0) {
        items.slice(0, maxShow).forEach((it, i) => {
          lines.push(
            `${i + 1}. *${it.title}*\n   ${it.agency} (${it.publishedDate || '-'})\n   ${it.officialUrl}`
          );
        });
        if (items.length > maxShow) {
          lines.push(`... dan ${items.length - maxShow} informasi lainnya.`);
        }
      } else {
        lines.push('Belum ada informasi pendidikan resmi tersimpan.');
      }
      setSharePayload({
        title: 'Informasi Pendidikan Resmi Terbaru',
        subtitle: `${items.length} informasi resmi tersimpan`,
        downloadFilename: `info-pendidikan-resmi-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'PUSAT INFORMASI PENDIDIKAN RESMI',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportStaffAccountsExcel = () =>
    runAction(
      'accounts-xlsx',
      async () => {
        const accounts: StaffAccount[] = await listStaffAccounts();
        downloadWorkbookXlsx({
          filename: `daftar-akun-pengguna-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Akun Pengguna',
              title: 'DAFTAR AKUN PENGGUNA SISTEM SEKOLAH',
              subtitle: `${schoolName} · Total: ${accounts.length} akun`,
              headers: ['No', 'Nama Lengkap', 'Peran', 'NIP', 'Username', 'Email', 'Kelas', 'Status'],
              rows: accounts.map((acc, idx) => [
                idx + 1,
                acc.fullName,
                STAFF_ROLE_LABELS[acc.role] || acc.role,
                acc.nip || '-',
                acc.username,
                acc.email || '-',
                acc.role === 'GURU' ? acc.assignedClass || '-' : '-',
                acc.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif',
              ]),
            },
          ],
        });
      },
      'Daftar akun pengguna (.xlsx) berhasil diunduh.'
    );

  const handleShareStaffAccountsWa = () =>
    runAction('accounts-wa', async () => {
      const raw = await listStaffAccounts();
      const accounts = deduplicateByKey(raw || [], (acc) => acc.id || acc.username);
      const activeCount = accounts.filter((acc) => acc.status === 'ACTIVE').length;
      const maxShow = 20;
      const lines: string[] = [
        `Total Akun: *${accounts.length}* (Aktif: ${activeCount} | Nonaktif: ${accounts.length - activeCount})`,
        '',
      ];
      if (accounts.length > 0) {
        accounts.slice(0, maxShow).forEach((acc, idx) => {
          lines.push(
            `${idx + 1}. ${acc.fullName} [${STAFF_ROLE_LABELS[acc.role] || acc.role}] — Username: ${acc.username}`
          );
        });
        if (accounts.length > maxShow) {
          lines.push(`... dan ${accounts.length - maxShow} akun lainnya.`);
        }
      } else {
        lines.push('Belum ada akun pengguna terdaftar.');
      }
      setSharePayload({
        title: 'Daftar Akun Login Pengguna (Tanpa Sandi)',
        subtitle: `${accounts.length} akun`,
        downloadFilename: `akun-pengguna-${todayIso}`,
        message: formatWhatsAppReport({
          title: 'DAFTAR AKUN LOGIN PENGGUNA SEKOLAH',
          schoolName,
          lines,
        }),
      });
    });

  const handleExportNotificationsExcel = () =>
    runAction(
      'notif-xlsx',
      async () => {
        const res = await listAdminNotifications();
        const items: AdminNotificationRecord[] = res.notifications;
        downloadWorkbookXlsx({
          filename: `notifikasi-aktivitas-${todayIso}.xlsx`,
          sheets: [
            {
              name: 'Notifikasi Aktivitas',
              title: 'LOG NOTIFIKASI AKTIVITAS GURU & SISWA',
              subtitle: `${schoolName} · Total: ${items.length}`,
              headers: ['No', 'Jenis', 'Status', 'Judul', 'Ringkasan', 'Pelaku', 'Waktu'],
              rows: items.map((item, idx) => [
                idx + 1,
                item.type,
                item.readAt ? 'Sudah Dibaca' : 'Belum Dibaca',
                item.title,
                item.summary,
                item.actorName,
                item.createdAt,
              ]),
            },
          ],
        });
      },
      'Log notifikasi aktivitas (.xlsx) berhasil diunduh.'
    );

  const handleExportSchoolProfileExcel = () => {
    downloadWorkbookXlsx({
      filename: 'identitas-pengaturan-sekolah',
      sheets: [
        {
          name: 'Identitas Sekolah',
          title: 'IDENTITAS & PENGATURAN SEKOLAH',
          subtitle: schoolName,
          headers: ['Bagian', 'Parameter', 'Nilai'],
          rows: [
            ['Identitas', 'Nama Sekolah', settings.identity.schoolName || '-'],
            ['Identitas', 'Kota / Kabupaten', settings.identity.city || '-'],
            ['Identitas', 'Instansi Pendidikan', settings.identity.department || '-'],
            ['Identitas', 'Alamat Sekolah', settings.identity.address || '-'],
            ['Identitas', 'Tahun Pelajaran', settings.identity.academicYear || '-'],
            ['Kepala Sekolah', 'Nama Lengkap', settings.principal.name || '-'],
            ['Kepala Sekolah', 'Jabatan', settings.principal.position || '-'],
            ['Kepala Sekolah', 'NIP', settings.principal.nip || '-'],
            ['Operator Sekolah', 'Nama Lengkap', settings.operator.name || '-'],
            ['Operator Sekolah', 'Jabatan', settings.operator.position || '-'],
            ['Operator Sekolah', 'NIP', settings.operator.nip || '-'],
          ],
        },
      ],
    });
    setSuccessMsg('Identitas & pengaturan sekolah (.xlsx) berhasil diunduh.');
  };

  const handleShareSchoolProfileWa = () => {
    setSharePayload({
      title: 'Identitas & Profil Sekolah',
      subtitle: schoolName,
      downloadFilename: 'identitas-sekolah',
      message: formatWhatsAppReport({
        title: 'IDENTITAS & PROFIL SEKOLAH',
        schoolName,
        lines: [
          `Instansi: ${settings.identity.department || '-'}`,
          `Kota/Kabupaten: ${settings.identity.city || '-'}`,
          `Alamat: ${settings.identity.address || '-'}`,
          `Tahun Pelajaran: ${settings.identity.academicYear || '-'}`,
          '',
          `Kepala Sekolah: ${settings.principal.name || '-'} (NIP ${settings.principal.nip || '-'})`,
          `Operator Sekolah: ${settings.operator.name || '-'}`,
        ],
      }),
    });
  };

  // ===========================================================================
  // HANDLERS — PROFIL AKUN SAYA
  // ===========================================================================

  const handleDownloadOwnProfile = () =>
    runAction(
      'own-profile-xlsx',
      async () => {
        const res = await fetchMyProfile();
        const roleLabel = STAFF_ROLE_LABELS[res.user.role] || res.user.role;
        const rows: Array<[string, string]> = [
          ['Nama Lengkap', res.user.fullName],
          ['Username', res.user.username],
          ['Peran', roleLabel],
          ['NIP', res.user.nip || '-'],
          ['Email', res.user.email || '-'],
          ['Sekolah', schoolName],
        ];
        if (res.teacherProfile) {
          const career = getTeacherCareerSummary(res.teacherProfile);
          rows.push(
            ['Jabatan / PTK', res.teacherProfile.jabatan || res.teacherProfile.jenisPtk || '-'],
            ['Status Kepegawaian', res.teacherProfile.statusKepegawaian || '-'],
            ['SK Awal Pertama', career.skAwal ? career.skAwal.periodLabel : '-'],
            ['Masa Kerja Otomatis', career.masaKerja ? career.masaKerja.longLabel : '-'],
            ['Batas Usia Pensiun', career.pensiun ? `${career.pensiun.bup} Tahun` : '-'],
            [
              'Perkiraan Pensiun',
              career.pensiun ? `${career.pensiun.pensiunLabel} (${career.pensiun.sisaLabel})` : '-',
            ]
          );
        }
        downloadWorkbookXlsx({
          filename: `profil-${(res.user.username || 'akun').toLowerCase()}.xlsx`,
          sheets: [
            {
              name: 'Profil Saya',
              title: `PROFIL AKUN & KEPEGAWAIAN — ${res.user.fullName}`,
              subtitle: schoolName,
              headers: ['Keterangan', 'Data'],
              rows,
            },
          ],
        });
      },
      'Profil akun & kepegawaian (.xlsx) berhasil diunduh.'
    );

  const handleShareOwnProfileWa = () =>
    runAction('own-profile-wa', async () => {
      const res = await fetchMyProfile();
      const roleLabel = STAFF_ROLE_LABELS[res.user.role] || res.user.role;
      if (res.teacherProfile) {
        setSharePayload({
          title: `Profil & Masa Kerja ${res.teacherProfile.nama}`,
          subtitle: schoolName,
          defaultPhone: res.teacherProfile.hp || '',
          downloadFilename: `profil-${res.teacherProfile.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          message: buildTeacherCareerShareText(res.teacherProfile, schoolName),
        });
        return;
      }
      setSharePayload({
        title: `Info Akun ${res.user.fullName}`,
        subtitle: schoolName,
        downloadFilename: `profil-${res.user.username}`,
        message: formatWhatsAppReport({
          title: 'INFO PROFIL AKUN SEKOLAH',
          schoolName,
          lines: [
            `Nama: ${res.user.fullName}`,
            `Username: ${res.user.username}`,
            `Peran: ${roleLabel}`,
            `NIP: ${res.user.nip || '-'}`,
            `Email: ${res.user.email || '-'}`,
          ],
        }),
      });
    });

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesQuery = (text: string) =>
    !normalizedQuery || text.toLowerCase().includes(normalizedQuery);

  const tabs: Array<{ id: DownloadTabId; label: string }> = [
    { id: 'KESISWAAN', label: 'Kesiswaan & Absensi' },
    { id: 'GURU_AKADEMIK', label: 'Guru & Pembelajaran' },
    { id: 'TATA_USAHA', label: 'Tata Usaha & Surat' },
    { id: 'LAPORAN_INFO', label: 'Laporan, Info & Akun' },
    { id: 'PROFIL', label: 'Profil Akun Saya' },
  ];

  // Reusable styled action buttons
  const renderActionBtn = (
    key: string,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    variant: 'primary' | 'secondary' | 'wa' = 'secondary',
    disabled = false
  ) => {
    const isBusy = busyKey === key;
    const toneClass =
      variant === 'primary'
        ? 'bg-[#1F6347] hover:bg-[#174D37] text-white border-[#1F6347]'
        : variant === 'wa'
          ? 'bg-[#EAF3EC] hover:bg-[#DCEBDD] text-[#17553B] border-[#BFD4C4]'
          : 'bg-white hover:bg-[#F3F5EF] text-[#1B3429] border-[#D4DCD0]';
    return (
      <button
        type="button"
        disabled={disabled || busyKey !== null}
        onClick={onClick}
        className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${toneClass}`}
      >
        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : icon}
        <span>{isBusy ? 'Memproses...' : label}</span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Standalone Print-Only Layer (untuk Surat, SPPD, Proposal, Notulen, e-Rapor) */}
      {printTarget && (
        <div className="hidden print:block">
          {printTarget.kind === 'LETTER' &&
            (printTarget.record.type === 'SUKET_PINDAH_SEKOLAH' ? (
              <SuratPindahSekolahPreview data={printTarget.record.data} settings={settings} />
            ) : printTarget.record.type === 'SURAT_TUGAS' ? (
              <SuratTugasPreview data={printTarget.record.data} settings={settings} />
            ) : printTarget.record.type === 'SURAT_LAIN_LAIN' ? (
              <SuratLainLainPreview data={printTarget.record.data} settings={settings} />
            ) : (
              <SuratKeteranganDiterimaPreview data={printTarget.record.data} settings={settings} />
            ))}

          {printTarget.kind === 'SPPD' && (
            <SppdDocumentPreview
              sppd={printTarget.record}
              kop={resolveKopContext(settings)}
              visiblePage="all"
            />
          )}

          {printTarget.kind === 'PROPOSAL' && (
            <ProposalPreview proposal={printTarget.record} settings={settings} />
          )}

          {printTarget.kind === 'NOTULEN' && (
            <NotulenPreview record={printTarget.record} settings={settings} />
          )}

          {printTarget.kind === 'ERAPOR' && (
            <div className="print-sheet p-4 space-y-4 text-xs text-black bg-white">
              <div className="text-center border-b border-black pb-2">
                <div className="text-sm font-bold uppercase">
                  LAPORAN HASIL BELAJAR PESERTA DIDIK (e-RAPOR)
                </div>
                <div className="font-semibold">
                  {schoolName} · Tahun Pelajaran {printTarget.academicYear} · Semester {printTarget.semester}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>Nama: <strong>{printTarget.row.studentName}</strong></div>
                <div>Rombel: <strong>{printTarget.row.rombel}</strong></div>
                <div>NISN / NIPD: {printTarget.row.nisn || '-'} / {printTarget.row.nipd || '-'}</div>
                <div>Keputusan: <strong>{printTarget.row.rapor?.promotionStatus || 'BELUM_DITETAPKAN'}</strong></div>
              </div>
              <table className="w-full border-collapse border border-black text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black p-1.5">No</th>
                    <th className="border border-black p-1.5 text-left">Mata Pelajaran</th>
                    <th className="border border-black p-1.5">Nilai Akhir</th>
                    <th className="border border-black p-1.5">Predikat</th>
                    <th className="border border-black p-1.5 text-left">Capaian Kompetensi</th>
                  </tr>
                </thead>
                <tbody>
                  {(printTarget.row.rapor?.subjects || []).map((s, idx) => (
                    <tr key={idx}>
                      <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                      <td className="border border-black p-1.5">{s.subjectName}</td>
                      <td className="border border-black p-1.5 text-center">{s.finalScore ?? '-'}</td>
                      <td className="border border-black p-1.5 text-center">{s.predicate || '-'}</td>
                      <td className="border border-black p-1.5">{s.competencyDesc || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-black p-2">
                  <strong>Ketidakhadiran:</strong> Sakit {printTarget.row.attendanceSummary.sakit} hr · Izin{' '}
                  {printTarget.row.attendanceSummary.izin} hr · Alpa {printTarget.row.attendanceSummary.alpa} hr
                </div>
                <div className="border border-black p-2">
                  <strong>Catatan Wali Kelas:</strong> {printTarget.row.rapor?.homeroomNote || '-'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Header Halaman Menu Unduh */}
      <header className="print-hidden rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_2px_10px_rgba(24,39,31,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Beranda"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] text-[#1B3429] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <MenuUnduhIcon className="w-10 h-10 shrink-0 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-[#1B3429] truncate">
              Menu Unduh, Cetak &amp; Bagikan WA
            </h1>
            <p className="text-xs text-[#52635A] truncate">
              Pusat ekspor Excel, PDF, Word, cetak dokumen, dan kirim ringkasan WhatsApp.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadTabSelectors()}
          disabled={loadingSelectors}
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] px-3 py-1.5 text-xs font-bold text-[#1B3429] cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingSelectors ? 'animate-spin' : ''}`} />
          <span>Segarkan Daftar</span>
        </button>
      </header>

      {/* Bilah Pencarian & Tab Kategori */}
      <div className="print-hidden rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-3 space-y-3 shadow-[0_2px_10px_rgba(24,39,31,0.03)]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#52635A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari jenis dokumen, laporan, surat, absensi, atau ekspor..."
            className="w-full min-h-[40px] rounded-xl border border-[#D4DCD0] bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-[#18271F] placeholder:text-[#74847A] focus:border-[#1F6347] focus:outline-none focus:ring-2 focus:ring-[#1F6347]/15"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1F6347] text-white shadow-xs'
                    : 'bg-white border border-[#D4DCD0] text-[#52635A] hover:text-[#1B3429] hover:bg-[#F3F5EF]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="print-hidden flex items-center justify-between gap-2 rounded-xl border border-[#BFD4C4] bg-[#EAF3EC] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#17553B]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1F6347]" />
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

      {/* ===================================================================== */}
      {/* TAB 1: KESISWAAN & ABSENSI                                            */}
      {/* ===================================================================== */}
      {activeTab === 'KESISWAAN' && (
        <div className="space-y-4">
          <div className="print-hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {canAccess('siswa') && matchesQuery('data induk siswa peserta didik excel whatsapp') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">Data Peserta Didik</h2>
                    <p className="text-xs text-[#52635A]">Unduh daftar siswa lengkap &amp; ringkasan rombel.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('siswa-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportStudentsExcel, 'primary')}
                  {renderActionBtn('siswa-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareStudentsWa, 'wa')}
                </div>
              </section>
            )}

            {canAccess('ppdb-spmb') && matchesQuery('ppdb spmb pendaftaran peserta didik baru excel') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">PPDB / SPMB</h2>
                    <p className="text-xs text-[#52635A]">Ekspor rekap pendaftar peserta didik baru.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('ppdb-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportPpdbExcel, 'primary')}
                </div>
              </section>
            )}

            {(canAccess('nipd-validasi') || canAccess('tanpa-nipd')) &&
              matchesQuery('validasi nipd nisn ganda tanpa nipd excel whatsapp') && (
                <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-[#1B3429]">Validasi &amp; Tanpa NIPD</h2>
                      <p className="text-xs text-[#52635A]">Laporan NIPD/NISN ganda dan siswa belum bernomor induk.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {renderActionBtn('nipd-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportNipdExcel, 'primary')}
                    {renderActionBtn('nipd-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareNipdWa, 'wa')}
                  </div>
                </section>
              )}

            {canAccess('mutasi-siswa') && matchesQuery('mutasi siswa masuk keluar pdf excel whatsapp') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">Mutasi Siswa</h2>
                    <p className="text-xs text-[#52635A]">Ekspor rekap mutasi siswa masuk &amp; keluar.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('mutasi-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportMutationsExcel, 'primary')}
                  {renderActionBtn('mutasi-pdf', 'Unduh PDF', <FileText className="w-3.5 h-3.5" />, handleExportMutationsPdf, 'secondary')}
                  {renderActionBtn('mutasi-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareMutationsWa, 'wa')}
                </div>
              </section>
            )}

            {canAccess('prestasi-pembinaan') && matchesQuery('prestasi pembinaan siswa excel whatsapp') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">Prestasi &amp; Pembinaan</h2>
                    <p className="text-xs text-[#52635A]">Rekap kejuaraan lomba, konseling, dan catatan pembinaan.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('prestasi-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportAchievementsExcel, 'primary')}
                  {renderActionBtn('prestasi-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareAchievementsWa, 'wa')}
                </div>
              </section>
            )}

            {canAccess('alumni-kelulusan') && matchesQuery('alumni kelulusan tracer study ijazah skl excel whatsapp') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">Alumni &amp; Kelulusan</h2>
                    <p className="text-xs text-[#52635A]">Data kelulusan, nomor SKL/ijazah, dan tracer study.</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('alumni-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportAlumniExcel, 'primary')}
                  {renderActionBtn('alumni-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareAlumniWa, 'wa')}
                </div>
              </section>
            )}
          </div>

          {/* Pusat Cetak & Ekspor Absensi Resmi */}
          {(canAccess('absen-siswa') || canAccess('rekap-absensi') || canAccess('absensi-ekskul')) &&
            matchesQuery('absensi kehadiran siswa bulanan semester tahunan ekskul cetak pdf excel dapodik') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
                <div className="print-hidden border-b border-[#D4DCD0] pb-2.5">
                  <h2 className="text-sm font-extrabold text-[#1B3429]">
                    Pusat Cetak &amp; Unduh Absensi Siswa / Ekskul (Format Dapodik)
                  </h2>
                  <p className="text-xs text-[#52635A]">
                    Cetak langsung atau unduh Excel &amp; PDF rekap absensi bulanan, semester, tahunan, maupun ekstrakurikuler.
                  </p>
                </div>
                <AttendancePrintCenterTab
                  month={attMonth}
                  onMonthChange={setAttMonth}
                  schoolDaysMode="5"
                  defaultAcademicYear={academicYear}
                  defaultSemester={semester}
                  defaultPaperSize={settings.identity.paperSize || 'A4'}
                  assignedClass={currentUser.assignedClass || ''}
                  userRole={isGuru ? 'GURU' : 'OPERATOR'}
                />
              </section>
            )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: GURU & PEMBELAJARAN                                            */}
      {/* ===================================================================== */}
      {activeTab === 'GURU_AKADEMIK' && (
        <div className="print-hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(canAccess('guru') || canAccess('tendik')) &&
            matchesQuery('guru tendik ptk kgb gaji pdf excel cetak whatsapp') && (
              <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3 md:col-span-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-[#1B3429]">
                        Data Guru, Tendik &amp; Riwayat KGB
                      </h2>
                      <p className="text-xs text-[#52635A]">
                        Unduh rekap massal, cetak daftar guru / rekap gaji KGB, atau cetak profil &amp; SK per guru.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('guru-xlsx', 'Excel Guru & Tendik', <Download className="w-3.5 h-3.5" />, handleExportTeachersExcel, 'primary')}
                  {renderActionBtn('kgb-xlsx', 'Excel Guru & KGB', <Download className="w-3.5 h-3.5" />, handleExportKgbAllExcel, 'secondary')}
                  {renderActionBtn('guru-print', 'Cetak Daftar Guru', <Printer className="w-3.5 h-3.5" />, handlePrintTeachersDaftar, 'secondary')}
                  {renderActionBtn('kgb-gaji-print', 'Cetak Rekap Gaji KGB', <Printer className="w-3.5 h-3.5" />, handlePrintKgbRekapGaji, 'secondary')}
                  {renderActionBtn('guru-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareTeachersWa, 'wa')}
                </div>

                {teachers.length > 0 && (
                  <div className="pt-2 border-t border-[#E2E8DE] flex flex-col sm:flex-row sm:items-center gap-2">
                    <select
                      aria-label="Pilih Guru atau Tendik"
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nama} {t.nip ? `· NIP ${t.nip}` : ''} ({t.jabatan || t.jenisPtk || 'PTK'})
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-wrap gap-2">
                      {renderActionBtn('kgb-teacher-pdf', 'PDF Riwayat KGB', <FileText className="w-3.5 h-3.5" />, handleDownloadSelectedTeacherKgbPdf, 'secondary')}
                      {renderActionBtn('kgb-teacher-profil-guru', 'Cetak Profil Guru', <Printer className="w-3.5 h-3.5" />, () => handlePrintSelectedTeacherProfile('profil-guru'), 'secondary')}
                      {renderActionBtn('kgb-teacher-riwayat-kgb', 'Cetak Riwayat KGB', <Printer className="w-3.5 h-3.5" />, () => handlePrintSelectedTeacherProfile('riwayat-kgb'), 'secondary')}
                    </div>
                  </div>
                )}
              </section>
            )}

          {canAccess('e-rapor') && matchesQuery('rapor leger penilaian siswa cetak excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3 md:col-span-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">e-Rapor &amp; Leger Nilai Siswa</h2>
                  <p className="text-xs text-[#52635A]">Unduh leger kelas (.xlsx) atau cetak lembar e-Rapor per siswa.</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                {raporRombels.length > 0 && (
                  <select
                    aria-label="Pilih Rombel Rapor"
                    value={selectedRaporRombel}
                    onChange={(e) => setSelectedRaporRombel(e.target.value)}
                    className="sm:w-44 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                  >
                    {raporRombels.map((r) => (
                      <option key={r} value={r}>
                        Kelas {r}
                      </option>
                    ))}
                  </select>
                )}
                {raporRows.length > 0 && (
                  <select
                    aria-label="Pilih Siswa untuk Cetak Rapor"
                    value={selectedRaporStudentId}
                    onChange={(e) => setSelectedRaporStudentId(e.target.value)}
                    className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                  >
                    {raporRows.map((row) => (
                      <option key={row.studentId} value={row.studentId}>
                        {row.studentName} ({row.nisn || row.nipd || 'Tanpa NISN'})
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('rapor-xlsx', 'Export Leger Excel', <Download className="w-3.5 h-3.5" />, handleExportRaporExcel, 'primary')}
                  {renderActionBtn('rapor-print', 'Cetak Lembar Rapor', <Printer className="w-3.5 h-3.5" />, handlePrintSelectedRapor, 'secondary', raporRows.length === 0)}
                </div>
              </div>
            </section>
          )}

          {canAccess('pembagian-tugas') && matchesQuery('pembagian tugas mengajar sk excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Pembagian Tugas Mengajar</h2>
                  <p className="text-xs text-[#52635A]">Ekspor SK pembagian jam mengajar &amp; tugas tambahan.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('tugas-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportPembagianTugasExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('perangkat-pembelajaran') && matchesQuery('perangkat pembelajaran modul ajar tp atp prota promes excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Perangkat Pembelajaran</h2>
                  <p className="text-xs text-[#52635A]">Ekspor daftar TP/ATP, Modul Ajar, Prota &amp; Promes.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('perangkat-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportPerangkatExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('jurnal-mengajar') && matchesQuery('jurnal mengajar harian guru excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <BookOpenCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Jurnal Mengajar Harian</h2>
                  <p className="text-xs text-[#52635A]">Ekspor catatan KBM, materi, dan rekap kehadiran kelas.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('jurnal-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportJurnalExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('jadwal-pelajaran') && matchesQuery('jadwal pelajaran mingguan rombel excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Jadwal Pelajaran</h2>
                  <p className="text-xs text-[#52635A]">Ekspor jadwal pelajaran mingguan seluruh rombel.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('jadwal-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportJadwalExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('penilaian-harian') && matchesQuery('nilai harian formatif sumatif bank soal kisi excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Nilai Harian &amp; Bank Soal</h2>
                  <p className="text-xs text-[#52635A]">Ekspor rekap buku nilai formatif/sumatif &amp; bank soal.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('nilai-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportNilaiBankSoalExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('portofolio-guru') && matchesQuery('portofolio diklat kinerja guru pkg skp excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Portofolio &amp; Diklat Guru</h2>
                  <p className="text-xs text-[#52635A]">Ekspor riwayat diklat, sertifikat, dan kinerja guru.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('portofolio-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportPortofolioExcel, 'primary')}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: TATA USAHA & PERSURATAN                                        */}
      {/* ===================================================================== */}
      {activeTab === 'TATA_USAHA' && (
        <div className="print-hidden grid grid-cols-1 gap-3.5">
          {canAccess('surat') && matchesQuery('surat resmi pindah diterima tugas lain pdf cetak excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">Arsip Surat Resmi Sekolah</h2>
                    <p className="text-xs text-[#52635A]">Pilih arsip surat untuk unduh PDF, cetak, atau bagikan via WA.</p>
                  </div>
                </div>
                {renderActionBtn('surat-xlsx', 'Rekap Arsip Excel', <Download className="w-3.5 h-3.5" />, handleExportLettersExcel, 'secondary')}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  aria-label="Pilih Arsip Surat"
                  value={selectedLetterId}
                  onChange={(e) => setSelectedLetterId(e.target.value)}
                  className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                >
                  {letters.length === 0 ? (
                    <option value="">— Belum ada arsip surat tersimpan —</option>
                  ) : (
                    letters.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.letterNumber} · {l.recipientName} ({l.letterDate})
                      </option>
                    ))
                  )}
                </select>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('surat-pdf', 'Unduh PDF', <FileText className="w-3.5 h-3.5" />, handleDownloadLetterPdf, 'primary', letters.length === 0)}
                  {renderActionBtn('surat-print', 'Cetak', <Printer className="w-3.5 h-3.5" />, handlePrintSelectedLetter, 'secondary', letters.length === 0)}
                  {renderActionBtn('surat-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareSelectedLetterWa, 'wa', letters.length === 0)}
                </div>
              </div>
            </section>
          )}

          {canAccess('sppd') && matchesQuery('sppd perjalanan dinas pdf cetak excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1B3429]">SPPD (Perjalanan Dinas)</h2>
                    <p className="text-xs text-[#52635A]">Unduh PDF 2 halaman, cetak langsung, rekap Excel, atau kirim ringkasan WA.</p>
                  </div>
                </div>
                {renderActionBtn('sppd-xlsx', 'Rekap SPPD Excel', <Download className="w-3.5 h-3.5" />, handleExportSppdExcel, 'secondary')}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  aria-label="Pilih Dokumen SPPD"
                  value={selectedSppdId}
                  onChange={(e) => setSelectedSppdId(e.target.value)}
                  className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                >
                  {sppds.length === 0 ? (
                    <option value="">— Belum ada arsip SPPD tersimpan —</option>
                  ) : (
                    sppds.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.sppdNumber} · {s.employeeName} → {s.destinationPlace}
                      </option>
                    ))
                  )}
                </select>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('sppd-pdf', 'Unduh PDF', <FileText className="w-3.5 h-3.5" />, handleDownloadSppdPdf, 'primary', sppds.length === 0)}
                  {renderActionBtn('sppd-print', 'Cetak', <Printer className="w-3.5 h-3.5" />, handlePrintSelectedSppd, 'secondary', sppds.length === 0)}
                  {renderActionBtn('sppd-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareSelectedSppdWa, 'wa', sppds.length === 0)}
                </div>
              </div>
            </section>
          )}

          {canAccess('proposal') && matchesQuery('proposal kegiatan anggaran rab word docx pdf cetak') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Proposal Kegiatan Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Unduh naskah proposal format Word (.docx), PDF, atau cetak langsung.</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  aria-label="Pilih Proposal"
                  value={selectedProposalId}
                  onChange={(e) => setSelectedProposalId(e.target.value)}
                  className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                >
                  {proposals.length === 0 ? (
                    <option value="">— Belum ada proposal tersimpan —</option>
                  ) : (
                    proposals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.proposalNumber || 'Draft'})
                      </option>
                    ))
                  )}
                </select>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('proposal-docx', 'Unduh Word', <Download className="w-3.5 h-3.5" />, () => handleDownloadProposalFile('docx'), 'primary', proposals.length === 0)}
                  {renderActionBtn('proposal-pdf', 'Unduh PDF', <FileText className="w-3.5 h-3.5" />, () => handleDownloadProposalFile('pdf'), 'secondary', proposals.length === 0)}
                  {renderActionBtn('proposal-print', 'Cetak', <Printer className="w-3.5 h-3.5" />, handlePrintSelectedProposal, 'secondary', proposals.length === 0)}
                </div>
              </div>
            </section>
          )}

          {canAccess('notulen-rapat') && matchesQuery('notulen rapat dinas word docx pdf cetak whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <NotebookPen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Notulen Rapat Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Unduh berita acara notulen rapat (.docx / .pdf), cetak, atau kirim ke WA.</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  aria-label="Pilih Notulen Rapat"
                  value={selectedNotulenId}
                  onChange={(e) => setSelectedNotulenId(e.target.value)}
                  className="flex-1 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                >
                  {notulenList.length === 0 ? (
                    <option value="">— Belum ada notulen rapat tersimpan —</option>
                  ) : (
                    notulenList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.notulenNumber} · {n.title} ({n.meetingDate})
                      </option>
                    ))
                  )}
                </select>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('notulen-docx', 'Unduh Word', <Download className="w-3.5 h-3.5" />, () => handleDownloadNotulenFile('docx'), 'primary', notulenList.length === 0)}
                  {renderActionBtn('notulen-pdf', 'Unduh PDF', <FileText className="w-3.5 h-3.5" />, () => handleDownloadNotulenFile('pdf'), 'secondary', notulenList.length === 0)}
                  {renderActionBtn('notulen-print', 'Cetak', <Printer className="w-3.5 h-3.5" />, handlePrintSelectedNotulen, 'secondary', notulenList.length === 0)}
                  {renderActionBtn('notulen-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareSelectedNotulenWa, 'wa', notulenList.length === 0)}
                </div>
              </div>
            </section>
          )}

          {canAccess('sarpras') && matchesQuery('sarpras inventaris dir perpustakaan buku peminjaman excel cetak') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Sarpras &amp; Perpustakaan</h2>
                  <p className="text-xs text-[#52635A]">Ekspor inventaris barang, cetak DIR, dan unduh katalog buku perpustakaan.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('sarpras-xlsx', 'Excel Inventaris Sarpras', <Download className="w-3.5 h-3.5" />, handleExportSarprasExcel, 'primary')}
                {renderActionBtn('sarpras-print', 'Cetak DIR Resmi', <Printer className="w-3.5 h-3.5" />, handlePrintSarprasDir, 'secondary')}
                {renderActionBtn('perpus-xlsx', 'Excel Perpustakaan', <BookMarked className="w-3.5 h-3.5" />, handleExportPerpusExcel, 'secondary')}
              </div>
            </section>
          )}

          {canAccess('layanan-arsip') && matchesQuery('piket ptk buku tamu uks kejadian brankas arsip excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Layanan Piket, Tamu, UKS &amp; Brankas Arsip</h2>
                  <p className="text-xs text-[#52635A]">Unduh rekap Excel piket PTK bulanan, buku tamu, UKS, dan daftar dokumen arsip.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('ops-piket', 'Excel Piket PTK', <Download className="w-3.5 h-3.5" />, () => handleExportSchoolOpsExcel('PIKET'), 'primary')}
                {renderActionBtn('ops-piket-wa', 'Bagikan Piket WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareStaffAttendanceWa, 'wa')}
                {renderActionBtn('ops-tamu', 'Excel Buku Tamu', <Download className="w-3.5 h-3.5" />, () => handleExportSchoolOpsExcel('TAMU'), 'secondary')}
                {renderActionBtn('ops-uks', 'Excel UKS & Kejadian', <Download className="w-3.5 h-3.5" />, () => handleExportSchoolOpsExcel('UKS'), 'secondary')}
                {renderActionBtn('ops-arsip', 'Excel Brankas Arsip', <Download className="w-3.5 h-3.5" />, () => handleExportSchoolOpsExcel('ARSIP'), 'secondary')}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: LAPORAN, INFO & AKUN                                           */}
      {/* ===================================================================== */}
      {activeTab === 'LAPORAN_INFO' && (
        <div className="print-hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {canAccess('laporan') && matchesQuery('pusat laporan terpadu dinas deadline excel cetak whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3 md:col-span-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">
                    Laporan Dinas &amp; Pusat Laporan Terpadu
                  </h2>
                  <p className="text-xs text-[#52635A]">
                    Unduh rekap laporan dinas atau cetak rekap terpadu per bidang administrasi.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  aria-label="Kategori Pusat Laporan Terpadu"
                  value={reportCenterCat}
                  onChange={(e) => setReportCenterCat(e.target.value as ReportCenterCategoryId)}
                  className="sm:w-64 min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#18271F]"
                >
                  <option value="kesiswaan">Pusat Laporan: Kesiswaan</option>
                  <option value="guru">Pusat Laporan: Guru &amp; Pengajaran</option>
                  <option value="kepegawaian">Pusat Laporan: Kepegawaian &amp; KGB</option>
                  <option value="tata-usaha">Pusat Laporan: Tata Usaha &amp; Surat</option>
                  <option value="sarpras">Pusat Laporan: Sarpras &amp; Perpustakaan</option>
                </select>
                <div className="flex flex-wrap gap-2">
                  {renderActionBtn('report-center-xlsx', 'Unduh Pusat Laporan', <Download className="w-3.5 h-3.5" />, handleExportReportCenterExcel, 'primary')}
                  {renderActionBtn('report-center-print', 'Cetak Pusat Laporan', <Printer className="w-3.5 h-3.5" />, handlePrintReportCenter, 'secondary')}
                  {renderActionBtn('dinas-xlsx', 'Excel Deadline Dinas', <Download className="w-3.5 h-3.5" />, handleExportDinasExcel, 'secondary')}
                  {renderActionBtn('dinas-wa', 'Bagikan WA Dinas', <MessageCircle className="w-3.5 h-3.5" />, handleShareDinasWa, 'wa')}
                </div>
              </div>
            </section>
          )}

          {canAccess('agenda-harian') && matchesQuery('agenda harian kegiatan sekolah excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Agenda Harian Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Ekspor daftar agenda dan kirim ringkasan ke WhatsApp.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('agenda-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportAgendaExcel, 'primary')}
                {renderActionBtn('agenda-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareAgendaWa, 'wa')}
              </div>
            </section>
          )}

          {canAccess('kalender-pendidikan') && matchesQuery('kalender pendidikan semester libur ujian excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Kalender Pendidikan</h2>
                  <p className="text-xs text-[#52635A]">Ekspor jadwal kegiatan akademik &amp; hari efektif sekolah.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('kalender-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportKalenderExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('pengumuman') && matchesQuery('pengumuman sekolah informasi papan pengumuman excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Pengumuman Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Ekspor pengumuman resmi atau bagikan cepat lewat WhatsApp.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('pengumuman-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportAnnouncementsExcel, 'primary')}
                {renderActionBtn('pengumuman-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareAnnouncementsWa, 'wa')}
              </div>
            </section>
          )}

          {canAccess('link-terkait') && matchesQuery('link terkait portal resmi dapodik arkas excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Link Terkait Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Ekspor tautan kerja resmi atau bagikan daftar link ke WA.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('links-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportWorkLinksExcel, 'primary')}
                {renderActionBtn('links-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareWorkLinksWa, 'wa')}
              </div>
            </section>
          )}

          {canAccess('info-pendidikan-resmi') && matchesQuery('pusat informasi pendidikan resmi kemendikdasmen pip bos dapodik whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Info Pendidikan Resmi</h2>
                  <p className="text-xs text-[#52635A]">Bagikan rangkuman info PIP, BOS, dan Dapodik terbaru ke WA.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('official-info-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareOfficialEduInfoWa, 'wa')}
              </div>
            </section>
          )}

          {canAccess('manajemen-akun-guru') && matchesQuery('akun pengguna login guru staf operator excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <UserCog className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Manajemen Akun Pengguna</h2>
                  <p className="text-xs text-[#52635A]">Unduh daftar username &amp; peran (tanpa password) atau bagikan WA.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('accounts-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportStaffAccountsExcel, 'primary')}
                {renderActionBtn('accounts-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareStaffAccountsWa, 'wa')}
              </div>
            </section>
          )}

          {canAccess('notifikasi-admin') && matchesQuery('notifikasi aktivitas admin perubahan data excel') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Log Notifikasi Aktivitas</h2>
                  <p className="text-xs text-[#52635A]">Unduh riwayat aktivitas &amp; pengajuan perubahan data.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('notif-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportNotificationsExcel, 'primary')}
              </div>
            </section>
          )}

          {canAccess('pengaturan') && matchesQuery('identitas sekolah kepala sekolah operator pengaturan excel whatsapp') && (
            <section className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#1B3429]">Identitas &amp; Profil Sekolah</h2>
                  <p className="text-xs text-[#52635A]">Unduh identitas sekolah &amp; pejabat atau bagikan ke WhatsApp.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {renderActionBtn('school-xlsx', 'Unduh Excel', <Download className="w-3.5 h-3.5" />, handleExportSchoolProfileExcel, 'primary')}
                {renderActionBtn('school-wa', 'Bagikan WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareSchoolProfileWa, 'wa')}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: PROFIL AKUN SAYA                                               */}
      {/* ===================================================================== */}
      {activeTab === 'PROFIL' && (
        <div className="print-hidden rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#1B3429]">
                Profil Akun &amp; Kepegawaian Saya ({currentUser.fullName})
              </h2>
              <p className="text-xs text-[#52635A]">
                Unduh kartu ringkasan akun, SK awal, masa kerja otomatis, serta perkiraan pensiun atau bagikan melalui WhatsApp.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {renderActionBtn('own-profile-xlsx', 'Unduh Profil Saya (.xlsx)', <Download className="w-3.5 h-3.5" />, handleDownloadOwnProfile, 'primary')}
            {renderActionBtn('own-profile-wa', 'Bagikan Profil ke WA', <MessageCircle className="w-3.5 h-3.5" />, handleShareOwnProfileWa, 'wa')}
          </div>
        </div>
      )}

      {/* Modal Cetak KGB / Daftar Guru / Profil Guru */}
      {kgbPrintRequest && (
        <KgbPrintReports
          request={kgbPrintRequest}
          settings={settings}
          onClose={() => setKgbPrintRequest(null)}
        />
      )}

      {/* Modal Bagikan WhatsApp */}
      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
