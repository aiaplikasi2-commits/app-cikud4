import type {
  ProposalAiPromptInput,
  ProposalCoverConfig,
  ProposalInputPayload,
  ProposalRecord,
  ProposalSection,
  ProposalSupplementalIdentity,
} from '../types/proposal';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import {
  deleteProposalFromCloud,
  syncServerSnapshotIfOperator,
} from './firestoreSync';
import { notifyAppDataUpdated } from './liveSync';

export interface ProposalListResponse {
  totalAll: number;
  proposals: ProposalRecord[];
}

export interface GenerateProposalAiPayload {
  promptInput: ProposalAiPromptInput;
  supplementalIdentity: ProposalSupplementalIdentity;
  signer: {
    useSettingsSigner: boolean;
    position: string;
    name: string;
    nip: string;
  };
  proposalNumber: string;
  createdDate: string;
}

export interface GenerateProposalAiResponse {
  normalizedTitle: string;
  cover: Pick<ProposalCoverConfig, 'mainTitle' | 'subtitle' | 'recipientLine'>;
  sections: ProposalSection[];
  approvalIntroText: string;
  aiWarnings: string[];
}

export async function listProposals(filters?: {
  search?: string;
  type?: string;
  status?: string;
}): Promise<ProposalListResponse> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.type && filters.type !== 'ALL') params.set('type', filters.type);
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  const qs = params.toString();
  const response = await apiFetch(qs ? `/api/proposals?${qs}` : '/api/proposals', {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  return readJsonSafe<ProposalListResponse>(
    response,
    'Gagal memuat daftar arsip proposal.'
  );
}

export async function getProposalDetail(id: string): Promise<ProposalRecord> {
  const response = await apiFetch(`/api/proposals/${encodeURIComponent(id)}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ proposal: ProposalRecord }>(
    response,
    'Gagal memuat detail proposal.'
  );
  return data.proposal;
}

export async function generateProposalWithAi(
  payload: GenerateProposalAiPayload
): Promise<GenerateProposalAiResponse> {
  const response = await apiFetch('/api/proposals/generate', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ generated: GenerateProposalAiResponse }>(
    response,
    'Gagal menyusun draf proposal dengan AI.'
  );
  return data.generated;
}

export async function createProposal(
  payload: ProposalInputPayload
): Promise<ProposalRecord> {
  const response = await apiFetch('/api/proposals', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ proposal: ProposalRecord }>(
    response,
    'Gagal menyimpan proposal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  notifyAppDataUpdated('proposal');
  return data.proposal;
}

export async function updateProposal(
  id: string,
  payload: ProposalInputPayload
): Promise<ProposalRecord> {
  const response = await apiFetch(`/api/proposals/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await readJsonSafe<{ proposal: ProposalRecord }>(
    response,
    'Gagal memperbarui proposal.'
  );
  await syncServerSnapshotIfOperator(buildAuthHeaders());
  notifyAppDataUpdated('proposal');
  return data.proposal;
}

export async function deleteProposal(id: string): Promise<void> {
  const response = await apiFetch(`/api/proposals/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  await readJsonSafe<{ ok: boolean }>(response, 'Gagal menghapus proposal.');
  await deleteProposalFromCloud(id);
  notifyAppDataUpdated('proposal');
}
