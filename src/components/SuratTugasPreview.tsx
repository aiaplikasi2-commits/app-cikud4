import React from 'react';
import type { SchoolSettings } from '../types/settings';
import type { StudentAcceptedLetterData } from '../types/letter';
import {
  buildSuratTugasParagraph,
  DEFAULT_SURAT_TUGAS_CLOSING,
  formatCityTitleCase,
  formatIndonesianFullDate,
  resolveSuratTugasSigner,
} from '../lib/letterHelpers';
import { resolveAssetUrl } from '../lib/authApi';

interface SuratTugasPreviewProps {
  data: StudentAcceptedLetterData;
  settings: SchoolSettings;
}

export const SuratTugasPreview: React.FC<SuratTugasPreviewProps> = ({
  data,
  settings,
}) => {
  const schoolName =
    settings.identity.schoolName?.trim() || '[Nama Sekolah di Pengaturan]';
  const departmentName = settings.identity.department?.trim();
  const rawLocation =
    data.schoolLocationLine?.trim() || settings.identity.city?.trim() || '';
  const schoolLocation =
    rawLocation && rawLocation === rawLocation.toUpperCase()
      ? formatCityTitleCase(rawLocation)
      : rawLocation;

  const rawLetterCity =
    data.letterCity?.trim() || settings.identity.city?.trim() || 'Bekasi';
  const letterCity = formatCityTitleCase(rawLetterCity);
  const formattedLetterDate = formatIndonesianFullDate(data.letterDate);
  const cityAndDate = formattedLetterDate
    ? `${letterCity}, ${formattedLetterDate}`
    : letterCity;

  const signer = resolveSuratTugasSigner(data, settings);
  const taskParagraph = buildSuratTugasParagraph(data);
  const closingText =
    data.taskClosingClause?.trim() || DEFAULT_SURAT_TUGAS_CLOSING;

  const kopUrl = resolveAssetUrl(settings.files.kop?.url);
  const logoUrl = resolveAssetUrl(settings.files.logo?.url);
  const ttdUrl = resolveAssetUrl(settings.files.ttd?.url);
  const stempelUrl = resolveAssetUrl(settings.files.stempel?.url);

  const hasSignatureImages =
    data.showSignatureAssets && Boolean(ttdUrl || stempelUrl);

  const paperSize = data.paperSize || 'A4';
  const printPageSizeRule =
    paperSize === 'LEGAL'
      ? 'legal portrait'
      : paperSize === 'F4'
        ? '215mm 330mm'
        : 'A4 portrait';
  const maxWidthClass =
    paperSize === 'LEGAL'
      ? 'max-w-[816px]'
      : paperSize === 'F4'
        ? 'max-w-[812px]'
        : 'max-w-[794px]';

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${printPageSizeRule};
            margin: 14mm 18mm;
          }
        }
      `}</style>
      <article
        aria-label="Pratinjau Cetak Surat Tugas"
        className={`print-sheet mx-auto w-full ${maxWidthClass} bg-white text-black border border-slate-300 shadow-[0_6px_28px_rgba(15,23,42,0.08)] px-7 py-8 sm:px-14 sm:py-11 print:border-0 print:shadow-none print:p-0`}
        style={{
          fontFamily: "'Times New Roman', Times, Georgia, serif",
        }}
      >
        {/* KOP Surat Resmi */}
        {data.showKop &&
          (kopUrl ? (
            <div className="mb-5 pb-1">
              <img
                src={kopUrl}
                alt="Kop Surat Resmi Sekolah"
                className="w-full max-h-[145px] object-contain mx-auto block"
              />
            </div>
          ) : (
            <div className="mb-5 pb-3 border-b-[3px] border-double border-black flex items-center gap-4">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Logo Sekolah"
                  className="w-16 h-16 sm:w-20 sm:h-20 object-contain shrink-0"
                />
              )}
              <div className="flex-1 text-center leading-tight">
                {departmentName && (
                  <p className="text-[12.5px] sm:text-[13.5px] font-bold uppercase tracking-wide">
                    {departmentName}
                  </p>
                )}
                <p className="text-[16px] sm:text-[19px] font-bold uppercase tracking-wide mt-0.5">
                  {schoolName}
                </p>
                {schoolLocation && (
                  <p className="text-[11.5px] sm:text-[12.5px] mt-0.5">
                    {schoolLocation}
                  </p>
                )}
              </div>
              {logoUrl && (
                <div className="w-16 sm:w-20 shrink-0" aria-hidden="true" />
              )}
            </div>
          ))}

        {/* Judul & Nomor Surat */}
        <header className="text-center">
          <h2 className="text-[16px] sm:text-[17px] font-bold uppercase tracking-wide underline underline-offset-4 decoration-[1.5px] text-black leading-tight">
            SURAT TUGAS
          </h2>
          <p className="mt-1 text-[13.5px] sm:text-[14.5px] text-black leading-snug">
            Nomor : {data.letterNumber?.trim() || '—'}
          </p>
        </header>

        {/* Kalimat Pembuka Pemberi Tugas */}
        <div className="mt-6 text-[13.5px] sm:text-[14.5px] text-black leading-[1.6]">
          <p>Yang bertanda tangan dibawah ini,</p>

          <table className="mt-3 w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  Nama
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {signer.name || '—'}
                </td>
              </tr>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  NIP
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {signer.nip || '—'}
                </td>
              </tr>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  Pangkat/ Golongan
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {signer.rankGrade || '—'}
                </td>
              </tr>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  Jabatan
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {signer.positionLine || '—'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Blok Yang Ditugaskan */}
          <p className="mt-5">Menugaskan Kepada:</p>
          <table className="mt-1 w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  Nama
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] font-bold break-words">
                  {data.assigneeName?.trim() || '—'}
                </td>
              </tr>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  NIP/NIK
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {data.assigneeNipNik?.trim() || '—'}
                </td>
              </tr>
              <tr>
                <td className="w-[155px] sm:w-[180px] align-top py-[2px] pr-2">
                  Jabatan
                </td>
                <td className="w-[14px] align-top py-[2px]">:</td>
                <td className="align-top py-[2px] break-words">
                  {data.assigneePosition?.trim() || '—'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Uraian Tugas & Penutup */}
          <p className="mt-5 text-left sm:text-justify leading-[1.65] break-words">
            {taskParagraph}
          </p>
          <p className="mt-4 text-left sm:text-justify leading-[1.65] break-words">
            {closingText}
          </p>
        </div>

        {/* Blok Tanda Tangan Penandatangan */}
        <div className="mt-10 sm:mt-12 flex justify-end">
          <div className="w-[245px] sm:w-[275px] text-[13.5px] sm:text-[14.5px] text-black leading-[1.45] text-left">
            <p>{cityAndDate}</p>
            <p>{signer.signatureTitle}</p>

            <div className="relative h-[82px] my-1 flex items-center">
              {hasSignatureImages && (
                <>
                  {stempelUrl && (
                    <img
                      src={stempelUrl}
                      alt="Stempel Sekolah"
                      className="h-[74px] w-auto object-contain -ml-5 opacity-90 mix-blend-multiply pointer-events-none select-none"
                    />
                  )}
                  {ttdUrl && (
                    <img
                      src={ttdUrl}
                      alt="Tanda Tangan Penandatangan"
                      className={`h-[68px] w-auto object-contain mix-blend-multiply pointer-events-none select-none ${
                        stempelUrl ? '-ml-6' : 'ml-2'
                      }`}
                    />
                  )}
                </>
              )}
            </div>

            <p className="font-bold underline underline-offset-2 decoration-[1.2px] text-black">
              {signer.name}
            </p>
            {(data.customUseSettingsSigner !== false || signer.nip) && (
              <p className="text-black">NIP. {signer.nip || '—'}</p>
            )}
          </div>
        </div>
      </article>
    </>
  );
};
