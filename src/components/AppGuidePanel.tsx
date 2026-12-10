import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Database,
  GraduationCap,
  Layers,
  MessageCircle,
  Search,
  Settings,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import { ModalShell } from './ModalShell';

type GuideGroupId =
  | 'SEMUA'
  | 'ALUR'
  | 'SISWA_NIPD'
  | 'PTK_KARIR'
  | 'SURAT_SPPD'
  | 'OPERASIONAL'
  | 'DASHBOARD';

interface GuideSectionItem {
  id: string;
  group: Exclude<GuideGroupId, 'SEMUA'>;
  title: string;
  connectedTo: string[];
  steps: string[];
  notes?: string;
}

const GUIDE_TABS: Array<{ id: GuideGroupId; label: string }> = [
  { id: 'SEMUA', label: 'Semua' },
  { id: 'ALUR', label: 'Keterhubungan' },
  { id: 'SISWA_NIPD', label: 'Siswa & NIPD' },
  { id: 'PTK_KARIR', label: 'Guru & Tendik' },
  { id: 'SURAT_SPPD', label: 'Surat, SPPD & Notulen' },
  { id: 'OPERASIONAL', label: 'Absen, Piket & Sarpras' },
  { id: 'DASHBOARD', label: 'TV & Otomatisasi' },
];

const GUIDE_SECTIONS: GuideSectionItem[] = [
  {
    id: 'alur-terpadu',
    group: 'ALUR',
    title: '1. Alur Terpadu Antar Semua Menu',
    connectedTo: ['Pengaturan', 'Siswa', 'Guru & Tendik', 'Persuratan', 'Laporan', 'Dashboard TV'],
    steps: [
      'Lengkapi Pengaturan Sekolah lebih dulu (Nama Sekolah, Kota, Dinas, Alamat, Tahun Pelajaran, Kepala Sekolah, Operator, Logo, Kop, TTD, Stempel). Seluruh menu Surat, SPPD, Proposal AI, Notulen Rapat, Absen, dan Dashboard TV otomatis memakai identitas ini.',
      'Kelola Data Siswa atau impor Excel Dapodik. Data siswa terhubung langsung ke Menu Tanpa NIPD, NIPD & Validasi, Rekap Mutasi, Absen Siswa, Persuratan Siswa, Peminjaman Buku, Catatan UKS, dan Portal Mandiri Siswa.',
      'Kelola Data Guru & Tendik (termasuk SK Awal Bulan/Tahun & Tanggal Lahir). Sistem otomatis menghitung Masa Kerja & Estimasi Pensiun, lalu menghubungkannya ke Akun Guru, KGB, Surat Tugas, SPPD, Notulen Rapat, Peminjaman Buku, dan Piket PTK.',
      'Catat Agenda Harian, Pengumuman, Laporan Dinas, dan Sarpras. Seluruh pembaruan tampil otomatis di Beranda, Notifikasi Admin, Dashboard Informasi TV, dan Papan Pengumuman TV.',
    ],
  },
  {
    id: 'pengaturan-akun',
    group: 'ALUR',
    title: '2. Pengaturan Sekolah, Backup Lengkap & Akun Guru',
    connectedTo: ['Semua Kop & Nomor', 'Login Guru', 'Absen Siswa', 'Backup JSON & Cloud'],
    steps: [
      'Menu Pengaturan menyimpan identitas sekolah, pejabat penandatangan, aset kop/logo/TTD/stempel, Sinkronisasi Cloud tunggal, serta Cadangan Data (.json) yang mencakup seluruh modul (termasuk Siswa, Guru, Surat, SPPD, Proposal, Notulen, Mutasi, Pengumuman, Sarpras, dan Piket).',
      'Menu Manajemen Akun Guru menghubungkan akun login dengan profil PTK (validasi NIP), mengatur status aktif, reset password, dan memetakan wali kelas.',
      'Guru yang sudah dipetakan kelasnya otomatis hanya mengelola siswa dan absensi di kelasnya masing-masing, sementara pembaruan oleh guru mengirim pemberitahuan real-time ke Notifikasi Admin.',
    ],
  },
  {
    id: 'nipd-validasi',
    group: 'SISWA_NIPD',
    title: '3. Menu Tanpa NIPD, Generator NIPD & Validasi Dapodik',
    connectedTo: ['Tanpa NIPD', 'Data Siswa', 'Rekap Mutasi', 'Surat Diterima'],
    steps: [
      'Format standar generator NIPD baru adalah 10 digit TTTT-KK-NNNN (contoh: 2627-01-0001 untuk TA 2026/2027, kelas awal 01, urut 0001). NIPD bersifat permanen dan tidak berubah saat siswa naik kelas.',
      'NIPD lama kurang dari 10 digit (misal 9 digit 212201030 atau format pendek lainnya) tetap dinyatakan VALID selama berawalan kode tahun ajaran yang valid (2122, 2223, 2324, 2425, 2526, 2627, dst.).',
      'NIPD kosong, NIPD yang tidak berawalan tahun pelajaran valid, serta NIPD ganda antar siswa otomatis ditandai INVALID dan langsung masuk ke Menu Tanpa NIPD.',
      'Di Menu Tanpa NIPD tersedia filter kategori (Semua, Kosong, Non-TA/Invalid, Ganda), pratinjau nomor otomatis TTTT-KK-NNNN, penerbitan satuan maupun massal, serta pencatatan riwayat ke tab Buku Induk & Log Audit (nomor bekas tidak pernah dipakai ulang).',
    ],
  },
  {
    id: 'siswa-mutasi-portal',
    group: 'SISWA_NIPD',
    title: '4. Data Siswa, Rekap Mutasi & Portal Mandiri Siswa',
    connectedTo: ['Tanpa NIPD', 'NIPD & Validasi', 'Persuratan', 'Dashboard TV'],
    steps: [
      'Menu Data Siswa menampilkan daftar siswa aktif/mutasi, filter kelas & status NIPD, impor Excel Dapodik, kenaikan kelas massal, unduh Excel, kirim WA, dan pintasan buat surat langsung.',
      'Menu Rekap Mutasi memantau siswa masuk & keluar, terhubung otomatis dengan penomoran NIPD TTTT-KK-NNNN, penomoran surat 421.2/NO URUT/SDN.CU04/BULAN/TAHUN, Surat Ket. Diterima, dan Surat Pindah Sekolah.',
      'Saat Surat Ket. Diterima dibuat, siswa baru otomatis terdaftar dengan NIPD permanen; saat Surat Pindah Sekolah dibuat, siswa otomatis berstatus Keluar dan tercatat di Rekap Mutasi.',
      'Siswa login menggunakan NISN di Portal Siswa untuk memeriksa/memperbarui biodata sendiri secara aman (kolom resmi NIPD, NISN, dan Kelas tetap dikunci oleh Operator).',
    ],
  },
  {
    id: 'guru-tendik-karir',
    group: 'PTK_KARIR',
    title: '5. Data Guru, Tendik, KGB, Masa Kerja & Pensiun Otomatis',
    connectedTo: ['Akun Guru', 'Profil Guru', 'Laporan Dinas', 'Surat Tugas & SPPD'],
    steps: [
      'Isi Bulan & Tahun SK Awal Pertama pada formulir Guru/Tendik (jika kosong, sistem mencari TMT terawal). Masa Kerja dihitung otomatis dalam tahun dan bulan.',
      'Tanggal Lahir otomatis menghitung Bulan & Tahun Pensiun sesuai BUP (Guru/Kepala Sekolah 60 tahun, Tendik 58 tahun; lahir Desember jatuh tempo Januari tahun berikutnya).',
      'Riwayat KGB dan jadwal kenaikan gaji berikutnya terhubung otomatis ke Laporan Dinas dan Dashboard Informasi TV.',
    ],
  },
  {
    id: 'surat-sppd',
    group: 'SURAT_SPPD',
    title: '6. Format Nomor Surat Baku, Surat Tugas & SPPD',
    connectedTo: ['Pengaturan Kop/TTD', 'Data Siswa', 'Data Guru/Tendik', 'Mutasi & Brankas'],
    steps: [
      'Format baku nomor surat di seluruh menu (Surat Ket. Diterima, Pindah Sekolah, Surat Tugas, Surat Lain-lain, SPPD, Proposal, Notulen Rapat, Rekap Mutasi, dan Brankas Arsip) adalah 421.2/NO URUT/SDN.CU04/BULAN/TAHUN (contoh: 421.2/001/SDN.CU04/XII/2026) dengan pencegahan nomor ganda dan arsip otomatis.',
      'Menu Surat Tugas terhubung langsung ke Data Guru/Tendik dan Kepala Sekolah dari Pengaturan (beserta NIP, Pangkat/Golongan, dan Jabatan) untuk penerbitan surat tugas resmi.',
      'Menu SPPD memakai Kode Rekening default 5.1.2.88.88.8888.760 dengan kolom wajib bertanda (*). Data Halaman Belakang Bagian I & VI otomatis mengikuti isian Halaman Depan saat pratinjau maupun ekspor PDF.',
    ],
  },
  {
    id: 'proposal-notulen',
    group: 'SURAT_SPPD',
    title: '7. Proposal Otomatis AI & Notulen Rapat Resmi',
    connectedTo: ['Pengaturan Kop/Logo', 'Data Guru', 'Word (.docx) & PDF', 'Database Online'],
    steps: [
      'Menu Proposal Otomatis AI menyusun draf proposal resmi sekolah berdasarkan jenis, tujuan, latar belakang, penerima, dan anggaran opsional menggunakan identitas sekolah serta aset Kop/TTD/Stempel dari Pengaturan. Bab, tabel, RAB, ukuran kertas (A4/F4), dan font dapat diedit langsung lalu diunduh ke Word atau PDF.',
      'Menu Notulen Rapat mencatat hasil rapat lengkap (nomor otomatis 421.2/NO URUT/SDN.CU04/BULAN/TAHUN, hari/tanggal, waktu, tempat, Pimpinan Rapat, Notulis, Peserta dari Data Guru atau manual, pembahasan luas, keputusan, tindak lanjut, dan catatan).',
      'Seluruh arsip Proposal dan Notulen tersimpan aman di database online, dikelompokkan rapi (Notulen per Tahun & Bulan), serta mendukung cetak, Word (.docx), dan PDF (.pdf).',
    ],
  },
  {
    id: 'absen-piket-sarpras',
    group: 'OPERASIONAL',
    title: '8. Absen Siswa, Piket & Arsip & Sarpras',
    connectedTo: ['Data Siswa', 'Data Guru', 'Laporan Dinas', 'Dashboard TV'],
    steps: [
      'Absen Siswa mengikuti format Daftar Hadir Dapodik dengan 6 submenu: Absensi Kelas / Rombel, Absensi Ekstrakurikuler, Rekap Absensi Bulanan, Rekap Absensi Semester, Rekap Absensi Tahunan, serta Laporan dan Cetak Absensi (A4/F4 Landscape).',
      'Seluruh data Absensi terhubung ke Data Siswa, Data Guru (Wali Kelas & Pembina), Tahun Pelajaran, Semester, Portal Siswa, serta mendukung Impor & Ekspor Excel multi-sheet dan PDF otomatis tanpa mengisi hadir secara sepihak pada tanggal kosong.',
      'Piket & Arsip mencakup Absen PTK & Jadwal Piket (tampil langsung di Dashboard Informasi TV), Buku Tamu, Catatan UKS, dan Brankas Arsip Dokumen dengan generator nomor surat baku.',
      'Sarpras & Buku mencatat Inventaris Barang, Katalog Pustaka, dan Peminjaman Buku (terhubung ke Siswa/PTK serta tombol lapor barang rusak ke Laporan Dinas).',
      'Link Terkait menyimpan pintasan portal kerja penting sekolah untuk Operator dan Guru.',
    ],
  },
  {
    id: 'dashboard-otomatis',
    group: 'DASHBOARD',
    title: '9. Refresh Otomatis Dashboard, Notifikasi & Ekspor/WA',
    connectedTo: ['Beranda Operator/Guru', 'Dashboard TV', 'Papan Pengumuman TV', 'Notifikasi Admin'],
    steps: [
      'Dashboard Informasi TV, Papan Pengumuman TV, Pengingat Beranda, dan lencana Notifikasi Admin otomatis melakukan refresh berkala serta langsung diperbarui setiap ada penyimpanan data, perpindahan tab, atau koneksi kembali pulih.',
      'Laporan & Deadline Dinas menyediakan pengingat visual dan pengingat suara otomatis setiap 30 menit untuk laporan dinas yang belum selesai atau mendekati batas waktu.',
      'Seluruh menu dilengkapi ekspor Excel (.xlsx), PDF/Cetak, dan Bagikan ke WhatsApp untuk mempercepat pelaporan sekolah.',
    ],
  },
];

export const AppGuideContent: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const [group, setGroup] = useState<GuideGroupId>('SEMUA');
  const [query, setQuery] = useState('');

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_SECTIONS.filter((sec) => {
      if (group !== 'SEMUA' && sec.group !== group) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.connectedTo.some((c) => c.toLowerCase().includes(q)) ||
        sec.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [group, query]);

  return (
    <div className="space-y-4">
      {/* Peta Keterhubungan Singkat */}
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/90 via-white to-emerald-50/70 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#1D63D8] text-white flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Panduan Aplikasi Lengkap (Semua Menu Saling Terhubung)
            </h3>
            <p className="text-xs text-slate-600">
              Satu basis data sekolah untuk Operator, Guru, Siswa, dan Layar Informasi TV.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <div className="rounded-xl border border-blue-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <Settings className="w-3.5 h-3.5 text-[#1D63D8]" />
              <span>Pusat Identitas</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Pengaturan Sekolah <ArrowRight className="inline w-3 h-3" /> Kop Surat, SPPD, Absen, Beranda &amp; TV.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
              <span>Siklus Siswa</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Siswa <ArrowRight className="inline w-3 h-3" /> NIPD, Mutasi, Surat, Absen &amp; Portal Siswa.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
              <span>Karir PTK</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Guru/Tendik <ArrowRight className="inline w-3 h-3" /> Masa Kerja, Pensiun, KGB, SPPD &amp; Piket.
            </p>
          </div>
          <div className="rounded-xl border border-rose-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <Tv className="w-3.5 h-3.5 text-rose-600" />
              <span>Siaran Otomatis</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Agenda, Pengumuman &amp; Dinas <ArrowRight className="inline w-3 h-3" /> Refresh otomatis TV &amp; Beranda.
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Pencarian Panduan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari panduan menu (misal: NIPD, pensiun, KGB, SPPD, TV, WhatsApp)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {GUIDE_TABS.map((t) => {
            const active = group === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setGroup(t.id)}
                className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#17325C] border-[#17325C] text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Daftar Bab Panduan */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
        {filteredSections.map((sec) => (
          <article
            key={sec.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#17325C] leading-snug">
                {sec.title}
              </h4>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {sec.connectedTo.map((linkLabel) => (
                <span
                  key={linkLabel}
                  className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[10px] font-bold text-[#1D63D8]"
                >
                  {linkLabel}
                </span>
              ))}
            </div>

            <ol className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-decimal pl-4">
              {sec.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </article>
        ))}
      </div>

      {filteredSections.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
          Panduan untuk kata kunci tersebut tidak ditemukan.
        </div>
      )}

      {/* Ringkasan Fitur Bantuan Cepat */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <Database className="w-4 h-4 text-[#1D63D8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Database Tunggal</p>
            <p className="text-[11px] text-slate-600">
              Data sekolah tersinkron otomatis ke Cloud agar sama di semua perangkat.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Hak Akses Aman</p>
            <p className="text-[11px] text-slate-600">
              Operator penuh, Guru sesuai kelas, Siswa khusus biodatanya sendiri.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Ekspor &amp; Kirim WA</p>
            <p className="text-[11px] text-slate-600">
              Unduh laporan Excel (.xlsx) atau kirim ringkasan langsung ke WhatsApp.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AppGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AppGuideModal: React.FC<AppGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Panduan Aplikasi Lengkap"
      subtitle="Alur terpadu administrasi sekolah dari Pengaturan hingga Dashboard Informasi."
      titleId="app-guide-modal-title"
      maxWidthClass="max-w-4xl"
      headerIcon={
        <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-[#1D63D8] flex items-center justify-center">
          <BookOpen className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
          >
            Tutup Panduan
          </button>
        </div>
      }
    >
      <AppGuideContent compact />
    </ModalShell>
  );
};
