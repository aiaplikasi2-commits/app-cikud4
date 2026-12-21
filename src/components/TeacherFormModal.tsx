import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarClock, Sparkles } from 'lucide-react';
import type { ClassOptionItem } from '../types/auth';
import type { TeacherInputPayload, TeacherRecord } from '../types/teacher';
import { fetchClassOptions } from '../lib/authApi';
import { createTeacher, updateTeacher } from '../lib/teacherApi';
import {
  BUP_OPTIONS,
  MONTH_OPTIONS,
  getTeacherCareerSummary,
  resolveInitialSkPeriod,
} from '../lib/teacherCareer';
import { ModalShell } from './ModalShell';

interface TeacherFormModalProps {
  existingTeacher?: TeacherRecord | null;
  zIndexClass?: string;
  onClose: () => void;
  onSaved: (teacher: TeacherRecord) => void;
}

type FormSectionId = 'identitas' | 'alamat' | 'kepegawaian' | 'administrasi';

const SECTIONS: { id: FormSectionId; label: string }[] = [
  { id: 'identitas', label: 'A. Identitas Guru' },
  { id: 'alamat', label: 'B. Alamat & Kontak' },
  { id: 'kepegawaian', label: 'C. Data Kepegawaian' },
  { id: 'administrasi', label: 'D. Administrasi Tambahan' },
];

function buildInitialPayload(teacher?: TeacherRecord | null): TeacherInputPayload {
  if (!teacher) {
    return {
      no: '',
      nama: '',
      nuptk: '',
      jk: '',
      tempatLahir: '',
      tanggalLahir: '',
      nip: '',
      statusKepegawaian: '',
      jenisPtk: '',
      agama: '',
      alamatJalan: '',
      rt: '',
      rw: '',
      namaDusun: '',
      desaKelurahan: '',
      kecamatan: '',
      kodePos: '',
      telepon: '',
      hp: '',
      email: '',
      tugasTambahan: '',
      skCpns: '',
      tanggalCpns: '',
      skPengangkatan: '',
      tmtPengangkatan: '',
      lembagaPengangkatan: '',
      pangkatGolongan: '',
      sumberGaji: '',
      tmtPns: '',
      namaIbuKandung: '',
      statusPerkawinan: '',
      namaSuamiIstri: '',
      nipSuamiIstri: '',
      pekerjaanSuamiIstri: '',
      sudahLisensi: '',
      kepalaSekolah: '',
      pernahDiklatKepengawasan: '',
      keahlianBraille: '',
      keahlianBahasaIsyarat: '',
      npwp: '',
      namaWajibPajak: '',
      kewarganegaraan: 'Indonesia',
      bank: '',
      nomorRekeningBank: '',
      rekeningAtasNama: '',
      nik: '',
      noKk: '',
      karpeg: '',
      karisKarsu: '',
      lintang: '',
      bujur: '',
      nuks: '',
      assignedClass: '',
      jabatan: '',
      unitKerja: '',
      tmtBekerja: '',
      skAwalBulan: '',
      skAwalTahun: '',
      batasUsiaPensiun: '',
      pendidikanTerakhir: '',
      catatan: '',
    };
  }
  const {
    id: _id,
    statusData: _sd,
    linkedAccountId: _lid,
    linkedAccountUsername: _lu,
    linkedAccountStatus: _ls,
    createdAt: _c,
    updatedAt: _u,
    ...rest
  } = teacher;
  return {
    ...rest,
    jabatan: rest.jabatan || '',
    unitKerja: rest.unitKerja || '',
    tmtBekerja: rest.tmtBekerja || '',
    skAwalBulan: rest.skAwalBulan || '',
    skAwalTahun: rest.skAwalTahun || '',
    batasUsiaPensiun: rest.batasUsiaPensiun || '',
    pendidikanTerakhir: rest.pendidikanTerakhir || '',
    catatan: rest.catatan || '',
  };
}

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}> = ({ label, value, onChange, placeholder, type = 'text', required }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-700 mb-1">
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      required={required}
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
    />
  </div>
);

export const TeacherFormModal: React.FC<TeacherFormModalProps> = ({
  existingTeacher,
  zIndexClass = 'z-50',
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(existingTeacher);
  const [section, setSection] = useState<FormSectionId>('identitas');
  const [form, setForm] = useState<TeacherInputPayload>(() =>
    buildInitialPayload(existingTeacher)
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [classOptions, setClassOptions] = useState<ClassOptionItem[]>([]);

  useEffect(() => {
    fetchClassOptions()
      .then((list) => setClassOptions(list))
      .catch(() => setClassOptions([]));
  }, []);

  const normalizeClassKey = (val: string) =>
    (val || '').trim().replace(/\s+/g, ' ').toLowerCase();

  const careerSummary = useMemo(() => getTeacherCareerSummary(form), [form]);

  const detectedFromDatesOnly = useMemo(
    () =>
      resolveInitialSkPeriod({
        tmtBekerja: form.tmtBekerja,
        tmtPengangkatan: form.tmtPengangkatan,
        tanggalCpns: form.tanggalCpns,
        tmtPns: form.tmtPns,
      }),
    [form.tmtBekerja, form.tmtPengangkatan, form.tanggalCpns, form.tmtPns]
  );

  const setField = <K extends keyof TeacherInputPayload>(
    key: K,
    val: TeacherInputPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSyncSkAwalFromDates = () => {
    if (!detectedFromDatesOnly) return;
    setForm((prev) => ({
      ...prev,
      skAwalBulan: detectedFromDatesOnly.bulan,
      skAwalTahun: detectedFromDatesOnly.tahun,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.nama.trim()) {
      setSection('identitas');
      setErrorMsg('Nama lengkap guru wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = existingTeacher
        ? await updateTeacher(existingTeacher.id, form)
        : await createTeacher(form);
      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data guru.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      disableClose={submitting}
      zIndexClass={zIndexClass}
      title={isEdit ? 'Edit Data Guru' : 'Tambah Data Guru'}
      subtitle="Lengkapi identitas guru sesuai struktur data resmi sekolah."
      titleId="teacher-form-title"
      closeLabel="Tutup form guru"
      maxWidthClass="max-w-3xl"
      headerClassName="bg-slate-50/80 border-b border-slate-200"
      bodyClassName="p-4 sm:p-5 space-y-4"
      footerClassName="bg-slate-50/80 border-t border-slate-200"
      onSubmit={handleSubmit}
      subHeader={
        <div
          role="tablist"
          aria-label="Bagian Formulir Guru"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 sm:px-5 py-2 bg-[#F3F5EF]"
        >
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={section === s.id}
              onClick={() => setSection(s.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                section === s.id
                  ? 'bg-[#1F6347] text-white shadow-xs'
                  : 'bg-white text-[#52635A] border border-[#D4DCD0] hover:text-[#1B3429]'
              }`}
            >
              {s.label}
            </button>
          ))}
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
            {submitting ? 'Menyimpan...' : 'Simpan Data Guru'}
          </button>
        </div>
      }
    >
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {section === 'identitas' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <Field
                label="No Urut"
                value={form.no}
                onChange={(v) => setField('no', v)}
                placeholder="1"
              />
              <div className="sm:col-span-2">
                <Field
                  label="Nama Lengkap Guru"
                  value={form.nama}
                  onChange={(v) => setField('nama', v)}
                  placeholder="Contoh: Siti Aminah, S.Pd."
                  required
                />
              </div>
              <Field
                label="NIP"
                value={form.nip}
                onChange={(v) => setField('nip', v)}
                placeholder="18 digit NIP (jika ada)"
              />
              <Field
                label="NUPTK"
                value={form.nuptk}
                onChange={(v) => setField('nuptk', v)}
                placeholder="16 digit NUPTK"
              />
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Kelamin (JK)
                </label>
                <select
                  value={form.jk}
                  onChange={(e) => setField('jk', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
                >
                  <option value="">-- Pilih --</option>
                  <option value="L">L (Laki-laki)</option>
                  <option value="P">P (Perempuan)</option>
                </select>
              </div>
              <Field
                label="Tempat Lahir"
                value={form.tempatLahir}
                onChange={(v) => setField('tempatLahir', v)}
              />
              <Field
                label="Tanggal Lahir"
                type="date"
                value={form.tanggalLahir}
                onChange={(v) => setField('tanggalLahir', v)}
              />
              <Field
                label="Status Kepegawaian"
                value={form.statusKepegawaian}
                onChange={(v) => setField('statusKepegawaian', v)}
                placeholder="PNS / PPPK / Guru Honor Sekolah"
              />
              <Field
                label="Jenis PTK"
                value={form.jenisPtk}
                onChange={(v) => setField('jenisPtk', v)}
                placeholder="Guru Kelas / Guru Mapel / Kepala Sekolah"
              />
              <Field
                label="Jabatan"
                value={form.jabatan || ''}
                onChange={(v) => setField('jabatan', v)}
                placeholder="Guru Kelas / Guru PJOK / Kepala Sekolah"
              />
              <Field
                label="Pendidikan Terakhir"
                value={form.pendidikanTerakhir || ''}
                onChange={(v) => setField('pendidikanTerakhir', v)}
                placeholder="Contoh: S1 PGSD / S2 Pendidikan"
              />
              <Field
                label="Agama"
                value={form.agama}
                onChange={(v) => setField('agama', v)}
                placeholder="Islam / Kristen / ..."
              />
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kelas yang Dipegang
                </label>
                {classOptions.length > 0 ? (
                  <select
                    value={form.assignedClass || ''}
                    onChange={(e) => setField('assignedClass', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">-- Tidak memegang kelas --</option>
                    {existingTeacher?.assignedClass &&
                      !classOptions.some(
                        (opt) =>
                          normalizeClassKey(opt.name) ===
                          normalizeClassKey(existingTeacher.assignedClass || '')
                      ) && (
                        <option value={existingTeacher.assignedClass}>
                          {existingTeacher.assignedClass}
                        </option>
                      )}
                    {classOptions.map((opt) => {
                      const isCurrentOwner =
                        Boolean(existingTeacher?.assignedClass) &&
                        normalizeClassKey(opt.name) ===
                          normalizeClassKey(existingTeacher?.assignedClass || '');
                      const occupiedOther =
                        Boolean(opt.occupiedByName) && !isCurrentOwner;
                      return (
                        <option
                          key={opt.name}
                          value={opt.name}
                          disabled={occupiedOther}
                        >
                          {opt.name}
                          {occupiedOther
                            ? ` (Dipegang: ${opt.occupiedByName})`
                            : ''}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={form.assignedClass || ''}
                    onChange={(e) => setField('assignedClass', e.target.value)}
                    placeholder="Contoh: 1A, 4B (opsional)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                )}
              </div>
            </div>
          )}

          {section === 'alamat' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2 lg:col-span-3">
                <Field
                  label="Alamat Jalan"
                  value={form.alamatJalan}
                  onChange={(v) => setField('alamatJalan', v)}
                />
              </div>
              <Field
                label="RT"
                value={form.rt}
                onChange={(v) => setField('rt', v)}
              />
              <Field
                label="RW"
                value={form.rw}
                onChange={(v) => setField('rw', v)}
              />
              <Field
                label="Nama Dusun"
                value={form.namaDusun}
                onChange={(v) => setField('namaDusun', v)}
              />
              <Field
                label="Desa / Kelurahan"
                value={form.desaKelurahan}
                onChange={(v) => setField('desaKelurahan', v)}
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
                label="Telepon"
                value={form.telepon}
                onChange={(v) => setField('telepon', v)}
              />
              <Field
                label="HP"
                value={form.hp}
                onChange={(v) => setField('hp', v)}
                placeholder="08..."
              />
              <Field
                label="Email"
                type="email"
                value={form.email}
                onChange={(v) => setField('email', v)}
              />
            </div>
          )}

          {section === 'kepegawaian' && (
            <div className="space-y-4">
              {/* Kotak SK Pertama, Masa Kerja Otomatis & Estimasi Pensiun */}
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/90 to-indigo-50/60 p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[#1D63D8]" />
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                        SK Pertama, Masa Kerja &amp; Estimasi Pensiun Otomatis
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Masa kerja dihitung otomatis dari bulan &amp; tahun SK pertama keluar (atau otomatis dari TMT SK). Pensiun dihitung dari tanggal lahir &amp; BUP ({careerSummary.roleCategory === 'TENDIK' ? 'Tendik 58 thn' : 'Guru 60 thn'}).
                      </p>
                    </div>
                  </div>
                  {detectedFromDatesOnly && (
                    <button
                      type="button"
                      onClick={handleSyncSkAwalFromDates}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white hover:bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-[#1D63D8] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Isi dari {detectedFromDatesOnly.sourceLabel} ({detectedFromDatesOnly.periodLabel})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bulan SK Pertama Keluar
                    </label>
                    <select
                      value={form.skAwalBulan || ''}
                      onChange={(e) => setField('skAwalBulan', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="">Otomatis dari TMT SK</option>
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.value} - {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tahun SK Pertama Keluar
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={form.skAwalTahun || ''}
                      onChange={(e) =>
                        setField('skAwalTahun', e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder={
                        detectedFromDatesOnly
                          ? `Otomatis: ${detectedFromDatesOnly.tahun}`
                          : 'Contoh: 2015'
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Usia Pensiun (BUP)
                    </label>
                    <select
                      value={form.batasUsiaPensiun || ''}
                      onChange={(e) => setField('batasUsiaPensiun', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {BUP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div className="rounded-xl bg-white border border-blue-200/80 px-3 py-2">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Acuan SK Pertama
                    </span>
                    <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-[#17325C]">
                      {careerSummary.skAwal ? careerSummary.skAwal.periodLabel : 'Belum diisi'}
                    </span>
                    {careerSummary.skAwal && (
                      <span className="text-[10px] text-slate-500">
                        Sumber: {careerSummary.skAwal.sourceLabel}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl bg-white border border-emerald-200/80 px-3 py-2">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Masa Kerja Otomatis
                    </span>
                    <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums">
                      {careerSummary.masaKerja ? careerSummary.masaKerja.longLabel : '—'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Kategori: {careerSummary.roleCategory === 'TENDIK' ? 'Tendik' : 'Guru'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white border border-amber-200/80 px-3 py-2">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      Bulan &amp; Tahun Pensiun
                    </span>
                    <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-amber-800">
                      {careerSummary.pensiun
                        ? careerSummary.pensiun.pensiunLabel
                        : 'Isi Tanggal Lahir di Tab A'}
                    </span>
                    {careerSummary.pensiun && (
                      <span className="text-[10px] text-slate-600">
                        BUP {careerSummary.pensiun.bup} thn · {careerSummary.pensiun.sisaLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <Field
                  label="Tugas Tambahan"
                  value={form.tugasTambahan}
                  onChange={(v) => setField('tugasTambahan', v)}
                />
                <Field
                  label="SK CPNS"
                  value={form.skCpns}
                  onChange={(v) => setField('skCpns', v)}
                />
                <Field
                  label="Tanggal CPNS"
                  type="date"
                  value={form.tanggalCpns}
                  onChange={(v) => setField('tanggalCpns', v)}
                />
                <Field
                  label="SK Pengangkatan"
                  value={form.skPengangkatan}
                  onChange={(v) => setField('skPengangkatan', v)}
                />
                <Field
                  label="TMT Pengangkatan"
                  type="date"
                  value={form.tmtPengangkatan}
                  onChange={(v) => setField('tmtPengangkatan', v)}
                />
                <Field
                  label="Lembaga Pengangkatan"
                  value={form.lembagaPengangkatan}
                  onChange={(v) => setField('lembagaPengangkatan', v)}
                />
                <Field
                  label="Pangkat / Golongan"
                  value={form.pangkatGolongan}
                  onChange={(v) => setField('pangkatGolongan', v)}
                  placeholder="III/a, III/b, IX, ..."
                />
                <Field
                  label="Unit Kerja / Sekolah"
                  value={form.unitKerja || ''}
                  onChange={(v) => setField('unitKerja', v)}
                  placeholder="SDN Ciketingudik 4"
                />
                <Field
                  label="TMT Bekerja"
                  type="date"
                  value={form.tmtBekerja || ''}
                  onChange={(v) => setField('tmtBekerja', v)}
                />
                <Field
                  label="Sumber Gaji"
                  value={form.sumberGaji}
                  onChange={(v) => setField('sumberGaji', v)}
                />
                <Field
                  label="TMT PNS"
                  type="date"
                  value={form.tmtPns}
                  onChange={(v) => setField('tmtPns', v)}
                />
              </div>
            </div>
          )}

          {section === 'administrasi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <Field
                label="Nama Ibu Kandung"
                value={form.namaIbuKandung}
                onChange={(v) => setField('namaIbuKandung', v)}
              />
              <Field
                label="Status Perkawinan"
                value={form.statusPerkawinan}
                onChange={(v) => setField('statusPerkawinan', v)}
              />
              <Field
                label="Nama Suami / Istri"
                value={form.namaSuamiIstri}
                onChange={(v) => setField('namaSuamiIstri', v)}
              />
              <Field
                label="NIP Suami / Istri"
                value={form.nipSuamiIstri}
                onChange={(v) => setField('nipSuamiIstri', v)}
              />
              <Field
                label="Pekerjaan Suami / Istri"
                value={form.pekerjaanSuamiIstri}
                onChange={(v) => setField('pekerjaanSuamiIstri', v)}
              />
              <Field
                label="Sudah Lisensi"
                value={form.sudahLisensi}
                onChange={(v) => setField('sudahLisensi', v)}
                placeholder="Ya / Tidak"
              />
              <Field
                label="Kepala Sekolah"
                value={form.kepalaSekolah}
                onChange={(v) => setField('kepalaSekolah', v)}
                placeholder="Ya / Tidak"
              />
              <Field
                label="Pernah Diklat Kepengawasan"
                value={form.pernahDiklatKepengawasan}
                onChange={(v) => setField('pernahDiklatKepengawasan', v)}
              />
              <Field
                label="Keahlian Braille"
                value={form.keahlianBraille}
                onChange={(v) => setField('keahlianBraille', v)}
              />
              <Field
                label="Keahlian Bahasa Isyarat"
                value={form.keahlianBahasaIsyarat}
                onChange={(v) => setField('keahlianBahasaIsyarat', v)}
              />
              <Field
                label="NPWP"
                value={form.npwp}
                onChange={(v) => setField('npwp', v)}
              />
              <Field
                label="Nama Wajib Pajak"
                value={form.namaWajibPajak}
                onChange={(v) => setField('namaWajibPajak', v)}
              />
              <Field
                label="Kewarganegaraan"
                value={form.kewarganegaraan}
                onChange={(v) => setField('kewarganegaraan', v)}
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
              />
              <Field
                label="Rekening Atas Nama"
                value={form.rekeningAtasNama}
                onChange={(v) => setField('rekeningAtasNama', v)}
              />
              <Field
                label="NIK"
                value={form.nik}
                onChange={(v) => setField('nik', v)}
                placeholder="16 digit NIK"
              />
              <Field
                label="No KK"
                value={form.noKk}
                onChange={(v) => setField('noKk', v)}
                placeholder="16 digit No KK"
              />
              <Field
                label="Karpeg"
                value={form.karpeg}
                onChange={(v) => setField('karpeg', v)}
              />
              <Field
                label="Karis / Karsu"
                value={form.karisKarsu}
                onChange={(v) => setField('karisKarsu', v)}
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
              <Field
                label="NUKS"
                value={form.nuks}
                onChange={(v) => setField('nuks', v)}
              />
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Tambahan
                </label>
                <textarea
                  rows={2}
                  value={form.catatan || ''}
                  onChange={(e) => setField('catatan', e.target.value)}
                  placeholder="Catatan kepegawaian atau administrasi guru (opsional)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>
          )}
    </ModalShell>
  );
};
