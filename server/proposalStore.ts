import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ProposalAiPromptInput,
  ProposalApprovalConfig,
  ProposalBudgetItem,
  ProposalCoverConfig,
  ProposalDocumentData,
  ProposalFontFamily,
  ProposalInputPayload,
  ProposalKopMode,
  ProposalPaperSize,
  ProposalRecord,
  ProposalSection,
  ProposalStatusId,
  ProposalStyleConfig,
  ProposalSupplementalIdentity,
  ProposalTable,
  ProposalTypeId,
} from '../src/types/proposal.ts';

export class ProposalStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen = 4000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeProposalNumberKey(num: string): string {
  return num
    .trim()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function sanitizeProposalType(val: unknown): ProposalTypeId {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'KEGIATAN_SEKOLAH' ||
    s === 'BANTUAN_DANA_SARPRAS' ||
    s === 'PERINGATAN_HARI_BESAR' ||
    s === 'PENGADAAN_BARANG' ||
    s === 'KEGIATAN_SISWA' ||
    s === 'PELATIHAN_GURU' ||
    s === 'LAINNYA'
  ) {
    return s;
  }
  return 'KEGIATAN_SEKOLAH';
}

export function sanitizeProposalStatus(val: unknown): ProposalStatusId {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'FINAL' || s === 'SIAP_CETAK' || s === 'DIAJUKAN') {
    return s;
  }
  return 'DRAFT';
}

function sanitizeFontFamily(val: unknown): ProposalFontFamily {
  if (
    val === 'Calibri' ||
    val === 'Georgia' ||
    val === 'Arial'
  ) {
    return val;
  }
  return 'Times New Roman';
}

function sanitizeKopMode(val: unknown): ProposalKopMode {
  if (
    val === 'STANDARD_DUAL_LOGO' ||
    val === 'LOGO_KIRI' ||
    val === 'CUSTOM_KOP_IMAGE' ||
    val === 'NONE'
  ) {
    return val;
  }
  return 'STANDARD_DUAL_LOGO';
}

function sanitizePaperSize(val: unknown): ProposalPaperSize {
  return val === 'F4' ? 'F4' : 'A4';
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeTable(raw: unknown): ProposalTable {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalTable>;
  const columns = Array.isArray(t.columns)
    ? t.columns
        .map((c) => cleanStr(String(c ?? ''), 120))
        .slice(0, 10)
    : ['No', 'Uraian', 'Keterangan'];
  const colCount = Math.max(1, columns.length);
  const rows = Array.isArray(t.rows)
    ? t.rows
        .slice(0, 120)
        .map((r) => {
          const arr = Array.isArray(r) ? r : [];
          return Array.from({ length: colCount }, (_, idx) =>
            cleanStr(String(arr[idx] ?? ''), 500)
          );
        })
    : [];

  return {
    id: cleanStr(t.id, 128) || crypto.randomUUID(),
    title: cleanStr(t.title, 200),
    columns: columns.length > 0 ? columns : ['Kolom 1'],
    rows,
  };
}

function sanitizeBudgetItem(raw: unknown): ProposalBudgetItem {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalBudgetItem>;
  return {
    id: cleanStr(b.id, 128) || crypto.randomUUID(),
    uraian: cleanStr(b.uraian, 300) || 'Komponen Anggaran',
    volume: clampNum(b.volume, 0, 1_000_000, 1),
    satuan: cleanStr(b.satuan, 60) || 'Paket',
    hargaSatuan: Math.round(clampNum(b.hargaSatuan, 0, 100_000_000_000, 0)),
    keterangan: cleanStr(b.keterangan, 240),
  };
}

function sanitizeSection(raw: unknown): ProposalSection {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalSection>;
  const paragraphs = Array.isArray(s.paragraphs)
    ? s.paragraphs
        .map((p) => String(p ?? '').trim().slice(0, 8000))
        .slice(0, 40)
    : [];
  const tables = Array.isArray(s.tables)
    ? s.tables.slice(0, 15).map(sanitizeTable)
    : [];
  const budgetItems = Array.isArray(s.budgetItems)
    ? s.budgetItems.slice(0, 150).map(sanitizeBudgetItem)
    : [];

  return {
    id: cleanStr(s.id, 128) || crypto.randomUUID(),
    key: cleanStr(s.key, 60) || 'custom',
    title: cleanStr(s.title, 200) || 'Bagian Proposal',
    subtitle: cleanStr(s.subtitle, 240),
    enabled: s.enabled !== false,
    isBudgetSection: Boolean(s.isBudgetSection) || budgetItems.length > 0,
    paragraphs,
    tables,
    budgetItems,
  };
}

function sanitizeSupplementalIdentity(
  raw: unknown
): ProposalSupplementalIdentity {
  const id = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalSupplementalIdentity>;
  return {
    schoolName: cleanStr(id.schoolName, 200),
    npsn: cleanStr(id.npsn, 40),
    department: cleanStr(id.department, 200),
    address: cleanStr(id.address, 300),
    city: cleanStr(id.city, 120),
    phone: cleanStr(id.phone, 50),
    email: cleanStr(id.email, 160),
    academicYear: cleanStr(id.academicYear, 40),
  };
}

function sanitizeCover(raw: unknown): ProposalCoverConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalCoverConfig>;
  return {
    enabled: c.enabled !== false,
    mainTitle: cleanStr(c.mainTitle, 240),
    subtitle: cleanStr(c.subtitle, 300),
    recipientLine: cleanStr(c.recipientLine, 240),
    yearLabel: cleanStr(c.yearLabel, 60),
    placeLine: cleanStr(c.placeLine, 160),
  };
}

function sanitizeApproval(raw: unknown): ProposalApprovalConfig {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalApprovalConfig>;
  return {
    enabled: a.enabled !== false,
    title: cleanStr(a.title, 180) || 'LEMBAR PENGESAHAN PROPOSAL',
    introText: cleanStr(a.introText, 2000),
    place: cleanStr(a.place, 120),
    date: cleanStr(a.date, 30),
    useSettingsSigner: a.useSettingsSigner !== false,
    signerPosition: cleanStr(a.signerPosition, 160) || 'Kepala Sekolah',
    signerName: cleanStr(a.signerName, 160),
    signerNip: cleanStr(a.signerNip, 50),
    coSignerEnabled: Boolean(a.coSignerEnabled),
    coSignerPosition: cleanStr(a.coSignerPosition, 160),
    coSignerName: cleanStr(a.coSignerName, 160),
    coSignerNip: cleanStr(a.coSignerNip, 50),
  };
}

function sanitizeStyleConfig(raw: unknown): ProposalStyleConfig {
  const st = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalStyleConfig>;
  return {
    fontFamily: sanitizeFontFamily(st.fontFamily),
    fontSizePt: clampNum(st.fontSizePt, 9, 14, 11.5),
    lineSpacing: clampNum(st.lineSpacing, 1, 2.5, 1.5),
    marginTopCm: clampNum(st.marginTopCm, 1, 4, 2.0),
    marginBottomCm: clampNum(st.marginBottomCm, 1, 4, 2.0),
    marginLeftCm: clampNum(st.marginLeftCm, 1, 4, 2.5),
    marginRightCm: clampNum(st.marginRightCm, 1, 4, 2.0),
    kopMode: sanitizeKopMode(st.kopMode),
    showLogoPemda: st.showLogoPemda !== false,
    showSchoolLogo: st.showSchoolLogo !== false,
    showSignatureAssets: st.showSignatureAssets !== false,
    paperSize: sanitizePaperSize(st.paperSize),
  };
}

function sanitizePromptInput(raw: unknown): ProposalAiPromptInput {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalAiPromptInput>;
  return {
    proposalType: sanitizeProposalType(p.proposalType),
    title: cleanStr(p.title, 240),
    purpose: cleanStr(p.purpose, 2000),
    background: cleanStr(p.background, 4000),
    recipient: cleanStr(p.recipient, 240),
    budgetAmount: cleanStr(p.budgetAmount, 80),
    additionalNotes: cleanStr(p.additionalNotes, 2000),
  };
}

export function sanitizeDocumentData(raw: unknown): ProposalDocumentData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalDocumentData>;
  const sections = Array.isArray(d.sections)
    ? d.sections.slice(0, 40).map(sanitizeSection)
    : [];
  const aiWarnings = Array.isArray(d.aiWarnings)
    ? d.aiWarnings
        .map((w) => cleanStr(String(w ?? ''), 400))
        .filter(Boolean)
        .slice(0, 20)
    : [];

  return {
    supplementalIdentity: sanitizeSupplementalIdentity(d.supplementalIdentity),
    cover: sanitizeCover(d.cover),
    showIdentitySection: d.showIdentitySection !== false,
    sections,
    approval: sanitizeApproval(d.approval),
    styleConfig: sanitizeStyleConfig(d.styleConfig),
    aiWarnings,
  };
}

function computeBudgetTotalFromDoc(doc: ProposalDocumentData): number {
  let total = 0;
  for (const sec of doc.sections) {
    if (!sec.enabled) continue;
    for (const item of sec.budgetItems) {
      total += Math.round(
        Math.max(0, item.volume || 0) * Math.max(0, item.hargaSatuan || 0)
      );
    }
  }
  return total;
}

export function createProposalStore(storageDir: string) {
  const proposalsFile = path.resolve(storageDir, 'proposals.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): ProposalRecord[] {
    ensureDir();
    if (!fs.existsSync(proposalsFile)) return [];
    try {
      const raw = fs.readFileSync(proposalsFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ProposalRecord[]) : [];
    } catch {
      return [];
    }
  }

  function writeAllAtomic(records: ProposalRecord[]): void {
    ensureDir();
    const tempPath = `${proposalsFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempPath, proposalsFile);
  }

  function getAllRaw(): ProposalRecord[] {
    return readAll();
  }

  function listProposals(filters?: {
    type?: string;
    status?: string;
    search?: string;
  }): {
    totalAll: number;
    proposals: ProposalRecord[];
  } {
    const all = readAll();
    const typeFilter = (filters?.type || '').trim().toUpperCase();
    const statusFilter = (filters?.status || '').trim().toUpperCase();
    const search = (filters?.search || '').trim().toLowerCase();

    const filtered = all
      .filter((item) => {
        if (typeFilter && typeFilter !== 'ALL' && item.proposalType !== typeFilter) {
          return false;
        }
        if (statusFilter && statusFilter !== 'ALL' && item.status !== statusFilter) {
          return false;
        }
        if (!search) return true;
        return (
          item.proposalNumber.toLowerCase().includes(search) ||
          item.title.toLowerCase().includes(search) ||
          item.recipient.toLowerCase().includes(search) ||
          (item.promptInput?.purpose || '').toLowerCase().includes(search)
        );
      })
      .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));

    return {
      totalAll: all.length,
      proposals: filtered,
    };
  }

  function getProposalById(id: string): ProposalRecord {
    const all = readAll();
    const found = all.find((item) => item.id === id);
    if (!found) {
      throw new ProposalStoreError(404, 'Arsip proposal tidak ditemukan.');
    }
    return found;
  }

  function validatePayload(
    payload: Partial<ProposalInputPayload>,
    all: ProposalRecord[],
    excludeId?: string
  ) {
    const proposalNumber = cleanStr(payload.proposalNumber, 120);
    const title = cleanStr(payload.title, 240);
    if (!proposalNumber) {
      throw new ProposalStoreError(400, 'Nomor proposal wajib diisi.');
    }
    if (!title) {
      throw new ProposalStoreError(400, 'Judul proposal wajib diisi.');
    }

    const numKey = normalizeProposalNumberKey(proposalNumber);
    const duplicate = all.find(
      (item) =>
        item.id !== excludeId &&
        normalizeProposalNumberKey(item.proposalNumber) === numKey
    );
    if (duplicate) {
      throw new ProposalStoreError(
        409,
        `Nomor proposal "${proposalNumber}" sudah terdaftar pada arsip (${duplicate.title}). Gunakan nomor berbeda agar tidak ganda.`
      );
    }

    const proposalType = sanitizeProposalType(payload.proposalType);
    const status = sanitizeProposalStatus(payload.status);
    const createdDate =
      cleanStr(payload.createdDate, 20) || new Date().toISOString().slice(0, 10);
    const recipient = cleanStr(payload.recipient, 240);
    const promptInput = sanitizePromptInput(payload.promptInput);
    const documentData = sanitizeDocumentData(payload.documentData);

    const computedRab = computeBudgetTotalFromDoc(documentData);
    const explicitBudget = Math.round(
      clampNum(payload.targetBudget, 0, 100_000_000_000, 0)
    );
    const targetBudget = computedRab > 0 ? computedRab : explicitBudget;

    return {
      proposalNumber,
      title,
      proposalType,
      status,
      createdDate,
      recipient,
      targetBudget,
      promptInput,
      documentData,
    };
  }

  function createProposal(
    payload: Partial<ProposalInputPayload>,
    createdByName = 'Operator'
  ): ProposalRecord {
    const all = readAll();
    const cleaned = validatePayload(payload, all);
    const now = new Date().toISOString();

    const record: ProposalRecord = {
      id: crypto.randomUUID(),
      proposalNumber: cleaned.proposalNumber,
      title: cleaned.title,
      proposalType: cleaned.proposalType,
      status: cleaned.status,
      createdDate: cleaned.createdDate,
      recipient: cleaned.recipient,
      targetBudget: cleaned.targetBudget,
      promptInput: cleaned.promptInput,
      documentData: cleaned.documentData,
      createdByName: cleanStr(createdByName, 120) || 'Operator',
      createdAt: now,
      updatedAt: now,
    };

    all.unshift(record);
    writeAllAtomic(all);
    return record;
  }

  function updateProposal(
    id: string,
    payload: Partial<ProposalInputPayload>
  ): ProposalRecord {
    const all = readAll();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new ProposalStoreError(404, 'Arsip proposal tidak ditemukan.');
    }

    const cleaned = validatePayload(payload, all, id);
    const now = new Date().toISOString();
    const prev = all[idx];

    const updated: ProposalRecord = {
      ...prev,
      proposalNumber: cleaned.proposalNumber,
      title: cleaned.title,
      proposalType: cleaned.proposalType,
      status: cleaned.status,
      createdDate: cleaned.createdDate,
      recipient: cleaned.recipient,
      targetBudget: cleaned.targetBudget,
      promptInput: cleaned.promptInput,
      documentData: cleaned.documentData,
      updatedAt: now,
    };

    all[idx] = updated;
    writeAllAtomic(all);
    return updated;
  }

  function deleteProposal(id: string): void {
    const all = readAll();
    const next = all.filter((item) => item.id !== id);
    if (next.length === all.length) {
      throw new ProposalStoreError(404, 'Arsip proposal tidak ditemukan.');
    }
    writeAllAtomic(next);
  }

  function restoreFromCloud(
    incomingProposals: ProposalRecord[]
  ): { restored: number; updated: number } {
    if (!Array.isArray(incomingProposals) || incomingProposals.length === 0) {
      return { restored: 0, updated: 0 };
    }
    const existing = readAll();
    const byId = new Map<string, ProposalRecord>(existing.map((r) => [r.id, r]));
    let restored = 0;
    let updated = 0;

    for (const raw of incomingProposals) {
      if (!raw || typeof raw !== 'object') continue;
      const id = cleanStr(raw.id, 128);
      if (!id) continue;

      const cleanDoc = sanitizeDocumentData(raw.documentData);
      const cleanRec: ProposalRecord = {
        id,
        proposalNumber: cleanStr(raw.proposalNumber, 120) || '-',
        title: cleanStr(raw.title, 240) || 'Proposal Sekolah',
        proposalType: sanitizeProposalType(raw.proposalType),
        status: sanitizeProposalStatus(raw.status),
        createdDate:
          cleanStr(raw.createdDate, 20) || new Date().toISOString().slice(0, 10),
        recipient: cleanStr(raw.recipient, 240),
        targetBudget: Math.round(
          clampNum(raw.targetBudget, 0, 100_000_000_000, 0)
        ),
        promptInput: sanitizePromptInput(raw.promptInput),
        documentData: cleanDoc,
        createdByName: cleanStr(raw.createdByName, 120) || 'Operator',
        createdAt: cleanStr(raw.createdAt, 64) || new Date().toISOString(),
        updatedAt: cleanStr(raw.updatedAt, 64) || new Date().toISOString(),
      };

      const prev = byId.get(id);
      if (!prev) {
        byId.set(id, cleanRec);
        restored += 1;
      } else {
        const prevTs = Date.parse(prev.updatedAt || prev.createdAt) || 0;
        const incTs = Date.parse(cleanRec.updatedAt || cleanRec.createdAt) || 0;
        if (incTs > prevTs) {
          byId.set(id, cleanRec);
          updated += 1;
        }
      }
    }

    if (restored > 0 || updated > 0) {
      writeAllAtomic(Array.from(byId.values()));
    }
    return { restored, updated };
  }

  return {
    getAllRaw,
    listProposals,
    getProposalById,
    createProposal,
    updateProposal,
    deleteProposal,
    restoreFromCloud,
  };
}
