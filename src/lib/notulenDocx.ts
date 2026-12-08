import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { SchoolSettings } from '../types/settings';
import type { NotulenRecord } from '../types/notulen';
import { resolveAssetUrl } from './authApi';
import { formatCityTitleCase, formatIndonesianFullDate } from './letterHelpers';
import { formatNotulenDayAndDate } from './notulenHelpers';

interface LoadedDocxImage {
  data: Uint8Array;
  type: 'png' | 'jpg';
  width: number;
  height: number;
}

const CM_TO_TWIPS = 566.929;

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '64748B',
};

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
  const cleaned = (text || 'Notulen-Rapat')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return cleaned || 'Notulen-Rapat';
}

function splitParagraphLines(text: string): string[] {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return ['—'];
  return normalized.split('\n');
}

export async function buildNotulenDocxBlob(
  record: NotulenRecord,
  settings: SchoolSettings
): Promise<Blob> {
  const font = 'Times New Roman';
  const bodySize = 23; // 11.5pt
  const lineSpacing = Math.round(1.4 * 240);

  const schoolName =
    settings.identity.schoolName?.trim() || 'SATUAN PENDIDIKAN';
  const department = settings.identity.department?.trim() || '';
  const address = settings.identity.address?.trim() || '';
  const city = formatCityTitleCase(settings.identity.city || '') || 'Tempat';

  const [kopImg, logoImg, logoPemdaImg, ttdImg, stempelImg] = await Promise.all([
    record.showKop && settings.files.kop?.url
      ? loadImageForDocx(settings.files.kop?.url)
      : Promise.resolve(null),
    record.showKop && settings.files.logo?.url
      ? loadImageForDocx(settings.files.logo?.url)
      : Promise.resolve(null),
    record.showKop && settings.files.logoPemda?.url
      ? loadImageForDocx(settings.files.logoPemda?.url)
      : Promise.resolve(null),
    record.showSignatureAssets && settings.files.ttd?.url
      ? loadImageForDocx(settings.files.ttd?.url)
      : Promise.resolve(null),
    record.showSignatureAssets && settings.files.stempel?.url
      ? loadImageForDocx(settings.files.stempel?.url)
      : Promise.resolve(null),
  ]);

  const children: Array<Paragraph | Table> = [];

  // 1. KOP SEKOLAH OTOMATIS
  if (record.showKop) {
    if (kopImg) {
      const dims = fitDimensions(kopImg, 600, 120);
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 180 },
          children: [
            new ImageRun({
              data: kopImg.data,
              type: kopImg.type,
              transformation: dims,
            }),
          ],
        })
      );
    } else {
      const leftLogo = logoPemdaImg || logoImg;
      const rightLogo = logoPemdaImg && logoImg ? logoImg : null;

      const centerParas: Paragraph[] = [];
      if (department) {
        centerParas.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 20 },
            children: [
              new TextRun({
                text: department.toUpperCase(),
                bold: true,
                font,
                size: 22,
                color: '0F172A',
              }),
            ],
          })
        );
      }
      centerParas.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 20 },
          children: [
            new TextRun({
              text: schoolName.toUpperCase(),
              bold: true,
              font,
              size: 28,
              color: '0F172A',
            }),
          ],
        })
      );
      if (address) {
        centerParas.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 20 },
            children: [
              new TextRun({
                text: address,
                font,
                size: 18,
                color: '334155',
              }),
            ],
          })
        );
      } else if (settings.identity.city) {
        centerParas.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: city,
                font,
                size: 18,
                color: '334155',
              }),
            ],
          })
        );
      }

      const rowCells: TableCell[] = [];
      if (leftLogo) {
        const dims = fitDimensions(leftLogo, 66, 66);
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
            size: leftLogo && rightLogo ? 70 : leftLogo ? 85 : 100,
            type: WidthType.PERCENTAGE,
          },
          borders: {
            top: NO_BORDER,
            left: NO_BORDER,
            right: NO_BORDER,
            bottom: { style: BorderStyle.DOUBLE, size: 14, color: '0F172A' },
          },
          margins: { bottom: 80 },
          children: centerParas,
        })
      );

      if (rightLogo) {
        const dims = fitDimensions(rightLogo, 66, 66);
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
    }
  }

  // 2. JUDUL NOTULEN RAPAT & NOMOR
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 40 },
      children: [
        new TextRun({
          text: 'NOTULEN RAPAT',
          bold: true,
          underline: {},
          font,
          size: 28,
          color: '000000',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `Nomor : ${record.notulenNumber || '—'}`,
          font,
          size: bodySize,
          color: '000000',
        }),
      ],
    })
  );

  // 3. TABEL INFORMASI RAPAT
  const infoRowsData: Array<[string, string]> = [
    ['Agenda / Judul Rapat', record.title || '—'],
    [
      'Hari / Tanggal',
      formatNotulenDayAndDate(record.meetingDay, record.meetingDate),
    ],
    ['Waktu', record.meetingTime || '—'],
    ['Tempat', record.location || '—'],
    [
      'Pimpinan Rapat',
      record.leaderName
        ? [
            record.leaderName,
            record.leaderRole ? `(${record.leaderRole})` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : '—',
    ],
    [
      'Notulis',
      record.notulisName
        ? [
            record.notulisName,
            record.notulisRole ? `(${record.notulisRole})` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : '—',
    ],
  ];

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: infoRowsData.map(
        ([label, val]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 28, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.SOLID,
                  color: 'F8FAFC',
                  fill: 'F8FAFC',
                },
                borders: {
                  top: THIN_BORDER,
                  bottom: THIN_BORDER,
                  left: THIN_BORDER,
                  right: THIN_BORDER,
                },
                margins: { top: 70, bottom: 70, left: 110, right: 110 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: label,
                        bold: true,
                        font,
                        size: 21,
                        color: '0F172A',
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 72, type: WidthType.PERCENTAGE },
                borders: {
                  top: THIN_BORDER,
                  bottom: THIN_BORDER,
                  left: THIN_BORDER,
                  right: THIN_BORDER,
                },
                margins: { top: 70, bottom: 70, left: 110, right: 110 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: val,
                        bold: label === 'Agenda / Judul Rapat',
                        font,
                        size: 21,
                        color: '0F172A',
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

  // Helper section heading + body
  const appendSectionHeading = (title: string) => {
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 80 },
        children: [
          new TextRun({
            text: title,
            bold: true,
            font,
            size: 23,
            color: '0F172A',
          }),
        ],
      })
    );
  };

  const appendTextLines = (raw: string) => {
    for (const line of splitParagraphLines(raw)) {
      children.push(
        new Paragraph({
          alignment: line.trim() ? AlignmentType.LEFT : AlignmentType.LEFT,
          spacing: { after: 70, line: lineSpacing },
          children: [
            new TextRun({
              text: line || ' ',
              font,
              size: bodySize,
              color: '0F172A',
            }),
          ],
        })
      );
    }
  };

  // 4. DAFTAR PESERTA RAPAT
  appendSectionHeading('A. Daftar Peserta Rapat');
  if (record.participants.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              { label: 'No.', pct: 8, align: AlignmentType.CENTER },
              { label: 'Nama Peserta', pct: 40, align: AlignmentType.LEFT },
              { label: 'Jabatan / Unsur', pct: 30, align: AlignmentType.LEFT },
              { label: 'NIP / Keterangan', pct: 22, align: AlignmentType.LEFT },
            ].map(
              (col) =>
                new TableCell({
                  width: { size: col.pct, type: WidthType.PERCENTAGE },
                  shading: {
                    type: ShadingType.SOLID,
                    color: 'F1F5F9',
                    fill: 'F1F5F9',
                  },
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  margins: { top: 70, bottom: 70, left: 90, right: 90 },
                  children: [
                    new Paragraph({
                      alignment: col.align,
                      children: [
                        new TextRun({
                          text: col.label,
                          bold: true,
                          font,
                          size: 20,
                          color: '0F172A',
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
          ...record.participants.map(
            (p, idx) =>
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 8, type: WidthType.PERCENTAGE },
                    borders: {
                      top: THIN_BORDER,
                      bottom: THIN_BORDER,
                      left: THIN_BORDER,
                      right: THIN_BORDER,
                    },
                    margins: { top: 60, bottom: 60, left: 80, right: 80 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: String(idx + 1),
                            font,
                            size: 20,
                            color: '0F172A',
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 40, type: WidthType.PERCENTAGE },
                    borders: {
                      top: THIN_BORDER,
                      bottom: THIN_BORDER,
                      left: THIN_BORDER,
                      right: THIN_BORDER,
                    },
                    margins: { top: 60, bottom: 60, left: 90, right: 90 },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: p.name || '—',
                            font,
                            size: 20,
                            color: '0F172A',
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 30, type: WidthType.PERCENTAGE },
                    borders: {
                      top: THIN_BORDER,
                      bottom: THIN_BORDER,
                      left: THIN_BORDER,
                      right: THIN_BORDER,
                    },
                    margins: { top: 60, bottom: 60, left: 90, right: 90 },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: p.role || '—',
                            font,
                            size: 20,
                            color: '0F172A',
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 22, type: WidthType.PERCENTAGE },
                    borders: {
                      top: THIN_BORDER,
                      bottom: THIN_BORDER,
                      left: THIN_BORDER,
                      right: THIN_BORDER,
                    },
                    margins: { top: 60, bottom: 60, left: 90, right: 90 },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: p.nip || '—',
                            font,
                            size: 20,
                            color: '0F172A',
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              })
          ),
        ],
      })
    );
  } else {
    appendTextLines('Daftar peserta terlampir.');
  }

  // 5. URAIAN PEMBAHASAN RAPAT
  appendSectionHeading('B. Uraian Pembahasan Rapat');
  appendTextLines(record.discussion);

  // 6. HASIL KEPUTUSAN RAPAT
  appendSectionHeading('C. Hasil Keputusan Rapat');
  appendTextLines(record.decisions);

  // 7. KESIMPULAN ATAU TINDAK LANJUT
  appendSectionHeading('D. Kesimpulan / Tindak Lanjut');
  appendTextLines(record.followUp);

  // 8. CATATAN TAMBAHAN (OPSIONAL)
  if ((record.notes || '').trim()) {
    appendSectionHeading('E. Catatan Tambahan');
    appendTextLines(record.notes);
  }

  // 9. TANDA TANGAN PIMPINAN RAPAT & NOTULIS
  const formattedDate = formatIndonesianFullDate(record.meetingDate);
  const placeDateLine = formattedDate ? `${city}, ${formattedDate}` : city;

  const leftSignChildren: Paragraph[] = [
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({ text: 'Mengetahui,', font, size: 22, color: '0F172A' }),
      ],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: record.leaderRole
            ? `Pimpinan Rapat (${record.leaderRole})`
            : 'Pimpinan Rapat',
          bold: true,
          font,
          size: 22,
          color: '0F172A',
        }),
      ],
    }),
  ];

  const signAssetsRuns: ImageRun[] = [];
  if (stempelImg) {
    signAssetsRuns.push(
      new ImageRun({
        data: stempelImg.data,
        type: stempelImg.type,
        transformation: fitDimensions(stempelImg, 78, 68),
      })
    );
  }
  if (ttdImg) {
    signAssetsRuns.push(
      new ImageRun({
        data: ttdImg.data,
        type: ttdImg.type,
        transformation: fitDimensions(ttdImg, 88, 68),
      })
    );
  }

  if (signAssetsRuns.length > 0) {
    leftSignChildren.push(
      new Paragraph({
        spacing: { before: 40, after: 40 },
        children: signAssetsRuns,
      })
    );
  } else {
    leftSignChildren.push(
      new Paragraph({ spacing: { before: 420, after: 420 } })
    );
  }

  leftSignChildren.push(
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: record.leaderName || '—',
          bold: true,
          underline: {},
          font,
          size: 22,
          color: '0F172A',
        }),
      ],
    })
  );
  if (record.leaderNip) {
    leftSignChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `NIP. ${record.leaderNip}`,
            font,
            size: 20,
            color: '0F172A',
          }),
        ],
      })
    );
  }

  const rightSignChildren: Paragraph[] = [
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({ text: placeDateLine, font, size: 22, color: '0F172A' }),
      ],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: record.notulisRole
            ? `Notulis (${record.notulisRole})`
            : 'Notulis',
          bold: true,
          font,
          size: 22,
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 420, after: 420 } }),
    new Paragraph({
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: record.notulisName || '—',
          bold: true,
          underline: {},
          font,
          size: 22,
          color: '0F172A',
        }),
      ],
    }),
  ];
  if (record.notulisNip) {
    rightSignChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `NIP. ${record.notulisNip}`,
            font,
            size: 20,
            color: '0F172A',
          }),
        ],
      })
    );
  }

  children.push(new Paragraph({ spacing: { before: 260 } }));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: {
                top: NO_BORDER,
                bottom: NO_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
              },
              margins: { right: 160 },
              children: leftSignChildren,
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: {
                top: NO_BORDER,
                bottom: NO_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
              },
              margins: { left: 160 },
              children: rightSignChildren,
            }),
          ],
        }),
      ],
    })
  );

  const isF4 = record.paperSize === 'F4';
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round((isF4 ? 21.5 : 21.0) * CM_TO_TWIPS),
              height: Math.round((isF4 ? 33.0 : 29.7) * CM_TO_TWIPS),
            },
            margin: {
              top: Math.round(1.6 * CM_TO_TWIPS),
              bottom: Math.round(1.6 * CM_TO_TWIPS),
              left: Math.round(2.0 * CM_TO_TWIPS),
              right: Math.round(1.8 * CM_TO_TWIPS),
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function downloadNotulenDocx(
  record: NotulenRecord,
  settings: SchoolSettings
): Promise<void> {
  const blob = await buildNotulenDocxBlob(record, settings);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Notulen-Rapat-${sanitizeFileSlug(record.title)}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
