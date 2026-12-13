import type {
  DapodikBackupMeta,
  DapodikBridgeCredentials,
  DapodikCommitResult,
  DapodikConnectionSaveInput,
  DapodikConnectionStatus,
  DapodikDatasetType,
  DapodikPullHistoryItem,
  DapodikPullPreviewSession,
  DapodikTestConnectionResult,
} from '../types/dapodik';
import {
  apiFetch,
  buildAuthHeaders,
  readJsonSafe,
  resolveApiUrl,
} from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';
import { notifyAppDataUpdated } from './liveSync';

export interface DapodikStatusResponse {
  connection: DapodikConnectionStatus;
  history: DapodikPullHistoryItem[];
  backups: DapodikBackupMeta[];
}

export interface DapodikBridgeKeyResponse {
  credentials: DapodikBridgeCredentials;
  scriptContent: string;
  connection: DapodikConnectionStatus;
}

export async function fetchDapodikStatus(): Promise<DapodikStatusResponse> {
  const res = await apiFetch('/api/dapodik/status', {
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<DapodikStatusResponse>(
    res,
    'Gagal memuat status koneksi Dapodik.'
  );
}

export async function saveDapodikConfig(
  input: DapodikConnectionSaveInput
): Promise<DapodikConnectionStatus> {
  const res = await apiFetch('/api/dapodik/config', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const data = await readJsonSafe<{ ok: boolean; connection: DapodikConnectionStatus }>(
    res,
    'Gagal menyimpan pengaturan koneksi Dapodik.'
  );
  return data.connection;
}

export async function testDapodikConnection(): Promise<DapodikTestConnectionResult> {
  const res = await apiFetch('/api/dapodik/test', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({}),
  });
  return readJsonSafe<DapodikTestConnectionResult>(
    res,
    'Gagal menguji koneksi ke Web Service Dapodik.'
  );
}

export async function disconnectDapodikConnection(): Promise<DapodikConnectionStatus> {
  const res = await apiFetch('/api/dapodik/disconnect', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ ok: boolean; connection: DapodikConnectionStatus }>(
    res,
    'Gagal memutuskan koneksi Dapodik.'
  );
  return data.connection;
}

export async function generateDapodikBridgeKey(): Promise<DapodikBridgeKeyResponse> {
  const res = await apiFetch('/api/dapodik/bridge/key', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<DapodikBridgeKeyResponse>(
    res,
    'Gagal membuat kunci Local Bridge Dapodik.'
  );
}

export async function downloadDapodikBridgeScriptTemplate(): Promise<void> {
  const res = await fetch(resolveApiUrl('/api/dapodik/bridge/script'), {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    throw new Error('Gagal mengunduh skrip agen Local Bridge.');
  }
  const text = await res.text();
  const blob = new Blob([text], { type: 'application/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'dapodik-bridge.mjs';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function pullDapodikPreview(
  datasets: DapodikDatasetType[]
): Promise<DapodikPullPreviewSession> {
  const res = await apiFetch('/api/dapodik/pull', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ datasets }),
  });
  const data = await readJsonSafe<{ ok: boolean; preview: DapodikPullPreviewSession }>(
    res,
    'Gagal menarik data dari Web Service Dapodik.'
  );
  return data.preview;
}

export async function commitDapodikPreview(
  sessionId: string
): Promise<DapodikCommitResult> {
  const res = await apiFetch(`/api/dapodik/commit/${encodeURIComponent(sessionId)}`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ ok: boolean; result: DapodikCommitResult }>(
    res,
    'Gagal menyimpan hasil penarikan Dapodik ke database.'
  );
  notifyAppDataUpdated('dapodik-sync');
  void syncServerSnapshotIfOperator();
  return data.result;
}

export async function cancelDapodikPreview(
  sessionId: string
): Promise<DapodikPullHistoryItem | null> {
  const res = await apiFetch(`/api/dapodik/cancel/${encodeURIComponent(sessionId)}`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{
    ok: boolean;
    historyEntry: DapodikPullHistoryItem | null;
  }>(res, 'Gagal membatalkan pratinjau penarikan Dapodik.');
  return data.historyEntry;
}

export async function restoreDapodikBackup(backupId: string): Promise<{
  restoredCounts: {
    students: number;
    teachers: number;
    attendance: number;
    accounts: number;
  };
  backup: DapodikBackupMeta;
}> {
  const res = await apiFetch(
    `/api/dapodik/backups/${encodeURIComponent(backupId)}/restore`,
    {
      method: 'POST',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    ok: boolean;
    restoredCounts: {
      students: number;
      teachers: number;
      attendance: number;
      accounts: number;
    };
    backup: DapodikBackupMeta;
  }>(res, 'Gagal memulihkan backup sebelum sinkronisasi Dapodik.');
  notifyAppDataUpdated('dapodik-restore');
  void syncServerSnapshotIfOperator();
  return {
    restoredCounts: data.restoredCounts,
    backup: data.backup,
  };
}
