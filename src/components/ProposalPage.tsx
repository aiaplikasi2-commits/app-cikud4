import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Eye,
  FilePlus2,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { syncStandardLetterNumberDate } from '../lib/letterHelpers';
import type { SchoolSettings } from '../types/settings';
import type {
  ProposalBudgetItem,
  ProposalFontFamily,
  ProposalKopMode,
  ProposalPaperSize,
  ProposalRecord,
  ProposalSection,
  ProposalStatusId,
  ProposalTable,
  ProposalTypeId,
} from '../types/proposal';
import {
  createProposal,
  deleteProposal,
  generateProposalWithAi,
  listProposals,
  updateProposal,
} from '../lib/proposalApi';
import {
  computeBudgetSectionTotal,
  computeDocumentTotalBudget,
  createBlankSection,
  createClientUuid,
  createEmptyProposalDraft,
  detectMissingProposalIdentity,
  formatIndonesianDate,
  formatRupiahCurrency,
  formatRupiahNumber,
  generateNextProposalNumber,
  getProposalStatusLabel,
  getProposalTypeLabel,
  parseBudgetNumberInput,
  PROPOSAL_FONT_OPTIONS,
  PROPOSAL_STATUS_OPTIONS,
  PROPOSAL_TYPE_OPTIONS,
  resolveEffectiveProposalIdentity,
  resolveEffectiveProposalSigner,
} from '../lib/proposalHelpers';
import { ProposalPreview } from './ProposalPreview';
import { ModalShell } from './ModalShell';
import { ProposalIcon } from './MenuIcons';

interface ProposalPageProps {
  settings: SchoolSettings;
  onBack: () => void;
  onNavigateSettings: () => void;
}

type ProposalTab = 'generate' | 'editor' | 'history';
type WorkspaceMode = 'split' | 'edit' | 'preview';
type EditorAccordion = 'meta' | 'style' | 'sections' | 'approval';

export const ProposalPage: React.FC<ProposalPageProps> = ({
  settings,
  onBack,
  onNavigateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<ProposalTab>('generate');
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('split');
  const [editorSection, setEditorSection] = useState<EditorAccordion>('sections');

  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [totalAll, setTotalAll] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | ProposalTypeId>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | ProposalStatusId>('ALL');

  const [draft, setDraft] = useState<ProposalRecord>(() =>
    createEmptyProposalDraft(settings, [])
  );
  const [hasManualEdits, setHasManualEdits] = useState(false);

  const [generatingAi, setGeneratingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingKind, setExportingKind] = useState<'docx' | 'pdf' | null>(null);
  const [showSupplementalForm, setShowSupplementalForm] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProposalRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadArchive = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await listProposals();
      setProposals(res.proposals || []);
      setTotalAll(res.totalAll || 0);
      setDraft((prev) => {
        if (prev.id || hasManualEdits) return prev;
        return {
          ...prev,
          proposalNumber: generateNextProposalNumber(
            res.proposals || [],
            settings.identity.schoolName,
            prev.createdDate
          ),
        };
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat riwayat proposal.'
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [hasManualEdits, settings.identity.schoolName]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  const effectiveIdentity = useMemo(
    () =>
      resolveEffectiveProposalIdentity(
        settings,
        draft.documentData.supplementalIdentity
      ),
    [draft.documentData.supplementalIdentity, settings]
  );

  const effectiveSigner = useMemo(
    () => resolveEffectiveProposalSigner(settings, draft.documentData.approval),
    [draft.documentData.approval, settings]
  );

  const missingDetails = useMemo(
    () =>
      detectMissingProposalIdentity(
        settings,
        draft.documentData.supplementalIdentity,
        draft.documentData.approval
      ),
    [
      draft.documentData.approval,
      draft.documentData.supplementalIdentity,
      settings,
    ]
  );

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return proposals.filter((item) => {
      if (historyTypeFilter !== 'ALL' && item.proposalType !== historyTypeFilter) {
        return false;
      }
      if (historyStatusFilter !== 'ALL' && item.status !== historyStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.proposalNumber.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.recipient.toLowerCase().includes(q) ||
        getProposalTypeLabel(item.proposalType).toLowerCase().includes(q)
      );
    });
  }, [historySearch, historyStatusFilter, historyTypeFilter, proposals]);

  const totalDraftBudget = useMemo(() => {
    const computed = computeDocumentTotalBudget(draft.documentData);
    return computed > 0 ? computed : draft.targetBudget || 0;
  }, [draft.documentData, draft.targetBudget]);

  const updateDraft = useCallback(
    (updater: (prev: ProposalRecord) => ProposalRecord, markEdited = true) => {
      setDraft((prev) => updater(prev));
      if (markEdited) setHasManualEdits(true);
    },
    []
  );

  const handleStartNewDraft = () => {
    const fresh = createEmptyProposalDraft(settings, proposals);
    setDraft(fresh);
    setHasManualEdits(false);
    setErrorMsg(null);
    setSuccessMsg('Formulir proposal baru siap disusun.');
    setActiveTab('generate');
  };

  const runAiGeneration = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!draft.promptInput.title.trim()) {
      setErrorMsg('Isi judul atau jenis kegiatan proposal terlebih dahulu.');
      setActiveTab('generate');
      return;
    }
    if (!draft.promptInput.purpose.trim() && !draft.promptInput.background.trim()) {
      setErrorMsg(
        'Isi minimal Tujuan Proposal atau Latar Belakang agar AI dapat menyusun isi dokumen yang akurat.'
      );
      setActiveTab('generate');
      return;
    }

    setGeneratingAi(true);
    try {
      const generated = await generateProposalWithAi({
        promptInput: draft.promptInput,
        supplementalIdentity: draft.documentData.supplementalIdentity,
        signer: {
          useSettingsSigner: draft.documentData.approval.useSettingsSigner,
          position: effectiveSigner.position,
          name: effectiveSigner.name,
          nip: effectiveSigner.nip,
        },
        proposalNumber: draft.proposalNumber,
        createdDate: draft.createdDate,
      });

      const computedTotal = generated.sections.reduce(
        (sum, sec) => sum + computeBudgetSectionTotal(sec.budgetItems || []),
        0
      );
      const fallbackBudget = parseBudgetNumberInput(draft.promptInput.budgetAmount);

      setDraft((prev) => ({
        ...prev,
        title: generated.normalizedTitle || prev.promptInput.title.trim(),
        proposalType: prev.promptInput.proposalType,
        recipient: prev.promptInput.recipient.trim() || prev.recipient,
        targetBudget: computedTotal > 0 ? computedTotal : fallbackBudget,
        documentData: {
          ...prev.documentData,
          cover: {
            ...prev.documentData.cover,
            mainTitle:
              generated.cover?.mainTitle ||
              generated.normalizedTitle ||
              prev.promptInput.title.trim(),
            subtitle: generated.cover?.subtitle || '',
            recipientLine:
              generated.cover?.recipientLine ||
              prev.promptInput.recipient.trim(),
          },
          sections: generated.sections || [],
          approval: {
            ...prev.documentData.approval,
            introText:
              generated.approvalIntroText || prev.documentData.approval.introText,
          },
          aiWarnings: generated.aiWarnings || [],
        },
      }));

      setHasManualEdits(false);
      setActiveTab('editor');
      setWorkspaceMode('split');
      setEditorSection('sections');
      setSuccessMsg(
        'Draf proposal berhasil disusun oleh AI. Silakan periksa, edit seperlunya, lalu simpan perubahan.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun draf proposal menggunakan AI.'
      );
    } finally {
      setGeneratingAi(false);
      setConfirmRegenOpen(false);
    }
  };

  const handleRequestAiGenerate = () => {
    const hasExistingBody =
      draft.documentData.sections.length > 0 || hasManualEdits;
    if (hasExistingBody) {
      setConfirmRegenOpen(true);
      return;
    }
    void runAiGeneration();
  };

  const handleSaveProposal = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const finalTitle = (draft.title || draft.promptInput.title || '').trim();
    if (!finalTitle) {
      setErrorMsg('Judul proposal wajib diisi sebelum menyimpan.');
      return;
    }

    setSaving(true);
    try {
      const budgetSum =
        computeDocumentTotalBudget(draft.documentData) ||
        parseBudgetNumberInput(draft.promptInput.budgetAmount) ||
        draft.targetBudget ||
        0;

      const payload = {
        proposalNumber: draft.proposalNumber.trim(),
        title: finalTitle,
        proposalType: draft.proposalType,
        status: draft.status,
        createdDate: draft.createdDate,
        recipient: (draft.recipient || draft.promptInput.recipient || '').trim(),
        targetBudget: budgetSum,
        promptInput: {
          ...draft.promptInput,
          proposalType: draft.proposalType,
          title: draft.promptInput.title.trim() || finalTitle,
          recipient:
            draft.promptInput.recipient.trim() || draft.recipient.trim(),
        },
        documentData: draft.documentData,
      };

      const saved = draft.id
        ? await updateProposal(draft.id, payload)
        : await createProposal(payload);

      setDraft(saved);
      setHasManualEdits(false);
      await loadArchive();
      setSuccessMsg(
        `Proposal "${saved.title}" berhasil disimpan dan disinkronkan.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan proposal.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadWord = async (target: ProposalRecord = draft) => {
    setErrorMsg(null);
    setExportingKind('docx');
    try {
      const { downloadProposalDocx } = await import('../lib/proposalDocx');
      await downloadProposalDocx(target, settings);
      setSuccessMsg('Dokumen Word (.docx) berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengekspor proposal ke Word (.docx).'
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadPdf = async (target: ProposalRecord = draft) => {
    setErrorMsg(null);
    setExportingKind('pdf');
    try {
      const { downloadProposalPdf } = await import('../lib/proposalPdf');
      await downloadProposalPdf(target, settings);
      setSuccessMsg('Dokumen PDF berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengekspor proposal ke PDF.'
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleOpenSavedProposal = (item: ProposalRecord) => {
    setDraft(JSON.parse(JSON.stringify(item)) as ProposalRecord);
    setHasManualEdits(false);
    setErrorMsg(null);
    setSuccessMsg(
      `Proposal "${item.title}" dibuka di Editor. Perubahan manual aman dan tidak di-generate ulang.`
    );
    setActiveTab('editor');
    setWorkspaceMode('split');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteProposal(deleteTarget.id);
      if (draft.id === deleteTarget.id) {
        setDraft(
          createEmptyProposalDraft(
            settings,
            proposals.filter((p) => p.id !== deleteTarget.id)
          )
        );
        setHasManualEdits(false);
      }
      setDeleteTarget(null);
      await loadArchive();
      setSuccessMsg('Proposal berhasil dihapus dari arsip dan database.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus proposal.'
      );
    } finally {
      setDeleting(false);
    }
  };

  // Section manipulation helpers
  const moveSection = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    updateDraft((prev) => {
      const next = [...prev.documentData.sections];
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return {
        ...prev,
        documentData: { ...prev.documentData, sections: next },
      };
    });
  };

  const updateSectionAt = (
    index: number,
    updater: (sec: ProposalSection) => ProposalSection
  ) => {
    updateDraft((prev) => {
      const next = prev.documentData.sections.map((sec, idx) =>
        idx === index ? updater(sec) : sec
      );
      return {
        ...prev,
        documentData: { ...prev.documentData, sections: next },
      };
    });
  };

  const addSection = (asBudget: boolean) => {
    const newSec = createBlankSection(
      asBudget
        ? {
            key: 'rab',
            title: 'RENCANA ANGGARAN BIAYA (RAB)',
            isBudgetSection: true,
            paragraphs: [
              'Berikut rincian rencana anggaran biaya yang dibutuhkan untuk pelaksanaan program:',
            ],
            budgetItems: [
              {
                id: createClientUuid(),
                uraian: 'Kebutuhan Utama Kegiatan',
                volume: 1,
                satuan: 'Paket',
                hargaSatuan: 0,
                keterangan: '',
              },
            ],
          }
        : undefined
    );
    updateDraft((prev) => ({
      ...prev,
      documentData: {
        ...prev.documentData,
        sections: [...prev.documentData.sections, newSec],
      },
    }));
  };

  const removeSection = (index: number) => {
    updateDraft((prev) => ({
      ...prev,
      documentData: {
        ...prev.documentData,
        sections: prev.documentData.sections.filter((_, idx) => idx !== index),
      },
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* HEADER BAR */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </button>
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 shrink-0">
                <ProposalIcon className="h-9 w-9" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  Proposal Otomatis AI
                </h1>
                <p className="text-xs text-slate-500">
                  {effectiveIdentity.schoolName || 'Identitas sekolah mengikuti Pengaturan'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('generate')}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition whitespace-nowrap ${
                activeTab === 'generate'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Buat dengan AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition whitespace-nowrap ${
                activeTab === 'editor'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Pencil className="h-4 w-4" />
              Editor & Pratinjau
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition whitespace-nowrap ${
                activeTab === 'history'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Archive className="h-4 w-4" />
              Riwayat ({totalAll})
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* STATUS ALERTS */}
        {errorMsg && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              Tutup
            </button>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Tutup
            </button>
          </div>
        )}

        {/* SETTINGS AUTO-INTEGRATION BANNER */}
        {activeTab !== 'history' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Integrasi Otomatis Data Pengaturan
                  </h2>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      missingDetails.length === 0
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                    }`}
                  >
                    {missingDetails.length === 0
                      ? 'Identitas Lengkap'
                      : `${missingDetails.length} Data Opsional / Belum Terisi`}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Sekolah:{' '}
                  <strong className="text-slate-800">
                    {effectiveIdentity.schoolName || 'Belum diisi'}
                  </strong>{' '}
                  • Kepala Sekolah:{' '}
                  <strong className="text-slate-800">
                    {effectiveSigner.name || 'Belum diisi'}
                  </strong>
                  {effectiveSigner.nip ? ` (NIP. ${effectiveSigner.nip})` : ''} •
                  Aset tersedia:{' '}
                  {[
                    settings.files.logo?.url ? 'Logo' : null,
                    settings.files.logoPemda?.url ? 'Logo Pemda' : null,
                    settings.files.kop?.url ? 'Kop Resmi' : null,
                    settings.files.ttd?.url ? 'TTD Digital' : null,
                    settings.files.stempel?.url ? 'Stempel' : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Belum ada aset gambar'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSupplementalForm((v) => !v)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {showSupplementalForm
                    ? 'Tutup Pelengkap'
                    : 'Lengkapi Khusus Proposal'}
                </button>
                <button
                  type="button"
                  onClick={onNavigateSettings}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
                >
                  <SettingsIcon className="h-3.5 w-3.5" />
                  Pengaturan Utama
                </button>
              </div>
            </div>

            {missingDetails.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    Catatan Kelengkapan (tanpa mengubah data Pengaturan utama):
                  </span>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-amber-800">
                  {missingDetails.slice(0, 6).map((item) => (
                    <li key={item.field}>
                      <strong>{item.label}:</strong> {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showSupplementalForm && (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    NPSN Sekolah (Proposal Ini)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.npsn}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            npsn: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="Contoh: 20222938"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Telepon Sekolah (Proposal Ini)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.phone}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            phone: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="Contoh: (021) 824xxxx"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Email Sekolah (Proposal Ini)
                  </label>
                  <input
                    type="email"
                    value={draft.documentData.supplementalIdentity.email}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            email: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder="Contoh: info@sekolah.sch.id"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Override Nama Sekolah (Opsional)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.schoolName}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            schoolName: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder={settings.identity.schoolName || 'Nama sekolah'}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Override Alamat Sekolah (Opsional)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.address}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            address: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder={settings.identity.address || 'Alamat lengkap sekolah'}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Override Dinas / Yayasan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.department}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            department: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder={settings.identity.department || 'Dinas Pendidikan'}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kota / Kabupaten (Opsional)
                  </label>
                  <input
                    type="text"
                    value={draft.documentData.supplementalIdentity.city}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: {
                          ...prev.documentData,
                          supplementalIdentity: {
                            ...prev.documentData.supplementalIdentity,
                            city: e.target.value,
                          },
                        },
                      }))
                    }
                    placeholder={settings.identity.city || 'Kota/Kabupaten'}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 1: BUAT PROPOSAL DENGAN AI */}
        {/* ================================================================= */}
        {activeTab === 'generate' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Penyusunan Proposal Otomatis dengan AI
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  AI menyusun naskah resmi tata naskah dinas pendidikan Indonesia
                  berdasarkan data input dan identitas Pengaturan tanpa mengarang data.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNewDraft}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
              >
                <FilePlus2 className="h-4 w-4" />
                Reset Draf Baru
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Jenis Proposal
                </label>
                <select
                  value={draft.promptInput.proposalType}
                  onChange={(e) => {
                    const nextType = e.target.value as ProposalTypeId;
                    updateDraft((prev) => ({
                      ...prev,
                      proposalType: nextType,
                      promptInput: {
                        ...prev.promptInput,
                        proposalType: nextType,
                      },
                    }));
                  }}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {PROPOSAL_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {
                    PROPOSAL_TYPE_OPTIONS.find(
                      (o) => o.id === draft.promptInput.proposalType
                    )?.hint
                  }
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Judul Proposal <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.promptInput.title}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      title: e.target.value,
                      promptInput: { ...prev.promptInput, title: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Proposal Pengadaan Meja dan Kursi Kelas V"
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Penerima Proposal / Instansi Tujuan
                </label>
                <input
                  type="text"
                  value={draft.promptInput.recipient}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      recipient: e.target.value,
                      promptInput: {
                        ...prev.promptInput,
                        recipient: e.target.value,
                      },
                    }))
                  }
                  placeholder="Contoh: Kepala Dinas Pendidikan Kota / Komite Sekolah"
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Perkiraan Jumlah Anggaran (Opsional)
                </label>
                <input
                  type="text"
                  value={draft.promptInput.budgetAmount}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      promptInput: {
                        ...prev.promptInput,
                        budgetAmount: e.target.value,
                      },
                    }))
                  }
                  placeholder="Contoh: 15000000 atau kosongkan jika non-anggaran"
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                />
                {parseBudgetNumberInput(draft.promptInput.budgetAmount) > 0 && (
                  <p className="mt-1 text-[11px] font-semibold text-indigo-700 tabular-nums">
                    Terbaca:{' '}
                    {formatRupiahCurrency(
                      parseBudgetNumberInput(draft.promptInput.budgetAmount)
                    )}
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tujuan Proposal <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={draft.promptInput.purpose}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      promptInput: {
                        ...prev.promptInput,
                        purpose: e.target.value,
                      },
                    }))
                  }
                  placeholder="Jelaskan hasil atau sasaran yang ingin dicapai dari proposal ini..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Latar Belakang / Alasan Pengajuan{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={draft.promptInput.background}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      promptInput: {
                        ...prev.promptInput,
                        background: e.target.value,
                      },
                    }))
                  }
                  placeholder="Jelaskan kondisi nyata di sekolah, urgensi kegiatan/kebutuhan, serta manfaatnya bagi siswa/guru..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Keterangan Tambahan (Jadwal, Sasaran, Panitia, atau Rincian Khusus)
                </label>
                <textarea
                  rows={3}
                  value={draft.promptInput.additionalNotes}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      promptInput: {
                        ...prev.promptInput,
                        additionalNotes: e.target.value,
                      },
                    }))
                  }
                  placeholder="Contoh: Dilaksanakan tanggal 17 Agustus 2026 diikuti seluruh siswa kelas I-VI dan dewan guru..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Nomor otomatis:{' '}
                <strong className="font-mono text-slate-800">
                  {draft.proposalNumber}
                </strong>
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (draft.documentData.sections.length === 0) {
                      addSection(false);
                    }
                    setActiveTab('editor');
                    setWorkspaceMode('edit');
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
                >
                  <Pencil className="h-4 w-4" />
                  Edit Manual
                </button>
                <button
                  type="button"
                  disabled={generatingAi}
                  onClick={handleRequestAiGenerate}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {generatingAi ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Menyusun Proposal...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Buat Proposal dengan AI
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 2: EDITOR & PRATINJAU */}
        {/* ================================================================= */}
        {activeTab === 'editor' && (
          <div className="space-y-4">
            {/* ACTION TOOLBAR */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('edit')}
                    className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition whitespace-nowrap ${
                      workspaceMode === 'edit'
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit Proposal
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveProposal}
                    disabled={saving}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                  >
                    {saving ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Perubahan
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceMode((prev) =>
                        prev === 'preview' ? 'split' : 'preview'
                      )
                    }
                    className={`inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition whitespace-nowrap ${
                      workspaceMode === 'preview'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Eye className="h-4 w-4" />
                    Pratinjau Dokumen
                  </button>

                  <button
                    type="button"
                    disabled={generatingAi}
                    onClick={handleRequestAiGenerate}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4" />
                    Buat Ulang dengan AI
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingKind !== null}
                    onClick={() => void handleDownloadWord(draft)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-sm font-semibold text-sky-800 transition hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap"
                  >
                    <FileText className="h-4 w-4" />
                    {exportingKind === 'docx' ? 'Menyiapkan...' : 'Unduh Word'}
                  </button>
                  <button
                    type="button"
                    disabled={exportingKind !== null}
                    onClick={() => void handleDownloadPdf(draft)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap"
                  >
                    <FileText className="h-4 w-4" />
                    {exportingKind === 'pdf' ? 'Menyiapkan...' : 'Unduh PDF'}
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    Mode Tampilan:{' '}
                    <button
                      type="button"
                      onClick={() => setWorkspaceMode('split')}
                      className={`font-semibold ${
                        workspaceMode === 'split'
                          ? 'text-indigo-700 underline'
                          : 'text-slate-600 hover:underline'
                      }`}
                    >
                      Berdampingan
                    </button>
                  </span>
                  <span>
                    Status:{' '}
                    <strong className="text-slate-800">
                      {getProposalStatusLabel(draft.status)}
                    </strong>
                  </span>
                  {totalDraftBudget > 0 && (
                    <span className="tabular-nums">
                      Total RAB:{' '}
                      <strong className="text-slate-900">
                        {formatRupiahCurrency(totalDraftBudget)}
                      </strong>
                    </span>
                  )}
                </div>

                {hasManualEdits && (
                  <span className="font-semibold text-amber-700">
                    Ada perubahan belum disimpan
                  </span>
                )}
              </div>
            </section>

            {/* AI WARNINGS IF ANY */}
            {draft.documentData.aiWarnings.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span>
                      Data Berikut Perlu Dilengkapi Operator (AI tidak mengarang data):
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        documentData: { ...prev.documentData, aiWarnings: [] },
                      }))
                    }
                    className="font-semibold text-amber-800 hover:underline"
                  >
                    Tandai Selesai
                  </button>
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {draft.documentData.aiWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* WORKSPACE SPLIT / FOCUS */}
            <div
              className={`grid gap-5 ${
                workspaceMode === 'split'
                  ? 'grid-cols-1 xl:grid-cols-12'
                  : 'grid-cols-1'
              }`}
            >
              {/* LEFT: INTERACTIVE EDITOR */}
              {workspaceMode !== 'preview' && (
                <div
                  className={
                    workspaceMode === 'split' ? 'space-y-4 xl:col-span-5' : 'space-y-4'
                  }
                >
                  {/* EDITOR SUB-NAV */}
                  <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-2 sm:grid-cols-4">
                    {(
                      [
                        ['meta', 'Identitas & Sampul'],
                        ['style', 'Tata Letak & Kop'],
                        ['sections', `Isi & RAB (${draft.documentData.sections.length})`],
                        ['approval', 'Pengesahan'],
                      ] as Array<[EditorAccordion, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setEditorSection(key)}
                        className={`h-9 rounded-xl px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                          editorSection === key
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* PANEL A: METADATA & SAMPUL */}
                  {editorSection === 'meta' && (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900">
                        Identitas & Halaman Sampul Proposal
                      </h3>

                      <div className="space-y-3">
                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <label className="text-xs font-semibold text-slate-700">
                              Nomor Proposal
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  proposalNumber: generateNextProposalNumber(
                                    proposals,
                                    effectiveIdentity.schoolName,
                                    prev.createdDate
                                  ),
                                }))
                              }
                              className="text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              Nomor Otomatis
                            </button>
                          </div>
                          <input
                            type="text"
                            value={draft.proposalNumber}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                proposalNumber: e.target.value,
                              }))
                            }
                            placeholder="421.2/001/SDN.CU04/XII/2026"
                            className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                          />
                          <p className="mt-1 text-[11px] text-slate-500">
                            Format baku: <span className="font-mono">421.2/001/SDN.CU04/XII/2026</span>
                          </p>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Judul Proposal
                          </label>
                          <input
                            type="text"
                            value={draft.title}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                title: e.target.value,
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Jenis Proposal
                            </label>
                            <select
                              value={draft.proposalType}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  proposalType: e.target.value as ProposalTypeId,
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-indigo-500 focus:outline-none"
                            >
                              {PROPOSAL_TYPE_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Status Dokumen
                            </label>
                            <select
                              value={draft.status}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  status: e.target.value as ProposalStatusId,
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-indigo-500 focus:outline-none"
                            >
                              {PROPOSAL_STATUS_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Tanggal Pembuatan
                            </label>
                            <input
                              type="date"
                              value={draft.createdDate}
                              onChange={(e) => {
                                const nextDate = e.target.value;
                                updateDraft((prev) => ({
                                  ...prev,
                                  createdDate: nextDate,
                                  proposalNumber: prev.id
                                    ? prev.proposalNumber
                                    : syncStandardLetterNumberDate(
                                        prev.proposalNumber,
                                        nextDate,
                                        effectiveIdentity.schoolName
                                      ),
                                }));
                              }}
                              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Penerima Proposal
                            </label>
                            <input
                              type="text"
                              value={draft.recipient}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  recipient: e.target.value,
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-slate-100 pt-3">
                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={draft.documentData.showIdentitySection}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    showIdentitySection: e.target.checked,
                                  },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Tampilkan Tabel Ringkasan Identitas Sekolah
                          </label>

                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={draft.documentData.cover.enabled}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    cover: {
                                      ...prev.documentData.cover,
                                      enabled: e.target.checked,
                                    },
                                  },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Sertakan Halaman Sampul (Cover) Resmi
                          </label>
                        </div>

                        {draft.documentData.cover.enabled && (
                          <div className="space-y-2.5 rounded-xl bg-slate-50 p-3">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Judul Sampul
                              </label>
                              <input
                                type="text"
                                value={draft.documentData.cover.mainTitle}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      cover: {
                                        ...prev.documentData.cover,
                                        mainTitle: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder={draft.title}
                                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Subjudul Sampul
                              </label>
                              <input
                                type="text"
                                value={draft.documentData.cover.subtitle}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      cover: {
                                        ...prev.documentData.cover,
                                        subtitle: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Kota / Tempat Sampul
                                </label>
                                <input
                                  type="text"
                                  value={draft.documentData.cover.placeLine}
                                  onChange={(e) =>
                                    updateDraft((prev) => ({
                                      ...prev,
                                      documentData: {
                                        ...prev.documentData,
                                        cover: {
                                          ...prev.documentData.cover,
                                          placeLine: e.target.value,
                                        },
                                      },
                                    }))
                                  }
                                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Tahun Sampul
                                </label>
                                <input
                                  type="text"
                                  value={draft.documentData.cover.yearLabel}
                                  onChange={(e) =>
                                    updateDraft((prev) => ({
                                      ...prev,
                                      documentData: {
                                        ...prev.documentData,
                                        cover: {
                                          ...prev.documentData.cover,
                                          yearLabel: e.target.value,
                                        },
                                      },
                                    }))
                                  }
                                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* PANEL B: TATA LETAK & KOP */}
                  {editorSection === 'style' && (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900">
                        Pengaturan Tipografi, Margin, & Kop Surat
                      </h3>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Ukuran Kertas
                          </label>
                          <select
                            value={draft.documentData.styleConfig.paperSize}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    paperSize: e.target.value as ProposalPaperSize,
                                  },
                                },
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                          >
                            <option value="A4">A4 (210 x 297 mm)</option>
                            <option value="F4">F4 / Folio (215 x 330 mm)</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Jenis Font
                          </label>
                          <select
                            value={draft.documentData.styleConfig.fontFamily}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    fontFamily: e.target.value as ProposalFontFamily,
                                  },
                                },
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                          >
                            {PROPOSAL_FONT_OPTIONS.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Ukuran Font (pt)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min={9}
                            max={14}
                            value={draft.documentData.styleConfig.fontSizePt}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    fontSizePt: Number(e.target.value) || 11.5,
                                  },
                                },
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Spasi Baris
                          </label>
                          <select
                            value={draft.documentData.styleConfig.lineSpacing}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    lineSpacing: Number(e.target.value) || 1.5,
                                  },
                                },
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                          >
                            <option value={1.15}>1.15</option>
                            <option value={1.3}>1.30</option>
                            <option value={1.5}>1.50 (Standar Dinas)</option>
                            <option value={1.75}>1.75</option>
                            <option value={2}>2.00</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {(
                          [
                            ['marginTopCm', 'Margin Atas (cm)'],
                            ['marginBottomCm', 'Margin Bawah (cm)'],
                            ['marginLeftCm', 'Margin Kiri (cm)'],
                            ['marginRightCm', 'Margin Kanan (cm)'],
                          ] as const
                        ).map(([field, lbl]) => (
                          <div key={field}>
                            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                              {lbl}
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              min={1}
                              max={4}
                              value={draft.documentData.styleConfig[field]}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    styleConfig: {
                                      ...prev.documentData.styleConfig,
                                      [field]: Number(e.target.value) || 2,
                                    },
                                  },
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Format Kop Surat
                        </label>
                        <select
                          value={draft.documentData.styleConfig.kopMode}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              documentData: {
                                ...prev.documentData,
                                styleConfig: {
                                  ...prev.documentData.styleConfig,
                                  kopMode: e.target.value as ProposalKopMode,
                                },
                              },
                            }))
                          }
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="STANDARD_DUAL_LOGO">
                            Kop Resmi 2 Logo (Pemda + Sekolah)
                          </option>
                          <option value="LOGO_KIRI">Kop Resmi 1 Logo Kiri</option>
                          <option value="CUSTOM_KOP_IMAGE">
                            Gunakan Gambar Kop Surat dari Pengaturan
                          </option>
                          <option value="NONE">Tanpa Kop Surat</option>
                        </select>
                      </div>

                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={draft.documentData.styleConfig.showLogoPemda}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    showLogoPemda: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          Tampilkan Logo Pemda / Instansi (Pengaturan)
                        </label>

                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={draft.documentData.styleConfig.showSchoolLogo}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    showSchoolLogo: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          Tampilkan Logo Sekolah (Pengaturan)
                        </label>

                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={
                              draft.documentData.styleConfig.showSignatureAssets
                            }
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  styleConfig: {
                                    ...prev.documentData.styleConfig,
                                    showSignatureAssets: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          Sertakan Tanda Tangan Digital & Stempel Sekolah
                        </label>
                      </div>
                    </div>
                  )}

                  {/* PANEL C: SECTIONS, PARAGRAPHS, TABLES & RAB */}
                  {editorSection === 'sections' && (
                    <div className="space-y-4">
                      {draft.documentData.sections.length === 0 && (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                          Belum ada bagian isi. Klik tombol tambah bagian di bawah
                          atau susun otomatis dari tab Buat dengan AI.
                        </div>
                      )}

                      {draft.documentData.sections.map((sec, sIdx) => {
                        const secTotal = computeBudgetSectionTotal(sec.budgetItems);
                        return (
                          <div
                            key={sec.id}
                            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={sec.enabled}
                                  onChange={(e) =>
                                    updateSectionAt(sIdx, (cur) => ({
                                      ...cur,
                                      enabled: e.target.checked,
                                    }))
                                  }
                                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                                />
                                Bagian {sIdx + 1}
                              </label>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={sIdx === 0}
                                  onClick={() => moveSection(sIdx, -1)}
                                  title="Geser ke atas"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    sIdx === draft.documentData.sections.length - 1
                                  }
                                  onClick={() => moveSection(sIdx, 1)}
                                  title="Geser ke bawah"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeSection(sIdx)}
                                  title="Hapus bagian"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <input
                                type="text"
                                value={sec.title}
                                onChange={(e) =>
                                  updateSectionAt(sIdx, (cur) => ({
                                    ...cur,
                                    title: e.target.value,
                                  }))
                                }
                                placeholder="Judul Bagian (contoh: BAB I PENDAHULUAN)"
                                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                              />
                              <input
                                type="text"
                                value={sec.subtitle}
                                onChange={(e) =>
                                  updateSectionAt(sIdx, (cur) => ({
                                    ...cur,
                                    subtitle: e.target.value,
                                  }))
                                }
                                placeholder="Subjudul opsional"
                                className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs focus:border-indigo-500 focus:outline-none"
                              />
                            </div>

                            {/* PARAGRAPHS */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-600">
                                  Paragraf Uraian
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSectionAt(sIdx, (cur) => ({
                                      ...cur,
                                      paragraphs: [...cur.paragraphs, ''],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Tambah Paragraf
                                </button>
                              </div>

                              {sec.paragraphs.map((para, pIdx) => (
                                <div key={pIdx} className="flex gap-2">
                                  <textarea
                                    rows={3}
                                    value={para}
                                    onChange={(e) =>
                                      updateSectionAt(sIdx, (cur) => ({
                                        ...cur,
                                        paragraphs: cur.paragraphs.map((p, idx) =>
                                          idx === pIdx ? e.target.value : p
                                        ),
                                      }))
                                    }
                                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs leading-relaxed focus:border-indigo-500 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSectionAt(sIdx, (cur) => ({
                                        ...cur,
                                        paragraphs: cur.paragraphs.filter(
                                          (_, idx) => idx !== pIdx
                                        ),
                                      }))
                                    }
                                    title="Hapus paragraf"
                                    className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            {/* CUSTOM TABLES */}
                            <div className="space-y-2 border-t border-slate-100 pt-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-600">
                                  Tabel Pendukung ({sec.tables.length})
                                </span>
                                <div className="flex items-center gap-3">
                                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(sec.isBudgetSection)}
                                      onChange={(e) =>
                                        updateSectionAt(sIdx, (cur) => ({
                                          ...cur,
                                          isBudgetSection: e.target.checked,
                                        }))
                                      }
                                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                                    />
                                    Tabel RAB
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const newTbl: ProposalTable = {
                                        id: createClientUuid(),
                                        title: 'Jadwal / Rincian Pelaksanaan',
                                        columns: ['No', 'Uraian', 'Keterangan'],
                                        rows: [['1', '', '']],
                                      };
                                      updateSectionAt(sIdx, (cur) => ({
                                        ...cur,
                                        tables: [...cur.tables, newTbl],
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                                  >
                                    <Table2 className="h-3.5 w-3.5" />
                                    Tambah Tabel
                                  </button>
                                </div>
                              </div>

                              {sec.tables.map((tbl, tIdx) => (
                                <div
                                  key={tbl.id}
                                  className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                                >
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={tbl.title}
                                      onChange={(e) =>
                                        updateSectionAt(sIdx, (cur) => ({
                                          ...cur,
                                          tables: cur.tables.map((t, idx) =>
                                            idx === tIdx
                                              ? { ...t, title: e.target.value }
                                              : t
                                          ),
                                        }))
                                      }
                                      placeholder="Judul tabel"
                                      className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSectionAt(sIdx, (cur) => ({
                                          ...cur,
                                          tables: cur.tables.filter(
                                            (_, idx) => idx !== tIdx
                                          ),
                                        }))
                                      }
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>

                                  <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-xs">
                                      <thead>
                                        <tr>
                                          {tbl.columns.map((col, cIdx) => (
                                            <th key={cIdx} className="p-1">
                                              <input
                                                type="text"
                                                value={col}
                                                onChange={(e) =>
                                                  updateSectionAt(sIdx, (cur) => ({
                                                    ...cur,
                                                    tables: cur.tables.map(
                                                      (t, idx) =>
                                                        idx === tIdx
                                                          ? {
                                                              ...t,
                                                              columns: t.columns.map(
                                                                (c, ci) =>
                                                                  ci === cIdx
                                                                    ? e.target.value
                                                                    : c
                                                              ),
                                                            }
                                                          : t
                                                    ),
                                                  }))
                                                }
                                                className="h-7 w-full min-w-[80px] rounded border border-slate-300 bg-white px-2 font-semibold"
                                              />
                                            </th>
                                          ))}
                                          <th className="w-7" />
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {tbl.rows.map((row, rIdx) => (
                                          <tr key={rIdx}>
                                            {tbl.columns.map((_, cIdx) => (
                                              <td key={cIdx} className="p-1">
                                                <input
                                                  type="text"
                                                  value={row[cIdx] ?? ''}
                                                  onChange={(e) =>
                                                    updateSectionAt(
                                                      sIdx,
                                                      (cur) => ({
                                                        ...cur,
                                                        tables: cur.tables.map(
                                                          (t, idx) =>
                                                            idx === tIdx
                                                              ? {
                                                                  ...t,
                                                                  rows: t.rows.map(
                                                                    (rw, ri) =>
                                                                      ri === rIdx
                                                                        ? tbl.columns.map(
                                                                            (
                                                                              __,
                                                                              ci
                                                                            ) =>
                                                                              ci ===
                                                                              cIdx
                                                                                ? e
                                                                                    .target
                                                                                    .value
                                                                                : rw[
                                                                                    ci
                                                                                  ] ??
                                                                                  ''
                                                                          )
                                                                        : rw
                                                                  ),
                                                                }
                                                              : t
                                                        ),
                                                      })
                                                    )
                                                  }
                                                  className="h-7 w-full min-w-[80px] rounded border border-slate-200 bg-white px-2"
                                                />
                                              </td>
                                            ))}
                                            <td className="p-1 text-center">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateSectionAt(sIdx, (cur) => ({
                                                    ...cur,
                                                    tables: cur.tables.map(
                                                      (t, idx) =>
                                                        idx === tIdx
                                                          ? {
                                                              ...t,
                                                              rows: t.rows.filter(
                                                                (_, ri) =>
                                                                  ri !== rIdx
                                                              ),
                                                            }
                                                          : t
                                                    ),
                                                  }))
                                                }
                                                className="text-rose-500 hover:text-rose-700"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>

                                  <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-indigo-600">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSectionAt(sIdx, (cur) => ({
                                          ...cur,
                                          tables: cur.tables.map((t, idx) =>
                                            idx === tIdx
                                              ? {
                                                  ...t,
                                                  rows: [
                                                    ...t.rows,
                                                    t.columns.map(() => ''),
                                                  ],
                                                }
                                              : t
                                          ),
                                        }))
                                      }
                                      className="hover:underline"
                                    >
                                      + Tambah Baris
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSectionAt(sIdx, (cur) => ({
                                          ...cur,
                                          tables: cur.tables.map((t, idx) =>
                                            idx === tIdx && t.columns.length < 8
                                              ? {
                                                  ...t,
                                                  columns: [
                                                    ...t.columns,
                                                    `Kolom ${t.columns.length + 1}`,
                                                  ],
                                                  rows: t.rows.map((r) => [
                                                    ...r,
                                                    '',
                                                  ]),
                                                }
                                              : t
                                          ),
                                        }))
                                      }
                                      className="hover:underline"
                                    >
                                      + Tambah Kolom
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* BUDGET ITEMS (RAB) */}
                            {(sec.isBudgetSection || sec.budgetItems.length > 0) && (
                              <div className="space-y-2 border-t border-slate-100 pt-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800 tabular-nums">
                                    Rincian RAB (Total:{' '}
                                    {formatRupiahCurrency(secTotal)})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const newItem: ProposalBudgetItem = {
                                        id: createClientUuid(),
                                        uraian: '',
                                        volume: 1,
                                        satuan: 'Paket',
                                        hargaSatuan: 0,
                                        keterangan: '',
                                      };
                                      updateSectionAt(sIdx, (cur) => ({
                                        ...cur,
                                        isBudgetSection: true,
                                        budgetItems: [
                                          ...cur.budgetItems,
                                          newItem,
                                        ],
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Tambah Item RAB
                                  </button>
                                </div>

                                <div className="space-y-2">
                                  {sec.budgetItems.map((bItem, bIdx) => (
                                    <div
                                      key={bItem.id}
                                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                                    >
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="text"
                                          value={bItem.uraian}
                                          onChange={(e) =>
                                            updateSectionAt(sIdx, (cur) => ({
                                              ...cur,
                                              budgetItems: cur.budgetItems.map(
                                                (bi, idx) =>
                                                  idx === bIdx
                                                    ? { ...bi, uraian: e.target.value }
                                                    : bi
                                              ),
                                            }))
                                          }
                                          placeholder="Nama kebutuhan / barang"
                                          className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateSectionAt(sIdx, (cur) => ({
                                              ...cur,
                                              budgetItems: cur.budgetItems.filter(
                                                (_, idx) => idx !== bIdx
                                              ),
                                            }))
                                          }
                                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>

                                      <div className="grid grid-cols-3 gap-2">
                                        <div>
                                          <label className="mb-0.5 block text-[10px] text-slate-500">
                                            Volume
                                          </label>
                                          <input
                                            type="number"
                                            min={0}
                                            value={bItem.volume}
                                            onChange={(e) =>
                                              updateSectionAt(sIdx, (cur) => ({
                                                ...cur,
                                                budgetItems: cur.budgetItems.map(
                                                  (bi, idx) =>
                                                    idx === bIdx
                                                      ? {
                                                          ...bi,
                                                          volume:
                                                            Number(e.target.value) ||
                                                            0,
                                                        }
                                                      : bi
                                                ),
                                              }))
                                            }
                                            className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 tabular-nums"
                                          />
                                        </div>
                                        <div>
                                          <label className="mb-0.5 block text-[10px] text-slate-500">
                                            Satuan
                                          </label>
                                          <input
                                            type="text"
                                            value={bItem.satuan}
                                            onChange={(e) =>
                                              updateSectionAt(sIdx, (cur) => ({
                                                ...cur,
                                                budgetItems: cur.budgetItems.map(
                                                  (bi, idx) =>
                                                    idx === bIdx
                                                      ? {
                                                          ...bi,
                                                          satuan: e.target.value,
                                                        }
                                                      : bi
                                                ),
                                              }))
                                            }
                                            className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2"
                                          />
                                        </div>
                                        <div>
                                          <label className="mb-0.5 block text-[10px] text-slate-500">
                                            Harga Satuan (Rp)
                                          </label>
                                          <input
                                            type="number"
                                            min={0}
                                            value={bItem.hargaSatuan}
                                            onChange={(e) =>
                                              updateSectionAt(sIdx, (cur) => ({
                                                ...cur,
                                                budgetItems: cur.budgetItems.map(
                                                  (bi, idx) =>
                                                    idx === bIdx
                                                      ? {
                                                          ...bi,
                                                          hargaSatuan:
                                                            Math.max(
                                                              0,
                                                              Math.round(
                                                                Number(e.target.value) ||
                                                                  0
                                                              )
                                                            ),
                                                        }
                                                      : bi
                                                ),
                                              }))
                                            }
                                            className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 tabular-nums"
                                          />
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between gap-2">
                                        <input
                                          type="text"
                                          value={bItem.keterangan}
                                          onChange={(e) =>
                                            updateSectionAt(sIdx, (cur) => ({
                                              ...cur,
                                              budgetItems: cur.budgetItems.map(
                                                (bi, idx) =>
                                                  idx === bIdx
                                                    ? {
                                                        ...bi,
                                                        keterangan: e.target.value,
                                                      }
                                                    : bi
                                              ),
                                            }))
                                          }
                                          placeholder="Keterangan singkat (opsional)"
                                          className="h-7 flex-1 rounded border border-slate-200 bg-white px-2 text-[11px]"
                                        />
                                        <span className="shrink-0 font-bold text-slate-700 tabular-nums">
                                          Rp{' '}
                                          {formatRupiahNumber(
                                            Math.round(
                                              (bItem.volume || 0) *
                                                (bItem.hargaSatuan || 0)
                                            )
                                          )}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => addSection(false)}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 whitespace-nowrap"
                        >
                          <Plus className="h-4 w-4" />
                          Tambah Bagian / Bab
                        </button>
                        <button
                          type="button"
                          onClick={() => addSection(true)}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 whitespace-nowrap"
                        >
                          <Plus className="h-4 w-4" />
                          Tambah Bagian RAB
                        </button>
                      </div>
                    </div>
                  )}

                  {/* PANEL D: PENUTUP & PENGESAHAN */}
                  {editorSection === 'approval' && (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900">
                          Penutup & Lembar Pengesahan
                        </h3>
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={draft.documentData.approval.enabled}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                documentData: {
                                  ...prev.documentData,
                                  approval: {
                                    ...prev.documentData.approval,
                                    enabled: e.target.checked,
                                  },
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          Aktifkan
                        </label>
                      </div>

                      {draft.documentData.approval.enabled && (
                        <div className="space-y-3">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Judul Lembar Pengesahan
                            </label>
                            <input
                              type="text"
                              value={draft.documentData.approval.title}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    approval: {
                                      ...prev.documentData.approval,
                                      title: e.target.value,
                                    },
                                  },
                                }))
                              }
                              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Kalimat Penutup
                            </label>
                            <textarea
                              rows={3}
                              value={draft.documentData.approval.introText}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    approval: {
                                      ...prev.documentData.approval,
                                      introText: e.target.value,
                                    },
                                  },
                                }))
                              }
                              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Tempat Tanda Tangan
                              </label>
                              <input
                                type="text"
                                value={draft.documentData.approval.place}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        place: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder={effectiveIdentity.city || 'Kota'}
                                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Tanggal Tanda Tangan
                              </label>
                              <input
                                type="date"
                                value={draft.documentData.approval.date}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        date: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={draft.documentData.approval.useSettingsSigner}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    approval: {
                                      ...prev.documentData.approval,
                                      useSettingsSigner: e.target.checked,
                                    },
                                  },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Gunakan Kepala Sekolah & NIP dari Pengaturan
                          </label>

                          {!draft.documentData.approval.useSettingsSigner && (
                            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                              <input
                                type="text"
                                value={draft.documentData.approval.signerPosition}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        signerPosition: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="Jabatan Penandatangan"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={draft.documentData.approval.signerName}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        signerName: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="Nama Penandatangan"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={draft.documentData.approval.signerNip}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        signerNip: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="NIP Penandatangan"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                            </div>
                          )}

                          <label className="flex items-center gap-2 border-t border-slate-100 pt-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={draft.documentData.approval.coSignerEnabled}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  documentData: {
                                    ...prev.documentData,
                                    approval: {
                                      ...prev.documentData.approval,
                                      coSignerEnabled: e.target.checked,
                                    },
                                  },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Tambahkan Penandatangan Pendamping (Ketua Panitia / Pelaksana)
                          </label>

                          {draft.documentData.approval.coSignerEnabled && (
                            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                              <input
                                type="text"
                                value={draft.documentData.approval.coSignerPosition}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        coSignerPosition: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="Jabatan (mis. Ketua Panitia)"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={draft.documentData.approval.coSignerName}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        coSignerName: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="Nama Penandatangan Pendamping"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                              <input
                                type="text"
                                value={draft.documentData.approval.coSignerNip}
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    documentData: {
                                      ...prev.documentData,
                                      approval: {
                                        ...prev.documentData.approval,
                                        coSignerNip: e.target.value,
                                      },
                                    },
                                  }))
                                }
                                placeholder="NIP Pendamping (opsional)"
                                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* RIGHT: LIVE DOCUMENT PREVIEW */}
              {workspaceMode !== 'edit' && (
                <div
                  className={
                    workspaceMode === 'split' ? 'xl:col-span-7' : 'w-full'
                  }
                >
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-200/70 p-4 sm:p-6">
                    <ProposalPreview proposal={draft} settings={settings} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: RIWAYAT PROPOSAL */}
        {/* ================================================================= */}
        {activeTab === 'history' && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Riwayat Arsip Proposal Sekolah
                </h2>
                <p className="text-xs text-slate-500">
                  Klik &ldquo;Buka & Edit&rdquo; untuk melanjutkan atau mengunduh ulang
                  dokumen tersimpan tanpa melakukan generate AI ulang.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadArchive()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" />
                  Segarkan
                </button>
                <button
                  type="button"
                  onClick={handleStartNewDraft}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Buat Proposal Baru
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari nomor, judul, atau penerima proposal..."
                  className="h-10 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={historyTypeFilter}
                  onChange={(e) =>
                    setHistoryTypeFilter(e.target.value as 'ALL' | ProposalTypeId)
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ALL">Semua Jenis Proposal</option>
                  {PROPOSAL_TYPE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  value={historyStatusFilter}
                  onChange={(e) =>
                    setHistoryStatusFilter(
                      e.target.value as 'ALL' | ProposalStatusId
                    )
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  {PROPOSAL_STATUS_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loadingHistory ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Memuat arsip proposal...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
                Belum ada arsip proposal yang sesuai filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition hover:bg-white lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-mono font-semibold text-slate-800">
                          {item.proposalNumber}
                        </span>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 ring-1 ring-indigo-200">
                          {getProposalTypeLabel(item.proposalType)}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-semibold ${
                            item.status === 'FINAL' || item.status === 'SIAP_CETAK'
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : item.status === 'DIAJUKAN'
                                ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                          }`}
                        >
                          {getProposalStatusLabel(item.status)}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 tabular-nums">
                        Dibuat: {formatIndonesianDate(item.createdDate)}
                        {item.recipient ? ` • Kepada: ${item.recipient}` : ''}
                        {item.targetBudget > 0
                          ? ` • Anggaran: ${formatRupiahCurrency(item.targetBudget)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenSavedProposal(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Buka & Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadWord(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Unduh Word
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadPdf(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Unduh PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* CONFIRM AI REGENERATE MODAL */}
      <ModalShell
        isOpen={confirmRegenOpen}
        onClose={() => {
          if (!generatingAi) setConfirmRegenOpen(false);
        }}
        title="Buat Ulang Proposal dengan AI?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Draf proposal saat ini sudah memiliki isi atau perubahan manual.
            Menyusun ulang dengan AI akan mengganti isi bagian teks &amp; tabel saat
            ini dengan susunan AI yang baru. Identitas sekolah dan nomor proposal
            tetap dipertahankan.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={generatingAi}
              onClick={() => setConfirmRegenOpen(false)}
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={generatingAi}
              onClick={() => void runAiGeneration()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {generatingAi ? 'Menyusun...' : 'Ya, Buat Ulang'}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* CONFIRM DELETE MODAL */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Hapus Arsip Proposal?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Hapus permanen proposal{' '}
            <strong>{deleteTarget?.title || ''}</strong> (
            {deleteTarget?.proposalNumber || '-'}) dari riwayat arsip dan
            database?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
};
