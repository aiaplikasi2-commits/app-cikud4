import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  GraduationCap,
  Loader2,
  MessageCircle,
  Search,
} from 'lucide-react';
import type {
  AlumniContinuationStatus,
  AlumniLiveViewItem,
} from '../types/studentAffairs';
import { listAlumni, updateAlumniTracer } from '../lib/studentAffairsApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { ModalShell } from './ModalShell';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';

interface AlumniPageProps {
  onBack: () => void;
  canEdit?: boolean;
}

const CONTINUATION_LABELS: Record<AlumniContinuationStatus, string> = {
  MELANJUTKAN: 'Melanjutkan Sekolah',
  BELUM_MELANJUTKAN: 'Belum Melanjutkan',
  LAINNYA: 'Lainnya',
};

export const AlumniPage: React.FC<AlumniPageProps> = ({
  onBack,
  canEdit = true,
}) => {
  const [alumni, setAlumni] = useState<AlumniLiveViewItem[]>([]);
  const [years, setYears] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState('');
  const [search, setSearch] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editing, setEditing] = useState<AlumniLiveViewItem | null>(null);
  const [form, setForm] = useState({
    graduationYear: '',
    finalRombel: '',
    diplomaNumber: '',
    sklNumber: '',
    averageScore: '',
    destinationSchool: '',
    continuationStatus: 'MELANJUTKAN' as AlumniContinuationStatus,
    phone: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [waPayload, setWaPayload] = useState<WhatsAppSharePayload | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, settings] = await Promise.all([
        listAlumni({
          graduationYear: selectedYear || undefined,
          search: search.trim() || undefined,
        }),
        loadSchoolSettings(),
      ]);
      setAlumni(res.alumni);
      setYears(res.years);
      setSchoolName(settings.identity.schoolName || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data alumni dan kelulusan.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedYear, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const withDiploma = alumni.filter((a) => Boolean(a.diplomaNumber.trim())).length;
    const continuing = alumni.filter(
      (a) => a.continuationStatus === 'MELANJUTKAN' && a.destinationSchool.trim()
    ).length;
    return { total: alumni.length, withDiploma, continuing };
  }, [alumni]);

  const openTracerModal = (item: AlumniLiveViewItem) => {
    setEditing(item);
    setForm({
      graduationYear: item.graduationYear || String(new Date().getFullYear()),
      finalRombel: item.lastRombel || '',
      diplomaNumber: item.diplomaNumber || '',
      sklNumber: item.sklNumber || '',
      averageScore: item.averageScore || '',
      destinationSchool: item.destinationSchool || '',
      continuationStatus: item.continuationStatus || 'MELANJUTKAN',
      phone: item.phone || '',
      notes: item.notes || '',
    });
  };

  const handleSaveTracer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await updateAlumniTracer(editing.studentId, form);
      setNotice(`Data kelulusan & tracer alumni ${editing.nama} berhasil disimpan.`);
      setEditing(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data tracer alumni.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    downloadWorkbookXlsx({
      filename: `data-alumni-${selectedYear || 'semua'}.xlsx`,
      sheets: [
        {
          name: 'Alumni & Kelulusan',
          title: 'DATA ALUMNI, KELULUSAN & TRACER STUDY',
          subtitle: schoolName,
          headers: [
            'No',
            'Nama Lengkap',
            'NISN',
            'NIPD',
            'L/P',
            'Tahun Lulus',
            'Rombel Akhir',
            'No. Seri Ijazah',
            'No. SKL',
            'Rata-rata Nilai',
            'Status Lanjut',
            'Sekolah Tujuan',
            'No. HP',
          ],
          rows: alumni.map((a, idx) => [
            idx + 1,
            a.nama,
            a.nisn,
            a.nipd,
            a.jk,
            a.graduationYear,
            a.lastRombel,
            a.diplomaNumber,
            a.sklNumber,
            a.averageScore,
            CONTINUATION_LABELS[a.continuationStatus],
            a.destinationSchool,
            a.phone,
          ]),
        },
      ],
    });
  };

  const handleShareWa = () => {
    setWaPayload({
      title: 'Rekap Data Alumni & Kelulusan',
      subtitle: `${alumni.length} alumni tercatat`,
      downloadFilename: 'rekap-alumni',
      message: formatWhatsAppReport({
        title: 'DATA ALUMNI & TRACER STUDY',
        schoolName,
        lines: alumni.slice(0, 25).map(
          (a, i) =>
            `${i + 1}. ${a.nama} (${a.graduationYear || '-'}) - ${
              a.destinationSchool || CONTINUATION_LABELS[a.continuationStatus]
            }`
        ),
      }),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-[#17325C] truncate">
              Data Alumni & Kelulusan
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Arsip siswa lulus, nomor ijazah/SKL, serta penelusuran sekolah lanjutan (tracer study)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={alumni.length === 0}
            onClick={handleShareWa}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            disabled={alumni.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Total Alumni</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#17325C] tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Ijazah Tercatat</div>
          <div className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums">
            {stats.withDiploma}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Tracer Tujuan Terisi</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1D63D8] tabular-nums">
            {stats.continuing}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-600">Tahun Lulus:</label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold"
          >
            <option value="">Semua Tahun</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NISN, sekolah tujuan..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat data alumni...</span>
          </div>
        ) : alumni.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Belum ada siswa dengan status LULUS
            </p>
            <p className="text-xs text-slate-500">
              Siswa yang diluluskan melalui menu Mutasi Siswa atau kenaikan kelas akan tampil otomatis di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">Nama Alumni</th>
                  <th className="py-2.5 px-3">NISN / NIPD</th>
                  <th className="py-2.5 px-3">Tahun Lulus</th>
                  <th className="py-2.5 px-3">No. Ijazah & SKL</th>
                  <th className="py-2.5 px-3">Tracer Lanjutan</th>
                  {canEdit && <th className="py-2.5 px-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {alumni.map((a) => (
                  <tr key={a.studentId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#17325C]">
                        {a.nama} ({a.jk})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Rombel akhir {a.lastRombel || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      <div>NISN {a.nisn || '-'}</div>
                      <div className="text-[11px] text-slate-500">
                        NIPD {a.nipd || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums font-bold text-slate-800">
                      {a.graduationYear || '-'}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <div>Ijazah: {a.diplomaNumber || '-'}</div>
                      <div className="text-[11px] text-slate-500">
                        SKL: {a.sklNumber || '-'}
                        {a.averageScore ? ` · Nilai ${a.averageScore}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">
                        {a.destinationSchool || CONTINUATION_LABELS[a.continuationStatus]}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {a.phone || '-'}
                      </div>
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openTracerModal(a)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Lengkapi Ijazah / Tracer</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalShell
        isOpen={Boolean(editing)}
        onClose={() => !saving && setEditing(null)}
        title="Data Ijazah & Tracer Alumni"
        subtitle={editing ? `${editing.nama} · NISN ${editing.nisn || '-'}` : undefined}
        maxWidthClass="max-w-lg"
        onSubmit={handleSaveTracer}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D63D8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Simpan Tracer</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tahun Lulus</label>
            <input
              type="text"
              required
              value={form.graduationYear}
              onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Rombel Akhir</label>
            <input
              type="text"
              value={form.finalRombel}
              onChange={(e) => setForm({ ...form, finalRombel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nomor Seri Ijazah</label>
            <input
              type="text"
              value={form.diplomaNumber}
              onChange={(e) => setForm({ ...form, diplomaNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nomor SKL</label>
            <input
              type="text"
              value={form.sklNumber}
              onChange={(e) => setForm({ ...form, sklNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Rata-rata Nilai Kelulusan</label>
            <input
              type="text"
              value={form.averageScore}
              onChange={(e) => setForm({ ...form, averageScore: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Status Lanjutan</label>
            <select
              value={form.continuationStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  continuationStatus: e.target.value as AlumniContinuationStatus,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            >
              {Object.entries(CONTINUATION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Sekolah Tujuan (SMP/MTs)</label>
            <input
              type="text"
              value={form.destinationSchool}
              onChange={(e) =>
                setForm({ ...form, destinationSchool: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Kontak / No. HP Alumni</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Catatan</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(waPayload)}
        onClose={() => setWaPayload(null)}
        payload={waPayload}
      />
    </div>
  );
};
