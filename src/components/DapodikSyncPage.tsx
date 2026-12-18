import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit3,
  History,
  KeyRound,
  Link2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  DapodikBackupMeta,
  DapodikBridgeCredentials,
  DapodikCommitResult,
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
  downloadDapodikBridgeScriptTemplate,
  fetchDapodikStatus,
  generateDapodikBridgeKey,
  pullDapodikPreview,
  restoreDapodikBackup,
  saveDapodikConfig,
  testDapodikConnection,
} from '../lib/dapodikApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { ModalShell } from './ModalShell';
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
  const [connectionName, setConnectionName] = useState('Koneksi Dapodik');
  const [appServerIp, setAppServerIp] = useState('localhost');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState('5774');
  const [npsn, setNpsn] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [useBridgeRelay, setUseBridgeRelay] = useState(true);

  // Action busy states
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [generatingBridgeKey, setGeneratingBridgeKey] = useState(false);
  const [downloadingScript, setDownloadingScript] = useState(false);
  const [pullingDataset, setPullingDataset] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [restoringBackupId, setRestoringBackupId] = useState<string | null>(null);

  // Feedback & modal states
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [confirmRestoreTarget, setConfirmRestoreTarget] =
    useState<DapodikBackupMeta | null>(null);
  const [bridgeCredentials, setBridgeCredentials] =
    useState<DapodikBridgeCredentials | null>(null);
  const [copiedBridgeCmd, setCopiedBridgeCmd] = useState(false);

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
        setConnectionName(data.connection.connectionName || 'Koneksi Dapodik');
        setAppServerIp(data.connection.appServerIp || 'localhost');
        setHost(data.connection.host || 'localhost');
        setPort(String(data.connection.port || 5774));
        setNpsn(data.connection.npsn || '');
        setUseBridgeRelay(
          Boolean(
            data.connection.useBridgeRelay ||
              data.connection.connectionMode === 'LOCAL_BRIDGE'
          )
        );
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
    return subscribeAppDataUpdated(
      () => {
        void loadStatus(true);
      },
      { refreshOnFocus: false, refreshOnVisible: false }
    );
  }, [loadStatus]);

  const isBridgeModeActive = Boolean(
    connection?.useBridgeRelay || connection?.connectionMode === 'LOCAL_BRIDGE'
  );

  useEffect(() => {
    if (!isBridgeModeActive || activeTab !== 'SYNC') return;
    const timer = window.setInterval(() => {
      void loadStatus(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [isBridgeModeActive, activeTab, loadStatus]);

  const hasSavedConnection = Boolean(connection?.hasToken || connection?.npsn);

  const openConfigModal = () => {
    setConnectionName(connection?.connectionName || 'Koneksi Dapodik');
    setAppServerIp(connection?.appServerIp || 'localhost');
    setHost(connection?.host || 'localhost');
    setPort(String(connection?.port || 5774));
    setNpsn(connection?.npsn || '');
    setUseBridgeRelay(
      hasSavedConnection
        ? Boolean(
            connection?.useBridgeRelay ||
              connection?.connectionMode === 'LOCAL_BRIDGE'
          )
        : true
    );
    setTokenInput('');
    setError(null);
    setConfigModalOpen(true);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingConfig(true);
    setError(null);
    setNotice(null);
    try {
      const cleanHost = host.trim() || 'localhost';
      const isRadminIp = /^26\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cleanHost);
      const derivedMode = useBridgeRelay
        ? isRadminIp
          ? 'RADMIN_VPN'
          : 'LOCAL_BRIDGE'
        : isRadminIp
          ? 'RADMIN_VPN'
          : 'DIRECT';
      const updated = await saveDapodikConfig({
        connectionName: connectionName.trim() || 'Koneksi Dapodik',
        appServerIp: appServerIp.trim() || 'localhost',
        connectionMode: derivedMode,
        useBridgeRelay,
        host: cleanHost,
        port: Number(port) || 5774,
        npsn: npsn.trim(),
        ...(tokenInput.trim() ? { token: tokenInput.trim() } : {}),
      });
      setConnection(updated);
      setTokenInput('');
      setConfigModalOpen(false);
      setNotice(
        useBridgeRelay
          ? 'Konfigurasi Cara 2 (Agen Bridge PC) berhasil disimpan. Unduh & jalankan dapodik-bridge.mjs di PC Anda lalu klik Tes Koneksi.'
          : 'Pengaturan koneksi Web Service Dapodik berhasil disimpan.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  const triggerScriptDownload = (scriptContent: string) => {
    const blob = new Blob([scriptContent], {
      type: 'application/javascript;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'dapodik-bridge.mjs';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleGenerateAndDownloadBridge = async () => {
    if (!canManage) return;
    setGeneratingBridgeKey(true);
    setError(null);
    setNotice(null);
    try {
      const res = await generateDapodikBridgeKey();
      setBridgeCredentials(res.credentials);
      setConnection(res.connection);
      triggerScriptDownload(res.scriptContent);
      setNotice(
        'Kunci Agen Bridge baru dibuat dan file dapodik-bridge.mjs berhasil diunduh. Jalankan "node dapodik-bridge.mjs" di PC yang terhubung ke Radmin VPN / Dapodik.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat kunci & mengunduh dapodik-bridge.mjs.'
      );
    } finally {
      setGeneratingBridgeKey(false);
    }
  };

  const handleDownloadTemplateOnly = async () => {
    if (!canManage) return;
    setDownloadingScript(true);
    setError(null);
    try {
      await downloadDapodikBridgeScriptTemplate();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunduh template dapodik-bridge.mjs.'
      );
    } finally {
      setDownloadingScript(false);
    }
  };

  const handleCopyBridgeCommand = async () => {
    try {
      await navigator.clipboard.writeText('node dapodik-bridge.mjs');
      setCopiedBridgeCmd(true);
      window.setTimeout(() => setCopiedBridgeCmd(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleTestConnection = async () => {
    if (!canManage) return;
    if (!connection?.hasToken || !connection?.npsn) {
      setError('Silakan lengkapi pengaturan koneksi melalui tombol Edit atau Tambah Koneksi terlebih dahulu.');
      return;
    }
    setTestingConn(true);
    setError(null);
    setNotice(null);
    try {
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
      setNpsn('');
      setPreviewSession(null);
      setConfirmDisconnectOpen(false);
      setNotice('Koneksi Web Service Dapodik berhasil dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus koneksi.');
    } finally {
      setDisconnecting(false);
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
          {isBridgeModeActive && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                connection?.bridgeOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {connection?.bridgeOnline ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              {connection?.bridgeOnline
                ? 'Cara 2: Agen Bridge Online'
                : 'Cara 2: Agen Bridge Offline'}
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
      <div className="flex items-center gap-2 rounded-2xl bg-white border border-slate-200 p-1.5 max-w-full overflow-x-auto sm:w-fit">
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
          {/* Section 1: WEB SERVICE APLIKASI DAPODIK (e-Rapor Table Layout) */}
          <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                WEB SERVICE APLIKASI DAPODIK
              </h2>
              {!hasSavedConnection && canManage && (
                <button
                  type="button"
                  onClick={openConfigModal}
                  className="inline-flex items-center gap-1.5 rounded bg-[#2F4F4F] hover:bg-[#243E3E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Koneksi</span>
                </button>
              )}
            </div>

            <div className="p-4 space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#6B0F0F] text-white font-bold">
                      <th className="px-3 py-2.5 w-12">No</th>
                      <th className="px-3 py-2.5">Nama Koneksi</th>
                      <th className="px-3 py-2.5">IP Address Server e-Rapor</th>
                      <th className="px-3 py-2.5">IP Address Server Dapodik</th>
                      <th className="px-3 py-2.5">Key</th>
                      <th className="px-3 py-2.5">NPSN Sekolah</th>
                      <th className="px-3 py-2.5 w-40">Opsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {hasSavedConnection ? (
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-slate-800">1</td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {connection?.connectionName || 'Koneksi Dapodik'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          {connection?.appServerIp || 'localhost'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          {connection?.host || 'localhost'}
                          {connection?.port && connection.port !== 5774
                            ? `:${connection.port}`
                            : ''}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-800">
                          {connection?.tokenMasked || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          {connection?.npsn || '-'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {canManage ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={openConfigModal}
                                className="inline-flex items-center gap-1 rounded bg-[#D99B16] hover:bg-[#C28912] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={disconnecting}
                                onClick={() => setConfirmDisconnectOpen(true)}
                                className="inline-flex items-center gap-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ) : (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                          Belum ada konfigurasi Web Service Dapodik. Klik{' '}
                          <button
                            type="button"
                            onClick={openConfigModal}
                            className="font-bold text-sky-700 hover:underline cursor-pointer"
                          >
                            Tambah Koneksi
                          </button>{' '}
                          untuk mengisi data koneksi.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border-t-2 border-slate-800 pt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600">
                  {connection?.lastTestMessage ? (
                    <span className={connection.lastTestOk ? 'text-emerald-700 font-semibold' : 'text-slate-600'}>
                      {connection.lastTestMessage}
                    </span>
                  ) : null}
                </div>

                {canManage && (
                  <button
                    type="button"
                    disabled={testingConn || !hasSavedConnection}
                    onClick={handleTestConnection}
                    className="inline-flex items-center gap-1.5 rounded bg-[#2F4F4F] hover:bg-[#243E3E] disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {testingConn ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Tes Koneksi</span>
                  </button>
                )}
              </div>

              {/* Cara 2: Agen Bridge PC Radmin VPN / Lokal */}
              {isBridgeModeActive && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Terminal className="w-4 h-4 text-sky-700" />
                          Cara 2: Agen Bridge PC (Radmin VPN / Lokal)
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                            connection?.bridgeOnline
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {connection?.bridgeOnline ? 'Agen Online' : 'Agen Offline'}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-600">
                        Kunci aktif:{' '}
                        <span className="font-mono font-bold text-slate-800">
                          {connection?.bridgeKeyPreview || 'Belum dibuat'}
                        </span>
                        {connection?.bridgeLastSeenAt
                          ? ` · Terakhir terlihat: ${formatDateTimeId(connection.bridgeLastSeenAt)}`
                          : ''}
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={generatingBridgeKey}
                          onClick={() => void handleGenerateAndDownloadBridge()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white cursor-pointer shadow-xs"
                        >
                          {generatingBridgeKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="w-3.5 h-3.5" />
                          )}
                          Buat Kunci &amp; Unduh dapodik-bridge.mjs
                        </button>
                        {connection?.bridgeKeyConfigured && !bridgeCredentials && (
                          <button
                            type="button"
                            disabled={downloadingScript}
                            onClick={() => void handleDownloadTemplateOnly()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Template Script
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg bg-white border border-sky-200/80 p-3 text-xs text-slate-700 space-y-1.5">
                    <p className="font-bold text-slate-900">Langkah menjalankan di PC (Radmin VPN / Komputer Dapodik):</p>
                    <ol className="list-decimal pl-4 space-y-1 text-[11px] sm:text-xs">
                      <li>Pastikan <strong>Node.js v18+</strong> dan <strong>Radmin VPN</strong> (jika lewat Radmin) aktif di PC tersebut.</li>
                      <li>Klik <strong>Buat Kunci &amp; Unduh dapodik-bridge.mjs</strong> di atas lalu simpan filenya.</li>
                      <li className="flex flex-wrap items-center gap-2">
                        <span>Buka CMD / PowerShell di folder file tersebut dan jalankan:</span>
                        <code className="px-2 py-0.5 rounded bg-slate-900 text-emerald-300 font-mono text-[11px]">
                          node dapodik-bridge.mjs
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyBridgeCommand()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                        >
                          {copiedBridgeCmd ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {copiedBridgeCmd ? 'Disalin' : 'Salin'}
                        </button>
                      </li>
                      <li>Setelah status di atas berubah menjadi <strong>Agen Online</strong>, klik <strong>Tes Koneksi</strong> lalu <strong>Tarik Semua Data</strong>.</li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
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
                      className="rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-800 w-full sm:w-52"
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

      {/* Modal: Edit / Tambah Koneksi Web Service Dapodik */}
      {configModalOpen && (
        <ModalShell
          isOpen={configModalOpen}
          onClose={() => !savingConfig && setConfigModalOpen(false)}
          title={hasSavedConnection ? 'Edit Koneksi Web Service Dapodik' : 'Tambah Koneksi Web Service Dapodik'}
          maxWidthClass="max-w-lg"
          footer={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => setConfigModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                form="dapodik-connection-form"
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4F4F] hover:bg-[#243E3E] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savingConfig ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>
          }
        >
          <form id="dapodik-connection-form" onSubmit={handleSaveConfig} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Koneksi
              </label>
              <input
                type="text"
                value={connectionName}
                onChange={(e) => setConnectionName(e.target.value)}
                placeholder="Contoh: Koneksi Dapodik"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                IP Address Server e-Rapor
              </label>
              <input
                type="text"
                value={appServerIp}
                onChange={(e) => setAppServerIp(e.target.value)}
                placeholder="localhost"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  IP Address Server Dapodik
                </label>
                <input
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="localhost atau 26.x.x.x"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Port
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="5774"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Key
                {connection?.hasToken && (
                  <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                    ({connection.tokenMasked})
                  </span>
                )}
              </label>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={
                  connection?.hasToken
                    ? 'Biarkan kosong jika tidak mengganti key'
                    : 'Masukkan Key dari Web Service Dapodik'
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                NPSN Sekolah
              </label>
              <input
                type="text"
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                placeholder="Contoh: 69952525"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-sky-500"
                required
              />
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-1.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useBridgeRelay}
                  onChange={(e) => setUseBridgeRelay(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span className="text-xs leading-relaxed text-slate-800">
                  <strong className="block text-slate-900">
                    Cara 2: Teruskan lewat PC yang login Radmin VPN / Lokal (Agen Bridge)
                  </strong>
                  <span className="text-[11px] text-slate-600">
                    Aktifkan jika aplikasi diakses lewat cloud dan Dapodik berada di jaringan Radmin VPN (26.x.x.x) atau localhost PC sekolah.
                  </span>
                </span>
              </label>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal: Konfirmasi Hapus Koneksi */}
      {confirmDisconnectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-slate-900">
              Hapus Koneksi Dapodik?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Key dan konfigurasi koneksi Web Service Dapodik akan dihapus. Data siswa, guru, rombel, dan pengguna yang sudah ada di aplikasi tetap aman.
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
                {disconnecting ? 'Menghapus...' : 'Ya, Hapus'}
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
