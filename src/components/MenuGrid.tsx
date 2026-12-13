import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  GraduationCap,
  Settings2,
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
  ERaporIcon,
  AbsensiEkskulIcon,
  KalenderPendidikanIcon,
  HakAksesIcon,
  TarikDapodikIcon,
  JurnalMengajarIcon,
  PenilaianHarianIcon,
  PortofolioGuruIcon,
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
    accentBg: 'bg-blue-50',
    accentText: 'text-[#1D63D8]',
    accentBorder: 'border-blue-200',
  },
  {
    id: 'GURU_PEMBELAJARAN',
    label: '2. Guru & Pembelajaran',
    shortLabel: 'Guru & Pembelajaran',
    subtitle: 'PTK, tugas mengajar, perangkat ajar, jadwal, e-Rapor, ekskul & agenda',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-200',
  },
  {
    id: 'TATA_USAHA_PERSURATAN',
    label: '3. Tata Usaha & Persuratan',
    shortLabel: 'Tata Usaha & Surat',
    subtitle: 'Persuratan resmi, SPPD, proposal, notulen rapat, sarpras & arsip piket',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    accentBorder: 'border-amber-200',
  },
  {
    id: 'PENGATURAN_INFORMASI',
    label: '4. Pengaturan & Informasi Terpadu',
    shortLabel: 'Pengaturan & Info',
    subtitle: 'Identitas sekolah, kalender pendidikan, pengumuman, akun, hak akses & laporan',
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-700',
    accentBorder: 'border-indigo-200',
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
      'bg-gradient-to-br from-[#4BB4FF] via-[#1E7CEB] to-[#0F53BD] border-[#78C7FF]/75 shadow-[0_10px_24px_-6px_rgba(15,83,189,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(15,83,189,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.4)]',
    descClass: 'text-blue-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <SiswaIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'ppdb-spmb',
    category: 'KESISWAAN',
    title: 'PPDB / SPMB',
    description: 'Penerimaan Siswa Baru',
    cardClass:
      'bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#1E40AF] border-[#7DD3FC]/80 shadow-[0_10px_24px_-6px_rgba(2,132,199,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(2,132,199,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.4)]',
    descClass: 'text-sky-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PpdbIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'absen-siswa',
    category: 'KESISWAAN',
    title: 'Absensi Siswa',
    description: 'Daftar Hadir Harian',
    cardClass:
      'bg-gradient-to-br from-[#FF867E] via-[#EF4E47] to-[#CC2B25] border-[#FFB0AA]/75 shadow-[0_10px_24px_-6px_rgba(204,43,37,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(204,43,37,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(70,10,10,0.4)]',
    descClass: 'text-rose-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <AbsenSiswaIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'rekap-absensi',
    category: 'KESISWAAN',
    title: 'Rekap Absensi',
    description: 'Bulan, Semester & Tahun',
    cardClass:
      'bg-gradient-to-br from-[#FB7185] via-[#E11D48] to-[#9F1239] border-[#FECDD3]/80 shadow-[0_10px_24px_-6px_rgba(225,29,72,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(225,29,72,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(65,10,25,0.42)]',
    descClass: 'text-rose-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <RekapAbsensiIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'mutasi-siswa',
    category: 'KESISWAAN',
    title: 'Mutasi Siswa',
    description: 'Siswa Masuk & Keluar',
    cardClass:
      'bg-gradient-to-br from-[#6EE7B7] via-[#10B981] to-[#047857] border-[#A7F3D0]/80 shadow-[0_10px_24px_-6px_rgba(4,120,87,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(4,120,87,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(3,42,26,0.42)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <MutasiSiswaIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'nipd-validasi',
    category: 'KESISWAAN',
    title: 'NIPD & Validasi',
    description: 'Generator & Cek Ganda',
    cardClass:
      'bg-gradient-to-br from-[#60A5FA] via-[#2563EB] to-[#1E3A8A] border-[#93C5FD]/80 shadow-[0_10px_24px_-6px_rgba(30,58,138,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(30,58,138,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]',
    descClass: 'text-blue-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <NipdValidasiIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'tanpa-nipd',
    category: 'KESISWAAN',
    title: 'Tanpa NIPD',
    description: 'Kosong, Invalid & Ganda',
    cardClass:
      'bg-gradient-to-br from-[#FBBF24] via-[#EA580C] to-[#9A3412] border-[#FDE68A]/85 shadow-[0_10px_24px_-6px_rgba(154,52,18,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(154,52,18,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(67,20,7,0.45)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <TanpaNipdIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'prestasi-pembinaan',
    category: 'KESISWAAN',
    title: 'Prestasi & Pembinaan',
    description: 'Lomba & Bimbingan Siswa',
    cardClass:
      'bg-gradient-to-br from-[#FCD34D] via-[#F59E0B] to-[#B45309] border-[#FEF3C7]/85 shadow-[0_10px_24px_-6px_rgba(180,83,9,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(180,83,9,0.58)]',
    titleClass: 'text-[#2D1804]',
    descClass: 'text-[#4F2D0A] font-semibold',
    accentColor: 'rgba(255,255,255,0.38)',
    icon: <PrestasiIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'alumni-kelulusan',
    category: 'KESISWAAN',
    title: 'Alumni & Kelulusan',
    description: 'Ijazah & Tracer Study',
    cardClass:
      'bg-gradient-to-br from-[#60A5FA] via-[#3B82F6] to-[#1D4ED8] border-[#BFDBFE]/80 shadow-[0_10px_24px_-6px_rgba(29,78,216,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(29,78,216,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.4)]',
    descClass: 'text-blue-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AlumniIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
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
      'bg-gradient-to-br from-[#35D57C] via-[#11A353] to-[#087338] border-[#6DE7A3]/75 shadow-[0_10px_24px_-6px_rgba(8,115,56,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(8,115,56,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(3,42,20,0.4)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <GuruIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'tendik',
    category: 'GURU_PEMBELAJARAN',
    title: 'Tendik',
    description: 'Tenaga Kependidikan',
    cardClass:
      'bg-gradient-to-br from-[#B188FC] via-[#7E46DC] to-[#5B27B5] border-[#CFAFFF]/75 shadow-[0_10px_24px_-6px_rgba(91,39,181,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(91,39,181,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(32,10,70,0.4)]',
    descClass: 'text-purple-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <TendikIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'pembagian-tugas',
    category: 'GURU_PEMBELAJARAN',
    title: 'Pembagian Tugas',
    description: 'Wali Kelas & Mapel',
    cardClass:
      'bg-gradient-to-br from-[#34D399] via-[#059669] to-[#065F46] border-[#6EE7B7]/80 shadow-[0_10px_24px_-6px_rgba(5,150,105,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(5,150,105,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(2,44,34,0.4)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PembagianTugasIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'perangkat-pembelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Perangkat Ajar',
    description: 'TP/ATP, Modul, Prota',
    cardClass:
      'bg-gradient-to-br from-[#C084FC] via-[#9333EA] to-[#6B21A8] border-[#E9D5FF]/80 shadow-[0_10px_24px_-6px_rgba(147,51,234,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(147,51,234,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(59,7,100,0.42)]',
    descClass: 'text-purple-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PerangkatAjarIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'jurnal-mengajar',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jurnal Mengajar',
    description: 'Catatan KBM Harian',
    cardClass:
      'bg-gradient-to-br from-[#2DD4BF] via-[#0D9488] to-[#115E59] border-[#99F6E4]/80 shadow-[0_10px_24px_-6px_rgba(13,148,136,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(13,148,136,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(4,47,46,0.42)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <JurnalMengajarIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'jadwal-pelajaran',
    category: 'GURU_PEMBELAJARAN',
    title: 'Jadwal Pelajaran',
    description: 'Jadwal Mingguan Rombel',
    cardClass:
      'bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#0369A1] border-[#BAE6FD]/80 shadow-[0_10px_24px_-6px_rgba(3,105,161,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(3,105,161,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,74,110,0.42)]',
    descClass: 'text-sky-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <JadwalPelajaranIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'penilaian-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Nilai & Bank Soal',
    description: 'Formatif, Sumatif & Soal',
    cardClass:
      'bg-gradient-to-br from-[#FB7185] via-[#E11D48] to-[#9F1239] border-[#FECDD3]/80 shadow-[0_10px_24px_-6px_rgba(225,29,72,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(225,29,72,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(76,5,25,0.42)]',
    descClass: 'text-rose-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PenilaianHarianIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'e-rapor',
    category: 'GURU_PEMBELAJARAN',
    title: 'e-Rapor & Nilai',
    description: 'Nilai & Rapor Siswa',
    cardClass:
      'bg-gradient-to-br from-[#818CF8] via-[#4F46E5] to-[#3730A3] border-[#C7D2FE]/80 shadow-[0_10px_24px_-6px_rgba(79,70,229,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(79,70,229,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(30,27,75,0.45)]',
    descClass: 'text-indigo-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ERaporIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'absensi-ekskul',
    category: 'GURU_PEMBELAJARAN',
    title: 'Absensi Ekskul',
    description: 'Ekstrakurikuler Siswa',
    cardClass:
      'bg-gradient-to-br from-[#FBBF24] via-[#D97706] to-[#92400E] border-[#FDE68A]/85 shadow-[0_10px_24px_-6px_rgba(180,83,9,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(180,83,9,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(69,26,3,0.45)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AbsensiEkskulIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'agenda-harian',
    category: 'GURU_PEMBELAJARAN',
    title: 'Agenda Harian',
    description: 'Jadwal & Kegiatan',
    cardClass:
      'bg-gradient-to-br from-[#2EE6CE] via-[#0EA89B] to-[#087770] border-[#79F4E3]/80 shadow-[0_10px_24px_-6px_rgba(8,119,112,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(8,119,112,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(4,47,46,0.42)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <AgendaHarianIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'portofolio-guru',
    category: 'GURU_PEMBELAJARAN',
    title: 'Portofolio & PKG',
    description: 'Diklat, Supervisi & SKP',
    cardClass:
      'bg-gradient-to-br from-[#F59E0B] via-[#D97706] to-[#78350F] border-[#FDE68A]/80 shadow-[0_10px_24px_-6px_rgba(180,83,9,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(180,83,9,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(69,26,3,0.45)]',
    descClass: 'text-amber-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PortofolioGuruIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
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
      'bg-gradient-to-br from-[#FFE3B3] via-[#F7BE72] to-[#E59337] border-[#FFD38C]/90 shadow-[0_10px_24px_-6px_rgba(229,147,55,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(229,147,55,0.58)]',
    titleClass: 'text-[#2D1804]',
    descClass: 'text-[#4F2D0A] font-semibold',
    accentColor: 'rgba(255,255,255,0.42)',
    icon: <SuratIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'sppd',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'SPPD',
    description: 'Perjalanan Dinas',
    cardClass:
      'bg-gradient-to-br from-[#FDE68A] via-[#F59E0B] to-[#D97706] border-[#FEF3C7]/85 shadow-[0_10px_24px_-6px_rgba(217,119,6,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(217,119,6,0.58)]',
    titleClass: 'text-[#2D1804]',
    descClass: 'text-[#4F2D0A] font-semibold',
    accentColor: 'rgba(255,255,255,0.38)',
    icon: <SppdIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'proposal',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Proposal',
    description: 'Proposal Kegiatan Sekolah',
    cardClass:
      'bg-gradient-to-br from-[#34D399] via-[#059669] to-[#065F46] border-[#6EE7B7]/80 shadow-[0_10px_24px_-6px_rgba(5,150,105,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(5,150,105,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(2,44,34,0.45)]',
    descClass: 'text-emerald-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ProposalIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'notulen-rapat',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Notulen Rapat',
    description: 'Catatan & Arsip Rapat',
    cardClass:
      'bg-gradient-to-br from-[#67E8F9] via-[#0EA5E9] to-[#1D4ED8] border-[#BAE6FD]/85 shadow-[0_10px_24px_-6px_rgba(14,165,233,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(14,165,233,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.42)]',
    descClass: 'text-sky-50 font-medium',
    accentColor: 'rgba(255,255,255,0.25)',
    icon: <NotulenIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'sarpras',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Sarpras & Buku',
    description: 'Inventaris & Pustaka',
    cardClass:
      'bg-gradient-to-br from-[#5BD1FF] via-[#0284C7] to-[#075985] border-[#7DD3FC]/80 shadow-[0_10px_24px_-6px_rgba(7,89,133,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(7,89,133,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(7,25,65,0.4)]',
    descClass: 'text-sky-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <SarprasIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'layanan-arsip',
    category: 'TATA_USAHA_PERSURATAN',
    title: 'Piket & Arsip',
    description: 'Absen PTK, Tamu, UKS',
    cardClass:
      'bg-gradient-to-br from-[#FF7EB3] via-[#E11D74] to-[#9D174D] border-[#FBCFE8]/75 shadow-[0_10px_24px_-6px_rgba(157,23,77,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(157,23,77,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(65,10,30,0.42)]',
    descClass: 'text-pink-50 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <PiketArsipIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },

  // =========================================================================
  // 4. PENGATURAN & INFORMASI TERPADU
  // =========================================================================
  {
    id: 'pengaturan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengaturan',
    description: 'Identitas, Kop & Backup',
    cardClass:
      'bg-gradient-to-br from-[#8CF4FC] via-[#41D8EA] to-[#1EBED4] border-[#5BE7F5]/90 shadow-[0_10px_24px_-6px_rgba(30,190,212,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(30,190,212,0.58)]',
    titleClass: 'text-[#072636]',
    descClass: 'text-[#0D3D54] font-semibold',
    accentColor: 'rgba(255,255,255,0.42)',
    icon: <PengaturanIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'tarik-dapodik',
    category: 'PENGATURAN_INFORMASI',
    title: 'Tarik Data Dapodik',
    description: 'Sinkron Web Service',
    cardClass:
      'bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#1E3A8A] border-[#7DD3FC]/80 shadow-[0_10px_24px_-6px_rgba(2,132,199,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(2,132,199,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(12,45,72,0.45)]',
    descClass: 'text-sky-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <TarikDapodikIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'kalender-pendidikan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Kalender Pendidikan',
    description: 'Hari Efektif & Libur',
    cardClass:
      'bg-gradient-to-br from-[#2DD4BF] via-[#0D9488] to-[#115E59] border-[#99F6E4]/80 shadow-[0_10px_24px_-6px_rgba(13,148,136,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(13,148,136,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(4,47,46,0.42)]',
    descClass: 'text-teal-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <KalenderPendidikanIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'pengumuman',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pengumuman',
    description: 'Papan Informasi',
    cardClass:
      'bg-gradient-to-br from-[#FDA4AF] via-[#E11D48] to-[#9F1239] border-[#FECDD3]/80 shadow-[0_10px_24px_-6px_rgba(159,18,57,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(159,18,57,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(65,10,25,0.42)]',
    descClass: 'text-rose-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <PengumumanIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'link-terkait',
    category: 'PENGATURAN_INFORMASI',
    title: 'Link Terkait',
    description: 'Portal & Tautan Kerja',
    cardClass:
      'bg-gradient-to-br from-[#818CF8] via-[#4F46E5] to-[#312E81] border-[#A5B4FC]/80 shadow-[0_10px_24px_-6px_rgba(79,70,229,0.45)] hover:shadow-[0_16px_32px_-6px_rgba(79,70,229,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]',
    descClass: 'text-indigo-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <LinkTerkaitIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'manajemen-akun-guru',
    category: 'PENGATURAN_INFORMASI',
    title: 'Manajemen Akun',
    description: 'Akun Guru, TU & Staf',
    cardClass:
      'bg-gradient-to-br from-[#A1B6FF] via-[#6882F5] to-[#445AD4] border-[#C4D1FF]/80 shadow-[0_10px_24px_-6px_rgba(68,90,212,0.44)] hover:shadow-[0_16px_32px_-6px_rgba(68,90,212,0.58)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(20,28,85,0.4)]',
    descClass: 'text-indigo-50 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <ManajemenAkunIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'hak-akses',
    category: 'PENGATURAN_INFORMASI',
    title: 'Hak Akses Peran',
    description: 'Kontrol Menu & Izin',
    cardClass:
      'bg-gradient-to-br from-[#64748B] via-[#334155] to-[#0F172A] border-[#94A3B8]/75 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.46)] hover:shadow-[0_16px_32px_-6px_rgba(15,23,42,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.45)]',
    descClass: 'text-slate-200 font-medium',
    accentColor: 'rgba(255,255,255,0.22)',
    icon: <HakAksesIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
  },
  {
    id: 'laporan',
    category: 'PENGATURAN_INFORMASI',
    title: 'Pusat Laporan',
    description: 'Deadline Dinas & Rekap',
    cardClass:
      'bg-gradient-to-br from-[#3F588F] via-[#243B6E] to-[#132347] border-[#7C96D6]/75 shadow-[0_10px_24px_-6px_rgba(19,35,71,0.46)] hover:shadow-[0_16px_32px_-6px_rgba(19,35,71,0.6)]',
    titleClass: 'text-white drop-shadow-[0_1px_2px_rgba(10,18,40,0.45)]',
    descClass: 'text-sky-100 font-medium',
    accentColor: 'rgba(255,255,255,0.24)',
    icon: <LaporanIcon className="w-16 h-16 sm:w-[74px] sm:h-[74px]" />,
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
    'e-rapor',
    'absensi-ekskul',
    'agenda-harian',
    'portofolio-guru',
    'sarpras',
    'layanan-arsip',
    'kalender-pendidikan',
    'pengumuman',
    'link-terkait',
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
  onNavigateMenu: (menuId: AppMenuId) => void;
}

export const SchoolSummaryStrip: React.FC<SchoolSummaryStripProps> = ({
  summary,
  allowedMenuIds,
  onNavigateMenu,
}) => {
  if (!summary) return null;

  const canOpen = (id: AppMenuId) => !allowedMenuIds || allowedMenuIds.has(id);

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
      tone: 'border-slate-200 bg-white text-[#17325C]',
    },
    {
      id: 'guru',
      label: 'Guru & Tendik',
      value: summary.counts.teachers + summary.counts.tendik,
      meta: `${summary.counts.teachers} guru · ${summary.counts.tendik} tendik`,
      tone: 'border-slate-200 bg-white text-emerald-800',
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
          ? 'border-blue-200 bg-blue-50/70 text-[#1D63D8]'
          : 'border-slate-200 bg-white text-slate-900',
    },
    {
      id: 'nipd-validasi',
      label: 'Perlu Cek NIPD',
      value: summary.counts.nipdIssues,
      meta: `${summary.counts.mutationsTotal} mutasi tercatat`,
      tone:
        summary.counts.nipdIssues > 0
          ? 'border-amber-200 bg-amber-50/70 text-amber-900'
          : 'border-slate-200 bg-white text-slate-900',
    },
    {
      id: 'perangkat-pembelajaran',
      label: 'Perangkat Diajukan',
      value: summary.counts.materialsPendingApproval,
      meta: `${summary.counts.assignmentsTotal} tugas · ${summary.counts.raporCompleted} rapor`,
      tone:
        summary.counts.materialsPendingApproval > 0
          ? 'border-purple-200 bg-purple-50/70 text-purple-900'
          : 'border-slate-200 bg-white text-slate-900',
    },
    {
      id: 'laporan',
      label: 'Deadline Dinas',
      value: summary.counts.dinasUrgent,
      meta: `${summary.counts.agendasToday} agenda hari ini`,
      tone:
        summary.counts.dinasUrgent > 0
          ? 'border-rose-200 bg-rose-50/70 text-rose-800'
          : 'border-slate-200 bg-white text-slate-900',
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
          className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all hover:border-[#1D63D8]/50 hover:shadow-xs cursor-pointer ${card.tone}`}
        >
          <div className="text-[11px] font-bold text-slate-500 truncate">
            {card.label}
          </div>
          <div className="mt-0.5 text-xl font-extrabold tabular-nums">
            {card.value}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate tabular-nums">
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

  const categorySections = useMemo(() => {
    return MENU_CATEGORIES.map((cat) => ({
      meta: cat,
      items: items.filter((item) => item.category === cat.id),
    })).filter((section) => section.items.length > 0);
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
        className={`group relative overflow-hidden flex flex-col items-center justify-center text-center rounded-[20px] sm:rounded-[22px] border px-2.5 py-3 sm:px-4 sm:py-5 min-h-[108px] sm:min-h-[144px] ring-1 ring-inset ring-white/45 transition-all duration-200 ease-out hover:-translate-y-1 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 cursor-pointer ${
          item.cardClass
        } ${isSelected ? 'ring-2 ring-[#17325C]' : ''}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 w-36 h-24 rounded-full blur-2xl opacity-75 transition-opacity duration-200 group-hover:opacity-100"
          style={{ backgroundColor: item.accentColor }}
        />

        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="pointer-events-none absolute -top-5 -right-5 w-24 h-24 opacity-20 text-white"
          fill="none"
        >
          <circle cx="80" cy="40" r="36" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="80" cy="40" r="24" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="80" cy="40" r="12" stroke="currentColor" strokeWidth="1.4" />
        </svg>

        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="pointer-events-none absolute -bottom-3 -left-3 w-16 h-16 opacity-20 text-white"
          fill="none"
        >
          <path
            d="M0 70L35 35M0 56L28 28M0 42L21 21"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/0 via-white/15 to-white/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        />

        <div className="relative z-10 mb-1.5 sm:mb-2 scale-90 sm:scale-100 transition-transform duration-200 ease-out group-hover:scale-105 group-hover:-translate-y-0.5">
          {item.icon}
        </div>
        <span
          className={`relative z-10 text-[13px] sm:text-[15px] font-extrabold tracking-tight leading-snug ${item.titleClass}`}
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
      {/* Filter Kategori Navigasi (4 Pilar Administrasi) */}
      <div className="rounded-2xl bg-white/95 border border-slate-200/90 p-2 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-[#17325C] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Semua Kategori ({items.length})
          </button>
          {categorySections.map(({ meta, items: catItems }) => {
            const active = selectedCategory === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => setSelectedCategory(meta.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1D63D8] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CategoryIcon category={meta.id} className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.shortLabel}</span>
                <span className="tabular-nums opacity-80">({catItems.length})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Seksi Per Kategori */}
      <div className="space-y-6">
        {visibleSections.map(({ meta, items: catItems }) => (
          <div key={meta.id} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                >
                  <CategoryIcon category={meta.id} className="w-4 h-4" />
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#17325C] leading-tight">
                  {meta.label}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {catItems.map(renderCard)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
