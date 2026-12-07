export type ProposalTypeId =
  | 'KEGIATAN_SEKOLAH'
  | 'BANTUAN_DANA_SARPRAS'
  | 'PERINGATAN_HARI_BESAR'
  | 'PENGADAAN_BARANG'
  | 'KEGIATAN_SISWA'
  | 'PELATIHAN_GURU'
  | 'LAINNYA';

export type ProposalStatusId =
  | 'DRAFT'
  | 'FINAL'
  | 'SIAP_CETAK'
  | 'DIAJUKAN';

export type ProposalFontFamily =
  | 'Times New Roman'
  | 'Calibri'
  | 'Georgia'
  | 'Arial';

export type ProposalKopMode =
  | 'STANDARD_DUAL_LOGO'
  | 'LOGO_KIRI'
  | 'CUSTOM_KOP_IMAGE'
  | 'NONE';

export type ProposalPaperSize = 'A4' | 'F4';

export interface ProposalTable {
  id: string;
  title: string;
  columns: string[];
  rows: string[][];
}

export interface ProposalBudgetItem {
  id: string;
  uraian: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  keterangan: string;
}

export interface ProposalSection {
  id: string;
  key: string;
  title: string;
  subtitle: string;
  enabled: boolean;
  isBudgetSection?: boolean;
  paragraphs: string[];
  tables: ProposalTable[];
  budgetItems: ProposalBudgetItem[];
}

export interface ProposalSupplementalIdentity {
  schoolName: string;
  npsn: string;
  department: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  academicYear: string;
}

export interface ProposalCoverConfig {
  enabled: boolean;
  mainTitle: string;
  subtitle: string;
  recipientLine: string;
  yearLabel: string;
  placeLine: string;
}

export interface ProposalApprovalConfig {
  enabled: boolean;
  title: string;
  introText: string;
  place: string;
  date: string;
  useSettingsSigner: boolean;
  signerPosition: string;
  signerName: string;
  signerNip: string;
  coSignerEnabled: boolean;
  coSignerPosition: string;
  coSignerName: string;
  coSignerNip: string;
}

export interface ProposalStyleConfig {
  fontFamily: ProposalFontFamily;
  fontSizePt: number;
  lineSpacing: number;
  marginTopCm: number;
  marginBottomCm: number;
  marginLeftCm: number;
  marginRightCm: number;
  kopMode: ProposalKopMode;
  showLogoPemda: boolean;
  showSchoolLogo: boolean;
  showSignatureAssets: boolean;
  paperSize: ProposalPaperSize;
}

export interface ProposalAiPromptInput {
  proposalType: ProposalTypeId;
  title: string;
  purpose: string;
  background: string;
  recipient: string;
  budgetAmount: string;
  additionalNotes: string;
}

export interface ProposalDocumentData {
  supplementalIdentity: ProposalSupplementalIdentity;
  cover: ProposalCoverConfig;
  showIdentitySection: boolean;
  sections: ProposalSection[];
  approval: ProposalApprovalConfig;
  styleConfig: ProposalStyleConfig;
  aiWarnings: string[];
}

export interface ProposalRecord {
  id: string;
  proposalNumber: string;
  title: string;
  proposalType: ProposalTypeId;
  status: ProposalStatusId;
  createdDate: string;
  recipient: string;
  targetBudget: number;
  promptInput: ProposalAiPromptInput;
  documentData: ProposalDocumentData;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalInputPayload {
  proposalNumber: string;
  title: string;
  proposalType: ProposalTypeId;
  status: ProposalStatusId;
  createdDate: string;
  recipient: string;
  targetBudget: number;
  promptInput: ProposalAiPromptInput;
  documentData: ProposalDocumentData;
}
