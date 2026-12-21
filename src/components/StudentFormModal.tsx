import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import type {
  ParentGuardianInfo,
  StudentInputPayload,
  StudentRecord,
} from '../types/student';
import type { UserRole } from '../types/auth';
import {
  classifyNipdIssueClient,
  type IdentifierConflictResult,
} from '../types/nipdValidation';
import { createStudent, updateStudent } from '../lib/studentApi';
import { previewNextNipd } from '../lib/mutationApi';
import { checkIdentifiers } from '../lib/nipdValidationApi';
import { ModalShell } from './ModalShell';

interface StudentFormModalProps {
  existingStudent?: StudentRecord | null;
  userRole?: UserRole;
  onClose: () => void;
  onSaved: (student: StudentRecord) => void;
}

type FormSectionId =
  | 'identitas'
  | 'alamat'
  | 'ayah'
  | 'ibu'
  | 'wali'
  | 'akademik'
  | 'bantuan'
  | 'kesehatan';

const SECTIONS: { id: FormSectionId; label: string }[] = [
  { id: 'identitas', label: 'Identitas' },
  { id: 'alamat', label: 'Alamat & Kontak' },
  { id: 'ayah', label: 'Data Ayah' },
  { id: 'ibu', label: 'Data Ibu' },
  { id: 'wali', label: 'Data Wali' },
  { id: 'akademik', label: 'Akademik' },
  { id: 'bantuan', label: 'KIP / PIP' },
  { id: 'kesehatan', label: 'Kesehatan' },
];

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

function buildInitialPayload(student?: StudentRecord | null): StudentInputPayload {
  if (!student) {
    return {
      no: '',
      nama: '',
      nipd: '',
      jk: '',
      nisn: '',
      tempatLahir: '',
      tanggalLahir: '',
      nik: '',
      agama: '',
      noRegistrasiAktaLahir: '',
      noKk: '',
      kebutuhanKhusus: '',
      anakKeBerapa: '',
      jmlSaudaraKandung: '',
      alamat: '',
      rt: '',
      rw: '',
      dusun: '',
      kelurahan: '',
      kecamatan: '',
      kodePos: '',
      jenisTinggal: '',
      alatTransportasi: '',
      telepon: '',
      hp: '',
      email: '',
      lintang: '',
      bujur: '',
      jarakRumahKeSekolahKm: '',
      ayah: createEmptyParent(),
      ibu: createEmptyParent(),
      wali: createEmptyParent(),
      rombelSaatIni: '',
      sekolahAsal: '',
      skhun: '',
      noPesertaUjianNasional: '',
      noSeriIjazah: '',
      penerimaKps: '',
      noKps: '',
      penerimaKip: '',
      nomorKip: '',
      namaDiKip: '',
      nomorKks: '',
      bank: '',
      nomorRekeningBank: '',
      rekeningAtasNama: '',
      layakPip: '',
      alasanLayakPip: '',
      beratBadan: '',
      tinggiBadan: '',
      lingkarKepala: '',
    };
  }
  const { id: _id, statusData: _s, createdAt: _c, updatedAt: _u, ...rest } = student;
  return rest;
}

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  readOnly?: boolean;
  helperText?: string;
}> = ({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  required,
  readOnly = false,
  helperText,
}) => (
  <div>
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

export const StudentFormModal: React.FC<StudentFormModalProps> = ({
  existingStudent,
  userRole = 'OPERATOR',
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(existingStudent);
  const isGuru = userRole === 'GURU';
  const [activeSection, setActiveSection] = useState<FormSectionId>('identitas');
  const [form, setForm] = useState<StudentInputPayload>(() =>
    buildInitialPayload(existingStudent)
  );
  const [submitting, setSubmitting] = useState(false);
  const [generatingNipd, setGeneratingNipd] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<IdentifierConflictResult | null>(null);

  useEffect(() => {
    const hasLookup =
      Boolean(form.nisn.trim()) ||
      Boolean(form.nipd.trim()) ||
      (Boolean(form.nama.trim()) && Boolean(form.tanggalLahir.trim()));
    if (!hasLookup) {
      setConflicts(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      checkIdentifiers({
        nisn: form.nisn.trim(),
        nipd: form.nipd.trim(),
        nama: form.nama.trim(),
        tanggalLahir: form.tanggalLahir.trim(),
        ibuNama: form.ibu?.nama?.trim() || '',
        excludeStudentId: existingStudent?.id || '',
      })
        .then((res) => {
          if (active) setConflicts(res);
        })
        .catch(() => {
          if (active) setConflicts(null);
        });
    }, 240);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    form.nisn,
    form.nipd,
    form.nama,
    form.tanggalLahir,
    form.ibu?.nama,
    existingStudent?.id,
  ]);

  const handleGenerateNipd = async () => {
    setGeneratingNipd(true);
    setErrorMsg(null);
    try {
      const res = await previewNextNipd({
        rombel: form.rombelSaatIni,
      });
      if (res.limitReached) {
        setErrorMsg(
          res.warning || 'Nomor urut NIPD untuk kombinasi tahun dan kelas ini sudah mencapai 9999.'
        );
        return;
      }
      setField('nipd', res.nipd);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat pratinjau NIPD.'
      );
    } finally {
      setGeneratingNipd(false);
    }
  };

  const setField = <K extends keyof StudentInputPayload>(
    key: K,
    val: StudentInputPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const setParentField = (
    group: 'ayah' | 'ibu' | 'wali',
    key: keyof ParentGuardianInfo,
    val: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [group]: {
        ...prev[group],
        [key]: val,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.nama.trim()) {
      setErrorMsg('Nama siswa wajib diisi.');
      setActiveSection('identitas');
      return;
    }
    if (!form.nisn.trim() && !form.nipd.trim()) {
      setErrorMsg('Minimal NISN atau NIPD harus diisi.');
      setActiveSection('identitas');
      return;
    }

    setSubmitting(true);
    try {
      const saved = existingStudent
        ? await updateStudent(existingStudent.id, form)
        : await createStudent(form);
      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data siswa.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      disableClose={submitting}
      title={isEdit ? `Edit Siswa: ${existingStudent?.nama}` : 'Tambah Data Siswa'}
      subtitle="Lengkapi atau perbarui data peserta didik sesuai Dapodik."
      titleId="student-form-title"
      closeLabel="Tutup modal"
      maxWidthClass="max-w-3xl"
      headerClassName="bg-slate-50/80 border-b border-slate-200"
      bodyClassName="p-4 sm:p-5 space-y-4"
      footerClassName="bg-slate-50/80 border-t border-slate-200"
      onSubmit={handleSubmit}
      noValidate
      subHeader={
        <div className="px-4 sm:px-5 py-2 overflow-x-auto no-scrollbar bg-[#F3F5EF]">
          <div role="tablist" aria-label="Bagian Formulir Siswa" className="flex items-center gap-1.5 min-w-max">
            {SECTIONS.map((sec) => {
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
                      : 'bg-white text-[#52635A] border border-[#D4DCD0] hover:text-[#1B3429]'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
          >
            {submitting
              ? 'Menyimpan...'
              : isEdit
                ? 'Simpan Perubahan'
                : 'Simpan Data Siswa'}
          </button>
        </div>
      }
    >
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs sm:text-sm text-rose-700 font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {conflicts?.hasConflict && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950 space-y-1.5"
              >
                <div className="flex items-center gap-2 font-extrabold text-rose-700">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>
                    Peringatan Duplikasi:{' '}
                    {[
                      conflicts.nisnMatches.length > 0 ? 'NISN Ganda' : '',
                      conflicts.nipdMatches.length > 0 ? 'NIPD Ganda' : '',
                      conflicts.identityMatches.length > 0
                        ? 'Nama & Tanggal Lahir Mirip'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </div>
                {conflicts.nisnMatches.map((m) => (
                  <p key={`nisn-${m.id}`}>
                    • NISN <strong className="font-mono">{m.nisn}</strong> sudah dipakai{' '}
                    <strong>{m.nama}</strong> (NIPD:{' '}
                    <span className="font-mono">{m.nipd || '-'}</span>, Rombel:{' '}
                    {m.rombelSaatIni || '-'}).
                  </p>
                ))}
                {conflicts.nipdMatches.map((m) => (
                  <p key={`nipd-${m.id}`}>
                    • NIPD <strong className="font-mono">{m.nipd}</strong> sudah dipakai{' '}
                    <strong>{m.nama}</strong> (NISN:{' '}
                    <span className="font-mono">{m.nisn || '-'}</span>, Rombel:{' '}
                    {m.rombelSaatIni || '-'}).
                  </p>
                ))}
                {conflicts.identityMatches.map((m) => (
                  <p key={`id-${m.id}`}>
                    • Kemiripan identitas: <strong>{m.nama}</strong> ({m.tanggalLahir},
                    NIPD: <span className="font-mono">{m.nipd || '-'}</span>).
                  </p>
                ))}
              </div>
            )}

            {activeSection === 'identitas' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <Field
                    label="Nama Lengkap Siswa"
                    value={form.nama}
                    onChange={(v) => setField('nama', v)}
                    required
                  />
                </div>
                <Field
                  label="NISN"
                  value={form.nisn}
                  onChange={(v) => setField('nisn', v)}
                  placeholder="10 digit angka"
                />
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      NIPD
                    </label>
                    {!isGuru && (
                      <button
                        type="button"
                        disabled={generatingNipd}
                        onClick={() => {
                          void handleGenerateNipd();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63D8] hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${generatingNipd ? 'animate-spin' : ''}`}
                        />
                        {generatingNipd ? 'Membuat...' : 'Buat NIPD'}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={form.nipd}
                    onChange={(e) => setField('nipd', e.target.value)}
                    placeholder="Nomor Induk Peserta Didik (misal 2627-01-0001)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  {(() => {
                    const clean = form.nipd.trim();
                    if (!clean) return null;
                    const issue = classifyNipdIssueClient(clean);
                    if (!issue.isInvalidYearPrefix && !issue.isInvalidFormat) {
                      return null;
                    }
                    return (
                      <p className="mt-1 text-[11px] font-semibold text-rose-700">
                        {issue.isInvalidYearPrefix
                          ? 'NIPD tidak berawalan tahun ajaran yang valid (harus 4 digit TA, misal 212201030 atau 2627-01-0001). Akan ditandai INVALID di Menu Tanpa NIPD.'
                          : 'NIPD harus berupa angka berawalan tahun ajaran yang valid (format baru 10 digit TTTT-KK-NNNN).'}
                      </p>
                    );
                  })()}
                </div>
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
                <Field
                  label="Agama"
                  value={form.agama}
                  onChange={(v) => setField('agama', v)}
                />
                <Field
                  label="Tempat Lahir"
                  value={form.tempatLahir}
                  onChange={(v) => setField('tempatLahir', v)}
                />
                <Field
                  label="Tanggal Lahir"
                  type="date"
                  value={/^\d{4}-\d{2}-\d{2}$/.test(form.tanggalLahir) ? form.tanggalLahir : ''}
                  onChange={(v) => setField('tanggalLahir', v)}
                />
                <Field
                  label="NIK"
                  value={form.nik}
                  onChange={(v) => setField('nik', v)}
                  readOnly={isGuru && Boolean(existingStudent?.nik?.includes('•'))}
                  helperText={
                    isGuru && existingStudent?.nik?.includes('•')
                      ? 'Data sensitif terlindungi'
                      : undefined
                  }
                />
                <Field
                  label="No. KK"
                  value={form.noKk}
                  onChange={(v) => setField('noKk', v)}
                  readOnly={isGuru && Boolean(existingStudent?.noKk?.includes('•'))}
                  helperText={
                    isGuru && existingStudent?.noKk?.includes('•')
                      ? 'Data sensitif terlindungi'
                      : undefined
                  }
                />
                <Field
                  label="No. Registrasi Akta Lahir"
                  value={form.noRegistrasiAktaLahir}
                  onChange={(v) => setField('noRegistrasiAktaLahir', v)}
                  readOnly={
                    isGuru &&
                    Boolean(existingStudent?.noRegistrasiAktaLahir?.includes('•'))
                  }
                  helperText={
                    isGuru &&
                    existingStudent?.noRegistrasiAktaLahir?.includes('•')
                      ? 'Data sensitif terlindungi'
                      : undefined
                  }
                />
                <Field
                  label="Kebutuhan Khusus"
                  value={form.kebutuhanKhusus}
                  onChange={(v) => setField('kebutuhanKhusus', v)}
                />
                <Field
                  label="Anak Ke-berapa"
                  value={form.anakKeBerapa}
                  onChange={(v) => setField('anakKeBerapa', v)}
                />
                <Field
                  label="Jumlah Saudara Kandung"
                  value={form.jmlSaudaraKandung}
                  onChange={(v) => setField('jmlSaudaraKandung', v)}
                />
              </div>
            )}

            {activeSection === 'alamat' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <Field
                    label="Alamat"
                    value={form.alamat}
                    onChange={(v) => setField('alamat', v)}
                  />
                </div>
                <Field label="RT" value={form.rt} onChange={(v) => setField('rt', v)} />
                <Field label="RW" value={form.rw} onChange={(v) => setField('rw', v)} />
                <Field label="Dusun" value={form.dusun} onChange={(v) => setField('dusun', v)} />
                <Field
                  label="Kelurahan"
                  value={form.kelurahan}
                  onChange={(v) => setField('kelurahan', v)}
                />
                <Field
                  label="Kecamatan"
                  value={form.kecamatan}
                  onChange={(v) => setField('kecamatan', v)}
                />
                <Field
                  label="Kode Pos"
                  value={form.kodePos}
                  onChange={(v) => setField('kodePos', v)}
                />
                <Field
                  label="Jenis Tinggal"
                  value={form.jenisTinggal}
                  onChange={(v) => setField('jenisTinggal', v)}
                />
                <Field
                  label="Alat Transportasi"
                  value={form.alatTransportasi}
                  onChange={(v) => setField('alatTransportasi', v)}
                />
                <Field
                  label="Telepon"
                  value={form.telepon}
                  onChange={(v) => setField('telepon', v)}
                />
                <Field label="HP" value={form.hp} onChange={(v) => setField('hp', v)} />
                <Field
                  label="E-Mail"
                  value={form.email}
                  onChange={(v) => setField('email', v)}
                />
                <Field
                  label="Jarak Rumah ke Sekolah (KM)"
                  value={form.jarakRumahKeSekolahKm}
                  onChange={(v) => setField('jarakRumahKeSekolahKm', v)}
                />
                <Field
                  label="Lintang"
                  value={form.lintang}
                  onChange={(v) => setField('lintang', v)}
                />
                <Field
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
                <div className="sm:col-span-2">
                  <Field
                    label={`Nama ${
                      activeSection === 'ayah'
                        ? 'Ayah'
                        : activeSection === 'ibu'
                          ? 'Ibu'
                          : 'Wali'
                    }`}
                    value={form[activeSection].nama}
                    onChange={(v) => setParentField(activeSection, 'nama', v)}
                  />
                </div>
                <Field
                  label="Tahun Lahir"
                  value={form[activeSection].tahunLahir}
                  onChange={(v) => setParentField(activeSection, 'tahunLahir', v)}
                />
                <Field
                  label="Jenjang Pendidikan"
                  value={form[activeSection].jenjangPendidikan}
                  onChange={(v) =>
                    setParentField(activeSection, 'jenjangPendidikan', v)
                  }
                />
                <Field
                  label="Pekerjaan"
                  value={form[activeSection].pekerjaan}
                  onChange={(v) => setParentField(activeSection, 'pekerjaan', v)}
                />
                <Field
                  label="Penghasilan"
                  value={form[activeSection].penghasilan}
                  onChange={(v) => setParentField(activeSection, 'penghasilan', v)}
                />
                <div className="sm:col-span-2">
                  <Field
                    label="NIK"
                    value={form[activeSection].nik}
                    onChange={(v) => setParentField(activeSection, 'nik', v)}
                    readOnly={
                      isGuru &&
                      Boolean(existingStudent?.[activeSection]?.nik?.includes('•'))
                    }
                    helperText={
                      isGuru &&
                      existingStudent?.[activeSection]?.nik?.includes('•')
                        ? 'Data sensitif terlindungi'
                        : undefined
                    }
                  />
                </div>
              </div>
            )}

            {activeSection === 'akademik' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field
                  label="Kelas / Rombel Saat Ini"
                  value={form.rombelSaatIni}
                  onChange={(v) => setField('rombelSaatIni', v)}
                  placeholder="Contoh: Kelas 6A"
                  readOnly={isGuru}
                  helperText={
                    isGuru
                      ? 'Kelas dikunci sesuai rombel tanggung jawab Anda.'
                      : undefined
                  }
                />
                <Field
                  label="Sekolah Asal"
                  value={form.sekolahAsal}
                  onChange={(v) => setField('sekolahAsal', v)}
                />
                <Field
                  label="SKHUN"
                  value={form.skhun}
                  onChange={(v) => setField('skhun', v)}
                />
                <Field
                  label="No. Peserta Ujian Nasional"
                  value={form.noPesertaUjianNasional}
                  onChange={(v) => setField('noPesertaUjianNasional', v)}
                />
                <Field
                  label="No. Seri Ijazah"
                  value={form.noSeriIjazah}
                  onChange={(v) => setField('noSeriIjazah', v)}
                />
                <Field
                  label="No. Urut Dapodik"
                  value={form.no}
                  onChange={(v) => setField('no', v)}
                />
              </div>
            )}

            {activeSection === 'bantuan' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field
                  label="Penerima KPS"
                  value={form.penerimaKps}
                  onChange={(v) => setField('penerimaKps', v)}
                />
                <Field
                  label="No. KPS"
                  value={form.noKps}
                  onChange={(v) => setField('noKps', v)}
                />
                <Field
                  label="Penerima KIP"
                  value={form.penerimaKip}
                  onChange={(v) => setField('penerimaKip', v)}
                />
                <Field
                  label="Nomor KIP"
                  value={form.nomorKip}
                  onChange={(v) => setField('nomorKip', v)}
                />
                <Field
                  label="Nama di KIP"
                  value={form.namaDiKip}
                  onChange={(v) => setField('namaDiKip', v)}
                />
                <Field
                  label="Nomor KKS"
                  value={form.nomorKks}
                  onChange={(v) => setField('nomorKks', v)}
                />
                <Field
                  label="Bank"
                  value={form.bank}
                  onChange={(v) => setField('bank', v)}
                />
                <Field
                  label="Nomor Rekening Bank"
                  value={form.nomorRekeningBank}
                  onChange={(v) => setField('nomorRekeningBank', v)}
                  readOnly={
                    isGuru &&
                    Boolean(existingStudent?.nomorRekeningBank?.includes('•'))
                  }
                  helperText={
                    isGuru &&
                    existingStudent?.nomorRekeningBank?.includes('•')
                      ? 'Data sensitif terlindungi'
                      : undefined
                  }
                />
                <Field
                  label="Rekening Atas Nama"
                  value={form.rekeningAtasNama}
                  onChange={(v) => setField('rekeningAtasNama', v)}
                />
                <Field
                  label="Layak PIP (Usulan Sekolah)"
                  value={form.layakPip}
                  onChange={(v) => setField('layakPip', v)}
                />
                <div className="sm:col-span-2">
                  <Field
                    label="Alasan Layak PIP"
                    value={form.alasanLayakPip}
                    onChange={(v) => setField('alasanLayakPip', v)}
                  />
                </div>
              </div>
            )}

            {activeSection === 'kesehatan' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Field
                  label="Berat Badan (kg)"
                  value={form.beratBadan}
                  onChange={(v) => setField('beratBadan', v)}
                />
                <Field
                  label="Tinggi Badan (cm)"
                  value={form.tinggiBadan}
                  onChange={(v) => setField('tinggiBadan', v)}
                />
                <Field
                  label="Lingkar Kepala (cm)"
                  value={form.lingkarKepala}
                  onChange={(v) => setField('lingkarKepala', v)}
                />
              </div>
            )}
    </ModalShell>
  );
};
