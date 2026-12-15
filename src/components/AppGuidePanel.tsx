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
  | 'KESISWAAN'
  | 'GURU_AKADEMIK'
  | 'TATA_USAHA'
  | 'LAPORAN_TV';

interface GuideSectionItem {
  id: string;
  group: Exclude<GuideGroupId, 'SEMUA'>;
  title: string;
  connectedTo: string[];
  steps: string[];
}

const GUIDE_TABS: Array<{ id: GuideGroupId; label: string }> = [
  { id: 'SEMUA', label: 'Semua' },
  { id: 'ALUR', label: '4 Pilar & Peran' },
  { id: 'KESISWAAN', label: '1. Kesiswaan' },
  { id: 'GURU_AKADEMIK', label: '2. Guru & Pembelajaran' },
  { id: 'TATA_USAHA', label: '3. Tata Usaha & Surat' },
  { id: 'LAPORAN_TV', label: '4. Pengaturan & Laporan' },
];

const GUIDE_SECTIONS: GuideSectionItem[] = [
  {
    id: 'struktur-terpadu',
    group: 'ALUR',
    title: '1. Empat Kategori Menu & Basis Data Tunggal',
    connectedTo: [
      '1. Kesiswaan',
      '2. Guru & Pembelajaran',
      '3. Tata Usaha & Persuratan',
      '4. Pengaturan & Informasi Terpadu',
    ],
    steps: [
      'Seluruh administrasi sekolah terorganisir dalam 4 kategori utama yang berbagi satu basis data terpadu.',
      'Identitas pada Pengaturan (Nama Sekolah, Kota, Dinas, Tahun Pelajaran, Kepala Sekolah, Operator, Kop, TTD, Stempel) otomatis dipakai di Surat, SPPD, Proposal, Notulen, Absen, e-Rapor, Pusat Laporan, Menu Unduh, dan Dashboard TV.',
      'Beranda menampilkan daftar menu navigasi yang bersih per kategori, sedangkan seluruh ekspor Excel, PDF, Word, cetak, dan kirim WhatsApp terpusat di Menu Unduh.',
    ],
  },
  {
    id: 'peran-hak-akses',
    group: 'ALUR',
    title: '2. Lima Peran Staf, Hak Akses Peran & Portal Siswa',
    connectedTo: ['Manajemen Akun', 'Hak Akses Peran', 'Portal Siswa', 'Dashboard TV'],
    steps: [
      'Sistem mendukung 5 peran staf: Operator Sekolah, Admin Sistem, Kepala Sekolah (monitoring & persetujuan perangkat ajar), Tata Usaha (persuratan, SPPD, mutasi, PPDB, sarpras), serta Guru / Wali Kelas (kelas binaan & ekskul).',
      'Menu Hak Akses Peran mengatur daftar menu yang tampil serta izin edit/persetujuan untuk tiap peran secara langsung dan sinkron dengan keamanan server.',
      'Siswa masuk memakai NISN di Portal Siswa untuk memeriksa absensi, nilai/rapor, dan memperbarui biodata mandiri tanpa mengubah kolom resmi Operator.',
    ],
  },
  {
    id: 'ppdb-siswa-mutasi-alumni',
    group: 'KESISWAAN',
    title: '3. PPDB / SPMB, Data Induk Siswa, Mutasi & Alumni',
    connectedTo: ['PPDB / SPMB', 'Data Induk Siswa', 'Mutasi Siswa', 'Alumni & Kelulusan'],
    steps: [
      'Pendaftar pada PPDB / SPMB yang diterima dapat langsung dipindahkan ke Data Induk Siswa lengkap dengan penerbitan NIPD otomatis.',
      'Data Induk Siswa terhubung dengan Mutasi Siswa (Surat Ket. Diterima & Pindah Sekolah), Prestasi & Pembinaan, serta Alumni & Kelulusan (otomatis menampung siswa berstatus LULUS).',
      'Impor/ekspor Excel Dapodik, kenaikan kelas massal, dan penelusuran riwayat mutasi menjaga arsip siswa lama tetap tersimpan aman.',
    ],
  },
  {
    id: 'nipd-validasi',
    group: 'KESISWAAN',
    title: '4. NIPD & Validasi serta Tanpa NIPD',
    connectedTo: ['Tanpa NIPD', 'NIPD & Validasi', 'Data Induk Siswa', 'Mutasi Siswa'],
    steps: [
      'Generator NIPD baru memakai format 10 digit TTTT-KK-NNNN (contoh: 2627-01-0001) dan bersifat permanen saat siswa naik kelas.',
      'NIPD lama kurang dari 10 digit (misal 9 digit 212201030) tetap VALID selama berawalan kode tahun ajaran yang sesuai.',
      'Hanya NIPD kosong, NIPD dengan awalan bukan tahun ajaran, dan NIPD ganda yang ditandai INVALID untuk diperbaiki satuan maupun massal di Tanpa NIPD.',
    ],
  },
  {
    id: 'absensi-rekap-dapodik',
    group: 'KESISWAAN',
    title: '5. Absensi Siswa & Rekap Absensi Format Dapodik',
    connectedTo: ['Absensi Siswa', 'Rekap Absensi', 'Absensi Ekskul', 'e-Rapor & Nilai'],
    steps: [
      'Format Daftar Hadir Siswa (H, S, I, A) mengikuti susunan tabel Dapodik dengan kode identitas sekolah, rombel, semester, dan wali kelas otomatis.',
      'Tersedia input harian satu per satu maupun massal serta Rekap Absensi Bulanan, Semester, dan Tahunan tanpa mengisi hadir otomatis pada tanggal kosong.',
      'Ekspor Excel multi-sheet dan PDF Landscape (A4/F4) siap cetak tersedia terpusat melalui Menu Unduh, serta rekap ketidakhadiran kelas dan ekskul langsung terhubung ke e-Rapor & Nilai.',
    ],
  },
  {
    id: 'ptk-tugas-perangkat-jadwal-rapor',
    group: 'GURU_AKADEMIK',
    title: '6. Data Guru, Pembagian Tugas, Perangkat, Jurnal, Nilai & Portofolio Guru',
    connectedTo: [
      'Data Guru & Tendik',
      'Pembagian Tugas',
      'Perangkat Ajar',
      'Jurnal Mengajar',
      'Nilai & Bank Soal',
      'e-Rapor & Nilai',
      'Portofolio & PKG',
    ],
    steps: [
      'Data Guru & Tendik menghitung Masa Kerja, jadwal KGB, serta estimasi Pensiun BUP (60 tahun Guru/KS, 58 tahun Tendik) secara otomatis.',
      'Pembagian Tugas menghubungkan Guru, Wali Kelas, Mapel, dan Pembina Ekskul ke Jadwal Pelajaran serta menu Perangkat Ajar (TP/ATP, Modul Ajar, Prota, Promes) yang dapat diajukan dan disetujui Kepala Sekolah.',
      'Jurnal Mengajar Harian merekam KBM per tanggal dan jam pelajaran, dapat menarik materi dari Perangkat Ajar serta data H/S/I/A langsung dari Absensi Siswa, lengkap dengan verifikasi Kepala Sekolah dan cetak lembar tanda tangan.',
      'Nilai & Bank Soal menyediakan buku nilai Formatif/Sumatif harian yang otomatis menghitung nilai akhir lalu mengirimkannya ke e-Rapor lewat tombol Sinkron ke e-Rapor, ditambah arsip Bank Soal & Kisi-Kisi.',
      'Portofolio & PKG mencatat Diklat/PMM (hitung JP otomatis), Supervisi Akademik, Karya Inovasi, dan SKP/PKG; guru juga dapat meminjam buku pustaka dan melapor kerusakan sarana kelas melalui menu Sarpras & Buku.',
    ],
  },
  {
    id: 'surat-sppd-proposal-notulen',
    group: 'TATA_USAHA',
    title: '7. Persuratan Baku, SPPD, Proposal & Notulen Rapat',
    connectedTo: ['Surat', 'SPPD', 'Proposal', 'Notulen Rapat'],
    steps: [
      'Penomoran surat di Surat, SPPD, Proposal, Notulen, Mutasi, dan Brankas memakai format baku 421.2/NO URUT/SDN.CU04/BULAN/TAHUN dengan pencegahan nomor ganda.',
      'SPPD menggunakan Kode Rekening default 5.1.2.88.88.8888.760 dengan sinkronisasi otomatis isian Halaman Depan ke Halaman Belakang Bagian I & VI.',
      'Proposal dan Notulen Rapat memakai Kop/TTD/Stempel dari Pengaturan dan hasil ekspor Word (.docx), PDF, cetak, maupun bagikan WhatsApp dapat diambil dari Menu Unduh.',
    ],
  },
  {
    id: 'sarpras-piket-kalender',
    group: 'TATA_USAHA',
    title: '8. Sarpras & Buku, Piket & Arsip, serta Kalender Pendidikan',
    connectedTo: ['Sarpras & Buku', 'Piket & Arsip', 'Kalender Pendidikan', 'Agenda Harian'],
    steps: [
      'Sarpras & Buku mengelola inventaris barang, katalog pustaka, peminjaman buku Siswa/PTK, serta pelaporan kerusakan ke Pusat Laporan.',
      'Piket & Arsip mencakup Absen PTK, Jadwal Piket (tampil di Dashboard TV), Buku Tamu, Catatan UKS, dan Brankas Arsip Dokumen.',
      'Kalender Pendidikan (hari efektif, libur, kegiatan sekolah) tersinkron otomatis ke Agenda Harian.',
    ],
  },
  {
    id: 'pengaturan-laporan-tv',
    group: 'LAPORAN_TV',
    title: '9. Pengaturan Backup, Menu Unduh, Pusat Laporan & Dashboard TV',
    connectedTo: ['Pengaturan', 'Menu Unduh', 'Pusat Laporan', 'Pengumuman & TV', 'Notifikasi Admin'],
    steps: [
      'Pengaturan menyediakan Cadangan JSON lengkap seluruh modul serta Sinkronisasi Cloud ke Firestore.',
      'Menu Unduh memusatkan seluruh tombol Unduh Excel (.xlsx), PDF, Word (.docx), Cetak, dan Bagikan ke WhatsApp agar tiap halaman kerja tetap fokus dan ringkas.',
      'Pusat Laporan menggabungkan Monitor Deadline Dinas (beserta pengingat suara tiap 30 menit) dan Rekap Terpadu lintas kategori.',
      'Laporan dinas yang sudah berstatus Selesai atau Sudah Dikirim tetap tercatat di Pusat Laporan namun otomatis dihilangkan dari Dashboard Informasi TV agar layar hanya menampilkan tugas aktif.',
    ],
  },
  {
    id: 'tarik-dapodik-radmin',
    group: 'LAPORAN_TV',
    title: '10. Tarik Data Dapodik (Radmin VPN, Local Bridge & Backup)',
    connectedTo: ['Tarik Data Dapodik', 'Data Induk Siswa', 'Data Guru & Tendik', 'Pengaturan'],
    steps: [
      'Pilih mode Radmin VPN (seperti e-Rapor) lalu masukkan IP virtual Radmin komputer Dapodik (26.x.x.x), Port 5774, NPSN, dan Token dari menu Pengaturan → Web Service di Dapodik.',
      'Jika server aplikasi berjalan di PC/VPS yang ikut login Radmin VPN, klik Simpan Koneksi lalu Tes Koneksi langsung. Jika mengakses dari aplikasi Cloud, centang opsi Teruskan lewat agen PC Radmin VPN, unduh dapodik-bridge.mjs, lalu jalankan "node dapodik-bridge.mjs" (Node.js v18+) di salah satu PC yang login Radmin VPN.',
      'Untuk komputer Dapodik lokal tanpa Radmin VPN (127.0.0.1 / LAN), gunakan mode Local Bridge dengan skrip dapodik-bridge.mjs yang sama.',
      'Penarikan 5 endpoint resmi (Sekolah, Rombel, GTK, Peserta Didik, Pengguna) masuk ke Pratinjau terlebih dahulu. Klik Simpan ke Database untuk sinkronisasi aman tanpa menghapus data manual maupun dokumen KK/Akta; snapshot backup otomatis dibuat dan dapat dipulihkan dari tab Riwayat & Backup.',
    ],
  },
  {
    id: 'pusat-informasi-resmi',
    group: 'LAPORAN_TV',
    title: '11. Pusat Informasi Pendidikan Resmi (PIP, BOS/BOSP, JDIH & Cek Otomatis)',
    connectedTo: ['Info Pendidikan Resmi', 'Tarik Data Dapodik', 'Agenda Harian', 'Menu Unduh'],
    steps: [
      'Gunakan tombol REFRESH INFORMASI TERBARU untuk menghubungi 16 portal resmi pemerintah (.go.id dan BAN-PDM) secara langsung tanpa mengambil sumber dari blog atau media sosial.',
      'Tab Khusus PIP memisahkan ketentuan jadwal nasional dari pengumuman tahapan/daerah dan cek rekening individu di SIPINTAR; tab Khusus BOS/BOSP & ARKAS menampilkan Juknis terbaru, perbandingan perubahan aturan, komponen dana, dan batas pelaporan.',
      'Fitur Tanya Sumber Resmi menjawab pertanyaan berbahasa sehari-hari dengan kutipan dokumen resmi terpisah dari ringkasan AI, sekaligus menandai status aturan (Informasi Baru, Pembaruan Informasi, Masih Berlaku, Sudah Diganti, Dicabut, atau Belum Dapat Dipastikan Statusnya).',
      'Operator/KS/TU dapat mengatur jadwal pemeriksaan otomatis server (6 jam, 12 jam, atau harian) serta menyalakan notifikasi info baru yang muncul di Beranda.',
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
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/90 via-white to-emerald-50/70 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#1D63D8] text-white flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#17325C]">
              Panduan Aplikasi Terpadu
            </h3>
            <p className="text-xs text-slate-600">
              Satu basis data sekolah untuk Operator, Kepala Sekolah, TU, Guru, Siswa, dan Layar TV.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <div className="rounded-xl border border-blue-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <GraduationCap className="w-3.5 h-3.5 text-[#1D63D8]" />
              <span>1. Kesiswaan</span>
            </div>
            <p className="text-[11px] text-slate-600">
              PPDB <ArrowRight className="inline w-3 h-3" /> Siswa, NIPD, Absen, Mutasi &amp; Alumni.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <CalendarClock className="w-3.5 h-3.5 text-emerald-600" />
              <span>2. Guru &amp; Belajar</span>
            </div>
            <p className="text-[11px] text-slate-600">
              PTK <ArrowRight className="inline w-3 h-3" /> Tugas, Perangkat, Jadwal, e-Rapor &amp; Ekskul.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <Settings className="w-3.5 h-3.5 text-amber-600" />
              <span>3. Tata Usaha</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Surat Baku <ArrowRight className="inline w-3 h-3" /> SPPD, Proposal, Notulen, Sarpras &amp; Piket.
            </p>
          </div>
          <div className="rounded-xl border border-rose-200/80 bg-white p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#17325C]">
              <Tv className="w-3.5 h-3.5 text-rose-600" />
              <span>4. Pengaturan &amp; Info</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Kalender, Dapodik &amp; Hak Akses <ArrowRight className="inline w-3 h-3" /> Pusat Laporan &amp; TV.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari panduan (misal: PPDB, NIPD, Dapodik, e-Rapor, Hak Akses, SPPD)..."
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

            <p className="text-[11px] font-semibold text-[#1D63D8] leading-snug">
              {sec.connectedTo.join(' · ')}
            </p>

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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <Database className="w-4 h-4 text-[#1D63D8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Database &amp; Cloud Sync</p>
            <p className="text-[11px] text-slate-600">
              Seluruh modul memakai satu database sekolah dan siap cadangan JSON/Cloud.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Kontrol Hak Akses Peran</p>
            <p className="text-[11px] text-slate-600">
              Menu dan kewenangan Operator, KS, TU, Guru, serta Siswa terkelola terpusat.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start gap-2">
          <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#17325C]">Menu Unduh Terpadu</p>
            <p className="text-[11px] text-slate-600">
              Ekspor Excel (.xlsx), PDF, Word (.docx), cetak, dan kirim ringkasan WhatsApp dipusatkan di Menu Unduh.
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
      subtitle="Alur terpadu administrasi sekolah lintas 4 kategori menu dan 5 peran pengguna."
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
