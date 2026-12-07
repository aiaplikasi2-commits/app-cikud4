import React from 'react';
import type { SchoolSettings } from '../types/settings';
import type { ProposalRecord } from '../types/proposal';
import { resolveAssetUrl } from '../lib/authApi';
import {
  computeBudgetSectionTotal,
  computeDocumentTotalBudget,
  formatIndonesianDate,
  formatRupiahCurrency,
  formatRupiahNumber,
  resolveEffectiveProposalIdentity,
  resolveEffectiveProposalSigner,
} from '../lib/proposalHelpers';

interface ProposalPreviewProps {
  proposal: ProposalRecord;
  settings: SchoolSettings;
}

export const ProposalPreview: React.FC<ProposalPreviewProps> = ({
  proposal,
  settings,
}) => {
  const docData = proposal.documentData;
  const style = docData.styleConfig;
  const identity = resolveEffectiveProposalIdentity(
    settings,
    docData.supplementalIdentity
  );
  const signer = resolveEffectiveProposalSigner(settings, docData.approval);

  const logoUrl = style.showSchoolLogo ? resolveAssetUrl(settings.files.logo?.url) : null;
  const logoPemdaUrl = style.showLogoPemda
    ? resolveAssetUrl(settings.files.logoPemda?.url)
    : null;
  const kopUrl =
    style.kopMode === 'CUSTOM_KOP_IMAGE'
      ? resolveAssetUrl(settings.files.kop?.url)
      : null;
  const ttdUrl = style.showSignatureAssets
    ? resolveAssetUrl(settings.files.ttd?.url)
    : null;
  const stempelUrl = style.showSignatureAssets
    ? resolveAssetUrl(settings.files.stempel?.url)
    : null;

  const isF4 = style.paperSize === 'F4';
  const paperWidthMm = isF4 ? 215 : 210;
  const paperMinHeightMm = isF4 ? 330 : 297;

  const marginTopMm = Math.max(10, Math.min(40, (style.marginTopCm || 2) * 10));
  const marginBottomMm = Math.max(10, Math.min(40, (style.marginBottomCm || 2) * 10));
  const marginLeftMm = Math.max(10, Math.min(40, (style.marginLeftCm || 2.5) * 10));
  const marginRightMm = Math.max(10, Math.min(40, (style.marginRightCm || 2) * 10));

  const fontStack =
    style.fontFamily === 'Calibri'
      ? 'Calibri, "Segoe UI", Arial, sans-serif'
      : style.fontFamily === 'Arial'
        ? 'Arial, Helvetica, sans-serif'
        : style.fontFamily === 'Georgia'
          ? 'Georgia, "Times New Roman", serif'
          : '"Times New Roman", Times, serif';

  const baseFontPt = Math.max(9, Math.min(14, style.fontSizePt || 11.5));
  const lineSpacing = Math.max(1.15, Math.min(2.5, style.lineSpacing || 1.45));

  const activeSections = docData.sections.filter((sec) => sec.enabled);
  const totalBudget =
    computeDocumentTotalBudget(docData) || Math.max(0, proposal.targetBudget || 0);

  const subMetaParts: string[] = [];
  if (identity.npsn) subMetaParts.push(`NPSN: ${identity.npsn}`);
  if (identity.phone) subMetaParts.push(`Telp. ${identity.phone}`);
  if (identity.email) subMetaParts.push(`Email: ${identity.email}`);

  const leftKopLogo =
    style.kopMode === 'LOGO_KIRI'
      ? logoUrl || logoPemdaUrl
      : logoPemdaUrl || null;
  const rightKopLogo = style.kopMode === 'STANDARD_DUAL_LOGO' ? logoUrl : null;
  const coverLogo = logoUrl || logoPemdaUrl;

  const placeLabel = docData.approval.place || identity.city || 'Tempat';
  const dateLabel = formatIndonesianDate(
    docData.approval.date || proposal.createdDate
  );

  return (
    <div className="space-y-6">
      {docData.cover.enabled && (
        <div>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>HALAMAN SAMPUL (COVER)</span>
            <span>{style.paperSize} Portrait</span>
          </div>
          <div
            className="mx-auto flex flex-col justify-between bg-white text-slate-900 shadow-lg ring-1 ring-slate-200"
            style={{
              width: `${paperWidthMm}mm`,
              minHeight: `${paperMinHeightMm}mm`,
              paddingTop: `${marginTopMm}mm`,
              paddingBottom: `${marginBottomMm}mm`,
              paddingLeft: `${marginLeftMm}mm`,
              paddingRight: `${marginRightMm}mm`,
              fontFamily: fontStack,
              fontSize: `${baseFontPt}pt`,
              lineHeight: lineSpacing,
            }}
          >
            <div className="pt-4 text-center">
              {identity.department && (
                <p className="text-[11pt] font-bold uppercase tracking-wide text-slate-700">
                  {identity.department}
                </p>
              )}
              {identity.schoolName && (
                <p className="mt-1 text-[14pt] font-bold uppercase text-slate-900">
                  {identity.schoolName}
                </p>
              )}
              {identity.npsn && (
                <p className="mt-1 text-[10pt] text-slate-600">
                  NPSN: {identity.npsn}
                </p>
              )}
            </div>

            <div className="my-8 flex flex-col items-center text-center">
              {coverLogo && (
                <img
                  src={coverLogo}
                  alt="Logo Sekolah"
                  className="mb-8 h-28 w-auto max-w-[140px] object-contain"
                />
              )}

              <h1 className="max-w-[90%] text-[17pt] font-bold uppercase leading-snug text-slate-900">
                {docData.cover.mainTitle || proposal.title || 'PROPOSAL SEKOLAH'}
              </h1>

              {docData.cover.subtitle && (
                <p className="mt-3 max-w-[85%] text-[12pt] text-slate-700">
                  {docData.cover.subtitle}
                </p>
              )}

              {proposal.proposalNumber && proposal.proposalNumber !== '-' && (
                <p className="mt-4 text-[10.5pt] font-semibold text-slate-800">
                  Nomor: {proposal.proposalNumber}
                </p>
              )}

              {(docData.cover.recipientLine || proposal.recipient) && (
                <div className="mt-10 w-[78%] rounded border border-slate-400 px-6 py-4 text-center">
                  <p className="text-[10pt] text-slate-600">Diajukan Kepada:</p>
                  <p className="mt-1 text-[11pt] font-bold text-slate-900">
                    {docData.cover.recipientLine || proposal.recipient}
                  </p>
                </div>
              )}
            </div>

            <div className="border-t-2 border-slate-800 pt-3 text-center">
              <p className="text-[11pt] font-bold uppercase text-slate-900">
                {identity.schoolName || 'SATUAN PENDIDIKAN'}
              </p>
              {identity.address && (
                <p className="mt-0.5 text-[9.5pt] text-slate-600">
                  {identity.address}
                </p>
              )}
              <p className="mt-0.5 text-[10pt] font-bold text-slate-800">
                {[
                  docData.cover.placeLine || identity.city,
                  docData.cover.yearLabel || identity.academicYear,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>ISI DOKUMEN PROPOSAL</span>
          <span>
            {style.paperSize} • {style.fontFamily} ({baseFontPt} pt)
          </span>
        </div>

        <div
          className="mx-auto bg-white text-slate-900 shadow-lg ring-1 ring-slate-200"
          style={{
            width: `${paperWidthMm}mm`,
            minHeight: `${paperMinHeightMm}mm`,
            paddingTop: `${marginTopMm}mm`,
            paddingBottom: `${marginBottomMm}mm`,
            paddingLeft: `${marginLeftMm}mm`,
            paddingRight: `${marginRightMm}mm`,
            fontFamily: fontStack,
            fontSize: `${baseFontPt}pt`,
            lineHeight: lineSpacing,
          }}
        >
          {/* KOP SURAT */}
          {style.kopMode === 'CUSTOM_KOP_IMAGE' && kopUrl ? (
            <div className="mb-5">
              <img
                src={kopUrl}
                alt="Kop Surat Sekolah"
                className="mx-auto max-h-32 w-full object-contain"
              />
            </div>
          ) : style.kopMode !== 'NONE' ? (
            <div className="mb-5 border-b-[3px] border-double border-slate-900 pb-2.5">
              <div className="flex items-center gap-3">
                {leftKopLogo && (
                  <div className="w-[72px] shrink-0 text-center">
                    <img
                      src={leftKopLogo}
                      alt="Logo Instansi"
                      className="mx-auto h-16 w-auto object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-center">
                  {identity.department && (
                    <p className="text-[10.5pt] font-bold uppercase leading-tight text-slate-900">
                      {identity.department}
                    </p>
                  )}
                  <p className="mt-0.5 text-[13.5pt] font-bold uppercase leading-tight text-slate-900">
                    {identity.schoolName || '[Nama Sekolah di Pengaturan]'}
                  </p>
                  {identity.address && (
                    <p className="mt-0.5 text-[9pt] leading-snug text-slate-700">
                      {identity.address}
                    </p>
                  )}
                  {subMetaParts.length > 0 && (
                    <p className="mt-0.5 text-[8.5pt] leading-snug text-slate-700">
                      {subMetaParts.join('  |  ')}
                    </p>
                  )}
                </div>
                {rightKopLogo && (
                  <div className="w-[72px] shrink-0 text-center">
                    <img
                      src={rightKopLogo}
                      alt="Logo Sekolah"
                      className="mx-auto h-16 w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* TITLE & NUMBER */}
          <div className="mb-5 text-center">
            <h2 className="text-[13pt] font-bold uppercase text-slate-900">
              {proposal.title || 'PROPOSAL SEKOLAH'}
            </h2>
            {proposal.proposalNumber && proposal.proposalNumber !== '-' && (
              <p className="mt-0.5 text-[10.5pt] text-slate-700">
                Nomor: {proposal.proposalNumber}
              </p>
            )}
          </div>

          {/* IDENTITY TABLE */}
          {docData.showIdentitySection && (
            <table className="mb-5 w-full border-collapse border border-slate-300 text-[10pt]">
              <tbody>
                <tr>
                  <td className="w-[33%] border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                    Satuan Pendidikan
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5">
                    {identity.schoolName || '—'}
                  </td>
                </tr>
                {identity.npsn && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      NPSN
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5">
                      {identity.npsn}
                    </td>
                  </tr>
                )}
                {identity.address && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      Alamat Sekolah
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5">
                      {identity.address}
                    </td>
                  </tr>
                )}
                {(identity.phone || identity.email) && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      Kontak Resmi
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5">
                      {[identity.phone, identity.email].filter(Boolean).join(' / ')}
                    </td>
                  </tr>
                )}
                {proposal.recipient && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      Ditujukan Kepada
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5">
                      {proposal.recipient}
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                    Tanggal Pengajuan
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5">
                    {formatIndonesianDate(proposal.createdDate)}
                  </td>
                </tr>
                {totalBudget > 0 && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      Estimasi Kebutuhan Dana
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 font-semibold tabular-nums">
                      {formatRupiahCurrency(totalBudget)}
                    </td>
                  </tr>
                )}
                {signer.name && (
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold">
                      {signer.position || 'Kepala Sekolah'}
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5">
                      {signer.nip ? `${signer.name} (NIP. ${signer.nip})` : signer.name}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {/* DYNAMIC SECTIONS */}
          {activeSections.length === 0 ? (
            <div className="my-8 rounded border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Belum ada isi bagian proposal. Susun proposal menggunakan AI pada tab
              &ldquo;Buat dengan AI&rdquo; atau tambahkan bagian secara manual di panel Editor.
            </div>
          ) : (
            <div className="space-y-4">
              {activeSections.map((sec) => {
                const secBudgetTotal = computeBudgetSectionTotal(sec.budgetItems);
                return (
                  <section key={sec.id} className="space-y-2">
                    <h3 className="text-[11.5pt] font-bold text-slate-900">
                      {sec.title}
                    </h3>
                    {sec.subtitle && (
                      <p className="text-[10pt] italic text-slate-600">
                        {sec.subtitle}
                      </p>
                    )}

                    {sec.paragraphs.map((para, pIdx) => (
                      <p
                        key={`${sec.id}_p_${pIdx}`}
                        className="whitespace-pre-wrap text-justify text-slate-900"
                      >
                        {para}
                      </p>
                    ))}

                    {sec.tables.map((tbl) => (
                      <div key={tbl.id} className="my-3">
                        {tbl.title && (
                          <p className="mb-1 text-[10pt] font-bold text-slate-800">
                            {tbl.title}
                          </p>
                        )}
                        <table className="w-full border-collapse border border-slate-400 text-[9.5pt]">
                          <thead>
                            <tr className="bg-slate-100">
                              {tbl.columns.map((col, cIdx) => (
                                <th
                                  key={`${tbl.id}_h_${cIdx}`}
                                  className="border border-slate-400 px-2.5 py-1.5 text-left font-bold text-slate-900"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(tbl.rows.length > 0
                              ? tbl.rows
                              : [tbl.columns.map(() => '—')]
                            ).map((row, rIdx) => (
                              <tr key={`${tbl.id}_r_${rIdx}`}>
                                {tbl.columns.map((_, cIdx) => (
                                  <td
                                    key={`${tbl.id}_c_${rIdx}_${cIdx}`}
                                    className="border border-slate-400 px-2.5 py-1.5 align-top text-slate-800"
                                  >
                                    {row[cIdx] ?? ''}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}

                    {(sec.isBudgetSection || sec.budgetItems.length > 0) &&
                      sec.budgetItems.length > 0 && (
                        <div className="my-3">
                          <table className="w-full border-collapse border border-slate-400 text-[9.5pt] tabular-nums">
                            <thead>
                              <tr className="bg-slate-100 text-center">
                                <th className="w-10 border border-slate-400 px-2 py-1.5 font-bold">
                                  No
                                </th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left font-bold">
                                  Uraian Kebutuhan
                                </th>
                                <th className="w-24 border border-slate-400 px-2 py-1.5 font-bold">
                                  Volume
                                </th>
                                <th className="w-28 border border-slate-400 px-2 py-1.5 text-right font-bold">
                                  Harga Satuan
                                </th>
                                <th className="w-32 border border-slate-400 px-2 py-1.5 text-right font-bold">
                                  Jumlah
                                </th>
                                <th className="w-24 border border-slate-400 px-2 py-1.5 text-left font-bold">
                                  Ket.
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {sec.budgetItems.map((item, bIdx) => {
                                const subtotal = Math.round(
                                  Math.max(0, item.volume || 0) *
                                    Math.max(0, item.hargaSatuan || 0)
                                );
                                return (
                                  <tr key={item.id}>
                                    <td className="border border-slate-400 px-2 py-1.5 text-center">
                                      {bIdx + 1}
                                    </td>
                                    <td className="border border-slate-400 px-2 py-1.5">
                                      {item.uraian}
                                    </td>
                                    <td className="border border-slate-400 px-2 py-1.5 text-center">
                                      {item.volume} {item.satuan}
                                    </td>
                                    <td className="border border-slate-400 px-2 py-1.5 text-right">
                                      Rp {formatRupiahNumber(item.hargaSatuan)}
                                    </td>
                                    <td className="border border-slate-400 px-2 py-1.5 text-right">
                                      Rp {formatRupiahNumber(subtotal)}
                                    </td>
                                    <td className="border border-slate-400 px-2 py-1.5">
                                      {item.keterangan || '-'}
                                    </td>
                                  </tr>
                                );
                              })}
                              <tr className="bg-slate-50 font-bold">
                                <td
                                  colSpan={4}
                                  className="border border-slate-400 px-2 py-1.5 text-right"
                                >
                                  TOTAL RENCANA ANGGARAN BIAYA
                                </td>
                                <td className="border border-slate-400 px-2 py-1.5 text-right">
                                  {formatRupiahCurrency(secBudgetTotal)}
                                </td>
                                <td className="border border-slate-400 px-2 py-1.5" />
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}
                  </section>
                );
              })}
            </div>
          )}

          {/* APPROVAL / PENGESAHAN */}
          {docData.approval.enabled && (
            <div className="mt-8 pt-2">
              {docData.approval.title && (
                <h3 className="mb-3 text-center text-[11pt] font-bold uppercase text-slate-900">
                  {docData.approval.title}
                </h3>
              )}
              {docData.approval.introText && (
                <p className="mb-5 text-justify text-slate-900">
                  {docData.approval.introText}
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-8">
                <div>
                  {docData.approval.coSignerEnabled && (
                    <div className="text-[10.5pt]">
                      <p>Mengetahui,</p>
                      <p>{docData.approval.coSignerPosition || 'Ketua Pelaksana'}</p>
                      <div className="h-20" />
                      <p className="font-bold underline">
                        {docData.approval.coSignerName ||
                          '........................................'}
                      </p>
                      {docData.approval.coSignerNip && (
                        <p>NIP. {docData.approval.coSignerNip}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="text-[10.5pt]">
                  <p>
                    {placeLabel}, {dateLabel}
                  </p>
                  <p>{signer.position || 'Kepala Sekolah'}</p>
                  <div className="relative my-1.5 h-20">
                    {stempelUrl && (
                      <img
                        src={stempelUrl}
                        alt="Stempel Sekolah"
                        className="absolute left-0 top-0 h-20 w-auto object-contain opacity-90"
                      />
                    )}
                    {ttdUrl && (
                      <img
                        src={ttdUrl}
                        alt="Tanda Tangan Digital"
                        className="absolute left-5 top-1 h-[72px] w-auto object-contain"
                      />
                    )}
                  </div>
                  <p className="font-bold underline">
                    {signer.name || '........................................'}
                  </p>
                  <p>NIP. {signer.nip || '—'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
