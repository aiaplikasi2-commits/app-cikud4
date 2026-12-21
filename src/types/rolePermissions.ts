import type { StaffRole } from './auth';

export type MenuCategoryId =
  | 'KESISWAAN'
  | 'GURU_PEMBELAJARAN'
  | 'TATA_USAHA_PERSURATAN'
  | 'PENGATURAN_INFORMASI';

export type AppMenuId =
  // 1. Kesiswaan
  | 'siswa'
  | 'ppdb-spmb'
  | 'absen-siswa'
  | 'rekap-absensi'
  | 'mutasi-siswa'
  | 'nipd-validasi'
  | 'tanpa-nipd'
  | 'prestasi-pembinaan'
  | 'alumni-kelulusan'
  // 2. Guru & Pembelajaran
  | 'guru'
  | 'tendik'
  | 'pembagian-tugas'
  | 'perangkat-pembelajaran'
  | 'jurnal-mengajar'
  | 'jadwal-pelajaran'
  | 'penilaian-harian'
  | 'e-rapor'
  | 'import-nilai-rapor'
  | 'absensi-ekskul'
  | 'agenda-harian'
  | 'portofolio-guru'
  // 3. Tata Usaha & Persuratan
  | 'surat'
  | 'sppd'
  | 'proposal'
  | 'notulen-rapat'
  | 'sarpras'
  | 'layanan-arsip'
  // 4. Pengaturan & Informasi Terpadu
  | 'pengaturan'
  | 'tarik-dapodik'
  | 'kalender-pendidikan'
  | 'pengumuman'
  | 'papan-pengumuman'
  | 'link-terkait'
  | 'manajemen-akun-guru'
  | 'hak-akses'
  | 'laporan'
  | 'menu-unduh'
  | 'notifikasi-admin'
  | 'info-pendidikan-resmi';

export const ALL_MENU_IDS: AppMenuId[] = [
  'siswa',
  'ppdb-spmb',
  'absen-siswa',
  'rekap-absensi',
  'mutasi-siswa',
  'nipd-validasi',
  'tanpa-nipd',
  'prestasi-pembinaan',
  'alumni-kelulusan',
  'guru',
  'tendik',
  'pembagian-tugas',
  'perangkat-pembelajaran',
  'jurnal-mengajar',
  'jadwal-pelajaran',
  'penilaian-harian',
  'e-rapor',
  'import-nilai-rapor',
  'absensi-ekskul',
  'agenda-harian',
  'portofolio-guru',
  'surat',
  'sppd',
  'proposal',
  'notulen-rapat',
  'sarpras',
  'layanan-arsip',
  'pengaturan',
  'tarik-dapodik',
  'kalender-pendidikan',
  'pengumuman',
  'papan-pengumuman',
  'link-terkait',
  'manajemen-akun-guru',
  'hak-akses',
  'laporan',
  'menu-unduh',
  'notifikasi-admin',
  'info-pendidikan-resmi',
];

export type RoleCapabilityFlag =
  | 'canManageSettings'
  | 'canManageAccounts'
  | 'canManagePermissions'
  | 'canEditAcademic'
  | 'canEditStudents'
  | 'canEditOffice'
  | 'canApproveDocuments';

export interface RolePermissionProfile {
  role: StaffRole;
  label: string;
  description: string;
  allowedMenus: AppMenuId[];
  canManageSettings: boolean;
  canManageAccounts: boolean;
  canManagePermissions: boolean;
  canEditAcademic: boolean;
  canEditStudents: boolean;
  canEditOffice: boolean;
  canApproveDocuments: boolean;
}

export interface RolePermissionMatrix {
  roles: Record<StaffRole, RolePermissionProfile>;
  updatedAt: string;
  updatedBy: string;
  migratedFlags?: string[];
}

export const DEFAULT_ROLE_PERMISSION_PROFILES: Record<StaffRole, RolePermissionProfile> = {
  OPERATOR: {
    role: 'OPERATOR',
    label: 'Operator Sekolah',
    description:
      'Akses penuh seluruh modul administrasi, Dapodik, persuratan, akun, dan pengaturan sistem.',
    allowedMenus: ALL_MENU_IDS.filter((m) => m !== 'e-rapor'),
    canManageSettings: true,
    canManageAccounts: true,
    canManagePermissions: true,
    canEditAcademic: true,
    canEditStudents: true,
    canEditOffice: true,
    canApproveDocuments: true,
  },
  ADMIN_SISTEM: {
    role: 'ADMIN_SISTEM',
    label: 'Admin Sistem',
    description:
      'Administrator teknis penuh untuk pengelolaan sistem, hak akses, dan seluruh modul operasional.',
    allowedMenus: ALL_MENU_IDS.filter((m) => m !== 'e-rapor'),
    canManageSettings: true,
    canManageAccounts: true,
    canManagePermissions: true,
    canEditAcademic: true,
    canEditStudents: true,
    canEditOffice: true,
    canApproveDocuments: true,
  },
  KEPALA_SEKOLAH: {
    role: 'KEPALA_SEKOLAH',
    label: 'Kepala Sekolah',
    description:
      'Pemantauan menyeluruh sekolah, rekap kehadiran, penugasan guru, serta persetujuan perangkat pembelajaran dan dokumen.',
    allowedMenus: [
      'siswa',
      'ppdb-spmb',
      'absen-siswa',
      'rekap-absensi',
      'mutasi-siswa',
      'nipd-validasi',
      'prestasi-pembinaan',
      'alumni-kelulusan',
      'guru',
      'tendik',
      'pembagian-tugas',
      'perangkat-pembelajaran',
      'jurnal-mengajar',
      'jadwal-pelajaran',
      'penilaian-harian',
      'import-nilai-rapor',
      'absensi-ekskul',
      'agenda-harian',
      'portofolio-guru',
      'surat',
      'sppd',
      'proposal',
      'notulen-rapat',
      'sarpras',
      'layanan-arsip',
      'kalender-pendidikan',
      'pengumuman',
      'papan-pengumuman',
      'link-terkait',
      'info-pendidikan-resmi',
      'laporan',
      'menu-unduh',
      'notifikasi-admin',
    ],
    canManageSettings: false,
    canManageAccounts: false,
    canManagePermissions: false,
    canEditAcademic: false,
    canEditStudents: false,
    canEditOffice: false,
    canApproveDocuments: true,
  },
  TATA_USAHA: {
    role: 'TATA_USAHA',
    label: 'Tata Usaha',
    description:
      'Pengelolaan administrasi perkantoran, persuratan, SPPD, arsip, sarpras, mutasi, dan PPDB.',
    allowedMenus: [
      'siswa',
      'ppdb-spmb',
      'absen-siswa',
      'rekap-absensi',
      'mutasi-siswa',
      'nipd-validasi',
      'tanpa-nipd',
      'prestasi-pembinaan',
      'alumni-kelulusan',
      'guru',
      'tendik',
      'pembagian-tugas',
      'jadwal-pelajaran',
      'agenda-harian',
      'surat',
      'sppd',
      'proposal',
      'notulen-rapat',
      'sarpras',
      'layanan-arsip',
      'kalender-pendidikan',
      'pengumuman',
      'papan-pengumuman',
      'link-terkait',
      'info-pendidikan-resmi',
      'laporan',
      'menu-unduh',
    ],
    canManageSettings: false,
    canManageAccounts: false,
    canManagePermissions: false,
    canEditAcademic: false,
    canEditStudents: true,
    canEditOffice: true,
    canApproveDocuments: false,
  },
  GURU: {
    role: 'GURU',
    label: 'Guru / Wali Kelas',
    description:
      'Pengelolaan kelas binaan, absensi, jurnal mengajar, perangkat ajar, nilai harian, bank soal, e-Rapor, portofolio, dan layanan guru.',
    allowedMenus: [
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
    ],
    canManageSettings: false,
    canManageAccounts: false,
    canManagePermissions: false,
    canEditAcademic: true,
    canEditStudents: false,
    canEditOffice: false,
    canApproveDocuments: false,
  },
};
