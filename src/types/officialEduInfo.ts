export type OfficialInfoCategory =
  | 'PIP'
  | 'BOS_BOSP'
  | 'ARKAS'
  | 'DAPODIK'
  | 'KURIKULUM'
  | 'GTK_GURU'
  | 'TUNJANGAN_SERTIFIKASI'
  | 'PPPK_ASN'
  | 'PPDB_SPMB'
  | 'KALENDER_PENDIDIKAN'
  | 'REGULASI_JUKNIS'
  | 'SURAT_EDARAN'
  | 'BANTUAN_PENDIDIKAN'
  | 'INFORMASI_SEKOLAH'
  | 'LAINNYA';

export const OFFICIAL_INFO_CATEGORIES: Array<{
  id: OfficialInfoCategory;
  label: string;
}> = [
  { id: 'PIP', label: 'PIP' },
  { id: 'BOS_BOSP', label: 'BOS/BOSP' },
  { id: 'ARKAS', label: 'ARKAS' },
  { id: 'DAPODIK', label: 'Dapodik' },
  { id: 'KURIKULUM', label: 'Kurikulum' },
  { id: 'GTK_GURU', label: 'GTK dan Guru' },
  { id: 'TUNJANGAN_SERTIFIKASI', label: 'Tunjangan dan Sertifikasi' },
  { id: 'PPPK_ASN', label: 'PPPK dan ASN' },
  { id: 'PPDB_SPMB', label: 'PPDB/SPMB' },
  { id: 'KALENDER_PENDIDIKAN', label: 'Kalender Pendidikan' },
  { id: 'REGULASI_JUKNIS', label: 'Regulasi dan Juknis' },
  { id: 'SURAT_EDARAN', label: 'Surat Edaran' },
  { id: 'BANTUAN_PENDIDIKAN', label: 'Bantuan Pendidikan' },
  { id: 'INFORMASI_SEKOLAH', label: 'Informasi Sekolah' },
  { id: 'LAINNYA', label: 'Informasi Pendidikan Lainnya' },
];

export const OFFICIAL_INFO_CATEGORY_LABEL: Record<OfficialInfoCategory, string> =
  OFFICIAL_INFO_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item.label;
      return acc;
    },
    {} as Record<OfficialInfoCategory, string>
  );

export type OfficialInfoStatus =
  | 'BARU'
  | 'DIPERBARUI'
  | 'MASIH_BERLAKU'
  | 'SUDAH_DIGANTI'
  | 'DICABUT'
  | 'BELUM_PASTIKAN';

export const OFFICIAL_INFO_STATUS_META: Record<
  OfficialInfoStatus,
  { label: string; toneClass: string }
> = {
  BARU: {
    label: 'Informasi Baru',
    toneClass: 'text-emerald-700',
  },
  DIPERBARUI: {
    label: 'Pembaruan Informasi',
    toneClass: 'text-[#1D63D8]',
  },
  MASIH_BERLAKU: {
    label: 'Masih Berlaku',
    toneClass: 'text-teal-700',
  },
  SUDAH_DIGANTI: {
    label: 'Sudah Diganti',
    toneClass: 'text-amber-800',
  },
  DICABUT: {
    label: 'Dicabut',
    toneClass: 'text-rose-700',
  },
  BELUM_PASTIKAN: {
    label: 'Belum Dapat Dipastikan Statusnya',
    toneClass: 'text-slate-600',
  },
};

export type OfficialRefreshPhase =
  | 'IDLE'
  | 'CONTACTING_SOURCES'
  | 'SEARCHING_INFO'
  | 'CHECKING_DATES'
  | 'COMPARING_INFO'
  | 'DONE'
  | 'ERROR';

export interface OfficialRefreshProgressState {
  running: boolean;
  phase: OfficialRefreshPhase;
  phaseLabel: string;
  startedAt: string | null;
  finishedAt: string | null;
  checkedCount: number;
  totalSources: number;
  currentSource: string;
  errorMessage: string | null;
}

export interface OfficialSourceCatalogEntry {
  id: string;
  host: string;
  name: string;
  baseUrl: string;
  priority: number;
  focusTopics: string[];
}

export const PRIORITIZED_OFFICIAL_SOURCES: OfficialSourceCatalogEntry[] = [
  {
    id: 'kemendikdasmen',
    host: 'kemendikdasmen.go.id',
    name: 'Kemendikdasmen RI',
    baseUrl: 'https://kemendikdasmen.go.id',
    priority: 1,
    focusTopics: ['Kebijakan Pendidikan', 'Surat Edaran', 'Permendikdasmen'],
  },
  {
    id: 'dapo',
    host: 'dapo.kemendikdasmen.go.id',
    name: 'Portal Dapodik Kemendikdasmen',
    baseUrl: 'https://dapo.kemendikdasmen.go.id',
    priority: 2,
    focusTopics: ['Pemutakhiran Dapodik', 'Sinkronisasi', 'NISN & NPSN'],
  },
  {
    id: 'pip',
    host: 'pip.kemendikdasmen.go.id',
    name: 'Portal SIPINTAR PIP',
    baseUrl: 'https://pip.kemendikdasmen.go.id',
    priority: 3,
    focusTopics: ['Pencairan PIP', 'Aktivasi Rekening', 'SK Nominasi/Pemberian'],
  },
  {
    id: 'jdih-dikdasmen',
    host: 'jdih.kemendikdasmen.go.id',
    name: 'JDIH Kemendikdasmen',
    baseUrl: 'https://jdih.kemendikdasmen.go.id',
    priority: 4,
    focusTopics: ['Permendikdasmen', 'Juknis BOS/BOSP', 'Status Berlaku Regulasi'],
  },
  {
    id: 'bskap',
    host: 'bskap.kemendikdasmen.go.id',
    name: 'BSKAP Kemendikdasmen',
    baseUrl: 'https://bskap.kemendikdasmen.go.id',
    priority: 5,
    focusTopics: ['Kurikulum Merdeka', 'Asesmen Nasional', 'Capaian Pembelajaran'],
  },
  {
    id: 'arkas',
    host: 'pusatinformasi.arkas.kemdikbud.go.id',
    name: 'Pusat Informasi ARKAS',
    baseUrl: 'https://pusatinformasi.arkas.kemdikbud.go.id',
    priority: 6,
    focusTopics: ['Juknis ARKAS', 'BOSP & RKAS', 'Pelaporan Dana BOS'],
  },
  {
    id: 'kemdikbud',
    host: 'kemendikbud.go.id',
    name: 'Portal Kemendikbudristek',
    baseUrl: 'https://kemendikbud.go.id',
    priority: 7,
    focusTopics: ['Berita Resmi', 'Pengumuman', 'GTK & Sertifikasi'],
  },
  {
    id: 'jdih-dikbud',
    host: 'jdih.kemdikbud.go.id',
    name: 'JDIH Kemendikbudristek',
    baseUrl: 'https://jdih.kemdikbud.go.id',
    priority: 8,
    focusTopics: ['Arsip Regulasi Pendidikan', 'Status Pencabutan'],
  },
  {
    id: 'bpk',
    host: 'peraturan.bpk.go.id',
    name: 'JDIH BPK RI',
    baseUrl: 'https://peraturan.bpk.go.id',
    priority: 9,
    focusTopics: ['Status Peraturan Berlaku/Dicabut', 'UU & PP Pendidikan'],
  },
  {
    id: 'setneg',
    host: 'jdih.setneg.go.id',
    name: 'JDIH Kementerian Sekretariat Negara',
    baseUrl: 'https://jdih.setneg.go.id',
    priority: 10,
    focusTopics: ['PP & Perpres', 'ASN & PPPK'],
  },
  {
    id: 'jdih-kemenkeu',
    host: 'jdih.kemenkeu.go.id',
    name: 'JDIH Kementerian Keuangan',
    baseUrl: 'https://jdih.kemenkeu.go.id',
    priority: 11,
    focusTopics: ['PMK Dana BOSP', 'Penyaluran DAK Nonfisik', 'Tunjangan'],
  },
  {
    id: 'kemenkeu',
    host: 'www.kemenkeu.go.id',
    name: 'Kementerian Keuangan RI',
    baseUrl: 'https://www.kemenkeu.go.id',
    priority: 12,
    focusTopics: ['Realisasi Anggaran Pendidikan', 'Penyaluran BOS Daerah'],
  },
  {
    id: 'bps',
    host: 'www.bps.go.id',
    name: 'Badan Pusat Statistik (BPS)',
    baseUrl: 'https://www.bps.go.id',
    priority: 13,
    focusTopics: ['Statistik Pendidikan Nasional'],
  },
  {
    id: 'puslapdik',
    host: 'puslapdik.kemdikbud.go.id',
    name: 'Puslapdik Kemendikbudristek',
    baseUrl: 'https://puslapdik.kemdikbud.go.id',
    priority: 14,
    focusTopics: ['PIP', 'Tunjangan Profesi Guru (TPG)', 'KIP'],
  },
  {
    id: 'bkn',
    host: 'www.bkn.go.id',
    name: 'Badan Kepegawaian Negara (BKN)',
    baseUrl: 'https://www.bkn.go.id',
    priority: 15,
    focusTopics: ['PPPK Guru', 'ASN & Manajemen Kepegawaian'],
  },
  {
    id: 'ban-pdm',
    host: 'ban-pdm.id',
    name: 'BAN-PDM (Akreditasi Sekolah)',
    baseUrl: 'https://ban-pdm.id',
    priority: 16,
    focusTopics: ['Akreditasi Sekolah/Madrasah', 'Instrumen Akreditasi'],
  },
];

export type PipInfoScope = 'NASIONAL' | 'DAERAH' | 'REKENING_INDIVIDU' | 'UMUM';

export interface OfficialInfoHistoryEntry {
  at: string;
  event: 'BARU' | 'DIPERBARUI' | 'STATUS_BERUBAH';
  summary: string;
  previousDate?: string;
  newDate?: string;
}

export interface OfficialEduInfoItem {
  id: string;
  fingerprint: string;
  title: string;
  category: OfficialInfoCategory;
  agency: string;
  regulationNumber: string;
  publishedDate: string;
  updatedDate: string;
  fetchedAt: string;
  lastCheckedAt: string;
  status: OfficialInfoStatus;
  statusReason: string;
  replacedRegulationNumber?: string;
  replacedRegulationTitle?: string;
  replacedByNumber?: string;
  replacedByTitle?: string;
  originalExcerpt: string;
  aiSummary: string;
  comparisonSummary: string;
  officialUrl: string;
  pdfUrl: string;
  sourceDomain: string;
  pipScope?: PipInfoScope;
  bosComponents?: string[];
  bosReportingDeadline?: string;
  isRead: boolean;
  isFavorite: boolean;
  historyLog: OfficialInfoHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface OfficialSourceCheckResult {
  sourceId: string;
  sourceName: string;
  url: string;
  status: 'OK' | 'GAGAL';
  httpStatus: number;
  itemsFound: number;
  checkedAt: string;
  errorMessage?: string;
}

export interface OfficialRefreshRunRecord {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'MANUAL' | 'SCHEDULER';
  triggeredBy: string;
  status: 'BERHASIL' | 'SEBAGIAN' | 'GAGAL';
  checkedSourceCount: number;
  okSourceCount: number;
  failedSourceCount: number;
  newCount: number;
  updatedCount: number;
  unchangedCount: number;
  sourceChecks: OfficialSourceCheckResult[];
  errorSummary: string;
}

export type OfficialSchedulerInterval = 'MANUAL' | '6H' | '12H' | '24H';

export interface OfficialSchedulerConfig {
  interval: OfficialSchedulerInterval;
  enabled: boolean;
  browserNotifyEnabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface OfficialInfoStatePayload {
  items: OfficialEduInfoItem[];
  refreshRuns: OfficialRefreshRunRecord[];
  schedulerConfig: OfficialSchedulerConfig;
  unreadNewCount: number;
  progress: OfficialRefreshProgressState;
}

export interface OfficialInfoHomeSummary {
  unreadNewCount: number;
  latestItems: Array<{
    id: string;
    title: string;
    category: OfficialInfoCategory;
    agency: string;
    publishedDate: string;
    status: OfficialInfoStatus;
  }>;
  lastRunAt: string | null;
  nextRunAt: string | null;
  browserNotifyEnabled: boolean;
}

export interface OfficialSearchCitation {
  title: string;
  category: OfficialInfoCategory;
  agency: string;
  publishedDate: string;
  updatedDate: string;
  regulationNumber: string;
  status: OfficialInfoStatus;
  excerpt: string;
  officialUrl: string;
  pdfUrl: string;
  sourceDomain: string;
}

export interface OfficialInfoSearchAnswer {
  question: string;
  answeredAt: string;
  found: boolean;
  aiSummary: string;
  pipDisambiguationNote?: string;
  citations: OfficialSearchCitation[];
  disclaimer: string;
}

export interface OfficialEduInfoStoreSnapshot {
  items: OfficialEduInfoItem[];
  refreshRuns: OfficialRefreshRunRecord[];
  schedulerConfig: OfficialSchedulerConfig;
  updatedAt: string;
}

export const OFFICIAL_SEARCH_DISCLAIMER =
  'Ringkasan AI disusun hanya berdasarkan kutipan dokumen resmi (.go.id / lembaga berwenang) yang tercantum. Selalu verifikasi naskah lengkap melalui tautan sumber resmi dan aplikasi resmi terkait (SIPINTAR, Dapodik, ARKAS, atau JDIH).';
