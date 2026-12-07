import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  ProposalAiPromptInput,
  ProposalBudgetItem,
  ProposalCoverConfig,
  ProposalSection,
  ProposalSupplementalIdentity,
  ProposalTable,
} from '../src/types/proposal.ts';
import { sanitizeProposalType } from './proposalStore.ts';

const PROPOSAL_AI_MODEL = 'gemini-4-hydrogen';

export class ProposalAiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new ProposalAiError(
      503,
      'Layanan AI belum dikonfigurasi pada server (GEMINI_API_KEY belum tersedia).'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface GenerateProposalAiRequest {
  promptInput: ProposalAiPromptInput;
  identity: ProposalSupplementalIdentity;
  signer: {
    position: string;
    name: string;
    nip: string;
  };
  proposalNumber: string;
  createdDate: string;
}

export interface GenerateProposalAiResult {
  normalizedTitle: string;
  cover: Pick<ProposalCoverConfig, 'mainTitle' | 'subtitle' | 'recipientLine'>;
  sections: ProposalSection[];
  approvalIntroText: string;
  aiWarnings: string[];
}

const PROPOSAL_TYPE_DESCRIPTIONS: Record<string, string> = {
  KEGIATAN_SEKOLAH: 'Proposal Kegiatan Sekolah',
  BANTUAN_DANA_SARPRAS: 'Proposal Bantuan Dana / Sarana dan Prasarana Sekolah',
  PERINGATAN_HARI_BESAR: 'Proposal Peringatan Hari Besar Nasional / Keagamaan',
  PENGADAAN_BARANG: 'Proposal Pengadaan Barang / Perlengkapan Sekolah',
  KEGIATAN_SISWA: 'Proposal Kegiatan Kesiswaan / Ekstrakurikuler',
  PELATIHAN_GURU: 'Proposal Workshop / Peningkatan Kompetensi Guru',
  LAINNYA: 'Proposal Resmi Administrasi Sekolah',
};

const PROPOSAL_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    normalizedTitle: { type: Type.STRING },
    cover: {
      type: Type.OBJECT,
      properties: {
        mainTitle: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        recipientLine: { type: Type.STRING },
      },
      required: ['mainTitle', 'subtitle', 'recipientLine'],
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          isBudgetSection: { type: Type.BOOLEAN },
          paragraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          tables: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                columns: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                rows: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
              },
              required: ['title', 'columns', 'rows'],
            },
          },
          budgetItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                uraian: { type: Type.STRING },
                volume: { type: Type.NUMBER },
                satuan: { type: Type.STRING },
                hargaSatuan: { type: Type.NUMBER },
                keterangan: { type: Type.STRING },
              },
              required: ['uraian', 'volume', 'satuan', 'hargaSatuan', 'keterangan'],
            },
          },
        },
        required: [
          'key',
          'title',
          'subtitle',
          'isBudgetSection',
          'paragraphs',
          'tables',
          'budgetItems',
        ],
      },
    },
    approvalIntroText: { type: Type.STRING },
    aiWarnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'normalizedTitle',
    'cover',
    'sections',
    'approvalIntroText',
    'aiWarnings',
  ],
};

function parseBudgetNumber(raw: string): number {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function generateProposalWithGemini(
  req: GenerateProposalAiRequest
): Promise<GenerateProposalAiResult> {
  const title = (req.promptInput?.title || '').trim();
  const purpose = (req.promptInput?.purpose || '').trim();
  const background = (req.promptInput?.background || '').trim();

  if (!title) {
    throw new ProposalAiError(400, 'Judul atau jenis proposal wajib diisi sebelum membuat draf dengan AI.');
  }
  if (!purpose && !background) {
    throw new ProposalAiError(
      400,
      'Isi minimal Tujuan Proposal atau Latar Belakang agar AI dapat menyusun isi proposal yang tepat.'
    );
  }

  const client = getGeminiClient();
  const proposalType = sanitizeProposalType(req.promptInput.proposalType);
  const typeLabel = PROPOSAL_TYPE_DESCRIPTIONS[proposalType] || 'Proposal Resmi Sekolah';
  const budgetNumeric = parseBudgetNumber(req.promptInput.budgetAmount);

  const knownSchoolLines = [
    `Nama Sekolah: ${req.identity.schoolName || '[Belum diisi di Pengaturan]'}`,
    `NPSN: ${req.identity.npsn || '[Belum tersedia]'}`,
    `Instansi/Dinas: ${req.identity.department || '[Belum diisi]'}`,
    `Alamat: ${req.identity.address || '[Belum diisi]'}`,
    `Kota/Kabupaten: ${req.identity.city || '[Belum diisi]'}`,
    `Tahun Pelajaran: ${req.identity.academicYear || '[Belum diisi]'}`,
    `Telepon: ${req.identity.phone || '[Belum tersedia]'}`,
    `Email: ${req.identity.email || '[Belum tersedia]'}`,
    `Penandatangan: ${req.signer.position || 'Kepala Sekolah'} — ${req.signer.name || '[Belum diisi]'} (NIP: ${req.signer.nip || '[Belum diisi]'})`,
  ].join('\n');

  const systemInstruction = `Anda adalah penyusun naskah dinas pendidikan Indonesia ahli yang menyusun PROPOSAL RESMI SEKOLAH dalam Bahasa Indonesia resmi, baku, terstruktur, dan siap dicetak/diajukan.

ATURAN MUTLAK (WAJIB DIPATUHI):
1. DILARANG KERAS mengarang, menebak, atau membuat data contoh palsu (seperti nama kepala sekolah fiktif, nama guru fiktif, NIP fiktif, NPSN acak, nomor telepon/email fiktif, alamat palsu, tanggal pasti yang tidak diberikan, atau jumlah anggaran fiktif).
2. Gunakan HANYA data identitas sekolah terverifikasi yang disediakan di bawah ini. Jika ada data yang bertanda "[Belum tersedia]" atau tidak diberikan pengguna (misalnya tanggal spesifik kegiatan, lokasi detail, nama penanggung jawab panitia, atau nomor surat tambahan), tuliskan penanda eksplisit yang jelas seperti "[Lengkapi Tanggal Pelaksanaan]" atau "[Isi Nama Koordinator]" dan catat kekurangannya di array "aiWarnings".
3. Susun bab-bab proposal SECARA RELEVAN berdasarkan jenis proposal dan kebutuhan pengguna. JANGAN memaksakan bagian yang tidak relevan.
   - Bab yang dapat dipilih sesuai relevansi: Pendahuluan, Latar Belakang, Maksud dan Tujuan, Sasaran Kegiatan, Rencana Pelaksanaan / Program Kegiatan, Waktu dan Tempat Pelaksanaan, Susunan Pelaksana / Panitia (gunakan placeholder "[Isi Nama ...]" jika belum ada nama), Rencana Anggaran Biaya (RAB), dan Penutup.
   - JANGAN membuat bab khusus "Halaman Sampul", "Identitas Sekolah", atau "Lembar Pengesahan" di dalam array "sections" karena bagian-bagian tersebut dirender oleh kerangka dokumen resmi aplikasi secara otomatis menggunakan data Pengaturan Sekolah.
4. Pengaturan Anggaran / RAB:
   - Jika pengguna memberikan nominal anggaran (budgetNumeric > 0), susun bab RAB dengan "isBudgetSection": true dan isi "budgetItems" yang masuk akal dengan total jumlah (volume * hargaSatuan) mendekati atau tepat sama dengan nominal anggaran tersebut, lalu ingatkan di "aiWarnings" agar rincian harga satuan disesuaikan dengan RKAS / SSH sekolah.
   - Jika pengguna TIDAK mengisi nominal anggaran dan proposal bukan permohonan dana khusus, JANGAN mengarang angka anggaran (kosongkan "budgetItems": []). Jika proposal adalah bantuan dana/pengadaan tetapi nominal belum diisi pengguna, Anda dapat menyertakan bab Rencana Kebutuhan tanpa mengarang total rupiah palsu, atau sediakan 1–3 baris contoh item dengan hargaSatuan = 0 dan beri catatan pada "aiWarnings" agar pengguna mengisi estimasi biaya riil.
5. Gunakan struktur paragraf yang formal, padat, komunikatif, tidak bertele-tele, dan tanpa format markdown (**bold**, # heading, dsb.) di dalam string teks.`;

  const userPrompt = `Susun proposal sekolah resmi berdasarkan permintaan berikut:

DATA IDENTITAS SEKOLAH (RESMI DARI PENGATURAN):
${knownSchoolLines}
Nomor Proposal: ${req.proposalNumber}
Tanggal Proposal: ${req.createdDate}

INPUT PENGGUNA:
- Kategori/Jenis Proposal: ${typeLabel}
- Judul / Topik Proposal: ${title}
- Penerima / Tujuan Pengajuan: ${req.promptInput.recipient || '[Belum disebutkan — tandai untuk dilengkapi]'}
- Tujuan Proposal: ${purpose || '[Belum diisi]'}
- Latar Belakang / Alasan Pengajuan: ${background || '[Belum diisi]'}
- Perkiraan / Target Anggaran: ${
    budgetNumeric > 0
      ? `Rp ${budgetNumeric.toLocaleString('id-ID')}`
      : req.promptInput.budgetAmount
        ? req.promptInput.budgetAmount
        : 'Tidak disebutkan oleh pengguna'
  }
- Keterangan Tambahan: ${req.promptInput.additionalNotes || 'Tidak ada keterangan tambahan'}

Keluarkan respons JSON sesuai skema yang ditentukan.`;

  try {
    const response = await client.models.generateContent({
      model: PROPOSAL_AI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: PROPOSAL_RESPONSE_SCHEMA,
      },
    });

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new ProposalAiError(
        502,
        'AI tidak mengembalikan isi proposal. Silakan coba kembali.'
      );
    }

    let parsed: {
      normalizedTitle?: string;
      cover?: {
        mainTitle?: string;
        subtitle?: string;
        recipientLine?: string;
      };
      sections?: Array<{
        key?: string;
        title?: string;
        subtitle?: string;
        isBudgetSection?: boolean;
        paragraphs?: string[];
        tables?: Array<{
          title?: string;
          columns?: string[];
          rows?: string[][];
        }>;
        budgetItems?: Array<{
          uraian?: string;
          volume?: number;
          satuan?: string;
          hargaSatuan?: number;
          keterangan?: string;
        }>;
      }>;
      approvalIntroText?: string;
      aiWarnings?: string[];
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new ProposalAiError(
        502,
        'Format respons AI tidak dapat dibaca sebagai dokumen terstruktur. Silakan ulangi pembuatan proposal.'
      );
    }

    const sections: ProposalSection[] = Array.isArray(parsed.sections)
      ? parsed.sections.map((sec, index): ProposalSection => {
          const tables: ProposalTable[] = Array.isArray(sec.tables)
            ? sec.tables
                .filter((t) => Array.isArray(t?.columns) && t.columns.length > 0)
                .map((t) => {
                  const cols = t.columns!.map((c) => String(c || '').trim()).slice(0, 8);
                  const rows = Array.isArray(t.rows)
                    ? t.rows.map((r) =>
                        cols.map((_, idx) =>
                          String(Array.isArray(r) ? r[idx] ?? '' : '').trim()
                        )
                      )
                    : [];
                  return {
                    id: crypto.randomUUID(),
                    title: String(t.title || '').trim(),
                    columns: cols,
                    rows,
                  };
                })
            : [];

          const budgetItems: ProposalBudgetItem[] = Array.isArray(sec.budgetItems)
            ? sec.budgetItems.map((b) => ({
                id: crypto.randomUUID(),
                uraian: String(b?.uraian || 'Komponen Kebutuhan').trim(),
                volume: Math.max(0, Number(b?.volume) || 0),
                satuan: String(b?.satuan || 'Unit').trim(),
                hargaSatuan: Math.max(0, Math.round(Number(b?.hargaSatuan) || 0)),
                keterangan: String(b?.keterangan || '').trim(),
              }))
            : [];

          const paragraphs = Array.isArray(sec.paragraphs)
            ? sec.paragraphs
                .map((p) => String(p || '').trim())
                .filter(Boolean)
            : [];

          return {
            id: crypto.randomUUID(),
            key: String(sec.key || `bagian_${index + 1}`).trim(),
            title: String(sec.title || `Bagian ${index + 1}`).trim(),
            subtitle: String(sec.subtitle || '').trim(),
            enabled: true,
            isBudgetSection: Boolean(sec.isBudgetSection) || budgetItems.length > 0,
            paragraphs,
            tables,
            budgetItems,
          };
        })
      : [];

    if (sections.length === 0) {
      throw new ProposalAiError(
        502,
        'AI menghasilkan struktur bab kosong. Silakan perjelas input dan coba lagi.'
      );
    }

    const aiWarnings = Array.isArray(parsed.aiWarnings)
      ? parsed.aiWarnings.map((w) => String(w || '').trim()).filter(Boolean)
      : [];

    return {
      normalizedTitle: String(parsed.normalizedTitle || title).trim(),
      cover: {
        mainTitle: String(parsed.cover?.mainTitle || title).trim().toUpperCase(),
        subtitle: String(parsed.cover?.subtitle || typeLabel).trim(),
        recipientLine: String(
          parsed.cover?.recipientLine || req.promptInput.recipient || ''
        ).trim(),
      },
      sections,
      approvalIntroText: String(
        parsed.approvalIntroText ||
          'Demikian proposal ini kami susun sebagai acuan pelaksanaan dan bahan pertimbangan. Atas perhatian dan dukungan Bapak/Ibu, kami sampaikan terima kasih.'
      ).trim(),
      aiWarnings,
    };
  } catch (err) {
    if (err instanceof ProposalAiError) {
      throw err;
    }
    const status = Number(
      (err as { status?: number; statusCode?: number })?.status ||
        (err as { statusCode?: number })?.statusCode ||
        0
    );
    const msg = err instanceof Error ? err.message : '';
    if (status === 400 || status === 403 || /api key|permission|unauth/i.test(msg)) {
      throw new ProposalAiError(
        502,
        'Permintaan ke layanan Gemini AI ditolak. Periksa validitas GEMINI_API_KEY di lingkungan server.'
      );
    }
    if (status === 429 || /quota|rate limit/i.test(msg)) {
      throw new ProposalAiError(
        429,
        'Kuota sementara layanan AI sedang penuh. Tunggu sebentar lalu coba kembali.'
      );
    }
    throw new ProposalAiError(
      502,
      'Gagal menyusun proposal otomatis dari layanan AI. Silakan coba beberapa saat lagi.'
    );
  }
}
