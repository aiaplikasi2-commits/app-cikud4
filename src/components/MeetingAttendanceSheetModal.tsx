import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  Printer,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { SchoolPaperSize, SchoolSettings } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import type { NotulenRecord } from '../types/notulen';
import { resolveAssetUrl } from '../lib/authApi';
import { listTeachers } from '../lib/teacherApi';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
  resolveKopContext,
} from '../lib/sppdHelpers';
import {
  generateMeetingAttendancePdf,
  MEETING_ROLE_GROUP_LABELS,
  MEETING_ROLE_GROUP_ORDER,
  type MeetingAttendancePerson,
  type MeetingRoleGroup,
  type MeetingRowHeight,
  type MeetingSignatureStyle,
} from '../lib/meetingAttendancePdf';

interface MeetingAttendanceSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SchoolSettings;
  prefillNotulen?: NotulenRecord | null;
}

interface StaffOverride {
  included: boolean;
  group?: MeetingRoleGroup;
  positionLabel?: string;
}

interface ManualAttendee {
  id: string;
  name: string;
  nip: string;
  positionLabel: string;
  group: MeetingRoleGroup;
  statusLabel: string;
}

interface StoredPrefs {
  overrides: Record<string, StaffOverride>;
  manualAttendees: ManualAttendee[];
}

const PREFS_STORAGE_KEY = 'meeting_attendance_prefs_v1';
const DEFAULT_PEMDA_LOGO = '/assets/aistudio/LOGO_KOTA_44c6ccf7.png';
const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/logo_1128ead8.png';

const GROUP_OPTIONS: MeetingRoleGroup[] = [
  'KEPALA_SEKOLAH',
  'GURU_PNS',
  'GURU_PPPK',
  'GURU_LAINNYA',
  'TENDIK',
  'PENJAGA',
  'MANUAL',
];

function getTodayIsoJakarta(): string {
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

function readStoredPrefs(): StoredPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { overrides: {}, manualAttendees: [] };
    const parsed = JSON.parse(raw);
    return {
      overrides:
        parsed?.overrides && typeof parsed.overrides === 'object'
          ? parsed.overrides
          : {},
      manualAttendees: Array.isArray(parsed?.manualAttendees)
        ? parsed.manualAttendees
        : [],
    };
  } catch {
    return { overrides: {}, manualAttendees: [] };
  }
}

function saveStoredPrefs(prefs: StoredPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function classifyTeacher(
  t: TeacherListItem,
  principalNameSetting: string,
  principalPosSetting: string
): { group: MeetingRoleGroup; positionLabel: string; subOrder: number; statusLabel: string } {
  const namaLower = (t.nama || '').trim().toLowerCase();
  const jenisLower = (t.jenisPtk || '').trim().toLowerCase();
  const jabatanLower = (t.jabatan || '').trim().toLowerCase();
  const statusRaw = (t.statusKepegawaian || '').trim();
  const statusLower = statusRaw.toLowerCase();
  const pNameLower = principalNameSetting.trim().toLowerCase();
  const pPosLower = principalPosSetting.trim().toLowerCase();

  const matchesPrincipalSetting =
    Boolean(pNameLower) && namaLower === pNameLower;

  if (
    jenisLower.includes('kepala sekolah') ||
    jenisLower.includes('kepsek') ||
    jabatanLower.includes('kepala sekolah') ||
    jabatanLower.includes('kepsek') ||
    jabatanLower.startsWith('plt') ||
    matchesPrincipalSetting
  ) {
    const isPlt =
      jabatanLower.includes('plt') ||
      jenisLower.includes('plt') ||
      (matchesPrincipalSetting && pPosLower.includes('plt'));
    return {
      group: 'KEPALA_SEKOLAH',
      positionLabel: isPlt ? 'Plt. Kepala Sekolah' : 'Kepala Sekolah',
      subOrder: isPlt ? 1 : 0,
      statusLabel: statusRaw || '-',
    };
  }

  if (
    jabatanLower.includes('penjaga') ||
    jenisLower.includes('penjaga') ||
    jabatanLower.includes('pesuruh') ||
    jabatanLower.includes('keamanan') ||
    jabatanLower.includes('satpam') ||
    jabatanLower.includes('kebersihan') ||
    jabatanLower.includes('caraka')
  ) {
    return {
      group: 'PENJAGA',
      positionLabel: (t.jabatan || '').trim() || 'Penjaga Sekolah',
      subOrder: 0,
      statusLabel: statusRaw || '-',
    };
  }

  if (
    jenisLower.includes('tenaga kependidikan') ||
    jenisLower.includes('tendik') ||
    jenisLower.includes('tata usaha') ||
    jenisLower.includes('operator') ||
    jenisLower.includes('pustakawan') ||
    jenisLower.includes('administrasi') ||
    jenisLower.includes('staf')
  ) {
    const label = (t.jabatan || '').trim() || 'Tendik';
    return {
      group: 'TENDIK',
      positionLabel: label,
      subOrder: statusLower.includes('pns') ? 0 : statusLower.includes('pppk') || statusLower.includes('p3k') ? 1 : 2,
      statusLabel: statusRaw || '-',
    };
  }

  if (statusLower.includes('pns')) {
    return {
      group: 'GURU_PNS',
      positionLabel: (t.jabatan || '').trim() || 'Guru PNS',
      subOrder: 0,
      statusLabel: 'PNS',
    };
  }

  if (statusLower.includes('pppk') || statusLower.includes('p3k')) {
    const isParuhWaktu = statusLower.includes('paruh waktu');
    return {
      group: 'GURU_PPPK',
      positionLabel: (t.jabatan || '').trim() || (isParuhWaktu ? 'Guru PPPK PW' : 'Guru PPPK'),
      subOrder: isParuhWaktu ? 1 : 0,
      statusLabel: isParuhWaktu ? 'PPPK PW' : 'PPPK',
    };
  }

  return {
    group: 'GURU_LAINNYA',
    positionLabel: (t.jabatan || '').trim() || 'Guru',
    subOrder: 0,
    statusLabel: statusRaw || '-',
  };
}

function getGroupBadgeClass(group: MeetingRoleGroup): string {
  switch (group) {
    case 'KEPALA_SEKOLAH':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'GURU_PNS':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'GURU_PPPK':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'GURU_LAINNYA':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'TENDIK':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'PENJAGA':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export const MeetingAttendanceSheetModal: React.FC<MeetingAttendanceSheetModalProps> = ({
  isOpen,
  onClose,
  settings,
  prefillNotulen,
}) => {
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(false);

  const [prefs, setPrefs] = useState<StoredPrefs>(() => readStoredPrefs());
  const [activeControlTab, setActiveControlTab] = useState<'info' | 'peserta'>('peserta');

  // Document info state
  const [titleText, setTitleText] = useState('DAFTAR HADIR RAPAT SEKOLAH');
  const [meetingDate, setMeetingDate] = useState<string>(() => getTodayIsoJakarta());
  const [meetingTime, setMeetingTime] = useState('08.00 WIB s.d. Selesai');
  const [location, setLocation] = useState('');
  const [agenda, setAgenda] = useState('Rapat Koordinasi Dewan Guru & Tendik');
  const [cityOverride, setCityOverride] = useState('');
  const [notulisName, setNotulisName] = useState('');
  const [notulisNip, setNotulisNip] = useState('');
  const [blankExtraRows, setBlankExtraRows] = useState<number>(3);

  // Layout options
  const [paperSize, setPaperSize] = useState<SchoolPaperSize>(
    settings.identity.paperSize || 'A4'
  );
  const [signatureStyle, setSignatureStyle] =
    useState<MeetingSignatureStyle>('ZIGZAG');
  const [rowHeightMode, setRowHeightMode] =
    useState<MeetingRowHeight>('STANDAR');
  const [showKop, setShowKop] = useState(true);
  const [showNip, setShowNip] = useState(true);
  const [showStatus, setShowStatus] = useState(true);
  const [showNotes, setShowNotes] = useState(true);
  const [showPrincipalSignatureImg, setShowPrincipalSignatureImg] = useState(false);

  // Manual attendee form
  const [mName, setMName] = useState('');
  const [mNip, setMNip] = useState('');
  const [mRole, setMRole] = useState('');
  const [mGroup, setMGroup] = useState<MeetingRoleGroup>('MANUAL');
  const [mStatus, setMStatus] = useState('');

  const [downloading, setDownloading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const kop = useMemo(
    () =>
      resolveKopContext(settings, {
        schoolName: settings.identity.schoolName || '',
        department: 'DINAS PENDIDIKAN',
        city: 'KOTA BEKASI',
        address: '',
        principalName: '',
        principalPosition: 'Kepala Sekolah',
        principalNip: '',
        logoUrl: null,
        logoPemdaUrl: null,
        ttdUrl: null,
        stempelUrl: null,
      }),
    [settings]
  );

  // Prefill from Notulen when opened
  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setCityOverride(formatCityDisplay(settings.identity.city || kop.city || 'Kota Bekasi'));
    setPaperSize(settings.identity.paperSize || 'A4');
    if (prefillNotulen) {
      setTitleText('DAFTAR HADIR RAPAT SEKOLAH');
      setMeetingDate(prefillNotulen.meetingDate || getTodayIsoJakarta());
      setMeetingTime(prefillNotulen.meetingTime || '08.00 WIB s.d. Selesai');
      setLocation(prefillNotulen.location || settings.identity.schoolName || '');
      setAgenda(prefillNotulen.title || '');
      setNotulisName(prefillNotulen.notulisName || '');
      setNotulisNip(prefillNotulen.notulisNip || '');
    } else {
      setLocation((prev) => prev || settings.identity.schoolName || '');
    }
  }, [isOpen, prefillNotulen, settings, kop.city]);

  // Load teachers from API when opened
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingTeachers(true);
    listTeachers()
      .then((res) => {
        if (!active) return;
        setTeachers(res.teachers || []);
      })
      .catch(() => {
        if (!active) return;
        setFeedback({
          type: 'error',
          text: 'Gagal memuat Data Pendidik & Tendik. Anda tetap dapat menambahkan peserta secara manual.',
        });
      })
      .finally(() => {
        if (active) setLoadingTeachers(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, downloading, onClose]);

  const updatePrefs = (updater: (prev: StoredPrefs) => StoredPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveStoredPrefs(next);
      return next;
    });
  };

  const setTeacherOverride = (teacherId: string, patch: Partial<StaffOverride>) => {
    updatePrefs((prev) => {
      const curr = prev.overrides[teacherId] ?? { included: true };
      return {
        ...prev,
        overrides: {
          ...prev.overrides,
          [teacherId]: { ...curr, ...patch },
        },
      };
    });
  };

  const handleAddManualAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = mName.trim();
    if (!cleanName) return;
    const defaultRole =
      mGroup === 'KEPALA_SEKOLAH'
        ? 'Plt. Kepala Sekolah'
        : mGroup === 'PENJAGA'
          ? 'Penjaga Sekolah'
          : mGroup === 'MANUAL'
            ? 'Tamu / Undangan'
            : MEETING_ROLE_GROUP_LABELS[mGroup];
    const defaultStatus =
      mGroup === 'GURU_PNS'
        ? 'PNS'
        : mGroup === 'GURU_PPPK'
          ? 'PPPK'
          : '-';

    const entry: ManualAttendee = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      nip: mNip.trim(),
      positionLabel: mRole.trim() || defaultRole,
      group: mGroup,
      statusLabel: mStatus.trim() || defaultStatus,
    };
    updatePrefs((prev) => ({
      ...prev,
      manualAttendees: [...prev.manualAttendees, entry],
    }));
    setMName('');
    setMNip('');
    setMRole('');
    setMStatus('');
  };

  const handleRemoveManual = (id: string) => {
    updatePrefs((prev) => ({
      ...prev,
      manualAttendees: prev.manualAttendees.filter((m) => m.id !== id),
    }));
  };

  const handleResetClassification = () => {
    updatePrefs((prev) => ({
      ...prev,
      overrides: {},
    }));
    setFeedback({
      type: 'success',
      text: 'Urutan dan kategori guru/tendik dikembalikan ke pengaturan otomatis.',
    });
  };

  // Build unified sortable list for management UI
  const managedStaff = useMemo(() => {
    const items = teachers.map((t) => {
      const auto = classifyTeacher(
        t,
        kop.principalName || '',
        kop.principalPosition || ''
      );
      const ov = prefs.overrides[t.id];
      const group = ov?.group ?? auto.group;
      const positionLabel =
        ov?.positionLabel !== undefined && ov.positionLabel.trim() !== ''
          ? ov.positionLabel
          : ov?.group && ov.group !== auto.group
            ? MEETING_ROLE_GROUP_LABELS[ov.group]
            : auto.positionLabel;
      return {
        id: t.id,
        name: t.nama || '',
        nip: t.nip || '',
        group,
        subOrder: ov?.group && ov.group !== auto.group ? 0 : auto.subOrder,
        positionLabel,
        statusLabel: auto.statusLabel,
        included: ov?.included !== false,
        isManual: false as const,
      };
    });

    const manuals = prefs.manualAttendees.map((m) => ({
      id: m.id,
      name: m.name,
      nip: m.nip,
      group: m.group,
      subOrder: 2,
      positionLabel: m.positionLabel || MEETING_ROLE_GROUP_LABELS[m.group],
      statusLabel: m.statusLabel || '-',
      included: true,
      isManual: true as const,
    }));

    return [...items, ...manuals].sort((a, b) => {
      const ga = MEETING_ROLE_GROUP_ORDER[a.group];
      const gb = MEETING_ROLE_GROUP_ORDER[b.group];
      if (ga !== gb) return ga - gb;
      if (a.subOrder !== b.subOrder) return a.subOrder - b.subOrder;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [teachers, prefs, kop.principalName, kop.principalPosition]);

  // Final printable rows (only included + blank extra rows at the bottom)
  const printableAttendees = useMemo<MeetingAttendancePerson[]>(() => {
    const active: MeetingAttendancePerson[] = managedStaff
      .filter((s) => s.included)
      .map((s) => ({
        id: s.id,
        name: s.name,
        nip: s.nip,
        positionLabel: s.positionLabel,
        group: s.group,
        statusLabel: s.statusLabel,
      }));

    for (let i = 0; i < Math.max(0, blankExtraRows); i++) {
      active.push({
        id: `blank-${i}`,
        name: '',
        nip: '',
        positionLabel: '',
        group: 'MANUAL',
        statusLabel: '',
        isBlankRow: true,
      });
    }
    return active;
  }, [managedStaff, blankExtraRows]);

  const namedCount = useMemo(
    () => printableAttendees.filter((a) => !a.isBlankRow).length,
    [printableAttendees]
  );

  // Pick head attendee (#1) for left signature block
  const headAttendee = useMemo(
    () =>
      printableAttendees.find(
        (a) => a.group === 'KEPALA_SEKOLAH' && !a.isBlankRow
      ),
    [printableAttendees]
  );

  const cityDisplay = formatCityDisplay(cityOverride || kop.city || 'Kota Bekasi');
  const dayDateDisplay = meetingDate
    ? formatIndonesianDayAndDate(meetingDate)
    : '........................................';
  const dateOnlyDisplay = meetingDate
    ? formatIndonesianDateOnly(meetingDate)
    : '........................';

  const handleDownloadPdf = async () => {
    if (printableAttendees.length === 0) return;
    setDownloading(true);
    setFeedback(null);
    try {
      await generateMeetingAttendancePdf(printableAttendees, kop, {
        titleText,
        meetingDate,
        meetingTime,
        location,
        agenda,
        cityLabel: cityDisplay,
        paperSize,
        signatureStyle,
        rowHeightMode,
        showKop,
        showNip,
        showStatus,
        showNotes,
        showPrincipalSignatureImg,
        principalLabelOverride: headAttendee?.positionLabel || kop.principalPosition,
        principalNameOverride: headAttendee?.name || kop.principalName,
        principalNipOverride: headAttendee?.nip || kop.principalNip,
        notulisName,
        notulisNip,
      });
      setFeedback({
        type: 'success',
        text: `PDF Daftar Hadir Rapat (${namedCount} peserta) berhasil diunduh.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal membuat file PDF daftar hadir rapat.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintBrowser = () => {
    if (printableAttendees.length === 0) return;
    document.body.classList.add('printing-meeting-attendance');
    const cleanup = () => {
      document.body.classList.remove('printing-meeting-attendance');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 60);
  };

  if (!isOpen) return null;

  const rowHeightClass = rowHeightMode === 'LEGA' ? 'h-12' : 'h-9';
  const resolveImg = (url: string | null | undefined, fallback?: string): string => {
    const raw = (url || fallback || '').trim();
    if (!raw) return '';
    return raw.startsWith('/assets/') ? raw : resolveAssetUrl(raw) || '';
  };
  const pemdaLogoSrc = resolveImg(kop.logoPemdaUrl, DEFAULT_PEMDA_LOGO);
  const schoolLogoSrc = resolveImg(kop.logoUrl, DEFAULT_SCHOOL_LOGO);
  const stempelSrc = resolveImg(kop.stempelUrl);
  const ttdSrc = resolveImg(kop.ttdUrl);

  const principalLabel =
    headAttendee?.positionLabel?.trim() ||
    kop.principalPosition?.trim() ||
    'Kepala Sekolah';
  const principalName =
    headAttendee?.name?.trim() || kop.principalName?.trim() || '';
  const principalNip =
    headAttendee?.nip?.trim() || kop.principalNip?.trim() || '';

  return createPortal(
    <div
      className="meeting-attendance-print-portal fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[2px] print:static print:bg-white print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Hadir Rapat Sekolah"
    >
      {/* Top Bar */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2 bg-white border-b border-[#D4DCD0] px-4 py-3 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#1B3429] truncate">
              Daftar Hadir Rapat Sekolah
            </h2>
            <p className="text-[11px] text-[#52635A] truncate">
              Urutan otomatis: Kepala Sekolah/Plt. → Guru PNS → Guru PPPK → Tendik → Penjaga ·{' '}
              {namedCount} peserta
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloading || printableAttendees.length === 0}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Unduh PDF Siap Cetak</span>
          </button>
          <button
            type="button"
            disabled={printableAttendees.length === 0}
            onClick={handlePrintBrowser}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Langsung</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] text-[#1B3429] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`print-hidden px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 shrink-0 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-b border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden print:block print:overflow-visible">
        {/* Sidebar Controls */}
        <aside className="print-hidden w-full lg:w-[340px] xl:w-[360px] shrink-0 bg-[#FAFBF8] border-b lg:border-b-0 lg:border-r border-[#D4DCD0] flex flex-col max-h-[42vh] lg:max-h-none">
          {/* Control Sub-tabs */}
          <div className="grid grid-cols-2 gap-1 p-2.5 border-b border-[#DCE4D9] bg-white shrink-0 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveControlTab('peserta')}
              className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl cursor-pointer ${
                activeControlTab === 'peserta'
                  ? 'bg-[#1F6347] text-white'
                  : 'text-[#52635A] hover:bg-[#F3F5EF]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Peserta &amp; Urutan ({namedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveControlTab('info')}
              className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl cursor-pointer ${
                activeControlTab === 'info'
                  ? 'bg-[#1F6347] text-white'
                  : 'text-[#52635A] hover:bg-[#F3F5EF]'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Info Rapat &amp; Cetak</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {activeControlTab === 'peserta' ? (
              <>
                {/* Tambah Peserta Manual */}
                <form
                  onSubmit={handleAddManualAttendee}
                  className="rounded-xl border border-[#DCE4D9] bg-white p-2.5 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#1B3429]">
                    <UserPlus className="w-3.5 h-3.5 text-[#1F6347]" />
                    <span>Tambah Peserta Manual</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="Nama lengkap peserta..."
                    className="w-full min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[11px]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={mGroup}
                      onChange={(e) => setMGroup(e.target.value as MeetingRoleGroup)}
                      className="min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[10.5px] font-semibold"
                    >
                      {GROUP_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {MEETING_ROLE_GROUP_LABELS[g]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={mRole}
                      onChange={(e) => setMRole(e.target.value)}
                      placeholder="Jabatan (mis. Plt. KS / Komite)"
                      className="min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[10.5px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={mNip}
                      onChange={(e) => setMNip(e.target.value)}
                      placeholder="NIP (opsional)"
                      className="min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[10.5px] tabular-nums"
                    />
                    <input
                      type="text"
                      value={mStatus}
                      onChange={(e) => setMStatus(e.target.value)}
                      placeholder="Status (PNS/P3K/Tamu)"
                      className="min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[10.5px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1F6347] hover:bg-[#174d37] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tambahkan ke Daftar Hadir</span>
                  </button>
                </form>

                {/* Extra blank lines control */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE4D9] bg-white px-2.5 py-2">
                  <span className="text-[11px] font-bold text-[#32463B]">
                    Baris Kosong Tulis Tangan
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setBlankExtraRows((n) => Math.max(0, n - 1))}
                      className="w-7 h-7 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-7 text-center font-extrabold tabular-nums">
                      {blankExtraRows}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBlankExtraRows((n) => Math.min(15, n + 1))}
                      className="w-7 h-7 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Staff & Manual List with Group Reassign */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#1B3429]">
                      Daftar Guru, Tendik &amp; Peserta
                    </span>
                    <button
                      type="button"
                      onClick={handleResetClassification}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#52635A] hover:text-[#1F6347] cursor-pointer"
                      title="Kembalikan urutan & kategori otomatis"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Urutan</span>
                    </button>
                  </div>

                  {loadingTeachers ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memuat data guru &amp; tendik...</span>
                    </div>
                  ) : managedStaff.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D4DCD0] p-4 text-center text-[11px] text-slate-500">
                      Belum ada peserta. Tambahkan lewat form di atas.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {managedStaff.map((person, idx) => (
                        <div
                          key={person.id}
                          className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                            person.included
                              ? 'border-[#D4DCD0] bg-white'
                              : 'border-slate-200 bg-slate-100/80 opacity-65'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {!person.isManual ? (
                              <input
                                type="checkbox"
                                checked={person.included}
                                onChange={(e) =>
                                  setTeacherOverride(person.id, {
                                    included: e.target.checked,
                                  })
                                }
                                className="mt-0.5 cursor-pointer"
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-slate-500 mt-0.5 tabular-nums">
                                {idx + 1}.
                              </span>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] font-bold text-[#1B3429] truncate">
                                  {person.name}
                                </span>
                                <span
                                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${getGroupBadgeClass(
                                    person.group
                                  )}`}
                                >
                                  {MEETING_ROLE_GROUP_LABELS[person.group]}
                                </span>
                              </div>
                              {person.nip && (
                                <div className="text-[10px] text-slate-500 tabular-nums">
                                  NIP. {person.nip}
                                </div>
                              )}
                            </div>
                            {person.isManual && (
                              <button
                                type="button"
                                onClick={() => handleRemoveManual(person.id)}
                                className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                                title="Hapus peserta manual"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {!person.isManual && person.included && (
                            <div className="grid grid-cols-2 gap-1.5 pl-5">
                              <select
                                value={person.group}
                                onChange={(e) =>
                                  setTeacherOverride(person.id, {
                                    group: e.target.value as MeetingRoleGroup,
                                    positionLabel:
                                      e.target.value === 'KEPALA_SEKOLAH'
                                        ? 'Kepala Sekolah'
                                        : e.target.value === 'PENJAGA'
                                          ? 'Penjaga Sekolah'
                                          : e.target.value === 'TENDIK'
                                            ? 'Tendik'
                                            : undefined,
                                  })
                                }
                                className="min-h-[28px] px-1.5 py-0.5 rounded-md border border-[#D4DCD0] bg-[#FAFBF8] text-[10px] font-semibold"
                                title="Ubah kelompok urutan (Kepala Sekolah/Plt., Guru PNS, P3K, Tendik, Penjaga)"
                              >
                                {GROUP_OPTIONS.map((g) => (
                                  <option key={g} value={g}>
                                    {MEETING_ROLE_GROUP_LABELS[g]}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={person.positionLabel}
                                onChange={(e) =>
                                  setTeacherOverride(person.id, {
                                    positionLabel: e.target.value,
                                  })
                                }
                                placeholder="Label jabatan"
                                className="min-h-[28px] px-2 py-0.5 rounded-md border border-[#D4DCD0] bg-[#FAFBF8] text-[10px]"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Judul Dokumen
                    </label>
                    <input
                      type="text"
                      value={titleText}
                      onChange={(e) => setTitleText(e.target.value)}
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-[#52635A]">
                        Hari &amp; Tanggal Rapat
                      </label>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setMeetingDate(getTodayIsoJakarta())}
                          className="font-bold text-[#1F6347] hover:underline cursor-pointer"
                        >
                          Hari Ini
                        </button>
                        {meetingDate && (
                          <button
                            type="button"
                            onClick={() => setMeetingDate('')}
                            className="font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            Kosongkan
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="date"
                      value={meetingDate}
                      onChange={(e) => setMeetingDate(e.target.value)}
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Waktu / Pukul
                    </label>
                    <input
                      type="text"
                      value={meetingTime}
                      onChange={(e) => setMeetingTime(e.target.value)}
                      placeholder="08.00 WIB s.d. Selesai"
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Tempat
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Ruang Guru / Aula Sekolah"
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Agenda / Acara
                    </label>
                    <textarea
                      rows={2}
                      value={agenda}
                      onChange={(e) => setAgenda(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Tempat / Kota (Tanda Tangan)
                    </label>
                    <input
                      type="text"
                      value={cityOverride}
                      onChange={(e) => setCityOverride(e.target.value)}
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#D4DCD0] bg-white"
                    />
                  </div>
                </div>

                {/* Notulis */}
                <div className="rounded-xl border border-[#DCE4D9] bg-white p-2.5 space-y-2">
                  <div className="text-[11px] font-extrabold text-[#1B3429]">
                    Notulis / Sekretaris Rapat
                  </div>
                  <input
                    type="text"
                    value={notulisName}
                    onChange={(e) => setNotulisName(e.target.value)}
                    placeholder="Nama notulis (opsional)"
                    className="w-full min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[11px]"
                  />
                  <input
                    type="text"
                    value={notulisNip}
                    onChange={(e) => setNotulisNip(e.target.value)}
                    placeholder="NIP notulis (opsional)"
                    className="w-full min-h-[32px] px-2 py-1 rounded-lg border border-[#D4DCD0] bg-[#FAFBF8] text-[11px] tabular-nums"
                  />
                </div>

                {/* Kertas & Model TTD */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Kertas
                    </label>
                    <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold">
                      {(['A4', 'F4'] as SchoolPaperSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setPaperSize(sz)}
                          className={`min-h-[28px] rounded-lg cursor-pointer ${
                            paperSize === sz
                              ? 'bg-[#1F6347] text-white'
                              : 'text-[#52635A]'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                      Tinggi Baris
                    </label>
                    <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold">
                      {(['STANDAR', 'LEGA'] as MeetingRowHeight[]).map((rh) => (
                        <button
                          key={rh}
                          type="button"
                          onClick={() => setRowHeightMode(rh)}
                          className={`min-h-[28px] rounded-lg cursor-pointer text-[10.5px] ${
                            rowHeightMode === rh
                              ? 'bg-[#1F6347] text-white'
                              : 'text-[#52635A]'
                          }`}
                        >
                          {rh === 'STANDAR' ? 'Standar' : 'Lega'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                    Model Kolom Tanda Tangan
                  </label>
                  <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSignatureStyle('ZIGZAG')}
                      className={`min-h-[30px] rounded-lg cursor-pointer ${
                        signatureStyle === 'ZIGZAG'
                          ? 'bg-[#2F5597] text-white'
                          : 'text-[#52635A]'
                      }`}
                    >
                      Zig-Zag 2 Kolom
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignatureStyle('SINGLE')}
                      className={`min-h-[30px] rounded-lg cursor-pointer ${
                        signatureStyle === 'SINGLE'
                          ? 'bg-[#2F5597] text-white'
                          : 'text-[#52635A]'
                      }`}
                    >
                      1 Kolom Lurus
                    </button>
                  </div>
                </div>

                {/* Opsi Tampilan */}
                <div className="rounded-xl border border-[#DCE4D9] bg-white p-2.5 space-y-2">
                  <div className="text-[11px] font-extrabold text-[#1B3429]">
                    Opsi Tampilan
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                    <input
                      type="checkbox"
                      checked={showKop}
                      onChange={(e) => setShowKop(e.target.checked)}
                    />
                    <span>Tampilkan Kop Surat Sekolah</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                    <input
                      type="checkbox"
                      checked={showNip}
                      onChange={(e) => setShowNip(e.target.checked)}
                    />
                    <span>Tampilkan NIP di Bawah Nama</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                    <input
                      type="checkbox"
                      checked={showStatus}
                      onChange={(e) => setShowStatus(e.target.checked)}
                    />
                    <span>Tampilkan Kolom Status (PNS/PPPK)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                    <input
                      type="checkbox"
                      checked={showNotes}
                      onChange={(e) => setShowNotes(e.target.checked)}
                    />
                    <span>Tampilkan Kolom Keterangan</span>
                  </label>
                  {(kop.ttdUrl || kop.stempelUrl) && (
                    <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                      <input
                        type="checkbox"
                        checked={showPrincipalSignatureImg}
                        onChange={(e) => setShowPrincipalSignatureImg(e.target.checked)}
                      />
                      <span>Sertakan TTD &amp; Stempel KS</span>
                    </label>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Live Paper Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 p-3 sm:p-6 print:bg-white print:p-0 print:overflow-visible">
          <div
            id="meeting-attendance-print-area"
            className="mx-auto"
            style={{ maxWidth: paperSize === 'F4' ? '215mm' : '210mm' }}
          >
            <section
              className="bg-white text-black shadow-lg border border-slate-300 px-5 sm:px-8 py-6 print:shadow-none print:border-0 print:px-0 print:py-0"
              style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
            >
              {/* Kop Surat */}
              {showKop && (
                <header className="mb-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={pemdaLogoSrc}
                      alt="Logo Pemerintah Daerah"
                      className="w-14 h-16 object-contain shrink-0"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <div className="flex-1 text-center leading-tight min-w-0">
                      <div className="text-[11px] sm:text-[12px] font-bold uppercase tracking-wide">
                        {(kop.city || 'KOTA BEKASI').trim().toUpperCase().startsWith('PEMERINTAH')
                          ? (kop.city || 'KOTA BEKASI').trim().toUpperCase()
                          : `PEMERINTAH ${(kop.city || 'KOTA BEKASI').trim().toUpperCase()}`}
                      </div>
                      <div className="text-[10.5px] sm:text-[11.5px] font-bold uppercase tracking-wide">
                        {(kop.department || 'DINAS PENDIDIKAN').trim().toUpperCase()}
                      </div>
                      <div className="text-[15px] sm:text-[17px] font-bold uppercase tracking-tight mt-0.5">
                        {(kop.schoolName || 'NAMA SEKOLAH').trim().toUpperCase()}
                      </div>
                      <div className="text-[9px] sm:text-[9.5px] mt-0.5 text-slate-800">
                        {(kop.address || cityDisplay).trim()}
                      </div>
                    </div>
                    <img
                      src={schoolLogoSrc}
                      alt="Logo Sekolah"
                      className="w-14 h-16 object-contain shrink-0"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="mt-2 border-t border-[#1B3429]" />
                  <div className="mt-[2px] border-t-[3px] border-[#1B3429]" />
                </header>
              )}

              {/* Title */}
              <div className="text-center mb-3 mt-1">
                <h3 className="text-[14px] sm:text-[15px] font-bold uppercase tracking-wide underline underline-offset-4 decoration-1">
                  {titleText || 'DAFTAR HADIR RAPAT SEKOLAH'}
                </h3>
              </div>

              {/* Metadata */}
              <div className="space-y-0.5 text-[11px] mb-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-0.5">
                  <div className="grid grid-cols-[95px_10px_1fr]">
                    <span>Hari / Tanggal</span>
                    <span>:</span>
                    <span className="font-bold">{dayDateDisplay}</span>
                  </div>
                  <div className="grid grid-cols-[95px_10px_1fr]">
                    <span>Waktu / Pukul</span>
                    <span>:</span>
                    <span className="font-bold">
                      {meetingTime.trim() || '..............................'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[95px_10px_1fr]">
                    <span>Tempat</span>
                    <span>:</span>
                    <span className="font-bold">
                      {location.trim() || kop.schoolName || '..............................'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[95px_10px_1fr]">
                    <span>Jumlah Peserta</span>
                    <span>:</span>
                    <span className="font-bold">{namedCount} Orang</span>
                  </div>
                </div>
                <div className="grid grid-cols-[95px_10px_1fr]">
                  <span>Agenda / Acara</span>
                  <span>:</span>
                  <span className="font-bold">
                    {agenda.trim() || '........................................................'}
                  </span>
                </div>
              </div>

              {/* Main Table */}
              <table className="w-full border-collapse border border-black text-[10.5px]">
                <thead>
                  <tr className="bg-[#E8EEF6] text-[#122036]">
                    <th className="border border-black px-1.5 py-2 text-center w-[32px]">
                      NO
                    </th>
                    <th className="border border-black px-2 py-2 text-center">
                      {showNip ? 'NAMA LENGKAP / NIP' : 'NAMA LENGKAP'}
                    </th>
                    <th className="border border-black px-2 py-2 text-center w-[122px]">
                      JABATAN / UNSUR
                    </th>
                    {showStatus && (
                      <th className="border border-black px-1.5 py-2 text-center w-[76px]">
                        STATUS
                      </th>
                    )}
                    <th
                      colSpan={signatureStyle === 'ZIGZAG' ? 2 : 1}
                      className={`border border-black px-2 py-2 text-center ${
                        signatureStyle === 'ZIGZAG' ? 'w-[176px]' : 'w-[134px]'
                      }`}
                    >
                      TANDA TANGAN
                    </th>
                    {showNotes && (
                      <th className="border border-black px-1.5 py-2 text-center w-[56px]">
                        KET.
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {printableAttendees.map((p, idx) => {
                    const num = idx + 1;
                    const isOdd = num % 2 === 1;
                    return (
                      <tr
                        key={p.id}
                        className={idx % 2 === 1 ? 'bg-[#FCFDFE]' : 'bg-white'}
                        style={{ breakInside: 'avoid' }}
                      >
                        <td className="border border-black px-1 py-1 text-center align-middle tabular-nums">
                          {num}
                        </td>
                        <td className="border border-black px-2 py-1 align-middle leading-snug">
                          {!p.isBlankRow && (
                            <>
                              <div
                                className={
                                  p.group === 'KEPALA_SEKOLAH'
                                    ? 'font-bold'
                                    : 'font-medium'
                                }
                              >
                                {p.name}
                              </div>
                              {showNip && p.nip.trim() && (
                                <div className="text-[9.5px] text-slate-700 tabular-nums">
                                  NIP. {p.nip.trim()}
                                </div>
                              )}
                            </>
                          )}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center align-middle text-[10px]">
                          {!p.isBlankRow
                            ? p.positionLabel || MEETING_ROLE_GROUP_LABELS[p.group]
                            : ''}
                        </td>
                        {showStatus && (
                          <td className="border border-black px-1 py-1 text-center align-middle text-[9.5px]">
                            {!p.isBlankRow ? p.statusLabel || '-' : ''}
                          </td>
                        )}
                        {signatureStyle === 'ZIGZAG' ? (
                          <>
                            <td
                              className={`border border-black px-1.5 pb-1 align-bottom w-[88px] ${rowHeightClass}`}
                            >
                              {isOdd && (
                                <div className="flex items-end gap-0.5 text-[9.5px] leading-none">
                                  <span className="shrink-0">{num}.</span>
                                  <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                                </div>
                              )}
                            </td>
                            <td
                              className={`border border-black px-1.5 pb-1 align-bottom w-[88px] ${rowHeightClass}`}
                            >
                              {!isOdd && (
                                <div className="flex items-end gap-0.5 text-[9.5px] leading-none">
                                  <span className="shrink-0">{num}.</span>
                                  <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                                </div>
                              )}
                            </td>
                          </>
                        ) : (
                          <td
                            className={`border border-black px-2 pb-1 align-bottom ${rowHeightClass}`}
                          >
                            <div className="flex items-end gap-1 text-[9.5px] leading-none">
                              <span className="shrink-0">{num}.</span>
                              <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                            </div>
                          </td>
                        )}
                        {showNotes && (
                          <td className="border border-black px-1 py-1 align-bottom" />
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Signatures */}
              <div
                className="grid grid-cols-2 gap-6 mt-6 text-[11px]"
                style={{ breakInside: 'avoid' }}
              >
                <div className="text-center">
                  <div>Mengetahui,</div>
                  <div>{principalLabel}</div>
                  <div className="relative h-16 flex items-center justify-center">
                    {showPrincipalSignatureImg && stempelSrc && (
                      <img
                        src={stempelSrc}
                        alt="Stempel Sekolah"
                        className="h-14 w-14 object-contain opacity-90 -mr-5 pointer-events-none"
                      />
                    )}
                    {showPrincipalSignatureImg && ttdSrc && (
                      <img
                        src={ttdSrc}
                        alt="TTD Kepala Sekolah"
                        className="h-12 max-w-[120px] object-contain pointer-events-none"
                      />
                    )}
                  </div>
                  <div
                    className={
                      principalName
                        ? 'font-bold underline underline-offset-2'
                        : ''
                    }
                  >
                    {principalName || '........................................'}
                  </div>
                  <div className="text-[10.5px] tabular-nums">
                    {principalNip
                      ? `NIP. ${principalNip}`
                      : 'NIP. ...............................'}
                  </div>
                </div>

                <div className="text-center">
                  <div>
                    {cityDisplay}, {dateOnlyDisplay}
                  </div>
                  <div>Notulis / Sekretaris Rapat,</div>
                  <div className="h-16" />
                  <div
                    className={
                      notulisName.trim()
                        ? 'font-bold underline underline-offset-2'
                        : ''
                    }
                  >
                    {notulisName.trim() || '........................................'}
                  </div>
                  <div className="text-[10.5px] tabular-nums">
                    {notulisNip.trim()
                      ? `NIP. ${notulisNip.trim()}`
                      : 'NIP. ...............................'}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
