import React from 'react';
import {
  DEFAULT_SPPD_ATTENTION_TEXT,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdInputPayload,
  type SppdKopContext,
  type SppdTransitStage,
} from '../types/sppd';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
  resolveSyncedBackPageStage1,
} from '../lib/sppdHelpers';
import { resolveAssetUrl } from '../lib/authApi';

interface SppdDocumentPreviewProps {
  sppd: SppdInputPayload;
  kop: SppdKopContext;
  visiblePage?: 'all' | 'front' | 'back';
}

const DEFAULT_PEMDA_LOGO = '/assets/aistudio/LOGO_KOTA_44c6ccf7.png';
const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/logo_1128ead8.png';

function resolveKopAsset(url: string | null | undefined, fallback: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return fallback;
  return resolveAssetUrl(trimmed) || fallback;
}

const BackTransitRow: React.FC<{
  roman: string;
  stage: SppdTransitStage;
}> = ({ roman, stage }) => {
  const leftName = stage.arrivedHeadName.trim();
  const leftNip = stage.arrivedHeadNip.trim();
  const rightName = stage.departedHeadName.trim();
  const rightNip = stage.departedHeadNip.trim();

  return (
    <tr>
      <td className="w-1/2 border border-black align-top p-1.5 text-[11.5px] leading-[1.35]">
        <div className="flex min-h-[108px] flex-col justify-between">
          <div>
            <div className="grid grid-cols-[24px_82px_10px_1fr]">
              <span>{roman}</span>
              <span>Tiba Di</span>
              <span>:</span>
              <span className="break-words">{stage.arrivedAt}</span>
            </div>
            <div className="grid grid-cols-[24px_82px_10px_1fr]">
              <span />
              <span>Pada Tanggal</span>
              <span>:</span>
              <span>{stage.arrivedDate}</span>
            </div>
            <div className="grid grid-cols-[24px_1fr]">
              <span />
              <span>{stage.arrivedHeadTitle || 'Kepala'}</span>
            </div>
          </div>

          <div className="mt-7 text-center text-[11px] leading-[1.3]">
            <p className={leftName ? 'font-bold underline' : ''}>
              {leftName || '........................................'}
            </p>
            <p>
              NIP. {leftNip || '....................................'}
            </p>
          </div>
        </div>
      </td>

      <td className="w-1/2 border border-black align-top p-1.5 text-[11.5px] leading-[1.35]">
        <div className="flex min-h-[108px] flex-col justify-between">
          <div>
            <div className="grid grid-cols-[12px_84px_10px_1fr]">
              <span />
              <span>Berangkat dari</span>
              <span>:</span>
              <span className="break-words">{stage.departedFrom}</span>
            </div>
            <div className="grid grid-cols-[12px_84px_10px_1fr]">
              <span />
              <span>Ke</span>
              <span>:</span>
              <span className="break-words">{stage.departedTo}</span>
            </div>
            <div className="grid grid-cols-[12px_84px_10px_1fr]">
              <span />
              <span>Pada Tanggal</span>
              <span>:</span>
              <span>{stage.departedDate}</span>
            </div>
            <div className="grid grid-cols-[12px_1fr]">
              <span />
              <span>{stage.departedHeadTitle || 'Kepala'}</span>
            </div>
          </div>

          <div className="mt-4 text-center text-[11px] leading-[1.3]">
            <p className={rightName ? 'font-bold underline' : ''}>
              {rightName || '........................................'}
            </p>
            <p>
              NIP. {rightNip || '....................................'}
            </p>
          </div>
        </div>
      </td>
    </tr>
  );
};

export const SppdDocumentPreview: React.FC<SppdDocumentPreviewProps> = ({
  sppd,
  kop,
  visiblePage = 'all',
}) => {
  const pemdaLogoSrc = resolveKopAsset(kop.logoPemdaUrl, DEFAULT_PEMDA_LOGO);
  const schoolLogoSrc = resolveKopAsset(kop.logoUrl, DEFAULT_SCHOOL_LOGO);
  const ttdSrc = resolveAssetUrl(kop.ttdUrl);
  const stempelSrc = resolveAssetUrl(kop.stempelUrl);

  const cityUpper = (kop.city || 'KOTA BEKASI').trim().toUpperCase();
  const govHeading = cityUpper.startsWith('PEMERINTAH')
    ? cityUpper
    : `PEMERINTAH ${cityUpper}`;
  const deptHeading = (kop.department || 'DINAS PENDIDIKAN')
    .trim()
    .toUpperCase();
  const schoolHeading = (kop.schoolName || 'NAMA SEKOLAH')
    .trim()
    .toUpperCase();
  const addressHeading = (
    kop.address || formatCityDisplay(kop.city || '')
  ).trim();

  const followerRowCount = Math.max(3, sppd.followers.length);
  const followerRows = Array.from({ length: followerRowCount }, (_, idx) => {
    return (
      sppd.followers[idx] || {
        id: `empty-${idx}`,
        name: '',
        birthDate: '',
        notes: '',
      }
    );
  });

  const signerName = (sppd.signerName || kop.principalName || '').trim();
  const signerNip = (sppd.signerNip || kop.principalNip || '').trim();
  const bp1 = resolveSyncedBackPageStage1(sppd, kop);
  const rawBp6 = sppd.backPage.stage6;
  const bp6 = {
    ...rawBp6,
    arrivedAt: (rawBp6.arrivedAt || '').trim() || (sppd.departurePlace || '').trim() || (kop.schoolName || '').trim(),
    arrivedDate: (rawBp6.arrivedDate || '').trim() || formatIndonesianDateOnly(sppd.returnDate),
  };

  const showFront = visiblePage === 'all' || visiblePage === 'front';
  const showBack = visiblePage === 'all' || visiblePage === 'back';

  return (
    <div
      className="sppd-print-wrapper space-y-6 print:space-y-0"
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      {/* HALAMAN 1: HALAMAN DEPAN SPPD */}
      <div
        className={`print-sheet bg-white text-black mx-auto w-full max-w-[210mm] border border-slate-300 shadow-sm px-6 py-5 sm:px-[14mm] sm:py-[11mm] print:border-none print:shadow-none print:px-0 print:py-0 ${
          showFront ? 'block' : 'hidden print:block'
        } sppd-page-break`}
      >
        {/* Kop Surat Resmi */}
        {sppd.showKop && (
          <header className="mb-3">
            <div className="flex items-center justify-between gap-3">
              <div className="w-[62px] h-[72px] shrink-0 flex items-center justify-center">
                <img
                  src={pemdaLogoSrc}
                  alt="Logo Pemerintah Kota Bekasi"
                  className="max-w-full max-h-full object-contain"
                />
              </div>

              <div className="flex-1 text-center leading-tight">
                <p className="text-[13.5px] font-bold tracking-wide">
                  {govHeading}
                </p>
                <p className="text-[13px] font-bold tracking-wide mt-0.5">
                  {deptHeading}
                </p>
                <p className="text-[19px] font-bold tracking-wide mt-0.5">
                  {schoolHeading}
                </p>
                {addressHeading && (
                  <p className="text-[10.5px] mt-0.5 text-black">
                    {addressHeading}
                  </p>
                )}
              </div>

              <div className="w-[62px] h-[72px] shrink-0 flex items-center justify-center">
                <img
                  src={schoolLogoSrc}
                  alt="Logo Sekolah"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            </div>

            <div className="mt-2 border-t border-[#1e4080]" />
            <div className="mt-[2px] border-t-[2.5px] border-[#1e4080]" />
          </header>
        )}

        {/* Identitas Lembar / Kode No / Nomor */}
        <div className="flex justify-end mb-2.5 text-[12px] leading-[1.4]">
          <div className="w-[54%]">
            <div className="grid grid-cols-[95px_12px_1fr]">
              <span>Lembar ke</span>
              <span>:</span>
              <span>{sppd.sheetNumber || '01'}</span>
            </div>
            <div className="grid grid-cols-[95px_12px_1fr]">
              <span>Kode No</span>
              <span>:</span>
              <span>{sppd.codeNumber}</span>
            </div>
            <div className="grid grid-cols-[95px_12px_1fr]">
              <span>Nomor</span>
              <span>:</span>
              <span className="break-all">{sppd.sppdNumber}</span>
            </div>
          </div>
        </div>

        {/* Judul Dokumen */}
        <div className="text-center mb-2.5">
          <h2 className="inline-block text-[14px] font-bold uppercase tracking-wide border-b-[1.5px] border-black pb-[1px]">
            SURAT PERINTAH PERJALANAN DINAS
          </h2>
        </div>

        {/* Tabel Utama SPPD (1 - 10) */}
        <table className="w-full border-collapse border-[1.5px] border-black text-[12px] leading-[1.35]">
          <tbody>
            {/* 1 */}
            <tr>
              <td className="w-[26px] border border-black text-center font-bold align-top py-1">
                1
              </td>
              <td className="w-[43%] border border-black align-top px-1.5 py-1">
                Pejabat berwenang yang memberi perintah
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_1fr]">
                  <span>:</span>
                  <span>{sppd.authorizingOfficer}</span>
                </div>
              </td>
            </tr>

            {/* 2 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                2
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                Nama/NIP Pegawai yang melaksanakan Perjalanan Dinas
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_1fr]">
                  <span>:</span>
                  <div>
                    <p>{sppd.employeeName}</p>
                    {sppd.employeeNip && <p>NIP. {sppd.employeeNip}</p>}
                  </div>
                </div>
              </td>
            </tr>

            {/* 3 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                3
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-0.5">
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>a</span>
                    <div>
                      <p>Pangkat dan Golongan ruang gaji</p>
                      <p>Menurut PP Nomor 6 tahun 1977</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>b</span>
                    <span>Jabatan/ Instansi</span>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>c</span>
                    <span>Tingkat biaya perjalanan dinas</span>
                  </div>
                </div>
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-0.5">
                  <div className="grid grid-cols-[12px_14px_1fr] min-h-[32px]">
                    <span>:</span>
                    <span>a</span>
                    <span>{sppd.rankGrade || '-'}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>b</span>
                    <span>{sppd.positionInstitution}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>c</span>
                    <span>{sppd.travelCostLevel}</span>
                  </div>
                </div>
              </td>
            </tr>

            {/* 4 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                4
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                Maksud Perjalanan Dinas
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_1fr]">
                  <span>:</span>
                  <span className="whitespace-pre-wrap">{sppd.purpose}</span>
                </div>
              </td>
            </tr>

            {/* 5 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                5
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                Alat angkutan yang dipergunakan
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_1fr]">
                  <span>:</span>
                  <span>{sppd.transportMode}</span>
                </div>
              </td>
            </tr>

            {/* 6 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                6
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-1">
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>a</span>
                    <span>Tempat berangkat</span>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>b</span>
                    <span>Tempat tujuan</span>
                  </div>
                </div>
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-1">
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>a</span>
                    <span>{sppd.departurePlace}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>b</span>
                    <span>{sppd.destinationPlace}</span>
                  </div>
                </div>
              </td>
            </tr>

            {/* 7 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                7
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-1">
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>a</span>
                    <span>Lamanya Perjalanan Dinas</span>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>b</span>
                    <span>Tanggal berangkat</span>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>c</span>
                    <span>Tanggal harus kembali/Tiba di tempat baru*)</span>
                  </div>
                </div>
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="space-y-1">
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>a</span>
                    <span>{sppd.durationText || `${sppd.durationDays} Hari`}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>b</span>
                    <span>{formatIndonesianDayAndDate(sppd.departureDate)}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>c</span>
                    <span>{formatIndonesianDayAndDate(sppd.returnDate)}</span>
                  </div>
                </div>
              </td>
            </tr>

            {/* 8 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                8
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="flex items-center justify-between pr-8">
                  <span>Pengikut</span>
                  <span>Nama</span>
                </div>
                <div className="mt-1 space-y-0.5 pl-1">
                  {followerRows.map((f, idx) => (
                    <div
                      key={f.id}
                      className="grid grid-cols-[18px_1fr] min-h-[16px]"
                    >
                      <span className="font-bold">{idx + 1}</span>
                      <span>{f.name}</span>
                    </div>
                  ))}
                </div>
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_42%_1fr]">
                  <span>:</span>
                  <span className="pl-1">Tanggal Lahir</span>
                  <span className="pl-1">Keterangan</span>
                </div>
                <div className="mt-0.5 flex">
                  <div className="w-[12px] shrink-0 space-y-0.5">
                    {followerRows.map((f) => (
                      <div key={f.id} className="min-h-[16px]">
                        :
                      </div>
                    ))}
                  </div>
                  <div className="flex-1 border border-black space-y-0.5 px-1 py-0.5">
                    {followerRows.map((f) => (
                      <div
                        key={f.id}
                        className="grid grid-cols-[44%_1fr] min-h-[15px] gap-1"
                      >
                        <span className="truncate">{f.birthDate}</span>
                        <span className="truncate">{f.notes}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </td>
            </tr>

            {/* 9 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                9
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <p>Pembebanan Anggaran</p>
                <div className="mt-0.5 space-y-0.5">
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>a</span>
                    <span>SKPD</span>
                  </div>
                  <div className="grid grid-cols-[14px_1fr]">
                    <span>b</span>
                    <span>Kode Rekening</span>
                  </div>
                </div>
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <p className="invisible">Pembebanan</p>
                <div className="mt-0.5 space-y-0.5">
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>a</span>
                    <span>{sppd.budgetSkpd}</span>
                  </div>
                  <div className="grid grid-cols-[12px_14px_1fr]">
                    <span>:</span>
                    <span>b</span>
                    <span>{sppd.budgetAccountCode}</span>
                  </div>
                </div>
              </td>
            </tr>

            {/* 10 */}
            <tr>
              <td className="border border-black text-center font-bold align-top py-1">
                10
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                Keterangan Lain-Lain
              </td>
              <td className="border border-black align-top px-1.5 py-1">
                <div className="grid grid-cols-[12px_1fr]">
                  <span>:</span>
                  <span className="whitespace-pre-wrap">{sppd.otherNotes}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Footer Halaman Depan */}
        <p className="mt-1 pl-[28px] text-[11.5px]">Coret Yang tidak perlu</p>

        <div className="mt-1.5 ml-[32%] text-[12px] leading-[1.35]">
          <div className="inline-block border-b border-black pb-0.5 pr-4">
            <div className="grid grid-cols-[98px_12px_1fr]">
              <span>Dikeluarkan di</span>
              <span>:</span>
              <span>{sppd.issuedPlace || 'Bekasi'}</span>
            </div>
            <div className="grid grid-cols-[98px_12px_1fr]">
              <span>Tanggal</span>
              <span>:</span>
              <span>{formatIndonesianDayAndDate(sppd.issuedDate)}</span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <div className="w-[46%] text-center text-[12px] leading-[1.35]">
            <p>{sppd.signerPosition || 'Kepala Sekolah'}</p>
            {kop.schoolName && <p>{kop.schoolName}</p>}

            <div className="relative h-[64px] my-1 flex items-center justify-center">
              {sppd.showSignatureAssets && stempelSrc && (
                <img
                  src={stempelSrc}
                  alt="Stempel Sekolah"
                  className="absolute left-8 top-0 h-[60px] object-contain opacity-90 pointer-events-none"
                />
              )}
              {sppd.showSignatureAssets && ttdSrc && (
                <img
                  src={ttdSrc}
                  alt="Tanda Tangan Kepala Sekolah"
                  className="relative z-10 h-[56px] object-contain pointer-events-none"
                />
              )}
            </div>

            <p className="inline-block font-bold border-b border-black px-2 pb-[1px]">
              {signerName || '........................'}
            </p>
            <p>NIP. {signerNip}</p>
          </div>
        </div>
      </div>

      {/* HALAMAN 2: HALAMAN BELAKANG SPPD */}
      <div
        className={`print-sheet bg-white text-black mx-auto w-full max-w-[210mm] border border-slate-300 shadow-sm px-6 py-5 sm:px-[14mm] sm:py-[11mm] print:border-none print:shadow-none print:px-0 print:py-0 ${
          showBack ? 'block' : 'hidden print:block'
        }`}
      >
        <table className="w-full border-collapse border-[1.5px] border-black text-[11.5px] leading-[1.35]">
          <tbody>
            {/* I */}
            <tr>
              <td className="w-1/2 border border-black align-top p-1.5" />
              <td className="w-1/2 border border-black align-top p-1.5">
                <div className="border-b border-black pb-1 space-y-0.5">
                  <div className="grid grid-cols-[16px_84px_10px_1fr]">
                    <span>I</span>
                    <span>Berangkat dari</span>
                    <span>:</span>
                    <span>{bp1.departFrom}</span>
                  </div>
                  <div className="grid grid-cols-[16px_84px_10px_1fr]">
                    <span />
                    <span>(tempat kedudukan)</span>
                    <span>:</span>
                    <span>{bp1.domicile}</span>
                  </div>
                  <div className="grid grid-cols-[16px_84px_10px_1fr]">
                    <span />
                    <span>Ke</span>
                    <span>:</span>
                    <span>{bp1.destination}</span>
                  </div>
                  <div className="grid grid-cols-[16px_84px_10px_1fr]">
                    <span />
                    <span>Pada Tanggal</span>
                    <span>:</span>
                    <span>{bp1.departDate}</span>
                  </div>
                </div>

                <div className="mt-1 text-center text-[11px] leading-[1.3]">
                  <p>{bp1.signerTitle || kop.principalPosition || 'Kepala Sekolah'}</p>
                  <div className="relative h-[46px] flex items-center justify-center">
                    {sppd.showSignatureAssets && stempelSrc && (
                      <img
                        src={stempelSrc}
                        alt="Stempel Sekolah"
                        className="absolute left-10 top-0 h-[44px] object-contain opacity-90 pointer-events-none"
                      />
                    )}
                    {sppd.showSignatureAssets && ttdSrc && (
                      <img
                        src={ttdSrc}
                        alt="Tanda Tangan"
                        className="relative z-10 h-[42px] object-contain pointer-events-none"
                      />
                    )}
                  </div>
                  <p className="font-bold">
                    {(bp1.signerName || kop.principalName || '').trim()}
                  </p>
                  <p>
                    NIP. {(bp1.signerNip || kop.principalNip || '').trim()}
                  </p>
                </div>
              </td>
            </tr>

            {/* II, III, IV, V */}
            <BackTransitRow roman="II" stage={sppd.backPage.stage2} />
            <BackTransitRow roman="III" stage={sppd.backPage.stage3} />
            <BackTransitRow roman="IV" stage={sppd.backPage.stage4} />
            <BackTransitRow roman="V" stage={sppd.backPage.stage5} />

            {/* VI */}
            <tr>
              <td className="w-1/2 border border-black align-top p-1.5">
                <div className="flex min-h-[120px] flex-col justify-between">
                  <div>
                    <div className="grid grid-cols-[24px_82px_10px_1fr]">
                      <span>VI</span>
                      <span>Tiba Di</span>
                      <span>:</span>
                      <span>{bp6.arrivedAt}</span>
                    </div>
                    <div className="grid grid-cols-[24px_82px_10px_1fr]">
                      <span />
                      <span>Pada Tanggal</span>
                      <span>:</span>
                      <span>{bp6.arrivedDate}</span>
                    </div>
                    <div className="grid grid-cols-[24px_1fr] mt-2.5">
                      <span />
                      <span>
                        {bp6.signerTitle || 'Pejabat yang memberi perintah'}
                      </span>
                    </div>
                  </div>

                  <div className="relative mt-2 text-center text-[11px] leading-[1.3]">
                    <div className="relative h-[42px] flex items-center justify-center">
                      {sppd.showSignatureAssets && stempelSrc && (
                        <img
                          src={stempelSrc}
                          alt="Stempel Sekolah"
                          className="absolute left-10 top-0 h-[40px] object-contain opacity-90 pointer-events-none"
                        />
                      )}
                      {sppd.showSignatureAssets && ttdSrc && (
                        <img
                          src={ttdSrc}
                          alt="Tanda Tangan"
                          className="relative z-10 h-[38px] object-contain pointer-events-none"
                        />
                      )}
                    </div>
                    <p className="font-bold">
                      {(bp6.signerName || kop.principalName || '').trim()}
                    </p>
                    <p>
                      NIP. {(bp6.signerNip || kop.principalNip || '').trim()}
                    </p>
                  </div>
                </div>
              </td>

              <td className="w-1/2 border border-black align-middle px-3 py-3 text-[12px] leading-[1.45]">
                <p>
                  {bp6.examinationNote || DEFAULT_SPPD_EXAMINATION_NOTE}
                </p>
              </td>
            </tr>

            {/* VII */}
            <tr>
              <td colSpan={2} className="border border-black px-1.5 py-1.5">
                <div className="grid grid-cols-[24px_135px_1fr]">
                  <span className="font-bold">VII</span>
                  <span>Catatan Lain - Lain</span>
                  <span className="whitespace-pre-wrap">
                    {sppd.backPage.section7Notes}
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* VIII. PERHATIAN */}
        <div className="mt-2.5 text-[11.5px] leading-[1.38]">
          <p className="font-bold">VIII. PERHATIAN :</p>
          <p className="mt-1 pl-3">{DEFAULT_SPPD_ATTENTION_TEXT}</p>
        </div>
      </div>
    </div>
  );
};
