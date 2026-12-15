import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  OFFICIAL_INFO_CATEGORIES,
  type OfficialEduInfoItem,
  type OfficialEduInfoStoreSnapshot,
  type OfficialInfoCategory,
  type OfficialInfoHomeSummary,
  type OfficialInfoStatus,
  type OfficialRefreshRunRecord,
  type OfficialSchedulerConfig,
  type OfficialSchedulerInterval,
  type OfficialSourceCheckResult,
  type PipInfoScope,
} from '../src/types/officialEduInfo.ts';

export class OfficialEduInfoStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_CATEGORIES = new Set<string>(OFFICIAL_INFO_CATEGORIES.map((c) => c.id));
const VALID_STATUSES = new Set<string>([
  'BARU',
  'DIPERBARUI',
  'MASIH_BERLAKU',
  'SUDAH_DIGANTI',
  'DICABUT',
  'BELUM_PASTIKAN',
]);
const VALID_INTERVALS = new Set<string>(['MANUAL', '6H', '12H', '24H']);
const VALID_PIP_SCOPES = new Set<string>([
  'NASIONAL',
  'DAERAH',
  'REKENING_INDIVIDU',
  'UMUM',
]);

const MAX_ITEMS = 800;
const MAX_RUNS = 60;

export function sanitizeOfficialCategory(raw: unknown): OfficialInfoCategory {
  const val = String(raw ?? '').trim().toUpperCase();
  if (VALID_CATEGORIES.has(val)) return val as OfficialInfoCategory;
  return 'LAINNYA';
}

export function sanitizeOfficialStatus(raw: unknown): OfficialInfoStatus {
  const val = String(raw ?? '').trim().toUpperCase();
  if (VALID_STATUSES.has(val)) return val as OfficialInfoStatus;
  return 'BELUM_PASTIKAN';
}

export function sanitizeSchedulerInterval(raw: unknown): OfficialSchedulerInterval {
  const val = String(raw ?? '').trim().toUpperCase();
  if (VALID_INTERVALS.has(val)) return val as OfficialSchedulerInterval;
  return 'MANUAL';
}

export function sanitizePipScope(raw: unknown): PipInfoScope | undefined {
  const val = String(raw ?? '').trim().toUpperCase();
  if (VALID_PIP_SCOPES.has(val)) return val as PipInfoScope;
  return undefined;
}

export function isAllowedOfficialHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!clean) return false;
  if (clean === 'localhost' || clean.endsWith('.local') || clean.endsWith('.internal')) {
    return false;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(':')) {
    return false;
  }
  if (clean === 'ban-pdm.id' || clean.endsWith('.ban-pdm.id')) {
    return true;
  }
  return clean.endsWith('.go.id') && clean.length > '.go.id'.length;
}

export function sanitizeOfficialExternalUrl(raw: unknown): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (!isAllowedOfficialHostname(parsed.hostname)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function canonicalizeOfficialUrl(raw: string): string {
  const safe = sanitizeOfficialExternalUrl(raw);
  if (!safe) return '';
  try {
    const u = new URL(safe);
    const trackingKeys = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
    ];
    for (const k of trackingKeys) {
      u.searchParams.delete(k);
    }
    u.hash = '';
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.protocol}//${u.hostname.toLowerCase()}${pathname}${u.search}`;
  } catch {
    return safe;
  }
}

function normalizeToken(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export function buildOfficialFingerprint(input: {
  officialUrl: string;
  regulationNumber?: string;
  agency: string;
  title: string;
}): string {
  const regNorm = normalizeToken(input.regulationNumber || '');
  if (regNorm && regNorm.length >= 6) {
    return `reg:${regNorm.slice(0, 100)}`;
  }
  const canonicalUrl = canonicalizeOfficialUrl(input.officialUrl);
  if (canonicalUrl) {
    const hash = crypto.createHash('sha1').update(canonicalUrl).digest('hex').slice(0, 20);
    return `url:${hash}`;
  }
  const titleKey = normalizeToken(`${input.agency} ${input.title}`).slice(0, 100);
  const hash = crypto.createHash('sha1').update(titleKey).digest('hex').slice(0, 20);
  return `ttl:${hash}`;
}

export function computeNextRunIso(
  interval: OfficialSchedulerInterval,
  fromIso: string
): string | null {
  if (interval === 'MANUAL') return null;
  const baseMs = Date.parse(fromIso) || Date.now();
  const hours = interval === '6H' ? 6 : interval === '12H' ? 12 : 24;
  return new Date(baseMs + hours * 60 * 60 * 1000).toISOString();
}

function defaultSchedulerConfig(): OfficialSchedulerConfig {
  return {
    interval: 'MANUAL',
    enabled: false,
    browserNotifyEnabled: false,
    lastRunAt: null,
    nextRunAt: null,
    updatedAt: '',
    updatedBy: '',
  };
}

function sanitizeStoredItem(raw: Partial<OfficialEduInfoItem> | undefined): OfficialEduInfoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? '').trim().slice(0, 280);
  const officialUrl = sanitizeOfficialExternalUrl(raw.officialUrl);
  if (!title || !officialUrl) return null;

  let sourceDomain = String(raw.sourceDomain ?? '').trim().toLowerCase();
  try {
    sourceDomain = new URL(officialUrl).hostname.toLowerCase();
  } catch {
    // Keep sanitized fallback
  }
  if (!isAllowedOfficialHostname(sourceDomain)) return null;

  const agency = String(raw.agency ?? '').trim().slice(0, 160) || sourceDomain;
  const regulationNumber = String(raw.regulationNumber ?? '').trim().slice(0, 120);
  const fingerprint =
    String(raw.fingerprint ?? '').trim().slice(0, 120) ||
    buildOfficialFingerprint({
      officialUrl,
      regulationNumber,
      agency,
      title,
    });

  const nowIso = new Date().toISOString();
  const pdfUrl = sanitizeOfficialExternalUrl(raw.pdfUrl);
  const category = sanitizeOfficialCategory(raw.category);
  const historyLog = Array.isArray(raw.historyLog)
    ? raw.historyLog
        .filter((h) => h && typeof h === 'object' && h.at && h.summary)
        .slice(-20)
        .map((h) => ({
          at: String(h.at).slice(0, 64),
          event: (h.event === 'DIPERBARUI' || h.event === 'STATUS_BERUBAH' ? h.event : 'BARU') as
            | 'BARU'
            | 'DIPERBARUI'
            | 'STATUS_BERUBAH',
          summary: String(h.summary).slice(0, 300),
          previousDate: h.previousDate ? String(h.previousDate).slice(0, 40) : undefined,
          newDate: h.newDate ? String(h.newDate).slice(0, 40) : undefined,
        }))
    : [];

  return {
    id: String(raw.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || crypto.randomUUID(),
    fingerprint,
    title,
    category,
    agency,
    regulationNumber,
    publishedDate: String(raw.publishedDate ?? '').trim().slice(0, 30),
    updatedDate: String(raw.updatedDate ?? '').trim().slice(0, 30),
    fetchedAt: String(raw.fetchedAt ?? nowIso).slice(0, 64),
    lastCheckedAt: String(raw.lastCheckedAt ?? nowIso).slice(0, 64),
    status: sanitizeOfficialStatus(raw.status),
    statusReason: String(raw.statusReason ?? '').trim().slice(0, 300),
    replacedRegulationNumber: raw.replacedRegulationNumber
      ? String(raw.replacedRegulationNumber).trim().slice(0, 120)
      : undefined,
    replacedRegulationTitle: raw.replacedRegulationTitle
      ? String(raw.replacedRegulationTitle).trim().slice(0, 260)
      : undefined,
    replacedByNumber: raw.replacedByNumber
      ? String(raw.replacedByNumber).trim().slice(0, 120)
      : undefined,
    replacedByTitle: raw.replacedByTitle
      ? String(raw.replacedByTitle).trim().slice(0, 260)
      : undefined,
    originalExcerpt: String(raw.originalExcerpt ?? '').trim().slice(0, 4000),
    aiSummary: String(raw.aiSummary ?? '').trim().slice(0, 2500),
    comparisonSummary: String(raw.comparisonSummary ?? '').trim().slice(0, 2000),
    officialUrl,
    pdfUrl,
    sourceDomain,
    pipScope: category === 'PIP' ? sanitizePipScope(raw.pipScope) || 'UMUM' : undefined,
    bosComponents: Array.isArray(raw.bosComponents)
      ? raw.bosComponents.map((x) => String(x || '').trim().slice(0, 160)).filter(Boolean).slice(0, 16)
      : undefined,
    bosReportingDeadline: raw.bosReportingDeadline
      ? String(raw.bosReportingDeadline).trim().slice(0, 160)
      : undefined,
    isRead: Boolean(raw.isRead),
    isFavorite: Boolean(raw.isFavorite),
    historyLog,
    createdAt: String(raw.createdAt ?? nowIso).slice(0, 64),
    updatedAt: String(raw.updatedAt ?? nowIso).slice(0, 64),
  };
}

function sanitizeRefreshRun(raw: Partial<OfficialRefreshRunRecord> | undefined): OfficialRefreshRunRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const startedAt = String(raw.startedAt ?? '').trim();
  if (!startedAt) return null;
  const sourceChecks: OfficialSourceCheckResult[] = Array.isArray(raw.sourceChecks)
    ? raw.sourceChecks.slice(0, 30).map((sc) => ({
        sourceId: String(sc?.sourceId ?? '').slice(0, 60),
        sourceName: String(sc?.sourceName ?? '').slice(0, 120),
        url: String(sc?.url ?? '').slice(0, 300),
        status: sc?.status === 'OK' ? 'OK' : 'GAGAL',
        httpStatus: Number(sc?.httpStatus) || 0,
        itemsFound: Math.max(0, Number(sc?.itemsFound) || 0),
        checkedAt: String(sc?.checkedAt ?? startedAt).slice(0, 64),
        errorMessage: sc?.errorMessage ? String(sc.errorMessage).slice(0, 200) : undefined,
      }))
    : [];

  return {
    id: String(raw.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || crypto.randomUUID(),
    startedAt: startedAt.slice(0, 64),
    finishedAt: String(raw.finishedAt ?? startedAt).slice(0, 64),
    trigger: raw.trigger === 'SCHEDULER' ? 'SCHEDULER' : 'MANUAL',
    triggeredBy: String(raw.triggeredBy ?? 'Sistem').slice(0, 120),
    status:
      raw.status === 'BERHASIL' || raw.status === 'SEBAGIAN' ? raw.status : 'GAGAL',
    checkedSourceCount: Math.max(0, Number(raw.checkedSourceCount) || sourceChecks.length),
    okSourceCount: Math.max(0, Number(raw.okSourceCount) || 0),
    failedSourceCount: Math.max(0, Number(raw.failedSourceCount) || 0),
    newCount: Math.max(0, Number(raw.newCount) || 0),
    updatedCount: Math.max(0, Number(raw.updatedCount) || 0),
    unchangedCount: Math.max(0, Number(raw.unchangedCount) || 0),
    sourceChecks,
    errorSummary: String(raw.errorSummary ?? '').slice(0, 400),
  };
}

function sanitizeSchedulerConfig(
  raw: Partial<OfficialSchedulerConfig> | undefined
): OfficialSchedulerConfig {
  const def = defaultSchedulerConfig();
  if (!raw || typeof raw !== 'object') return def;
  const interval = sanitizeSchedulerInterval(raw.interval);
  const enabled = interval !== 'MANUAL' && Boolean(raw.enabled ?? true);
  const lastRunAt =
    typeof raw.lastRunAt === 'string' && raw.lastRunAt.trim()
      ? raw.lastRunAt.trim().slice(0, 64)
      : null;
  let nextRunAt =
    typeof raw.nextRunAt === 'string' && raw.nextRunAt.trim()
      ? raw.nextRunAt.trim().slice(0, 64)
      : null;
  if (enabled && !nextRunAt) {
    nextRunAt = computeNextRunIso(interval, lastRunAt || new Date().toISOString());
  }
  if (!enabled) {
    nextRunAt = null;
  }
  return {
    interval,
    enabled,
    browserNotifyEnabled: Boolean(raw.browserNotifyEnabled),
    lastRunAt,
    nextRunAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 64) : '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 120) : '',
  };
}

export interface UpsertOfficialItemCandidate {
  title: string;
  category: OfficialInfoCategory;
  agency: string;
  regulationNumber: string;
  publishedDate: string;
  updatedDate: string;
  status: OfficialInfoStatus;
  statusReason: string;
  replacedRegulationNumber?: string;
  replacedRegulationTitle?: string;
  originalExcerpt: string;
  aiSummary: string;
  comparisonSummary: string;
  officialUrl: string;
  pdfUrl: string;
  pipScope?: PipInfoScope;
  bosComponents?: string[];
  bosReportingDeadline?: string;
}

export function createOfficialEduInfoStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'official-edu-info.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readState(): OfficialEduInfoStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return {
        items: [],
        refreshRuns: [],
        schedulerConfig: defaultSchedulerConfig(),
        updatedAt: '',
      };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<OfficialEduInfoStoreSnapshot>;
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((it) => sanitizeStoredItem(it))
            .filter((it): it is OfficialEduInfoItem => Boolean(it))
        : [];
      const refreshRuns = Array.isArray(parsed.refreshRuns)
        ? parsed.refreshRuns
            .map((r) => sanitizeRefreshRun(r))
            .filter((r): r is OfficialRefreshRunRecord => Boolean(r))
        : [];
      return {
        items,
        refreshRuns: refreshRuns.slice(0, MAX_RUNS),
        schedulerConfig: sanitizeSchedulerConfig(parsed.schedulerConfig),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      return {
        items: [],
        refreshRuns: [],
        schedulerConfig: defaultSchedulerConfig(),
        updatedAt: '',
      };
    }
  }

  function writeAtomic(state: OfficialEduInfoStoreSnapshot): void {
    ensureDir();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmp, dataFile);
  }

  function sortItems(items: OfficialEduInfoItem[]): OfficialEduInfoItem[] {
    return items.slice().sort((a, b) => {
      const dateA = a.updatedDate || a.publishedDate || a.fetchedAt;
      const dateB = b.updatedDate || b.publishedDate || b.fetchedAt;
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  function listItems(): OfficialEduInfoItem[] {
    return sortItems(readState().items);
  }

  function listRefreshRuns(): OfficialRefreshRunRecord[] {
    return readState().refreshRuns;
  }

  function getSchedulerConfig(): OfficialSchedulerConfig {
    return readState().schedulerConfig;
  }

  function getUnreadNewCount(items?: OfficialEduInfoItem[]): number {
    const list = items || readState().items;
    return list.filter(
      (it) => !it.isRead && (it.status === 'BARU' || it.status === 'DIPERBARUI')
    ).length;
  }

  function getHomeSummary(): OfficialInfoHomeSummary {
    const state = readState();
    const sorted = sortItems(state.items);
    const unreadAlerts = sorted.filter(
      (it) => !it.isRead && (it.status === 'BARU' || it.status === 'DIPERBARUI')
    );
    return {
      unreadNewCount: unreadAlerts.length,
      latestItems: unreadAlerts.slice(0, 5).map((it) => ({
        id: it.id,
        title: it.title,
        category: it.category,
        agency: it.agency,
        publishedDate: it.updatedDate || it.publishedDate || it.fetchedAt.slice(0, 10),
        status: it.status,
      })),
      lastRunAt: state.schedulerConfig.lastRunAt,
      nextRunAt: state.schedulerConfig.nextRunAt,
      browserNotifyEnabled: state.schedulerConfig.browserNotifyEnabled,
    };
  }

  function upsertDiscoveredItems(candidates: UpsertOfficialItemCandidate[]): {
    newCount: number;
    updatedCount: number;
    unchangedCount: number;
    touchedItems: OfficialEduInfoItem[];
  } {
    const state = readState();
    const nowIso = new Date().toISOString();
    let newCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    const touchedItems: OfficialEduInfoItem[] = [];

    const findExistingIndex = (cand: {
      fingerprint: string;
      canonicalUrl: string;
      regulationNumber: string;
      title: string;
      agency: string;
    }): number => {
      const candReg = normalizeToken(cand.regulationNumber);
      const candTitle = normalizeToken(cand.title);
      return state.items.findIndex((existing) => {
        if (existing.fingerprint === cand.fingerprint) return true;
        if (cand.canonicalUrl && canonicalizeOfficialUrl(existing.officialUrl) === cand.canonicalUrl) {
          return true;
        }
        if (candReg && candReg.length >= 6 && normalizeToken(existing.regulationNumber) === candReg) {
          return true;
        }
        if (
          candTitle.length >= 24 &&
          normalizeToken(existing.title) === candTitle &&
          normalizeToken(existing.agency) === normalizeToken(cand.agency)
        ) {
          return true;
        }
        return false;
      });
    };

    for (const rawCand of candidates) {
      const officialUrl = sanitizeOfficialExternalUrl(rawCand.officialUrl);
      const title = String(rawCand.title || '').trim().slice(0, 280);
      if (!officialUrl || !title) continue;

      let sourceDomain = '';
      try {
        sourceDomain = new URL(officialUrl).hostname.toLowerCase();
      } catch {
        continue;
      }
      if (!isAllowedOfficialHostname(sourceDomain)) continue;

      const agency = String(rawCand.agency || '').trim().slice(0, 160) || sourceDomain;
      const regulationNumber = String(rawCand.regulationNumber || '').trim().slice(0, 120);
      const pdfUrl = sanitizeOfficialExternalUrl(rawCand.pdfUrl);
      const canonicalUrl = canonicalizeOfficialUrl(officialUrl);
      const fingerprint = buildOfficialFingerprint({
        officialUrl,
        regulationNumber,
        agency,
        title,
      });

      const idx = findExistingIndex({
        fingerprint,
        canonicalUrl,
        regulationNumber,
        title,
        agency,
      });

      const category = sanitizeOfficialCategory(rawCand.category);
      const incomingStatus = sanitizeOfficialStatus(rawCand.status);
      const publishedDate = String(rawCand.publishedDate || '').trim().slice(0, 30);
      const updatedDate = String(rawCand.updatedDate || '').trim().slice(0, 30);
      const originalExcerpt = String(rawCand.originalExcerpt || '').trim().slice(0, 4000);
      const aiSummary = String(rawCand.aiSummary || '').trim().slice(0, 2500);
      const comparisonSummary = String(rawCand.comparisonSummary || '').trim().slice(0, 2000);
      const statusReason = String(rawCand.statusReason || '').trim().slice(0, 300);

      if (idx === -1) {
        const nextStatus: OfficialInfoStatus =
          incomingStatus === 'SUDAH_DIGANTI' ||
          incomingStatus === 'DICABUT' ||
          incomingStatus === 'MASIH_BERLAKU' ||
          incomingStatus === 'BELUM_PASTIKAN'
            ? incomingStatus === 'BELUM_PASTIKAN'
              ? 'BARU'
              : incomingStatus
            : 'BARU';
        const createdItem: OfficialEduInfoItem = {
          id: `info_${crypto.randomUUID()}`,
          fingerprint,
          title,
          category,
          agency,
          regulationNumber,
          publishedDate,
          updatedDate,
          fetchedAt: nowIso,
          lastCheckedAt: nowIso,
          status: nextStatus,
          statusReason:
            statusReason || `Ditemukan dari sumber resmi ${sourceDomain}`,
          replacedRegulationNumber: rawCand.replacedRegulationNumber?.trim().slice(0, 120),
          replacedRegulationTitle: rawCand.replacedRegulationTitle?.trim().slice(0, 260),
          originalExcerpt,
          aiSummary,
          comparisonSummary,
          officialUrl,
          pdfUrl,
          sourceDomain,
          pipScope: category === 'PIP' ? sanitizePipScope(rawCand.pipScope) || 'UMUM' : undefined,
          bosComponents: rawCand.bosComponents?.slice(0, 16),
          bosReportingDeadline: rawCand.bosReportingDeadline?.trim().slice(0, 160),
          isRead: false,
          isFavorite: false,
          historyLog: [
            {
              at: nowIso,
              event: 'BARU',
              summary: `Informasi resmi baru tercatat dari ${agency}.`,
              newDate: updatedDate || publishedDate || undefined,
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.items.unshift(createdItem);
        touchedItems.push(createdItem);
        newCount++;
      } else {
        const existing = state.items[idx];
        const contentChanged =
          (updatedDate && updatedDate !== existing.updatedDate) ||
          (publishedDate && publishedDate !== existing.publishedDate && !existing.publishedDate) ||
          (regulationNumber && regulationNumber !== existing.regulationNumber && !existing.regulationNumber) ||
          (originalExcerpt && originalExcerpt.length > 40 && originalExcerpt !== existing.originalExcerpt) ||
          (comparisonSummary && comparisonSummary !== existing.comparisonSummary) ||
          (pdfUrl && pdfUrl !== existing.pdfUrl) ||
          ((incomingStatus === 'SUDAH_DIGANTI' || incomingStatus === 'DICABUT') &&
            existing.status !== incomingStatus);

        if (contentChanged) {
          const prevDate = existing.updatedDate || existing.publishedDate;
          const nextStatus: OfficialInfoStatus =
            incomingStatus === 'SUDAH_DIGANTI' ||
            incomingStatus === 'DICABUT' ||
            incomingStatus === 'MASIH_BERLAKU'
              ? incomingStatus
              : 'DIPERBARUI';
          const updatedItem: OfficialEduInfoItem = {
            ...existing,
            title: title.length >= existing.title.length ? title : existing.title,
            category: existing.category === 'LAINNYA' ? category : existing.category,
            agency: agency || existing.agency,
            regulationNumber: regulationNumber || existing.regulationNumber,
            publishedDate: publishedDate || existing.publishedDate,
            updatedDate: updatedDate || existing.updatedDate,
            lastCheckedAt: nowIso,
            status: nextStatus,
            statusReason:
              statusReason ||
              `Pembaruan informasi terdeteksi pada ${nowIso.slice(0, 10)}`,
            replacedRegulationNumber:
              rawCand.replacedRegulationNumber?.trim().slice(0, 120) ||
              existing.replacedRegulationNumber,
            replacedRegulationTitle:
              rawCand.replacedRegulationTitle?.trim().slice(0, 260) ||
              existing.replacedRegulationTitle,
            originalExcerpt: originalExcerpt || existing.originalExcerpt,
            aiSummary: aiSummary || existing.aiSummary,
            comparisonSummary: comparisonSummary || existing.comparisonSummary,
            officialUrl,
            pdfUrl: pdfUrl || existing.pdfUrl,
            pipScope:
              existing.category === 'PIP' || category === 'PIP'
                ? sanitizePipScope(rawCand.pipScope) || existing.pipScope || 'UMUM'
                : undefined,
            bosComponents:
              rawCand.bosComponents && rawCand.bosComponents.length > 0
                ? rawCand.bosComponents.slice(0, 16)
                : existing.bosComponents,
            bosReportingDeadline:
              rawCand.bosReportingDeadline?.trim().slice(0, 160) ||
              existing.bosReportingDeadline,
            isRead: false,
            historyLog: [
              ...existing.historyLog.slice(-19),
              {
                at: nowIso,
                event:
                  nextStatus === 'SUDAH_DIGANTI' || nextStatus === 'DICABUT'
                    ? 'STATUS_BERUBAH'
                    : 'DIPERBARUI',
                summary:
                  comparisonSummary ||
                  `Informasi/dokumen resmi diperbarui dari ${agency}.`,
                previousDate: prevDate || undefined,
                newDate: updatedDate || publishedDate || undefined,
              },
            ],
            updatedAt: nowIso,
          };
          state.items[idx] = updatedItem;
          touchedItems.push(updatedItem);
          updatedCount++;
        } else {
          state.items[idx] = {
            ...existing,
            lastCheckedAt: nowIso,
          };
          unchangedCount++;
        }
      }

      // Cross-link superseded older regulation if explicitly named
      const repNum = normalizeToken(rawCand.replacedRegulationNumber || '');
      const repTitle = normalizeToken(rawCand.replacedRegulationTitle || '');
      if ((repNum && repNum.length >= 6) || (repTitle && repTitle.length >= 20)) {
        for (let i = 0; i < state.items.length; i++) {
          const item = state.items[i];
          if (item.fingerprint === fingerprint) continue;
          const matchesReg =
            repNum.length >= 6 &&
            normalizeToken(item.regulationNumber) === repNum;
          const matchesTitle =
            repTitle.length >= 20 &&
            normalizeToken(item.title).includes(repTitle);
          if ((matchesReg || matchesTitle) && item.status !== 'SUDAH_DIGANTI') {
            state.items[i] = {
              ...item,
              status: 'SUDAH_DIGANTI',
              statusReason: `Digantikan oleh ${regulationNumber || title}`,
              replacedByNumber: regulationNumber || undefined,
              replacedByTitle: title,
              isRead: false,
              updatedAt: nowIso,
              historyLog: [
                ...item.historyLog.slice(-19),
                {
                  at: nowIso,
                  event: 'STATUS_BERUBAH',
                  summary: `Status berubah menjadi Sudah Diganti oleh ${regulationNumber || title}.`,
                },
              ],
            };
          }
        }
      }
    }

    // Never auto-delete user favorites or recently checked items; only cap extreme overflow beyond MAX_ITEMS by dropping oldest non-favorite read entries
    if (state.items.length > MAX_ITEMS) {
      const favorites = state.items.filter((it) => it.isFavorite);
      const others = sortItems(state.items.filter((it) => !it.isFavorite)).slice(
        0,
        Math.max(0, MAX_ITEMS - favorites.length)
      );
      state.items = sortItems([...favorites, ...others]);
    } else {
      state.items = sortItems(state.items);
    }

    state.updatedAt = nowIso;
    writeAtomic(state);

    return {
      newCount,
      updatedCount,
      unchangedCount,
      touchedItems,
    };
  }

  function recordRefreshRun(run: OfficialRefreshRunRecord): OfficialEduInfoStoreSnapshot {
    const state = readState();
    const sanitized = sanitizeRefreshRun(run);
    if (!sanitized) return state;

    state.refreshRuns = [sanitized, ...state.refreshRuns].slice(0, MAX_RUNS);
    state.schedulerConfig = {
      ...state.schedulerConfig,
      lastRunAt: sanitized.finishedAt,
      nextRunAt: state.schedulerConfig.enabled
        ? computeNextRunIso(state.schedulerConfig.interval, sanitized.finishedAt)
        : null,
    };
    state.updatedAt = sanitized.finishedAt;
    writeAtomic(state);
    return state;
  }

  function updateItemFlags(
    id: string,
    patch: { isRead?: boolean; isFavorite?: boolean }
  ): OfficialEduInfoItem {
    const state = readState();
    const idx = state.items.findIndex((it) => it.id === id);
    if (idx === -1) {
      throw new OfficialEduInfoStoreError(404, 'Data informasi resmi tidak ditemukan.');
    }
    const nowIso = new Date().toISOString();
    const current = state.items[idx];
    const updated: OfficialEduInfoItem = {
      ...current,
      isRead: typeof patch.isRead === 'boolean' ? patch.isRead : current.isRead,
      isFavorite:
        typeof patch.isFavorite === 'boolean' ? patch.isFavorite : current.isFavorite,
      updatedAt: nowIso,
    };
    state.items[idx] = updated;
    state.updatedAt = nowIso;
    writeAtomic(state);
    return updated;
  }

  function markAllRead(): number {
    const state = readState();
    const nowIso = new Date().toISOString();
    let changed = 0;
    state.items = state.items.map((it) => {
      if (!it.isRead) {
        changed++;
        return { ...it, isRead: true, updatedAt: nowIso };
      }
      return it;
    });
    if (changed > 0) {
      state.updatedAt = nowIso;
      writeAtomic(state);
    }
    return changed;
  }

  function updateSchedulerConfig(
    input: {
      interval?: OfficialSchedulerInterval;
      browserNotifyEnabled?: boolean;
    },
    actorName: string
  ): OfficialSchedulerConfig {
    const state = readState();
    const nowIso = new Date().toISOString();
    const nextInterval = input.interval
      ? sanitizeSchedulerInterval(input.interval)
      : state.schedulerConfig.interval;
    const enabled = nextInterval !== 'MANUAL';
    const nextConfig: OfficialSchedulerConfig = {
      interval: nextInterval,
      enabled,
      browserNotifyEnabled:
        typeof input.browserNotifyEnabled === 'boolean'
          ? input.browserNotifyEnabled
          : state.schedulerConfig.browserNotifyEnabled,
      lastRunAt: state.schedulerConfig.lastRunAt,
      nextRunAt: enabled
        ? computeNextRunIso(nextInterval, state.schedulerConfig.lastRunAt || nowIso)
        : null,
      updatedAt: nowIso,
      updatedBy: actorName.trim().slice(0, 120) || 'Admin',
    };
    state.schedulerConfig = nextConfig;
    state.updatedAt = nowIso;
    writeAtomic(state);
    return nextConfig;
  }

  function isSchedulerDue(nowMs = Date.now()): boolean {
    const cfg = getSchedulerConfig();
    if (!cfg.enabled || cfg.interval === 'MANUAL') return false;
    if (!cfg.nextRunAt) return true;
    const nextMs = Date.parse(cfg.nextRunAt);
    if (!Number.isFinite(nextMs)) return true;
    return nowMs >= nextMs;
  }

  function getSnapshot(): OfficialEduInfoStoreSnapshot {
    return readState();
  }

  function restoreFromCloud(
    incoming: Partial<OfficialEduInfoStoreSnapshot> | undefined
  ): number {
    if (!incoming || typeof incoming !== 'object') return 0;
    const current = readState();
    const incomingMs = Date.parse(incoming.updatedAt || '') || 0;
    const currentMs = Date.parse(current.updatedAt || '') || 0;
    if (current.items.length > 0 && incomingMs <= currentMs) {
      return 0;
    }

    const incomingItems = Array.isArray(incoming.items)
      ? incoming.items
          .map((it) => sanitizeStoredItem(it))
          .filter((it): it is OfficialEduInfoItem => Boolean(it))
      : [];
    const mergedById = new Map<string, OfficialEduInfoItem>();
    for (const it of current.items) {
      mergedById.set(it.fingerprint, it);
    }
    let restored = 0;
    for (const it of incomingItems) {
      const existing = mergedById.get(it.fingerprint);
      if (!existing || Date.parse(it.updatedAt) > Date.parse(existing.updatedAt)) {
        mergedById.set(it.fingerprint, it);
        restored++;
      }
    }

    const runs = Array.isArray(incoming.refreshRuns)
      ? incoming.refreshRuns
          .map((r) => sanitizeRefreshRun(r))
          .filter((r): r is OfficialRefreshRunRecord => Boolean(r))
      : current.refreshRuns;

    const nextState: OfficialEduInfoStoreSnapshot = {
      items: sortItems(Array.from(mergedById.values())).slice(0, MAX_ITEMS),
      refreshRuns: (runs.length > 0 ? runs : current.refreshRuns).slice(0, MAX_RUNS),
      schedulerConfig:
        incoming.schedulerConfig &&
        Date.parse(incoming.schedulerConfig.updatedAt || '') >
          Date.parse(current.schedulerConfig.updatedAt || '')
          ? sanitizeSchedulerConfig(incoming.schedulerConfig)
          : current.schedulerConfig,
      updatedAt:
        typeof incoming.updatedAt === 'string' && incoming.updatedAt
          ? incoming.updatedAt
          : new Date().toISOString(),
    };
    writeAtomic(nextState);
    return restored;
  }

  return {
    listItems,
    listRefreshRuns,
    getSchedulerConfig,
    getUnreadNewCount,
    getHomeSummary,
    upsertDiscoveredItems,
    recordRefreshRun,
    updateItemFlags,
    markAllRead,
    updateSchedulerConfig,
    isSchedulerDue,
    getSnapshot,
    restoreFromCloud,
  };
}

export type OfficialEduInfoStore = ReturnType<typeof createOfficialEduInfoStore>;
