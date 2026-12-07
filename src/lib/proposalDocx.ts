import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { SchoolSettings } from '../types/settings';
import type { ProposalRecord } from '../types/proposal';
import { resolveAssetUrl } from './authApi';
import {
  computeBudgetSectionTotal,
  computeDocumentTotalBudget,
  formatIndonesianDate,
  formatRupiahCurrency,
  formatRupiahNumber,
  resolveEffectiveProposalIdentity,
  resolveEffectiveProposalSigner,
} from './proposalHelpers';

interface LoadedDocxImage {
  data: Uint8Array;
  type: 'png' | 'jpg';
  width: number;
  height: number;
}

const CM_TO_TWIPS = 566.929;

function cmToTwips(cm: number, fallbackCm: number): number {
  const val = Number.isFinite(cm) && cm > 0 ? cm : fallbackCm;
  return Math.round(Math.max(1, Math.min(4, val)) * CM_TO_TWIPS);
}

async function loadImageForDocx(
  url: string | null | undefined
): Promise<LoadedDocxImage | null> {
  const resolved = resolveAssetUrl(url);
  if (!resolved) return null;
  try {
    const response = await fetch(resolved, { credentials: 'include' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const mime = (blob.type || '').toLowerCase();
    const type: 'png' | 'jpg' = mime.includes('png') ? 'png' : 'jpg';
    const arrayBuffer = await blob.arrayBuffer();
    const data = new Uint8Array(arrayBuffer);

    let width = 320;
    let height = 120;
    if (typeof Image !== 'undefined' && typeof FileReader !== 'undefined') {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
      if (dataUrl) {
        const dims = await new Promise<{ width: number; height: number }>(
          (resolve) => {
            const img = new Image();
            img.onload = () =>
              resolve({
                width: img.naturalWidth || 320,
                height: img.naturalHeight || 120,
              });
            img.onerror = () => resolve({ width: 320, height: 120 });
            img.src = dataUrl;
          }
        );
        width = dims.width;
        height = dims.height;
      }
    }

    return { data, type, width, height };
  } catch {
    return null;
  }
}

function fitDimensions(
  img: LoadedDocxImage,
  maxWidthPx: number,
  maxHeightPx: number
): { width: number; height: number } {
  const ratio = img.width / Math.max(1, img.height);
  let w = maxWidthPx;
  let h = w / Math.max(0.01, ratio);
  if (h > maxHeightPx) {
    h = maxHeightPx;
    w = h * ratio;
  }
  return {
    width: Math.max(16, Math.round(w)),
    height: Math.max(16, Math.round(h)),
  };
}

function sanitizeFileSlug(text: string): string {
  const cleaned = (text || 'Proposal-Sekolah')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return cleaned || 'Proposal-Sekolah';
}

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '94A3B8',
};

export async function buildProposalDocxBlob(
  proposal: ProposalRecord,
  settings: SchoolSettings
): Promise<Blob> {
  const docData = proposal.documentData;
  const style = docData.styleConfig;
  const identity = resolveEffectiveProposalIdentity(
    settings,
    docData.supplementalIdentity
  );
  const signer = resolveEffectiveProposalSigner(settings, docData.approval);

  const font = style.fontFamily || 'Times New Roman';
  const baseHalfPt = Math.round(Math.max(9, Math.min(14, style.fontSizePt || 11.5)) * 2);
  const lineVal = Math.round(Math.max(1.15, style.lineSpacing || 1.45) * 240);

  const [kopImg, logoImg, logoPemdaImg, ttdImg, stempelImg] = await Promise.all([
    style.kopMode === 'CUSTOM_KOP_IMAGE'
      ? loadImageForDocx(settings.files.kop?.url)
      : Promise.resolve(null),
    style.showSchoolLogo
      ? loadImageForDocx(settings.files.logo?.url)
      : Promise.resolve(null),
    style.showLogoPemda
      ? loadImageForDocx(settings.files.logoPemda?.url)
      : Promise.resolve(null),
    style.showSignatureAssets
      ? loadImageForDocx(settings.files.ttd?.url)
      : Promise.resolve(null),
    style.showSignatureAssets
      ? loadImageForDocx(settings.files.stempel?.url)
      : Promise.resolve(null),
  ]);

  const children: Array<Paragraph | Table> = [];

  // =========================================================================
  // 1. COVER PAGE (IF ENABLED)
  // =========================================================================
  if (docData.cover.enabled) {
    if (identity.department) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 360, after: 80 },
          children: [
            new TextRun({
              text: identity.department.toUpperCase(),
              bold: true,
              font,
              size: 24,
              color: '1E293B',
            }),
          ],
        })
      );
    }

    if (identity.schoolName) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: identity.schoolName.toUpperCase(),
              bold: true,
              font,
              size: 28,
              color: '0F172A',
            }),
          ],
        })
      );
    }

    if (identity.npsn) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 360 },
          children: [
            new TextRun({
              text: `NPSN: ${identity.npsn}`,
              font,
              size: 20,
              color: '475569',
            }),
          ],
        })
      );
    }

    const coverLogo = logoImg || logoPemdaImg;
    if (coverLogo) {
      const dims = fitDimensions(coverLogo, 128, 128);
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 360, after: 480 },
          children: [
            new ImageRun({
              data: coverLogo.data,
              type: coverLogo.type,
              transformation: dims,
            }),
          ],
        })
      );
    } else {
      children.push(new Paragraph({ spacing: { before: 480, after: 320 } }));
    }

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 240, after: 160 },
        children: [
          new TextRun({
            text: (docData.cover.mainTitle || proposal.title || 'PROPOSAL').toUpperCase(),
            bold: true,
            font,
            size: 34,
            color: '0F172A',
          }),
        ],
      })
    );

    if (docData.cover.subtitle) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: docData.cover.subtitle,
              font,
              size: 24,
              color: '334155',
            }),
          ],
        })
      );
    }

    if (proposal.proposalNumber && proposal.proposalNumber !== '-') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 360 },
          children: [
            new TextRun({
              text: `Nomor: ${proposal.proposalNumber}`,
              bold: true,
              font,
              size: 22,
              color: '0F172A',
            }),
          ],
        })
      );
    }

    const recipientText = docData.cover.recipientLine || proposal.recipient;
    if (recipientText) {
      children.push(
        new Table({
          width: { size: 75, type: WidthType.PERCENTAGE },
          alignment: AlignmentType.CENTER,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  margins: { top: 140, bottom: 140, left: 200, right: 200 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 60 },
                      children: [
                        new TextRun({
                          text: 'Diajukan Kepada:',
                          font,
                          size: 20,
                          color: '475569',
                        }),
                      ],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: recipientText,
                          bold: true,
                          font,
                          size: 22,
                          color: '0F172A',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    }

    children.push(new Paragraph({ spacing: { before: 720, after: 120 } }));

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        border: {
          top: { style: BorderStyle.SINGLE, size: 10, color: '1E293B' },
        },
        spacing: { before: 240, after: 80 },
        children: [
          new TextRun({
            text: (identity.schoolName || 'SEKOLAH').toUpperCase(),
            bold: true,
            font,
            size: 22,
            color: '0F172A',
          }),
        ],
      })
    );

    if (identity.address) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: identity.address,
              font,
              size: 19,
              color: '475569',
            }),
          ],
        })
      );
    }

    const placeYear = [
      docData.cover.placeLine || identity.city,
      docData.cover.yearLabel || identity.academicYear,
    ]
      .filter(Boolean)
      .join(' • ');
    if (placeYear) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: placeYear,
              bold: true,
              font,
              size: 20,
              color: '0F172A',
            }),
          ],
        })
      );
    }

    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // =========================================================================
  // 2. KOP SURAT RESMI
  // =========================================================================
  if (style.kopMode === 'CUSTOM_KOP_IMAGE' && kopImg) {
    const dims = fitDimensions(kopImg, 600, 120);
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new ImageRun({
            data: kopImg.data,
            type: kopImg.type,
            transformation: dims,
          }),
        ],
      })
    );
  } else if (style.kopMode !== 'NONE') {
    const leftLogo =
      style.kopMode === 'LOGO_KIRI'
        ? logoImg || logoPemdaImg
        : logoPemdaImg || null;
    const rightLogo = style.kopMode === 'STANDARD_DUAL_LOGO' ? logoImg : null;

    const kopCenterParas: Paragraph[] = [];
    if (identity.department) {
      kopCenterParas.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 20 },
          children: [
            new TextRun({
              text: identity.department.toUpperCase(),
              bold: true,
              font,
              size: 21,
              color: '0F172A',
            }),
          ],
        })
      );
    }
    kopCenterParas.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 20 },
        children: [
          new TextRun({
            text: (identity.schoolName || 'NAMA SEKOLAH').toUpperCase(),
            bold: true,
            font,
            size: 26,
            color: '0F172A',
          }),
        ],
      })
    );
    if (identity.address) {
      kopCenterParas.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 20 },
          children: [
            new TextRun({
              text: identity.address,
              font,
              size: 18,
              color: '334155',
            }),
          ],
        })
      );
    }
    const subMetaParts: string[] = [];
    if (identity.npsn) subMetaParts.push(`NPSN: ${identity.npsn}`);
    if (identity.phone) subMetaParts.push(`Telp. ${identity.phone}`);
    if (identity.email) subMetaParts.push(`Email: ${identity.email}`);
    if (subMetaParts.length > 0) {
      kopCenterParas.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: subMetaParts.join('  |  '),
              font,
              size: 17,
              color: '334155',
            }),
          ],
        })
      );
    }

    const rowCells: TableCell[] = [];
    if (leftLogo) {
      const dims = fitDimensions(leftLogo, 68, 68);
      rowCells.push(
        new TableCell({
          width: { size: 15, type: WidthType.PERCENTAGE },
          borders: {
            top: NO_BORDER,
            left: NO_BORDER,
            right: NO_BORDER,
            bottom: { style: BorderStyle.DOUBLE, size: 14, color: '0F172A' },
          },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: leftLogo.data,
                  type: leftLogo.type,
                  transformation: dims,
                }),
              ],
            }),
          ],
        })
      );
    }

    rowCells.push(
      new TableCell({
        width: {
          size: leftLogo && rightLogo ? 70 : leftLogo || rightLogo ? 85 : 100,
          type: WidthType.PERCENTAGE,
        },
        borders: {
          top: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          bottom: { style: BorderStyle.DOUBLE, size: 14, color: '0F172A' },
        },
        margins: { bottom: 80 },
        children: kopCenterParas,
      })
    );

    if (rightLogo) {
      const dims = fitDimensions(rightLogo, 68, 68);
      rowCells.push(
        new TableCell({
          width: { size: 15, type: WidthType.PERCENTAGE },
          borders: {
            top: NO_BORDER,
            left: NO_BORDER,
            right: NO_BORDER,
            bottom: { style: BorderStyle.DOUBLE, size: 14, color: '0F172A' },
          },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: rightLogo.data,
                  type: rightLogo.type,
                  transformation: dims,
                }),
              ],
            }),
          ],
        })
      );
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: rowCells })],
      })
    );
    children.push(new Paragraph({ spacing: { after: 180 } }));
  }

  // =========================================================================
  // 3. JUDUL & NOMOR PROPOSAL
  // =========================================================================
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: (proposal.title || 'PROPOSAL SEKOLAH').toUpperCase(),
          bold: true,
          font,
          size: baseHalfPt + 3,
          color: '0F172A',
        }),
      ],
    })
  );

  if (proposal.proposalNumber && proposal.proposalNumber !== '-') {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: `Nomor: ${proposal.proposalNumber}`,
            font,
            size: Math.max(18, baseHalfPt - 1),
            color: '334155',
          }),
        ],
      })
    );
  }

  // =========================================================================
  // 4. IDENTITAS PENGUSUL
  // =========================================================================
  if (docData.showIdentitySection) {
    const totalDocBudget = computeDocumentTotalBudget(docData) || proposal.targetBudget;
    const infoRows: Array<[string, string]> = [
      ['Satuan Pendidikan', identity.schoolName || '—'],
    ];
    if (identity.npsn) infoRows.push(['NPSN', identity.npsn]);
    if (identity.address) infoRows.push(['Alamat Sekolah', identity.address]);
    if (identity.phone || identity.email) {
      infoRows.push([
        'Kontak Resmi',
        [identity.phone, identity.email].filter(Boolean).join(' / '),
      ]);
    }
    if (proposal.recipient) infoRows.push(['Ditujukan Kepada', proposal.recipient]);
    infoRows.push(['Tanggal Pengajuan', formatIndonesianDate(proposal.createdDate)]);
    if (totalDocBudget > 0) {
      infoRows.push(['Estimasi Kebutuhan Dana', formatRupiahCurrency(totalDocBudget)]);
    }
    if (signer.name) {
      infoRows.push([
        signer.position || 'Kepala Sekolah',
        signer.nip ? `${signer.name} (NIP. ${signer.nip})` : signer.name,
      ]);
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: infoRows.map(
          ([k, v]) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 32, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  margins: { top: 70, bottom: 70, left: 120, right: 120 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: k,
                          bold: true,
                          font,
                          size: Math.max(18, baseHalfPt - 2),
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 68, type: WidthType.PERCENTAGE },
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  margins: { top: 70, bottom: 70, left: 120, right: 120 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: v,
                          font,
                          size: Math.max(18, baseHalfPt - 2),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            })
        ),
      })
    );
    children.push(new Paragraph({ spacing: { after: 200 } }));
  }

  // =========================================================================
  // 5. SECTIONS, TABLES & RAB
  // =========================================================================
  const activeSections = docData.sections.filter((sec) => sec.enabled);
  for (const sec of activeSections) {
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: sec.title,
            bold: true,
            font,
            size: baseHalfPt + 2,
            color: '0F172A',
          }),
        ],
      })
    );

    if (sec.subtitle) {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: sec.subtitle,
              italics: true,
              font,
              size: Math.max(18, baseHalfPt - 1),
              color: '475569',
            }),
          ],
        })
      );
    }

    for (const para of sec.paragraphs) {
      const cleanPara = (para || '').trim();
      if (!cleanPara) continue;
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 100, line: lineVal },
          children: [
            new TextRun({
              text: cleanPara,
              font,
              size: baseHalfPt,
              color: '0F172A',
            }),
          ],
        })
      );
    }

    for (const tbl of sec.tables) {
      if (!tbl.columns.length) continue;
      if (tbl.title) {
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 60 },
            children: [
              new TextRun({
                text: tbl.title,
                bold: true,
                font,
                size: Math.max(18, baseHalfPt - 1),
              }),
            ],
          })
        );
      }

      const headerRow = new TableRow({
        tableHeader: true,
        children: tbl.columns.map(
          (col) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              borders: {
                top: THIN_BORDER,
                bottom: THIN_BORDER,
                left: THIN_BORDER,
                right: THIN_BORDER,
              },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: col,
                      bold: true,
                      font,
                      size: Math.max(17, baseHalfPt - 2),
                    }),
                  ],
                }),
              ],
            })
        ),
      });

      const bodyRows = (
        tbl.rows.length > 0 ? tbl.rows : [tbl.columns.map(() => '—')]
      ).map(
        (r) =>
          new TableRow({
            children: tbl.columns.map(
              (_, colIdx) =>
                new TableCell({
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: r[colIdx] ?? '',
                          font,
                          size: Math.max(17, baseHalfPt - 2),
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        })
      );
      children.push(new Paragraph({ spacing: { after: 120 } }));
    }

    if ((sec.isBudgetSection || sec.budgetItems.length > 0) && sec.budgetItems.length > 0) {
      const secTotal = computeBudgetSectionTotal(sec.budgetItems);
      const rabCols = [
        { label: 'No', width: 8, align: AlignmentType.CENTER },
        { label: 'Uraian Kebutuhan', width: 32, align: AlignmentType.LEFT },
        { label: 'Volume', width: 14, align: AlignmentType.CENTER },
        { label: 'Harga Satuan', width: 16, align: AlignmentType.RIGHT },
        { label: 'Jumlah', width: 17, align: AlignmentType.RIGHT },
        { label: 'Ket.', width: 13, align: AlignmentType.LEFT },
      ];

      const headerRow = new TableRow({
        tableHeader: true,
        children: rabCols.map(
          (col) =>
            new TableCell({
              width: { size: col.width, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
              borders: {
                top: THIN_BORDER,
                bottom: THIN_BORDER,
                left: THIN_BORDER,
                right: THIN_BORDER,
              },
              margins: { top: 80, bottom: 80, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: col.label,
                      bold: true,
                      font,
                      size: Math.max(17, baseHalfPt - 2),
                    }),
                  ],
                }),
              ],
            })
        ),
      });

      const itemRows = sec.budgetItems.map((item, idx) => {
        const subtotal = Math.round(
          Math.max(0, item.volume || 0) * Math.max(0, item.hargaSatuan || 0)
        );
        const vals = [
          String(idx + 1),
          item.uraian,
          `${item.volume} ${item.satuan}`,
          `Rp ${formatRupiahNumber(item.hargaSatuan)}`,
          `Rp ${formatRupiahNumber(subtotal)}`,
          item.keterangan || '-',
        ];
        return new TableRow({
          children: vals.map(
            (val, cIdx) =>
              new TableCell({
                width: { size: rabCols[cIdx].width, type: WidthType.PERCENTAGE },
                borders: {
                  top: THIN_BORDER,
                  bottom: THIN_BORDER,
                  left: THIN_BORDER,
                  right: THIN_BORDER,
                },
                margins: { top: 70, bottom: 70, left: 80, right: 80 },
                children: [
                  new Paragraph({
                    alignment: rabCols[cIdx].align,
                    children: [
                      new TextRun({
                        text: val,
                        font,
                        size: Math.max(17, baseHalfPt - 2),
                      }),
                    ],
                  }),
                ],
              })
          ),
        });
      });

      const totalRow = new TableRow({
        children: [
          new TableCell({
            columnSpan: 4,
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: THIN_BORDER,
              right: THIN_BORDER,
            },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'TOTAL RENCANA ANGGARAN BIAYA',
                    bold: true,
                    font,
                    size: Math.max(17, baseHalfPt - 2),
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: THIN_BORDER,
              right: THIN_BORDER,
            },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: formatRupiahCurrency(secTotal),
                    bold: true,
                    font,
                    size: Math.max(17, baseHalfPt - 2),
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: THIN_BORDER,
              right: THIN_BORDER,
            },
            children: [new Paragraph({})],
          }),
        ],
      });

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...itemRows, totalRow],
        })
      );
      children.push(new Paragraph({ spacing: { after: 140 } }));
    }
  }

  // =========================================================================
  // 6. PENUTUP & LEMBAR PENGESAHAN
  // =========================================================================
  if (docData.approval.enabled) {
    if (docData.approval.title) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 100 },
          children: [
            new TextRun({
              text: docData.approval.title.toUpperCase(),
              bold: true,
              font,
              size: baseHalfPt + 1,
              color: '0F172A',
            }),
          ],
        })
      );
    }

    if (docData.approval.introText) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 200, line: lineVal },
          children: [
            new TextRun({
              text: docData.approval.introText,
              font,
              size: baseHalfPt,
            }),
          ],
        })
      );
    }

    const placeLabel = docData.approval.place || identity.city || 'Tempat';
    const dateLabel = formatIndonesianDate(
      docData.approval.date || proposal.createdDate
    );

    const rightSigParagraphs: Paragraph[] = [
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: `${placeLabel}, ${dateLabel}`,
            font,
            size: baseHalfPt,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: signer.position || 'Kepala Sekolah',
            font,
            size: baseHalfPt,
          }),
        ],
      }),
    ];

    const sigRuns: Array<ImageRun | TextRun> = [];
    if (style.showSignatureAssets) {
      if (stempelImg) {
        const dims = fitDimensions(stempelImg, 78, 72);
        sigRuns.push(
          new ImageRun({
            data: stempelImg.data,
            type: stempelImg.type,
            transformation: dims,
          })
        );
      }
      if (ttdImg) {
        const dims = fitDimensions(ttdImg, 118, 72);
        sigRuns.push(
          new ImageRun({
            data: ttdImg.data,
            type: ttdImg.type,
            transformation: dims,
          })
        );
      }
    }

    if (sigRuns.length > 0) {
      rightSigParagraphs.push(
        new Paragraph({
          spacing: { before: 60, after: 60 },
          children: sigRuns,
        })
      );
    } else {
      rightSigParagraphs.push(new Paragraph({ spacing: { before: 420, after: 260 } }));
    }

    rightSigParagraphs.push(
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: signer.name || '........................................',
            bold: true,
            underline: {},
            font,
            size: baseHalfPt,
          }),
        ],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `NIP. ${signer.nip || '—'}`,
            font,
            size: baseHalfPt,
          }),
        ],
      })
    );

    const leftSigParagraphs: Paragraph[] = docData.approval.coSignerEnabled
      ? [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: 'Mengetahui,',
                font,
                size: baseHalfPt,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: docData.approval.coSignerPosition || 'Ketua Pelaksana',
                font,
                size: baseHalfPt,
              }),
            ],
          }),
          new Paragraph({ spacing: { before: 420, after: 260 } }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text:
                  docData.approval.coSignerName ||
                  '........................................',
                bold: true,
                underline: {},
                font,
                size: baseHalfPt,
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: docData.approval.coSignerNip
                  ? `NIP. ${docData.approval.coSignerNip}`
                  : '',
                font,
                size: baseHalfPt,
              }),
            ],
          }),
        ]
      : [new Paragraph({})];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 52, type: WidthType.PERCENTAGE },
                borders: {
                  top: NO_BORDER,
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                children: leftSigParagraphs,
              }),
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                borders: {
                  top: NO_BORDER,
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                children: rightSigParagraphs,
              }),
            ],
          }),
        ],
      })
    );
  }

  const pageWidthTwips = style.paperSize === 'F4' ? 12190 : 11906;
  const pageHeightTwips = style.paperSize === 'F4' ? 18709 : 16838;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: pageWidthTwips,
              height: pageHeightTwips,
            },
            margin: {
              top: cmToTwips(style.marginTopCm, 2.0),
              bottom: cmToTwips(style.marginBottomCm, 2.0),
              left: cmToTwips(style.marginLeftCm, 2.5),
              right: cmToTwips(style.marginRightCm, 2.0),
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function downloadProposalDocx(
  proposal: ProposalRecord,
  settings: SchoolSettings
): Promise<void> {
  const blob = await buildProposalDocxBlob(proposal, settings);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileSlug(proposal.title)}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
