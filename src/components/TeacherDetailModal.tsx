import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Download,
  FileClock,
  FileText,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { UserRole } from '../types/auth';
import type { TeacherRecord } from '../types/teacher';
import {
  buildTeacherCareerShareText,
  getTeacherCareerSummary,
} from '../lib/teacherCareer';
import { downloadWorkbookXlsx } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface TeacherDetailModalProps {
  teacher: TeacherRecord;
  userRole: UserRole;
  onClose: () => void;
  onEdit?: () => void;
  onOpenLinkModal?: () => void;
  onOpenKgbProfile?: () => void;
  onCreateAssignmentLetter?: () => void;
  onCreateSppd?: () => void;
}

type TeacherTabId = 'ringkasan' | 'identitas' | 'kepegawaian' | 'administrasi';

const TABS: Array<{ id: TeacherTabId; label: string }> = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'identitas', label: 'Identitas & Kontak' },
  { id: 'kepegawaian', label: 'Kepegawaian' },
  { id: 'administrasi', label: 'Administrasi & Bank' },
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

export const TeacherDetailModal: React.FC<TeacherDetailModalProps> = ({
  teacher,
  userRole,
  onClose,
  onEdit,
  onOpenLinkModal,
  onOpenKgbProfile,
  onCreateAssignmentLetter,
  onCreateSppd,
}) => {
  const [activeTab, setActiveTab] = useState<TeacherTabId>('ringkasan');
  const [waOpen, setWaOpen] = useState(false);
  const isOperator = userRole === 'OPERATOR';
  const career = useMemo(() => getTeacherCareerSummary(teacher), [teacher]);

  const handleDownloadDetailXlsx = () => {
    const safeName = teacher.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'ptk';
    downloadWorkbookXlsx({
      filename: `biodata-${safeName}.xlsx`,
      sheets: [
        {
          name: 'Biodata & Masa Kerja',
          title: `BIODATA KEPEGAWAIAN - ${teacher.nama}`,
          subtitle: `Kategori: ${career.roleCategory === 'TENDIK' ? 'Tendik' : 'Guru'}`,
          headers: ['Kolom', 'Nilai'],
          rows: [
            ['Nama Lengkap', teacher.nama],
            ['NIP', teacher.nip || '-'],
            ['NUPTK', teacher.nuptk || '-'],
            ['Jenis Kelamin', genderLabel(teacher.jk)],
            ['Tempat, Tanggal Lahir', birthInfo || '-'],
            ['Jabatan / PTK', teacher.jabatan || teacher.jenisPtk || '-'],
            ['Status Kepegawaian', teacher.statusKepegawaian || '-'],
            ['Pangkat / Golongan', teacher.pangkatGolongan || '-'],
            ['Unit Kerja', teacher.unitKerja || '-'],
            ['SK Awal Pertama', career.skAwal ? `${career.skAwal.periodLabel} (${career.skAwal.sourceLabel})` : '-'],
            ['Masa Kerja Otomatis', career.masaKerja ? career.masaKerja.longLabel : '-'],
            ['Batas Usia Pensiun (BUP)', career.pensiun ? `${career.pensiun.bup} Tahun` : '-'],
            ['Bulan & Tahun Pensiun', career.pensiun ? `${career.pensiun.pensiunLabel} (${career.pensiun.sisaLabel})` : '-'],
            ['Pendidikan Terakhir', teacher.pendidikanTerakhir || '-'],
            ['No. HP / Telepon', teacher.hp || teacher.telepon || '-'],
            ['Email', teacher.email || '-'],
            ['Alamat Lengkap', fullAddress || '-'],
          ],
        },
      ],
    });
  };

  const birthInfo = [
    teacher.tempatLahir,
    teacher.tanggalLahir ? formatDateId(teacher.tanggalLahir) : '',
  ]
    .filter(Boolean)
    .join(', ');

  const rtRw = [teacher.rt, teacher.rw].filter(Boolean).join('/');
  const fullAddress = [
    teacher.alamatJalan,
    rtRw ? `RT/RW ${rtRw}` : '',
    teacher.namaDusun,
    teacher.desaKelurahan,
    teacher.kecamatan,
    teacher.kodePos,
  ]
    .filter(Boolean)
    .join(', ');

  const subHeaderTabs = (
    <div className="flex items-center gap-1.5 overflow-x-auto px-4 sm:px-5 py-2 bg-slate-50/80">
      {TABS.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#1D63D8] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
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
      <div className="flex flex-wrap items-center gap-2">
        {isOperator && onOpenKgbProfile && (
          <button
            type="button"
            onClick={onOpenKgbProfile}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <FileClock className="w-3.5 h-3.5" />
            Riwayat SK KGB
          </button>
        )}
        {isOperator && onCreateAssignmentLetter && (
          <button
            type="button"
            onClick={onCreateAssignmentLetter}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-xs font-bold text-indigo-700 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <FileText className="w-3.5 h-3.5" />
            Buat Surat Tugas
          </button>
        )}
        {isOperator && onCreateSppd && (
          <button
            type="button"
            onClick={onCreateSppd}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-xs font-bold text-amber-800 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <MapPin className="w-3.5 h-3.5" />
            Buat SPPD
          </button>
        )}
        {isOperator && onOpenLinkModal && (
          <button
            type="button"
            onClick={onOpenLinkModal}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-blue-700 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Link2 className="w-3.5 h-3.5" />
            {teacher.linkedAccountId ? 'Ubah Tautan Akun' : 'Hubungkan Akun'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
        <button
          type="button"
          onClick={handleDownloadDetailXlsx}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap min-h-[40px]"
        >
          <Download className="w-3.5 h-3.5 text-[#1D63D8]" />
          Download (.xlsx)
        </button>
        <button
          type="button"
          onClick={() => setWaOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer whitespace-nowrap min-h-[40px]"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Bagikan WA
        </button>
        {isOperator && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Data
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap min-h-[40px]"
        >
          Tutup
        </button>
      </div>
    </div>
  );

  return (
    <ModalShell
      onClose={onClose}
      title={teacher.nama}
      titleId="teacher-detail-title"
      closeLabel="Tutup detail guru"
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
          NIP <strong className="font-mono">{teacher.nip || '—'}</strong> · NUPTK{' '}
          <strong className="font-mono">{teacher.nuptk || '—'}</strong> ·{' '}
          <strong>{teacher.jabatan || teacher.jenisPtk || 'Guru'}</strong>
        </span>
      }
      subHeader={subHeaderTabs}
      footer={footerActions}
    >
      {/* Status Tautan Akun Login */}
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1D63D8] shrink-0" />
          <span className="font-semibold text-slate-700">Akun Login:</span>
          {teacher.linkedAccountId ? (
            <span className="font-bold text-emerald-700">
              Terhubung ({teacher.linkedAccountUsername || 'Aktif'})
            </span>
          ) : (
            <span className="font-semibold text-slate-500">
              Belum Dihubungkan
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-500 tabular-nums">
          Diperbarui: {formatTimestamp(teacher.updatedAt)}
        </span>
      </div>

      {!isOperator && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
          Demi perlindungan data pribadi PTK, kolom sensitif (NIK, No KK, NPWP,
          Nomor Rekening Bank, NIP Suami/Istri, Karpeg, Karis/Karsu) disamarkan
          untuk peran Guru.
        </div>
      )}

      {activeTab === 'ringkasan' && (
        <>
          <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-emerald-50/60 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-start gap-2.5">
              <CalendarClock className="w-4 h-4 text-[#1D63D8] mt-0.5 shrink-0" />
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block">
                  SK Pertama Keluar
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                  {career.skAwal ? career.skAwal.periodLabel : 'Belum diisi'}
                </span>
                {career.skAwal && (
                  <span className="text-[10px] text-slate-500 block">
                    {career.skAwal.sourceLabel}
                  </span>
                )}
              </div>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block">
                Masa Kerja Otomatis
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums">
                {career.masaKerja ? career.masaKerja.longLabel : '—'}
              </span>
              <span className="text-[10px] text-slate-500 block">
                Kategori: {career.roleCategory === 'TENDIK' ? 'Tendik' : 'Guru'}
              </span>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block">
                Estimasi Pensiun (BUP {career.pensiun?.bup ?? (career.roleCategory === 'TENDIK' ? 58 : 60)} thn)
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-amber-800">
                {career.pensiun ? career.pensiun.pensiunLabel : 'Tanggal lahir kosong'}
              </span>
              {career.pensiun && (
                <span className="text-[10px] font-semibold text-slate-600 block">
                  {career.pensiun.sisaLabel} · {career.pensiun.statusLabel}
                </span>
              )}
            </div>
          </div>

          <DetailGroup title="Ringkasan Identitas & Kepegawaian">
            <FieldCell label="Nama Lengkap" value={teacher.nama} />
            <FieldCell label="Jabatan / PTK" value={teacher.jabatan || teacher.jenisPtk} />
            <FieldCell label="Status Kepegawaian" value={teacher.statusKepegawaian} />
            <FieldCell label="NIP" value={teacher.nip} mono />
            <FieldCell label="NUPTK" value={teacher.nuptk} mono />
            <FieldCell label="Pangkat / Golongan" value={teacher.pangkatGolongan} />
            <FieldCell label="Jenis Kelamin" value={genderLabel(teacher.jk)} />
            <FieldCell label="Tempat, Tanggal Lahir" value={birthInfo} />
            <FieldCell label="Pendidikan Terakhir" value={teacher.pendidikanTerakhir} />
            <FieldCell label="Unit Kerja / Sekolah" value={teacher.unitKerja} />
            <FieldCell
              label="TMT Bekerja"
              value={formatDateId(teacher.tmtBekerja || '')}
              mono
            />
            <FieldCell label="Kelas yang Dipegang" value={teacher.assignedClass} />
          </DetailGroup>

          <DetailGroup title="Kontak & Catatan">
            <FieldCell label="No. HP / Telepon" value={teacher.hp || teacher.telepon} mono />
            <FieldCell label="Email" value={teacher.email} />
            <FieldCell label="Tugas Tambahan" value={teacher.tugasTambahan} />
            <FieldCell label="Alamat Lengkap" value={fullAddress} fullWidth />
            {teacher.catatan && (
              <FieldCell label="Catatan Tambahan" value={teacher.catatan} fullWidth />
            )}
          </DetailGroup>
        </>
      )}

      {activeTab === 'identitas' && (
        <>
          <DetailGroup title="A. Identitas Guru">
            <FieldCell label="No" value={teacher.no} mono />
            <FieldCell label="Nama Lengkap" value={teacher.nama} />
            <FieldCell label="NUPTK" value={teacher.nuptk} mono />
            <FieldCell label="NIP" value={teacher.nip} mono />
            <FieldCell label="Jenis Kelamin" value={genderLabel(teacher.jk)} />
            <FieldCell label="Tempat Lahir" value={teacher.tempatLahir} />
            <FieldCell label="Tanggal Lahir" value={formatDateId(teacher.tanggalLahir)} mono />
            <FieldCell label="Status Kepegawaian" value={teacher.statusKepegawaian} />
            <FieldCell label="Jenis PTK" value={teacher.jenisPtk} />
            <FieldCell label="Jabatan" value={teacher.jabatan || teacher.jenisPtk} />
            <FieldCell label="Pendidikan Terakhir" value={teacher.pendidikanTerakhir} />
            <FieldCell label="Agama" value={teacher.agama} />
            <FieldCell label="Kelas yang Dipegang" value={teacher.assignedClass} />
          </DetailGroup>

          <DetailGroup title="B. Alamat dan Kontak">
            <FieldCell label="Alamat Jalan" value={teacher.alamatJalan} fullWidth />
            <FieldCell label="RT" value={teacher.rt} mono />
            <FieldCell label="RW" value={teacher.rw} mono />
            <FieldCell label="Nama Dusun" value={teacher.namaDusun} />
            <FieldCell label="Desa / Kelurahan" value={teacher.desaKelurahan} />
            <FieldCell label="Kecamatan" value={teacher.kecamatan} />
            <FieldCell label="Kode Pos" value={teacher.kodePos} mono />
            <FieldCell label="Telepon" value={teacher.telepon} mono />
            <FieldCell label="HP" value={teacher.hp} mono />
            <FieldCell label="Email" value={teacher.email} />
          </DetailGroup>
        </>
      )}

      {activeTab === 'kepegawaian' && (
        <DetailGroup title="C. Data Kepegawaian, Masa Kerja & Pensiun">
          <FieldCell label="Status Kepegawaian" value={teacher.statusKepegawaian} />
          <FieldCell label="Pangkat / Golongan" value={teacher.pangkatGolongan} />
          <FieldCell label="Jabatan" value={teacher.jabatan || teacher.jenisPtk} />
          <FieldCell
            label="SK Awal Pertama (Bln/Thn)"
            value={career.skAwal ? `${career.skAwal.periodLabel} (${career.skAwal.sourceLabel})` : ''}
          />
          <FieldCell
            label="Masa Kerja Otomatis"
            value={career.masaKerja ? career.masaKerja.longLabel : ''}
          />
          <FieldCell
            label="Perkiraan Bulan & Tahun Pensiun"
            value={
              career.pensiun
                ? `${career.pensiun.pensiunLabel} (BUP ${career.pensiun.bup} thn · ${career.pensiun.sisaLabel})`
                : ''
            }
          />
          <FieldCell label="Unit Kerja / Sekolah" value={teacher.unitKerja} />
          <FieldCell label="TMT Bekerja" value={formatDateId(teacher.tmtBekerja || '')} mono />
          <FieldCell label="Tugas Tambahan" value={teacher.tugasTambahan} />
          <FieldCell label="SK CPNS" value={teacher.skCpns} mono />
          <FieldCell label="Tanggal CPNS" value={formatDateId(teacher.tanggalCpns)} mono />
          <FieldCell label="SK Pengangkatan" value={teacher.skPengangkatan} mono />
          <FieldCell label="TMT Pengangkatan" value={formatDateId(teacher.tmtPengangkatan)} mono />
          <FieldCell label="Lembaga Pengangkatan" value={teacher.lembagaPengangkatan} />
          <FieldCell label="Sumber Gaji" value={teacher.sumberGaji} />
          <FieldCell label="TMT PNS" value={formatDateId(teacher.tmtPns)} mono />
        </DetailGroup>
      )}

      {activeTab === 'administrasi' && (
        <>
          <DetailGroup title="D1. Keluarga & Sertifikasi">
            <FieldCell label="Nama Ibu Kandung" value={teacher.namaIbuKandung} />
            <FieldCell label="Status Perkawinan" value={teacher.statusPerkawinan} />
            <FieldCell label="Nama Suami / Istri" value={teacher.namaSuamiIstri} />
            <FieldCell label="NIP Suami / Istri" value={teacher.nipSuamiIstri} mono />
            <FieldCell label="Pekerjaan Suami / Istri" value={teacher.pekerjaanSuamiIstri} />
            <FieldCell label="Sudah Lisensi" value={teacher.sudahLisensi} />
            <FieldCell label="Kepala Sekolah" value={teacher.kepalaSekolah} />
            <FieldCell
              label="Diklat Kepengawasan"
              value={teacher.pernahDiklatKepengawasan}
            />
            <FieldCell label="Keahlian Braille" value={teacher.keahlianBraille} />
            <FieldCell label="Bahasa Isyarat" value={teacher.keahlianBahasaIsyarat} />
          </DetailGroup>

          <DetailGroup title="D2. Identitas Pajak, Bank & Catatan">
            <FieldCell label="NIK" value={teacher.nik} mono />
            <FieldCell label="No KK" value={teacher.noKk} mono />
            <FieldCell label="NPWP" value={teacher.npwp} mono />
            <FieldCell label="Nama Wajib Pajak" value={teacher.namaWajibPajak} />
            <FieldCell label="Kewarganegaraan" value={teacher.kewarganegaraan} />
            <FieldCell label="Bank" value={teacher.bank} />
            <FieldCell label="No. Rekening Bank" value={teacher.nomorRekeningBank} mono />
            <FieldCell label="Rekening Atas Nama" value={teacher.rekeningAtasNama} />
            <FieldCell label="Karpeg" value={teacher.karpeg} mono />
            <FieldCell label="Karis / Karsu" value={teacher.karisKarsu} mono />
            <FieldCell label="NUKS" value={teacher.nuks} mono />
            <FieldCell label="Lintang" value={teacher.lintang} mono />
            <FieldCell label="Bujur" value={teacher.bujur} mono />
            <FieldCell label="Catatan Tambahan" value={teacher.catatan} fullWidth />
          </DetailGroup>
        </>
      )}
      <WhatsAppShareModal
        isOpen={waOpen}
        onClose={() => setWaOpen(false)}
        payload={{
          title: `Data Kepegawaian ${teacher.nama}`,
          subtitle: `${career.roleCategory === 'TENDIK' ? 'Tendik' : 'Guru'} · ${teacher.jabatan || teacher.jenisPtk || ''}`,
          defaultPhone: teacher.hp || teacher.telepon || '',
          message: buildTeacherCareerShareText(teacher, teacher.unitKerja),
          downloadFilename: `info-kepegawaian-${teacher.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        }}
      />
    </ModalShell>
  );
};
