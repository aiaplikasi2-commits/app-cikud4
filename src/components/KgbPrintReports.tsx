import React from 'react';
import { Printer, X } from 'lucide-react';
import type { SchoolSettings } from '../types/settings';
import type { TeacherListItem, TeacherRecord } from '../types/teacher';
import type { KgbRecord, KgbTeacherSummary } from '../types/kgb';
import { resolveApiUrl } from '../lib/authApi';
import { getTeacherCareerSummary } from '../lib/teacherCareer';

export type KgbPrintReportKind =
  | 'profil-guru'
  | 'riwayat-kgb'
  | 'daftar-guru'
  | 'rekap-gaji';

export type KgbPrintRequest =
  | {
      kind: 'profil-guru';
      teacher: TeacherRecord;
      summary: KgbTeacherSummary;
    }
  | {
      kind: 'riwayat-kgb';
      teacher: TeacherRecord;
      records: KgbRecord[];
      summary: KgbTeacherSummary;
    }
  | {
      kind: 'daftar-guru';
      teachers: TeacherListItem[];
      teacherSummaries: Record<string, KgbTeacherSummary>;
      customTitle?: string;
    }
  | {
      kind: 'rekap-gaji';
      teachers: TeacherListItem[];
      teacherSummaries: Record<string, KgbTeacherSummary>;
    };

interface KgbPrintReportsProps {
  request: KgbPrintRequest;
  settings: SchoolSettings;
  onClose: () => void;
}

function formatDateId(val?: string | null): string {
  if (!val) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!match) return val;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function formatRupiah(val?: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);
}

function formatTodayId(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

const SchoolKopHeader: React.FC<{ settings: SchoolSettings }> = ({ settings }) => {
  const kopUrl = settings.files?.kop?.url
    ? resolveApiUrl(settings.files.kop.url)
    : '';
  const logoUrl = settings.files?.logo?.url
    ? resolveApiUrl(settings.files.logo.url)
    : '';

  if (kopUrl) {
    return (
      <div className="mb-4 border-b-2 border-slate-900 pb-2">
        <img
          src={kopUrl}
          alt="Kop Sekolah"
          className="w-full max-h-32 object-contain mx-auto"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-3 mb-4">
      {logoUrl && (
        <img
          src={logoUrl}
          alt="Logo Sekolah"
          className="w-16 h-16 object-contain shrink-0"
        />
      )}
      <div className="flex-1 text-center">
        {settings.identity?.department && (
          <p className="text-xs font-bold uppercase tracking-wide text-slate-800">
            {settings.identity.department}
          </p>
        )}
        <h2 className="text-lg font-extrabold uppercase tracking-wide text-slate-900">
          {settings.identity?.schoolName || 'SDN CIKETINGUDIK 4'}
        </h2>
        <p className="text-xs text-slate-700">
          {[settings.identity?.city, settings.identity?.academicYear ? `Tahun Ajaran ${settings.identity.academicYear}` : '']
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </div>
  );
};

const PrincipalSignatureBlock: React.FC<{ settings: SchoolSettings }> = ({
  settings,
}) => {
  const ttdUrl = settings.files?.ttd?.url
    ? resolveApiUrl(settings.files.ttd.url)
    : '';
  const stempelUrl = settings.files?.stempel?.url
    ? resolveApiUrl(settings.files.stempel.url)
    : '';

  return (
    <div className="mt-8 flex justify-end break-inside-avoid">
      <div className="w-64 text-xs text-slate-900">
        <p>
          {settings.identity?.city ? `${settings.identity.city}, ` : ''}
          {formatTodayId()}
        </p>
        <p className="font-semibold">
          {settings.principal?.position || 'Kepala Sekolah'}
        </p>

        <div className="relative h-20 my-1 flex items-center">
          {stempelUrl && (
            <img
              src={stempelUrl}
              alt="Stempel Sekolah"
              className="h-16 w-16 object-contain opacity-85 -mr-4"
            />
          )}
          {ttdUrl && (
            <img
              src={ttdUrl}
              alt="Tanda Tangan Kepala Sekolah"
              className="h-16 max-w-[140px] object-contain"
            />
          )}
        </div>

        <p className="font-bold underline">
          {settings.principal?.name || '................................'}
        </p>
        {settings.principal?.nip && <p>NIP. {settings.principal.nip}</p>}
      </div>
    </div>
  );
};

export const KgbPrintReports: React.FC<KgbPrintReportsProps> = ({
  request,
  settings,
  onClose,
}) => {
  const reportTitle =
    request.kind === 'profil-guru'
      ? `Profil Pegawai - ${request.teacher.nama}`
      : request.kind === 'riwayat-kgb'
        ? `Riwayat SK KGB - ${request.teacher.nama}`
        : request.kind === 'daftar-guru'
          ? request.customTitle || 'Daftar Data Guru & Tendik'
          : 'Rekap Gaji Pokok Terakhir Guru';

  const totalGajiPokokRekap =
    request.kind === 'rekap-gaji'
      ? request.teachers.reduce((acc, t) => {
          const latest = request.teacherSummaries[t.id]?.latestKgb;
          return acc + (latest ? latest.gajiPokokSesudah : 0);
        }, 0)
      : 0;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-4 px-3 sm:px-6 print:p-0">
      {/* Bar Kontrol Cetak (Tersembunyi Saat Print) */}
      <div className="print-hidden max-w-4xl mx-auto mb-4 rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-[#17325C]">
            Pratinjau Cetak: {reportTitle}
          </h2>
          <p className="text-xs text-slate-500">
            Siap dicetak pada ukuran kertas A4.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
            Kembali
          </button>
        </div>
      </div>

      {/* Lembar A4 */}
      <article className="print-sheet max-w-4xl mx-auto bg-white border border-slate-200 shadow-sm rounded-2xl p-6 sm:p-10 text-slate-900">
        <SchoolKopHeader settings={settings} />

        {request.kind === 'profil-guru' && (
          <div>
            <div className="text-center mb-5">
              <h1 className="text-base font-extrabold uppercase tracking-wide underline">
                PROFIL IDENTITAS GURU
              </h1>
            </div>

            <table className="w-full text-xs border-collapse mb-5">
              <tbody>
                {[
                  ['Nama Lengkap Guru', request.teacher.nama],
                  ['NIP', request.teacher.nip || '—'],
                  ['NUPTK', request.teacher.nuptk || '—'],
                  [
                    'Tempat, Tanggal Lahir',
                    [
                      request.teacher.tempatLahir,
                      formatDateId(request.teacher.tanggalLahir),
                    ]
                      .filter((x) => x && x !== '—')
                      .join(', ') || '—',
                  ],
                  [
                    'Jenis Kelamin',
                    request.teacher.jk === 'L'
                      ? 'Laki-laki'
                      : request.teacher.jk === 'P'
                        ? 'Perempuan'
                        : request.teacher.jk || '—',
                  ],
                  [
                    'Pangkat / Golongan',
                    request.summary.latestKgb?.golonganSesudah ||
                      request.teacher.pangkatGolongan ||
                      '—',
                  ],
                  [
                    'Jabatan',
                    request.teacher.jabatan || request.teacher.jenisPtk || '—',
                  ],
                  [
                    'Status Kepegawaian',
                    request.teacher.statusKepegawaian || '—',
                  ],
                  [
                    'Unit Kerja / Sekolah',
                    request.teacher.unitKerja ||
                      settings.identity?.schoolName ||
                      '—',
                  ],
                  [
                    'SK Awal & Masa Kerja Otomatis',
                    (() => {
                      const c = getTeacherCareerSummary(request.teacher);
                      return `${c.skAwal ? c.skAwal.periodLabel : '—'} · ${c.masaKerja ? c.masaKerja.longLabel : '—'}`;
                    })(),
                  ],
                  [
                    'Estimasi Pensiun',
                    (() => {
                      const c = getTeacherCareerSummary(request.teacher);
                      return c.pensiun
                        ? `${c.pensiun.pensiunLabel} (BUP ${c.pensiun.bup} thn · ${c.pensiun.sisaLabel})`
                        : '—';
                    })(),
                  ],
                  [
                    'TMT Bekerja',
                    formatDateId(
                      request.teacher.tmtBekerja ||
                        request.teacher.tmtPengangkatan ||
                        ''
                    ),
                  ],
                  [
                    'Pendidikan Terakhir',
                    request.teacher.pendidikanTerakhir || '—',
                  ],
                  [
                    'Nomor Telepon / HP',
                    [request.teacher.telepon, request.teacher.hp]
                      .filter(Boolean)
                      .join(' / ') || '—',
                  ],
                  [
                    'Alamat',
                    [
                      request.teacher.alamatJalan,
                      request.teacher.desaKelurahan,
                      request.teacher.kecamatan,
                    ]
                      .filter(Boolean)
                      .join(', ') || '—',
                  ],
                  ['Catatan Tambahan', request.teacher.catatan || '—'],
                ].map(([label, val]) => (
                  <tr key={label} className="border-b border-slate-200">
                    <td className="py-1.5 pr-3 font-semibold text-slate-700 w-52 align-top">
                      {label}
                    </td>
                    <td className="py-1.5 w-3 align-top">:</td>
                    <td className="py-1.5 font-medium text-slate-900">{val}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {request.summary.latestKgb && (
              <div className="border border-slate-300 rounded-lg p-3.5 bg-slate-50/70 mb-4 break-inside-avoid">
                <h3 className="text-xs font-extrabold uppercase text-slate-800 mb-2">
                  Status Kenaikan Gaji Berkala (KGB) Terakhir
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Nomor SK</span>
                    <strong>{request.summary.latestKgb.nomorSk}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">TMT KGB</span>
                    <strong>{formatDateId(request.summary.latestKgb.tmtKgb)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Gaji Pokok Terakhir</span>
                    <strong className="tabular-nums">
                      {formatRupiah(request.summary.latestKgb.gajiPokokSesudah)}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {request.kind === 'riwayat-kgb' && (
          <div>
            <div className="text-center mb-5">
              <h1 className="text-base font-extrabold uppercase tracking-wide underline">
                RIWAYAT SK KENAIKAN GAJI BERKALA (KGB)
              </h1>
            </div>

            <div className="mb-4 border border-slate-300 rounded-lg p-3.5 text-xs">
              <h3 className="font-extrabold uppercase text-slate-800 mb-2">
                IDENTITAS GURU
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                <div>
                  Nama Lengkap: <strong>{request.teacher.nama}</strong>
                </div>
                <div>
                  NIP: <strong>{request.teacher.nip || '—'}</strong>
                </div>
                <div>
                  Jabatan:{' '}
                  <strong>
                    {request.teacher.jabatan || request.teacher.jenisPtk || '—'}
                  </strong>
                </div>
                <div>
                  Pangkat / Golongan:{' '}
                  <strong>
                    {request.summary.latestKgb?.golonganSesudah ||
                      request.teacher.pangkatGolongan ||
                      '—'}
                  </strong>
                </div>
                <div>
                  Status Kepegawaian:{' '}
                  <strong>{request.teacher.statusKepegawaian || '—'}</strong>
                </div>
                <div>
                  Unit Kerja:{' '}
                  <strong>
                    {request.teacher.unitKerja ||
                      settings.identity?.schoolName ||
                      '—'}
                  </strong>
                </div>
              </div>
            </div>

            {request.summary.latestKgb && (
              <div className="mb-4 border border-slate-400 rounded-lg p-3.5 bg-slate-50 text-xs">
                <h3 className="font-extrabold uppercase text-slate-900 mb-1.5">
                  GAJI TERAKHIR
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <span className="text-slate-500 block">Nomor SK</span>
                    <strong>{request.summary.latestKgb.nomorSk}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">TMT KGB</span>
                    <strong>{formatDateId(request.summary.latestKgb.tmtKgb)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Golongan</span>
                    <strong>{request.summary.latestKgb.golonganSesudah || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Gaji Pokok Terakhir</span>
                    <strong className="tabular-nums">
                      {formatRupiah(request.summary.latestKgb.gajiPokokSesudah)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <h3 className="text-xs font-extrabold uppercase text-slate-800 mb-2">
              RIWAYAT KENAIKAN GAJI BERKALA ({request.records.length} SK)
            </h3>
            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-400 px-2 py-1.5">No</th>
                  <th className="border border-slate-400 px-2 py-1.5">Nomor SK</th>
                  <th className="border border-slate-400 px-2 py-1.5">Tanggal SK</th>
                  <th className="border border-slate-400 px-2 py-1.5">TMT KGB</th>
                  <th className="border border-slate-400 px-2 py-1.5">Golongan</th>
                  <th className="border border-slate-400 px-2 py-1.5">Masa Kerja</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">
                    Gaji Pokok
                  </th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">
                    Kenaikan
                  </th>
                  <th className="border border-slate-400 px-2 py-1.5">
                    Pejabat Penetap
                  </th>
                </tr>
              </thead>
              <tbody>
                {request.records.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="border border-slate-400 px-3 py-4 text-center text-slate-500"
                    >
                      Belum ada riwayat SK Kenaikan Gaji Berkala yang tercatat.
                    </td>
                  </tr>
                ) : (
                  request.records.map((rec, idx) => (
                    <tr key={rec.id} className="break-inside-avoid">
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 font-semibold">
                        {rec.nomorSk}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {formatDateId(rec.tanggalSk)}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums font-semibold">
                        {formatDateId(rec.tmtKgb)}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {rec.golonganSebelum &&
                        rec.golonganSebelum !== rec.golonganSesudah
                          ? `${rec.golonganSebelum} → ${rec.golonganSesudah}`
                          : rec.golonganSesudah || '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {rec.masaKerjaTahun} th {rec.masaKerjaBulan} bln
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums font-semibold">
                        {formatRupiah(rec.gajiPokokSesudah)}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums">
                        {rec.persentaseKenaikan}%
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {rec.pejabatPenetap || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {request.kind === 'daftar-guru' && (
          <div>
            <div className="text-center mb-4">
              <h1 className="text-base font-extrabold uppercase tracking-wide underline">
                {request.customTitle || 'DAFTAR DATA GURU & TENAGA KEPENDIDIKAN'}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Jumlah Tercatat: {request.teachers.length} orang
              </p>
            </div>

            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-400 px-2 py-1.5">No</th>
                  <th className="border border-slate-400 px-2 py-1.5">Nama Lengkap</th>
                  <th className="border border-slate-400 px-2 py-1.5">NIP / NUPTK</th>
                  <th className="border border-slate-400 px-2 py-1.5">Jabatan</th>
                  <th className="border border-slate-400 px-2 py-1.5">SK Awal</th>
                  <th className="border border-slate-400 px-2 py-1.5">Masa Kerja</th>
                  <th className="border border-slate-400 px-2 py-1.5">Estimasi Pensiun</th>
                  <th className="border border-slate-400 px-2 py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {request.teachers.map((t, idx) => {
                  const career = getTeacherCareerSummary(t);
                  return (
                    <tr key={t.id} className="break-inside-avoid">
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 font-semibold">
                        {t.nama}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 font-mono">
                        {t.nip || t.nuptk || '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {t.jabatan || t.jenisPtk || '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {career.skAwal ? career.skAwal.periodLabel : '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums font-semibold">
                        {career.masaKerja ? career.masaKerja.label : '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {career.pensiun
                          ? `${career.pensiun.pensiunLabel} (${career.pensiun.bup} thn)`
                          : '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {t.statusKepegawaian || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {request.kind === 'rekap-gaji' && (
          <div>
            <div className="text-center mb-4">
              <h1 className="text-base font-extrabold uppercase tracking-wide underline">
                REKAPITULASI GAJI POKOK TERAKHIR GURU (KGB)
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Rekapitulasi administratif berdasarkan SK Kenaikan Gaji Berkala terakhir yang tersimpan
              </p>
            </div>

            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-400 px-2 py-1.5">No</th>
                  <th className="border border-slate-400 px-2 py-1.5">Nama Guru</th>
                  <th className="border border-slate-400 px-2 py-1.5">NIP</th>
                  <th className="border border-slate-400 px-2 py-1.5">Golongan</th>
                  <th className="border border-slate-400 px-2 py-1.5">Nomor SK Terakhir</th>
                  <th className="border border-slate-400 px-2 py-1.5">TMT KGB</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">
                    Gaji Pokok Terakhir
                  </th>
                  <th className="border border-slate-400 px-2 py-1.5">
                    Estimasi KGB Berikutnya
                  </th>
                </tr>
              </thead>
              <tbody>
                {request.teachers.map((t, idx) => {
                  const sum = request.teacherSummaries[t.id];
                  const latest = sum?.latestKgb || null;
                  return (
                    <tr key={t.id} className="break-inside-avoid">
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 font-semibold">
                        {t.nama}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 font-mono">
                        {t.nip || '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {latest?.golonganSesudah || t.pangkatGolongan || '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5">
                        {latest?.nomorSk || 'Belum Ada SK'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {latest ? formatDateId(latest.tmtKgb) : '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums font-semibold">
                        {latest ? formatRupiah(latest.gajiPokokSesudah) : '—'}
                      </td>
                      <td className="border border-slate-400 px-2 py-1.5 tabular-nums">
                        {sum?.nextKgbDate ? formatDateId(sum.nextKgbDate) : '—'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-100 font-extrabold">
                  <td
                    colSpan={6}
                    className="border border-slate-400 px-2 py-1.5 text-right"
                  >
                    Total Gaji Pokok Tercatat
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums">
                    {formatRupiah(totalGajiPokokRekap)}
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5" />
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <PrincipalSignatureBlock settings={settings} />
      </article>
    </div>
  );
};
