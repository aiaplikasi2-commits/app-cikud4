import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GraduationCap,
  KeyRound,
  Landmark,
  Link2,
  Mail,
  Megaphone,
  NotebookPen,
  Plane,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Settings2,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import type { SchoolDashboardSummary } from '../types/dashboardInfo';
import type { AppMenuId, MenuCategoryId } from '../types/rolePermissions';
import {
  PengaturanIcon,
  SuratIcon,
  SiswaIcon,
  GuruIcon,
  TendikIcon,
  AbsenSiswaIcon,
  ManajemenAkunIcon,
  AgendaHarianIcon,
  LaporanIcon,
  SarprasIcon,
  PiketArsipIcon,
  SppdIcon,
  MutasiSiswaIcon,
  PengumumanIcon,
  LinkTerkaitIcon,
  NipdValidasiIcon,
  TanpaNipdIcon,
  ProposalIcon,
  NotulenIcon,
  PpdbIcon,
  RekapAbsensiIcon,
  PrestasiIcon,
  AlumniIcon,
  PembagianTugasIcon,
  PerangkatAjarIcon,
  JadwalPelajaranIcon,
  AbsensiEkskulIcon,
  KalenderPendidikanIcon,
  HakAksesIcon,
  TarikDapodikIcon,
  JurnalMengajarIcon,
  PenilaianHarianIcon,
  PortofolioGuruIcon,
  InfoPendidikanIcon,
  MenuUnduhIcon,
  ImportNilaiRaporIcon,
} from './MenuIcons';

export interface MenuItem {
  id: AppMenuId;
  category: MenuCategoryId;
  title: string;
  description: string;
  cardClass: string;
  titleClass: string;
  descClass: string;
  accentColor: string;
  icon: React.ReactNode;
}

export interface MenuCategoryMeta {
  id: MenuCategoryId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  hoverBorder: string;
  iconHoverBg: string;
}

export const MENU_CATEGORIES: MenuCategoryMeta[] = [
  {
    id: 'KESISWAAN',
    label: '1. Kesiswaan',
    shortLabel: 'Kesiswaan',
    subtitle: 'Peserta didik, PPDB/SPMB, presensi, mutasi, NIPD, prestasi & alumni',
    accentBg: 'bg-[#EBF4F0]',
    accentText: 'text-[#176B50]',
    accentBorder: 'border-[#D3E6DD]',
    hoverBorder: 'hover:border-[#176B50]/45',
    iconHoverBg: 'group-hover:bg-[#176B50] group-hover:text-white group-hover:border-[#176B50]',
  },
  {
    id: 'GURU_PEMBELAJARAN',
    label: '2. Pendidik & Akademik',
    shortLabel: 'Pendidik & Akademik',
    subtitle: 'PTK, pembagian tugas, perangkat ajar, jadwal, leger nilai, ekstrakurikuler & agenda',
    accentBg: 'bg-[#EEF3F8]',
    accentText: 'text-[#24476B]',
    accentBorder: 'border-[#D4E0EC]',
    hoverBorder: 'hover:border-[#24476B]/45',
    iconHoverBg: 'group-hover:bg-[#24476B] group-hover:text-white group-hover:border-[#24476B]',
  },
  {
    id: 'TATA_USAHA_PERSURATAN',
    label: '3. Tata Usaha & Persuratan',
    shortLabel: 'Tata Usaha & Surat',
    subtitle: 'Persuratan dinas, SPPD, proposal, notulen rapat, sarpras & layanan umum',
    accentBg: 'bg-[#FBF6EB]',
    accentText: 'text-[#9A6F1E]',
    accentBorder: 'border-[#EFE1C0]',
    hoverBorder: 'hover:border-[#D6A84F]/70',
    iconHoverBg: 'group-hover:bg-[#D6A84F] group-hover:text-white group-hover:border-[#D6A84F]',
  },
  {
    id: 'PENGATURAN_INFORMASI',
    label: '4. Pengaturan & Informasi',
    shortLabel: 'Pengaturan & Info',
    subtitle: 'Identitas sekolah, kalender, pusat unduhan, akun, hak akses & pelaporan',
    accentBg: 'bg-[#EFF3F3]',
    accentText: 'text-[#2D4F4B]',
    accentBorder: 'border-[#D6E0DF]',
    hoverBorder: 'hover:border-[#176B50]/40',
    iconHoverBg: 'group-hover:bg-[#176B50] group-hover:text-white group-hover:border-[#176B50]',
  },
];

const CATEGORY_META_MAP: Record<MenuCategoryId, MenuCategoryMeta> = MENU_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MenuCategoryId, MenuCategoryMeta>
);

export function getMenuCategoryMeta(category: MenuCategoryId): MenuCategoryMeta {
  return CATEGORY_META_MAP[category] ?? MENU_CATEGORIES[0];
}

export function renderMenuLineIcon(
  id: AppMenuId,
  className = 'w-5 h-5'
): React.ReactNode {
  const props = { className, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (id) {
    // 1. Kesiswaan
    case 'siswa':
      return <Users {...props} />;
    case 'ppdb-spmb':
      return <UserPlus {...props} />;
    case 'absen-siswa':
      return <ClipboardCheck {...props} />;
    case 'rekap-absensi':
      return <CalendarCheck2 {...props} />;
    case 'mutasi-siswa':
      return <ArrowLeftRight {...props} />;
    case 'nipd-validasi':
      return <ShieldCheck {...props} />;
    case 'tanpa-nipd':
      return <UserX {...props} />;
    case 'prestasi-pembinaan':
      return <Trophy {...props} />;
    case 'alumni-kelulusan':
      return <GraduationCap {...props} />;

    // 2. Pendidik & Akademik
    case 'guru':
      return <UserCheck {...props} />;
    case 'tendik':
      return <Users {...props} />;
    case 'pembagian-tugas':
      return <ClipboardList {...props} />;
    case 'perangkat-pembelajaran':
      return <BookOpen {...props} />;
    case 'jurnal-mengajar':
      return <NotebookPen {...props} />;
    case 'jadwal-pelajaran':
      return <CalendarClock {...props} />;
    case 'penilaian-harian':
      return <FileCheck2 {...props} />;
    case 'import-nilai-rapor':
      return <FileSpreadsheet {...props} />;
    case 'absensi-ekskul':
      return <Award {...props} />;
    case 'agenda-harian':
      return <Calendar {...props} />;
    case 'portofolio-guru':
      return <FolderKanban {...props} />;

    // 3. Tata Usaha & Persuratan
    case 'surat':
      return <Mail {...props} />;
    case 'sppd':
      return <Plane {...props} />;
    case 'proposal':
      return <FileText {...props} />;
    case 'notulen-rapat':
      return <ScrollText {...props} />;
    case 'sarpras':
      return <Building2 {...props} />;
    case 'layanan-arsip':
      return <Archive {...props} />;

    // 4. Pengaturan & Informasi
    case 'menu-unduh':
      return <Download {...props} />;
    case 'pengaturan':
      return <Settings {...props} />;
    case 'tarik-dapodik':
      return <RefreshCw {...props} />;
    case 'kalender-pendidikan':
      return <Calendar {...props} />;
    case 'pengumuman':
      return <Megaphone {...props} />;
    case 'link-terkait':
      return <Link2 {...props} />;
    case 'info-pendidikan-resmi':
      return <Landmark {...props} />;
    case 'manajemen-akun-guru':
      return <UserCog {...props} />;
    case 'hak-akses':
      return <KeyRound {...props} />;
    case 'laporan':
      return <BarChart3 {...props} />;
    default:
      return <BookMarked {...props} />;
  }
}

const UNIFORM_CARD_CLASS =
  'bg-white border-[#E5EAE7] shadow-[0_1px_2px_rgba(38,50,56,0.03)] hover:shadow-[0_6px_18px_-4px_rgba(38,50,56,0.08)]';
const UNIFORM_TITLE_CLASS = 'text-[#263238]';
const UNIFORM_DESC_CLASS = 'text-[#718096]';

export const ALL_MENU_ITEMS: MenuItem[] = [
  // =========================================================================
  // 1. KESISWAAN
  // =========================================================================
  {
    id: 'siswa',
    category: 'KESISWAAN',
    title: 'Data Induk Siswa',
    description: 'Biodata & Arsip Siswa',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <SiswaIcon className="w-12 h-12" />,
  },
  {
    id: 'ppdb-spmb',
    category: 'KESISWAAN',
    title: 'PPDB / SPMB',
    description: 'Penerimaan Peserta Didik',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <PpdbIcon className="w-12 h-12" />,
  },
  {
    id: 'absen-siswa',
    category: 'KESISWAAN',
    title: 'Presensi Siswa',
    description: 'Daftar Hadir Harian',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <AbsenSiswaIcon className="w-12 h-12" />,
  },
  {
    id: 'rekap-absensi',
    category: 'KESISWAAN',
    title: 'Rekapitulasi Presensi',
    description: 'Bulanan, Semester & Tahunan',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <RekapAbsensiIcon className="w-12 h-12" />,
  },
  {
    id: 'mutasi-siswa',
    category: 'KESISWAAN',
    title: 'Mutasi Siswa',
    description: 'Perpindahan Masuk & Keluar',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <MutasiSiswaIcon className="w-12 h-12" />,
  },
  {
    id: 'nipd-validasi',
    category: 'KESISWAAN',
    title: 'Validasi NIPD',
    description: 'Penomoran & Audit Ganda',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <NipdValidasiIcon className="w-12 h-12" />,
  },
  {
    id: 'tanpa-nipd',
    category: 'KESISWAAN',
    title: 'Siswa Tanpa NIPD',
    description: 'Penertiban & Lengkapi Nomor',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <TanpaNipdIcon className="w-12 h-12" />,
  },
  {
    id: 'prestasi-pembinaan',
    category: 'KESISWAAN',
    title: 'Prestasi & Pembinaan',
    description: 'Kompetisi & Bimbingan Siswa',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <PrestasiIcon className="w-12 h-12" />,
  },
  {
    id: 'alumni-kelulusan',
    category: 'KESISWAAN',
    title: 'Alumni & Kelulusan',
    description: 'Ijazah & Penelusuran Alumni',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#176B50',
    icon: <AlumniIcon className="w-12 h-12" />,
  },

  // =========================================================================
  // 2. PENDIDIK & AKADEMIK
  // =========================================================================
  {
    id: 'guru',
    category: 'GURU_PEMBELAJARAN',
    title: 'Data Pendidik (PTK)',
    description: 'Profil Guru & Riwayat KGB',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <GuruIcon className="w-12 h-12" />,
  },
  {
    id: 'tendik',
    category: 'GURU_PEMBELAJARAN',
    title: 'Tenaga Kependidikan',
    description: 'Profil & Arsip Tendik',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <TendikIcon className="w-12 h-12" />,
  },
  {
    id: 'pembagian-tugas',
    category: 'GURU_PEMBELAJARAN',
    title: 'Pembagian Tugas',
    description: 'Wali Kelas & Pengampu Mapel',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <PembagianTugasIcon className="w-12 h-12" />,
  },
  {
    id: 'perangkat-pembelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Perangkat Pembelajaran',
    description: 'TP/ATP, Modul Ajar & Prota',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <PerangkatAjarIcon className="w-12 h-12" />,
  },
  {
    id: 'jurnal-mengajar',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jurnal Mengajar',
    description: 'Laporan KBM Harian',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <JurnalMengajarIcon className="w-12 h-12" />,
  },
  {
    id: 'jadwal-pelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jadwal Pelajaran',
    description: 'Roster Mingguan Rombel',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <JadwalPelajaranIcon className="w-12 h-12" />,
  },
  {
    id: 'penilaian-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Penilaian & Bank Soal',
    description: 'Formatif, Sumatif & Soal',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <PenilaianHarianIcon className="w-12 h-12" />,
  },
  {
    id: 'import-nilai-rapor',
    category: 'GURU_PEMBELAJARAN',
    title: 'Leger Nilai & e-Rapor',
    description: 'Rekap Kelas & Impor Excel',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <ImportNilaiRaporIcon className="w-12 h-12" />,
  },
  {
    id: 'absensi-ekskul',
    category: 'GURU_PEMBELAJARAN',
    title: 'Ekstrakurikuler',
    description: 'Kegiatan, Peserta & Presensi',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <AbsensiEkskulIcon className="w-12 h-12" />,
  },
  {
    id: 'agenda-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Agenda Harian',
    description: 'Rencana & Realisasi Kegiatan',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <AgendaHarianIcon className="w-12 h-12" />,
  },
  {
    id: 'portofolio-guru',
    category: 'GURU_PEMBELAJARAN',
    title: 'Portofolio & PKG',
    description: 'Diklat, Supervisi & SKP',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#24476B',
    icon: <PortofolioGuruIcon className="w-12 h-12" />,
  },

  // =========================================================================
  // 3. TATA USAHA & PERSURATAN
  // =========================================================================
  {
    id: 'surat',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Persuratan Dinas',
    description: 'Surat Masuk, Keluar & Arsip',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <SuratIcon className="w-12 h-12" />,
  },
  {
    id: 'sppd',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Perjalanan Dinas (SPPD)',
    description: 'Surat Tugas & Administrasi',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <SppdIcon className="w-12 h-12" />,
  },
  {
    id: 'proposal',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Proposal Kegiatan',
    description: 'Pengajuan & Arsip Proposal',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <ProposalIcon className="w-12 h-12" />,
  },
  {
    id: 'notulen-rapat',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Notulen Rapat',
    description: 'Risalah & Dokumentasi Rapat',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <NotulenIcon className="w-12 h-12" />,
  },
  {
    id: 'sarpras',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Sarpras & Perpustakaan',
    description: 'Inventaris Aset & Katalog',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <SarprasIcon className="w-12 h-12" />,
  },
  {
    id: 'layanan-arsip',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Piket & Layanan Umum',
    description: 'Presensi PTK, Tamu & UKS',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#D6A84F',
    icon: <PiketArsipIcon className="w-12 h-12" />,
  },

  // =========================================================================
  // 4. PENGATURAN & INFORMASI
  // =========================================================================
  {
    id: 'menu-unduh',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pusat Unduhan',
    description: 'Ekspor, Cetak & Berbagi',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <MenuUnduhIcon className="w-12 h-12" />,
  },
  {
    id: 'pengaturan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengaturan Sekolah',
    description: 'Identitas, Kop & Pencadangan',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <PengaturanIcon className="w-12 h-12" />,
  },
  {
    id: 'tarik-dapodik',
    category: 'PENGATURAN_INFORMASI',
    title: 'Sinkronisasi Dapodik',
    description: 'Integrasi Web Service',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <TarikDapodikIcon className="w-12 h-12" />,
  },
  {
    id: 'kalender-pendidikan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Kalender Pendidikan',
    description: 'Hari Efektif & Jadwal Libur',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <KalenderPendidikanIcon className="w-12 h-12" />,
  },
  {
    id: 'pengumuman',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengumuman Sekolah',
    description: 'Papan Informasi Resmi',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <PengumumanIcon className="w-12 h-12" />,
  },
  {
    id: 'link-terkait',
    category: 'PENGATURAN_INFORMASI',
    title: 'Tautan Terkait',
    description: 'Portal & Layanan Resmi',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <LinkTerkaitIcon className="w-12 h-12" />,
  },
  {
    id: 'info-pendidikan-resmi',
    category: 'PENGATURAN_INFORMASI',
    title: 'Informasi Pendidikan',
    description: 'PIP, BOS, Juknis & Edaran',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <InfoPendidikanIcon className="w-12 h-12" />,
  },
  {
    id: 'manajemen-akun-guru',
    category: 'PENGATURAN_INFORMASI',
    title: 'Manajemen Akun',
    description: 'Akun Pendidik & Staf',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <ManajemenAkunIcon className="w-12 h-12" />,
  },
  {
    id: 'hak-akses',
    category: 'PENGATURAN_INFORMASI',
    title: 'Hak Akses & Peran',
    description: 'Otoritas Menu & Izin',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <HakAksesIcon className="w-12 h-12" />,
  },
  {
    id: 'laporan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pusat Laporan',
    description: 'Rekap & Jadwal Pelaporan',
    cardClass: UNIFORM_CARD_CLASS,
    titleClass: UNIFORM_TITLE_CLASS,
    descClass: UNIFORM_DESC_CLASS,
    accentColor: '#2D4F4B',
    icon: <LaporanIcon className="w-12 h-12" />,
  },
];

// Exported for backwards compatibility
export const BASE_MENU_ITEMS: MenuItem[] = ALL_MENU_ITEMS.filter(
  (m) => m.id !== 'papan-pengumuman' && m.id !== 'notifikasi-admin'
);

export const OPERATOR_MENU_ITEMS: MenuItem[] = BASE_MENU_ITEMS;

export const GURU_MENU_ITEMS: MenuItem[] = ALL_MENU_ITEMS.filter((item) =>
  [
    'siswa',
    'absen-siswa',
    'rekap-absensi',
    'prestasi-pembinaan',
    'guru',
    'pembagian-tugas',
    'perangkat-pembelajaran',
    'jurnal-mengajar',
    'jadwal-pelajaran',
    'penilaian-harian',
    'import-nilai-rapor',
    'absensi-ekskul',
    'agenda-harian',
    'portofolio-guru',
    'sarpras',
    'layanan-arsip',
    'kalender-pendidikan',
    'pengumuman',
    'link-terkait',
    'info-pendidikan-resmi',
    'menu-unduh',
  ].includes(item.id)
);

export function getMenusForAllowedIds(allowedIds?: AppMenuId[] | null): MenuItem[] {
  if (!allowedIds || allowedIds.length === 0) return OPERATOR_MENU_ITEMS;
  const allowedSet = new Set<string>(allowedIds);
  return ALL_MENU_ITEMS.filter((item) => allowedSet.has(item.id));
}

interface SchoolSummaryStripProps {
  summary: SchoolDashboardSummary | null;
  allowedMenuIds?: Set<string>;
  excludeMenuIds?: Set<string>;
  onNavigateMenu: (menuId: AppMenuId) => void;
}

export const SchoolSummaryStrip: React.FC<SchoolSummaryStripProps> = ({
  summary,
  allowedMenuIds,
  excludeMenuIds,
  onNavigateMenu,
}) => {
  if (!summary) return null;

  const canOpen = (id: AppMenuId) =>
    (!allowedMenuIds || allowedMenuIds.has(id)) && !excludeMenuIds?.has(id);

  const cards: Array<{
    id: AppMenuId;
    label: string;
    value: number;
    meta: string;
    valueClass: string;
  }> = [
    {
      id: 'siswa',
      label: 'Siswa Aktif',
      value: summary.counts.activeStudents,
      meta: `${summary.counts.rombels} rombel · L ${summary.counts.maleStudents} / P ${summary.counts.femaleStudents}`,
      valueClass: 'text-[#176B50]',
    },
    {
      id: 'guru',
      label: 'Guru & Tendik',
      value: summary.counts.teachers + summary.counts.tendik,
      meta: `${summary.counts.teachers} guru · ${summary.counts.tendik} tendik`,
      valueClass: 'text-[#24476B]',
    },
    {
      id: 'ppdb-spmb',
      label: 'PPDB / SPMB',
      value: summary.counts.ppdbTotal,
      meta:
        summary.counts.ppdbPending > 0
          ? `${summary.counts.ppdbPending} menunggu`
          : 'Terverifikasi',
      valueClass: 'text-[#176B50]',
    },
    {
      id: 'nipd-validasi',
      label: 'Perlu Cek NIPD',
      value: summary.counts.nipdIssues,
      meta: `${summary.counts.mutationsTotal} mutasi tercatat`,
      valueClass: summary.counts.nipdIssues > 0 ? 'text-[#9A6F1E]' : 'text-[#263238]',
    },
    {
      id: 'perangkat-pembelajaran',
      label: 'Perangkat Diajukan',
      value: summary.counts.materialsPendingApproval,
      meta: `${summary.counts.assignmentsTotal} tugas · ${summary.counts.raporCompleted} rapor`,
      valueClass: 'text-[#24476B]',
    },
    {
      id: 'laporan',
      label: 'Deadline Dinas',
      value: summary.counts.dinasUrgent,
      meta: `${summary.counts.agendasToday} agenda hari ini`,
      valueClass: summary.counts.dinasUrgent > 0 ? 'text-rose-700' : 'text-[#263238]',
    },
  ];

  const visibleCards = cards.filter((c) => canOpen(c.id));
  if (visibleCards.length === 0) return null;

  return (
    <section
      aria-label="Ringkasan Terpadu Sekolah"
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
    >
      {visibleCards.map((card) => (
        <button
          key={card.id}
          type="button"
          onClick={() => onNavigateMenu(card.id)}
          className="rounded-2xl bg-white border border-[#E5EAE7] px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(38,50,56,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B50]/40 hover:shadow-[0_6px_16px_-4px_rgba(38,50,56,0.07)] active:scale-[0.99] cursor-pointer"
        >
          <div className="text-[11px] font-medium text-[#718096] truncate">
            {card.label}
          </div>
          <div className={`mt-1 text-xl font-bold tabular-nums ${card.valueClass}`}>
            {card.value}
          </div>
          <div className="mt-0.5 text-[11px] text-[#718096] truncate tabular-nums">
            {card.meta}
          </div>
        </button>
      ))}
    </section>
  );
};

interface MenuGridProps {
  selectedMenuId: string | null;
  onSelectMenu: (menu: MenuItem) => void;
  items?: MenuItem[];
  grouped?: boolean;
}

const CategoryIcon: React.FC<{ category: MenuCategoryId; className?: string }> = ({
  category,
  className = 'w-4 h-4',
}) => {
  const props = { className, strokeWidth: 1.8 };
  if (category === 'KESISWAAN') return <GraduationCap {...props} />;
  if (category === 'GURU_PEMBELAJARAN') return <BookOpen {...props} />;
  if (category === 'TATA_USAHA_PERSURATAN') return <Briefcase {...props} />;
  return <Settings2 {...props} />;
};

export const MenuGrid: React.FC<MenuGridProps> = ({
  selectedMenuId,
  onSelectMenu,
  items = OPERATOR_MENU_ITEMS,
  grouped = true,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | MenuCategoryId>('ALL');
  const [menuQuery, setMenuQuery] = useState('');

  const normalizedQuery = menuQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!normalizedQuery) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery)
    );
  }, [items, normalizedQuery]);

  const categorySections = useMemo(() => {
    return MENU_CATEGORIES.map((cat) => ({
      meta: cat,
      items: filteredItems.filter((item) => item.category === cat.id),
    })).filter((section) => section.items.length > 0);
  }, [filteredItems]);

  const allCategoryCounts = useMemo(() => {
    return MENU_CATEGORIES.map((cat) => ({
      meta: cat,
      count: items.filter((item) => item.category === cat.id).length,
    })).filter((section) => section.count > 0);
  }, [items]);

  const visibleSections = useMemo(() => {
    if (selectedCategory === 'ALL') return categorySections;
    return categorySections.filter((s) => s.meta.id === selectedCategory);
  }, [categorySections, selectedCategory]);

  const renderCard = (item: MenuItem) => {
    const isSelected = selectedMenuId === item.id;
    const catMeta = getMenuCategoryMeta(item.category);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectMenu(item)}
        aria-pressed={isSelected}
        className={`group flex flex-col justify-between text-left h-full min-h-[118px] sm:min-h-[126px] rounded-[14px] bg-white border p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(38,50,56,0.03)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-6px_rgba(38,50,56,0.09)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B50] focus-visible:ring-offset-2 cursor-pointer ${
          isSelected
            ? 'border-[#176B50] ring-2 ring-[#176B50]/15'
            : `border-[#E5EAE7] ${catMeta.hoverBorder}`
        }`}
      >
        <div className="w-full flex items-start justify-between gap-2">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[11px] border flex items-center justify-center shrink-0 transition-colors duration-200 ${catMeta.accentBg} ${catMeta.accentText} ${catMeta.accentBorder} ${catMeta.iconHoverBg}`}
          >
            {renderMenuLineIcon(item.id, 'w-5 h-5')}
          </div>
          <ChevronRight
            className="w-4 h-4 text-[#CBD5D0] mt-1 shrink-0 transition-all duration-200 group-hover:text-[#176B50] group-hover:translate-x-0.5"
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </div>

        <div className="mt-3 sm:mt-3.5 w-full min-w-0">
          <div className="text-[13.5px] sm:text-[14.5px] font-semibold text-[#263238] leading-snug line-clamp-2 group-hover:text-[#176B50] transition-colors duration-200">
            {item.title}
          </div>
          <div className="mt-0.5 text-[11.5px] sm:text-[12px] font-normal text-[#718096] leading-snug line-clamp-2">
            {item.description}
          </div>
        </div>
      </button>
    );
  };

  if (!grouped) {
    const desktopColsClass =
      items.length === 4
        ? 'sm:grid-cols-4'
        : items.length >= 10
          ? 'md:grid-cols-3 xl:grid-cols-4'
          : 'sm:grid-cols-3';
    return (
      <section aria-label="Menu Utama" className="w-full">
        <div className={`grid grid-cols-1 min-[380px]:grid-cols-2 ${desktopColsClass} gap-3 sm:gap-4`}>
          {items.map(renderCard)}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Menu Administrasi Sekolah Terpadu" className="w-full space-y-6">
      {/* Bilah Navigasi Horizontal Modern & Pencarian Proporsional */}
      <div className="rounded-2xl bg-white border border-[#E5EAE7] p-2 shadow-[0_1px_3px_rgba(38,50,56,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <nav
          role="tablist"
          aria-label="Kategori Menu Administrasi"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 py-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'ALL'}
            onClick={() => setSelectedCategory('ALL')}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategory === 'ALL'
                ? 'bg-[#176B50] text-white shadow-[0_2px_8px_rgba(23,107,80,0.22)]'
                : 'text-[#718096] hover:text-[#263238] hover:bg-[#F5F7F5]'
            }`}
          >
            <span>Semua Menu</span>
            <span
              className={`text-[11px] font-medium tabular-nums ${
                selectedCategory === 'ALL' ? 'text-white/80' : 'text-[#94A3A8]'
              }`}
            >
              {items.length}
            </span>
          </button>

          {allCategoryCounts.map(({ meta, count }) => {
            const active = selectedCategory === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(meta.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#176B50] text-white shadow-[0_2px_8px_rgba(23,107,80,0.22)]'
                    : 'text-[#718096] hover:text-[#263238] hover:bg-[#F5F7F5]'
                }`}
              >
                <CategoryIcon category={meta.id} className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.shortLabel}</span>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    active ? 'text-white/80' : 'text-[#94A3A8]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="relative w-full lg:w-[270px] shrink-0">
          <Search
            className="w-4 h-4 text-[#8A9A96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={menuQuery}
            onChange={(e) => setMenuQuery(e.target.value)}
            placeholder="Cari menu administrasi..."
            aria-label="Cari menu administrasi"
            className="w-full min-h-[40px] rounded-xl border border-[#E5EAE7] bg-[#F5F7F5] focus:bg-white pl-9 pr-8 py-2 text-[12.5px] font-normal text-[#263238] placeholder:text-[#8A9A96] focus:border-[#176B50] focus:outline-none focus:ring-2 focus:ring-[#176B50]/12 transition-all duration-200"
          />
          {menuQuery && (
            <button
              type="button"
              onClick={() => setMenuQuery('')}
              aria-label="Hapus pencarian menu"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-[#718096] hover:bg-[#E5EAE7] hover:text-[#263238] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Seksi Per Kategori */}
      {visibleSections.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5EAE7] p-10 text-center space-y-2.5 shadow-[0_1px_2px_rgba(38,50,56,0.03)]">
          <p className="text-sm font-semibold text-[#263238]">
            Menu tidak ditemukan untuk &ldquo;{menuQuery.trim()}&rdquo;
          </p>
          <p className="text-xs text-[#718096]">
            Coba kata kunci lain atau tampilkan kembali seluruh kategori menu.
          </p>
          <button
            type="button"
            onClick={() => {
              setMenuQuery('');
              setSelectedCategory('ALL');
            }}
            className="mt-1 inline-flex items-center justify-center min-h-[38px] rounded-xl border border-[#E5EAE7] bg-[#F5F7F5] hover:bg-[#176B50] hover:text-white hover:border-[#176B50] px-4 text-xs font-semibold text-[#176B50] transition-colors cursor-pointer"
          >
            Tampilkan Semua Menu
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {visibleSections.map(({ meta, items: catItems }) => (
            <div key={meta.id} className="space-y-3.5">
              <div className="flex items-end justify-between gap-3 pb-2.5 border-b border-[#E5EAE7]">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-[9px] border shrink-0 ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                  >
                    <CategoryIcon category={meta.id} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[15px] sm:text-base font-semibold text-[#263238] leading-tight truncate">
                      {meta.label}
                    </h2>
                    <p className="hidden sm:block text-[12px] text-[#718096] mt-0.5 truncate">
                      {meta.subtitle}
                    </p>
                  </div>
                </div>
                <span className="text-[12px] font-medium text-[#718096] tabular-nums whitespace-nowrap shrink-0 pb-0.5">
                  {catItems.length} menu
                </span>
              </div>

              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {catItems.map(renderCard)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
