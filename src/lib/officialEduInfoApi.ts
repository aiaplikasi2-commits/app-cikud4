import type {
  OfficialEduInfoItem,
  OfficialInfoHomeSummary,
  OfficialInfoSearchAnswer,
  OfficialInfoStatePayload,
  OfficialRefreshProgressState,
  OfficialRefreshRunRecord,
  OfficialSchedulerConfig,
  OfficialSchedulerInterval,
} from '../types/officialEduInfo';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';
import { notifyAppDataUpdated } from './liveSync';

export async function fetchOfficialEduInfoState(): Promise<OfficialInfoStatePayload> {
  const response = await apiFetch('/api/official-edu-info', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<OfficialInfoStatePayload>(
    response,
    'Gagal memuat data Pusat Informasi Pendidikan Resmi.'
  );
}

export async function fetchOfficialEduInfoSummary(): Promise<OfficialInfoHomeSummary> {
  const response = await apiFetch('/api/official-edu-info/summary', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<OfficialInfoHomeSummary>(
    response,
    'Gagal memuat ringkasan informasi pendidikan resmi.'
  );
}

export async function startOfficialEduInfoRefresh(
  background = true
): Promise<{
  ok: boolean;
  started?: boolean;
  progress?: OfficialRefreshProgressState;
  run?: OfficialRefreshRunRecord;
  state?: OfficialInfoStatePayload;
}> {
  const response = await apiFetch('/api/official-edu-info/refresh', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ background }),
  });
  return readJsonSafe(
    response,
    'Gagal memulai pembaruan informasi pendidikan resmi.'
  );
}

export async function pollOfficialEduInfoProgress(): Promise<OfficialRefreshProgressState> {
  const response = await apiFetch('/api/official-edu-info/refresh/status', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ progress: OfficialRefreshProgressState }>(
    response,
    'Gagal memeriksa progres pembaruan.'
  );
  return data.progress;
}

export async function askOfficialEduInfo(
  question: string
): Promise<OfficialInfoSearchAnswer> {
  const response = await apiFetch('/api/official-edu-info/ask', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ question }),
  });
  const data = await readJsonSafe<{ ok: boolean; answer: OfficialInfoSearchAnswer }>(
    response,
    'Gagal mencari jawaban pada sumber informasi resmi.'
  );
  return data.answer;
}

export async function updateOfficialEduInfoItem(
  id: string,
  patch: { isRead?: boolean; isFavorite?: boolean }
): Promise<{ item: OfficialEduInfoItem; unreadNewCount: number }> {
  const response = await apiFetch(
    `/api/official-edu-info/items/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    }
  );
  const data = await readJsonSafe<{
    ok: boolean;
    item: OfficialEduInfoItem;
    unreadNewCount: number;
  }>(response, 'Gagal memperbarui status baca/favorit informasi.');
  notifyAppDataUpdated();
  void syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return { item: data.item, unreadNewCount: data.unreadNewCount };
}

export async function markAllOfficialEduInfoRead(): Promise<{
  updatedCount: number;
  unreadNewCount: number;
}> {
  const response = await apiFetch('/api/official-edu-info/mark-all-read', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    updatedCount: number;
    unreadNewCount: number;
  }>(response, 'Gagal menandai seluruh informasi telah dibaca.');
  notifyAppDataUpdated();
  void syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return {
    updatedCount: data.updatedCount,
    unreadNewCount: data.unreadNewCount,
  };
}

export async function updateOfficialScheduler(patch: {
  interval?: OfficialSchedulerInterval;
  browserNotifyEnabled?: boolean;
}): Promise<OfficialSchedulerConfig> {
  const response = await apiFetch('/api/official-edu-info/scheduler', {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    schedulerConfig: OfficialSchedulerConfig;
  }>(response, 'Gagal menyimpan pengaturan jadwal otomatis.');
  notifyAppDataUpdated();
  void syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data.schedulerConfig;
}
