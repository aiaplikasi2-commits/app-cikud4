import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  GraduationCap,
  Search,
  Settings2,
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
}

export const MENU_CATEGORIES: MenuCategoryMeta[] = [
  {
    id: 'KESISWAAN',
    label: '1. Kesiswaan',
    shortLabel: 'Kesiswaan',
    subtitle: 'Peserta didik, PPDB/SPMB, kehadiran, mutasi, NIPD, prestasi & alumni',
    accentBg: 'bg-[#E6EFE9]',
    accentText: 'text-[#1F6347]',
    accentBorder: 'border-[#BDD3C4]',
  },
  {
    id: 'GURU_PEMBELAJARAN',
    label: '2. Guru & Pembelajaran',
    shortLabel: 'Guru & Pembelajaran',
    subtitle: 'PTK, tugas mengajar, perangkat ajar, jadwal, leger nilai, ekskul & agenda',
    accentBg: 'bg-[#E9EFE4]',
    accentText: 'text-[#3B6229]',
    accentBorder: 'border-[#C6D5BC]',
  },
  {
    id: 'TATA_USAHA_PERSURATAN',
    label: '3. Tata Usaha & Persuratan',
    shortLabel: 'Tata Usaha & Surat',
    subtitle: 'Persuratan resmi, SPPD, proposal, notulen rapat, sarpras & arsip piket',
    accentBg: 'bg-[#F5EFE1]',
    accentText: 'text-[#875818]',
    accentBorder: 'border-[#E2D3B1]',
  },
  {
    id: 'PENGATURAN_INFORMASI',
    label: '4. Pengaturan & Informasi Terpadu',
    shortLabel: 'Pengaturan & Info',
    subtitle: 'Identitas sekolah, kalender, unduhan terpusat, akun, hak akses & laporan',
    accentBg: 'bg-[#E8EEEC]',
    accentText: 'text-[#284E49]',
    accentBorder: 'border-[#C1D0CD]',
  },
];

export const ALL_MENU_ITEMS: MenuItem[] = [
  // =========================================================================
  // 1. KESISWAAN
  // =========================================================================
  {
    id: 'siswa',
    category: 'KESISWAAN',
    title: 'Data Induk Siswa',
    description: 'Database & Profil Siswa',
    cardClass:
      'bg-gradient-to-br from-[#3F8A6D] via-[#286B51] to-[#1A4B38] border-[#66AD90]/75 shadow-[0_8px_20px_-6px_rgba(26,75,56,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(26,75,56,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,35,25,0.35)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <SiswaIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'ppdb-spmb',
    category: 'KESISWAAN',
    title: 'PPDB / SPMB',
    description: 'Penerimaan Siswa Baru',
    cardClass:
      'bg-gradient-to-br from-[#4F928E] via-[#2B706C] to-[#1B4C49] border-[#79B8B4]/80 shadow-[0_8px_20px_-6px_rgba(27,76,73,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(27,76,73,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,35,34,0.35)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PpdbIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'absen-siswa',
    category: 'KESISWAAN',
    title: 'Absensi Siswa',
    description: 'Daftar Hadir Harian',
    cardClass:
      'bg-gradient-to-br from-[#C86D51] via-[#A94C33] to-[#7D3421] border-[#E0927A]/75 shadow-[0_8px_20px_-6px_rgba(125,52,33,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(125,52,33,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(58,19,10,0.35)]',
    descClass: 'text-orange-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <AbsenSiswaIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'rekap-absensi',
    category: 'KESISWAAN',
    title: 'Rekap Absensi',
    description: 'Bulan, Semester & Tahun',
    cardClass:
      'bg-gradient-to-br from-[#B86363] via-[#944242] to-[#6B2B2B] border-[#D98F8F]/80 shadow-[0_8px_20px_-6px_rgba(107,43,43,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(107,43,43,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(52,18,18,0.38)]',
    descClass: 'text-rose-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <RekapAbsensiIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'mutasi-siswa',
    category: 'KESISWAAN',
    title: 'Mutasi Siswa',
    description: 'Siswa Masuk & Keluar',
    cardClass:
      'bg-gradient-to-br from-[#649F6A] via-[#3E7B48] to-[#26542E] border-[#8EC094]/80 shadow-[0_8px_20px_-6px_rgba(38,84,46,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(38,84,46,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(14,38,18,0.38)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <MutasiSiswaIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'nipd-validasi',
    category: 'KESISWAAN',
    title: 'NIPD & Validasi',
    description: 'Generator & Cek Ganda',
    cardClass:
      'bg-gradient-to-br from-[#527C92] via-[#375C70] to-[#233E4D] border-[#7EA3B8]/80 shadow-[0_8px_20px_-6px_rgba(35,62,77,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(35,62,77,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(14,28,36,0.4)]',
    descClass: 'text-slate-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <NipdValidasiIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'tanpa-nipd',
    category: 'KESISWAAN',
    title: 'Tanpa NIPD',
    description: 'Kosong, Invalid & Ganda',
    cardClass:
      'bg-gradient-to-br from-[#CC8B45] via-[#A66724] to-[#754514] border-[#E4B179]/85 shadow-[0_8px_20px_-6px_rgba(117,69,20,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(117,69,20,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(52,29,8,0.4)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <TanpaNipdIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'prestasi-pembinaan',
    category: 'KESISWAAN',
    title: 'Prestasi & Pembinaan',
    description: 'Lomba & Bimbingan Siswa',
    cardClass:
      'bg-gradient-to-br from-[#E4BE6A] via-[#C89A3E] to-[#9A7120] border-[#F2D799]/85 shadow-[0_8px_20px_-6px_rgba(154,113,32,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(154,113,32,0.44)]',
    titleClass: 'text-[#2B1B05]',
    descClass: 'text-[#472E0A] font-semibold',
    accentColor: 'rgba(255,255,255,0.38)',
    icon: <PrestasiIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'alumni-kelulusan',
    category: 'KESISWAAN',
    title: 'Alumni & Kelulusan',
    description: 'Ijazah & Tracer Study',
    cardClass:
      'bg-gradient-to-br from-[#5A857C] via-[#3C655D] to-[#264640] border-[#82ACA3]/80 shadow-[0_8px_20px_-6px_rgba(38,70,64,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(38,70,64,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(15,30,27,0.35)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AlumniIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },

  // =========================================================================
  // 2. GURU DAN PEMBELAJARAN
  // =========================================================================
  {
    id: 'guru',
    category: 'GURU_PEMBELAJARAN',
    title: 'Data Guru',
    description: 'Guru & Riwayat KGB',
    cardClass:
      'bg-gradient-to-br from-[#4D9B62] via-[#2F7845] to-[#1D522D] border-[#77BD8A]/75 shadow-[0_8px_20px_-6px_rgba(29,82,45,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(29,82,45,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,36,18,0.35)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <GuruIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'tendik',
    category: 'GURU_PEMBELAJARAN',
    title: 'Tendik',
    description: 'Tenaga Kependidikan',
    cardClass:
      'bg-gradient-to-br from-[#758462] via-[#556344] to-[#3B462E] border-[#9AA888]/75 shadow-[0_8px_20px_-6px_rgba(59,70,46,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(59,70,46,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(22,28,16,0.35)]',
    descClass: 'text-stone-100 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <TendikIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'pembagian-tugas',
    category: 'GURU_PEMBELAJARAN',
    title: 'Pembagian Tugas',
    description: 'Wali Kelas & Mapel',
    cardClass:
      'bg-gradient-to-br from-[#4A9576] via-[#2D7356] to-[#1B4E39] border-[#73B99D]/80 shadow-[0_8px_20px_-6px_rgba(27,78,57,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(27,78,57,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(8,34,24,0.35)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PembagianTugasIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'perangkat-pembelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Perangkat Ajar',
    description: 'TP/ATP, Modul, Prota',
    cardClass:
      'bg-gradient-to-br from-[#8E7C5D] via-[#6B5A40] to-[#4A3D29] border-[#B2A184]/80 shadow-[0_8px_20px_-6px_rgba(74,61,41,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(74,61,41,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(32,24,14,0.38)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PerangkatAjarIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'jurnal-mengajar',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jurnal Mengajar',
    description: 'Catatan KBM Harian',
    cardClass:
      'bg-gradient-to-br from-[#4D998C] via-[#2E7569] to-[#1D5249] border-[#78BDB1]/80 shadow-[0_8px_20px_-6px_rgba(29,82,73,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(29,82,73,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(8,34,29,0.38)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <JurnalMengajarIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'jadwal-pelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jadwal Pelajaran',
    description: 'Jadwal Mingguan Rombel',
    cardClass:
      'bg-gradient-to-br from-[#5A869B] via-[#3A6478] to-[#244454] border-[#83ABC0]/80 shadow-[0_8px_20px_-6px_rgba(36,68,84,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(36,68,84,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,28,36,0.38)]',
    descClass: 'text-slate-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <JadwalPelajaranIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'penilaian-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Nilai & Bank Soal',
    description: 'Formatif, Sumatif & Soal',
    cardClass:
      'bg-gradient-to-br from-[#B86A54] via-[#944A36] to-[#6B3121] border-[#D89380]/80 shadow-[0_8px_20px_-6px_rgba(107,49,33,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(107,49,33,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(46,18,10,0.38)]',
    descClass: 'text-orange-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PenilaianHarianIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'import-nilai-rapor',
    category: 'GURU_PEMBELAJARAN',
    title: 'Leger Nilai & Import',
    description: 'Semua Kelas & Import Excel',
    cardClass:
      'bg-gradient-to-br from-[#3F6BB3] via-[#2D5291] to-[#1D396A] border-[#7AA0DF]/80 shadow-[0_8px_20px_-6px_rgba(29,57,106,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(29,57,106,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,20,40,0.42)]',
    descClass: 'text-blue-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ImportNilaiRaporIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'absensi-ekskul',
    category: 'GURU_PEMBELAJARAN',
    title: 'Absensi Ekskul',
    description: 'Ekstrakurikuler Siswa',
    cardClass:
      'bg-gradient-to-br from-[#C89444] via-[#A37124] to-[#744D14] border-[#E0B673]/85 shadow-[0_8px_20px_-6px_rgba(116,77,20,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(116,77,20,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(48,30,6,0.4)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AbsensiEkskulIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'agenda-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Agenda Harian',
    description: 'Jadwal & Kegiatan',
    cardClass:
      'bg-gradient-to-br from-[#479484] via-[#2A7264] to-[#1A4F45] border-[#73B8AA]/80 shadow-[0_8px_20px_-6px_rgba(26,79,69,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(26,79,69,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(8,32,27,0.38)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AgendaHarianIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'portofolio-guru',
    category: 'GURU_PEMBELAJARAN',
    title: 'Portofolio & PKG',
    description: 'Diklat, Supervisi & SKP',
    cardClass:
      'bg-gradient-to-br from-[#9D8047] via-[#7A5E2B] to-[#543F1A] border-[#BEA676]/80 shadow-[0_8px_20px_-6px_rgba(84,63,26,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(84,63,26,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(38,26,8,0.4)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PortofolioGuruIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },

  // =========================================================================
  // 3. TATA USAHA DAN PERSURATAN
  // =========================================================================
  {
    id: 'surat',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Surat',
    description: 'Persuratan & Arsip',
    cardClass:
      'bg-gradient-to-br from-[#EAD39C] via-[#D4B169] to-[#B48A3B] border-[#F2DFB4]/90 shadow-[0_8px_20px_-6px_rgba(180,138,59,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(180,138,59,0.44)]',
    titleClass: 'text-[#2C1C05]',
    descClass: 'text-[#4D320B] font-semibold',
    accentColor: 'rgba(255,255,255,0.42)',
    icon: <SuratIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'sppd',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'SPPD',
    description: 'Perjalanan Dinas',
    cardClass:
      'bg-gradient-to-br from-[#DFC583] via-[#C39E4C] to-[#9B7527] border-[#ECDA9F]/85 shadow-[0_8px_20px_-6px_rgba(155,117,39,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(155,117,39,0.44)]',
    titleClass: 'text-[#2B1B05]',
    descClass: 'text-[#4A300B] font-semibold',
    accentColor: 'rgba(255,255,255,0.38)',
    icon: <SppdIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'proposal',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Proposal',
    description: 'Proposal Kegiatan Sekolah',
    cardClass:
      'bg-gradient-to-br from-[#529970] via-[#31744E] to-[#1E4F33] border-[#7ABCA0]/80 shadow-[0_8px_20px_-6px_rgba(30,79,51,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(30,79,51,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,32,19,0.4)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ProposalIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'notulen-rapat',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Notulen Rapat',
    description: 'Catatan & Arsip Rapat',
    cardClass:
      'bg-gradient-to-br from-[#5E8D9B] via-[#3E6B79] to-[#264854] border-[#86B0BD]/85 shadow-[0_8px_20px_-6px_rgba(38,72,84,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(38,72,84,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,28,34,0.38)]',
    descClass: 'text-slate-100 font-medium',
    accentColor: 'rgba(255,255,255,0.25)',
    icon: <NotulenIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'sarpras',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Sarpras & Buku',
    description: 'Inventaris & Pustaka',
    cardClass:
      'bg-gradient-to-br from-[#5A8374] via-[#3A6254] to-[#244238] border-[#82A99B]/80 shadow-[0_8px_20px_-6px_rgba(36,66,56,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(36,66,56,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,28,22,0.35)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <SarprasIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'layanan-arsip',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Piket & Arsip',
    description: 'Absen PTK, Tamu, UKS',
    cardClass:
      'bg-gradient-to-br from-[#B66E5E] via-[#924C3D] to-[#683227] border-[#D49789]/75 shadow-[0_8px_20px_-6px_rgba(104,50,39,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(104,50,39,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(45,18,12,0.38)]',
    descClass: 'text-orange-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <PiketArsipIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },

  // =========================================================================
  // 4. PENGATURAN & INFORMASI TERPADU
  // =========================================================================
  {
    id: 'menu-unduh',
    category: 'PENGATURAN_INFORMASI',
    title: 'Menu Unduh',
    description: 'Unduh, Cetak & Bagikan WA',
    cardClass:
      'bg-gradient-to-br from-[#4D9468] via-[#2B7048] to-[#1A4B2E] border-[#79BA91]/85 shadow-[0_8px_20px_-6px_rgba(26,75,46,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(26,75,46,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,34,19,0.4)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.25)',
    icon: <MenuUnduhIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'pengaturan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengaturan',
    description: 'Identitas, Kop & Backup',
    cardClass:
      'bg-gradient-to-br from-[#A6CCC1] via-[#75A699] to-[#4F7E72] border-[#CBE3DC]/90 shadow-[0_8px_20px_-6px_rgba(79,126,114,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(79,126,114,0.44)]',
    titleClass: 'text-[#122D27]',
    descClass: 'text-[#1D443B] font-semibold',
    accentColor: 'rgba(255,255,255,0.42)',
    icon: <PengaturanIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'tarik-dapodik',
    category: 'PENGATURAN_INFORMASI',
    title: 'Tarik Data Dapodik',
    description: 'Sinkron Web Service',
    cardClass:
      'bg-gradient-to-br from-[#4E8496] via-[#2E6274] to-[#1B4250] border-[#78A9BA]/80 shadow-[0_8px_20px_-6px_rgba(27,66,80,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(27,66,80,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,28,36,0.4)]',
    descClass: 'text-slate-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <TarikDapodikIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'kalender-pendidikan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Kalender Pendidikan',
    description: 'Hari Efektif & Libur',
    cardClass:
      'bg-gradient-to-br from-[#529382] via-[#327060] to-[#1E4B3F] border-[#7BB6A6]/80 shadow-[0_8px_20px_-6px_rgba(30,75,63,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(30,75,63,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(8,32,25,0.38)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <KalenderPendidikanIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'pengumuman',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengumuman',
    description: 'Papan Informasi',
    cardClass:
      'bg-gradient-to-br from-[#BD6D58] via-[#994C38] to-[#6F3323] border-[#DA9786]/80 shadow-[0_8px_20px_-6px_rgba(111,51,35,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(111,51,35,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(48,18,11,0.38)]',
    descClass: 'text-orange-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PengumumanIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'link-terkait',
    category: 'PENGATURAN_INFORMASI',
    title: 'Link Terkait',
    description: 'Portal & Tautan Kerja',
    cardClass:
      'bg-gradient-to-br from-[#6A8373] via-[#486252] to-[#2E4236] border-[#90A899]/80 shadow-[0_8px_20px_-6px_rgba(46,66,54,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(46,66,54,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(14,26,18,0.4)]',
    descClass: 'text-stone-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <LinkTerkaitIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'info-pendidikan-resmi',
    category: 'PENGATURAN_INFORMASI',
    title: 'Info Pendidikan Resmi',
    description: 'PIP, BOS, Juknis & Edaran',
    cardClass:
      'bg-gradient-to-br from-[#478E75] via-[#296B54] to-[#184737] border-[#73B59E]/80 shadow-[0_8px_20px_-6px_rgba(24,71,55,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(24,71,55,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(8,32,24,0.4)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <InfoPendidikanIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'manajemen-akun-guru',
    category: 'PENGATURAN_INFORMASI',
    title: 'Manajemen Akun',
    description: 'Akun Guru, TU & Staf',
    cardClass:
      'bg-gradient-to-br from-[#728A78] via-[#4F6855] to-[#344739] border-[#98AE9D]/80 shadow-[0_8px_20px_-6px_rgba(52,71,57,0.34)] hover:shadow-[0_14px_26px_-6px_rgba(52,71,57,0.44)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(15,25,18,0.35)]',
    descClass: 'text-stone-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ManajemenAkunIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'hak-akses',
    category: 'PENGATURAN_INFORMASI',
    title: 'Hak Akses Peran',
    description: 'Kontrol Menu & Izin',
    cardClass:
      'bg-gradient-to-br from-[#6D7872] via-[#4B5650] to-[#2F3733] border-[#95A09A]/75 shadow-[0_8px_20px_-6px_rgba(47,55,51,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(47,55,51,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,18,15,0.4)]',
    descClass: 'text-stone-200 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <HakAksesIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
  },
  {
    id: 'laporan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pusat Laporan',
    description: 'Deadline Dinas & Rekap',
    cardClass:
      'bg-gradient-to-br from-[#4F6B5D] via-[#344E41] to-[#1F3329] border-[#789485]/75 shadow-[0_8px_20px_-6px_rgba(31,51,41,0.36)] hover:shadow-[0_14px_26px_-6px_rgba(31,51,41,0.46)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,20,15,0.4)]',
    descClass: 'text-emerald-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <LaporanIcon className="w-16 h-16 sm:w-[70px] sm:h-[70px]" />,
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
    tone: string;
  }> = [
    {
      id: 'siswa',
      label: 'Siswa Aktif',
      value: summary.counts.activeStudents,
      meta: `${summary.counts.rombels} rombel · L ${summary.counts.maleStudents} / P ${summary.counts.femaleStudents}`,
      tone: 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1B3429]',
    },
    {
      id: 'guru',
      label: 'Guru & Tendik',
      value: summary.counts.teachers + summary.counts.tendik,
      meta: `${summary.counts.teachers} guru · ${summary.counts.tendik} tendik`,
      tone: 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1F6347]',
    },
    {
      id: 'ppdb-spmb',
      label: 'PPDB / SPMB',
      value: summary.counts.ppdbTotal,
      meta:
        summary.counts.ppdbPending > 0
          ? `${summary.counts.ppdbPending} menunggu`
          : 'Terverifikasi',
      tone:
        summary.counts.ppdbPending > 0
          ? 'border-[#C1D5C8] bg-[#EEF5F0] text-[#1F6347]'
          : 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1B3429]',
    },
    {
      id: 'nipd-validasi',
      label: 'Perlu Cek NIPD',
      value: summary.counts.nipdIssues,
      meta: `${summary.counts.mutationsTotal} mutasi tercatat`,
      tone:
        summary.counts.nipdIssues > 0
          ? 'border-amber-200 bg-amber-50/75 text-amber-900'
          : 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1B3429]',
    },
    {
      id: 'perangkat-pembelajaran',
      label: 'Perangkat Diajukan',
      value: summary.counts.materialsPendingApproval,
      meta: `${summary.counts.assignmentsTotal} tugas · ${summary.counts.raporCompleted} rapor`,
      tone:
        summary.counts.materialsPendingApproval > 0
          ? 'border-[#C6D5BC] bg-[#F1F5EE] text-[#2F5222]'
          : 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1B3429]',
    },
    {
      id: 'laporan',
      label: 'Deadline Dinas',
      value: summary.counts.dinasUrgent,
      meta: `${summary.counts.agendasToday} agenda hari ini`,
      tone:
        summary.counts.dinasUrgent > 0
          ? 'border-rose-200 bg-rose-50/75 text-rose-800'
          : 'border-[#D4DCD0] bg-[#FAFBF8] text-[#1B3429]',
    },
  ];

  const visibleCards = cards.filter((c) => canOpen(c.id));
  if (visibleCards.length === 0) return null;

  return (
    <section
      aria-label="Ringkasan Terpadu Sekolah"
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
    >
      {visibleCards.map((card) => (
        <button
          key={card.id}
          type="button"
          onClick={() => onNavigateMenu(card.id)}
          className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all duration-150 hover:border-[#1F6347]/60 hover:shadow-xs active:scale-[0.98] cursor-pointer ${card.tone}`}
        >
          <div className="text-[11px] font-bold text-[#52635A] truncate">
            {card.label}
          </div>
          <div className="mt-0.5 text-xl font-extrabold tabular-nums">
            {card.value}
          </div>
          <div className="mt-0.5 text-[11px] text-[#5C6B62] truncate tabular-nums">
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
  if (category === 'KESISWAAN') return <GraduationCap className={className} />;
  if (category === 'GURU_PEMBELAJARAN') return <BookOpen className={className} />;
  if (category === 'TATA_USAHA_PERSURATAN') return <Briefcase className={className} />;
  return <Settings2 className={className} />;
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
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectMenu(item)}
        aria-pressed={isSelected}
        className={`group relative overflow-hidden flex flex-col items-center justify-center text-center rounded-[20px] sm:rounded-[22px] border px-3 py-3.5 sm:px-4 sm:py-5 min-h-[118px] sm:min-h-[144px] ring-1 ring-inset ring-white/30 transition-all duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6347] focus-visible:ring-offset-2 cursor-pointer ${
          item.cardClass
        } ${isSelected ? 'ring-2 ring-[#1B3429] ring-offset-2' : ''}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/14 via-transparent to-black/10 opacity-85 group-hover:opacity-100 transition-opacity duration-150"
        />

        <div className="relative z-10 mb-1.5 sm:mb-2 scale-90 sm:scale-100 transition-transform duration-150 ease-out group-hover:scale-105">
          {item.icon}
        </div>
        <span
          className={`relative z-10 text-[13px] sm:text-[15px] font-extrabold tracking-tight leading-snug line-clamp-2 ${item.titleClass}`}
        >
          {item.title}
        </span>
        <span
          className={`relative z-10 mt-0.5 text-[10px] sm:text-[11px] leading-tight line-clamp-1 opacity-90 ${item.descClass}`}
        >
          {item.description}
        </span>
      </button>
    );
  };

  if (!grouped) {
    const desktopColsClass =
      items.length === 4
        ? 'sm:grid-cols-4'
        : items.length >= 10
          ? 'sm:grid-cols-3 lg:grid-cols-4'
          : 'sm:grid-cols-3';
    return (
      <section aria-label="Menu Utama" className="w-full">
        <div className={`grid grid-cols-2 ${desktopColsClass} gap-2.5 sm:gap-4`}>
          {items.map(renderCard)}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Menu Administrasi Sekolah Terpadu" className="w-full space-y-5">
      {/* Bilah Submenu Kategori & Pencarian Menu */}
      <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-2 shadow-[0_2px_10px_rgba(24,39,31,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Kategori Menu Administrasi"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'ALL'}
            onClick={() => setSelectedCategory('ALL')}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategory === 'ALL'
                ? 'bg-[#1B3429] text-white shadow-xs'
                : 'text-[#52635A] hover:text-[#1B3429] hover:bg-[#EAF0E7]'
            }`}
          >
            <span>Semua Menu</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold tabular-nums ${
                selectedCategory === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#E5ECE1] text-[#354B3E]'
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
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F6347] text-white shadow-xs'
                    : 'text-[#52635A] hover:text-[#1B3429] hover:bg-[#EAF0E7]'
                }`}
              >
                <CategoryIcon category={meta.id} className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.shortLabel}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#E5ECE1] text-[#354B3E]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search
            className="w-3.5 h-3.5 text-[#5C6B62] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={menuQuery}
            onChange={(e) => setMenuQuery(e.target.value)}
            placeholder="Cari menu cepat..."
            aria-label="Cari menu cepat"
            className="w-full min-h-[40px] rounded-xl border border-[#D4DCD0] bg-white pl-8.5 pr-8 py-1.5 text-xs font-medium text-[#18271F] placeholder:text-[#74847A] focus:border-[#1F6347] focus:outline-none focus:ring-2 focus:ring-[#1F6347]/15"
          />
          {menuQuery && (
            <button
              type="button"
              onClick={() => setMenuQuery('')}
              aria-label="Hapus pencarian menu"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-[#5C6B62] hover:bg-[#EAF0E7] hover:text-[#1B3429] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Seksi Per Kategori */}
      {visibleSections.length === 0 ? (
        <div className="rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[#1B3429]">
            Menu tidak ditemukan untuk &ldquo;{menuQuery.trim()}&rdquo;
          </p>
          <p className="text-xs text-[#5C6B62]">
            Coba kata kunci lain atau tampilkan semua kategori menu.
          </p>
          <button
            type="button"
            onClick={() => {
              setMenuQuery('');
              setSelectedCategory('ALL');
            }}
            className="mt-1 inline-flex items-center justify-center min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#EAF0E7] px-4 text-xs font-bold text-[#1F6347] cursor-pointer"
          >
            Tampilkan Semua Menu
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleSections.map(({ meta, items: catItems }) => (
            <div key={meta.id} className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1 pb-1.5 border-b border-[#DCE3D7]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                  >
                    <CategoryIcon category={meta.id} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#1B3429] leading-tight truncate">
                      {meta.label}
                    </h2>
                    <p className="hidden sm:block text-[11px] text-[#5C6B62] truncate">
                      {meta.subtitle}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#52635A] tabular-nums whitespace-nowrap shrink-0">
                  {catItems.length} menu
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {catItems.map(renderCard)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
