import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { StudentAccount, UserRole } from '../types/auth';
import type { StudentListItem, StudentRecord } from '../types/student';
import {
  deleteAllStudents,
  deleteStudent,
  deleteStudentAccount,
  generateStudentAccounts,
  getStudentDetail,
  listStudentAccounts,
  listStudents,
  promoteRombel,
  resetStudentAccountPassword,
  setStudentAccountStatus,
} from '../lib/studentApi';
import { DapodikImportModal } from './DapodikImportModal';
import { StudentDetailModal } from './StudentDetailModal';
import { StudentFormModal } from './StudentFormModal';
import { SiswaIcon } from './MenuIcons';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import {
  canonicalNipdKeyClient,
  classifyNipdIssueClient,
} from '../types/nipdValidation';

interface StudentListPageProps {
  userRole: UserRole;
  assignedClass?: string;
  canEdit?: boolean;
  canManageMaster?: boolean;
  onOpenProfil?: () => void;
  onBack: () => void;
  onCreateLetterForStudent?: (student: StudentRecord) => void;
  onNavigateMutations?: () => void;
  onNavigateNipdValidation?: () => void;
  onNavigateNoNipd?: () => void;
}

function formatBirthDate(value: string): string {
  if (!value) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, y, m, d] = match;
  return `${d}-${m}-${y}`;
}

function suggestNextRombel(source: string): string {
  const clean = source.trim();
  if (!clean) return '';
  const digitMatch = /\b([1-9]\d?)\b/.exec(clean);
  if (digitMatch) {
    const currentNum = Number.parseInt(digitMatch[1], 10);
    if (currentNum === 6 || currentNum === 9 || currentNum === 12) {
      return 'Lulus (Alumni)';
    }
    return clean.replace(digitMatch[1], String(currentNum + 1));
  }
  const romanMap: Record<string, string> = {
    I: 'II',
    II: 'III',
    III: 'IV',
    IV: 'V',
    V: 'VI',
    VI: 'Lulus (Alumni)',
    VII: 'VIII',
    VIII: 'IX',
    IX: 'Lulus (Alumni)',
    X: 'XI',
    XI: 'XII',
    XII: 'Lulus (Alumni)',
  };
  const romanMatch = /\b(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)\b/.exec(clean);
  if (romanMatch) {
    const next = romanMap[romanMatch[1]];
    if (next === 'Lulus (Alumni)') return next;
    if (next) return clean.replace(romanMatch[1], next);
  }
  return '';
}

export const StudentListPage: React.FC<StudentListPageProps> = ({
  userRole,
  assignedClass = '',
  canEdit,
  canManageMaster,
  onOpenProfil,
  onBack,
  onCreateLetterForStudent,
  onNavigateMutations,
  onNavigateNipdValidation,
  onNavigateNoNipd,
}) => {
  const isGuru = userRole === 'GURU';
  const isSchoolWide = !isGuru;
  const allowManageMaster =
    canManageMaster ??
    (userRole === 'OPERATOR' ||
      userRole === 'ADMIN_SISTEM' ||
      userRole === 'TATA_USAHA');
  const allowEdit = canEdit ?? (allowManageMaster || isGuru);
  const isOperator = allowManageMaster;
  const cleanAssignedClass = assignedClass.trim();

  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [totalAll, setTotalAll] = useState(0);
  const [rombels, setRombels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRombel, setSelectedRombel] = useState('');
  const [onlyMissingNipd, setOnlyMissingNipd] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [detailStudent, setDetailStudent] = useState<StudentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudentListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);

  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [studentAccounts, setStudentAccounts] = useState<StudentAccount[]>([]);
  const [defaultStudentPass, setDefaultStudentPass] = useState('021985Mur');
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsSearch, setAccountsSearch] = useState('');
  const [generatingAccounts, setGeneratingAccounts] = useState(false);
  const [accountActionId, setAccountActionId] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteSource, setPromoteSource] = useState('');
  const [promoteTarget, setPromoteTarget] = useState('');
  const [promoting, setPromoting] = useState(false);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const fetchList = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const res = await listStudents({
          search: searchQuery,
          rombel: selectedRombel,
        });
        setStudents(res.students);
        setTotalAll(res.totalAll);
        setRombels(res.rombels);
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat daftar siswa.'
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [searchQuery, selectedRombel]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchList(false);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchList]);

  useEffect(() => {
    return subscribeAppDataUpdated(() => void fetchList(true), {
      intervalMs: 25_000,
    });
  }, [fetchList]);

  const handleOpenDetail = async (id: string) => {
    setErrorMsg(null);
    try {
      const detail = await getStudentDetail(id);
      setDetailStudent(detail);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat detail profil siswa.'
      );
    }
  };

  const handleOpenEdit = async (id: string) => {
    setErrorMsg(null);
    try {
      const detail = await getStudentDetail(id);
      setDetailStudent(null);
      setEditingStudent(detail);
      setFormOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data siswa untuk diedit.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteStudent(deleteTarget.id);
      setSuccessMsg(`Data siswa "${deleteTarget.nama}" berhasil dihapus.`);
      setDeleteTarget(null);
      fetchList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus data siswa.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenPromote = () => {
    const initialSource = selectedRombel || rombels[0] || '';
    setPromoteSource(initialSource);
    setPromoteTarget(suggestNextRombel(initialSource));
    setErrorMsg(null);
    setPromoteOpen(true);
  };

  const handleConfirmPromote = async (e: React.FormEvent) => {
    e.preventDefault();
    const src = promoteSource.trim();
    const dst = promoteTarget.trim();
    if (!src || !dst) {
      setErrorMsg('Pilih rombel asal dan isi rombel tujuan terlebih dahulu.');
      return;
    }
    if (src === dst) {
      setErrorMsg('Rombel tujuan harus berbeda dari rombel asal.');
      return;
    }

    setPromoting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await promoteRombel({
        sourceRombel: src,
        targetRombel: dst,
      });
      setPromoteOpen(false);
      if (selectedRombel === src) {
        setSelectedRombel('');
      }
      setSuccessMsg(
        `${res.updatedCount} siswa berhasil dipindahkan dari "${res.sourceRombel}" ke "${res.targetRombel}".`
      );
      await fetchList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses kenaikan kelas / pemindahan rombel.'
      );
    } finally {
      setPromoting(false);
    }
  };

  const duplicateSummary = useMemo(() => {
    const nisnMap = new Map<string, StudentListItem[]>();
    const nipdMap = new Map<string, StudentListItem[]>();
    for (const s of students) {
      const nisn = (s.nisn || '').trim();
      const nipdKey = canonicalNipdKeyClient(s.nipd || '');
      if (nisn) {
        const list = nisnMap.get(nisn) || [];
        list.push(s);
        nisnMap.set(nisn, list);
      }
      if (nipdKey) {
        const list = nipdMap.get(nipdKey) || [];
        list.push(s);
        nipdMap.set(nipdKey, list);
      }
    }
    const duplicateNisnCodes = Array.from(nisnMap.entries())
      .filter(([, list]) => list.length > 1)
      .map(([code, list]) => `${code} (${list.map((x) => x.nama).join(', ')})`);
    const duplicateNipdEntries = Array.from(nipdMap.entries()).filter(
      ([, list]) => list.length > 1
    );
    const duplicateNipdCodes = duplicateNipdEntries.map(
      ([code, list]) =>
        `${list[0]?.nipd || code} (${list.map((x) => x.nama).join(', ')})`
    );
    const duplicateNipdKeys = new Set(duplicateNipdEntries.map(([code]) => code));
    return {
      hasDuplicates: duplicateNisnCodes.length > 0 || duplicateNipdCodes.length > 0,
      duplicateNisnCodes,
      duplicateNipdCodes,
      duplicateNipdKeys,
    };
  }, [students]);

  const nipdIssueStats = useMemo(() => {
    let emptyCount = 0;
    let invalidYearCount = 0;
    let invalidFormatCount = 0;
    let duplicateCount = 0;
    const issueByStudentId = new Map<
      string,
      ReturnType<typeof classifyNipdIssueClient>
    >();
    for (const s of students) {
      const info = classifyNipdIssueClient(
        s.nipd || '',
        duplicateSummary.duplicateNipdKeys
      );
      issueByStudentId.set(s.id, info);
      if (info.isEmpty) emptyCount++;
      if (info.isInvalidYearPrefix) invalidYearCount++;
      if (info.isInvalidFormat) invalidFormatCount++;
      if (info.isDuplicate) duplicateCount++;
    }
    const problemCount = students.filter(
      (s) => issueByStudentId.get(s.id)?.isProblematic
    ).length;
    return {
      problemCount,
      emptyCount,
      invalidYearCount,
      invalidFormatCount,
      duplicateCount,
      issueByStudentId,
    };
  }, [students, duplicateSummary.duplicateNipdKeys]);

  const missingNipdCount = nipdIssueStats.problemCount;

  const visibleStudents = useMemo(
    () =>
      onlyMissingNipd
        ? students.filter((s) => nipdIssueStats.issueByStudentId.get(s.id)?.isProblematic)
        : students,
    [onlyMissingNipd, students, nipdIssueStats.issueByStudentId]
  );

  const loadAccountsModal = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const res = await listStudentAccounts();
      setStudentAccounts(res.accounts);
      setDefaultStudentPass(res.defaultPassword || '021985Mur');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar akun siswa.'
      );
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const handleOpenAccountsModal = () => {
    setAccountNotice(null);
    setAccountsSearch('');
    setAccountsModalOpen(true);
    void loadAccountsModal();
  };

  const handleGenerateAllStudentAccounts = async () => {
    setGeneratingAccounts(true);
    setAccountNotice(null);
    setErrorMsg(null);
    try {
      const res = await generateStudentAccounts({
        defaultPassword: defaultStudentPass || '021985Mur',
      });
      await loadAccountsModal();
      setAccountNotice(
        `Selesai: ${res.createdCount} akun siswa baru dibuat (Username = NISN, Password = ${defaultStudentPass || '021985Mur'}). ${
          res.skippedExistingCount > 0 ? `${res.skippedExistingCount} sudah punya akun.` : ''
        }${res.skippedNoNisn.length > 0 ? ` ${res.skippedNoNisn.length} belum memiliki NISN.` : ''}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat akun login siswa.'
      );
    } finally {
      setGeneratingAccounts(false);
    }
  };

  const handleResetStudentAccPassword = async (acc: StudentAccount) => {
    setAccountActionId(acc.id);
    setAccountNotice(null);
    try {
      await resetStudentAccountPassword(acc.id, defaultStudentPass || '021985Mur');
      setAccountNotice(
        `Password akun ${acc.fullName} (NISN ${acc.nisn}) direset ke ${defaultStudentPass || '021985Mur'}.`
      );
      await loadAccountsModal();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mereset password akun siswa.'
      );
    } finally {
      setAccountActionId(null);
    }
  };

  const handleToggleStudentAccStatus = async (acc: StudentAccount) => {
    setAccountActionId(acc.id);
    setAccountNotice(null);
    const nextStatus = acc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await setStudentAccountStatus(acc.id, nextStatus);
      await loadAccountsModal();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah status akun siswa.'
      );
    } finally {
      setAccountActionId(null);
    }
  };

  const handleDeleteStudentAcc = async (acc: StudentAccount) => {
    setAccountActionId(acc.id);
    setAccountNotice(null);
    try {
      await deleteStudentAccount(acc.id);
      setAccountNotice(`Akun login ${acc.fullName} berhasil dihapus.`);
      await loadAccountsModal();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus akun siswa.'
      );
    } finally {
      setAccountActionId(null);
    }
  };

  const handleConfirmDeleteAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteAllConfirmText.trim().toUpperCase() !== 'HAPUS SEMUA') {
      return;
    }
    setDeletingAll(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await deleteAllStudents();
      setDeleteAllOpen(false);
      setDeleteAllConfirmText('');
      setSelectedRombel('');
      setSuccessMsg(
        `Seluruh data siswa (${res.deletedStudents} siswa & ${res.deletedAccounts} akun login siswa) berhasil dihapus dari database lokal & cloud.`
      );
      await fetchList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus seluruh data siswa.'
      );
    } finally {
      setDeletingAll(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = accountsSearch.trim().toLowerCase();
    if (!q) return studentAccounts;
    return studentAccounts.filter(
      (a) =>
        a.fullName.toLowerCase().includes(q) ||
        a.nisn.toLowerCase().includes(q) ||
        a.nipd.toLowerCase().includes(q) ||
        (a.assignedClass || '').toLowerCase().includes(q)
    );
  }, [studentAccounts, accountsSearch]);

  const handleDownloadStudentsExcel = () => {
    const scopeLabel = selectedRombel || cleanAssignedClass || 'Semua Kelas';
    downloadWorkbookXlsx({
      filename: `data-siswa-${scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      sheets: [
        {
          name: 'Data Siswa',
          title: 'REKAP DATA PESERTA DIDIK',
          subtitle: `Filter: ${scopeLabel}${onlyMissingNipd ? ' (Tanpa NIPD / Invalid / Ganda)' : ''} | Jumlah: ${visibleStudents.length} siswa`,
          headers: [
            'No',
            'Nama Siswa',
            'NISN',
            'NIPD',
            'JK',
            'Tempat Lahir',
            'Tanggal Lahir',
            'Kelas / Rombel',
            'Status Data',
          ],
          rows: visibleStudents.map((s, idx) => [
            idx + 1,
            s.nama,
            s.nisn || '-',
            s.nipd || '-',
            s.jk || '-',
            s.tempatLahir || '-',
            formatBirthDate(s.tanggalLahir),
            s.rombelSaatIni || '-',
            s.statusData === 'LENGKAP' ? 'Lengkap' : 'Perlu Periksa',
          ]),
        },
      ],
    });
    setSuccessMsg(`File Excel berisi ${visibleStudents.length} data siswa berhasil diunduh.`);
  };

  const handleShareStudentsWa = () => {
    const scopeLabel = selectedRombel || cleanAssignedClass || 'Semua Kelas';
    const maleCount = visibleStudents.filter((s) => (s.jk || '').toUpperCase() === 'L').length;
    const femaleCount = visibleStudents.filter((s) => (s.jk || '').toUpperCase() === 'P').length;
    const completeCount = visibleStudents.filter((s) => s.statusData === 'LENGKAP').length;
    const lines: string[] = [
      `Lingkup Kelas: ${scopeLabel}${onlyMissingNipd ? ' (Tanpa NIPD / Invalid / Ganda)' : ''}`,
      `Jumlah Siswa: ${visibleStudents.length} (L: ${maleCount}, P: ${femaleCount})`,
      `Kelengkapan Data: ${completeCount} Lengkap, ${visibleStudents.length - completeCount} Perlu Periksa`,
    ];
    if (visibleStudents.length > 0) {
      lines.push('');
      lines.push('*Daftar Siswa:*');
      visibleStudents.slice(0, 15).forEach((s, idx) => {
        lines.push(
          `${idx + 1}. ${s.nama} — NIPD: ${s.nipd || '-'} / NISN: ${s.nisn || '-'} (${s.rombelSaatIni || '-'})`
        );
      });
      if (visibleStudents.length > 15) {
        lines.push(`... dan ${visibleStudents.length - 15} siswa lainnya.`);
      }
    }
    setSharePayload({
      title: `Rekap Data Siswa (${scopeLabel})`,
      subtitle: `${visibleStudents.length} peserta didik`,
      downloadFilename: 'rekap-data-siswa',
      message: formatWhatsAppReport({
        title: 'REKAP DATA PESERTA DIDIK',
        subtitle: `Filter: ${scopeLabel}`,
        lines,
      }),
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Data Siswa */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#4BB4FF] via-[#1E7CEB] to-[#0F53BD] border border-[#78C7FF]/75 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(15,83,189,0.4)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/92 hover:bg-white text-[#0F357A] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <SiswaIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.35)] leading-tight truncate">
              Data Siswa
            </h1>
            <p className="text-xs text-blue-50 mt-0.5 flex items-center gap-1.5 font-medium">
              <Users className="w-3.5 h-3.5 text-blue-100 shrink-0" />
              <span className="tabular-nums">
                Total: <strong className="text-white">{totalAll}</strong> siswa
              </span>
            </p>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={students.length === 0}
            onClick={handleDownloadStudentsExcel}
            className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-50 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh Excel
          </button>
          <button
            type="button"
            onClick={handleShareStudentsWa}
            className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 border border-white/25 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Bagikan WA
          </button>
          {onNavigateMutations && (
            <button
              type="button"
              onClick={onNavigateMutations}
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4" />
              Mutasi
            </button>
          )}
          {isOperator && (
            <>
              {onNavigateNoNipd && (
                <button
                  type="button"
                  onClick={onNavigateNoNipd}
                  className={`h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                    missingNipdCount > 0
                      ? 'bg-amber-500 hover:bg-amber-600 border-amber-200/60'
                      : 'bg-white/15 hover:bg-white/25 border-white/30'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  Tanpa NIPD{missingNipdCount > 0 ? ` (${missingNipdCount})` : ''}
                </button>
              )}
              {onNavigateNipdValidation && (
                <button
                  type="button"
                  onClick={onNavigateNipdValidation}
                  className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Cek NIPD
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenAccountsModal}
                className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                Akun Siswa
              </button>
              {rombels.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenPromote}
                  className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  Naik Rombel
                </button>
              )}
              {totalAll > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteAllConfirmText('');
                    setDeleteAllOpen(true);
                  }}
                  className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 border border-white/25 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  Hapus Semua
                </button>
              )}
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 border border-white/25 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStudent(null);
                  setFormOpen(true);
                }}
                className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-blue-50 px-3 text-xs sm:text-sm font-bold text-[#0F53BD] shadow-xs active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Tambah
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notifikasi */}
      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs sm:text-sm text-rose-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-700 hover:text-rose-900 cursor-pointer"
            aria-label="Tutup pesan error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Peringatan Siswa Tanpa NIPD / NIPD Non-Tahun Ajaran / NIPD Ganda */}
      {isOperator && missingNipdCount > 0 && (
        <div
          role="status"
          className="rounded-2xl bg-amber-50/90 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-semibold block">
                Terdapat <strong className="tabular-nums">{missingNipdCount}</strong> siswa perlu penertiban NIPD
                ({nipdIssueStats.emptyCount} kosong
                {nipdIssueStats.invalidYearCount > 0
                  ? `, ${nipdIssueStats.invalidYearCount} bukan awalan TA (TTTT)`
                  : ''}
                {nipdIssueStats.invalidFormatCount > 0
                  ? `, ${nipdIssueStats.invalidFormatCount} format non-angka`
                  : ''}
                {nipdIssueStats.duplicateCount > 0
                  ? `, ${nipdIssueStats.duplicateCount} NIPD ganda`
                  : ''}
                ).
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyMissingNipd((prev) => !prev)}
              className="h-9 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 px-3 text-xs font-bold text-amber-950 cursor-pointer whitespace-nowrap"
            >
              {onlyMissingNipd ? 'Tampilkan Semua' : 'Filter Bermasalah'}
            </button>
            {onNavigateNoNipd && (
              <button
                type="button"
                onClick={onNavigateNoNipd}
                className="h-9 rounded-xl bg-amber-600 hover:bg-amber-700 px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                Lengkapi di Menu Tanpa NIPD
              </button>
            )}
          </div>
        </div>
      )}

      {/* Peringatan Duplikasi NISN / NIPD */}
      {duplicateSummary.hasDuplicates && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-rose-700">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Peringatan Terdeteksi Data Ganda (NISN / NIPD)</span>
            </div>
            {isOperator && onNavigateNipdValidation && (
              <button
                type="button"
                onClick={onNavigateNipdValidation}
                className="rounded-xl border border-amber-400 bg-white hover:bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950 cursor-pointer whitespace-nowrap"
              >
                Buka Validasi NIPD
              </button>
            )}
          </div>
          {duplicateSummary.duplicateNisnCodes.length > 0 && (
            <p className="text-xs">
              • NISN Ganda: {duplicateSummary.duplicateNisnCodes.slice(0, 3).join('; ')}
              {duplicateSummary.duplicateNisnCodes.length > 3 ? '...' : ''}
            </p>
          )}
          {duplicateSummary.duplicateNipdCodes.length > 0 && (
            <p className="text-xs">
              • NIPD Ganda: {duplicateSummary.duplicateNipdCodes.slice(0, 3).join('; ')}
              {duplicateSummary.duplicateNipdCodes.length > 3 ? '...' : ''}
            </p>
          )}
        </div>
      )}

      {/* Peringatan Guru belum memilih kelas */}
      {isGuru && !cleanAssignedClass && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-medium">
              Anda belum memilih kelas yang dipegang di menu Profil.
            </span>
          </div>
          {onOpenProfil && (
            <button
              type="button"
              onClick={onOpenProfil}
              className="rounded-xl border border-amber-300 bg-white hover:bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 cursor-pointer whitespace-nowrap"
            >
              Pilih Kelas di Profil
            </button>
          )}
        </div>
      )}

      {/* Kolom Pencarian & Filter Kelas */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa, NISN, atau NIPD..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        {isSchoolWide ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedRombel}
              onChange={(e) => setSelectedRombel(e.target.value)}
              aria-label="Filter Kelas atau Rombongan Belajar"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Semua Kelas / Rombel</option>
              {rombels.map((rombel) => (
                <option key={rombel} value={rombel}>
                  {rombel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOnlyMissingNipd((prev) => !prev)}
              className={`h-10 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                onlyMissingNipd
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Tanpa NIPD ({missingNipdCount})
            </button>
          </div>
        ) : (
          <div
            aria-label="Kelas yang dipegang"
            className="inline-flex items-center rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#17325C] whitespace-nowrap"
          >
            {cleanAssignedClass
              ? `Kelas: ${cleanAssignedClass}`
              : 'Kelas Belum Dipilih'}
          </div>
        )}
      </div>

      {/* Daftar Siswa */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memuat data siswa...
        </div>
      ) : visibleStudents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {isGuru && !cleanAssignedClass
              ? 'Pilih kelas yang Anda pegang di Profil untuk melihat siswa.'
              : totalAll === 0
                ? 'Belum ada data siswa.'
                : onlyMissingNipd
                  ? 'Tidak ada siswa bermasalah NIPD (kosong, non-TA, atau ganda) pada filter ini.'
                  : 'Tidak ada siswa yang sesuai.'}
          </p>
        </div>
      ) : (
        <>
          {/* Tabel Web / Tablet */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Nama Siswa</th>
                    <th className="px-4 py-3">NISN</th>
                    <th className="px-4 py-3">NIPD</th>
                    <th className="px-4 py-3">JK</th>
                    <th className="px-4 py-3">Tempat & Tanggal Lahir</th>
                    <th className="px-4 py-3">Kelas / Rombel</th>
                    <th className="px-4 py-3">Status Data</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {visibleStudents.map((s) => {
                    const ttl = [s.tempatLahir, formatBirthDate(s.tanggalLahir)]
                      .filter((part) => part && part !== '-')
                      .join(', ');
                    const lengkap = s.statusData === 'LENGKAP';
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {s.nama}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {s.nisn || '-'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{s.nipd || '-'}</span>
                            {(() => {
                              const issue = nipdIssueStats.issueByStudentId.get(s.id);
                              if (!issue?.isProblematic) return null;
                              return (
                                <span
                                  className={`inline-flex rounded border px-1.5 py-0.5 font-sans text-[10px] font-bold ${
                                    issue.isEmpty
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  {issue.shortLabel}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.jk || '-'}</td>
                        <td className="px-4 py-3 text-slate-700">{ttl || '-'}</td>
                        <td className="px-4 py-3 font-semibold text-[#17325C]">
                          {s.rombelSaatIni || '-'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              lengkap
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {lengkap ? 'Lengkap' : 'Perlu Periksa'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Profil
                            </button>
                            {allowEdit && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(s.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            )}
                            {isOperator && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                                aria-label={`Hapus ${s.nama}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </div>

          {/* Kartu Android / Mobile */}
          <div className="md:hidden space-y-3">
            {visibleStudents.map((s) => {
              const ttl = [s.tempatLahir, formatBirthDate(s.tanggalLahir)]
                .filter((part) => part && part !== '-')
                .join(', ');
              const lengkap = s.statusData === 'LENGKAP';
              return (
                <article
                  key={s.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {s.nama}
                      </h2>
                      <p className="text-xs font-semibold text-[#1D63D8] mt-0.5">
                        {s.rombelSaatIni || 'Kelas belum diisi'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        lengkap
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {lengkap ? 'Lengkap' : 'Perlu Periksa'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div>
                      <span className="text-slate-500 block">NISN</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {s.nisn || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">NIPD</span>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-mono font-semibold text-slate-800">
                          {s.nipd || '-'}
                        </span>
                        {(() => {
                          const issue = nipdIssueStats.issueByStudentId.get(s.id);
                          if (!issue?.isProblematic) return null;
                          return (
                            <span
                              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                issue.isEmpty
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {issue.shortLabel}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Jenis Kelamin</span>
                      <span className="font-semibold text-slate-800">
                        {s.jk === 'L' ? 'Laki-laki' : s.jk === 'P' ? 'Perempuan' : s.jk || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">TTL</span>
                      <span className="font-medium text-slate-800">{ttl || '-'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(s.id)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Profil
                    </button>
                    {allowEdit && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(s.id)}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    )}
                    {isOperator && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                        aria-label={`Hapus ${s.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Import Excel Dapodik */}
      {importOpen && isOperator && (
        <DapodikImportModal
          onClose={() => setImportOpen(false)}
          onImportCompleted={() => {
            setImportOpen(false);
            setSuccessMsg('Import data siswa Dapodik berhasil diselesaikan.');
            fetchList();
          }}
        />
      )}

      {/* Modal Tambah / Edit Siswa */}
      {formOpen && allowEdit && (isOperator || Boolean(editingStudent)) && (
        <StudentFormModal
          existingStudent={editingStudent}
          userRole={userRole}
          onClose={() => {
            setFormOpen(false);
            setEditingStudent(null);
          }}
          onSaved={(saved) => {
            setFormOpen(false);
            setEditingStudent(null);
            setSuccessMsg(
              isOperator
                ? `Data siswa "${saved.nama}" berhasil disimpan.`
                : `Data siswa "${saved.nama}" berhasil diperbarui ke database online.`
            );
            fetchList();
          }}
        />
      )}

      {/* Modal Detail Profil Siswa */}
      {detailStudent && (
        <StudentDetailModal
          student={detailStudent}
          userRole={userRole}
          onClose={() => setDetailStudent(null)}
          onCreateLetter={
            isOperator && onCreateLetterForStudent
              ? () => {
                  const target = detailStudent;
                  setDetailStudent(null);
                  onCreateLetterForStudent(target);
                }
              : undefined
          }
          onEdit={
            allowEdit
              ? () => {
                  const target = detailStudent;
                  setDetailStudent(null);
                  setEditingStudent(target);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      )}

      {/* Modal Konfirmasi Hapus Siswa */}
      <ModalShell
        isOpen={Boolean(deleteTarget && isOperator)}
        onClose={() => setDeleteTarget(null)}
        disableClose={deleting}
        title="Hapus Data Siswa"
        titleId="modal-delete-student-title"
        maxWidthClass="max-w-md"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
            <Trash2 className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-slate-700 leading-relaxed">
            Hapus data siswa <strong>{deleteTarget.nama}</strong>?
          </p>
        )}
      </ModalShell>

      {/* Modal Kenaikan Kelas / Pemindahan Rombel Massal */}
      <ModalShell
        isOpen={Boolean(promoteOpen && isOperator)}
        onClose={() => setPromoteOpen(false)}
        disableClose={promoting}
        title="Kenaikan Kelas / Pindah Rombel"
        titleId="modal-promote-rombel-title"
        subtitle="Pindahkan seluruh siswa dari satu kelas/rombel ke rombel berikutnya sekaligus."
        maxWidthClass="max-w-lg"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <ArrowRightLeft className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={promoting}
              onClick={() => setPromoteOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              form="promote-rombel-form"
              disabled={promoting || !promoteSource.trim() || !promoteTarget.trim()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4" />
              {promoting ? 'Memindahkan...' : 'Proses Pemindahan'}
            </button>
          </div>
        }
      >
        <form
          id="promote-rombel-form"
          onSubmit={handleConfirmPromote}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="promote-source-rombel"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Kelas / Rombel Asal *
            </label>
            <select
              id="promote-source-rombel"
              value={promoteSource}
              onChange={(e) => {
                const nextSrc = e.target.value;
                setPromoteSource(nextSrc);
                const suggested = suggestNextRombel(nextSrc);
                if (suggested) setPromoteTarget(suggested);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {rombels.map((rombel) => (
                <option key={rombel} value={rombel}>
                  {rombel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="promote-target-rombel"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Kelas / Rombel Tujuan *
            </label>
            <input
              id="promote-target-rombel"
              type="text"
              list="promote-target-suggestions"
              value={promoteTarget}
              onChange={(e) => setPromoteTarget(e.target.value)}
              placeholder="Contoh: Kelas 2, Kelas 6A, atau Lulus (Alumni)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <datalist id="promote-target-suggestions">
              {rombels
                .filter((r) => r !== promoteSource)
                .map((r) => (
                  <option key={r} value={r} />
                ))}
              <option value="Lulus (Alumni)" />
            </datalist>
          </div>
        </form>
      </ModalShell>

      {/* Modal Hapus Seluruh Data Siswa */}
      <ModalShell
        isOpen={Boolean(deleteAllOpen && isOperator)}
        onClose={() => setDeleteAllOpen(false)}
        disableClose={deletingAll}
        title="Hapus Seluruh Data Siswa"
        subtitle="Tindakan ini akan menghapus semua data siswa beserta akun login siswa terkait."
        titleId="modal-delete-all-students-title"
        maxWidthClass="max-w-md"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
            <Trash2 className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deletingAll}
              onClick={() => setDeleteAllOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              form="delete-all-students-form"
              disabled={
                deletingAll ||
                deleteAllConfirmText.trim().toUpperCase() !== 'HAPUS SEMUA'
              }
              className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deletingAll ? 'Menghapus Semua...' : 'Hapus Semua Siswa'}
            </button>
          </div>
        }
      >
        <form
          id="delete-all-students-form"
          onSubmit={handleConfirmDeleteAll}
          className="space-y-3"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 leading-relaxed">
            Sebanyak <strong>{totalAll}</strong> data siswa dan akun portal siswa yang
            terkait akan dihapus permanen dari penyimpanan lokal dan cloud sekolah. Riwayat
            nomor NIPD yang pernah diterbitkan tetap dijaga agar tidak terpakai ulang.
          </div>
          <div>
            <label
              htmlFor="delete-all-confirm-input"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Ketik <span className="font-mono text-rose-700">HAPUS SEMUA</span> untuk konfirmasi:
            </label>
            <input
              id="delete-all-confirm-input"
              type="text"
              value={deleteAllConfirmText}
              onChange={(e) => setDeleteAllConfirmText(e.target.value)}
              placeholder="HAPUS SEMUA"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
            />
          </div>
        </form>
      </ModalShell>

      {/* Modal Kelola & Generate Akun Login Siswa */}
      <ModalShell
        isOpen={Boolean(accountsModalOpen && isOperator)}
        onClose={() => setAccountsModalOpen(false)}
        title="Kelola Akun Login Siswa"
        subtitle={`Siswa login menggunakan NISN dan password default: ${defaultStudentPass}`}
        titleId="modal-student-accounts-title"
        maxWidthClass="max-w-3xl"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
            <KeyRound className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Total Akun Siswa: <strong>{studentAccounts.length}</strong>
            </span>
            <button
              type="button"
              onClick={() => setAccountsModalOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <div className="rounded-xl border border-blue-200 bg-blue-50/75 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 space-y-0.5">
              <p className="font-bold text-[#17325C]">
                Buat Akun Otomatis Untuk Semua Siswa Ber-NISN
              </p>
              <p>
                Username: <strong className="font-mono">NISN Siswa</strong> • Password
                bawaan:{' '}
                <strong className="font-mono text-[#1D63D8]">{defaultStudentPass}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={generatingAccounts}
              onClick={handleGenerateAllStudentAccounts}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              {generatingAccounts ? 'Membuat Akun...' : 'Generate Akun Siswa'}
            </button>
          </div>

          {accountNotice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            >
              {accountNotice}
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={accountsSearch}
              onChange={(e) => setAccountsSearch(e.target.value)}
              placeholder="Cari nama siswa, NISN, NIPD, atau kelas..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm"
            />
          </div>

          {accountsLoading ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Memuat daftar akun login siswa...
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              {studentAccounts.length === 0
                ? 'Belum ada akun login siswa. Klik "Generate Akun Siswa" untuk membuat akun otomatis.'
                : 'Tidak ada akun siswa yang cocok dengan pencarian.'}
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredAccounts.map((acc) => {
                const busy = accountActionId === acc.id;
                const active = acc.status === 'ACTIVE';
                return (
                  <div
                    key={acc.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {acc.fullName}
                        </p>
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                            active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {active ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Login NISN: <strong className="font-mono">{acc.username}</strong> •
                        NIPD: <span className="font-mono">{acc.nipd || '-'}</span> •{' '}
                        {acc.assignedClass || '-'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResetStudentAccPassword(acc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset ({defaultStudentPass})
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleStudentAccStatus(acc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                      >
                        <UserCheck className="w-3 h-3" />
                        {active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteStudentAcc(acc)}
                        aria-label={`Hapus akun ${acc.fullName}`}
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 p-1.5 text-rose-700 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
