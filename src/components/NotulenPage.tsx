import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileDown,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { SchoolSettings } from '../types/settings';
import type { TeacherListItem } from '../types/teacher';
import type {
  NotulenInputPayload,
  NotulenPaperSize,
  NotulenParticipant,
  NotulenRecord,
} from '../types/notulen';
import {
  createNotulen,
  deleteNotulen,
  getNotulenDetail,
  listNotulen,
  updateNotulen,
} from '../lib/notulenApi';
import { listTeachers } from '../lib/teacherApi';
import {
  createBlankNotulenForm,
  formatNotulenDayAndDate,
  generateNextNotulenNumber,
  getIndonesianWeekdayFromIso,
  groupNotulenByYearAndMonth,
  isNotulenNumberDuplicate,
} from '../lib/notulenHelpers';
import { syncStandardLetterNumberDate } from '../lib/letterHelpers';
import { downloadNotulenDocx } from '../lib/notulenDocx';
import { downloadNotulenPdf } from '../lib/notulenPdf';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { formatWhatsAppReport } from '../lib/exportAndShare';
import { NotulenPreview } from './NotulenPreview';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { NotulenIcon } from './MenuIcons';

interface NotulenPageProps {
  settings: SchoolSettings;
  onBack: () => void;
  onNavigateSettings?: () => void;
  onNavigateTeachers?: () => void;
}

type NotulenViewMode = 'archive' | 'form' | 'detail';

function createParticipantUid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function recordToFormPayload(record: NotulenRecord): NotulenInputPayload {
  return {
    notulenNumber: record.notulenNumber || '',
    meetingDate: record.meetingDate || '',
    meetingDay: record.meetingDay || '',
    meetingTime: record.meetingTime || '',
    location: record.location || '',
    leaderTeacherId: record.leaderTeacherId || '',
    leaderName: record.leaderName || '',
    leaderNip: record.leaderNip || '',
    leaderRole: record.leaderRole || '',
    notulisTeacherId: record.notulisTeacherId || '',
    notulisName: record.notulisName || '',
    notulisNip: record.notulisNip || '',
    notulisRole: record.notulisRole || '',
    participants: (record.participants || []).map((p) => ({ ...p })),
    title: record.title || '',
    discussion: record.discussion || '',
    decisions: record.decisions || '',
    followUp: record.followUp || '',
    notes: record.notes || '',
    paperSize: record.paperSize === 'F4' ? 'F4' : 'A4',
    showKop: record.showKop !== false,
    showSignatureAssets: Boolean(record.showSignatureAssets),
  };
}

export const NotulenPage: React.FC<NotulenPageProps> = ({
  settings,
  onBack,
  onNavigateSettings,
  onNavigateTeachers,
}) => {
  const [viewMode, setViewMode] = useState<NotulenViewMode>('archive');
  const [items, setItems] = useState<NotulenRecord[]>([]);
  const [totalAll, setTotalAll] = useState(0);
  const [loading, setLoading] = useState(true);

  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYearFilter, setSelectedYearFilter] = useState('ALL');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<NotulenInputPayload>(() =>
    createBlankNotulenForm(settings, [])
  );
  const [numberManuallyEdited, setNumberManuallyEdited] = useState(false);

  const [selectedRecord, setSelectedRecord] = useState<NotulenRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [teacherParticipantSearch, setTeacherParticipantSearch] = useState('');
  const [manualParticipantName, setManualParticipantName] = useState('');
  const [manualParticipantRole, setManualParticipantRole] = useState('');
  const [manualParticipantNip, setManualParticipantNip] = useState('');

  const [saving, setSaving] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportingKind, setExportingKind] = useState<'docx' | 'pdf' | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NotulenRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [waPayload, setWaPayload] = useState<WhatsAppSharePayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadArchive = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await listNotulen();
      setItems(res.items || []);
      setTotalAll(res.totalAll || 0);
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat arsip notulen rapat.'
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadTeacherList = useCallback(async () => {
    setTeachersLoading(true);
    try {
      const res = await listTeachers();
      setTeachers(res.teachers || []);
    } catch {
      setTeachers([]);
    } finally {
      setTeachersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArchive();
    void loadTeacherList();
  }, [loadArchive, loadTeacherList]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        void loadArchive(true);
      },
      { intervalMs: 30_000 }
    );
  }, [loadArchive]);

  // Keep auto notulenNumber synced when creating new and items finish loading
  useEffect(() => {
    if (viewMode === 'form' && !editingId && !numberManuallyEdited && !form.meetingDate) {
      setForm((prev) => ({
        ...prev,
        notulenNumber: generateNextNotulenNumber(
          items,
          settings.identity.schoolName || '',
          prev.meetingDate || undefined
        ),
      }));
    }
  }, [editingId, form.meetingDate, items, numberManuallyEdited, settings.identity.schoolName, viewMode]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const item of items) {
      const y = (item.meetingDate || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedYearFilter !== 'ALL') {
        const y = (item.meetingDate || '').slice(0, 4);
        if (y !== selectedYearFilter) return false;
      }
      if (!q) return true;
      const dayDate = formatNotulenDayAndDate(item.meetingDay, item.meetingDate).toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.notulenNumber.toLowerCase().includes(q) ||
        item.meetingDate.toLowerCase().includes(q) ||
        dayDate.includes(q) ||
        item.leaderName.toLowerCase().includes(q) ||
        item.notulisName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, selectedYearFilter]);

  const groupedArchive = useMemo(
    () => groupNotulenByYearAndMonth(filteredItems),
    [filteredItems]
  );

  const duplicateMatch = useMemo(
    () => isNotulenNumberDuplicate(form.notulenNumber, items, editingId || undefined),
    [editingId, form.notulenNumber, items]
  );

  const filteredTeachersForPicker = useMemo(() => {
    const q = teacherParticipantSearch.trim().toLowerCase();
    const list = q
      ? teachers.filter(
          (t) =>
            t.nama.toLowerCase().includes(q) ||
            (t.nip || '').toLowerCase().includes(q) ||
            (t.jenisPtk || '').toLowerCase().includes(q)
        )
      : teachers;
    return list;
  }, [teacherParticipantSearch, teachers]);

  const selectedParticipantTeacherIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of form.participants) {
      if (p.teacherId) set.add(p.teacherId);
    }
    return set;
  }, [form.participants]);

  const missingKopNotice = useMemo(() => {
    const hasSchoolName = Boolean(settings.identity.schoolName?.trim());
    const hasKopOrLogo = Boolean(
      settings.files.kop?.url || settings.files.logo?.url || settings.files.logoPemda?.url
    );
    if (hasSchoolName && hasKopOrLogo) return null;
    return 'Identitas atau Kop/Logo sekolah di menu Pengaturan belum lengkap. Lengkapi di Pengaturan agar kop surat notulen tampil otomatis.';
  }, [settings]);

  const handleOpenCreateForm = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(null);
    setNumberManuallyEdited(false);
    setTeacherParticipantSearch('');
    setManualParticipantName('');
    setManualParticipantRole('');
    setManualParticipantNip('');
    setForm(createBlankNotulenForm(settings, items));
    setViewMode('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEditForm = async (record: NotulenRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(record.id);
    setNumberManuallyEdited(true);
    setTeacherParticipantSearch('');
    setForm(recordToFormPayload(record));
    setViewMode('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const fresh = await getNotulenDetail(record.id);
      setForm(recordToFormPayload(fresh));
    } catch {
      // Keep record data already loaded
    }
  };

  const handleOpenDetail = async (record: NotulenRecord, triggerPrint = false) => {
    setErrorMsg(null);
    setSelectedRecord(record);
    setViewMode('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setDetailLoading(true);
    try {
      const fresh = await getNotulenDetail(record.id);
      setSelectedRecord(fresh);
    } catch {
      // Keep existing record
    } finally {
      setDetailLoading(false);
      if (triggerPrint) {
        setTimeout(() => {
          window.print();
        }, 220);
      }
    }
  };

  const handleMeetingDateChange = (nextDate: string) => {
    const autoWeekday = getIndonesianWeekdayFromIso(nextDate);
    setForm((prev) => {
      const nextNumber =
        !editingId && !numberManuallyEdited
          ? syncStandardLetterNumberDate(
              prev.notulenNumber,
              nextDate,
              settings.identity.schoolName || ''
            )
          : prev.notulenNumber;
      return {
        ...prev,
        meetingDate: nextDate,
        meetingDay: autoWeekday || prev.meetingDay,
        notulenNumber: nextNumber,
      };
    });
  };

  const handleRegenerateNumber = () => {
    setNumberManuallyEdited(false);
    setForm((prev) => ({
      ...prev,
      notulenNumber: generateNextNotulenNumber(
        items.filter((x) => x.id !== editingId),
        settings.identity.schoolName || '',
        prev.meetingDate || undefined
      ),
    }));
  };

  const handleSelectLeaderOption = (value: string) => {
    if (!value || value === '__manual__') {
      setForm((prev) => ({
        ...prev,
        leaderTeacherId: '',
      }));
      return;
    }
    if (value === '__principal__') {
      setForm((prev) => ({
        ...prev,
        leaderTeacherId: '__principal__',
        leaderName: settings.principal.name || prev.leaderName,
        leaderNip: settings.principal.nip || '',
        leaderRole: settings.principal.position || 'Kepala Sekolah',
      }));
      return;
    }
    const found = teachers.find((t) => t.id === value);
    if (found) {
      setForm((prev) => ({
        ...prev,
        leaderTeacherId: found.id,
        leaderName: found.nama,
        leaderNip: found.nip || '',
        leaderRole: found.jenisPtk || found.statusKepegawaian || 'Guru',
      }));
    }
  };

  const handleSelectNotulisOption = (value: string) => {
    if (!value || value === '__manual__') {
      setForm((prev) => ({
        ...prev,
        notulisTeacherId: '',
      }));
      return;
    }
    const found = teachers.find((t) => t.id === value);
    if (found) {
      setForm((prev) => ({
        ...prev,
        notulisTeacherId: found.id,
        notulisName: found.nama,
        notulisNip: found.nip || '',
        notulisRole: found.jenisPtk || found.statusKepegawaian || 'Guru',
      }));
    }
  };

  const handleToggleTeacherParticipant = (teacher: TeacherListItem) => {
    setForm((prev) => {
      const exists = prev.participants.some((p) => p.teacherId === teacher.id);
      if (exists) {
        return {
          ...prev,
          participants: prev.participants.filter((p) => p.teacherId !== teacher.id),
        };
      }
      const nextParticipant: NotulenParticipant = {
        id: createParticipantUid(),
        teacherId: teacher.id,
        name: teacher.nama,
        role: teacher.jenisPtk || teacher.statusKepegawaian || 'Guru / Tendik',
        nip: teacher.nip || '',
        source: 'GURU',
      };
      return {
        ...prev,
        participants: [...prev.participants, nextParticipant],
      };
    });
  };

  const handleAddAllFilteredTeachers = () => {
    setForm((prev) => {
      const existingTeacherIds = new Set(
        prev.participants.map((p) => p.teacherId).filter(Boolean)
      );
      const additions: NotulenParticipant[] = [];
      for (const t of filteredTeachersForPicker) {
        if (!existingTeacherIds.has(t.id)) {
          additions.push({
            id: createParticipantUid(),
            teacherId: t.id,
            name: t.nama,
            role: t.jenisPtk || t.statusKepegawaian || 'Guru / Tendik',
            nip: t.nip || '',
            source: 'GURU',
          });
        }
      }
      if (additions.length === 0) return prev;
      return {
        ...prev,
        participants: [...prev.participants, ...additions],
      };
    });
  };

  const handleAddManualParticipant = () => {
    const cleanName = manualParticipantName.trim();
    if (!cleanName) {
      setErrorMsg('Nama peserta rapat wajib diisi sebelum ditambahkan.');
      return;
    }
    setErrorMsg(null);
    const nextItem: NotulenParticipant = {
      id: createParticipantUid(),
      teacherId: '',
      name: cleanName,
      role: manualParticipantRole.trim(),
      nip: manualParticipantNip.trim(),
      source: 'MANUAL',
    };
    setForm((prev) => ({
      ...prev,
      participants: [...prev.participants, nextItem],
    }));
    setManualParticipantName('');
    setManualParticipantRole('');
    setManualParticipantNip('');
  };

  const handleRemoveParticipant = (participantId: string) => {
    setForm((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== participantId),
    }));
  };

  const handleSaveNotulen = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!form.notulenNumber.trim()) {
      setErrorMsg('Nomor notulen wajib diisi.');
      return;
    }
    if (duplicateMatch) {
      setErrorMsg(
        `Nomor notulen "${form.notulenNumber}" sudah digunakan pada notulen "${duplicateMatch.title}". Gunakan nomor lain.`
      );
      return;
    }
    if (!form.meetingDate.trim()) {
      setErrorMsg('Tanggal rapat wajib diisi.');
      return;
    }
    if (!form.meetingTime.trim()) {
      setErrorMsg('Waktu rapat wajib diisi.');
      return;
    }
    if (!form.location.trim()) {
      setErrorMsg('Tempat rapat wajib diisi.');
      return;
    }
    if (!form.leaderName.trim()) {
      setErrorMsg('Nama pimpinan rapat wajib diisi.');
      return;
    }
    if (!form.notulisName.trim()) {
      setErrorMsg('Nama notulis wajib diisi.');
      return;
    }
    if (!form.title.trim()) {
      setErrorMsg('Judul atau agenda rapat wajib diisi.');
      return;
    }
    if (!form.discussion.trim()) {
      setErrorMsg('Uraian pembahasan rapat wajib diisi.');
      return;
    }
    if (!form.decisions.trim()) {
      setErrorMsg('Hasil keputusan rapat wajib diisi.');
      return;
    }
    if (!form.followUp.trim()) {
      setErrorMsg('Tindak lanjut atau kesimpulan wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const payload: NotulenInputPayload = {
        ...form,
        meetingDay:
          form.meetingDay.trim() || getIndonesianWeekdayFromIso(form.meetingDate),
      };
      const saved = editingId
        ? await updateNotulen(editingId, payload)
        : await createNotulen(payload);

      await loadArchive(true);
      setSelectedRecord(saved);
      setEditingId(null);
      setViewMode('detail');
      setSuccessMsg(
        editingId
          ? 'Perubahan notulen rapat berhasil disimpan ke arsip.'
          : 'Notulen rapat berhasil disimpan dan diarsipkan.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan notulen rapat.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteNotulen(deleteTarget.id);
      if (selectedRecord?.id === deleteTarget.id) {
        setSelectedRecord(null);
        setViewMode('archive');
      }
      setDeleteTarget(null);
      await loadArchive(true);
      setSuccessMsg('Notulen rapat berhasil dihapus dari arsip.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus notulen rapat.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportDocx = async (record: NotulenRecord) => {
    setErrorMsg(null);
    setExportingId(record.id);
    setExportingKind('docx');
    try {
      await downloadNotulenDocx(record, settings);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh file Word (.docx).'
      );
    } finally {
      setExportingId(null);
      setExportingKind(null);
    }
  };

  const handleExportPdf = async (record: NotulenRecord) => {
    setErrorMsg(null);
    setExportingId(record.id);
    setExportingKind('pdf');
    try {
      await downloadNotulenPdf(record, settings);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh file PDF (.pdf).'
      );
    } finally {
      setExportingId(null);
      setExportingKind(null);
    }
  };

  const handleShareWhatsApp = (record: NotulenRecord) => {
    const participantCount = record.participants?.length || 0;
    const message = formatWhatsAppReport({
      title: `NOTULEN RAPAT: ${record.title}`,
      schoolName: settings.identity.schoolName || '',
      lines: [
        `Nomor: ${record.notulenNumber}`,
        `Hari/Tgl: ${formatNotulenDayAndDate(record.meetingDay, record.meetingDate)}`,
        `Waktu: ${record.meetingTime}`,
        `Tempat: ${record.location}`,
        `Pimpinan Rapat: ${record.leaderName}`,
        `Notulis: ${record.notulisName}`,
        `Peserta: ${participantCount} orang`,
        '',
        `*Hasil Keputusan:*`,
        record.decisions,
        '',
        `*Tindak Lanjut / Kesimpulan:*`,
        record.followUp,
      ],
    });
    setWaPayload({
      title: `Notulen: ${record.title}`,
      subtitle: `${record.notulenNumber} · ${formatNotulenDayAndDate(
        record.meetingDay,
        record.meetingDate
      )}`,
      downloadFilename: `notulen-${record.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      message,
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Utama */}
      <div className="print-hidden relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#67E8F9] via-[#0EA5E9] to-[#1D4ED8] border border-sky-300/80 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(14,165,233,0.4)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/92 hover:bg-white text-[#0F357A] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
            <NotulenIcon className="w-8 h-8" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.35)] truncate">
              Notulen Rapat
            </h1>
            <p className="text-[11px] sm:text-xs text-sky-50 font-medium truncate">
              Catat hasil rapat, arsip per tahun/bulan, cetak Word &amp; PDF
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setViewMode('archive');
            }}
            className={`h-10 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              viewMode === 'archive'
                ? 'bg-[#17325C] text-white shadow-sm'
                : 'bg-white/92 hover:bg-white text-[#0F357A]'
            }`}
          >
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span>Arsip ({totalAll})</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreateForm}
            className={`h-10 min-w-[132px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              viewMode === 'form' && !editingId
                ? 'bg-[#17325C] text-white shadow-sm'
                : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Notulen</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-950 font-bold text-xs px-1.5 py-0.5 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="print-hidden flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold text-xs px-1.5 py-0.5 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ==================== VIEW 1: ARSIP NOTULEN ==================== */}
      {viewMode === 'archive' && (
        <div className="print-hidden space-y-4">
          {/* Bar Pencarian & Filter Tahun */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 space-y-3 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul rapat, tanggal (2026-12-07), atau nomor notulen..."
                  className="w-full h-10 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Filter Tahun Notulen"
                  value={selectedYearFilter}
                  onChange={(e) => setSelectedYearFilter(e.target.value)}
                  className="h-10 min-w-[130px] rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Tahun {y}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void loadArchive()}
                  className="h-10 min-w-[96px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          </section>

          {/* Loading Skeleton */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 animate-pulse space-y-2.5"
                >
                  <div className="h-4 w-44 rounded bg-slate-200" />
                  <div className="h-3 w-72 rounded bg-slate-100" />
                  <div className="h-8 w-full rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : groupedArchive.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                  {totalAll === 0
                    ? 'Belum Ada Arsip Notulen Rapat'
                    : 'Notulen Tidak Ditemukan'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {totalAll === 0
                    ? 'Mulai catat hasil rapat sekolah agar tersimpan otomatis per tahun dan bulan, lengkap dengan format kop resmi, Word, dan PDF.'
                    : 'Coba ubah kata kunci pencarian judul, nomor notulen, atau filter tahun.'}
                </p>
              </div>
              {totalAll === 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleOpenCreateForm}
                    className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-5 text-xs sm:text-sm font-bold text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Buat Notulen Pertama</span>
                  </button>
                </div>
              )}
            </section>
          ) : (
            <div className="space-y-5">
              {groupedArchive.map((yearGroup) => (
                <section key={yearGroup.year} className="space-y-3">
                  {/* Header Tahun */}
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center rounded-lg bg-[#17325C] px-3 py-1 text-xs font-extrabold text-white tabular-nums">
                        Tahun {yearGroup.year}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        {yearGroup.total} Notulen
                      </span>
                    </div>
                  </div>

                  {/* Daftar Bulan */}
                  <div className="space-y-3">
                    {yearGroup.months.map((monthGroup) => (
                      <div
                        key={`${yearGroup.year}-${monthGroup.monthKey}`}
                        className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-[0_4px_14px_rgba(15,23,42,0.035)]"
                      >
                        <div className="bg-slate-50/90 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-[#1D63D8]" />
                            <h3 className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                              {monthGroup.monthLabel} {yearGroup.year}
                            </h3>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                            {monthGroup.items.length} dokumen
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {monthGroup.items.map((item) => {
                            const isWordBusy =
                              exportingId === item.id && exportingKind === 'docx';
                            const isPdfBusy =
                              exportingId === item.id && exportingKind === 'pdf';
                            return (
                              <article
                                key={item.id}
                                className="p-3.5 sm:p-4 hover:bg-sky-50/30 transition-colors space-y-3"
                              >
                                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                                  <div className="min-w-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1D63D8] tabular-nums">
                                        {item.notulenNumber}
                                      </span>
                                      <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                                        {item.paperSize || 'A4'}
                                      </span>
                                    </div>

                                    <h4 className="text-sm sm:text-base font-extrabold text-[#17325C] leading-snug break-words">
                                      {item.title}
                                    </h4>

                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                                      <span className="inline-flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        {formatNotulenDayAndDate(
                                          item.meetingDay,
                                          item.meetingDate
                                        )}
                                      </span>
                                      <span className="inline-flex items-center gap-1 tabular-nums">
                                        <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        {item.meetingTime}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                        {item.location}
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                      <span>
                                        Pimpinan:{' '}
                                        <strong className="text-slate-700">
                                          {item.leaderName}
                                        </strong>
                                      </span>
                                      <span>
                                        Notulis:{' '}
                                        <strong className="text-slate-700">
                                          {item.notulisName}
                                        </strong>
                                      </span>
                                      <span>
                                        Peserta:{' '}
                                        <strong className="text-slate-700 tabular-nums">
                                          {item.participants?.length || 0} orang
                                        </strong>
                                      </span>
                                    </div>
                                  </div>

                                  {/* Tombol Aksi Seragam */}
                                  <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6 gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenDetail(item)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 text-xs font-bold text-[#1D63D8] cursor-pointer whitespace-nowrap"
                                    >
                                      <Eye className="w-3.5 h-3.5 shrink-0" />
                                      <span>Detail</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenEditForm(item)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 px-2.5 text-xs font-bold text-amber-800 cursor-pointer whitespace-nowrap"
                                    >
                                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenDetail(item, true)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <Printer className="w-3.5 h-3.5 shrink-0" />
                                      <span>Cetak</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(exportingId)}
                                      onClick={() => void handleExportDocx(item)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 px-2.5 text-xs font-bold text-indigo-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <FileDown className="w-3.5 h-3.5 shrink-0" />
                                      <span>{isWordBusy ? '...' : 'Word'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(exportingId)}
                                      onClick={() => void handleExportPdf(item)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-2.5 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <FileDown className="w-3.5 h-3.5 shrink-0" />
                                      <span>{isPdfBusy ? '...' : 'PDF'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(item)}
                                      className="h-9 min-w-[82px] inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 text-xs font-bold text-rose-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW 2: FORMULIR NOTULEN RAPAT ==================== */}
      {viewMode === 'form' && (
        <form
          onSubmit={handleSaveNotulen}
          noValidate
          className="print-hidden space-y-4"
        >
          {missingKopNotice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>{missingKopNotice}</span>
              {onNavigateSettings && (
                <button
                  type="button"
                  onClick={onNavigateSettings}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 cursor-pointer"
                >
                  <SettingsIcon className="w-3.5 h-3.5" />
                  <span>Buka Pengaturan</span>
                </button>
              )}
            </div>
          )}

          {/* Bagian 1: Identitas & Waktu Rapat */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-4 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                  {editingId ? 'Edit Notulen Rapat' : 'Formulir Notulen Rapat Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Isi seluruh data rapat secara lengkap untuk disusun menjadi dokumen resmi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('archive')}
                className="h-9 min-w-[96px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Ke Arsip</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* 1. Nomor Notulen */}
              <div className="sm:col-span-2 lg:col-span-1">
                <label
                  htmlFor="notulen-number"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  1. Nomor Notulen (Otomatis) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="notulen-number"
                    type="text"
                    value={form.notulenNumber}
                    onChange={(e) => {
                      setNumberManuallyEdited(true);
                      setForm((prev) => ({
                        ...prev,
                        notulenNumber: e.target.value,
                      }));
                    }}
                    placeholder="421.2/001/SDN.CU04/XII/2026"
                    className={`w-full h-10 rounded-xl border px-3 text-xs sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 ${
                      duplicateMatch
                        ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-300 bg-white focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleRegenerateNumber}
                    title="Buat nomor urut berikutnya"
                    className="h-10 px-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                {duplicateMatch && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    Nomor ini sudah dipakai pada &ldquo;{duplicateMatch.title}&rdquo;.
                  </p>
                )}
              </div>

              {/* 2. Tanggal Rapat */}
              <div>
                <label
                  htmlFor="notulen-date"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  2. Tanggal Rapat <span className="text-rose-500">*</span>
                </label>
                <input
                  id="notulen-date"
                  type="date"
                  value={form.meetingDate}
                  onChange={(e) => handleMeetingDateChange(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* Hari Rapat */}
              <div>
                <label
                  htmlFor="notulen-day"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Hari Rapat
                </label>
                <input
                  id="notulen-day"
                  type="text"
                  value={form.meetingDay}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, meetingDay: e.target.value }))
                  }
                  placeholder="Otomatis dari tanggal (misal: Senin)"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* 3. Waktu Rapat */}
              <div>
                <label
                  htmlFor="notulen-time"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  3. Waktu Rapat <span className="text-rose-500">*</span>
                </label>
                <input
                  id="notulen-time"
                  type="text"
                  value={form.meetingTime}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, meetingTime: e.target.value }))
                  }
                  placeholder="Contoh: 09.00 - 11.30 WIB"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* 4. Tempat Rapat */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="notulen-location"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  4. Tempat Rapat <span className="text-rose-500">*</span>
                </label>
                <input
                  id="notulen-location"
                  type="text"
                  value={form.location}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, location: e.target.value }))
                  }
                  placeholder="Contoh: Ruang Guru / Aula Sekolah"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* 8. Judul atau Agenda Rapat */}
              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="notulen-title"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  8. Judul atau Agenda Rapat <span className="text-rose-500">*</span>
                </label>
                <input
                  id="notulen-title"
                  type="text"
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Contoh: Rapat Persiapan Asesmen Tengah Semester & Pembagian Tugas Guru"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>
          </section>

          {/* Bagian 2: Pimpinan Rapat & Notulis (Terintegrasi Data Guru) */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-4 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1D63D8]" />
                <h3 className="text-sm font-extrabold text-[#17325C]">
                  Pimpinan Rapat &amp; Notulis
                </h3>
              </div>
              {teachers.length === 0 && !teachersLoading && onNavigateTeachers && (
                <button
                  type="button"
                  onClick={onNavigateTeachers}
                  className="text-xs font-bold text-[#1D63D8] hover:underline cursor-pointer"
                >
                  Kelola Data Guru &rarr;
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 5. Pimpinan Rapat */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                <label
                  htmlFor="notulen-leader-select"
                  className="block text-xs font-bold text-[#17325C]"
                >
                  5. Nama Pimpinan Rapat <span className="text-rose-500">*</span>
                </label>
                <select
                  id="notulen-leader-select"
                  value={form.leaderTeacherId || '__manual__'}
                  onChange={(e) => handleSelectLeaderOption(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="__manual__">-- Pilih dari Data Guru atau Isi Manual --</option>
                  {settings.principal.name?.trim() && (
                    <option value="__principal__">
                      {settings.principal.name} ({settings.principal.position || 'Kepala Sekolah'})
                    </option>
                  )}
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama}
                      {t.jenisPtk ? ` (${t.jenisPtk})` : ''}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={form.leaderName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      leaderName: e.target.value,
                    }))
                  }
                  placeholder="Nama lengkap pimpinan rapat"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={form.leaderRole}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, leaderRole: e.target.value }))
                    }
                    placeholder="Jabatan (opsional)"
                    className="w-full h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <input
                    type="text"
                    value={form.leaderNip}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, leaderNip: e.target.value }))
                    }
                    placeholder="NIP (opsional)"
                    className="w-full h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              {/* 6. Notulis */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                <label
                  htmlFor="notulen-notulis-select"
                  className="block text-xs font-bold text-[#17325C]"
                >
                  6. Nama Notulis <span className="text-rose-500">*</span>
                </label>
                <select
                  id="notulen-notulis-select"
                  value={form.notulisTeacherId || '__manual__'}
                  onChange={(e) => handleSelectNotulisOption(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="__manual__">-- Pilih dari Data Guru atau Isi Manual --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama}
                      {t.jenisPtk ? ` (${t.jenisPtk})` : ''}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={form.notulisName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notulisName: e.target.value,
                    }))
                  }
                  placeholder="Nama lengkap notulis"
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={form.notulisRole}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, notulisRole: e.target.value }))
                    }
                    placeholder="Jabatan (opsional)"
                    className="w-full h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <input
                    type="text"
                    value={form.notulisNip}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, notulisNip: e.target.value }))
                    }
                    placeholder="NIP (opsional)"
                    className="w-full h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Bagian 3: 7. Peserta Rapat */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3.5 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1D63D8]" />
                <h3 className="text-sm font-extrabold text-[#17325C]">
                  7. Peserta Rapat ({form.participants.length} dipilih)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {filteredTeachersForPicker.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddAllFilteredTeachers}
                    className="h-8 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 text-[11px] font-bold text-[#1D63D8] cursor-pointer whitespace-nowrap"
                  >
                    + Pilih Semua Guru ({filteredTeachersForPicker.length})
                  </button>
                )}
                {form.participants.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, participants: [] }))
                    }
                    className="h-8 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 text-[11px] font-bold text-rose-700 cursor-pointer whitespace-nowrap"
                  >
                    Kosongkan
                  </button>
                )}
              </div>
            </div>

            {/* Pilih dari Data Guru */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Pilih Peserta dari Data Guru &amp; Tendik
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={teacherParticipantSearch}
                    onChange={(e) => setTeacherParticipantSearch(e.target.value)}
                    placeholder="Cari nama guru/tendik..."
                    className="w-full h-8 rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {teachersLoading ? (
                <p className="text-xs text-slate-500">Memuat daftar guru...</p>
              ) : filteredTeachersForPicker.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {teachers.length === 0
                    ? 'Belum ada data guru/tendik di menu Data Guru. Anda dapat menambahkan peserta secara manual di bawah.'
                    : 'Tidak ada guru/tendik yang cocok dengan pencarian.'}
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
                  {filteredTeachersForPicker.map((teacher) => {
                    const checked = selectedParticipantTeacherIds.has(teacher.id);
                    return (
                      <button
                        key={teacher.id}
                        type="button"
                        onClick={() => handleToggleTeacherParticipant(teacher)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'border-blue-500 bg-blue-50 text-[#17325C] font-bold'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate">{teacher.nama}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {teacher.jenisPtk || teacher.statusKepegawaian || 'PTK'}
                          </p>
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                            checked
                              ? 'bg-[#1D63D8] text-white'
                              : 'border border-slate-300 bg-white'
                          }`}
                        >
                          {checked ? '✓' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tambah Peserta Manual / Eksternal */}
            <div className="rounded-xl border border-slate-200 p-3 space-y-2">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-[#1D63D8]" />
                <span>Tambah Peserta Lainnya (Komite / Pengawas / Tamu)</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={manualParticipantName}
                  onChange={(e) => setManualParticipantName(e.target.value)}
                  placeholder="Nama peserta"
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualParticipantRole}
                  onChange={(e) => setManualParticipantRole(e.target.value)}
                  placeholder="Jabatan / Unsur"
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualParticipantNip}
                  onChange={(e) => setManualParticipantNip(e.target.value)}
                  placeholder="NIP / Ket. (opsional)"
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddManualParticipant}
                  className="h-9 rounded-xl bg-[#17325C] hover:bg-[#0F2445] px-3 text-xs font-bold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Peserta</span>
                </button>
              </div>
            </div>

            {/* Daftar Peserta Terpilih */}
            {form.participants.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <th className="w-10 px-2.5 py-2 text-center font-bold">No</th>
                      <th className="px-3 py-2 text-left font-bold">Nama Peserta</th>
                      <th className="px-3 py-2 text-left font-bold">Jabatan / Unsur</th>
                      <th className="px-3 py-2 text-left font-bold">NIP / Ket.</th>
                      <th className="w-14 px-2 py-2 text-center font-bold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {form.participants.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="px-2.5 py-1.5 text-center text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-slate-900">
                          {p.name}
                        </td>
                        <td className="px-3 py-1.5 text-slate-600">
                          {p.role || '-'}
                        </td>
                        <td className="px-3 py-1.5 text-slate-600 tabular-nums">
                          {p.nip || '-'}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(p.id)}
                            aria-label={`Hapus peserta ${p.name}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Bagian 4: Isi Pembahasan, Keputusan, Tindak Lanjut & Catatan */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-4 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            {/* 9. Pembahasan Rapat (luas) */}
            <div>
              <label
                htmlFor="notulen-discussion"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                9. Pembahasan Rapat <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="notulen-discussion"
                rows={11}
                value={form.discussion}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, discussion: e.target.value }))
                }
                placeholder="Tuliskan uraian pembahasan rapat secara lengkap dan terperinci (poin penyampaian pimpinan, tanggapan peserta, kendala, dan solusi yang dibahas)..."
                className="w-full min-h-[240px] rounded-xl border border-slate-300 bg-white p-3.5 text-xs sm:text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {/* 10. Hasil Keputusan Rapat */}
            <div>
              <label
                htmlFor="notulen-decisions"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                10. Hasil Keputusan Rapat <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="notulen-decisions"
                rows={5}
                value={form.decisions}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, decisions: e.target.value }))
                }
                placeholder="Tuliskan keputusan final yang disepakati dalam rapat..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-xs sm:text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {/* 11. Tindak Lanjut atau Kesimpulan */}
            <div>
              <label
                htmlFor="notulen-followup"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                11. Tindak Lanjut atau Kesimpulan <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="notulen-followup"
                rows={4}
                value={form.followUp}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, followUp: e.target.value }))
                }
                placeholder="Tuliskan rencana tindak lanjut, penanggung jawab, atau kesimpulan akhir rapat..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-xs sm:text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {/* 12. Catatan Tambahan (opsional) */}
            <div>
              <label
                htmlFor="notulen-notes"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                12. Catatan Tambahan (Opsional)
              </label>
              <textarea
                id="notulen-notes"
                rows={3}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Catatan tambahan apabila diperlukan (boleh dikosongkan)..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-xs sm:text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </section>

          {/* Bagian 5: Opsi Dokumen & Tombol Simpan */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">Kertas:</span>
                {(['A4', 'F4'] as NotulenPaperSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, paperSize: size }))
                    }
                    className={`h-8 min-w-[48px] rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                      form.paperSize === size
                        ? 'border-[#17325C] bg-[#17325C] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showKop}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, showKop: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>Kop Surat Pengaturan</span>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showSignatureAssets}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      showSignatureAssets: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>TTD &amp; Stempel Digital</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('archive')}
                className="h-11 min-w-[116px] inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || Boolean(duplicateMatch)}
                className="h-11 min-w-[152px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-5 text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Notulen'}</span>
              </button>
            </div>
          </section>
        </form>
      )}

      {/* ==================== VIEW 3: LIHAT DETAIL & DOKUMEN RESMI ==================== */}
      {viewMode === 'detail' && selectedRecord && (
        <div className="space-y-4">
          {/* Toolbar Aksi Detail */}
          <div className="print-hidden rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1D63D8] tabular-nums">
                  {selectedRecord.notulenNumber}
                </span>
                {detailLoading && (
                  <span className="text-[11px] text-slate-500">Memuat terbaru...</span>
                )}
              </div>
              <h2 className="mt-1 text-sm sm:text-base font-extrabold text-[#17325C] truncate">
                {selectedRecord.title}
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('archive')}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Arsip</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOpenEditForm(selectedRecord)}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3 text-xs font-bold text-amber-800 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingId)}
                onClick={() => void handleExportDocx(selectedRecord)}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 px-3 text-xs font-bold text-indigo-700 cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {exportingId === selectedRecord.id && exportingKind === 'docx'
                    ? 'Proses...'
                    : 'Word'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingId)}
                onClick={() => void handleExportPdf(selectedRecord)}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {exportingId === selectedRecord.id && exportingKind === 'pdf'
                    ? 'Proses...'
                    : 'PDF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleShareWhatsApp(selectedRecord)}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Kirim WA</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(selectedRecord)}
                className="h-10 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 text-xs font-bold text-rose-700 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Hapus</span>
              </button>
            </div>
          </div>

          {/* Dokumen Resmi Notulen */}
          <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
            <NotulenPreview record={selectedRecord} settings={settings} />
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        fileTitle={
          deleteTarget
            ? `${deleteTarget.title} (${deleteTarget.notulenNumber})`
            : undefined
        }
        isDeleting={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />

      {/* Modal Bagikan WA */}
      <WhatsAppShareModal
        isOpen={Boolean(waPayload)}
        payload={waPayload}
        onClose={() => setWaPayload(null)}
      />
    </div>
  );
};
