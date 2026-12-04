export type WorkLinkCategory =
  | 'DAPODIK'
  | 'VERVAL'
  | 'DINAS'
  | 'KEPEGAWAIAN'
  | 'LAINNYA';

export interface WorkLinkRecord {
  id: string;
  title: string;
  url: string;
  category: WorkLinkCategory;
  notes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkLinkInputPayload {
  title: string;
  url: string;
  category: WorkLinkCategory;
  notes?: string;
}

export interface WorkLinkStoreSnapshot {
  items: WorkLinkRecord[];
  deletedIds: string[];
}

export const WORK_LINK_CATEGORIES: Array<{
  value: WorkLinkCategory;
  label: string;
}> = [
  { value: 'DAPODIK', label: 'Dapodik' },
  { value: 'VERVAL', label: 'Verval Data' },
  { value: 'DINAS', label: 'Portal Dinas' },
  { value: 'KEPEGAWAIAN', label: 'Kepegawaian' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

export function formatWorkLinkCategoryLabel(category: WorkLinkCategory): string {
  return (
    WORK_LINK_CATEGORIES.find((item) => item.value === category)?.label ||
    category
  );
}

/**
 * Normalizes and validates an external HTTP(S) URL.
 * Rejects dangerous protocols such as javascript:, data:, vbscript:, file:, etc.
 * Supports local Dapodik URLs (e.g., http://localhost:5774) and HTTPS portals.
 */
export function normalizeSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasExplicitScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) return null;
    const normalized = parsed.toString();
    if (!normalized || normalized.length > 500) return null;
    if (!/^https?:\/\/.+/.test(normalized)) return null;
    return normalized;
  } catch {
    return null;
  }
}

export function extractWorkLinkHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.host || rawUrl;
  } catch {
    return rawUrl;
  }
}
