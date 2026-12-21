import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AuthUser, PublicSchoolInfo } from '../types/auth';
import type {
  ParentGuardianInfo,
  StudentInputPayload,
  StudentRecord,
} from '../types/student';
import { changeOwnPassword, resolveAssetUrl } from '../lib/authApi';
import {
  fetchStudentPortalMe,
  updateStudentPortalMe,
  type StudentPortalMeResponse,
} from '../lib/studentApi';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { classifyNipdIssueClient } from '../types/nipdValidation';

interface StudentDashboardProps {
  user: AuthUser;
  school: PublicSchoolInfo;
  onPasswordChanged: (updatedUser: AuthUser) => void;
  onLogout: () => void;
  loggingOut?: boolean;
}

type SectionId =
  | 'identitas'
  | 'alamat'
  | 'ayah'
  | 'ibu'
  | 'wali'
  | 'akademik'
  | 'bantuan'
  | 'kesehatan'
  | 'kehadiran';

const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: 'identitas', label: 'Identitas' },
  { id: 'alamat', label: 'Alamat & Kontak' },
  { id: 'ayah', label: 'Data Ayah' },
  { id: 'ibu', label: 'Data Ibu' },
  { id: 'wali', label: 'Data Wali' },
  { id: 'akademik', label: 'Akademik' },
  { id: 'bantuan', label: 'KIP / PIP' },
  { id: 'kesehatan', label: 'Kesehatan' },
  { id: 'kehadiran', label: 'Kehadiran & Ekskul' },
];

const DEFAULT_SCHOOL_LOGO_URL = '/assets/aistudio/logo_1128ead8.png';

function createEmptyParent(): ParentGuardianInfo {
  return {
    nama: '',
    tahunLahir: '',
    jenjangPendidikan: '',
    pekerjaan: '',
    penghasilan: '',
    nik: '',
  };
}

function buildPayloadFromStudent(student: StudentRecord): StudentInputPayload {
  return {
    no: student.no || '',
    nama: student.nama || '',
    nipd: student.nipd || '',
    jk: student.jk || '',
    nisn: student.nisn || '',
    tempatLahir: student.tempatLahir || '',
    tanggalLahir: student.tanggalLahir || '',
    nik: student.nik || '',
    agama: student.agama || '',
    noRegistrasiAktaLahir: student.noRegistrasiAktaLahir || '',
    noKk: student.noKk || '',
    kebutuhanKhusus: student.kebutuhanKhusus || '',
    anakKeBerapa: student.anakKeBerapa || '',
    jmlSaudaraKandung: student.jmlSaudaraKandung || '',
    alamat: student.alamat || '',
    rt: student.rt || '',
    rw: student.rw || '',
    dusun: student.dusun || '',
    kelurahan: student.kelurahan || '',
    kecamatan: student.kecamatan || '',
    kodePos: student.kodePos || '',
    jenisTinggal: student.jenisTinggal || '',
    alatTransportasi: student.alatTransportasi || '',
    telepon: student.telepon || '',
    hp: student.hp || '',
    email: student.email || '',
    lintang: student.lintang || '',
    bujur: student.bujur || '',
    jarakRumahKeSekolahKm: student.jarakRumahKeSekolahKm || '',
    ayah: student.ayah ? { ...student.ayah } : createEmptyParent(),
    ibu: student.ibu ? { ...student.ibu } : createEmptyParent(),
    wali: student.wali ? { ...student.wali } : createEmptyParent(),
    rombelSaatIni: student.rombelSaatIni || '',
    sekolahAsal: student.sekolahAsal || '',
    skhun: student.skhun || '',
    noPesertaUjianNasional: student.noPesertaUjianNasional || '',
    noSeriIjazah: student.noSeriIjazah || '',
    penerimaKps: student.penerimaKps || '',
    noKps: student.noKps || '',
    penerimaKip: student.penerimaKip || '',
    nomorKip: student.nomorKip || '',
    namaDiKip: student.namaDiKip || '',
    nomorKks: student.nomorKks || '',
    bank: student.bank || '',
    nomorRekeningBank: student.nomorRekeningBank || '',
    rekeningAtasNama: student.rekeningAtasNama || '',
    layakPip: student.layakPip || '',
    alasanLayakPip: student.alasanLayakPip || '',
    beratBadan: student.beratBadan || '',
    tinggiBadan: student.tinggiBadan || '',
    lingkarKepala: student.lingkarKepala || '',
  };
}

function formatDateId(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return iso || '-';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

const ViewCell: React.FC<{
  label: string;
  value?: string;
  mono?: boolean;
  fullWidth?: boolean;
  locked?: boolean;
}> = ({ label, value, mono = false, fullWidth = false, locked = false }) => (
  <div
    className={`rounded-xl bg-slate-50 border border-slate-100 p-3 ${
      fullWidth ? 'sm:col-span-2 lg:col-span-3' : ''
    }`}
  >
    <div className="flex items-center justify-between gap-1.5">
      <span className="text-[11px] font-semibold text-slate-500 block">{label}</span>
      {locked && (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
          <Lock className="w-2.5 h-2.5" />
          Dikunci
        </span>
      )}
    </div>
    <span
      className={`mt-0.5 block text-xs sm:text-sm font-semibold text-slate-900 break-words ${
        mono ? 'font-mono' : ''
      }`}
    >
      {value?.trim() || '—'}
    </span>
  </div>
);

const EditField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  readOnly?: boolean;
  helperText?: string;
  fullWidth?: boolean;
}> = ({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  required = false,
  readOnly = false,
  helperText,
  fullWidth = false,
}) => (
  <div className={fullWidth ? 'sm:col-span-2' : ''}>
    <label className="block text-xs font-semibold text-slate-700 mb-1">
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => {
        if (!readOnly) onChange(e.target.value);
      }}
      placeholder={placeholder}
      required={required}
      readOnly={readOnly}
      className={`w-full rounded-xl border px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none ${
        readOnly
          ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
          : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20'
      }`}
    />
    {helperText && (
      <p className="mt-1 text-[11px] text-slate-500">{helperText}</p>
    )}
  </div>
);

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  school,
  onPasswordChanged,
  onLogout,
  loggingOut = false,
}) => {
  const [data, setData] = useState<StudentPortalMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<SectionId>('identitas');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<StudentInputPayload | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const loadPortal = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetchStudentPortalMe();
      setData(res);
      if (!editing) {
        setForm(buildPayloadFromStudent(res.student));
      }
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat data siswa.'
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [editing]);

  useEffect(() => {
    void loadPortal(false);
    return subscribeAppDataUpdated(
      () => {
        if (!editing) {
          void loadPortal(true);
        }
      },
      { intervalMs: 30_000 }
    );
  }, [loadPortal, editing]);

  const setField = <K extends keyof StudentInputPayload>(
    key: K,
    val: StudentInputPayload[K]
  ) => {
    setForm((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const setParentField = (
    group: 'ayah' | 'ibu' | 'wali',
    key: keyof ParentGuardianInfo,
    val: string
  ) => {
    setForm((prev) =>
      prev
        ? {
            ...prev,
            [group]: {
              ...prev[group],
              [key]: val,
            },
          }
        : prev
    );
  };

  const handleStartEdit = () => {
    if (!data?.student) return;
    setForm(buildPayloadFromStudent(data.student));
    if (activeSection === 'kehadiran') {
      setActiveSection('identitas');
    }
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    if (data?.student) {
      setForm(buildPayloadFromStudent(data.student));
    }
    setSaveErrorMsg(null);
    setEditing(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    if (!form.nama.trim()) {
      setSaveErrorMsg('Nama lengkap wajib diisi.');
      setActiveSection('identitas');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateStudentPortalMe(form);
      setData((prev) => (prev ? { ...prev, student: res.student } : prev));
      setForm(buildPayloadFromStudent(res.student));
      setEditing(false);
      if (res.student.nama !== user.fullName) {
        onPasswordChanged({ ...user, fullName: res.student.nama });
      }
      setSaveSuccessMsg(
        res.changedFields.length > 0
          ? `Data pribadi Anda berhasil diperbarui dan tersimpan ke database (${res.changedFields.join(', ')}).`
          : 'Data pribadi Anda tersimpan di database.'
      );
    } catch (err) {
      setSaveErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan pembaruan data siswa.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    setPassError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPassError('Lengkapi seluruh kolom password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('Konfirmasi password baru tidak sama.');
      return;
    }

    setChangingPass(true);
    try {
      const res = await changeOwnPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassMsg('Password akun siswa berhasil diperbarui.');
      onPasswordChanged(res.user);
    } catch (err) {
      setPassError(
        err instanceof Error ? err.message : 'Gagal memperbarui password.'
      );
    } finally {
      setChangingPass(false);
    }
  };

  const logoSrc = resolveAssetUrl(school.logoUrl) || DEFAULT_SCHOOL_LOGO_URL;
  const student = data?.student;

  const handleDownloadBiodata = () => {
    if (!student) return;
    const safeName = (student.nama || 'siswa')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    downloadWorkbookXlsx({
      filename: `biodata-${safeName || 'siswa'}.xlsx`,
      sheets: [
        {
          name: 'Identitas & Alamat',
          title: `BIODATA PRIBADI PESERTA DIDIK - ${student.nama}`,
          subtitle: `${data?.schoolName || school.schoolName || 'Sekolah'} · TA ${data?.academicYear || '-'} · Kelas ${student.rombelSaatIni || '-'}`,
          headers: ['Bidang Data', 'Keterangan / Nilai'],
          rows: [
            ['Nama Lengkap', student.nama || '-'],
            ['NIPD (Permanen)', student.nipd || '-'],
            ['NISN', student.nisn || '-'],
            ['Kelas / Rombel Saat Ini', student.rombelSaatIni || '-'],
            ['Jenis Kelamin', student.jk || '-'],
            ['Tempat Lahir', student.tempatLahir || '-'],
            ['Tanggal Lahir', formatDateId(student.tanggalLahir)],
            ['NIK', student.nik || '-'],
            ['No. KK', student.noKk || '-'],
            ['No. Registrasi Akta Lahir', student.noRegistrasiAktaLahir || '-'],
            ['Agama', student.agama || '-'],
            ['Kebutuhan Khusus', student.kebutuhanKhusus || '-'],
            ['Anak Ke-berapa', student.anakKeBerapa || '-'],
            ['Jumlah Saudara Kandung', student.jmlSaudaraKandung || '-'],
            ['Alamat', student.alamat || '-'],
            ['RT / RW', `${student.rt || '-'} / ${student.rw || '-'}`],
            ['Dusun', student.dusun || '-'],
            ['Kelurahan', student.kelurahan || '-'],
            ['Kecamatan', student.kecamatan || '-'],
            ['Kode Pos', student.kodePos || '-'],
            ['Jenis Tinggal', student.jenisTinggal || '-'],
            ['Alat Transportasi', student.alatTransportasi || '-'],
            ['Telepon', student.telepon || '-'],
            ['No. HP', student.hp || '-'],
            ['E-Mail', student.email || '-'],
            ['Jarak ke Sekolah (KM)', student.jarakRumahKeSekolahKm || '-'],
            ['Berat Badan (kg)', student.beratBadan || '-'],
            ['Tinggi Badan (cm)', student.tinggiBadan || '-'],
            ['Lingkar Kepala (cm)', student.lingkarKepala || '-'],
          ],
        },
        {
          name: 'Orang Tua & Wali',
          title: `DATA ORANG TUA / WALI - ${student.nama}`,
          headers: ['Hubungan', 'Nama', 'Tahun Lahir', 'Pendidikan', 'Pekerjaan', 'Penghasilan', 'NIK'],
          rows: [
            ['Ayah', student.ayah?.nama || '-', student.ayah?.tahunLahir || '-', student.ayah?.jenjangPendidikan || '-', student.ayah?.pekerjaan || '-', student.ayah?.penghasilan || '-', student.ayah?.nik || '-'],
            ['Ibu', student.ibu?.nama || '-', student.ibu?.tahunLahir || '-', student.ibu?.jenjangPendidikan || '-', student.ibu?.pekerjaan || '-', student.ibu?.penghasilan || '-', student.ibu?.nik || '-'],
            ['Wali', student.wali?.nama || '-', student.wali?.tahunLahir || '-', student.wali?.jenjangPendidikan || '-', student.wali?.pekerjaan || '-', student.wali?.penghasilan || '-', student.wali?.nik || '-'],
          ],
        },
        {
          name: 'Akademik & Bantuan',
          title: `DATA AKADEMIK & BANTUAN - ${student.nama}`,
          headers: ['Bidang Data', 'Keterangan / Nilai'],
          rows: [
            ['No. Urut Dapodik', student.no || '-'],
            ['Sekolah Asal', student.sekolahAsal || '-'],
            ['SKHUN', student.skhun || '-'],
            ['No. Peserta Ujian Nasional', student.noPesertaUjianNasional || '-'],
            ['No. Seri Ijazah', student.noSeriIjazah || '-'],
            ['Penerima KPS', student.penerimaKps || '-'],
            ['No. KPS', student.noKps || '-'],
            ['Penerima KIP', student.penerimaKip || '-'],
            ['Nomor KIP', student.nomorKip || '-'],
            ['Nama di KIP', student.namaDiKip || '-'],
            ['Nomor KKS', student.nomorKks || '-'],
            ['Bank', student.bank || '-'],
            ['Nomor Rekening Bank', student.nomorRekeningBank || '-'],
            ['Rekening Atas Nama', student.rekeningAtasNama || '-'],
            ['Layak PIP', student.layakPip || '-'],
            ['Alasan Layak PIP', student.alasanLayakPip || '-'],
          ],
        },
      ],
    });
    setSaveSuccessMsg('Biodata pribadi Anda berhasil diunduh (.xlsx).');
  };

  const handleShareWhatsApp = () => {
    if (!student) return;
    const ttl = [student.tempatLahir, formatDateId(student.tanggalLahir)]
      .filter((x) => x && x !== '-')
      .join(', ');
    const message = formatWhatsAppReport({
      title: 'BIODATA PRIBADI PESERTA DIDIK',
      schoolName: data?.schoolName || school.schoolName || '',
      subtitle: `${student.nama} · Kelas ${student.rombelSaatIni || '-'}`,
      lines: [
        `Nama Lengkap: ${student.nama}`,
        `NIPD: ${student.nipd || '-'}`,
        `NISN: ${student.nisn || '-'}`,
        `Kelas / Rombel: ${student.rombelSaatIni || '-'}`,
        `Jenis Kelamin: ${student.jk === 'L' ? 'Laki-laki' : student.jk === 'P' ? 'Perempuan' : student.jk || '-'}`,
        `Tempat, Tgl Lahir: ${ttl || '-'}`,
        `Alamat: ${student.alamat || '-'}${student.kelurahan ? `, ${student.kelurahan}` : ''}${student.kecamatan ? `, ${student.kecamatan}` : ''}`,
        `No. HP / Telepon: ${student.hp || student.telepon || '-'}`,
        `Nama Ayah: ${student.ayah?.nama || '-'}`,
        `Nama Ibu: ${student.ibu?.nama || '-'}`,
      ],
      footer: 'Portal Data Pribadi Siswa',
    });
    setSharePayload({
      title: 'Bagikan Biodata Pribadi ke WhatsApp',
      subtitle: student.nama,
      message,
      downloadFilename: `biodata-${(student.nama || 'siswa').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    });
  };

  return (
    <div className="min-h-dvh app-ambient-bg text-slate-900">
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Header Portal Data Pribadi Siswa */}
        <header className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] px-4 py-4 sm:px-6 sm:py-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={logoSrc}
              alt="Logo Sekolah"
              className="w-12 h-12 rounded-xl border border-[#D4DCD0] bg-white p-1 object-contain shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6347]/10 border border-[#1F6347]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#1F6347] mb-1">
                <GraduationCap className="w-3.5 h-3.5" />
                Portal Data Pribadi Siswa
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#1B3429] tracking-tight truncate">
                {student?.nama || user.fullName}
              </h1>
              <p className="text-xs text-[#52635A] truncate">
                {data?.schoolName || school.schoolName || 'Sekolah'}
                {data?.academicYear ? ` • TA ${data.academicYear}` : ''}
                {student?.rombelSaatIni ? ` • Kelas ${student.rombelSaatIni}` : ''}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-auto grid grid-cols-2 sm:grid-cols-4 gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              disabled={loading || !student}
              onClick={handleDownloadBiodata}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] disabled:opacity-50 px-2.5 text-xs font-bold text-[#1B3429] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0 text-[#1F6347]" />
              <span>Unduh</span>
            </button>
            <button
              type="button"
              disabled={loading || !student}
              onClick={handleShareWhatsApp}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1F6347] hover:bg-[#184E38] disabled:opacity-50 px-2.5 text-xs font-bold text-white shadow-xs cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Kirim WA</span>
            </button>
            <button
              type="button"
              disabled={loading || savingProfile}
              onClick={() => void loadPortal(false)}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] px-2.5 text-xs font-bold text-[#1B3429] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={onLogout}
              className="w-full sm:w-28 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 text-xs font-bold text-rose-700 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{loggingOut ? 'Keluar...' : 'Keluar'}</span>
            </button>
          </div>
        </header>

        {/* Penegasan Isolasi Data Pribadi */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/85 px-4 py-2.5 text-xs text-[#17325C] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#1D63D8] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Halaman ini hanya menampilkan <strong>data pribadi milik Anda sendiri</strong>.
            Anda dapat memeriksa dan memperbarui biodata Anda lalu menyimpannya ke database
            sekolah. Kolom resmi sekolah (<strong>NIPD</strong>, <strong>NISN</strong>, dan{' '}
            <strong>Kelas</strong>) dikunci oleh Operator.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-700 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {saveSuccessMsg && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-800 font-medium"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{saveSuccessMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveSuccessMsg(null)}
              className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
              aria-label="Tutup pesan sukses"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {saveErrorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-700 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{saveErrorMsg}</span>
          </div>
        )}

        {loading && !data ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
            Memuat data pribadi Anda...
          </div>
        ) : data && student && form ? (
          <section className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
            {/* Header Biodata & Tombol Edit */}
            <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#1D63D8]" />
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                    Biodata Peserta Didik Saya
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    NIPD: <span className="font-mono font-bold">{student.nipd || '-'}</span> •
                    NISN: <span className="font-mono font-bold">{student.nisn || '-'}</span> •
                    Kelas: <strong>{student.rombelSaatIni || '-'}</strong>
                  </p>
                </div>
              </div>

              {!editing ? (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3.5 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Perbarui Data Saya
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={handleCancelEdit}
                    className="min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    form="student-self-update-form"
                    disabled={savingProfile}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingProfile ? 'Menyimpan...' : 'Simpan ke Database'}
                  </button>
                </div>
              )}
            </div>

            {/* Tab 8 Kategori Data Pribadi */}
            <div className="px-4 sm:px-5 py-2.5 border-b border-[#D4DCD0] bg-[#FAFBF8] overflow-x-auto no-scrollbar">
              <div role="tablist" aria-label="Kategori Data Siswa" className="flex items-center gap-1.5 min-w-max">
                {SECTIONS.filter((sec) => !(editing && sec.id === 'kehadiran')).map((sec) => {
                  const active = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveSection(sec.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1F6347] text-white shadow-xs'
                          : 'bg-[#F3F5EF] text-[#52635A] hover:bg-white hover:text-[#1B3429]'
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Konten View / Edit */}
            <form
              id="student-self-update-form"
              onSubmit={handleSaveProfile}
              className="p-4 sm:p-5 space-y-4"
            >
              {!editing ? (
                <>
                  {activeSection === 'identitas' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ViewCell label="Nama Lengkap" value={student.nama} />
                      {(() => {
                        const nipdIssue = classifyNipdIssueClient(student.nipd || '');
                        const needsOperator =
                          nipdIssue.isEmpty ||
                          nipdIssue.isInvalidYearPrefix ||
                          nipdIssue.isInvalidFormat;
                        return (
                          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500 block">
                                NIPD (Permanen)
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
                                <Lock className="w-2.5 h-2.5" />
                                Dikunci
                              </span>
                            </div>
                            <span className="mt-0.5 block text-xs sm:text-sm font-semibold text-slate-900 break-words font-mono">
                              {student.nipd?.trim() || '—'}
                            </span>
                            {needsOperator && (
                              <span className="mt-1 inline-block text-[10px] font-bold text-amber-700">
                                {nipdIssue.isEmpty
                                  ? 'Belum diterbitkan — hubungi Operator sekolah'
                                  : 'Format perlu penertiban Operator sekolah'}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      <ViewCell label="NISN" value={student.nisn} mono locked />
                      <ViewCell
                        label="Jenis Kelamin"
                        value={
                          student.jk === 'L'
                            ? 'Laki-laki'
                            : student.jk === 'P'
                              ? 'Perempuan'
                              : student.jk
                        }
                      />
                      <ViewCell label="Tempat Lahir" value={student.tempatLahir} />
                      <ViewCell
                        label="Tanggal Lahir"
                        value={formatDateId(student.tanggalLahir)}
                        mono
                      />
                      <ViewCell label="NIK" value={student.nik} mono />
                      <ViewCell label="No. KK" value={student.noKk} mono />
                      <ViewCell
                        label="No. Reg. Akta Lahir"
                        value={student.noRegistrasiAktaLahir}
                        mono
                      />
                      <ViewCell label="Agama" value={student.agama} />
                      <ViewCell
                        label="Kebutuhan Khusus"
                        value={student.kebutuhanKhusus}
                      />
                      <ViewCell label="Anak Ke-berapa" value={student.anakKeBerapa} />
                      <ViewCell
                        label="Jumlah Saudara Kandung"
                        value={student.jmlSaudaraKandung}
                      />
                    </div>
                  )}

                  {activeSection === 'alamat' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ViewCell label="Alamat" value={student.alamat} fullWidth />
                      <ViewCell label="RT" value={student.rt} mono />
                      <ViewCell label="RW" value={student.rw} mono />
                      <ViewCell label="Dusun" value={student.dusun} />
                      <ViewCell label="Kelurahan" value={student.kelurahan} />
                      <ViewCell label="Kecamatan" value={student.kecamatan} />
                      <ViewCell label="Kode Pos" value={student.kodePos} mono />
                      <ViewCell label="Jenis Tinggal" value={student.jenisTinggal} />
                      <ViewCell
                        label="Alat Transportasi"
                        value={student.alatTransportasi}
                      />
                      <ViewCell label="Telepon" value={student.telepon} mono />
                      <ViewCell label="No. HP" value={student.hp} mono />
                      <ViewCell label="E-Mail" value={student.email} />
                      <ViewCell
                        label="Jarak ke Sekolah (KM)"
                        value={student.jarakRumahKeSekolahKm}
                      />
                      <ViewCell label="Lintang" value={student.lintang} mono />
                      <ViewCell label="Bujur" value={student.bujur} mono />
                    </div>
                  )}

                  {(activeSection === 'ayah' ||
                    activeSection === 'ibu' ||
                    activeSection === 'wali') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ViewCell
                        label={`Nama ${
                          activeSection === 'ayah'
                            ? 'Ayah'
                            : activeSection === 'ibu'
                              ? 'Ibu'
                              : 'Wali'
                        }`}
                        value={student[activeSection]?.nama}
                      />
                      <ViewCell
                        label="Tahun Lahir"
                        value={student[activeSection]?.tahunLahir}
                        mono
                      />
                      <ViewCell
                        label="Jenjang Pendidikan"
                        value={student[activeSection]?.jenjangPendidikan}
                      />
                      <ViewCell
                        label="Pekerjaan"
                        value={student[activeSection]?.pekerjaan}
                      />
                      <ViewCell
                        label="Penghasilan"
                        value={student[activeSection]?.penghasilan}
                      />
                      <ViewCell
                        label="NIK"
                        value={student[activeSection]?.nik}
                        mono
                      />
                    </div>
                  )}

                  {activeSection === 'akademik' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ViewCell
                        label="Kelas / Rombel Saat Ini"
                        value={student.rombelSaatIni}
                        locked
                      />
                      <ViewCell label="Sekolah Asal" value={student.sekolahAsal} />
                      <ViewCell label="SKHUN" value={student.skhun} mono />
                      <ViewCell
                        label="No. Peserta UN"
                        value={student.noPesertaUjianNasional}
                        mono
                      />
                      <ViewCell
                        label="No. Seri Ijazah"
                        value={student.noSeriIjazah}
                        mono
                      />
                      <ViewCell
                        label="No. Urut Dapodik"
                        value={student.no}
                        mono
                        locked
                      />
                    </div>
                  )}

                  {activeSection === 'bantuan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ViewCell label="Penerima KPS" value={student.penerimaKps} />
                      <ViewCell label="No. KPS" value={student.noKps} mono />
                      <ViewCell label="Penerima KIP" value={student.penerimaKip} />
                      <ViewCell label="Nomor KIP" value={student.nomorKip} mono />
                      <ViewCell label="Nama di KIP" value={student.namaDiKip} />
                      <ViewCell label="Nomor KKS" value={student.nomorKks} mono />
                      <ViewCell label="Bank" value={student.bank} />
                      <ViewCell
                        label="No. Rekening Bank"
                        value={student.nomorRekeningBank}
                        mono
                      />
                      <ViewCell
                        label="Rekening Atas Nama"
                        value={student.rekeningAtasNama}
                      />
                      <ViewCell label="Layak PIP" value={student.layakPip} />
                      <ViewCell
                        label="Alasan Layak PIP"
                        value={student.alasanLayakPip}
                      />
                    </div>
                  )}

                  {activeSection === 'kesehatan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <ViewCell label="Berat Badan (kg)" value={student.beratBadan} />
                      <ViewCell label="Tinggi Badan (cm)" value={student.tinggiBadan} />
                      <ViewCell
                        label="Lingkar Kepala (cm)"
                        value={student.lingkarKepala}
                      />
                    </div>
                  )}

                  {activeSection === 'kehadiran' && (
                    <div className="space-y-4">
                      {data.attendanceSummary ? (
                        <>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                              <span className="text-[11px] font-bold text-emerald-700 block">
                                Hadir (H)
                              </span>
                              <span className="text-lg font-extrabold text-emerald-900 tabular-nums">
                                {data.attendanceSummary.totals.H}
                              </span>
                            </div>
                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                              <span className="text-[11px] font-bold text-amber-800 block">
                                Sakit (S)
                              </span>
                              <span className="text-lg font-extrabold text-amber-950 tabular-nums">
                                {data.attendanceSummary.totals.S}
                              </span>
                            </div>
                            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                              <span className="text-[11px] font-bold text-blue-800 block">
                                Izin (I)
                              </span>
                              <span className="text-lg font-extrabold text-blue-950 tabular-nums">
                                {data.attendanceSummary.totals.I}
                              </span>
                            </div>
                            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                              <span className="text-[11px] font-bold text-rose-700 block">
                                Alpa (A)
                              </span>
                              <span className="text-lg font-extrabold text-rose-900 tabular-nums">
                                {data.attendanceSummary.totals.A}
                              </span>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                              <span className="text-[11px] font-bold text-slate-600 block">
                                % Kehadiran
                              </span>
                              <span className="text-lg font-extrabold text-[#17325C] tabular-nums">
                                {data.attendanceSummary.totals.percentage}%
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-extrabold text-[#17325C]">
                              Ekstrakurikuler Yang Diikuti ({data.attendanceSummary.extracurriculars.length})
                            </div>
                            {data.attendanceSummary.extracurriculars.length === 0 ? (
                              <p className="p-3.5 text-xs text-slate-500">
                                Anda belum terdaftar pada kegiatan ekstrakurikuler.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100">
                                {data.attendanceSummary.extracurriculars.map((ex) => (
                                  <div
                                    key={ex.id}
                                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-bold text-slate-900 block">
                                        {ex.name}
                                      </span>
                                      <span className="text-[11px] text-slate-500">
                                        Pembina: {ex.pembinaName || '-'}
                                        {ex.schedule ? ` · ${ex.schedule}` : ''}
                                      </span>
                                    </div>
                                    <span className="font-bold text-[#17325C] tabular-nums text-[11px]">
                                      H:{ex.H} · S:{ex.S} · I:{ex.I} · A:{ex.A} ({ex.percentage}%)
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Data kehadiran belum tersedia.
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {activeSection === 'identitas' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <EditField
                        label="Nama Lengkap"
                        value={form.nama}
                        onChange={(v) => setField('nama', v)}
                        required
                        fullWidth
                      />
                      <EditField
                        label="NIPD (Permanen)"
                        value={form.nipd}
                        onChange={() => {}}
                        readOnly
                        helperText="Dikunci oleh Operator sekolah."
                      />
                      <EditField
                        label="NISN"
                        value={form.nisn}
                        onChange={() => {}}
                        readOnly
                        helperText="Dikunci oleh Operator sekolah."
                      />
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Jenis Kelamin
                        </label>
                        <select
                          value={form.jk}
                          onChange={(e) => setField('jk', e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        >
                          <option value="">Pilih Jenis Kelamin</option>
                          <option value="L">L (Laki-laki)</option>
                          <option value="P">P (Perempuan)</option>
                        </select>
                      </div>
                      <EditField
                        label="Agama"
                        value={form.agama}
                        onChange={(v) => setField('agama', v)}
                      />
                      <EditField
                        label="Tempat Lahir"
                        value={form.tempatLahir}
                        onChange={(v) => setField('tempatLahir', v)}
                      />
                      <EditField
                        label="Tanggal Lahir"
                        type="date"
                        value={
                          /^\d{4}-\d{2}-\d{2}$/.test(form.tanggalLahir)
                            ? form.tanggalLahir
                            : ''
                        }
                        onChange={(v) => setField('tanggalLahir', v)}
                      />
                      <EditField
                        label="NIK"
                        value={form.nik}
                        onChange={(v) => setField('nik', v)}
                      />
                      <EditField
                        label="No. KK"
                        value={form.noKk}
                        onChange={(v) => setField('noKk', v)}
                      />
                      <EditField
                        label="No. Registrasi Akta Lahir"
                        value={form.noRegistrasiAktaLahir}
                        onChange={(v) => setField('noRegistrasiAktaLahir', v)}
                      />
                      <EditField
                        label="Kebutuhan Khusus"
                        value={form.kebutuhanKhusus}
                        onChange={(v) => setField('kebutuhanKhusus', v)}
                      />
                      <EditField
                        label="Anak Ke-berapa"
                        value={form.anakKeBerapa}
                        onChange={(v) => setField('anakKeBerapa', v)}
                      />
                      <EditField
                        label="Jumlah Saudara Kandung"
                        value={form.jmlSaudaraKandung}
                        onChange={(v) => setField('jmlSaudaraKandung', v)}
                      />
                    </div>
                  )}

                  {activeSection === 'alamat' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <EditField
                        label="Alamat"
                        value={form.alamat}
                        onChange={(v) => setField('alamat', v)}
                        fullWidth
                      />
                      <EditField
                        label="RT"
                        value={form.rt}
                        onChange={(v) => setField('rt', v)}
                      />
                      <EditField
                        label="RW"
                        value={form.rw}
                        onChange={(v) => setField('rw', v)}
                      />
                      <EditField
                        label="Dusun"
                        value={form.dusun}
                        onChange={(v) => setField('dusun', v)}
                      />
                      <EditField
                        label="Kelurahan"
                        value={form.kelurahan}
                        onChange={(v) => setField('kelurahan', v)}
                      />
                      <EditField
                        label="Kecamatan"
                        value={form.kecamatan}
                        onChange={(v) => setField('kecamatan', v)}
                      />
                      <EditField
                        label="Kode Pos"
                        value={form.kodePos}
                        onChange={(v) => setField('kodePos', v)}
                      />
                      <EditField
                        label="Jenis Tinggal"
                        value={form.jenisTinggal}
                        onChange={(v) => setField('jenisTinggal', v)}
                      />
                      <EditField
                        label="Alat Transportasi"
                        value={form.alatTransportasi}
                        onChange={(v) => setField('alatTransportasi', v)}
                      />
                      <EditField
                        label="Telepon"
                        value={form.telepon}
                        onChange={(v) => setField('telepon', v)}
                      />
                      <EditField
                        label="No. HP"
                        value={form.hp}
                        onChange={(v) => setField('hp', v)}
                      />
                      <EditField
                        label="E-Mail"
                        value={form.email}
                        onChange={(v) => setField('email', v)}
                      />
                      <EditField
                        label="Jarak ke Sekolah (KM)"
                        value={form.jarakRumahKeSekolahKm}
                        onChange={(v) => setField('jarakRumahKeSekolahKm', v)}
                      />
                      <EditField
                        label="Lintang"
                        value={form.lintang}
                        onChange={(v) => setField('lintang', v)}
                      />
                      <EditField
                        label="Bujur"
                        value={form.bujur}
                        onChange={(v) => setField('bujur', v)}
                      />
                    </div>
                  )}

                  {(activeSection === 'ayah' ||
                    activeSection === 'ibu' ||
                    activeSection === 'wali') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <EditField
                        label={`Nama ${
                          activeSection === 'ayah'
                            ? 'Ayah'
                            : activeSection === 'ibu'
                              ? 'Ibu'
                              : 'Wali'
                        }`}
                        value={form[activeSection].nama}
                        onChange={(v) => setParentField(activeSection, 'nama', v)}
                        fullWidth
                      />
                      <EditField
                        label="Tahun Lahir"
                        value={form[activeSection].tahunLahir}
                        onChange={(v) =>
                          setParentField(activeSection, 'tahunLahir', v)
                        }
                      />
                      <EditField
                        label="Jenjang Pendidikan"
                        value={form[activeSection].jenjangPendidikan}
                        onChange={(v) =>
                          setParentField(activeSection, 'jenjangPendidikan', v)
                        }
                      />
                      <EditField
                        label="Pekerjaan"
                        value={form[activeSection].pekerjaan}
                        onChange={(v) =>
                          setParentField(activeSection, 'pekerjaan', v)
                        }
                      />
                      <EditField
                        label="Penghasilan"
                        value={form[activeSection].penghasilan}
                        onChange={(v) =>
                          setParentField(activeSection, 'penghasilan', v)
                        }
                      />
                      <EditField
                        label="NIK"
                        value={form[activeSection].nik}
                        onChange={(v) => setParentField(activeSection, 'nik', v)}
                        fullWidth
                      />
                    </div>
                  )}

                  {activeSection === 'akademik' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <EditField
                        label="Kelas / Rombel Saat Ini"
                        value={form.rombelSaatIni}
                        onChange={() => {}}
                        readOnly
                        helperText="Dikunci oleh Operator sekolah."
                      />
                      <EditField
                        label="Sekolah Asal"
                        value={form.sekolahAsal}
                        onChange={(v) => setField('sekolahAsal', v)}
                      />
                      <EditField
                        label="SKHUN"
                        value={form.skhun}
                        onChange={(v) => setField('skhun', v)}
                      />
                      <EditField
                        label="No. Peserta Ujian Nasional"
                        value={form.noPesertaUjianNasional}
                        onChange={(v) => setField('noPesertaUjianNasional', v)}
                      />
                      <EditField
                        label="No. Seri Ijazah"
                        value={form.noSeriIjazah}
                        onChange={(v) => setField('noSeriIjazah', v)}
                      />
                      <EditField
                        label="No. Urut Dapodik"
                        value={form.no}
                        onChange={() => {}}
                        readOnly
                        helperText="Dikunci oleh Operator sekolah."
                      />
                    </div>
                  )}

                  {activeSection === 'bantuan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <EditField
                        label="Penerima KPS"
                        value={form.penerimaKps}
                        onChange={(v) => setField('penerimaKps', v)}
                      />
                      <EditField
                        label="No. KPS"
                        value={form.noKps}
                        onChange={(v) => setField('noKps', v)}
                      />
                      <EditField
                        label="Penerima KIP"
                        value={form.penerimaKip}
                        onChange={(v) => setField('penerimaKip', v)}
                      />
                      <EditField
                        label="Nomor KIP"
                        value={form.nomorKip}
                        onChange={(v) => setField('nomorKip', v)}
                      />
                      <EditField
                        label="Nama di KIP"
                        value={form.namaDiKip}
                        onChange={(v) => setField('namaDiKip', v)}
                      />
                      <EditField
                        label="Nomor KKS"
                        value={form.nomorKks}
                        onChange={(v) => setField('nomorKks', v)}
                      />
                      <EditField
                        label="Bank"
                        value={form.bank}
                        onChange={(v) => setField('bank', v)}
                      />
                      <EditField
                        label="Nomor Rekening Bank"
                        value={form.nomorRekeningBank}
                        onChange={(v) => setField('nomorRekeningBank', v)}
                      />
                      <EditField
                        label="Rekening Atas Nama"
                        value={form.rekeningAtasNama}
                        onChange={(v) => setField('rekeningAtasNama', v)}
                      />
                      <EditField
                        label="Layak PIP"
                        value={form.layakPip}
                        onChange={(v) => setField('layakPip', v)}
                      />
                      <EditField
                        label="Alasan Layak PIP"
                        value={form.alasanLayakPip}
                        onChange={(v) => setField('alasanLayakPip', v)}
                        fullWidth
                      />
                    </div>
                  )}

                  {activeSection === 'kesehatan' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <EditField
                        label="Berat Badan (kg)"
                        value={form.beratBadan}
                        onChange={(v) => setField('beratBadan', v)}
                      />
                      <EditField
                        label="Tinggi Badan (cm)"
                        value={form.tinggiBadan}
                        onChange={(v) => setField('tinggiBadan', v)}
                      />
                      <EditField
                        label="Lingkar Kepala (cm)"
                        value={form.lingkarKepala}
                        onChange={(v) => setField('lingkarKepala', v)}
                      />
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingProfile}
                      onClick={handleCancelEdit}
                      className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan ke Database'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </section>
        ) : null}

        {/* Form Ubah Password Akun Siswa */}
        <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <KeyRound className="w-4 h-4 text-[#1D63D8]" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                Ubah Password Akun Saya
              </h2>
              <p className="text-[11px] text-slate-500">
                Gunakan password yang mudah Anda ingat dan jangan dibagikan ke orang lain.
              </p>
            </div>
          </div>

          {passMsg && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{passMsg}</span>
            </div>
          )}

          {passError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{passError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Saat Ini
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Password lama"
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-9 py-2 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan password lama"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Baru
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 karakter"
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-9 py-2 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label="Tampilkan atau sembunyikan password baru"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 cursor-pointer"
                >
                  {showNew ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Konfirmasi Password Baru
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
              />
            </div>

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={changingPass}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {changingPass ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
