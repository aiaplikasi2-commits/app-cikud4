export type DapodikConnectionMode = 'RADMIN_VPN' | 'DIRECT' | 'LOCAL_BRIDGE';

export type DapodikDatasetType =
  | 'SEKOLAH'
  | 'ROMBEL'
  | 'GTK'
  | 'PESERTA_DIDIK'
  | 'PENGGUNA';

export type DapodikPullItemStatus =
  | 'BARU'
  | 'BERUBAH'
  | 'TIDAK_BERUBAH'
  | 'GAGAL';

export type DapodikHistoryStatus =
  | 'BERHASIL'
  | 'SEBAGIAN'
  | 'GAGAL'
  | 'DIBATALKAN';

export interface DapodikConnectionStatus {
  connectionName?: string;
  appServerIp?: string;
  connectionMode: DapodikConnectionMode;
  useBridgeRelay: boolean;
  host: string;
  port: number;
  npsn: string;
  hasToken: boolean;
  tokenMasked: string;
  connected: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string;
  bridgeKeyConfigured: boolean;
  bridgeKeyPreview: string;
  bridgeOnline: boolean;
  bridgeLastSeenAt: string | null;
  bridgeVersion: string;
  updatedAt: string | null;
}

export interface DapodikConnectionSaveInput {
  connectionName?: string;
  appServerIp?: string;
  connectionMode: DapodikConnectionMode;
  useBridgeRelay?: boolean;
  host: string;
  port: number;
  npsn: string;
  token?: string;
}

export interface DapodikBridgeCredentials {
  bridgeKey: string;
  bridgeKeyPreview: string;
  appBaseUrl: string;
  host: string;
  port: number;
  npsn: string;
}

export interface DapodikTestConnectionResult {
  ok: boolean;
  message: string;
  testedAt: string;
  schoolName?: string;
  npsn?: string;
  endpointUsed: string;
  via: DapodikConnectionMode;
  connection: DapodikConnectionStatus;
}

export interface DapodikFieldChange {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface DapodikPreviewItem {
  key: string;
  dataset: DapodikDatasetType;
  externalId: string;
  displayName: string;
  identifierLabel: string;
  secondaryLabel: string;
  status: DapodikPullItemStatus;
  matchedInternalId: string | null;
  changedFields: DapodikFieldChange[];
  reason?: string;
}

export interface DapodikDatasetPreviewSummary {
  dataset: DapodikDatasetType;
  label: string;
  endpoint: string;
  ok: boolean;
  errorMessage?: string;
  totalFound: number;
  newCount: number;
  changedCount: number;
  unchangedCount: number;
  failedCount: number;
  items: DapodikPreviewItem[];
}

export interface DapodikPullPreviewSession {
  sessionId: string;
  pulledAt: string;
  expiresAt: string;
  connectionMode: DapodikConnectionMode;
  npsn: string;
  requestedDatasets: DapodikDatasetType[];
  totals: {
    totalFound: number;
    newCount: number;
    changedCount: number;
    unchangedCount: number;
    failedCount: number;
  };
  datasets: DapodikDatasetPreviewSummary[];
}

export interface DapodikCommitDatasetResult {
  dataset: DapodikDatasetType;
  label: string;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  failedCount: number;
  failures: Array<{
    name: string;
    reason: string;
  }>;
}

export interface DapodikCommitResult {
  sessionId: string;
  historyEntry: DapodikPullHistoryItem;
  backupId: string;
  backupFilename: string;
  results: DapodikCommitDatasetResult[];
}

export interface DapodikPullHistoryItem {
  id: string;
  pulledAt: string;
  committedAt: string;
  actorName: string;
  connectionMode: DapodikConnectionMode;
  npsn: string;
  dataTypes: DapodikDatasetType[];
  totalFound: number;
  newCount: number;
  updatedCount: number;
  unchangedCount: number;
  failedCount: number;
  status: DapodikHistoryStatus;
  backupFilename: string;
  note: string;
}

export interface DapodikBackupMeta {
  id: string;
  filename: string;
  createdAt: string;
  createdBy: string;
  reason: string;
  counts: {
    students: number;
    teachers: number;
    homerooms: number;
    accounts: number;
  };
}
