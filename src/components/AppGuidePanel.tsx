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
  { id: 'SURAT_SPPD', label: 'Surat, SPPD & Proposal' },
  { id: 'OPERASIONAL', label: 'Absen, BOS & Arsip' },
  { id: 'DASHBOARD', label: 'TV & Otomatisasi' },
];

const GUIDE_SECTIONS: GuideSectionItem[] = [
  {
    id: 'alur-terpadu',
    group: 'ALUR',
    title: '1. Alur Terpadu Antar Semua Menu',
    connectedTo: ['Pengaturan', 'Siswa', 'Guru & Tendik', 'Surat', 'Laporan', 'Dashboard TV'],
    steps: [
      'Lengkapi Pengaturan Sekolah lebih dulu (Nama Sekolah, Kota, Dinas, Alamat, Tahun Pelajaran, Kepala Sekolah, Operator, Logo, Kop, TTD, Stempel). Semua menu surat, SPPD, absen, dan dashboard TV otomatis memakai data ini.',
      'Kelola Data Siswa atau impor file Dapodik. Data siswa langsung terhubung ke NIPD & Validasi, Rekap Mutasi, Absen Siswa, Surat Keterangan Siswa, dan Portal Login Siswa.',
      'Kelola Data Guru & Tendik (termasuk SK Awal Bulan/Tahun & Tanggal Lahir). Sistem otomatis menghitung Masa Kerja & Estimasi Pensiun, lalu menghubungkannya ke Akun Guru, KGB, Surat Tugas, SPPD, dan Piket PTK.',
      'Catat Agenda Harian, Pengumuman, Laporan Dinas, Keuangan BOS, dan Sarpras. Seluruh pembaruan tampil otomatis di Pengingat Beranda, Dashboard Informasi TV, dan Papan Pengumuman TV.',
    ],
  },
  {
    id: 'pengaturan-akun',
    group: 'ALUR',
    title: '2. Pengaturan Sekolah, Cloud Sync & Akun Guru',
    connectedTo: ['Semua Kop Surat', 'Login Guru', 'Absen Siswa', 'Backup JSON'],
    steps: [
      'Menu Pengaturan menyimpan identitas sekolah, pejabat penandatangan, file kop/TTD/stempel, sekaligus Cadangan Data (Backup/Restore JSON) dan Sinkronisasi Cloud tunggal sekolah.',
      'Menu Akun Guru digunakan Operator untuk membuat akun login per guru (otomatis terhubung ke profil PTK), mengatur status aktif, reset password, dan memetakan kelas/rombel wali kelas.',
      'Guru yang sudah memilih kelas di Profil atau dipetakan Operator otomatis hanya mengelola siswa dan absensi di kelasnya masing-masing, sementara setiap pembaruan oleh guru mengirim pemberitahuan ke Notifikasi Admin.',
    ],
  },
  {
    id: 'nipd-validasi',
    group: 'SISWA_NIPD',
    title: '3. Menu Tanpa NIPD, Generator NIPD & Validasi Dapodik',
    connectedTo: ['Tanpa NIPD', 'Data Siswa', 'Rekap Mutasi', 'Surat Diterima'],
    steps: [
      'Format standar NIPD baru adalah 9 digit TTTT-KK-NNN (contoh: 2627-01-001 untuk TA 2026/2027, kelas awal 01, urut 001). NIPD bersifat permanen dan tidak berubah saat siswa naik kelas.',
      'Data NIPD lama 9 digit yang diawali tahun pelajaran valid (misal 2122, 2223, 2324, 2425, 2526 dst.) tetap dianggap VALID.',
      'NIPD kosong, panjang selain 9 digit, tidak berawalan tahun ajaran yang valid (misal hanya tahun kalender atau kode acak), serta NIPD ganda antar siswa otomatis ditandai INVALID.',
      'Menu Tanpa NIPD kini menampung seluruh siswa bermasalah NIPD (Kosong, Non-Tahun Ajaran / Format Invalid, dan NIPD Ganda) lengkap dengan filter kategori, pratinjau penomoran otomatis TTTT-KK-NNN, penerbitan 1 klik, maupun penerbitan massal.',
      'Setiap perbaikan NIPD/NISN wajib menyertakan alasan untuk dicatat di tab Buku Induk & Log Audit, dan nomor bekas tidak pernah dipakai ulang.',
    ],
  },
  {
    id: 'siswa-mutasi-portal',
    group: 'SISWA_NIPD',
    title: '4. Data Siswa, Rekap Mutasi & Portal Mandiri Siswa',
    connectedTo: ['Tanpa NIPD', 'NIPD & Validasi', 'Persuratan', 'Dashboard TV'],
    steps: [
      'Menu Siswa menampilkan seluruh siswa aktif/mutasi lengkap dengan filter Tanpa NIPD, impor Excel Dapodik, tambah/edit, unduh Excel, bagikan WA, dan pintasan buat surat langsung.',
      'Menu Rekap Mutasi memantau siswa masuk dan keluar, serta terhubung langsung dengan NIPD TTTT-KK-NNN, Surat Keterangan Diterima, dan Surat Pindah Sekolah.',
      'Siswa dapat login menggunakan NISN di Portal Siswa untuk melihat dan memperbarui biodatanya sendiri yang langsung tersimpan ke database sekolah (kolom resmi NIPD, NISN, dan Kelas tetap dikunci oleh Operator; siswa tidak bisa melihat data siswa lain).',
    ],
  },
  {
    id: 'guru-tendik-karir',
    group: 'PTK_KARIR',
    title: '5. Data Guru, Tendik, KGB, Masa Kerja & Pensiun Otomatis',
    connectedTo: ['Akun Guru', 'Profil Guru', 'Laporan Dinas', 'Surat & SPPD'],
    steps: [
      'Isi Bulan & Tahun SK Awal Pertama pada formulir Guru atau Tendik (jika kosong, sistem mencari SK terawal dari TMT Pengangkatan / CPNS / SK Awal). Masa Kerja terhitung otomatis secara real-time dalam tahun & bulan.',
      'Isi Tanggal Lahir untuk menentukan Bulan & Tahun Pensiun otomatis (Batas Usia Pensiun: Guru/Kepala Sekolah 60 tahun, Tendik 58 tahun; lahir bulan Desember otomatis jatuh pada Januari tahun berikutnya).',
      'Kelola riwayat KGB pada detail PTK atau Profil KGB. Jadwal KGB yang mendekati atau jatuh tempo otomatis muncul di Laporan Dinas dan Dashboard Informasi TV.',
    ],
  },
  {
    id: 'surat-sppd',
    group: 'SURAT_SPPD',
    title: '6. Persuratan Sekolah, Surat Tugas & SPPD',
    connectedTo: ['Pengaturan Kop/TTD', 'Data Siswa', 'Data Guru/Tendik', 'Mutasi & Dinas'],
    steps: [
      'Menu Surat mendukung 4 sub menu resmi: Surat Ket. Diterima (otomatis mendaftarkan siswa baru + NIPD permanen), Surat Keterangan Pindah Sekolah (otomatis memperbarui status mutasi), Surat Tugas (tersinkron dengan Data Guru/Tendik & Kepala Sekolah), dan Surat Lain-lain.',
      'Format baku nomor surat di seluruh menu (Surat, SPPD, Proposal, dan Mutasi Siswa) adalah 421.2/001/SDN.CU04/XII/2026 (421.2/No.Urut/Kode Sekolah/Bulan Romawi/Tahun). Setiap dokumen otomatis diperiksa anti-ganda dan tersimpan ke Arsip.',
      'Menu SPPD menggunakan Kode Rekening default 5.1.2.88.88.8888.760 dengan isian wajib bertanda (*). Data Halaman Belakang Bagian I & VI otomatis mengikuti isian Halaman Depan saat pratinjau maupun ekspor PDF.',
    ],
  },
  {
    id: 'proposal-otomatis-ai',
    group: 'SURAT_SPPD',
    title: '7. Proposal Otomatis AI (Word & PDF)',
    connectedTo: ['Pengaturan Sekolah', 'Kop/TTD/Stempel', 'Riwayat Online'],
    steps: [
      'Menu Proposal menyusun draf proposal resmi sekolah secara otomatis dengan AI berdasarkan jenis/judul, tujuan, latar belakang, penerima, dan rincian anggaran opsional tanpa mengarang identitas sekolah atau angka fiktif.',
      'Identitas sekolah, kop surat, kepala sekolah, NIP, tanda tangan digital, dan stempel diambil otomatis dari Pengaturan. Jika ada kolom yang belum lengkap, Operator bisa melengkapinya khusus untuk dokumen tersebut tanpa mengubah data utama Pengaturan.',
      'Edit isi bab, paragraf, tabel, RAB, ukuran kertas (A4/F4), margin, font, serta pratinjau dokumen secara langsung tanpa menghilangkan suntingan manual, lalu simpan ke database online dan unduh sebagai Word (.docx) atau PDF (.pdf).',
    ],
  },
  {
    id: 'notulen-rapat',
    group: 'SURAT_SPPD',
    title: '7b. Notulen Rapat Resmi & Arsip Tahun/Bulan',
    connectedTo: ['Pengaturan Kop/Logo', 'Data Guru', 'Word & PDF', 'Database Online'],
    steps: [
      'Menu Notulen Rapat menyediakan formulir rapat lengkap (Nomor Notulen otomatis, Hari/Tanggal, Waktu, Tempat, Pimpinan Rapat, Notulis, Peserta Rapat, Judul/Agenda, Pembahasan luas, Keputusan, Tindak Lanjut, dan Catatan Tambahan).',
      'Nama Pimpinan Rapat, Notulis, dan Daftar Peserta dapat dipilih langsung dari Data Guru atau ditambahkan secara manual untuk peserta luar.',
      'Setelah disimpan, dokumen otomatis disusun dengan Kop & Logo dari Pengaturan serta kolom tanda tangan Pimpinan Rapat & Notulis, tersimpan di database online, terkelompok per Tahun & Bulan, serta siap dicetak atau diunduh ke Word (.docx) dan PDF (.pdf).',
    ],
  },
  {
    id: 'absen-piket-keuangan-sarpras',
    group: 'OPERASIONAL',
    title: '8. Absen Siswa, Piket & Arsip, Keuangan BOS & Sarpras',
    connectedTo: ['Data Siswa', 'Data Guru', 'Laporan Dinas', 'Dashboard TV'],
    steps: [
      'Absen Siswa terbagi menjadi Absen Harian dan Rekap Bulanan per rombel, terhubung langsung dengan daftar siswa aktif dan wali kelas, serta bisa diekspor ke PDF, Excel, dan WhatsApp.',
      'Piket & Arsip mencakup Absen Kehadiran PTK & Jadwal Guru Piket (tampil langsung di Dashboard Informasi TV), Buku Tamu, Catatan UKS, dan Arsip Dokumen Sekolah.',
      'Keuangan BOS mencatat BKU Penerimaan & Belanja serta Realisasi Anggaran; Sarpras & Buku mencatat Inventaris Barang, Katalog Pustaka, dan Peminjaman Buku. Keduanya dapat diekspor ke Excel, dibagikan ke WA, dan ditautkan ke Laporan Dinas.',
      'Link Terkait menyimpan pintasan portal kerja penting sekolah (Dapodik, VervalPD, ARKAS, Info GTK, dll.) untuk Operator dan Guru.',
    ],
  },
  {
    id: 'dashboard-otomatis',
    group: 'DASHBOARD',
    title: '9. Refresh Otomatis Dashboard, Notifikasi & Ekspor/WA',
    connectedTo: ['Beranda Operator/Guru', 'Dashboard TV', 'Papan Pengumuman TV', 'Notifikasi Admin'],
    steps: [
      'Dashboard Informasi TV, Papan Pengumuman TV, Pengingat Agenda di Beranda, dan lencana Notifikasi Admin melakukan refresh otomatis berkala serta langsung diperbarui setiap kali data disimpan, tab dibuka kembali, atau koneksi pulih.',
      'Laporan & Deadline Dinas menampilkan pengingat visual dan pengingat suara otomatis berkala setiap 30 menit untuk dokumen dinas yang belum selesai atau mendekati batas waktu.',
      'Setiap menu kini dilengkapi tombol Unduh (.xlsx) dan Bagikan ke WhatsApp (WA) untuk mempercepat pelaporan ke kepala sekolah, guru, orang tua, maupun pengawas.',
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
