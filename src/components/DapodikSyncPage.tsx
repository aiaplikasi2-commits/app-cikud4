import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  History,
  KeyRound,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Unlink,
  XCircle,
} from 'lucide-react';
import type {
  DapodikBackupMeta,
  DapodikCommitResult,
  DapodikConnectionMode,
  DapodikConnectionStatus,
  DapodikDatasetType,
  DapodikPreviewItem,
  DapodikPullHistoryItem,
  DapodikPullItemStatus,
  DapodikPullPreviewSession,
} from '../types/dapodik';
import {
  cancelDapodikPreview,
  commitDapodikPreview,
  disconnectDapodikConnection,
  fetchDapodikStatus,
  generateDapodikBridgeKey,
  pullDapodikPreview,
  restoreDapodikBackup,
  saveDapodikConfig,
  testDapodikConnection,
} from '../lib/dapodikApi';
import { TarikDapodikIcon } from './MenuIcons';

interface DapodikSyncPageProps {
  canManage?: boolean;
  onBack: () => void;
  onDataSynced?: () => void;
}

const DATASET_CARDS: Array<{
  type: DapodikDatasetType;
  title: string;
  endpoint: string;
}> = [
  {
    type: 'PESERTA_DIDIK',
    title: 'Data Peserta Didik',
    endpoint: '/WebService/getPesertaDidik',
  },
  {
    type: 'GTK',
    title: 'Data GTK',
    endpoint: '/WebService/getGtk',
  },
  {
    type: 'ROMBEL',
    title: 'Data Rombongan Belajar',
    endpoint: '/WebService/getRombonganBelajar',
  },
  {
    type: 'SEKOLAH',
    title: 'Data Sekolah',
    endpoint: '/WebService/getSekolah',
  },
  {
    type: 'PENGGUNA',
    title: 'Data Pengguna',
    endpoint: '/WebService/getPengguna',
  },
];

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DapodikSyncPage: React.FC<DapodikSyncPageProps> = ({
  canManage = true,
  onBack,
  onDataSynced,
}) => {
  const [activeTab, setActiveTab] = useState<'SYNC' | 'HISTORY'>('SYNC');
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<DapodikConnectionStatus | null>(null);
  const [history, setHistory] = useState<DapodikPullHistoryItem[]>([]);
  const [backups, setBackups] = useState<DapodikBackupMeta[]>([]);

  // Form inputs (token stays empty unless admin enters a new replacement token)
  const [connectionMode, setConnectionMode] =
    useState<DapodikConnectionMode>('RADMIN_VPN');
  const [useBridgeRelay, setUseBridgeRelay] = useState(false);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('5774');
  const [npsn, setNpsn] = useState('');
  const [tokenInput, setTokenInput] = useState('');

  // Action busy states
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [generatingBridge, setGeneratingBridge] = useState(false);
  const [pullingDataset, setPullingDataset] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [restoringBackupId, setRestoringBackupId] = useState<string | null>(null);

  // Feedback & modal states
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [latestBridgePreview, setLatestBridgePreview] = useState<{
    keyPreview: string;
    appBaseUrl: string;
  } | null>(null);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [confirmRestoreTarget, setConfirmRestoreTarget] =
    useState<DapodikBackupMeta | null>(null);

  // Staging preview & commit result
  const [previewSession, setPreviewSession] =
    useState<DapodikPullPreviewSession | null>(null);
  const [selectedPreviewDataset, setSelectedPreviewDataset] = useState<
    DapodikDatasetType | 'ALL'
  >('ALL');
  const [statusFilter, setStatusFilter] = useState<DapodikPullItemStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [commitResult, setCommitResult] = useState<DapodikCommitResult | null>(null);

  const loadStatus = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await fetchDapodikStatus();
      setConnection(data.connection);
      setHistory(data.history);
      setBackups(data.backups);
      if (!quiet) {
        setConnectionMode(data.connection.connectionMode);
        setUseBridgeRelay(Boolean(data.connection.useBridgeRelay));
        setHost(
          data.connection.host ||
            (data.connection.connectionMode === 'LOCAL_BRIDGE' ? '127.0.0.1' : '')
        );
        setPort(String(data.connection.port || 5774));
        setNpsn(data.connection.npsn || '');
      }
    } catch (err) {
      if (!quiet) {
        setError(err instanceof Error ? err.message : 'Gagal memuat status Dapodik.');
      }
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  // Periodically refresh bridge/relay online status when Local Bridge or Radmin Relay is active
  useEffect(() => {
    const needsBridgePolling =
      connectionMode === 'LOCAL_BRIDGE' ||
      (connectionMode === 'RADMIN_VPN' && useBridgeRelay) ||
      connection?.connectionMode === 'LOCAL_BRIDGE' ||
      (connection?.connectionMode === 'RADMIN_VPN' && Boolean(connection?.useBridgeRelay));
    if (!needsBridgePolling) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadStatus(true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [
    connectionMode,
    useBridgeRelay,
    connection?.connectionMode,
    connection?.useBridgeRelay,
    loadStatus,
  ]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingConfig(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await saveDapodikConfig({
        connectionMode,
        useBridgeRelay:
          connectionMode === 'LOCAL_BRIDGE'
            ? true
            : connectionMode === 'RADMIN_VPN'
              ? useBridgeRelay
              : false,
        host: host.trim(),
        port: Number(port) || 5774,
        npsn: npsn.trim(),
        ...(tokenInput.trim() ? { token: tokenInput.trim() } : {}),
      });
      setConnection(updated);
      setTokenInput('');
      setNotice(
        'Pengaturan koneksi Dapodik disimpan aman di backend. Silakan klik Tes Koneksi.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestConnection = async () => {
    if (!canManage) return;
    setTestingConn(true);
    setError(null);
    setNotice(null);
    try {
      // Save non-empty form changes seamlessly before testing if user edited fields
      if (host.trim() && npsn.trim() && (tokenInput.trim() || connection?.hasToken)) {
        const saved = await saveDapodikConfig({
          connectionMode,
          useBridgeRelay:
            connectionMode === 'LOCAL_BRIDGE'
              ? true
              : connectionMode === 'RADMIN_VPN'
                ? useBridgeRelay
                : false,
          host: host.trim(),
          port: Number(port) || 5774,
          npsn: npsn.trim(),
          ...(tokenInput.trim() ? { token: tokenInput.trim() } : {}),
        });
        setConnection(saved);
        setTokenInput('');
      }
      const res = await testDapodikConnection();
      setConnection(res.connection);
      if (res.ok) {
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menguji koneksi Dapodik.');
    } finally {
      setTestingConn(false);
    }
  };

  const handleDisconnect = async () => {
    if (!canManage) return;
    setDisconnecting(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await disconnectDapodikConnection();
      setConnection(updated);
      setTokenInput('');
      setPreviewSession(null);
      setConfirmDisconnectOpen(false);
      setNotice('Koneksi Web Service Dapodik diputuskan dan token dihapus dari server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memutuskan koneksi.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleGenerateAndDownloadBridge = async () => {
    if (!canManage) return;
    setGeneratingBridge(true);
    setError(null);
    setNotice(null);
    try {
      const res = await generateDapodikBridgeKey();
      setConnection(res.connection);
      setLatestBridgePreview({
        keyPreview: res.credentials.bridgeKeyPreview,
        appBaseUrl: res.credentials.appBaseUrl,
      });
      downloadTextFile('dapodik-bridge.mjs', res.scriptContent);
      setNotice(
        'File agen dapodik-bridge.mjs berhasil dibuat dan diunduh. Jalankan dengan perintah "node dapodik-bridge.mjs" di komputer Dapodik.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal membuat skrip Local Bridge.'
      );
    } finally {
      setGeneratingBridge(false);
    }
  };

  const handlePullDatasets = async (datasets: DapodikDatasetType[], key: string) => {
    if (!canManage) return;
    setPullingDataset(key);
    setError(null);
    setNotice(null);
    setCommitResult(null);
    try {
      const preview = await pullDapodikPreview(datasets);
      setPreviewSession(preview);
      setSelectedPreviewDataset('ALL');
      setStatusFilter('ALL');
      setSearchQuery('');
      setNotice(
        `Penarikan pratinjau selesai: ${preview.totals.totalFound} data ditemukan. Periksa hasil di bawah sebelum menyimpan ke database.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menarik data Dapodik.');
    } finally {
      setPullingDataset(null);
    }
  };

  const handleCommitPreview = async () => {
    if (!canManage || !previewSession) return;
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await commitDapodikPreview(previewSession.sessionId);
      setCommitResult(res);
      setPreviewSession(null);
      setNotice(
        `Sinkronisasi selesai! Backup otomatis (${res.backupFilename}) dibuat sebelum data disimpan ke database.`
      );
      await loadStatus(true);
      onDataSynced?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan hasil penarikan ke database.'
      );
    } finally {
      setCommitting(false);
    }
  };

  const handleCancelPreview = async () => {
    if (!previewSession) return;
    setCanceling(true);
    setError(null);
    try {
      await cancelDapodikPreview(previewSession.sessionId);
      setPreviewSession(null);
      setNotice('Penarikan Dapodik dibatalkan. Database aplikasi tidak diubah.');
      await loadStatus(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal membatalkan sesi penarikan.'
      );
    } finally {
      setCanceling(false);
    }
  };

  const handleConfirmRestoreBackup = async () => {
    if (!canManage || !confirmRestoreTarget) return;
    setRestoringBackupId(confirmRestoreTarget.id);
    setError(null);
    setNotice(null);
    try {
      const res = await restoreDapodikBackup(confirmRestoreTarget.id);
      setConfirmRestoreTarget(null);
      setNotice(
        `Backup "${res.backup.filename}" berhasil dipulihkan (${res.restoredCounts.students} siswa, ${res.restoredCounts.teachers} GTK).`
      );
      await loadStatus(true);
      onDataSynced?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memulihkan snapshot backup.'
      );
    } finally {
      setRestoringBackupId(null);
    }
  };

  const filteredPreviewItems = useMemo<DapodikPreviewItem[]>(() => {
    if (!previewSession) return [];
    const q = searchQuery.trim().toLowerCase();
    const list: DapodikPreviewItem[] = [];
    for (const ds of previewSession.datasets) {
      if (selectedPreviewDataset !== 'ALL' && ds.dataset !== selectedPreviewDataset) {
        continue;
      }
      for (const item of ds.items) {
        if (statusFilter !== 'ALL' && item.status !== statusFilter) continue;
        if (
          q &&
          !item.displayName.toLowerCase().includes(q) &&
          !item.identifierLabel.toLowerCase().includes(q) &&
          !item.secondaryLabel.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push(item);
      }
    }
    return list;
  }, [previewSession, selectedPreviewDataset, statusFilter, searchQuery]);

  const datasetLabelMap: Record<DapodikDatasetType, string> = {
    SEKOLAH: 'Sekolah',
    ROMBEL: 'Rombel',
    GTK: 'GTK',
    PESERTA_DIDIK: 'Peserta Didik',
    PENGGUNA: 'Pengguna',
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
        <p className="text-sm font-medium">Memuat konfigurasi Web Service Dapodik...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3.5 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <TarikDapodikIcon className="w-10 h-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              Tarik Data Dapodik
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {connection?.connectionMode === 'RADMIN_VPN' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-indigo-50 text-indigo-700 border-indigo-200">
              <Server className="w-3.5 h-3.5" />
              Radmin VPN {connection.host ? `(${connection.host})` : ''}
            </span>
          )}
          {(connection?.connectionMode === 'LOCAL_BRIDGE' ||
            (connection?.connectionMode === 'RADMIN_VPN' && connection?.useBridgeRelay)) && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                connection.bridgeOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              {connection.connectionMode === 'RADMIN_VPN'
                ? connection.bridgeOnline
                  ? 'Relay Radmin Aktif'
                  : 'Relay Radmin Offline'
                : connection.bridgeOnline
                  ? 'Local Bridge Aktif'
                  : 'Local Bridge Offline'}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
              connection?.connected
                ? 'bg-sky-50 text-sky-700 border-sky-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            {connection?.connected ? 'Terhubung' : 'Belum Terhubung'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 rounded-2xl bg-white border border-slate-200 p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('SYNC')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'SYNC'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Database className="w-4 h-4" />
          Koneksi &amp; Penarikan
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('HISTORY')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'HISTORY'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" />
          Riwayat &amp; Backup ({history.length})
        </button>
      </div>

      {/* Notifications */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <div className="flex-1">{error}</div>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <div className="flex-1">{notice}</div>
        </div>
      )}

      {activeTab === 'SYNC' && (
        <div className="space-y-4">
          {/* Section 1: Koneksi Web Service Dapodik */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Koneksi Web Service Dapodik
                  </h2>
                </div>
              </div>
              {connection?.lastTestedAt && (
                <span className="text-[11px] text-slate-500">
                  Uji terakhir: {formatDateTimeId(connection.lastTestedAt)}
                </span>
              )}
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-4">
              {/* Connection Mode Selector */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    setConnectionMode('RADMIN_VPN');
                    if (host.trim() === '127.0.0.1') {
                      setHost('');
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                    connectionMode === 'RADMIN_VPN'
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                      Radmin VPN (e-Rapor)
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 shrink-0">
                      IP 26.x.x.x
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    setConnectionMode('LOCAL_BRIDGE');
                    if (!host.trim()) {
                      setHost('127.0.0.1');
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                    connectionMode === 'LOCAL_BRIDGE'
                      ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                      Local Bridge
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-100 text-sky-800 shrink-0">
                      Online ke Lokal
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => setConnectionMode('DIRECT')}
                  className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                    connectionMode === 'DIRECT'
                      ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                      Koneksi Langsung
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                      Satu Jaringan / VPS
                    </span>
                  </div>
                </button>
              </div>

              {/* Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {connectionMode === 'RADMIN_VPN'
                      ? 'IP Radmin VPN Komputer Dapodik'
                      : 'Alamat IP Komputer Dapodik'}
                    {connectionMode === 'RADMIN_VPN' &&
                      /^26\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host.trim()) && (
                        <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                          (IP Radmin valid)
                        </span>
                      )}
                  </label>
                  <input
                    type="text"
                    value={host}
                    disabled={!canManage}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder={
                      connectionMode === 'RADMIN_VPN'
                        ? 'Contoh: 26.142.85.10'
                        : '127.0.0.1 atau 192.168.1.10'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Port Web Service
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={port}
                    disabled={!canManage}
                    onChange={(e) => setPort(e.target.value)}
                    placeholder="5774"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    NPSN Sekolah
                  </label>
                  <input
                    type="text"
                    value={npsn}
                    disabled={!canManage}
                    onChange={(e) => setNpsn(e.target.value)}
                    placeholder="Contoh: 20212345"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Token Web Service
                    {connection?.hasToken && (
                      <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                        (Tersimpan: {connection.tokenMasked})
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={tokenInput}
                    disabled={!canManage}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={
                      connection?.hasToken
                        ? 'Biarkan kosong jika tidak mengganti token'
                        : 'Masukkan token dari menu Web Service Dapodik'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {connectionMode === 'RADMIN_VPN' && (
                <label className="flex items-center gap-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200 px-3.5 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useBridgeRelay}
                    disabled={!canManage}
                    onChange={(e) => setUseBridgeRelay(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    Teruskan lewat agen PC Radmin VPN (akses Cloud)
                  </span>
                </label>
              )}

              {connection?.lastTestMessage && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    connection.lastTestOk
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-bold">Status Terakhir:</span>{' '}
                  {connection.lastTestMessage}
                </div>
              )}

              {/* Connection Action Buttons */}
              {canManage && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Koneksi
                  </button>

                  <button
                    type="button"
                    disabled={testingConn}
                    onClick={handleTestConnection}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer shadow-xs"
                  >
                    {testingConn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    Tes Koneksi
                  </button>

                  <button
                    type="button"
                    disabled={disconnecting || !connection?.hasToken}
                    onClick={() => setConfirmDisconnectOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Unlink className="w-4 h-4" />
                    Putuskan Koneksi
                  </button>
                </div>
              )}
            </form>

            {/* Local Bridge / Radmin Relay Action Bar */}
            {(connectionMode === 'LOCAL_BRIDGE' ||
              (connectionMode === 'RADMIN_VPN' && useBridgeRelay)) && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-600" />
                    {connectionMode === 'RADMIN_VPN'
                      ? 'Agen Relay PC Radmin VPN'
                      : 'Agen Local Bridge'}
                  </h3>
                  {canManage && (
                    <button
                      type="button"
                      disabled={generatingBridge}
                      onClick={handleGenerateAndDownloadBridge}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      {generatingBridge ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      Buat Kunci &amp; Unduh dapodik-bridge.mjs
                    </button>
                  )}
                </div>

                {(connection?.bridgeKeyConfigured || latestBridgePreview) && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                      Kunci:{' '}
                      <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        {latestBridgePreview?.keyPreview || connection?.bridgeKeyPreview}
                      </code>
                    </span>
                    {connection?.bridgeLastSeenAt && (
                      <span>
                        Terakhir aktif: {formatDateTimeId(connection.bridgeLastSeenAt)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Fitur Penarikan Data */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Penarikan Data Web Service Dapodik
                </h2>
              </div>
              {canManage && (
                <button
                  type="button"
                  disabled={Boolean(pullingDataset) || !connection?.hasToken || !connection?.npsn}
                  onClick={() =>
                    handlePullDatasets(
                      ['SEKOLAH', 'ROMBEL', 'GTK', 'PESERTA_DIDIK', 'PENGGUNA'],
                      'ALL'
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer shadow-xs shrink-0"
                >
                  {pullingDataset === 'ALL' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  Tarik Semua Data
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DATASET_CARDS.map((card) => (
                <div
                  key={card.type}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {card.title}
                    </div>
                    <div className="text-[11px] font-mono text-sky-700 mt-0.5 break-all">
                      {card.endpoint}
                    </div>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      disabled={
                        Boolean(pullingDataset) ||
                        !connection?.hasToken ||
                        !connection?.npsn
                      }
                      onClick={() => handlePullDatasets([card.type], card.type)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 disabled:opacity-50 text-sky-700 text-xs font-bold cursor-pointer"
                    >
                      {pullingDataset === card.type ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Tarik {datasetLabelMap[card.type]}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Staging Preview Before Saving */}
          {previewSession && (
            <div className="rounded-2xl bg-white border-2 border-sky-300 p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Pratinjau Sebelum Penyimpanan
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={committing || canceling}
                    onClick={handleCancelPreview}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {canceling ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    Batalkan Penarikan
                  </button>
                  <button
                    type="button"
                    disabled={committing || canceling}
                    onClick={handleCommitPreview}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer shadow-xs"
                  >
                    {committing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan ke Database
                  </button>
                </div>
              </div>

              {/* Summary Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[11px] font-bold text-slate-500">Data Ditemukan</div>
                  <div className="text-xl font-black text-slate-900 mt-0.5">
                    {previewSession.totals.totalFound}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-[11px] font-bold text-emerald-700">Data Baru</div>
                  <div className="text-xl font-black text-emerald-800 mt-0.5">
                    {previewSession.totals.newCount}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[11px] font-bold text-amber-700">Mengalami Perubahan</div>
                  <div className="text-xl font-black text-amber-800 mt-0.5">
                    {previewSession.totals.changedCount}
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3">
                  <div className="text-[11px] font-bold text-sky-700">Tidak Berubah</div>
                  <div className="text-xl font-black text-sky-800 mt-0.5">
                    {previewSession.totals.unchangedCount}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                  <div className="text-[11px] font-bold text-rose-700">Gagal Diproses</div>
                  <div className="text-xl font-black text-rose-800 mt-0.5">
                    {previewSession.totals.failedCount}
                  </div>
                </div>
              </div>

              {/* Endpoint fetch status notices */}
              {previewSession.datasets.some((d) => !d.ok) && (
                <div className="space-y-1.5">
                  {previewSession.datasets
                    .filter((d) => !d.ok)
                    .map((d) => (
                      <div
                        key={d.dataset}
                        className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800"
                      >
                        <strong>{d.label}:</strong> {d.errorMessage}
                      </div>
                    ))}
                </div>
              )}

              {/* Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPreviewDataset('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      selectedPreviewDataset === 'ALL'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Semua ({previewSession.totals.totalFound})
                  </button>
                  {previewSession.datasets.map((d) => (
                    <button
                      key={d.dataset}
                      type="button"
                      onClick={() => setSelectedPreviewDataset(d.dataset)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        selectedPreviewDataset === d.dataset
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {datasetLabelMap[d.dataset]} ({d.totalFound})
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as DapodikPullItemStatus | 'ALL')
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="BARU">Data Baru</option>
                    <option value="BERUBAH">Mengalami Perubahan</option>
                    <option value="TIDAK_BERUBAH">Tidak Berubah</option>
                    <option value="GAGAL">Gagal Diproses</option>
                  </select>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama / NISN / NIP..."
                      className="rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-800 w-48"
                    />
                  </div>
                </div>
              </div>

              {/* Preview Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5">Jenis Data</th>
                      <th className="px-3 py-2.5">Nama / Entitas</th>
                      <th className="px-3 py-2.5">Identitas</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Detail Perubahan / Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewItems.slice(0, 250).map((item) => (
                      <tr key={item.key} className="hover:bg-slate-50/60 align-top">
                        <td className="px-3 py-2 font-bold text-slate-700 whitespace-nowrap">
                          {datasetLabelMap[item.dataset]}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-900">
                          {item.displayName}
                          <div className="text-[11px] font-normal text-slate-500">
                            {item.secondaryLabel}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {item.identifierLabel}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {item.status === 'BARU' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                              BARU
                            </span>
                          )}
                          {item.status === 'BERUBAH' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                              BERUBAH
                            </span>
                          )}
                          {item.status === 'TIDAK_BERUBAH' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-[11px]">
                              SAMA
                            </span>
                          )}
                          {item.status === 'GAGAL' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[11px]">
                              GAGAL
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {item.reason && (
                            <div className="text-rose-700 font-medium">{item.reason}</div>
                          )}
                          {item.changedFields.length > 0 && (
                            <div className="space-y-0.5">
                              {item.changedFields.map((cf) => (
                                <div key={cf.field} className="text-[11px]">
                                  <span className="font-bold text-slate-800">{cf.label}:</span>{' '}
                                  <span className="line-through text-slate-400">
                                    {cf.oldValue}
                                  </span>{' '}
                                  →{' '}
                                  <span className="font-semibold text-emerald-700">
                                    {cf.newValue}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {!item.reason && item.changedFields.length === 0 && (
                            <span className="text-slate-400">
                              {item.status === 'BARU'
                                ? 'Akan ditambahkan sebagai data baru.'
                                : 'Sudah sesuai dengan database aplikasi.'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredPreviewItems.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          Tidak ada baris pratinjau yang cocok dengan filter saat ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filteredPreviewItems.length > 250 && (
                <p className="text-[11px] text-slate-500">
                  Menampilkan 250 baris pertama dari {filteredPreviewItems.length} baris yang cocok. Gunakan pencarian atau filter jenis data untuk memeriksa data lainnya.
                </p>
              )}
            </div>
          )}

          {/* Post-Commit Summary Card */}
          {commitResult && (
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Hasil Penyimpanan Sinkronisasi Dapodik
                </h3>
                <span className="text-[11px] font-mono bg-white border border-emerald-200 text-emerald-800 px-2.5 py-1 rounded-lg">
                  Backup: {commitResult.backupFilename}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {commitResult.results.map((r) => (
                  <div
                    key={r.dataset}
                    className="rounded-xl bg-white border border-emerald-200 p-3 text-xs space-y-1"
                  >
                    <div className="font-extrabold text-slate-900">{r.label}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600">
                      <span>
                        Baru: <strong className="text-emerald-700">{r.insertedCount}</strong>
                      </span>
                      <span>
                        Diperbarui: <strong className="text-amber-700">{r.updatedCount}</strong>
                      </span>
                      <span>
                        Sama: <strong>{r.unchangedCount}</strong>
                      </span>
                      <span>
                        Gagal: <strong className="text-rose-700">{r.failedCount}</strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'HISTORY' && (
        <div className="space-y-4">
          {/* Pull History */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Riwayat Penarikan Data Dapodik
              </h2>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Tanggal &amp; Waktu</th>
                    <th className="px-3 py-2.5">Jenis Data</th>
                    <th className="px-3 py-2.5">Ditemukan</th>
                    <th className="px-3 py-2.5">Baru</th>
                    <th className="px-3 py-2.5">Diperbarui</th>
                    <th className="px-3 py-2.5">Gagal</th>
                    <th className="px-3 py-2.5">Status Proses</th>
                    <th className="px-3 py-2.5">Pelaksana</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                        {formatDateTimeId(h.committedAt || h.pulledAt)}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        {h.dataTypes.map((dt) => datasetLabelMap[dt] || dt).join(', ')}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-800">{h.totalFound}</td>
                      <td className="px-3 py-2.5 font-bold text-emerald-700">{h.newCount}</td>
                      <td className="px-3 py-2.5 font-bold text-amber-700">{h.updatedCount}</td>
                      <td className="px-3 py-2.5 font-bold text-rose-700">{h.failedCount}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                            h.status === 'BERHASIL'
                              ? 'bg-emerald-100 text-emerald-800'
                              : h.status === 'SEBAGIAN'
                                ? 'bg-amber-100 text-amber-800'
                                : h.status === 'DIBATALKAN'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{h.actorName}</td>
                    </tr>
                  ))}
                  {history.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        Belum ada riwayat penarikan data Dapodik.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Automatic Backups */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Backup Otomatis Sebelum Sinkronisasi
              </h2>
            </div>

            <div className="space-y-2">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900 font-mono">
                      {b.filename}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {formatDateTimeId(b.createdAt)} • Oleh {b.createdBy} • {b.reason}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Siswa: {b.counts.students} | GTK: {b.counts.teachers} | Rombel:{' '}
                      {b.counts.homerooms} | Akun: {b.counts.accounts}
                    </div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      disabled={restoringBackupId === b.id}
                      onClick={() => setConfirmRestoreTarget(b)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer shrink-0"
                    >
                      {restoringBackupId === b.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      Pulihkan Backup
                    </button>
                  )}
                </div>
              ))}
              {backups.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Belum ada file backup pra-sinkronisasi. Backup akan dibuat otomatis saat Anda menyimpan hasil tarikan Dapodik pertama kali.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Putuskan Koneksi */}
      {confirmDisconnectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-slate-900">
              Putuskan Koneksi Dapodik?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Token Web Service yang tersimpan di backend akan dihapus dan status koneksi menjadi tidak aktif. Data siswa, guru, rombel, dan pengguna yang sudah ada di aplikasi tetap aman.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={disconnecting}
                onClick={handleDisconnect}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {disconnecting ? 'Memutuskan...' : 'Ya, Putuskan Koneksi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Pulihkan Backup */}
      {confirmRestoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-slate-900">
              Pulihkan Snapshot Backup?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Database siswa, GTK, wali kelas, pengaturan sekolah, dan akun akan dikembalikan ke kondisi saat{' '}
              <strong>{confirmRestoreTarget.filename}</strong>. Sistem juga akan mencadangkan kondisi saat ini terlebih dahulu sebelum memulihkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRestoreTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(restoringBackupId)}
                onClick={handleConfirmRestoreBackup}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                {restoringBackupId ? 'Memulihkan...' : 'Pulihkan Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
