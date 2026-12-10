import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Download,
  FileUp,
  LogOut,
  MessageCircle,
  RefreshCw,
  Save,
  UserCheck,
  UserCog,
  WifiOff,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  OfficialPerson,
  SchoolFileSlot,
  SchoolIdentity,
  SchoolSettings,
} from '../types/settings';
import type { CloudSyncStatus } from '../types/auth';
import {
  deleteSchoolFile,
  loadSchoolSettings,
  saveSchoolTextSettings,
  uploadSchoolFile,
} from '../lib/settingsStorage';
import {
  buildAuthHeaders,
  downloadBackupSnapshotJson,
  parseAndValidateBackupJson,
  restoreBackupSnapshot,
  triggerServerCloudSync,
  type RestoreBackupResponse,
} from '../lib/authApi';
import {
  ALLOWED_CLOUD_ADMIN_EMAIL,
  auth,
  isAllowedCloudAdminUser,
  onAuthStateChanged,
  signInWithGoogleForCloudSync,
  signOutFromCloudSync,
  type FirebaseUser,
} from '../lib/firebase';
import {
  runFullCloudSync,
  syncServerSnapshotIfOperator,
} from '../lib/firestoreSync';
import { FileUploadCard, PendingFileState } from './FileUploadCard';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { PengaturanIcon } from './MenuIcons';
import { TeacherAccountManagement } from './TeacherAccountManagement';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';

interface SettingsPageProps {
  settings: SchoolSettings;
  cloudSync?: CloudSyncStatus;
  onCloudSyncChanged?: (next: CloudSyncStatus) => void;
  onSettingsChange: (updated: SchoolSettings) => void;
  onBack: () => void;
}

type PendingFilesMap = Record<SchoolFileSlot, PendingFileState | null>;

const EMPTY_PENDING_FILES: PendingFilesMap = {
  logo: null,
  logoPemda: null,
  kop: null,
  ttd: null,
  stempel: null,
};

function isEqualIdentity(a: SchoolIdentity, b: SchoolIdentity): boolean {
  return (
    a.schoolName === b.schoolName &&
    a.city === b.city &&
    a.department === b.department &&
    (a.address ?? '') === (b.address ?? '') &&
    a.academicYear === b.academicYear &&
    (a.semester ?? 'Ganjil') === (b.semester ?? 'Ganjil') &&
    (a.paperSize ?? 'A4') === (b.paperSize ?? 'A4')
  );
}

function isEqualPerson(a: OfficialPerson, b: OfficialPerson): boolean {
  return a.name === b.name && a.position === b.position && a.nip === b.nip;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  cloudSync,
  onCloudSyncChanged,
  onSettingsChange,
  onBack,
}) => {
  const [identityForm, setIdentityForm] = useState<SchoolIdentity>(settings.identity);
  const [principalForm, setPrincipalForm] = useState<OfficialPerson>(settings.principal);
  const [operatorForm, setOperatorForm] = useState<OfficialPerson>(settings.operator);

  const [pendingFiles, setPendingFiles] = useState<PendingFilesMap>(EMPTY_PENDING_FILES);
  const pendingFilesRef = useRef<PendingFilesMap>(pendingFiles);
  pendingFilesRef.current = pendingFiles;

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    slot: SchoolFileSlot;
    title: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(() =>
    isAllowedCloudAdminUser(auth.currentUser) ? auth.currentUser : null
  );
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const [cloudFeedback, setCloudFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setGoogleUser(isAllowedCloudAdminUser(user) ? user : null);
    });
    return () => unsub();
  }, []);

  // Sync local form state when saved settings update externally
  useEffect(() => {
    setIdentityForm(settings.identity);
  }, [settings.identity]);

  useEffect(() => {
    setPrincipalForm(settings.principal);
  }, [settings.principal]);

  useEffect(() => {
    setOperatorForm(settings.operator);
  }, [settings.operator]);

  // Revoke any remaining object URLs on unmount
  useEffect(() => {
    return () => {
      const current = pendingFilesRef.current;
      (Object.keys(current) as SchoolFileSlot[]).forEach((slot) => {
        const item = current[slot];
        if (item?.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const isIdentityDirty = useMemo(
    () => !isEqualIdentity(identityForm, settings.identity),
    [identityForm, settings.identity]
  );

  const isPrincipalDirty = useMemo(
    () => !isEqualPerson(principalForm, settings.principal),
    [principalForm, settings.principal]
  );

  const isOperatorDirty = useMemo(
    () => !isEqualPerson(operatorForm, settings.operator),
    [operatorForm, settings.operator]
  );

  const hasPendingFiles = useMemo(
    () => Object.values(pendingFiles).some((item) => item !== null),
    [pendingFiles]
  );

  const hasAnyUnsavedChanges =
    isIdentityDirty || isPrincipalDirty || isOperatorDirty || hasPendingFiles;

  const handleSelectPendingFile = (slot: SchoolFileSlot, file: File) => {
    setFeedback(null);
    setPendingFiles((prev) => {
      const existing = prev[slot];
      if (existing?.previewUrl) {
        URL.revokeObjectURL(existing.previewUrl);
      }
      return {
        ...prev,
        [slot]: {
          file,
          previewUrl: URL.createObjectURL(file),
        },
      };
    });
  };

  const handleCancelPendingFile = (slot: SchoolFileSlot) => {
    setPendingFiles((prev) => {
      const existing = prev[slot];
      if (existing?.previewUrl) {
        URL.revokeObjectURL(existing.previewUrl);
      }
      return {
        ...prev,
        [slot]: null,
      };
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const updated = await deleteSchoolFile(deleteTarget.slot);
      onSettingsChange(updated);
      handleCancelPendingFile(deleteTarget.slot);
      setFeedback({
        type: 'success',
        message: `${deleteTarget.title} berhasil dihapus dari penyimpanan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menghapus file.',
      });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleSaveAllChanges = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      let latest = settings;

      if (isIdentityDirty || isPrincipalDirty || isOperatorDirty) {
        latest = await saveSchoolTextSettings({
          identity: identityForm,
          principal: principalForm,
          operator: operatorForm,
        });
      }

      const slots: SchoolFileSlot[] = ['logo', 'logoPemda', 'kop', 'ttd', 'stempel'];
      for (const slot of slots) {
        const pending = pendingFiles[slot];
        if (pending) {
          latest = await uploadSchoolFile(slot, pending.file);
          handleCancelPendingFile(slot);
        }
      }

      onSettingsChange(latest);
      setFeedback({
        type: 'success',
        message: 'Seluruh perubahan pengaturan berhasil disimpan permanen.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan perubahan pengaturan.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelAllChanges = () => {
    setIdentityForm(settings.identity);
    setPrincipalForm(settings.principal);
    setOperatorForm(settings.operator);
    (['logo', 'logoPemda', 'kop', 'ttd', 'stempel'] as SchoolFileSlot[]).forEach((slot) => {
      handleCancelPendingFile(slot);
    });
    setFeedback(null);
  };

  const formatRestoreDetails = (res: RestoreBackupResponse): string[] => {
    const parts: string[] = [];
    if (res.settingsUpdated) parts.push('Identitas & kop');
    const acc = (res.accounts?.restored || 0) + (res.accounts?.updated || 0);
    if (acc > 0) parts.push(`${acc} akun`);
    const stu = (res.students?.restored || 0) + (res.students?.updated || 0);
    if (stu > 0) parts.push(`${stu} siswa`);
    const tch = (res.teachers?.restored || 0) + (res.teachers?.updated || 0);
    if (tch > 0) parts.push(`${tch} guru/tendik`);
    const ltr = (res.letters?.restored || 0) + (res.letters?.updated || 0);
    if (ltr > 0) parts.push(`${ltr} surat`);
    const sppd = (res.sppds?.restored || 0) + (res.sppds?.updated || 0);
    if (sppd > 0) parts.push(`${sppd} SPPD`);
    const att =
      (res.attendance?.homerooms || 0) +
      (res.attendance?.sheetsRestored || 0) +
      (res.attendance?.sheetsUpdated || 0);
    if (att > 0) parts.push(`${att} absensi`);
    const agd = (res.agendas?.restored || 0) + (res.agendas?.updated || 0);
    if (agd > 0) parts.push(`${agd} agenda`);
    const kgb = (res.kgb?.restored || 0) + (res.kgb?.updated || 0);
    if (kgb > 0) parts.push(`${kgb} KGB`);
    const din = (res.dinasReports?.restored || 0) + (res.dinasReports?.updated || 0);
    if (din > 0) parts.push(`${din} laporan dinas`);
    if ((res.finance || 0) > 0) parts.push(`${res.finance} keuangan`);
    if ((res.sarpras || 0) > 0) parts.push(`${res.sarpras} sarpras/buku`);
    if ((res.schoolOps || 0) > 0) parts.push(`${res.schoolOps} piket/arsip`);
    return parts;
  };

  const handleClientCloudSync = async () => {
    setCloudSyncing(true);
    setCloudFeedback(null);
    try {
      let activeGoogle = auth.currentUser;
      if (!isAllowedCloudAdminUser(activeGoogle)) {
        activeGoogle = await signInWithGoogleForCloudSync();
      }
      if (!isAllowedCloudAdminUser(activeGoogle)) {
        throw new Error(
          `Sinkronisasi cloud hanya diizinkan menggunakan akun Google ${ALLOWED_CLOUD_ADMIN_EMAIL}.`
        );
      }

      const summary = await runFullCloudSync(buildAuthHeaders(), true);
      onCloudSyncChanged?.({
        connected: true,
        reason: 'OK',
        lastSyncedAt: new Date().toISOString(),
      });
      const freshSettings = await loadSchoolSettings();
      onSettingsChange(freshSettings);

      const r = summary.restoredFromCloud;
      const p = summary.pushedToCloud;
      const restoredCount =
        (r.settingsUpdated ? 1 : 0) +
        r.accounts +
        r.students +
        r.teachers +
        r.letters +
        r.sppds +
        r.attendance +
        r.agendas +
        r.notifications +
        r.kgb +
        r.dinasReports +
        r.finance +
        r.sarpras +
        r.schoolOps;
      const pushedCount =
        p.accounts +
        p.students +
        p.teachers +
        p.letters +
        p.sppds +
        p.attendance +
        p.agendas +
        p.notifications +
        p.kgb +
        p.dinasReports +
        p.finance +
        p.sarpras +
        p.schoolOps +
        p.assets;

      const summaryParts: string[] = [];
      if (restoredCount > 0) {
        summaryParts.push(`${restoredCount} item dipulihkan dari Cloud`);
      }
      if (pushedCount > 0) {
        summaryParts.push(`${pushedCount} item dicadangkan ke Cloud`);
      }

      setCloudFeedback({
        type: 'success',
        message:
          summaryParts.length > 0
            ? `Sinkronisasi Cloud (${activeGoogle.email}) berhasil: ${summaryParts.join(', ')}.`
            : `Terhubung ke Cloud Firestore (${activeGoogle.email}). Seluruh data sekolah sudah sinkron.`,
      });
    } catch (err) {
      setCloudFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyinkronkan database dengan Cloud Firestore.',
      });
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setCloudFeedback(null);
    try {
      await signOutFromCloudSync();
      setCloudFeedback({
        type: 'success',
        message: 'Koneksi akun Google untuk sinkronisasi cloud telah diputuskan.',
      });
    } catch {
      setCloudFeedback({
        type: 'error',
        message: 'Gagal memutuskan akun Google.',
      });
    }
  };

  const handleServerCloudSync = async () => {
    setCloudSyncing(true);
    setCloudFeedback(null);
    try {
      const result = await triggerServerCloudSync();
      onCloudSyncChanged?.(result.cloudSync);
      const freshSettings = await loadSchoolSettings();
      onSettingsChange(freshSettings);

      if (result.connected) {
        const detail: string[] = [];
        if (result.restoredCount > 0) {
          detail.push(`${result.restoredCount} data ditarik dari cloud`);
        }
        if (result.pushedCount > 0) {
          detail.push(`${result.pushedCount} data dikirim ke cloud`);
        }
        setCloudFeedback({
          type: 'success',
          message:
            detail.length > 0
              ? `Sinkronisasi database cloud selesai (${detail.join(', ')}).`
              : 'Database server sudah tersinkronisasi penuh dengan cloud.',
        });
      } else if (result.reason === 'PERMISSION_DENIED') {
        setCloudFeedback({
          type: 'error',
          message:
            'Sinkronisasi server langsung tidak tersedia di lingkungan ini. Gunakan tombol "Hubungkan Google & Sinkronkan Cloud" atau Export/Pulihkan File Backup (.json).',
        });
      } else {
        setCloudFeedback({
          type: 'error',
          message:
            'Sinkronisasi server belum terhubung. Gunakan Sinkronisasi Cloud Google atau Export/Pulihkan Backup JSON.',
        });
      }
    } catch (err) {
      setCloudFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyinkronkan database dengan server cloud.',
      });
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleExportBackupJson = async () => {
    setExportingBackup(true);
    setCloudFeedback(null);
    try {
      const { filename, counts } = await downloadBackupSnapshotJson();
      setCloudFeedback({
        type: 'success',
        message: `File backup "${filename}" berhasil diunduh (${counts.students} siswa, ${counts.teachers} guru/tendik, ${counts.letters} surat, ${counts.sppds} SPPD, ${counts.proposals} proposal, ${counts.notulen} notulen, ${counts.accounts} akun).`,
      });
    } catch (err) {
      setCloudFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal mengunduh file backup JSON sekolah.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCloudFeedback(null);
    const lowerName = file.name.toLowerCase();
    if (
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv')
    ) {
      setCloudFeedback({
        type: 'error',
        message:
          'File Excel (.xlsx/.csv) diimpor melalui menu Data Siswa atau Data Guru. Untuk pemulihan penuh semua data, pilih file backup berformat .json hasil Export Data Lengkap.',
      });
      return;
    }

    setRestoringBackup(true);
    try {
      const rawText = await file.text();
      const parsed = parseAndValidateBackupJson(rawText);
      const res = await restoreBackupSnapshot(parsed.payload);
      const freshSettings = await loadSchoolSettings();
      onSettingsChange(freshSettings);

      if (isAllowedCloudAdminUser(auth.currentUser)) {
        await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
      }

      const details = formatRestoreDetails(res);
      setCloudFeedback({
        type: 'success',
        message:
          details.length > 0
            ? `Data export berhasil dipulihkan: ${details.join(', ')}.`
            : 'File backup selesai diproses. Semua data terbaru telah aktif.',
      });
    } catch (err) {
      setCloudFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memulihkan data dari file export.',
      });
    } finally {
      setRestoringBackup(false);
    }
  };

  const isBusy =
    isSaving || isDeleting || cloudSyncing || exportingBackup || restoringBackup;

  const handleDownloadSchoolProfileXlsx = () => {
    downloadWorkbookXlsx({
      filename: 'identitas-pengaturan-sekolah',
      sheets: [
        {
          name: 'Identitas Sekolah',
          title: 'IDENTITAS & PENGATURAN SEKOLAH',
          subtitle: identityForm.schoolName || 'Sekolah',
          headers: ['Bagian', 'Parameter', 'Nilai'],
          rows: [
            ['Identitas', 'Nama Sekolah', identityForm.schoolName || '-'],
            ['Identitas', 'Kota / Kabupaten', identityForm.city || '-'],
            ['Identitas', 'Instansi Pendidikan', identityForm.department || '-'],
            ['Identitas', 'Alamat Sekolah', identityForm.address || '-'],
            ['Identitas', 'Tahun Pelajaran', identityForm.academicYear || '-'],
            ['Kepala Sekolah', 'Nama Lengkap', principalForm.name || '-'],
            ['Kepala Sekolah', 'Jabatan', principalForm.position || '-'],
            ['Kepala Sekolah', 'NIP', principalForm.nip || '-'],
            ['Operator Sekolah', 'Nama Lengkap', operatorForm.name || '-'],
            ['Operator Sekolah', 'Jabatan', operatorForm.position || '-'],
            ['Operator Sekolah', 'NIP', operatorForm.nip || '-'],
            ['Dokumen Resmi', 'Logo Pemda', settings.files.logoPemda?.url ? 'Terpasang' : 'Belum ada'],
            ['Dokumen Resmi', 'Logo Sekolah', settings.files.logo?.url ? 'Terpasang' : 'Belum ada'],
            ['Dokumen Resmi', 'Kop Surat', settings.files.kop?.url ? 'Terpasang' : 'Belum ada'],
            ['Dokumen Resmi', 'Tanda Tangan', settings.files.ttd?.url ? 'Terpasang' : 'Belum ada'],
            ['Dokumen Resmi', 'Stempel', settings.files.stempel?.url ? 'Terpasang' : 'Belum ada'],
          ],
        },
      ],
    });
    setFeedback({
      type: 'success',
      message: 'File Excel identitas & pengaturan sekolah berhasil diunduh.',
    });
  };

  const handleOpenShareSchoolProfile = () => {
    setSharePayload({
      title: 'Identitas & Profil Sekolah',
      subtitle: identityForm.schoolName || 'Sekolah',
      downloadFilename: 'identitas-sekolah',
      message: formatWhatsAppReport({
        title: 'IDENTITAS & PROFIL SEKOLAH',
        schoolName: identityForm.schoolName || 'Sekolah',
        lines: [
          `Instansi: ${identityForm.department || '-'}`,
          `Kota/Kabupaten: ${identityForm.city || '-'}`,
          `Alamat: ${identityForm.address || '-'}`,
          `Tahun Pelajaran: ${identityForm.academicYear || '-'}`,
          '',
          '*Kepala Sekolah:*',
          `Nama: ${principalForm.name || '-'}`,
          `Jabatan: ${principalForm.position || '-'}`,
          `NIP: ${principalForm.nip || '-'}`,
          '',
          '*Operator Sekolah:*',
          `Nama: ${operatorForm.name || '-'}`,
          `Jabatan: ${operatorForm.position || '-'}`,
          `NIP: ${operatorForm.nip || '-'}`,
        ],
      }),
    });
  };

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* 1. Header Hero Pengaturan */}
      <header className="pt-3 sm:pt-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#8CF4FC] via-[#41D8EA] to-[#1EBED4] border border-[#5BE7F5]/90 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(30,190,212,0.38)] flex flex-wrap items-center justify-between gap-3">
          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali ke Beranda"
              className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl bg-white/90 hover:bg-white text-[#072636] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#072636] truncate">
                Pengaturan
              </h1>
            </div>
          </div>
          <div className="relative z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSchoolProfileXlsx}
              className="w-24 sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/90 hover:bg-white px-2.5 text-xs font-bold text-[#072636] shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Unduh
            </button>
            <button
              type="button"
              onClick={handleOpenShareSchoolProfile}
              className="w-24 sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-2.5 text-xs font-bold text-white shadow-xs cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              Kirim WA
            </button>
            <PengaturanIcon className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 drop-shadow-xs hidden sm:block" />
          </div>
        </div>
      </header>

      {!isOnline && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm font-medium text-amber-900 shadow-xs"
        >
          <WifiOff className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Koneksi internet atau server terputus. Perubahan belum tersinkronisasi
            ke server.
          </span>
        </div>
      )}

      {/* Notifikasi Status Simpan / Hapus */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1b. Backup, Pemulihan Data Export & Sinkronisasi Cloud */}
      <section
        aria-label="Backup, Pemulihan Data Export dan Sinkronisasi Cloud"
        className="w-full rounded-2xl bg-white border border-blue-200/80 shadow-[0_4px_20px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-[15px] font-bold text-slate-900">
                Backup &amp; Sinkronisasi Cloud
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isAllowedCloudAdminUser(googleUser)
                  ? `Terhubung: ${googleUser.email}`
                  : cloudSync?.connected
                    ? 'Sinkronisasi cloud aktif.'
                    : `Hubungkan akun Google resmi (${ALLOWED_CLOUD_ADMIN_EMAIL}) atau gunakan file backup (.json).`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || !isOnline}
              onClick={handleClientCloudSync}
              className="min-h-[44px] sm:min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`}
              />
              {cloudSyncing
                ? 'Menyinkronkan...'
                : isAllowedCloudAdminUser(googleUser)
                  ? 'Sinkronkan Cloud'
                  : 'Hubungkan Google'}
            </button>

            {isAllowedCloudAdminUser(googleUser) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleDisconnectGoogle}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Putuskan
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-slate-800">
            Backup Lokal (.json)
          </span>

          <input
            ref={restoreFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || !isOnline}
              onClick={handleExportBackupJson}
              className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              {exportingBackup ? 'Mengunduh...' : 'Export (.json)'}
            </button>

            <button
              type="button"
              disabled={isBusy || !isOnline}
              onClick={() => restoreFileInputRef.current?.click()}
              className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-[#17325C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5 text-[#1D63D8]" />
              {restoringBackup ? 'Memulihkan...' : 'Pulihkan (.json)'}
            </button>

            {cloudSync?.connected && (
              <button
                type="button"
                disabled={isBusy || !isOnline}
                onClick={handleServerCloudSync}
                className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sinkronkan Server
              </button>
            )}
          </div>
        </div>

        {cloudFeedback && (
          <div
            role={cloudFeedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              cloudFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-start gap-2">
              {cloudFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span>{cloudFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setCloudFeedback(null)}
              aria-label="Tutup pemberitahuan sinkronisasi"
              className="p-0.5 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 2. Identitas dan Logo Sekolah */}
      <section
        aria-label="Identitas dan Logo Sekolah"
        className="w-full rounded-2xl bg-white border border-slate-200/75 shadow-[0_4px_20px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 space-y-4"
      >

        {/* Form Identitas Sekolah */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="school-name"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Nama Sekolah
            </label>
            <input
              id="school-name"
              type="text"
              value={identityForm.schoolName}
              onChange={(e) =>
                setIdentityForm((prev) => ({ ...prev, schoolName: e.target.value }))
              }
              placeholder="Masukkan nama sekolah"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="school-city"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Kota / Kabupaten
            </label>
            <input
              id="school-city"
              type="text"
              value={identityForm.city}
              onChange={(e) =>
                setIdentityForm((prev) => ({ ...prev, city: e.target.value }))
              }
              placeholder="Masukkan kota atau kabupaten"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="school-department"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Instansi Pendidikan
            </label>
            <input
              id="school-department"
              type="text"
              value={identityForm.department}
              onChange={(e) =>
                setIdentityForm((prev) => ({ ...prev, department: e.target.value }))
              }
              placeholder="Masukkan nama dinas atau instansi"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <label
              htmlFor="school-address"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Alamat Sekolah
            </label>
            <input
              id="school-address"
              type="text"
              value={identityForm.address ?? ''}
              onChange={(e) =>
                setIdentityForm((prev) => ({ ...prev, address: e.target.value }))
              }
              placeholder="Alamat lengkap sekolah"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="school-academic-year"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Tahun Pelajaran Aktif
            </label>
            <input
              id="school-academic-year"
              type="text"
              value={identityForm.academicYear ?? ''}
              onChange={(e) =>
                setIdentityForm((prev) => ({ ...prev, academicYear: e.target.value }))
              }
              placeholder="Contoh: 2026/2027"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="school-semester"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Semester Aktif
            </label>
            <select
              id="school-semester"
              value={identityForm.semester === 'Genap' ? 'Genap' : 'Ganjil'}
              onChange={(e) =>
                setIdentityForm((prev) => ({
                  ...prev,
                  semester: e.target.value === 'Genap' ? 'Genap' : 'Ganjil',
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="school-paper-size"
              className="block text-xs sm:text-[13px] font-semibold text-slate-700"
            >
              Ukuran Kertas Cetak Absensi
            </label>
            <select
              id="school-paper-size"
              value={identityForm.paperSize === 'F4' ? 'F4' : 'A4'}
              onChange={(e) =>
                setIdentityForm((prev) => ({
                  ...prev,
                  paperSize: e.target.value === 'F4' ? 'F4' : 'A4',
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
            >
              <option value="A4">A4 (Landscape)</option>
              <option value="F4">F4 / Folio (Landscape)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3.5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FileUploadCard
            slot="logoPemda"
            title="Logo Pemda (Kiri Kop)"
            uploadLabel="Upload"
            replaceLabel="Ganti"
            deleteLabel="Hapus"
            cancelLabel="Batal"
            previewVariant="square"
            savedFile={settings.files.logoPemda}
            pendingFile={pendingFiles.logoPemda}
            isBusy={isBusy}
            embedded
            onSelectPending={handleSelectPendingFile}
            onCancelPending={handleCancelPendingFile}
            onRequestDelete={(slot, title) => setDeleteTarget({ slot, title })}
          />

          <FileUploadCard
            slot="logo"
            title="Logo Sekolah (Kanan Kop)"
            uploadLabel="Upload"
            replaceLabel="Ganti"
            deleteLabel="Hapus"
            cancelLabel="Batal"
            previewVariant="square"
            savedFile={settings.files.logo}
            pendingFile={pendingFiles.logo}
            isBusy={isBusy}
            embedded
            onSelectPending={handleSelectPendingFile}
            onCancelPending={handleCancelPendingFile}
            onRequestDelete={(slot, title) => setDeleteTarget({ slot, title })}
          />
        </div>
      </section>

      {/* 3. Upload KOP Surat */}
      <FileUploadCard
        slot="kop"
        title="KOP Surat"
        uploadLabel="Upload"
        replaceLabel="Ganti"
        deleteLabel="Hapus"
        cancelLabel="Batal"
        previewVariant="banner"
        savedFile={settings.files.kop}
        pendingFile={pendingFiles.kop}
        isBusy={isBusy}
        onSelectPending={handleSelectPendingFile}
        onCancelPending={handleCancelPendingFile}
        onRequestDelete={(slot, title) => setDeleteTarget({ slot, title })}
      />

      {/* 4. Upload Tanda Tangan & 5. Upload Stempel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        <FileUploadCard
          slot="ttd"
          title="Tanda Tangan"
          uploadLabel="Upload"
          replaceLabel="Ganti"
          deleteLabel="Hapus"
          cancelLabel="Batal"
          previewVariant="transparent"
          savedFile={settings.files.ttd}
          pendingFile={pendingFiles.ttd}
          isBusy={isBusy}
          onSelectPending={handleSelectPendingFile}
          onCancelPending={handleCancelPendingFile}
          onRequestDelete={(slot, title) => setDeleteTarget({ slot, title })}
        />

        <FileUploadCard
          slot="stempel"
          title="Stempel"
          uploadLabel="Upload"
          replaceLabel="Ganti"
          deleteLabel="Hapus"
          cancelLabel="Batal"
          previewVariant="transparent"
          savedFile={settings.files.stempel}
          pendingFile={pendingFiles.stempel}
          isBusy={isBusy}
          onSelectPending={handleSelectPendingFile}
          onCancelPending={handleCancelPendingFile}
          onRequestDelete={(slot, title) => setDeleteTarget({ slot, title })}
        />
      </div>

      {/* 6. Data Kepala Sekolah & 7. Data Operator Sekolah */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        {/* Data Kepala Sekolah */}
        <section
          aria-label="Data Kepala Sekolah"
          className="w-full rounded-2xl bg-white border border-slate-200/75 shadow-[0_4px_20px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 space-y-3.5"
        >
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <h2 className="text-[15px] sm:text-base font-bold text-slate-900">
              Data Kepala Sekolah
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="principal-name"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                Nama Kepala Sekolah
              </label>
              <input
                id="principal-name"
                type="text"
                value={principalForm.name}
                onChange={(e) =>
                  setPrincipalForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Masukkan nama kepala sekolah"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="principal-position"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                Jabatan
              </label>
              <input
                id="principal-position"
                type="text"
                value={principalForm.position}
                onChange={(e) =>
                  setPrincipalForm((prev) => ({ ...prev, position: e.target.value }))
                }
                placeholder="Masukkan jabatan"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="principal-nip"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                NIP
              </label>
              <input
                id="principal-nip"
                type="text"
                inputMode="numeric"
                value={principalForm.nip}
                onChange={(e) =>
                  setPrincipalForm((prev) => ({ ...prev, nip: e.target.value }))
                }
                placeholder="Masukkan NIP"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>
          </div>
        </section>

        {/* Data Operator Sekolah */}
        <section
          aria-label="Data Operator Sekolah"
          className="w-full rounded-2xl bg-white border border-slate-200/75 shadow-[0_4px_20px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 space-y-3.5"
        >
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
              <UserCog className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </div>
            <h2 className="text-[15px] sm:text-base font-bold text-slate-900">
              Data Operator Sekolah
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="operator-name"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                Nama Operator
              </label>
              <input
                id="operator-name"
                type="text"
                value={operatorForm.name}
                onChange={(e) =>
                  setOperatorForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Masukkan nama operator sekolah"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="operator-position"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                Jabatan
              </label>
              <input
                id="operator-position"
                type="text"
                value={operatorForm.position}
                onChange={(e) =>
                  setOperatorForm((prev) => ({ ...prev, position: e.target.value }))
                }
                placeholder="Masukkan jabatan"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="operator-nip"
                className="block text-xs sm:text-[13px] font-semibold text-slate-700"
              >
                NIP
              </label>
              <input
                id="operator-nip"
                type="text"
                inputMode="numeric"
                value={operatorForm.nip}
                onChange={(e) =>
                  setOperatorForm((prev) => ({ ...prev, nip: e.target.value }))
                }
                placeholder="Masukkan NIP"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
              />
            </div>
          </div>
        </section>
      </div>

      {/* 8. Tombol Simpan Perubahan */}
      <section
        aria-label="Simpan Seluruh Perubahan"
        className="w-full flex flex-wrap items-center justify-end gap-2.5 pt-1"
      >
        {hasAnyUnsavedChanges && (
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCancelAllChanges}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={handleSaveAllChanges}
          className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D63D8] text-sm font-semibold text-white shadow-sm hover:bg-[#1854B8] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
          {isSaving ? 'Menyimpan...' : 'Simpan'}
        </button>
      </section>

      {/* 9. Bagian Manajemen Akun Guru */}
      <TeacherAccountManagement embedded />

      {/* Modal Konfirmasi Hapus File */}
      <ConfirmDeleteModal
        isOpen={deleteTarget !== null}
        fileTitle={deleteTarget?.title}
        isDeleting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
