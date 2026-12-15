import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  OFFICIAL_SEARCH_DISCLAIMER,
  PRIORITIZED_OFFICIAL_SOURCES,
  type OfficialEduInfoItem,
  type OfficialInfoCategory,
  type OfficialInfoSearchAnswer,
  type OfficialInfoStatus,
  type OfficialRefreshPhase,
  type OfficialRefreshProgressState,
  type OfficialRefreshRunRecord,
  type OfficialSearchCitation,
  type OfficialSourceCheckResult,
  type PipInfoScope,
} from '../src/types/officialEduInfo.ts';
import {
  canonicalizeOfficialUrl,
  isAllowedOfficialHostname,
  sanitizeOfficialCategory,
  sanitizeOfficialExternalUrl,
  sanitizeOfficialStatus,
  sanitizePipScope,
  type OfficialEduInfoStore,
  type UpsertOfficialItemCandidate,
} from './officialEduInfoStore.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const FETCH_TIMEOUT_MS = 7500;
const USER_AGENT =
  'PusatInformasiPendidikanResmi/1.0 (AdministrasiSekolah; +https://kemendikdasmen.go.id)';

export class OfficialEduInfoServiceError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new OfficialEduInfoServiceError(
      503,
      'Layanan pencarian resmi otomatis belum dapat dijalankan karena GEMINI_API_KEY server belum tersedia.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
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

interface ParsedGeminiError {
  statusCode: number;
  isQuota: boolean;
  isAuth: boolean;
  userMessage: string;
}

function classifyGeminiError(err: unknown): ParsedGeminiError {
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const numericStatus = Number(
    (err as { status?: number; statusCode?: number })?.status ||
      (err as { statusCode?: number })?.statusCode ||
      0
  );
  const lower = rawMsg.toLowerCase();

  if (
    numericStatus === 429 ||
    lower.includes('"code":429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('rate limit')
  ) {
    return {
      statusCode: 429,
      isQuota: true,
      isAuth: false,
      userMessage:
        'Kuota API Gemini untuk pencarian & ringkasan AI saat ini sedang penuh/habis (429 RESOURCE_EXHAUSTED). Penarikan langsung dari situs resmi (.go.id) tetap berjalan; untuk kuota lebih besar, periksa paket/billing kunci API pada panel Settings > Secrets.',
    };
  }

  if (
    numericStatus === 400 ||
    numericStatus === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key')
  ) {
    return {
      statusCode: 502,
      isQuota: false,
      isAuth: true,
      userMessage:
        'Kunci API Gemini belum valid atau izin ditolak. Periksa pengaturan kunci API pada panel Settings > Secrets.',
    };
  }

  if (numericStatus === 404 || lower.includes('not_found')) {
    return {
      statusCode: 502,
      isQuota: false,
      isAuth: false,
      userMessage:
        'Model pencarian AI tidak ditemukan atau belum tersedia sementara waktu. Silakan coba lagi nanti.',
    };
  }

  return {
    statusCode: 502,
    isQuota: false,
    isAuth: false,
    userMessage:
      'Layanan pencarian AI sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi.',
  };
}

async function generateGroundedWithRetry(
  client: GoogleGenAI,
  contents: string,
  systemInstruction: string
) {
  try {
    return await client.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    if (info.isAuth) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1400));
    return await client.models.generateContent({
      model: GEMINI_FALLBACK_MODEL,
      contents,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });
  }
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(clean.slice('::ffff:'.length));
    }
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(clean)) return true;
    if (clean.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertOfficialUrlSafeToFetch(rawUrl: string): Promise<URL> {
  const safe = sanitizeOfficialExternalUrl(rawUrl);
  if (!safe) {
    throw new Error('URL ditolak karena bukan domain resmi .go.id atau ban-pdm.id.');
  }
  const url = new URL(safe);
  const records = await dns.lookup(url.hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Hostname sumber resmi tidak dapat diresolusi.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Resolusi IP sumber berada pada rentang internal/privat yang dilarang.');
    }
  }
  return url;
}

export async function safeFetchOfficialUrl(
  rawUrl: string,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<{ ok: boolean; status: number; finalUrl: string; text: string; contentType: string; error?: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= 3; hop++) {
    let parsed: URL;
    try {
      parsed = await assertOfficialUrlSafeToFetch(currentUrl);
    } catch (err) {
      return {
        ok: false,
        status: 0,
        finalUrl: currentUrl,
        text: '',
        contentType: '',
        error: err instanceof Error ? err.message : 'Domain sumber tidak valid.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml;q=0.9,*/*;q=0.8',
        },
      });
      clearTimeout(timer);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return {
            ok: false,
            status: res.status,
            finalUrl: parsed.toString(),
            text: '',
            contentType: '',
            error: `Redirect tanpa lokasi (${res.status})`,
          };
        }
        const resolvedNext = new URL(location, parsed).toString();
        if (!sanitizeOfficialExternalUrl(resolvedNext)) {
          return {
            ok: false,
            status: res.status,
            finalUrl: parsed.toString(),
            text: '',
            contentType: '',
            error: 'Redirect menuju domain non-resmi diblokir.',
          };
        }
        currentUrl = resolvedNext;
        continue;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          finalUrl: parsed.toString(),
          text: '',
          contentType,
          error: `HTTP ${res.status}`,
        };
      }

      const rawText = await res.text();
      return {
        ok: true,
        status: res.status,
        finalUrl: parsed.toString(),
        text: rawText.slice(0, 160_000),
        contentType,
      };
    } catch (err) {
      clearTimeout(timer);
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Timeout menghubungi sumber resmi'
          : err instanceof Error
            ? err.message
            : 'Koneksi gagal';
      return {
        ok: false,
        status: 0,
        finalUrl: parsed.toString(),
        text: '',
        contentType: '',
        error: msg,
      };
    }
  }

  return {
    ok: false,
    status: 0,
    finalUrl: currentUrl,
    text: '',
    contentType: '',
    error: 'Terlalu banyak pengalihan (redirect).',
  };
}

const VERTEX_REDIRECT_HOST = 'vertexaisearch.cloud.google.com';

async function resolveGroundingOfficialUrl(rawUri: string): Promise<string> {
  const directSafe = sanitizeOfficialExternalUrl(rawUri);
  if (directSafe) return directSafe;

  let parsed: URL;
  try {
    parsed = new URL(rawUri);
  } catch {
    return '';
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname.toLowerCase() !== VERTEX_REDIRECT_HOST ||
    !parsed.pathname.startsWith('/grounding-api-redirect/')
  ) {
    return '';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    clearTimeout(timer);
    const loc = res.headers.get('location') || '';
    return sanitizeOfficialExternalUrl(loc);
  } catch {
    clearTimeout(timer);
    return '';
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

interface ScrapedHeadlineHint {
  sourceName: string;
  sourceDomain: string;
  title: string;
  url: string;
  pdfUrl: string;
  dateHint: string;
}

function extractOfficialLinksFromHtmlOrXml(
  body: string,
  baseUrl: string,
  sourceName: string
): ScrapedHeadlineHint[] {
  const hints: ScrapedHeadlineHint[] = [];
  const seen = new Set<string>();
  let domain = '';
  try {
    domain = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    return hints;
  }

  // RSS/Atom items
  const itemMatches = body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const block = m[1] || '';
    const titleMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const linkMatch = block.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
    const dateMatch = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
    const title = stripTags(titleMatch?.[1] || '').slice(0, 220);
    const link = sanitizeOfficialExternalUrl((linkMatch?.[1] || '').trim());
    if (title.length >= 12 && link && !seen.has(link)) {
      seen.add(link);
      hints.push({
        sourceName,
        sourceDomain: domain,
        title,
        url: link,
        pdfUrl: link.toLowerCase().endsWith('.pdf') ? link : '',
        dateHint: stripTags(dateMatch?.[1] || '').slice(0, 40),
      });
    }
    if (hints.length >= 6) break;
  }

  // HTML anchor tags containing relevant policy keywords or PDFs
  const policyKeywords =
    /pip|bos|bosp|arkas|dapodik|kurikulum|gtk|guru|tunjangan|sertifikasi|pppk|asn|ppdb|spmb|kalender|permendik|juknis|surat\s*edaran|peraturan|akreditasi|asesmen|nisn|npsn|\.pdf/i;
  const anchorMatches = body.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi);
  for (const m of anchorMatches) {
    const rawHref = (m[1] || '').trim();
    const text = stripTags(m[2] || '').slice(0, 220);
    if (!rawHref || text.length < 16) continue;
    let resolved = '';
    try {
      resolved = sanitizeOfficialExternalUrl(new URL(rawHref, baseUrl).toString());
    } catch {
      resolved = '';
    }
    if (!resolved || seen.has(resolved)) continue;
    if (!policyKeywords.test(`${text} ${resolved}`)) continue;

    seen.add(resolved);
    hints.push({
      sourceName,
      sourceDomain: domain,
      title: text,
      url: resolved,
      pdfUrl: /\.pdf(\?|$)/i.test(resolved) ? resolved : '',
      dateHint: '',
    });
    if (hints.length >= 10) break;
  }

  return hints;
}

function extractJsonObjectFromText(text: string): unknown {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(slice);
    }
    throw new Error('Respons JSON terstruktur tidak valid.');
  }
}

function inferCategoryFromText(text: string, fallback: OfficialInfoCategory): OfficialInfoCategory {
  const t = text.toLowerCase();
  if (/\bpip\b|program indonesia pintar|sipintar|puslapdik/.test(t)) return 'PIP';
  if (/\barkas\b|rkas/.test(t)) return 'ARKAS';
  if (/\bbos\b|\bbosp\b|biaya operasional satuan pendidikan/.test(t)) return 'BOS_BOSP';
  if (/dapodik|nisn|npsn|sinkronisasi/.test(t)) return 'DAPODIK';
  if (/kurikulum|bskap|capaian pembelajaran|asesmen/.test(t)) return 'KURIKULUM';
  if (/tunjangan|sertifikasi|ppg|\btpg\b/.test(t)) return 'TUNJANGAN_SERTIFIKASI';
  if (/\bpppk\b|\basn\b|\bcpns\b|\bbkn\b/.test(t)) return 'PPPK_ASN';
  if (/\bppdb\b|\bspmb\b|penerimaan peserta didik/.test(t)) return 'PPDB_SPMB';
  if (/kalender pendidikan|hari efektif|libur semester/.test(t)) return 'KALENDER_PENDIDIKAN';
  if (/surat edaran|\bse\b/.test(t)) return 'SURAT_EDARAN';
  if (/permendik|peraturan|juknis|petunjuk teknis|\bjdih\b/.test(t)) return 'REGULASI_JUKNIS';
  if (/\bgtk\b|tenaga kependidikan|guru/.test(t)) return 'GTK_GURU';
  if (/bantuan|beasiswa|sarpras/.test(t)) return 'BANTUAN_PENDIDIKAN';
  if (/akreditasi|sekolah|ban-pdm/.test(t)) return 'INFORMASI_SEKOLAH';
  return fallback;
}

function enforceVerifiedStatus(
  rawStatus: string,
  statusReason: string,
  sourceDomain: string,
  fullText: string
): OfficialInfoStatus {
  const s = sanitizeOfficialStatus(rawStatus);
  const combined = `${statusReason} ${fullText}`.toLowerCase();
  if (s === 'DICABUT') {
    return /dicabut|tidak berlaku lagi|pencabutan/.test(combined)
      ? 'DICABUT'
      : 'BELUM_PASTIKAN';
  }
  if (s === 'SUDAH_DIGANTI') {
    return /diganti|menggantikan|diubah dengan|mencabut|perubahan atas/.test(combined)
      ? 'SUDAH_DIGANTI'
      : 'BELUM_PASTIKAN';
  }
  if (s === 'MASIH_BERLAKU') {
    const isLegalPortal =
      sourceDomain.includes('jdih.') ||
      sourceDomain.includes('peraturan.bpk.go.id');
    if (isLegalPortal && /berlaku/.test(combined)) {
      return 'MASIH_BERLAKU';
    }
    return 'BELUM_PASTIKAN';
  }
  if (s === 'BARU' || s === 'DIPERBARUI') {
    return s;
  }
  return 'BELUM_PASTIKAN';
}

interface BatchSearchConfig {
  label: string;
  queryScope: string;
  targetCategories: OfficialInfoCategory[];
}

const REFRESH_SEARCH_BATCHES: BatchSearchConfig[] = [
  {
    label: 'Semua Pilar Kebijakan Pendidikan Resmi (PIP, BOS/BOSP, ARKAS, Dapodik, Kurikulum & GTK)',
    queryScope:
      '1) Pencairan, jadwal & aturan terbaru PIP (kemendikdasmen.go.id, pip.kemendikdasmen.go.id, puslapdik.kemdikbud.go.id); 2) Juknis BOS/BOSP terbaru, ARKAS, PMK BOSP & Permendikdasmen/Surat Edaran (jdih.kemendikdasmen.go.id, pusatinformasi.arkas.kemdikbud.go.id, peraturan.bpk.go.id, jdih.kemenkeu.go.id); 3) Pemutakhiran Dapodik, NISN/NPSN, Kurikulum Merdeka BSKAP, Tunjangan Profesi Guru/Sertifikasi, PPPK/ASN guru & akreditasi (dapo.kemendikdasmen.go.id, bskap.kemendikdasmen.go.id, www.bkn.go.id, ban-pdm.id).',
    targetCategories: [
      'PIP',
      'BOS_BOSP',
      'ARKAS',
      'DAPODIK',
      'KURIKULUM',
      'GTK_GURU',
      'TUNJANGAN_SERTIFIKASI',
      'PPPK_ASN',
      'PPDB_SPMB',
      'KALENDER_PENDIDIKAN',
      'REGULASI_JUKNIS',
      'SURAT_EDARAN',
      'BANTUAN_PENDIDIKAN',
      'INFORMASI_SEKOLAH',
    ],
  },
];

function extractIsoDateFromText(raw: string): string {
  const iso = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    if (dt.getUTCFullYear() >= 2020 && dt.getUTCFullYear() <= 2035) {
      return dt.toISOString().slice(0, 10);
    }
  }
  return '';
}

function extractRegulationNumberFromText(raw: string): string {
  const match = raw.match(
    /(?:Permendikdasmen|Permendikbudristek|Permendikbud|Peraturan\s+Menteri|PMK|Surat\s+Edaran(?:\s+Bersama)?|Keputusan\s+(?:Menteri|Kepala))\s+(?:Nomor|No\.?)\s*[A-Z0-9./-]+\s*(?:Tahun\s*\d{4})?/i
  );
  return match ? match[0].replace(/\s+/g, ' ').trim().slice(0, 120) : '';
}

function extractOfficialPageMetadata(html: string, baseUrl: string): {
  title: string;
  publishedDate: string;
  updatedDate: string;
  excerpt: string;
  pdfUrl: string;
  regulationNumber: string;
} {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = stripTags(titleMatch?.[1] || '').slice(0, 220);

  const pubMatch =
    html.match(/<meta[^>]+(?:property=["']article:published_time["']|name=["'](?:pubdate|publishdate|date|DC\.date\.issued)["'])[^>]+content=["']([^"']+)["']/i) ||
    html.match(/<time[^>]+datetime=["']([^"']+)["']/i);
  const modMatch = html.match(
    /<meta[^>]+(?:property=["']article:modified_time["']|name=["']lastmod["'])[^>]+content=["']([^"']+)["']/i
  );

  const descMatch = html.match(
    /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']+)["']/i
  );
  let excerpt = stripTags(descMatch?.[1] || '').slice(0, 460);

  if (excerpt.length < 40) {
    const paragraphs: string[] = [];
    for (const pm of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const txt = stripTags(pm[1] || '');
      if (txt.length >= 45 && !/cookie|copyright|hak cipta|menu|navigasi/i.test(txt)) {
        paragraphs.push(txt);
      }
      if (paragraphs.length >= 2) break;
    }
    if (paragraphs.length > 0) {
      excerpt = paragraphs.join(' ').slice(0, 460);
    }
  }

  let pdfUrl = '';
  for (const am of html.matchAll(/<a\b[^>]*href=["']([^"'#]+\.pdf(?:\?[^"']*)?)["']/gi)) {
    try {
      const resolved = sanitizeOfficialExternalUrl(new URL(am[1], baseUrl).toString());
      if (resolved) {
        pdfUrl = resolved;
        break;
      }
    } catch {
      // Ignore malformed PDF URLs
    }
  }

  const publishedDate = extractIsoDateFromText(pubMatch?.[1] || '') || extractIsoDateFromText(html.slice(0, 4000));
  const updatedDate = extractIsoDateFromText(modMatch?.[1] || '');
  const regulationNumber = extractRegulationNumberFromText(`${title} ${excerpt}`);

  return { title, publishedDate, updatedDate, excerpt, pdfUrl, regulationNumber };
}

async function buildDirectPortalCandidates(
  hints: ScrapedHeadlineHint[]
): Promise<UpsertOfficialItemCandidate[]> {
  const uniqueHints: ScrapedHeadlineHint[] = [];
  const seenUrls = new Set<string>();
  for (const h of hints) {
    const canon = canonicalizeOfficialUrl(h.url);
    if (!canon || seenUrls.has(canon)) continue;
    seenUrls.add(canon);
    uniqueHints.push(h);
    if (uniqueHints.length >= 12) break;
  }

  const candidates: UpsertOfficialItemCandidate[] = [];
  const concurrency = 4;
  for (let i = 0; i < uniqueHints.length; i += concurrency) {
    const slice = uniqueHints.slice(i, i + concurrency);
    const results = await Promise.all(
      slice.map(async (hint) => {
        if (hint.pdfUrl && hint.pdfUrl === hint.url) {
          const category = inferCategoryFromText(hint.title, 'REGULASI_JUKNIS');
          return {
            title: hint.title,
            category,
            agency: hint.sourceName,
            regulationNumber: extractRegulationNumberFromText(hint.title),
            publishedDate: extractIsoDateFromText(hint.dateHint),
            updatedDate: '',
            status: 'BARU' as OfficialInfoStatus,
            statusReason: `Dokumen PDF resmi terdeteksi langsung di ${hint.sourceDomain}.`,
            originalExcerpt: `Dokumen resmi berjudul "${hint.title}" tersedia pada portal ${hint.sourceName}.`,
            aiSummary: `Dokumen PDF resmi dari ${hint.sourceName}. Buka PDF resmi untuk membaca ketentuan lengkap.`,
            comparisonSummary: '',
            officialUrl: hint.url,
            pdfUrl: hint.pdfUrl,
            pipScope: category === 'PIP' ? ('UMUM' as PipInfoScope) : undefined,
          } satisfies UpsertOfficialItemCandidate;
        }

        const pageRes = await safeFetchOfficialUrl(hint.url, 5500);
        const meta =
          pageRes.ok && pageRes.text
            ? extractOfficialPageMetadata(pageRes.text, pageRes.finalUrl)
            : null;
        const title = (meta?.title && meta.title.length >= 12 ? meta.title : hint.title).trim();
        const excerpt =
          meta?.excerpt ||
          `Informasi resmi dipublikasikan melalui ${hint.sourceName} (${hint.sourceDomain}).`;
        const category = inferCategoryFromText(`${title} ${excerpt}`, 'INFORMASI_SEKOLAH');
        const publishedDate =
          meta?.publishedDate || extractIsoDateFromText(hint.dateHint) || '';

        return {
          title,
          category,
          agency: hint.sourceName,
          regulationNumber:
            meta?.regulationNumber || extractRegulationNumberFromText(`${title} ${excerpt}`),
          publishedDate,
          updatedDate: meta?.updatedDate || '',
          status: enforceVerifiedStatus('BARU', '', hint.sourceDomain, `${title} ${excerpt}`),
          statusReason: `Diperoleh langsung dari halaman resmi ${hint.sourceDomain}.`,
          originalExcerpt: excerpt,
          aiSummary: excerpt,
          comparisonSummary: '',
          officialUrl: pageRes.ok ? sanitizeOfficialExternalUrl(pageRes.finalUrl) || hint.url : hint.url,
          pdfUrl: hint.pdfUrl || meta?.pdfUrl || '',
          pipScope: category === 'PIP' ? ('UMUM' as PipInfoScope) : undefined,
        } satisfies UpsertOfficialItemCandidate;
      })
    );
    candidates.push(...results);
  }

  return candidates;
}

async function runGeminiOfficialSearchBatch(
  client: GoogleGenAI,
  batch: BatchSearchConfig,
  headlineHints: ScrapedHeadlineHint[],
  todayIso: string
): Promise<UpsertOfficialItemCandidate[]> {
  const hintsText =
    headlineHints.length > 0
      ? headlineHints
          .slice(0, 14)
          .map(
            (h, idx) =>
              `${idx + 1}. [${h.sourceDomain}] ${h.title} (${h.dateHint || 'tanpa tanggal'}) -> URL: ${h.url}${h.pdfUrl ? ` | PDF: ${h.pdfUrl}` : ''}`
          )
          .join('\n')
      : 'Tidak ada umpan RSS langsung yang terbaca; lakukan pencarian langsung ke situs resmi pemerintah (.go.id).';

  const systemInstruction = `Anda adalah peneliti kebijakan pendidikan resmi Indonesia. Tanggal hari ini: ${todayIso}.

ATURAN MUTLAK (WAJIB DIPATUHI):
1. Gunakan alat Google Search untuk mencari informasi TERBARU dari situs resmi pemerintah Indonesia berakhiran .go.id atau ban-pdm.id (prioritaskan kemendikdasmen.go.id, dapo.kemendikdasmen.go.id, pip.kemendikdasmen.go.id, jdih.kemendikdasmen.go.id, bskap.kemendikdasmen.go.id, pusatinformasi.arkas.kemdikbud.go.id, kemendikbud.go.id, jdih.kemdikbud.go.id, peraturan.bpk.go.id, jdih.setneg.go.id, jdih.kemenkeu.go.id, www.kemenkeu.go.id, www.bps.go.id, puslapdik.kemdikbud.go.id, www.bkn.go.id, ban-pdm.id).
2. DILARANG KERAS mengambil sumber atau mencantumkan URL dari blog pribadi, media berita swasta/umum, Facebook, TikTok, Instagram, YouTube, atau forum tidak resmi.
3. JANGAN PERNAH MENGARANG nomor peraturan, tanggal terbit, nominal, batas waktu, atau klaim pencairan PIP nasional jika tidak tertulis secara eksplisit pada dokumen resmi hasil pencarian.
4. Pisahkan fakta asli dokumen resmi ("originalExcerpt") dari ringkasan Anda ("aiSummary").
5. Status dokumen:
   - Gunakan "MASIH_BERLAKU", "SUDAH_DIGANTI", atau "DICABUT" HANYA jika status keberlakuannya benar-benar tercantum di JDIH / peraturan.bpk.go.id / surat resmi.
   - Jika suatu dokumen ditemukan tetapi status keberlakuan JDIH-nya belum dipastikan, isi "status": "BARU" atau "BELUM_PASTIKAN".
6. Khusus kategori PIP: isi "pipScope" ("NASIONAL", "DAERAH", "REKENING_INDIVIDU", atau "UMUM"). Jangan mengklaim pencairan serentak nasional kecuali surat resmi Kemendikdasmen/Puslapdik menyatakannya secara eksplisit.
7. Khusus kategori BOS_BOSP / ARKAS: isi "comparisonSummary" jika ada perubahan dari Permendikbudristek/Juknis sebelumnya, isi "bosComponents" (poin penggunaan dana bila tercantum), dan "bosReportingDeadline" bila tercantum.
8. Kembalikan HANYA JSON murni valid tanpa markdown dengan struktur:
{
  "items": [
    {
      "title": "Judul resmi dokumen/pengumuman",
      "category": "PIP | BOS_BOSP | ARKAS | DAPODIK | KURIKULUM | GTK_GURU | TUNJANGAN_SERTIFIKASI | PPPK_ASN | PPDB_SPMB | KALENDER_PENDIDIKAN | REGULASI_JUKNIS | SURAT_EDARAN | BANTUAN_PENDIDIKAN | INFORMASI_SEKOLAH | LAINNYA",
      "agency": "Nama instansi resmi penerbit",
      "regulationNumber": "Nomor peraturan/surat jika ada, atau string kosong",
      "publishedDate": "YYYY-MM-DD jika diketahui atau kosong",
      "updatedDate": "YYYY-MM-DD jika ada pembaruan atau kosong",
      "status": "BARU | DIPERBARUI | MASIH_BERLAKU | SUDAH_DIGANTI | DICABUT | BELUM_PASTIKAN",
      "statusReason": "Alasan status berdasarkan bukti resmi",
      "replacedRegulationNumber": "Nomor aturan lama yang diganti jika ada",
      "replacedRegulationTitle": "Judul aturan lama yang diganti jika ada",
      "originalExcerpt": "Kutipan/fakta inti langsung dari naskah resmi",
      "aiSummary": "Ringkasan praktis 2-4 kalimat bagi pihak sekolah",
      "comparisonSummary": "Perbandingan perubahan aturan lama vs baru jika relevan",
      "officialUrl": "URL halaman resmi .go.id atau ban-pdm.id",
      "pdfUrl": "URL file .pdf resmi jika tersedia, atau string kosong",
      "pipScope": "NASIONAL | DAERAH | REKENING_INDIVIDU | UMUM",
      "bosComponents": ["komponen jika BOS/BOSP"],
      "bosReportingDeadline": "batas pelaporan resmi jika tercantum"
    }
  ]
}`;

  const prompt = `Cari 8 sampai 12 informasi pendidikan resmi TERBARU yang relevan dengan fokus berikut:
FOKUS: ${batch.queryScope}
KATEGORI PRIORITAS: ${batch.targetCategories.join(', ')}

PETUNJUK HALAMAN RESMI YANG BARU DIPERIKSA SERVER:
${hintsText}

Pastikan seluruh "officialUrl" adalah URL resmi berakhiran .go.id atau ban-pdm.id yang benar-benar ditemukan melalui Google Search. Kembalikan JSON saja.`;

  const response = await generateGroundedWithRetry(
    client,
    prompt,
    systemInstruction
  );

  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundedOfficialUrls: Array<{ url: string; title: string }> = [];
  for (const chunk of groundingChunks) {
    const rawUri = chunk?.web?.uri;
    if (!rawUri) continue;
    const resolved = await resolveGroundingOfficialUrl(rawUri);
    if (resolved) {
      groundedOfficialUrls.push({
        url: resolved,
        title: String(chunk.web?.title || '').trim(),
      });
    }
  }

  let parsed: { items?: Array<Record<string, unknown>> } = {};
  try {
    parsed = (extractJsonObjectFromText(response.text || '{}') || {}) as {
      items?: Array<Record<string, unknown>>;
    };
  } catch {
    return [];
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const candidates: UpsertOfficialItemCandidate[] = [];

  for (const row of rawItems) {
    if (!row || typeof row !== 'object') continue;
    const title = String(row.title || '').trim();
    if (!title) continue;

    let officialUrl = await resolveGroundingOfficialUrl(String(row.officialUrl || ''));
    if (!officialUrl && groundedOfficialUrls.length > 0) {
      const lowerTitle = title.toLowerCase();
      const matchedChunk = groundedOfficialUrls.find(
        (c) =>
          c.title &&
          (lowerTitle.includes(c.title.toLowerCase().slice(0, 20)) ||
            c.title.toLowerCase().includes(lowerTitle.slice(0, 20)))
      );
      if (matchedChunk) officialUrl = matchedChunk.url;
    }

    if (!officialUrl) continue;
    let domain = '';
    try {
      domain = new URL(officialUrl).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!isAllowedOfficialHostname(domain)) continue;

    const pdfUrlRaw = String(row.pdfUrl || '').trim();
    const pdfUrl = pdfUrlRaw ? await resolveGroundingOfficialUrl(pdfUrlRaw) : '';
    const originalExcerpt = String(row.originalExcerpt || '').trim();
    const aiSummary = String(row.aiSummary || '').trim();
    const comparisonSummary = String(row.comparisonSummary || '').trim();
    const statusReason = String(row.statusReason || '').trim();
    const fallbackCat = batch.targetCategories[0] || 'LAINNYA';
    const rawCat = sanitizeOfficialCategory(row.category);
    const category =
      rawCat === 'LAINNYA'
        ? inferCategoryFromText(`${title} ${originalExcerpt}`, fallbackCat)
        : rawCat;

    candidates.push({
      title,
      category,
      agency: String(row.agency || '').trim() || domain,
      regulationNumber: String(row.regulationNumber || '').trim(),
      publishedDate: String(row.publishedDate || '').trim(),
      updatedDate: String(row.updatedDate || '').trim(),
      status: enforceVerifiedStatus(
        String(row.status || 'BARU'),
        statusReason,
        domain,
        `${title} ${originalExcerpt}`
      ),
      statusReason,
      replacedRegulationNumber: String(row.replacedRegulationNumber || '').trim() || undefined,
      replacedRegulationTitle: String(row.replacedRegulationTitle || '').trim() || undefined,
      originalExcerpt:
        originalExcerpt || aiSummary || `Informasi resmi dipublikasikan pada ${domain}.`,
      aiSummary: aiSummary || originalExcerpt,
      comparisonSummary,
      officialUrl,
      pdfUrl,
      pipScope: category === 'PIP' ? sanitizePipScope(row.pipScope) || 'UMUM' : undefined,
      bosComponents: Array.isArray(row.bosComponents)
        ? row.bosComponents.map((x) => String(x || '').trim()).filter(Boolean)
        : undefined,
      bosReportingDeadline: String(row.bosReportingDeadline || '').trim() || undefined,
    });
  }

  return candidates;
}

export function createOfficialEduInfoService(deps: {
  store: OfficialEduInfoStore;
  onItemsUpdated?: () => void;
}) {
  const { store, onItemsUpdated } = deps;

  let activePromise: Promise<OfficialRefreshRunRecord> | null = null;
  let progress: OfficialRefreshProgressState = {
    running: false,
    phase: 'IDLE',
    phaseLabel: 'Siap memeriksa sumber resmi pemerintah',
    startedAt: null,
    finishedAt: null,
    checkedCount: 0,
    totalSources: PRIORITIZED_OFFICIAL_SOURCES.length,
    currentSource: '',
    errorMessage: null,
  };

  function setProgress(
    phase: OfficialRefreshPhase,
    phaseLabel: string,
    extra: Partial<OfficialRefreshProgressState> = {}
  ): void {
    progress = {
      ...progress,
      phase,
      phaseLabel,
      ...extra,
    };
  }

  function getProgressState(): OfficialRefreshProgressState {
    return { ...progress };
  }

  async function runRefresh(opts: {
    trigger: 'MANUAL' | 'SCHEDULER';
    triggeredBy: string;
  }): Promise<OfficialRefreshRunRecord> {
    if (activePromise) {
      return activePromise;
    }

    const execute = async (): Promise<OfficialRefreshRunRecord> => {
      const startedAt = new Date().toISOString();
      const todayIso = startedAt.slice(0, 10);
      const sourceChecks: OfficialSourceCheckResult[] = [];
      const collectedHints: ScrapedHeadlineHint[] = [];

      setProgress('CONTACTING_SOURCES', 'Sedang menghubungi sumber resmi', {
        running: true,
        startedAt,
        finishedAt: null,
        checkedCount: 0,
        totalSources: PRIORITIZED_OFFICIAL_SOURCES.length,
        currentSource: PRIORITIZED_OFFICIAL_SOURCES[0]?.name || '',
        errorMessage: null,
      });

      try {
        // Step 1: Contact prioritized official .go.id / ban-pdm.id sources with controlled concurrency
        const concurrency = 4;
        for (let i = 0; i < PRIORITIZED_OFFICIAL_SOURCES.length; i += concurrency) {
          const slice = PRIORITIZED_OFFICIAL_SOURCES.slice(i, i + concurrency);
          const results = await Promise.all(
            slice.map(async (src) => {
              setProgress('CONTACTING_SOURCES', 'Sedang menghubungi sumber resmi', {
                currentSource: src.name,
              });
              const res = await safeFetchOfficialUrl(src.baseUrl, FETCH_TIMEOUT_MS);
              let hints: ScrapedHeadlineHint[] = [];
              if (res.ok && res.text) {
                hints = extractOfficialLinksFromHtmlOrXml(res.text, res.finalUrl, src.name);
              }
              return {
                source: src,
                res,
                hints,
              };
            })
          );

          for (const entry of results) {
            sourceChecks.push({
              sourceId: entry.source.id,
              sourceName: entry.source.name,
              url: entry.source.baseUrl,
              status: entry.res.ok ? 'OK' : 'GAGAL',
              httpStatus: entry.res.status,
              itemsFound: entry.hints.length,
              checkedAt: new Date().toISOString(),
              errorMessage: entry.res.ok ? undefined : entry.res.error,
            });
            collectedHints.push(...entry.hints);
          }

          setProgress('CONTACTING_SOURCES', 'Sedang menghubungi sumber resmi', {
            checkedCount: sourceChecks.length,
          });
        }

        // Step 2: Build live direct .go.id candidates AND enrich via single consolidated Gemini Search Grounding call
        setProgress('SEARCHING_INFO', 'Sedang mencari informasi', {
          currentSource: 'Menganalisis artikel resmi .go.id & penelusuran web pemerintah',
        });

        const directPortalCandidates = await buildDirectPortalCandidates(collectedHints);
        const discoveredCandidates: UpsertOfficialItemCandidate[] = [];
        const batchErrors: string[] = [];

        const hasKey = Boolean(
          (process.env.GEMINI_API_KEY || '').trim() &&
            (process.env.GEMINI_API_KEY || '').trim() !== 'MY_GEMINI_API_KEY'
        );

        if (hasKey) {
          const client = getGeminiClient();
          for (const batch of REFRESH_SEARCH_BATCHES) {
            setProgress('SEARCHING_INFO', 'Sedang mencari informasi', {
              currentSource: batch.label,
            });
            try {
              const batchResults = await runGeminiOfficialSearchBatch(
                client,
                batch,
                collectedHints,
                todayIso
              );
              discoveredCandidates.push(...batchResults);
            } catch (err) {
              const parsedErr = classifyGeminiError(err);
              batchErrors.push(parsedErr.userMessage);
            }
          }
        } else {
          batchErrors.push(
            'GEMINI_API_KEY belum tersedia di server; hanya mengambil tautan langsung dari portal .go.id.'
          );
        }

        // Merge Gemini results first (higher semantic enrichment), then add unique direct .go.id portal articles
        const mergedByUrl = new Map<string, UpsertOfficialItemCandidate>();
        for (const item of discoveredCandidates) {
          const key = canonicalizeOfficialUrl(item.officialUrl) || item.officialUrl;
          if (key && !mergedByUrl.has(key)) mergedByUrl.set(key, item);
        }
        for (const item of directPortalCandidates) {
          const key = canonicalizeOfficialUrl(item.officialUrl) || item.officialUrl;
          if (key && !mergedByUrl.has(key)) mergedByUrl.set(key, item);
        }
        const combinedCandidates = Array.from(mergedByUrl.values());

        // Step 3: Verify publication/update dates & PDF links
        setProgress('CHECKING_DATES', 'Sedang memeriksa tanggal publikasi', {
          currentSource: `${combinedCandidates.length} dokumen resmi ditemukan`,
        });

        const normalizedCandidates = combinedCandidates.map((c) => ({
          ...c,
          publishedDate: c.publishedDate.replace(/\s+/g, ' ').trim(),
          updatedDate: c.updatedDate.replace(/\s+/g, ' ').trim(),
        }));

        // Step 4: Compare against stored history & detect new vs updated regulations
        setProgress('COMPARING_INFO', 'Sedang membandingkan informasi', {
          currentSource: 'Membandingkan dengan arsip tersimpan',
        });

        const diffResult = store.upsertDiscoveredItems(normalizedCandidates);

        const finishedAt = new Date().toISOString();
        const okSourceCount = sourceChecks.filter((s) => s.status === 'OK').length;
        const failedSourceCount = sourceChecks.length - okSourceCount;
        const status: OfficialRefreshRunRecord['status'] =
          combinedCandidates.length > 0 && failedSourceCount === 0 && batchErrors.length === 0
            ? 'BERHASIL'
            : combinedCandidates.length > 0 || okSourceCount > 0
              ? 'SEBAGIAN'
              : 'GAGAL';

        const runRecord: OfficialRefreshRunRecord = {
          id: `run_${crypto.randomUUID()}`,
          startedAt,
          finishedAt,
          trigger: opts.trigger,
          triggeredBy: opts.triggeredBy.slice(0, 120) || 'Operator',
          status,
          checkedSourceCount: sourceChecks.length,
          okSourceCount,
          failedSourceCount,
          newCount: diffResult.newCount,
          updatedCount: diffResult.updatedCount,
          unchangedCount: diffResult.unchangedCount,
          sourceChecks,
          errorSummary: batchErrors.join(' | ').slice(0, 480),
        };

        store.recordRefreshRun(runRecord);
        if (onItemsUpdated) onItemsUpdated();

        // Step 5: Completed
        setProgress('DONE', 'Selesai memperbarui', {
          running: false,
          finishedAt,
          checkedCount: sourceChecks.length,
          currentSource: `${diffResult.newCount} baru · ${diffResult.updatedCount} diperbarui`,
          errorMessage: batchErrors.length > 0 ? batchErrors[0] : null,
        });

        return runRecord;
      } catch (err) {
        const finishedAt = new Date().toISOString();
        const errMessage =
          err instanceof Error ? err.message : 'Gagal memperbarui informasi pendidikan resmi.';

        const runRecord: OfficialRefreshRunRecord = {
          id: `run_${crypto.randomUUID()}`,
          startedAt,
          finishedAt,
          trigger: opts.trigger,
          triggeredBy: opts.triggeredBy.slice(0, 120) || 'Operator',
          status: 'GAGAL',
          checkedSourceCount: sourceChecks.length,
          okSourceCount: sourceChecks.filter((s) => s.status === 'OK').length,
          failedSourceCount: sourceChecks.filter((s) => s.status === 'GAGAL').length,
          newCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
          sourceChecks,
          errorSummary: errMessage.slice(0, 380),
        };
        store.recordRefreshRun(runRecord);

        setProgress('ERROR', errMessage, {
          running: false,
          finishedAt,
          errorMessage: errMessage,
        });

        throw err;
      } finally {
        activePromise = null;
      }
    };

    activePromise = execute();
    return activePromise;
  }

  async function askOfficialQuestion(rawQuestion: string): Promise<OfficialInfoSearchAnswer> {
    const question = rawQuestion.trim().slice(0, 400);
    if (!question) {
      throw new OfficialEduInfoServiceError(400, 'Pertanyaan pencarian wajib diisi.');
    }

    const client = getGeminiClient();
    const todayIso = new Date().toISOString().slice(0, 10);
    const mentionsPip = /\bpip\b|program indonesia pintar|sipintar|pencairan|cair/i.test(question);

    // Gather matching stored official items for immediate grounded context
    const keywords = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const savedMatches = store
      .listItems()
      .map((item) => {
        const hay = `${item.title} ${item.category} ${item.agency} ${item.regulationNumber} ${item.originalExcerpt} ${item.aiSummary}`.toLowerCase();
        const score = keywords.reduce((acc, kw) => (hay.includes(kw) ? acc + 1 : acc), 0);
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((entry) => entry.item);

    const savedContextText =
      savedMatches.length > 0
        ? savedMatches
            .map(
              (it, i) =>
                `${i + 1}. [${it.agency}] ${it.title} | No: ${it.regulationNumber || '-'} | Tgl: ${it.updatedDate || it.publishedDate || '-'} | URL: ${it.officialUrl}\n   Kutipan resmi: ${it.originalExcerpt.slice(0, 300)}`
            )
            .join('\n')
        : 'Belum ada arsip tersimpan yang persis cocok; andalkan pencarian resmi langsung (.go.id).';

    const systemInstruction = `Anda adalah asisten penelusur kebijakan pendidikan resmi Indonesia (khusus sumber pemerintah .go.id dan ban-pdm.id). Tanggal hari ini: ${todayIso}.

ATURAN MUTLAK ANTI-HALUSINASI:
1. Cari jawaban HANYA melalui situs resmi pemerintah Indonesia berakhiran .go.id atau ban-pdm.id (Kemendikdasmen, JDIH, Dapodik, SIPINTAR PIP, Puslapdik, ARKAS, Kemenkeu, BPK, BKN, BPS, Setneg, BAN-PDM).
2. DILARANG mengutip atau memasukkan URL dari blog pribadi, portal berita tidak resmi, Facebook, TikTok, atau WhatsApp.
3. Jika informasi atau aturan resmi TIDAK ditemukan atau belum dapat dipastikan dari sumber resmi, set "found": false dan jelaskan secara jujur bahwa pengumuman/regulasi resmi untuk pertanyaan tersebut belum ditemukan.
4. ATURAN KHUSUS PIP (WAJIB): Jangan pernah mengklaim dana PIP sudah cair secara nasional apabila tidak ada pengumuman resmi tertulis dari Kemendikdasmen/Puslapdik. Selalu bedakan secara jelas:
   a) Jadwal/ketentuan resmi nasional (Puslapdik/Kemendikdasmen),
   b) Pengumuman tahapan/daerah oleh dinas/penyalur,
   c) Status rekening individu siswa pada portal resmi https://pip.kemendikdasmen.go.id (SIPINTAR).
5. Kembalikan HANYA JSON murni valid tanpa markdown:
{
  "found": true,
  "aiSummary": "Penjelasan ringkas dan akurat berdasar dokumen resmi (atau pernyataan jujur jika tidak ditemukan)",
  "pipDisambiguationNote": "Catatan pembeda jadwal nasional vs daerah vs cek rekening SIPINTAR (isi bila pertanyaan terkait PIP)",
  "citations": [
    {
      "title": "Judul dokumen/pengumuman resmi",
      "category": "PIP | BOS_BOSP | ARKAS | DAPODIK | KURIKULUM | GTK_GURU | TUNJANGAN_SERTIFIKASI | PPPK_ASN | PPDB_SPMB | KALENDER_PENDIDIKAN | REGULASI_JUKNIS | SURAT_EDARAN | BANTUAN_PENDIDIKAN | INFORMASI_SEKOLAH | LAINNYA",
      "agency": "Nama instansi penerbit",
      "publishedDate": "Tanggal terbit",
      "updatedDate": "Tanggal pembaruan jika ada",
      "regulationNumber": "Nomor peraturan/surat jika ada",
      "status": "BARU | DIPERBARUI | MASIH_BERLAKU | SUDAH_DIGANTI | DICABUT | BELUM_PASTIKAN",
      "excerpt": "Kutipan fakta langsung dari sumber resmi (terpisah dari ringkasan AI)",
      "officialUrl": "URL resmi .go.id atau ban-pdm.id",
      "pdfUrl": "URL PDF resmi jika ada"
    }
  ]
}`;

    const prompt = `Pertanyaan pengguna sekolah:
"${question}"

Konteks arsip resmi yang sudah tersimpan (boleh dipakai jika masih relevan & disertai verifikasi):
${savedContextText}

Lakukan pencarian internet ke situs resmi pemerintah (.go.id / ban-pdm.id) sekarang dan berikan jawaban JSON terstruktur beserta sitasi URL resmi.`;

    let response;
    try {
      response = await generateGroundedWithRetry(
        client,
        prompt,
        systemInstruction
      );
    } catch (err) {
      const parsedErr = classifyGeminiError(err);
      throw new OfficialEduInfoServiceError(
        parsedErr.statusCode,
        parsedErr.userMessage
      );
    }

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundedOfficialUrls: string[] = [];
    for (const chunk of groundingChunks) {
      const rawUri = chunk?.web?.uri;
      if (!rawUri) continue;
      const safe = await resolveGroundingOfficialUrl(rawUri);
      if (safe) groundedOfficialUrls.push(safe);
    }

    let parsed: {
      found?: boolean;
      aiSummary?: string;
      pipDisambiguationNote?: string;
      citations?: Array<Record<string, unknown>>;
    } = {};
    try {
      parsed = (extractJsonObjectFromText(response.text || '{}') || {}) as typeof parsed;
    } catch {
      parsed = {};
    }

    const citations: OfficialSearchCitation[] = [];
    const seenUrls = new Set<string>();

    const rawCitations = Array.isArray(parsed.citations) ? parsed.citations : [];
    for (const rawCit of rawCitations) {
      if (!rawCit || typeof rawCit !== 'object') continue;
      const officialUrl = await resolveGroundingOfficialUrl(
        String(rawCit.officialUrl || '')
      );
      if (!officialUrl || seenUrls.has(officialUrl)) continue;
      let domain = '';
      try {
        domain = new URL(officialUrl).hostname.toLowerCase();
      } catch {
        continue;
      }
      if (!isAllowedOfficialHostname(domain)) continue;
      seenUrls.add(officialUrl);

      const pdfUrlRaw = String(rawCit.pdfUrl || '').trim();
      const pdfUrl = pdfUrlRaw ? await resolveGroundingOfficialUrl(pdfUrlRaw) : '';
      const excerpt = String(rawCit.excerpt || '').trim();
      const title = String(rawCit.title || '').trim() || domain;

      citations.push({
        title,
        category: sanitizeOfficialCategory(rawCit.category),
        agency: String(rawCit.agency || '').trim() || domain,
        publishedDate: String(rawCit.publishedDate || '').trim(),
        updatedDate: String(rawCit.updatedDate || '').trim(),
        regulationNumber: String(rawCit.regulationNumber || '').trim(),
        status: enforceVerifiedStatus(
          String(rawCit.status || 'BELUM_PASTIKAN'),
          excerpt,
          domain,
          `${title} ${excerpt}`
        ),
        excerpt: excerpt || `Dokumen resmi ditemukan pada ${domain}.`,
        officialUrl,
        pdfUrl,
        sourceDomain: domain,
      });
    }

    // Fallback to matching stored official records if live search returned verified grounding chunks or saved docs exist
    if (citations.length === 0 && savedMatches.length > 0) {
      for (const item of savedMatches.slice(0, 3)) {
        if (!seenUrls.has(item.officialUrl)) {
          seenUrls.add(item.officialUrl);
          citations.push({
            title: item.title,
            category: item.category,
            agency: item.agency,
            publishedDate: item.publishedDate,
            updatedDate: item.updatedDate,
            regulationNumber: item.regulationNumber,
            status: item.status,
            excerpt: item.originalExcerpt,
            officialUrl: item.officialUrl,
            pdfUrl: item.pdfUrl,
            sourceDomain: item.sourceDomain,
          });
        }
      }
    }

    const verifiedFound = citations.length > 0 && parsed.found !== false;
    const pipNoteDefault = mentionsPip
      ? 'Penting: Bedakan jadwal/ketentuan resmi nasional Kemendikdasmen-Puslapdik, pengumuman penyaluran per tahap/daerah, dan status masing-masing rekening siswa pada portal SIPINTAR (https://pip.kemendikdasmen.go.id). Pencairan bersifat individual per SK Nominasi/SK Pemberian dan aktivasi rekening.'
      : undefined;

    return {
      question,
      answeredAt: new Date().toISOString(),
      found: verifiedFound,
      aiSummary: verifiedFound
        ? String(parsed.aiSummary || '').trim() ||
          `Ditemukan ${citations.length} rujukan dokumen resmi pemerintah yang relevan dengan pertanyaan Anda.`
        : 'Informasi atau pengumuman resmi pemerintah (.go.id) yang menjawab pertanyaan tersebut secara spesifik belum ditemukan atau belum dapat dipastikan. Silakan periksa langsung portal resmi terkait.',
      pipDisambiguationNote: mentionsPip
        ? String(parsed.pipDisambiguationNote || '').trim() || pipNoteDefault
        : undefined,
      citations,
      disclaimer: OFFICIAL_SEARCH_DISCLAIMER,
    };
  }

  let schedulerTimer: NodeJS.Timeout | null = null;
  let schedulerTickRunning = false;

  function startScheduler(): void {
    if (schedulerTimer) return;
    schedulerTimer = setInterval(() => {
      if (schedulerTickRunning || activePromise) return;
      if (!store.isSchedulerDue()) return;
      schedulerTickRunning = true;
      void runRefresh({
        trigger: 'SCHEDULER',
        triggeredBy: 'Penjadwalan Otomatis Server',
      })
        .catch(() => {
          // Run record and error state already logged inside runRefresh
        })
        .finally(() => {
          schedulerTickRunning = false;
        });
    }, 60_000);
    schedulerTimer.unref();
  }

  function stopScheduler(): void {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }

  return {
    runRefresh,
    askOfficialQuestion,
    getProgressState,
    startScheduler,
    stopScheduler,
    isAllowedOfficialHostname,
  };
}

export type OfficialEduInfoService = ReturnType<typeof createOfficialEduInfoService>;
