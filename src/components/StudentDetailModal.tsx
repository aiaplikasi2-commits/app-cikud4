import React, { useEffect, useState } from 'react';
import { FileText, Loader2, Pencil, User } from 'lucide-react';
import type { StudentRecord } from '../types/student';
import type { StudentAttendanceFullSummary } from '../types/attendance';
import type { StudentRaporRecord } from '../types/academic';
import type { UserRole } from '../types/auth';
import { getStudentAttendanceSummary } from '../lib/attendanceApi';
import { fetchStudentRaporDetail } from '../lib/academicApi';
import { ModalShell } from './ModalShell';

interface StudentDetailModalProps {
  student: StudentRecord;
  userRole: UserRole;
  onClose: () => void;
  onEdit?: () => void;
  onCreateLetter?: () => void;
}

type DetailTabId = 'ringkasan' | 'identitas' | 'keluarga' | 'akademik' | 'absensi' | 'rapor';

const TABS: Array<{ id: DetailTabId; label: string }> = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'identitas', label: 'Identitas & Alamat' },
  { id: 'keluarga', label: 'Orang Tua & Wali' },
  { id: 'akademik', label: 'Akademik & KIP' },
  { id: 'absensi', label: 'Kehadiran & Ekskul' },
  { id: 'rapor', label: 'Nilai Rapor' },
];

function formatDateId(value: string): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, y, m, d] = match;
  return `${d}-${m}-${y}`;
}

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

function genderLabel(jk: string): string {
  if (jk === 'L') return 'Laki-laki (L)';
  if (jk === 'P') return 'Perempuan (P)';
  return jk || '—';
}

const FieldCell: React.FC<{
  label: string;
  value?: string;
  mono?: boolean;
  fullWidth?: boolean;
}> = ({ label, value, mono = false, fullWidth = false }) => {
  const hasValue = Boolean(value && value.trim());
  return (
    <div
      className={`px-3.5 py-2.5 ${fullWidth ? 'sm:col-span-2 lg:col-span-3' : ''}`}
    >
      <dt className="text-[11px] font-medium text-slate-500 leading-tight">
        {label}
      </dt>
      <dd
        className={`mt-0.5 text-xs sm:text-sm break-words ${
          hasValue
            ? 'font-semibold text-slate-900'
            : 'font-normal text-slate-400'
        } ${mono ? 'font-mono tabular-nums' : ''}`}
      >
        {hasValue ? value : '—'}
      </dd>
    </div>
  );
};

const DetailGroup: React.FC<{
  title: string;
  children: React.ReactNode;
}> = ({ title, children }) => (
  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
    <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-200">
      <h3 className="text-xs font-extrabold text-[#17325C] tracking-tight">
        {title}
      </h3>
    </div>
    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y divide-slate-100 sm:divide-y-0 sm:gap-px sm:bg-slate-100 [&>div]:bg-white">
      {children}
    </dl>
  </section>
);

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  student,
  userRole,
  onClose,
  onEdit,
  onCreateLetter,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTabId>('ringkasan');
  const [attendanceSummary, setAttendanceSummary] =
    useState<StudentAttendanceFullSummary | null>(null);
  const [loadingAttendance, setLoadingAttendance] = useState(true);
  const [raporEntries, setRaporEntries] = useState<StudentRaporRecord[]>([]);
  const [loadingRapor, setLoadingRapor] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoadingAttendance(true);
    getStudentAttendanceSummary(student.id)
      .then((res) => {
        if (mounted) setAttendanceSummary(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setLoadingAttendance(false);
      });
    setLoadingRapor(true);
    fetchStudentRaporDetail(student.id)
      .then((res) => {
        if (mounted) setRaporEntries(res.entries || []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setLoadingRapor(false);
      });
    return () => {
      mounted = false;
    };
  }, [student.id]);

  const rtRw = [student.rt, student.rw].filter(Boolean).join(' / ');
  const fullAddress = [
    student.alamat,
    rtRw ? `RT/RW ${rtRw}` : '',
    student.dusun,
    student.kelurahan,
    student.kecamatan,
    student.kodePos,
  ]
    .filter(Boolean)
    .join(', ');

  const birthInfo = [
    student.tempatLahir,
    student.tanggalLahir ? formatDateId(student.tanggalLahir) : '',
  ]
    .filter(Boolean)
    .join(', ');

  const subHeaderTabs = (
    <div
      role="tablist"
      aria-label="Detail Siswa"
      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 sm:px-5 py-2 bg-[#F3F5EF]"
    >
      {TABS.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              active
                ? 'bg-[#1F6347] text-white shadow-xs'
                : 'bg-white text-[#52635A] border border-[#D4DCD0] hover:text-[#1B3429]'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const footerActions = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[11px] text-slate-500 hidden sm:inline">
        Diperbarui {formatTimestamp(student.updatedAt)}
      </span>
      <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
        {userRole === 'OPERATOR' && onCreateLetter && (
          <button
            type="button"
            onClick={onCreateLetter}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3.5 py-2 text-xs font-bold text-[#1D63D8] whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <FileText className="w-3.5 h-3.5" />
            Buat Surat
          </button>
        )}
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Data
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 whitespace-nowrap cursor-pointer min-h-[40px]"
        >
          Tutup
        </button>
      </div>
    </div>
  );

  return (
    <ModalShell
      onClose={onClose}
      title={student.nama}
      titleId="student-detail-title"
      closeLabel="Tutup profil siswa"
      maxWidthClass="max-w-3xl"
      surfaceClass="bg-[#F4F7FC]"
      bodyClassName="p-3.5 sm:p-5 space-y-3"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
          <User className="w-5 h-5" />
        </div>
      }
      subtitle={
        <span>
          NISN <strong className="font-mono">{student.nisn || '—'}</strong> · NIPD{' '}
          <strong className="font-mono">{student.nipd || '—'}</strong> · Rombel{' '}
          <strong>{student.rombelSaatIni || '—'}</strong> ·{' '}
          <span
            className={
              student.statusData === 'LENGKAP'
                ? 'text-emerald-700 font-semibold'
                : 'text-amber-700 font-semibold'
            }
          >
            {student.statusData === 'LENGKAP' ? 'Lengkap' : 'Perlu Periksa'}
          </span>
          {student.statusMutasi && student.statusMutasi !== 'AKTIF' && (
            <>
              {' · '}
              <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                Status: {student.statusMutasi}
              </span>
            </>
          )}
        </span>
      }
      subHeader={subHeaderTabs}
      footer={footerActions}
    >
      {activeTab === 'ringkasan' && (
        <>
          <DetailGroup title="Ringkasan Profil Siswa">
            <FieldCell label="Nama Lengkap" value={student.nama} />
            <FieldCell label="Rombel Saat Ini" value={student.rombelSaatIni} />
            <FieldCell label="Jenis Kelamin" value={genderLabel(student.jk)} />
            <FieldCell label="NISN" value={student.nisn} mono />
            <FieldCell label="NIPD" value={student.nipd} mono />
            <FieldCell label="NIK" value={student.nik} mono />
            <FieldCell label="Tempat, Tanggal Lahir" value={birthInfo} />
            <FieldCell label="Agama" value={student.agama} />
            <FieldCell label="No. HP / Telepon" value={student.hp || student.telepon} mono />
            <FieldCell label="Alamat Lengkap" value={fullAddress} fullWidth />
          </DetailGroup>

          <DetailGroup title="Orang Tua & Administrasi">
            <FieldCell label="Nama Ayah" value={student.ayah.nama} />
            <FieldCell label="Nama Ibu" value={student.ibu.nama} />
            <FieldCell label="Nama Wali" value={student.wali.nama} />
            <FieldCell label="No. KK" value={student.noKk} mono />
            <FieldCell
              label="KIP / KPS / PIP"
              value={
                [
                  student.penerimaKip ? `KIP: ${student.penerimaKip}` : '',
                  student.penerimaKps ? `KPS: ${student.penerimaKps}` : '',
                  student.layakPip ? `PIP: ${student.layakPip}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'
              }
            />
            <FieldCell
              label="Terakhir Diperbarui"
              value={formatTimestamp(student.updatedAt)}
            />
          </DetailGroup>

          {(student.statusMutasi && student.statusMutasi !== 'AKTIF') ||
          student.mutationInfo ? (
            <DetailGroup title="Status Mutasi & Administrasi Perpindahan">
              <FieldCell
                label="Status Peserta Didik"
                value={student.statusMutasi || 'AKTIF'}
              />
              <FieldCell
                label="Jenis Mutasi"
                value={student.mutationInfo?.type || '—'}
              />
              <FieldCell
                label="Tanggal Mutasi"
                value={formatDateId(student.mutationInfo?.date || '')}
              />
              <FieldCell
                label={
                  student.mutationInfo?.type === 'KELUAR'
                    ? 'Sekolah Tujuan'
                    : 'Sekolah Asal'
                }
                value={student.mutationInfo?.schoolName || student.sekolahAsal}
              />
              <FieldCell
                label="Nomor Surat Mutasi"
                value={student.mutationInfo?.letterNumber}
                mono
              />
              <FieldCell
                label="Keterangan / Alasan"
                value={student.mutationInfo?.reason}
              />
            </DetailGroup>
          ) : null}
        </>
      )}

      {activeTab === 'identitas' && (
        <>
          <DetailGroup title="1. Identitas Siswa">
            <FieldCell label="Nama Lengkap" value={student.nama} />
            <FieldCell label="NISN" value={student.nisn} mono />
            <FieldCell label="NIPD" value={student.nipd} mono />
            <FieldCell label="Jenis Kelamin" value={genderLabel(student.jk)} />
            <FieldCell label="Tempat Lahir" value={student.tempatLahir} />
            <FieldCell label="Tanggal Lahir" value={formatDateId(student.tanggalLahir)} mono />
            <FieldCell label="NIK" value={student.nik} mono />
            <FieldCell label="No. KK" value={student.noKk} mono />
            <FieldCell label="No. Reg. Akta Lahir" value={student.noRegistrasiAktaLahir} mono />
            <FieldCell label="Agama" value={student.agama} />
            <FieldCell label="Kebutuhan Khusus" value={student.kebutuhanKhusus} />
            <FieldCell label="Anak Ke-berapa" value={student.anakKeBerapa} />
            <FieldCell label="Jml. Saudara Kandung" value={student.jmlSaudaraKandung} />
          </DetailGroup>

          <DetailGroup title="2. Alamat dan Kontak">
            <FieldCell label="Alamat" value={student.alamat} fullWidth />
            <FieldCell label="RT / RW" value={rtRw} />
            <FieldCell label="Dusun" value={student.dusun} />
            <FieldCell label="Kelurahan" value={student.kelurahan} />
            <FieldCell label="Kecamatan" value={student.kecamatan} />
            <FieldCell label="Kode Pos" value={student.kodePos} mono />
            <FieldCell label="Jenis Tinggal" value={student.jenisTinggal} />
            <FieldCell label="Alat Transportasi" value={student.alatTransportasi} />
            <FieldCell label="Telepon" value={student.telepon} mono />
            <FieldCell label="HP" value={student.hp} mono />
            <FieldCell label="E-Mail" value={student.email} />
            <FieldCell label="Jarak ke Sekolah (KM)" value={student.jarakRumahKeSekolahKm} />
            <FieldCell label="Lintang" value={student.lintang} mono />
            <FieldCell label="Bujur" value={student.bujur} mono />
          </DetailGroup>
        </>
      )}

      {activeTab === 'keluarga' && (
        <>
          <DetailGroup title="3. Data Ayah">
            <FieldCell label="Nama Ayah" value={student.ayah.nama} />
            <FieldCell label="Tahun Lahir" value={student.ayah.tahunLahir} mono />
            <FieldCell label="Jenjang Pendidikan" value={student.ayah.jenjangPendidikan} />
            <FieldCell label="Pekerjaan" value={student.ayah.pekerjaan} />
            <FieldCell label="Penghasilan" value={student.ayah.penghasilan} />
            <FieldCell label="NIK Ayah" value={student.ayah.nik} mono />
          </DetailGroup>

          <DetailGroup title="4. Data Ibu">
            <FieldCell label="Nama Ibu" value={student.ibu.nama} />
            <FieldCell label="Tahun Lahir" value={student.ibu.tahunLahir} mono />
            <FieldCell label="Jenjang Pendidikan" value={student.ibu.jenjangPendidikan} />
            <FieldCell label="Pekerjaan" value={student.ibu.pekerjaan} />
            <FieldCell label="Penghasilan" value={student.ibu.penghasilan} />
            <FieldCell label="NIK Ibu" value={student.ibu.nik} mono />
          </DetailGroup>

          <DetailGroup title="5. Data Wali">
            <FieldCell label="Nama Wali" value={student.wali.nama} />
            <FieldCell label="Tahun Lahir" value={student.wali.tahunLahir} mono />
            <FieldCell label="Jenjang Pendidikan" value={student.wali.jenjangPendidikan} />
            <FieldCell label="Pekerjaan" value={student.wali.pekerjaan} />
            <FieldCell label="Penghasilan" value={student.wali.penghasilan} />
            <FieldCell label="NIK Wali" value={student.wali.nik} mono />
          </DetailGroup>
        </>
      )}

      {activeTab === 'akademik' && (
        <>
          <DetailGroup title="6. Data Akademik">
            <FieldCell label="Rombel Saat Ini" value={student.rombelSaatIni} />
            <FieldCell label="Sekolah Asal" value={student.sekolahAsal} />
            <FieldCell label="SKHUN" value={student.skhun} mono />
            <FieldCell label="No. Peserta UN" value={student.noPesertaUjianNasional} mono />
            <FieldCell label="No. Seri Ijazah" value={student.noSeriIjazah} mono />
          </DetailGroup>

          <DetailGroup title="7. Data Bantuan & KIP/PIP">
            <FieldCell label="Penerima KPS" value={student.penerimaKps} />
            <FieldCell label="No. KPS" value={student.noKps} mono />
            <FieldCell label="Penerima KIP" value={student.penerimaKip} />
            <FieldCell label="Nomor KIP" value={student.nomorKip} mono />
            <FieldCell label="Nama di KIP" value={student.namaDiKip} />
            <FieldCell label="Nomor KKS" value={student.nomorKks} mono />
            <FieldCell label="Bank" value={student.bank} />
            <FieldCell label="No. Rekening Bank" value={student.nomorRekeningBank} mono />
            <FieldCell label="Rekening Atas Nama" value={student.rekeningAtasNama} />
            <FieldCell label="Layak PIP" value={student.layakPip} />
            <FieldCell label="Alasan Layak PIP" value={student.alasanLayakPip} />
          </DetailGroup>

          <DetailGroup title="8. Kesehatan & Administrasi">
            <FieldCell label="Berat Badan" value={student.beratBadan} />
            <FieldCell label="Tinggi Badan" value={student.tinggiBadan} />
            <FieldCell label="Lingkar Kepala" value={student.lingkarKepala} />
            <FieldCell label="No. Urut Dapodik" value={student.no} mono />
            <FieldCell
              label="Status Kelengkapan"
              value={student.statusData === 'LENGKAP' ? 'Lengkap' : 'Perlu Diperiksa'}
            />
            <FieldCell label="Terakhir Diperbarui" value={formatTimestamp(student.updatedAt)} />
          </DetailGroup>

          {student.classHistory && student.classHistory.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-200">
                <h3 className="text-xs font-extrabold text-[#17325C] tracking-tight">
                  Riwayat Rombel / Kenaikan Kelas ({student.classHistory.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {[...student.classHistory].reverse().map((item, idx) => (
                  <div
                    key={`${item.changedAt}-${idx}`}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {item.fromRombel
                          ? `${item.fromRombel} → ${item.toRombel || '—'}`
                          : `Masuk ke ${item.toRombel || '—'}`}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.reason || 'Pembaruan Rombel'}
                        {item.academicYear ? ` · TA ${item.academicYear}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {formatTimestamp(item.changedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {activeTab === 'absensi' && (
        <div className="space-y-3">
          {loadingAttendance ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D63D8]" />
              Memuat rekap kehadiran dan ekstrakurikuler...
            </div>
          ) : attendanceSummary ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                  <div className="text-[11px] font-bold text-emerald-700">Hadir (H)</div>
                  <div className="text-lg font-extrabold text-emerald-900 tabular-nums">
                    {attendanceSummary.totals.H}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
                  <div className="text-[11px] font-bold text-amber-800">Sakit (S)</div>
                  <div className="text-lg font-extrabold text-amber-950 tabular-nums">
                    {attendanceSummary.totals.S}
                  </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5">
                  <div className="text-[11px] font-bold text-blue-800">Izin (I)</div>
                  <div className="text-lg font-extrabold text-blue-950 tabular-nums">
                    {attendanceSummary.totals.I}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
                  <div className="text-[11px] font-bold text-rose-700">Alpa (A)</div>
                  <div className="text-lg font-extrabold text-rose-900 tabular-nums">
                    {attendanceSummary.totals.A}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                  <div className="text-[11px] font-bold text-slate-600">% Kehadiran</div>
                  <div className="text-lg font-extrabold text-[#17325C] tabular-nums">
                    {attendanceSummary.totals.percentage}%
                  </div>
                </div>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-200">
                  <h3 className="text-xs font-extrabold text-[#17325C]">
                    Ekstrakurikuler Yang Diikuti ({attendanceSummary.extracurriculars.length})
                  </h3>
                </div>
                {attendanceSummary.extracurriculars.length === 0 ? (
                  <p className="px-3.5 py-4 text-xs text-slate-500">
                    Siswa belum terdaftar pada kegiatan ekstrakurikuler.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {attendanceSummary.extracurriculars.map((ex) => (
                      <div
                        key={ex.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{ex.name}</div>
                          <div className="text-[11px] text-slate-500">
                            Pembina: {ex.pembinaName || '-'}
                            {ex.schedule ? ` · ${ex.schedule}` : ''}
                          </div>
                        </div>
                        <div className="text-[11px] font-bold text-[#17325C] tabular-nums">
                          H:{ex.H} · S:{ex.S} · I:{ex.I} · A:{ex.A} ({ex.percentage}%)
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-200">
                  <h3 className="text-xs font-extrabold text-[#17325C]">
                    Catatan Kehadiran Terbaru ({attendanceSummary.records.length})
                  </h3>
                </div>
                {attendanceSummary.records.length === 0 ? (
                  <p className="px-3.5 py-4 text-xs text-slate-500">
                    Belum ada catatan absensi tersimpan.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {attendanceSummary.records.slice(0, 30).map((rec, i) => (
                      <div
                        key={`${rec.targetType}-${rec.date}-${i}`}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-slate-800">
                            {formatDateId(rec.date)}
                          </span>{' '}
                          <span className="text-slate-500">
                            · {rec.targetType === 'EXTRACURRICULAR' ? `Ekskul ${rec.targetName}` : `Kelas ${rec.targetName}`}
                          </span>
                          {rec.note && (
                            <span className="block text-[11px] text-slate-500">
                              Ket: {rec.note}
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-[#17325C]">
                          {rec.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 text-center">
              Ringkasan kehadiran tidak tersedia.
            </p>
          )}
        </div>
      )}

      {activeTab === 'rapor' && (
        <div className="space-y-3">
          {loadingRapor ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat nilai rapor siswa...</span>
            </div>
          ) : raporEntries.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Belum ada nilai rapor yang tersimpan atau diimpor untuk siswa ini.
            </div>
          ) : (
            raporEntries.map((entry) => {
              const scored = entry.subjects.filter((s) => s.finalScore !== null);
              const avg =
                scored.length > 0
                  ? (
                      scored.reduce((a, b) => a + (b.finalScore || 0), 0) /
                      scored.length
                    ).toFixed(1)
                  : '-';
              return (
                <section
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-[#F3F5EF] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-extrabold text-[#1B3429]">
                      TA {entry.academicYear} · Semester {entry.semester} · Kelas{' '}
                      {entry.rombel || student.rombelSaatIni}
                    </div>
                    <div className="text-[11px] font-bold text-[#1F6347] tabular-nums">
                      Rata-rata: {avg}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                          <th className="py-2 px-3">Mata Pelajaran</th>
                          <th className="py-2 px-2 w-20 text-center">Kode</th>
                          <th className="py-2 px-2 w-20 text-center">Nilai</th>
                          <th className="py-2 px-2 w-20 text-center">Predikat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {entry.subjects.map((s, idx) => (
                          <tr key={`${s.subjectKey || s.subjectName}-${idx}`}>
                            <td className="py-1.5 px-3 font-semibold text-slate-800">
                              {s.subjectName}
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-500">
                              {s.subjectCode || '-'}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold tabular-nums text-[#1B3429]">
                              {s.finalScore ?? '-'}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#1F6347]">
                              {s.predicate || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(entry.attendanceSnapshot ||
                    (entry.extracurricularScores &&
                      entry.extracurricularScores.length > 0)) && (
                    <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {entry.attendanceSnapshot && (
                        <div>
                          <span className="font-bold text-slate-700">Ketidakhadiran: </span>
                          <span className="tabular-nums">
                            Sakit {entry.attendanceSnapshot.sakit ?? '-'} · Izin{' '}
                            {entry.attendanceSnapshot.izin ?? '-'} · Alpa{' '}
                            {entry.attendanceSnapshot.alpa ?? '-'}
                          </span>
                        </div>
                      )}
                      {entry.extracurricularScores &&
                        entry.extracurricularScores.length > 0 && (
                          <div>
                            <span className="font-bold text-slate-700">Ekskul: </span>
                            <span>
                              {entry.extracurricularScores
                                .map((e) => `${e.name} (${e.predicate})`)
                                .join(', ')}
                            </span>
                          </div>
                        )}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}
    </ModalShell>
  );
};
