import React from 'react';
import type { SchoolSettings } from '../types/settings';
import type { NotulenRecord } from '../types/notulen';
import { resolveAssetUrl } from '../lib/authApi';
import { formatCityTitleCase, formatIndonesianFullDate } from '../lib/letterHelpers';
import { formatNotulenDayAndDate } from '../lib/notulenHelpers';

interface NotulenPreviewProps {
  record: NotulenRecord;
  settings: SchoolSettings;
}

export const NotulenPreview: React.FC<NotulenPreviewProps> = ({
  record,
  settings,
}) => {
  const schoolName =
    settings.identity.schoolName?.trim() || '[Nama Sekolah di Pengaturan]';
  const departmentName = settings.identity.department?.trim() || '';
  const addressLine = settings.identity.address?.trim() || '';
  const rawCity = settings.identity.city?.trim() || '';
  const cityLabel = rawCity ? formatCityTitleCase(rawCity) : 'Tempat';

  const kopUrl = resolveAssetUrl(settings.files.kop?.url);
  const logoUrl = resolveAssetUrl(settings.files.logo?.url);
  const logoPemdaUrl = resolveAssetUrl(settings.files.logoPemda?.url);
  const ttdUrl = resolveAssetUrl(settings.files.ttd?.url);
  const stempelUrl = resolveAssetUrl(settings.files.stempel?.url);

  const leftKopLogo = logoPemdaUrl || logoUrl;
  const rightKopLogo = logoPemdaUrl && logoUrl ? logoUrl : null;

  const formattedDate = formatIndonesianFullDate(record.meetingDate);
  const cityAndDate = formattedDate ? `${cityLabel}, ${formattedDate}` : cityLabel;

  const hasSignatureAssets =
    record.showSignatureAssets && Boolean(ttdUrl || stempelUrl);

  const isF4 = record.paperSize === 'F4';
  const printPageSizeRule = isF4 ? '215mm 330mm' : 'A4 portrait';
  const maxWidthClass = isF4 ? 'max-w-[812px]' : 'max-w-[794px]';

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
        aria-label="Pratinjau Dokumen Notulen Rapat"
        className={`print-sheet mx-auto w-full ${maxWidthClass} bg-white text-black border border-slate-300 shadow-[0_6px_28px_rgba(15,23,42,0.08)] px-6 py-7 sm:px-12 sm:py-10 print:border-0 print:shadow-none print:p-0`}
        style={{
          fontFamily: "'Times New Roman', Times, Georgia, serif",
        }}
      >
        {/* KOP SEKOLAH OTOMATIS */}
        {record.showKop &&
          (kopUrl ? (
            <div className="mb-5 pb-1">
              <img
                src={kopUrl}
                alt="Kop Surat Resmi Sekolah"
                className="w-full max-h-[140px] object-contain mx-auto block"
              />
            </div>
          ) : (
            <div className="mb-5 pb-3 border-b-[3px] border-double border-black flex items-center gap-4">
              {leftKopLogo && (
                <img
                  src={leftKopLogo}
                  alt="Logo Instansi"
                  className="w-14 h-14 sm:w-18 sm:h-18 object-contain shrink-0"
                />
              )}
              <div className="flex-1 text-center leading-tight">
                {departmentName && (
                  <p className="text-[12px] sm:text-[13px] font-bold uppercase tracking-wide">
                    {departmentName}
                  </p>
                )}
                <p className="text-[15.5px] sm:text-[18.5px] font-bold uppercase tracking-wide mt-0.5">
                  {schoolName}
                </p>
                {(addressLine || rawCity) && (
                  <p className="text-[11px] sm:text-[12px] mt-0.5 text-slate-800">
                    {addressLine || cityLabel}
                  </p>
                )}
              </div>
              {rightKopLogo ? (
                <img
                  src={rightKopLogo}
                  alt="Logo Sekolah"
                  className="w-14 h-14 sm:w-18 sm:h-18 object-contain shrink-0"
                />
              ) : leftKopLogo ? (
                <div className="w-14 sm:w-18 shrink-0" aria-hidden="true" />
              ) : null}
            </div>
          ))}

        {/* JUDUL NOTULEN RAPAT */}
        <header className="text-center">
          <h2 className="text-[16px] sm:text-[18px] font-bold uppercase tracking-wide underline underline-offset-4 decoration-[1.5px] text-black leading-tight">
            NOTULEN RAPAT
          </h2>
          <p className="mt-1 text-[13px] sm:text-[14px] text-black leading-snug tabular-nums">
            Nomor : {record.notulenNumber?.trim() || '—'}
          </p>
        </header>

        {/* INFORMASI RAPAT */}
        <section className="mt-5">
          <table className="w-full border-collapse text-[13px] sm:text-[14px] border border-slate-500">
            <tbody>
              <tr>
                <td className="w-[155px] sm:w-[195px] bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Agenda / Judul Rapat
                </td>
                <td className="border border-slate-400 px-3 py-1.5 font-bold align-top break-words">
                  {record.title || '—'}
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Hari / Tanggal
                </td>
                <td className="border border-slate-400 px-3 py-1.5 align-top">
                  {formatNotulenDayAndDate(record.meetingDay, record.meetingDate)}
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Waktu
                </td>
                <td className="border border-slate-400 px-3 py-1.5 align-top tabular-nums">
                  {record.meetingTime || '—'}
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Tempat
                </td>
                <td className="border border-slate-400 px-3 py-1.5 align-top break-words">
                  {record.location || '—'}
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Pimpinan Rapat
                </td>
                <td className="border border-slate-400 px-3 py-1.5 align-top break-words">
                  {record.leaderName
                    ? [
                        record.leaderName,
                        record.leaderRole ? `(${record.leaderRole})` : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                    : '—'}
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 border border-slate-400 px-3 py-1.5 font-bold align-top">
                  Notulis
                </td>
                <td className="border border-slate-400 px-3 py-1.5 align-top break-words">
                  {record.notulisName
                    ? [
                        record.notulisName,
                        record.notulisRole ? `(${record.notulisRole})` : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                    : '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* DAFTAR PESERTA RAPAT */}
        <section className="mt-5 text-[13px] sm:text-[14px]">
          <h3 className="font-bold text-black mb-2">A. Daftar Peserta Rapat</h3>
          {record.participants.length > 0 ? (
            <table className="w-full border-collapse border border-slate-400 text-[12.5px] sm:text-[13.5px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="w-[42px] border border-slate-400 px-2 py-1.5 text-center font-bold">
                    No.
                  </th>
                  <th className="border border-slate-400 px-2.5 py-1.5 text-left font-bold">
                    Nama Peserta
                  </th>
                  <th className="border border-slate-400 px-2.5 py-1.5 text-left font-bold">
                    Jabatan / Unsur
                  </th>
                  <th className="border border-slate-400 px-2.5 py-1.5 text-left font-bold">
                    NIP / Keterangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {record.participants.map((p, idx) => (
                  <tr key={p.id || `${p.name}-${idx}`}>
                    <td className="border border-slate-400 px-2 py-1 text-center tabular-nums align-top">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1 align-top break-words">
                      {p.name || '—'}
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1 align-top break-words">
                      {p.role || '—'}
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1 align-top tabular-nums break-words">
                      {p.nip || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-slate-700 italic">Daftar peserta terlampir.</p>
          )}
        </section>

        {/* URAIAN PEMBAHASAN RAPAT */}
        <section className="mt-5 text-[13px] sm:text-[14px] leading-[1.6]">
          <h3 className="font-bold text-black mb-1.5">
            B. Uraian Pembahasan Rapat
          </h3>
          <div className="whitespace-pre-line text-black break-words">
            {record.discussion?.trim() || '—'}
          </div>
        </section>

        {/* HASIL KEPUTUSAN RAPAT */}
        <section className="mt-5 text-[13px] sm:text-[14px] leading-[1.6]">
          <h3 className="font-bold text-black mb-1.5">
            C. Hasil Keputusan Rapat
          </h3>
          <div className="whitespace-pre-line text-black break-words">
            {record.decisions?.trim() || '—'}
          </div>
        </section>

        {/* KESIMPULAN ATAU TINDAK LANJUT */}
        <section className="mt-5 text-[13px] sm:text-[14px] leading-[1.6]">
          <h3 className="font-bold text-black mb-1.5">
            D. Kesimpulan / Tindak Lanjut
          </h3>
          <div className="whitespace-pre-line text-black break-words">
            {record.followUp?.trim() || '—'}
          </div>
        </section>

        {/* CATATAN TAMBAHAN (OPSIONAL) */}
        {(record.notes || '').trim() && (
          <section className="mt-5 text-[13px] sm:text-[14px] leading-[1.6]">
            <h3 className="font-bold text-black mb-1.5">E. Catatan Tambahan</h3>
            <div className="whitespace-pre-line text-black break-words">
              {record.notes.trim()}
            </div>
          </section>
        )}

        {/* TANDA TANGAN PIMPINAN RAPAT & NOTULIS */}
        <footer className="mt-10 grid grid-cols-2 gap-6 sm:gap-10 text-[13px] sm:text-[14px] leading-[1.45] break-inside-avoid">
          <div>
            <p>Mengetahui,</p>
            <p className="font-bold">
              {record.leaderRole
                ? `Pimpinan Rapat (${record.leaderRole})`
                : 'Pimpinan Rapat'}
            </p>
            <div className="relative h-[78px] my-1 flex items-center">
              {hasSignatureAssets && (
                <>
                  {stempelUrl && (
                    <img
                      src={stempelUrl}
                      alt="Stempel Sekolah"
                      className="h-[72px] w-auto object-contain -ml-3 opacity-90 mix-blend-multiply pointer-events-none select-none"
                    />
                  )}
                  {ttdUrl && (
                    <img
                      src={ttdUrl}
                      alt="Tanda Tangan"
                      className={`h-[66px] w-auto object-contain mix-blend-multiply pointer-events-none select-none ${
                        stempelUrl ? '-ml-5' : 'ml-1'
                      }`}
                    />
                  )}
                </>
              )}
            </div>
            <p className="font-bold underline underline-offset-2 decoration-[1.2px]">
              {record.leaderName || '—'}
            </p>
            {record.leaderNip && (
              <p className="tabular-nums">NIP. {record.leaderNip}</p>
            )}
          </div>

          <div>
            <p>{cityAndDate}</p>
            <p className="font-bold">
              {record.notulisRole ? `Notulis (${record.notulisRole})` : 'Notulis'}
            </p>
            <div className="h-[78px] my-1" aria-hidden="true" />
            <p className="font-bold underline underline-offset-2 decoration-[1.2px]">
              {record.notulisName || '—'}
            </p>
            {record.notulisNip && (
              <p className="tabular-nums">NIP. {record.notulisNip}</p>
            )}
          </div>
        </footer>
      </article>
    </>
  );
};
