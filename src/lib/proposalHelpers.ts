import { EMPTY_SCHOOL_SETTINGS, type SchoolSettings } from '../types/settings';
import type {
  ProposalAiPromptInput,
  ProposalApprovalConfig,
  ProposalBudgetItem,
  ProposalDocumentData,
  ProposalFontFamily,
  ProposalKopMode,
  ProposalRecord,
  ProposalSection,
  ProposalStatusId,
  ProposalStyleConfig,
  ProposalSupplementalIdentity,
  ProposalTypeId,
} from '../types/proposal';

export const PROPOSAL_TYPE_OPTIONS: Array<{
  id: ProposalTypeId;
  label: string;
  hint: string;
}> = [
  {
    id: 'KEGIATAN_SEKOLAH',
    label: 'Proposal Kegiatan Sekolah',
    hint: 'Kegiatan rutin, lomba, pentas seni, LDKS, atau program sekolah',
  },
  {
    id: 'BANTUAN_DANA_SARPRAS',
    label: 'Proposal Bantuan Dana / Sarpras',
    hint: 'Pengajuan dana rehabilitasi ruang, fasilitas belajar, atau bantuan instansi',
  },
  {
    id: 'PENGADAAN_BARANG',
    label: 'Proposal Pengadaan Barang / Alat',
    hint: 'Pengadaan TIK, buku perpustakaan, alat peraga, atau perlengkapan sekolah',
  },
  {
    id: 'PERINGATAN_HARI_BESAR',
    label: 'Proposal Peringatan Hari Besar',
    hint: 'HUT RI, Hardiknas, Maulid Nabi, Isra Mi’raj, Hari Guru Nasional',
  },
  {
    id: 'KEGIATAN_SISWA',
    label: 'Proposal Kegiatan Siswa / Ekstrakurikuler',
    hint: 'Pramuka, O2SN, FLS2N, OSN, pesantren kilat, studi edukatif',
  },
  {
    id: 'PELATIHAN_GURU',
    label: 'Proposal Workshop / Pelatihan Guru',
    hint: 'IHT Kurikulum Merdeka, Kombel, pelatihan asesmen atau literasi digital',
  },
  {
    id: 'LAINNYA',
    label: 'Proposal Administrasi Lainnya',
    hint: 'Kerja sama eksternal, kemitraan komite, atau program khusus sekolah',
  },
];

export const PROPOSAL_STATUS_OPTIONS: Array<{
  id: ProposalStatusId;
  label: string;
}> = [
  { id: 'DRAFT', label: 'Draft' },
  { id: 'FINAL', label: 'Final' },
  { id: 'SIAP_CETAK', label: 'Siap Cetak' },
  { id: 'DIAJUKAN', label: 'Diajukan' },
];

export const PROPOSAL_FONT_OPTIONS: ProposalFontFamily[] = [
  'Times New Roman',
  'Calibri',
  'Georgia',
  'Arial',
];

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

export function createClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `prp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getTodayJakartaIsoDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatIndonesianDate(isoDate: string): string {
  const clean = (isoDate || '').trim();
  if (!clean) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return clean;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  if (monthIdx < 0 || monthIdx > 11) return clean;
  return `${day} ${months[monthIdx]} ${year}`;
}

export function formatRupiahNumber(value: number): string {
  const n = Number.isFinite(value) ? Math.round(value) : 0;
  return new Intl.NumberFormat('id-ID').format(n);
}

export function formatRupiahCurrency(value: number): string {
  return `Rp ${formatRupiahNumber(value)}`;
}

export function parseBudgetNumberInput(raw: string): number {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function buildSchoolAbbrevCode(schoolName: string): string {
  const clean = (schoolName || '').trim().toUpperCase();
  if (!clean) return 'SEKOLAH';
  const normalized = clean
    .replace(/SEKOLAH DASAR NEGERI/g, 'SDN')
    .replace(/SEKOLAH DASAR/g, 'SD')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'SEKOLAH';
  if (tokens.length === 1) return tokens[0].slice(0, 8);
  const first = tokens[0].slice(0, 4);
  const rest = tokens
    .slice(1)
    .map((t) => (/^\d+$/.test(t) ? t.padStart(2, '0') : t[0]))
    .join('');
  return `${first}.${rest}`.slice(0, 14);
}

export function generateNextProposalNumber(
  existingRecords: ProposalRecord[],
  schoolName: string,
  isoDate: string
): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec((isoDate || '').trim());
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const monthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : now.getMonth();
  const roman = ROMAN_MONTHS[monthIdx] || 'I';
  const schoolCode = buildSchoolAbbrevCode(schoolName);

  const usedNumbers = new Set(
    existingRecords.map((r) => (r.proposalNumber || '').trim().toLowerCase())
  );

  let maxSeq = existingRecords.length;
  for (const r of existingRecords) {
    const seqMatch = /\/(\d{1,4})\//.exec(r.proposalNumber || '');
    if (seqMatch) {
      const parsed = Number.parseInt(seqMatch[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  let seq = maxSeq + 1;
  while (seq < 10000) {
    const padded = String(seq).padStart(3, '0');
    const candidate = `421.2/${padded}/PRP-${schoolCode}/${roman}/${year}`;
    if (!usedNumbers.has(candidate.toLowerCase())) {
      return candidate;
    }
    seq += 1;
  }
  return `421.2/${Date.now().toString().slice(-4)}/PRP/${roman}/${year}`;
}

export function extractBaseIdentityFromSettings(
  settings: SchoolSettings
): ProposalSupplementalIdentity {
  return {
    schoolName: (settings.identity.schoolName || '').trim(),
    npsn: '',
    department: (settings.identity.department || '').trim(),
    address: (settings.identity.address || '').trim(),
    city: (settings.identity.city || '').trim(),
    phone: '',
    email: '',
    academicYear: (settings.identity.academicYear || '').trim(),
  };
}

export interface MissingSettingsDetail {
  field: string;
  label: string;
  source: 'PENGATURAN' | 'PELENGKAP_PROPOSAL';
  message: string;
}

export function detectMissingProposalIdentity(
  settings: SchoolSettings,
  supplemental: ProposalSupplementalIdentity,
  approval: ProposalApprovalConfig
): MissingSettingsDetail[] {
  const missing: MissingSettingsDetail[] = [];

  const effSchool = (supplemental.schoolName || settings.identity.schoolName || '').trim();
  const effAddress = (supplemental.address || settings.identity.address || '').trim();
  const effNpsn = (supplemental.npsn || '').trim();
  const effPhone = (supplemental.phone || '').trim();
  const effEmail = (supplemental.email || '').trim();

  const effSignerName = approval.useSettingsSigner
    ? (settings.principal.name || '').trim()
    : (approval.signerName || '').trim();
  const effSignerNip = approval.useSettingsSigner
    ? (settings.principal.nip || '').trim()
    : (approval.signerNip || '').trim();
  const effSignerPos = approval.useSettingsSigner
    ? (settings.principal.position || '').trim()
    : (approval.signerPosition || '').trim();

  if (!effSchool) {
    missing.push({
      field: 'schoolName',
      label: 'Nama Sekolah',
      source: 'PENGATURAN',
      message: 'Nama sekolah belum diisi di menu Pengaturan.',
    });
  }
  if (!effNpsn) {
    missing.push({
      field: 'npsn',
      label: 'NPSN',
      source: 'PELENGKAP_PROPOSAL',
      message: 'NPSN belum tersedia di Pengaturan. Lengkapi di kolom khusus proposal ini jika diperlukan.',
    });
  }
  if (!effAddress) {
    missing.push({
      field: 'address',
      label: 'Alamat Sekolah',
      source: 'PENGATURAN',
      message: 'Alamat sekolah belum diisi di Pengaturan.',
    });
  }
  if (!effPhone) {
    missing.push({
      field: 'phone',
      label: 'Nomor Telepon Sekolah',
      source: 'PELENGKAP_PROPOSAL',
      message: 'Nomor telepon sekolah belum tersedia di Pengaturan.',
    });
  }
  if (!effEmail) {
    missing.push({
      field: 'email',
      label: 'Email Sekolah',
      source: 'PELENGKAP_PROPOSAL',
      message: 'Email sekolah belum tersedia di Pengaturan.',
    });
  }
  if (!effSignerName) {
    missing.push({
      field: 'signerName',
      label: 'Nama Kepala Sekolah / Penandatangan',
      source: 'PENGATURAN',
      message: 'Nama Kepala Sekolah belum diisi di Pengaturan.',
    });
  }
  if (!effSignerNip) {
    missing.push({
      field: 'signerNip',
      label: 'NIP Kepala Sekolah',
      source: 'PENGATURAN',
      message: 'NIP Kepala Sekolah belum diisi di Pengaturan.',
    });
  }
  if (!effSignerPos) {
    missing.push({
      field: 'signerPosition',
      label: 'Jabatan Penandatangan',
      source: 'PENGATURAN',
      message: 'Jabatan penandatangan belum diisi di Pengaturan.',
    });
  }
  if (!settings.files.logo?.url && !settings.files.kop?.url) {
    missing.push({
      field: 'logo',
      label: 'Logo / Kop Surat Sekolah',
      source: 'PENGATURAN',
      message: 'Logo atau gambar Kop Surat belum diunggah di menu Pengaturan.',
    });
  }
  if (!settings.files.ttd?.url) {
    missing.push({
      field: 'ttd',
      label: 'Tanda Tangan Digital',
      source: 'PENGATURAN',
      message: 'Tanda tangan digital Kepala Sekolah belum diunggah di Pengaturan (opsional jika cetak basah).',
    });
  }
  if (!settings.files.stempel?.url) {
    missing.push({
      field: 'stempel',
      label: 'Stempel Sekolah',
      source: 'PENGATURAN',
      message: 'Stempel sekolah belum diunggah di Pengaturan (opsional jika cap basah).',
    });
  }

  return missing;
}

export function resolveEffectiveProposalIdentity(
  settings: SchoolSettings,
  supplemental: ProposalSupplementalIdentity
): ProposalSupplementalIdentity {
  return {
    schoolName: (supplemental.schoolName || settings.identity.schoolName || '').trim(),
    npsn: (supplemental.npsn || '').trim(),
    department: (supplemental.department || settings.identity.department || '').trim(),
    address: (supplemental.address || settings.identity.address || '').trim(),
    city: (supplemental.city || settings.identity.city || '').trim(),
    phone: (supplemental.phone || '').trim(),
    email: (supplemental.email || '').trim(),
    academicYear: (supplemental.academicYear || settings.identity.academicYear || '').trim(),
  };
}

export function resolveEffectiveProposalSigner(
  settings: SchoolSettings,
  approval: ProposalApprovalConfig
): { position: string; name: string; nip: string } {
  if (approval.useSettingsSigner) {
    return {
      position: (settings.principal.position || '').trim() || 'Kepala Sekolah',
      name: (settings.principal.name || '').trim(),
      nip: (settings.principal.nip || '').trim(),
    };
  }
  return {
    position: (approval.signerPosition || '').trim() || 'Kepala Sekolah',
    name: (approval.signerName || '').trim(),
    nip: (approval.signerNip || '').trim(),
  };
}

export function computeBudgetSectionTotal(items: ProposalBudgetItem[]): number {
  return items.reduce((sum, item) => {
    const vol = Number.isFinite(item.volume) ? Math.max(0, item.volume) : 0;
    const price = Number.isFinite(item.hargaSatuan)
      ? Math.max(0, item.hargaSatuan)
      : 0;
    return sum + Math.round(vol * price);
  }, 0);
}

export function computeDocumentTotalBudget(doc: ProposalDocumentData): number {
  let total = 0;
  for (const sec of doc.sections) {
    if (!sec.enabled) continue;
    if (Array.isArray(sec.budgetItems) && sec.budgetItems.length > 0) {
      total += computeBudgetSectionTotal(sec.budgetItems);
    }
  }
  return total;
}

export function createDefaultStyleConfig(
  settings: SchoolSettings
): ProposalStyleConfig {
  const defaultKopMode: ProposalKopMode = settings.files.kop?.url
    ? 'CUSTOM_KOP_IMAGE'
    : 'STANDARD_DUAL_LOGO';
  return {
    fontFamily: 'Times New Roman',
    fontSizePt: 11.5,
    lineSpacing: 1.5,
    marginTopCm: 2.0,
    marginBottomCm: 2.0,
    marginLeftCm: 2.5,
    marginRightCm: 2.0,
    kopMode: defaultKopMode,
    showLogoPemda: Boolean(settings.files.logoPemda?.url),
    showSchoolLogo: Boolean(settings.files.logo?.url),
    showSignatureAssets: Boolean(
      settings.files.ttd?.url || settings.files.stempel?.url
    ),
    paperSize: 'A4',
  };
}

export function createDefaultApprovalConfig(
  settings: SchoolSettings,
  isoDate: string
): ProposalApprovalConfig {
  return {
    enabled: true,
    title: 'LEMBAR PENGESAHAN PROPOSAL',
    introText:
      'Demikian proposal ini disusun sebagai bahan pertimbangan dan pedoman pelaksanaan kegiatan. Atas perhatian, dukungan, dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.',
    place: (settings.identity.city || '').trim() || '',
    date: isoDate,
    useSettingsSigner: true,
    signerPosition: (settings.principal.position || '').trim() || 'Kepala Sekolah',
    signerName: (settings.principal.name || '').trim(),
    signerNip: (settings.principal.nip || '').trim(),
    coSignerEnabled: false,
    coSignerPosition: 'Ketua Panitia / Pelaksana',
    coSignerName: '',
    coSignerNip: '',
  };
}

export function createEmptyPromptInput(): ProposalAiPromptInput {
  return {
    proposalType: 'KEGIATAN_SEKOLAH',
    title: '',
    purpose: '',
    background: '',
    recipient: '',
    budgetAmount: '',
    additionalNotes: '',
  };
}

export function createBlankSection(
  partial?: Partial<ProposalSection>
): ProposalSection {
  return {
    id: partial?.id || createClientUuid(),
    key: partial?.key || 'custom',
    title: partial?.title || 'Bagian Baru',
    subtitle: partial?.subtitle || '',
    enabled: partial?.enabled !== false,
    isBudgetSection: Boolean(partial?.isBudgetSection),
    paragraphs:
      Array.isArray(partial?.paragraphs) && partial.paragraphs.length > 0
        ? partial.paragraphs
        : ['Tuliskan uraian isi bagian ini secara resmi dan jelas.'],
    tables: Array.isArray(partial?.tables) ? partial.tables : [],
    budgetItems: Array.isArray(partial?.budgetItems) ? partial.budgetItems : [],
  };
}

export function createEmptyProposalDraft(
  settings: SchoolSettings = EMPTY_SCHOOL_SETTINGS,
  existingRecords: ProposalRecord[] = []
): ProposalRecord {
  const today = getTodayJakartaIsoDate();
  const baseIdentity = extractBaseIdentityFromSettings(settings);
  const approval = createDefaultApprovalConfig(settings, today);
  const styleConfig = createDefaultStyleConfig(settings);
  const number = generateNextProposalNumber(
    existingRecords,
    baseIdentity.schoolName,
    today
  );

  return {
    id: '',
    proposalNumber: number,
    title: '',
    proposalType: 'KEGIATAN_SEKOLAH',
    status: 'DRAFT',
    createdDate: today,
    recipient: '',
    targetBudget: 0,
    promptInput: createEmptyPromptInput(),
    documentData: {
      supplementalIdentity: baseIdentity,
      cover: {
        enabled: true,
        mainTitle: '',
        subtitle: '',
        recipientLine: '',
        yearLabel: baseIdentity.academicYear || String(new Date().getFullYear()),
        placeLine: baseIdentity.city || '',
      },
      showIdentitySection: true,
      sections: [],
      approval,
      styleConfig,
      aiWarnings: [],
    },
    createdByName: settings.operator.name || 'Operator',
    createdAt: '',
    updatedAt: '',
  };
}

export function getProposalTypeLabel(type: ProposalTypeId): string {
  return (
    PROPOSAL_TYPE_OPTIONS.find((item) => item.id === type)?.label ||
    'Proposal Sekolah'
  );
}

export function getProposalStatusLabel(status: ProposalStatusId): string {
  return (
    PROPOSAL_STATUS_OPTIONS.find((item) => item.id === status)?.label || 'Draft'
  );
}
