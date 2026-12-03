import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {
  AuthUser,
  CloudSyncStatus,
  PublicSchoolInfo,
} from '../types/auth';
import {
  confirmPasswordReset,
  getApiBaseUrl,
  isBackendUnavailableMessage,
  loginUser,
  parseAndValidateBackupJson,
  requestForgotPassword,
  resolveAssetUrl,
  restoreBackupSnapshot,
  setCustomApiBaseUrl,
  setupInitialOperator,
  validateResetToken,
  type RestoreBackupResponse,
} from '../lib/authApi';
import { auth, signInWithGoogleForCloudSync } from '../lib/firebase';
import {
  restoreCloudSnapshotFromLogin,
  type CloudSyncSummary,
} from '../lib/firestoreSync';

interface LoginPageProps {
  school: PublicSchoolInfo;
  needsInitialSetup: boolean;
  cloudSync?: CloudSyncStatus;
  initialNotice?: string | null;
  resetToken?: string | null;
  onClearResetToken?: () => void;
  onRetryAuth?: () => Promise<void> | void;
  onAuthenticated: (user: AuthUser) => void;
}

type AuthScreenMode = 'login' | 'forgot' | 'reset';

export const LoginPage: React.FC<LoginPageProps> = ({
  school,
  needsInitialSetup,
  cloudSync,
  initialNotice,
  resetToken,
  onClearResetToken,
  onRetryAuth,
  onAuthenticated,
}) => {
  const [logoError, setLogoError] = useState(false);

  // Mode: login | forgot | reset
  const [mode, setMode] = useState<AuthScreenMode>(
    resetToken ? 'reset' : 'login'
  );
  const [activeResetToken, setActiveResetToken] = useState<string>(
    resetToken || ''
  );

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Initial Operator setup state
  const [fullName, setFullName] = useState('');
  const [nip, setNip] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [previewResetUrl, setPreviewResetUrl] = useState<string | null>(null);

  // Reset password state
  const [validatingToken, setValidatingToken] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenUserLabel, setTokenUserLabel] = useState<string>('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNew, setShowResetNew] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetDoneMessage, setResetDoneMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backendUrlInput, setBackendUrlInput] = useState<string>(() =>
    getApiBaseUrl()
  );
  const [retryingBackend, setRetryingBackend] = useState(false);

  // Recovery panel state (Cloud / Export JSON)
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveringCloud, setRecoveringCloud] = useState(false);
  const [recoveringFile, setRecoveringFile] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveLogoSrc =
    resolveAssetUrl(school.logoUrl) || '/assets/aistudio/logo_1128ead8.png';

  useEffect(() => {
    setLogoError(false);
  }, [effectiveLogoSrc]);

  useEffect(() => {
    if (resetToken) {
      setActiveResetToken(resetToken);
      setMode('reset');
      setErrorMsg(null);
      setResetDoneMessage(null);
    }
  }, [resetToken]);

  useEffect(() => {
    if (mode !== 'reset') return;
    const tokenToCheck = activeResetToken.trim();
    if (!tokenToCheck) {
      setValidatingToken(false);
      setTokenValid(false);
      setErrorMsg('Tautan reset password tidak memiliki token yang valid.');
      return;
    }

    let cancelled = false;
    setValidatingToken(true);
    setErrorMsg(null);
    setTokenValid(false);

    validateResetToken(tokenToCheck)
      .then((res) => {
        if (cancelled) return;
        if (res.valid) {
          setTokenValid(true);
          setTokenUserLabel(
            res.fullName
              ? `${res.fullName}${res.username ? ` (${res.username})` : ''}`
              : res.username || ''
          );
        } else {
          setTokenValid(false);
          setErrorMsg(
            res.error || 'Tautan reset password tidak valid atau kedaluwarsa.'
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setTokenValid(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Tautan reset password tidak valid atau sudah kedaluwarsa.'
        );
      })
      .finally(() => {
        if (!cancelled) setValidatingToken(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, activeResetToken]);

  const schoolTitle = school.schoolName?.trim() || 'Nama Sekolah';
  const schoolSubtitle = [school.city?.trim(), school.department?.trim()]
    .filter(Boolean)
    .join(' · ');

  const goBackToLogin = () => {
    setMode('login');
    setErrorMsg(null);
    setForgotSuccess(null);
    setPreviewResetUrl(null);
    setResetDoneMessage(null);
    setResetNewPassword('');
    setResetConfirmPassword('');
    setActiveResetToken('');
    onClearResetToken?.();
  };

  const handleOpenPreviewResetUrl = (url: string) => {
    try {
      const parsed = new URL(url, window.location.origin);
      const extracted = parsed.searchParams.get('token') || '';
      if (extracted) {
        window.history.pushState(
          null,
          '',
          `/reset-password?token=${encodeURIComponent(extracted)}`
        );
        setActiveResetToken(extracted);
        setMode('reset');
        setErrorMsg(null);
        setResetDoneMessage(null);
      }
    } catch {
      // Ignore malformed preview URL
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg('Username atau email serta password wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginUser({
        identifier: identifier.trim(),
        password,
      });
      onAuthenticated(result.user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login gagal. Periksa kembali akun Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showBackendHelper =
    isBackendUnavailableMessage(errorMsg) ||
    isBackendUnavailableMessage(initialNotice);

  const handleSaveBackendUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetryingBackend(true);
    setErrorMsg(null);
    try {
      setCustomApiBaseUrl(backendUrlInput);
      await onRetryAuth?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke alamat server backend tersebut.'
      );
    } finally {
      setRetryingBackend(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (
      !fullName.trim() ||
      !username.trim() ||
      !setupPassword ||
      !confirmPassword
    ) {
      setErrorMsg(
        'Nama lengkap, username, password, dan konfirmasi password wajib diisi.'
      );
      return;
    }
    if (setupPassword !== confirmPassword) {
      setErrorMsg('Password dan konfirmasi password tidak sama.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await setupInitialOperator({
        fullName: fullName.trim(),
        nip: nip.trim(),
        username: username.trim(),
        email: email.trim(),
        password: setupPassword,
        confirmPassword,
      });
      onAuthenticated(result.user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal membuat akun Operator awal.'
      );
    } finally {
      setSubmitting(false);
    }
  };


  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setForgotSuccess(null);
    setPreviewResetUrl(null);

    const cleanedEmail = forgotEmail.trim();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestForgotPassword(cleanedEmail);
      setForgotSuccess(res.message);
      if (res.previewResetUrl) {
        setPreviewResetUrl(res.previewResetUrl);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses permintaan lupa password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!resetNewPassword || !resetConfirmPassword) {
      setErrorMsg('Password baru dan konfirmasi password wajib diisi.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setErrorMsg('Password baru dan konfirmasi password tidak sama.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await confirmPasswordReset({
        token: activeResetToken,
        newPassword: resetNewPassword,
        confirmPassword: resetConfirmPassword,
      });
      setResetDoneMessage(res.message);
      setTokenValid(false);
      setResetNewPassword('');
      setResetConfirmPassword('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formatBackupRestoreSummary = (res: RestoreBackupResponse): string => {
    const parts: string[] = [];
    if (res.settingsUpdated) parts.push('Identitas & kop sekolah');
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
    if ((res.finance || 0) > 0) parts.push(`${res.finance} transaksi keuangan`);
    if ((res.sarpras || 0) > 0) parts.push(`${res.sarpras} data sarpras/buku`);
    if ((res.schoolOps || 0) > 0) parts.push(`${res.schoolOps} arsip & piket`);
    return parts.length > 0
      ? `Pemulihan berhasil: ${parts.join(', ')}. Silakan login menggunakan akun sekolah Anda.`
      : 'Data backup berhasil diproses. Identitas dan akun sekolah yang ada tetap terjaga.';
  };

  const formatCloudSummary = (
    summary: CloudSyncSummary,
    googleEmail: string
  ): string => {
    const r = summary.restoredFromCloud;
    if (!r.hasData) {
      return `Terhubung dengan ${googleEmail || 'akun Google'}, namun belum ada data sekolah tersimpan di Cloud Firestore tersebut.`;
    }
    const parts: string[] = [];
    if (r.settingsUpdated) parts.push('Identitas & kop sekolah');
    if (r.accounts > 0) parts.push(`${r.accounts} akun`);
    if (r.students > 0) parts.push(`${r.students} siswa`);
    if (r.teachers > 0) parts.push(`${r.teachers} guru/tendik`);
    if (r.letters > 0) parts.push(`${r.letters} surat`);
    if (r.sppds > 0) parts.push(`${r.sppds} SPPD`);
    if (r.attendance > 0) parts.push(`${r.attendance} absensi`);
    if (r.agendas > 0) parts.push(`${r.agendas} agenda`);
    if (r.kgb > 0) parts.push(`${r.kgb} KGB`);
    if (r.dinasReports > 0) parts.push(`${r.dinasReports} laporan`);
    if (r.finance > 0) parts.push(`${r.finance} keuangan`);
    if (r.sarpras > 0) parts.push(`${r.sarpras} sarpras`);
    if (r.schoolOps > 0) parts.push(`${r.schoolOps} piket/arsip`);
    return parts.length > 0
      ? `Data Cloud (${googleEmail}) dipulihkan: ${parts.join(', ')}. Silakan login.`
      : `Terhubung ke Cloud (${googleEmail}). Seluruh data sekolah sudah sinkron.`;
  };

  const handleCloudRecovery = async () => {
    setRecoveringCloud(true);
    setRecoveryError(null);
    setRecoverySuccess(null);
    try {
      const { summary, googleEmail } = await restoreCloudSnapshotFromLogin();
      setRecoverySuccess(formatCloudSummary(summary, googleEmail));
      await onRetryAuth?.();
    } catch (err) {
      setRecoveryError(
        err instanceof Error
          ? err.message
          : 'Gagal memulihkan data dari Cloud Firestore.'
      );
    } finally {
      setRecoveringCloud(false);
    }
  };

  const handleBackupFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRecoveryError(null);
    setRecoverySuccess(null);

    const lowerName = file.name.toLowerCase();
    if (
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv')
    ) {
      setRecoveryError(
        'File Excel (.xlsx/.csv) diimpor setelah login melalui menu Siswa atau Data Guru. Untuk memulihkan seluruh database dari halaman Login, pilih file backup berformat .json hasil Export Data.'
      );
      return;
    }

    setRecoveringFile(true);
    try {
      const rawText = await file.text();
      const parsed = parseAndValidateBackupJson(rawText);
      const extraHeaders: Record<string, string> = {};
      if (!needsInitialSetup) {
        let user = auth.currentUser;
        if (!user || !user.emailVerified) {
          user = await signInWithGoogleForCloudSync();
        }
        if (!user || !user.emailVerified) {
          throw new Error(
            'Verifikasi Google diperlukan untuk memulihkan file dari halaman Login. Atau login sebagai Operator lalu pulihkan langsung di menu Pengaturan.'
          );
        }
        extraHeaders['X-Firebase-Id-Token'] = await user.getIdToken();
      }
      const res = await restoreBackupSnapshot(parsed.payload, extraHeaders);
      setRecoverySuccess(formatBackupRestoreSummary(res));
      await onRetryAuth?.();
    } catch (err) {
      const baseMsg =
        err instanceof Error
          ? err.message
          : 'Gagal memulihkan data dari file backup.';
      setRecoveryError(
        !needsInitialSetup && baseMsg.includes('Google')
          ? `${baseMsg} Alternatif: login terlebih dahulu dengan akun Operator Anda, lalu pulihkan file .json melalui menu Pengaturan.`
          : baseMsg
      );
    } finally {
      setRecoveringFile(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F4F7FC] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_12px_36px_rgba(23,50,92,0.08)] overflow-hidden">
          {/* Header Identitas Sekolah */}
          <div className="px-6 pt-7 pb-5 bg-gradient-to-b from-[#EDF4FF] to-white border-b border-slate-100 text-center">
            <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-2xl bg-white border border-slate-200/80 shadow-xs p-2 flex items-center justify-center">
              {!logoError ? (
                <img
                  src={effectiveLogoSrc}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Building2 className="w-9 h-9 text-[#17325C]" />
              )}
            </div>

            <h1 className="mt-3.5 text-lg sm:text-xl font-extrabold text-[#17325C] tracking-tight leading-snug">
              {schoolTitle}
            </h1>
            {schoolSubtitle && (
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                {schoolSubtitle}
              </p>
            )}
            <p className="mt-2 text-xs sm:text-sm font-bold uppercase tracking-wider text-blue-700">
              Sistem Administrasi Sekolah
            </p>
          </div>

          <div className="p-6 sm:p-7">
            {initialNotice && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs sm:text-sm text-amber-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{initialNotice}</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {showBackendHelper && (
              <form
                onSubmit={handleSaveBackendUrl}
                className="mb-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <Server className="w-4 h-4 text-[#1D63D8] shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700 leading-relaxed">
                    <p className="font-bold text-[#17325C]">
                      Hubungkan Alamat Server Backend
                    </p>
                    <p className="mt-0.5 text-slate-600">
                      Jika Anda membuka dari Netlify tanpa mengatur environment variable{' '}
                      <code className="font-mono text-[11px]">BACKEND_URL</code> /{' '}
                      <code className="font-mono text-[11px]">VITE_API_BASE_URL</code>,
                      masukkan URL server backend Node/Express aktif Anda di sini:
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={backendUrlInput}
                    onChange={(e) => setBackendUrlInput(e.target.value)}
                    placeholder="https://server-backend-anda.run.app"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="submit"
                    disabled={retryingBackend}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${retryingBackend ? 'animate-spin' : ''}`}
                    />
                    {retryingBackend ? 'Menghubungkan...' : 'Simpan & Hubungkan'}
                  </button>
                </div>
              </form>
            )}

            {needsInitialSetup ? (
              <form onSubmit={handleSetupSubmit} className="space-y-3.5" noValidate>

                <div className="flex items-start gap-2.5 rounded-xl bg-blue-50/80 border border-blue-200 px-3.5 py-3 text-xs text-slate-700">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
                  <div>
                    <p className="font-bold text-[#17325C]">
                      Pengaturan Administrator Awal (Operator)
                    </p>
                    <p className="mt-0.5 text-slate-600">
                      Buat akun Operator pertama untuk mengelola sekolah dan akun
                      guru.
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-fullname"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Lengkap Operator <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="setup-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masukkan nama lengkap Operator"
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="setup-nip"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      NIP (Opsional)
                    </label>
                    <input
                      id="setup-nip"
                      type="text"
                      value={nip}
                      onChange={(e) => setNip(e.target.value)}
                      placeholder="Masukkan NIP"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Username <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Minimal 4 karakter"
                      autoComplete="username"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email (Opsional)
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@sekolah.sch.id"
                    autoComplete="email"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showSetupPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Min. 8 karakter (huruf & angka)"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword((prev) => !prev)}
                      aria-label={
                        showSetupPassword
                          ? 'Sembunyikan password'
                          : 'Tampilkan password'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      {showSetupPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Konfirmasi Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="setup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Sembunyikan konfirmasi password'
                          : 'Tampilkan konfirmasi password'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting
                    ? 'Menyimpan Akun Operator...'
                    : 'Simpan & Masuk sebagai Operator'}
                </button>
              </form>
            ) : mode === 'forgot' ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#17325C]">
                    Lupa Password
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Masukkan alamat email akun Guru atau Operator Anda. Sistem
                    akan menyiapkan tautan reset password satu kali pakai yang
                    berlaku selama 30 menit.
                  </p>
                </div>

                {forgotSuccess && (
                  <div
                    role="status"
                    className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-xs sm:text-sm text-emerald-800 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="font-medium">{forgotSuccess}</span>
                    </div>

                    {previewResetUrl && (
                      <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          Mode pratinjau tanpa server email aktif — gunakan tautan
                          reset di bawah untuk melanjutkan:
                        </p>
                        <button
                          type="button"
                          onClick={() => handleOpenPreviewResetUrl(previewResetUrl)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Buka Halaman Reset Password
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="forgot-email"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Alamat Email Terdaftar
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="forgot-email"
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="nama@sekolah.sch.id"
                        autoComplete="email"
                        required
                        className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    {submitting
                      ? 'Mengirim Permintaan...'
                      : 'Kirim Tautan Reset Password'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={goBackToLogin}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1D63D8] py-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Kembali ke Halaman Login
                </button>
              </div>
            ) : mode === 'reset' ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#17325C]">
                    Atur Ulang Password
                  </h2>
                  {tokenUserLabel && tokenValid && (
                    <p className="mt-1 text-xs text-slate-600">
                      Akun: <strong>{tokenUserLabel}</strong>
                    </p>
                  )}
                </div>

                {validatingToken ? (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-5 text-center text-xs sm:text-sm text-slate-600">
                    Memvalidasi tautan reset password...
                  </div>
                ) : resetDoneMessage ? (
                  <div className="space-y-4">
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-xs sm:text-sm text-emerald-800 font-medium"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{resetDoneMessage}</span>
                    </div>
                    <button
                      type="button"
                      onClick={goBackToLogin}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-3 text-sm font-bold text-white shadow-xs cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      Masuk dengan Password Baru
                    </button>
                  </div>
                ) : tokenValid ? (
                  <form
                    onSubmit={handleResetConfirmSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Password Baru
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-new-password"
                          type={showResetNew ? 'text' : 'password'}
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="Min. 8 karakter (huruf & angka)"
                          autoComplete="new-password"
                          required
                          className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetNew((p) => !p)}
                          aria-label={
                            showResetNew
                              ? 'Sembunyikan password baru'
                              : 'Tampilkan password baru'
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {showResetNew ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Konfirmasi Password Baru
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reset-confirm-password"
                          type={showResetConfirm ? 'text' : 'password'}
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          placeholder="Ulangi password baru"
                          autoComplete="new-password"
                          required
                          className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetConfirm((p) => !p)}
                          aria-label={
                            showResetConfirm
                              ? 'Sembunyikan konfirmasi password'
                              : 'Tampilkan konfirmasi password'
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {showResetConfirm ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      {submitting
                        ? 'Menyimpan Password...'
                        : 'Simpan Password Baru'}
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg(null);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2.5 text-xs sm:text-sm font-bold text-white cursor-pointer"
                    >
                      Minta Tautan Reset Baru
                    </button>
                  </div>
                )}

                {!resetDoneMessage && (
                  <button
                    type="button"
                    onClick={goBackToLogin}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1D63D8] py-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Kembali ke Halaman Login
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Username atau Email
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Masukkan username atau email"
                      autoComplete="username"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg(null);
                        setForgotSuccess(null);
                        setPreviewResetUrl(null);
                      }}
                      className="text-xs font-semibold text-[#1D63D8] hover:text-[#1753B8] hover:underline cursor-pointer"
                    >
                      Lupa Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      autoComplete="current-password"
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? 'Sembunyikan password'
                          : 'Tampilkan password'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {submitting ? 'Memeriksa Akun...' : 'Login'}
                </button>

                <p className="text-center text-[11px] text-slate-500 pt-1">
                  Akun Guru hanya dibuat dan dikelola oleh Operator sekolah.
                </p>
              </form>
            )}

            {mode === 'login' && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryOpen((prev) => !prev);
                    setRecoveryError(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100/80 px-3.5 py-2.5 text-xs font-bold text-[#17325C] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-[#1D63D8]" />
                    Pulihkan Data Sekolah (Cloud / File Export)
                  </span>
                  {recoveryOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {recoveryOpen && (
                  <div className="mt-2.5 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3.5 space-y-3">
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Pulihkan identitas sekolah, akun guru, data siswa, guru,
                      surat, SPPD, keuangan, dan arsip dari Cloud Google atau file
                      backup <strong>.json</strong>. Jika sudah memiliki akun
                      Operator, Anda juga bisa login dulu lalu memulihkan file{' '}
                      <strong>.json</strong> langsung di menu{' '}
                      <strong>Pengaturan</strong>.
                    </p>

                    {recoveryError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 font-medium"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                        <span>{recoveryError}</span>
                      </div>
                    )}

                    {recoverySuccess && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-800 font-medium"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                        <span>{recoverySuccess}</span>
                      </div>
                    )}

                    <input
                      ref={backupFileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleBackupFileSelected}
                      className="hidden"
                    />

                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        disabled={recoveringCloud || recoveringFile}
                        onClick={handleCloudRecovery}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                      >
                        <Cloud
                          className={`w-4 h-4 ${recoveringCloud ? 'animate-pulse' : ''}`}
                        />
                        {recoveringCloud
                          ? 'Memulihkan dari Cloud...'
                          : 'Pulihkan dari Cloud (Google Firestore)'}
                      </button>

                      <button
                        type="button"
                        disabled={recoveringCloud || recoveringFile}
                        onClick={() => backupFileInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 px-3.5 py-2.5 text-xs font-bold text-[#17325C] transition-colors cursor-pointer"
                      >
                        <FileUp className="w-4 h-4 text-[#1D63D8]" />
                        {recoveringFile
                          ? 'Memproses File Backup...'
                          : 'Pulihkan dari File Export (.json)'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {needsInitialSetup &&
              cloudSync &&
              !cloudSync.connected &&
              cloudSync.reason === 'PERMISSION_DENIED' && (
                <div
                  role="status"
                  className="mt-3 flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Sinkronisasi otomatis server belum aktif di mode pratinjau.
                    Klik{' '}
                    <button
                      type="button"
                      onClick={() => setRecoveryOpen(true)}
                      className="font-bold underline hover:text-amber-950 cursor-pointer"
                    >
                      Pulihkan Data Sekolah
                    </button>{' '}
                    di atas untuk memuat data sebelumnya dari Cloud Google atau
                    file backup <strong>.json</strong>.
                  </span>
                </div>
              )}
          </div>
        </div>
      </div>
    </div>
  );
};
