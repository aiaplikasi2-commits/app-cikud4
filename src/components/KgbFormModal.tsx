import React, { useMemo, useState } from 'react';
import { AlertCircle, FileUp, Paperclip, Sparkles, Trash2 } from 'lucide-react';
import type { KgbInputPayload, KgbRecord } from '../types/kgb';
import type { TeacherRecord } from '../types/teacher';
import {
  createKgbRecord,
  deleteKgbDocument,
  updateKgbRecord,
  uploadKgbDocument,
  validateKgbDocumentSelection,
} from '../lib/kgbApi';
import {
  calculateMasaKerjaAtIsoDate,
  getTeacherCareerSummary,
} from '../lib/teacherCareer';
import { ModalShell } from './ModalShell';

interface KgbFormModalProps {
  teacherId: string;
  teacherName: string;
  teacher?: TeacherRecord | null;
  defaultGolongan?: string;
  defaultPrevGaji?: number | null;
  existingRecord?: KgbRecord | null;
  onClose: () => void;
  onSaved: (record: KgbRecord) => void;
}

function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function computePercentage(before: number, after: number): number {
  if (!Number.isFinite(before) || !Number.isFinite(after) || before <= 0) {
    return 0;
  }
  return Math.round(((after - before) / before) * 10000) / 100;
}

function toNumericInputStr(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return String(Math.round(val));
}

function parseNonNegativeInt(val: string, fallback = 0): number {
  const digits = val.replace(/[^\d]/g, '');
  if (!digits) return fallback;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseOptionalInt(val: string): number | null {
  const digits = val.replace(/[^\d]/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export const KgbFormModal: React.FC<KgbFormModalProps> = ({
  teacherId,
  teacherName,
  teacher,
  defaultGolongan = '',
  defaultPrevGaji = null,
  existingRecord,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(existingRecord);
  const initialAutoMk = useMemo(
    () => (teacher ? getTeacherCareerSummary(teacher).masaKerja : null),
    [teacher]
  );

  const [nomorSk, setNomorSk] = useState(existingRecord?.nomorSk || '');
  const [tanggalSk, setTanggalSk] = useState(existingRecord?.tanggalSk || '');
  const [tmtKgb, setTmtKgb] = useState(existingRecord?.tmtKgb || '');
  const [masaKerjaTahun, setMasaKerjaTahun] = useState(
    existingRecord
      ? String(existingRecord.masaKerjaTahun)
      : initialAutoMk
        ? String(initialAutoMk.tahun)
        : '0'
  );
  const [masaKerjaBulan, setMasaKerjaBulan] = useState(
    existingRecord
      ? String(existingRecord.masaKerjaBulan)
      : initialAutoMk
        ? String(initialAutoMk.bulan)
        : '0'
  );
  const [mkgTouched, setMkgTouched] = useState(false);
  const [golonganSebelum, setGolonganSebelum] = useState(
    existingRecord?.golonganSebelum || defaultGolongan
  );
  const [golonganSesudah, setGolonganSesudah] = useState(
    existingRecord?.golonganSesudah || defaultGolongan
  );
  const [gajiPokokSebelumStr, setGajiPokokSebelumStr] = useState(
    existingRecord
      ? toNumericInputStr(existingRecord.gajiPokokSebelum)
      : defaultPrevGaji !== null
        ? toNumericInputStr(defaultPrevGaji)
        : ''
  );
  const [gajiPokokSesudahStr, setGajiPokokSesudahStr] = useState(
    existingRecord ? toNumericInputStr(existingRecord.gajiPokokSesudah) : ''
  );
  const [totalGajiSebelumStr, setTotalGajiSebelumStr] = useState(
    existingRecord ? toNumericInputStr(existingRecord.totalGajiSebelum) : ''
  );
  const [totalGajiSesudahStr, setTotalGajiSesudahStr] = useState(
    existingRecord ? toNumericInputStr(existingRecord.totalGajiSesudah) : ''
  );
  const [pejabatPenetap, setPejabatPenetap] = useState(
    existingRecord?.pejabatPenetap || ''
  );
  const [catatan, setCatatan] = useState(existingRecord?.catatan || '');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const gajiPokokSebelum = useMemo(
    () => parseNonNegativeInt(gajiPokokSebelumStr, 0),
    [gajiPokokSebelumStr]
  );
  const gajiPokokSesudah = useMemo(
    () => parseNonNegativeInt(gajiPokokSesudahStr, 0),
    [gajiPokokSesudahStr]
  );
  const persentaseKenaikan = useMemo(
    () => computePercentage(gajiPokokSebelum, gajiPokokSesudah),
    [gajiPokokSebelum, gajiPokokSesudah]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    const err = validateKgbDocumentSelection(file);
    if (err) {
      setErrorMsg(err);
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
    setRemoveExistingFile(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!nomorSk.trim()) {
      setErrorMsg('Nomor SK Kenaikan Gaji Berkala wajib diisi.');
      return;
    }
    if (!tanggalSk.trim()) {
      setErrorMsg('Tanggal SK KGB wajib diisi.');
      return;
    }
    if (!tmtKgb.trim()) {
      setErrorMsg('Tanggal mulai berlaku (TMT KGB) wajib diisi.');
      return;
    }
    const tahunNum = Number.parseInt(masaKerjaTahun || '0', 10);
    const bulanNum = Number.parseInt(masaKerjaBulan || '0', 10);
    if (!Number.isFinite(tahunNum) || tahunNum < 0 || tahunNum > 60) {
      setErrorMsg('Masa kerja golongan (tahun) harus antara 0 sampai 60.');
      return;
    }
    if (!Number.isFinite(bulanNum) || bulanNum < 0 || bulanNum > 11) {
      setErrorMsg('Masa kerja golongan (bulan) harus antara 0 sampai 11.');
      return;
    }
    if (gajiPokokSesudah <= 0) {
      setErrorMsg('Gaji pokok setelah kenaikan wajib diisi lebih dari 0.');
      return;
    }

    const payload: KgbInputPayload = {
      nomorSk: nomorSk.trim(),
      tanggalSk: tanggalSk.trim(),
      tmtKgb: tmtKgb.trim(),
      masaKerjaTahun: tahunNum,
      masaKerjaBulan: bulanNum,
      golonganSebelum: golonganSebelum.trim(),
      golonganSesudah: golonganSesudah.trim(),
      gajiPokokSebelum,
      gajiPokokSesudah,
      totalGajiSebelum: parseOptionalInt(totalGajiSebelumStr),
      totalGajiSesudah: parseOptionalInt(totalGajiSesudahStr),
      pejabatPenetap: pejabatPenetap.trim(),
      catatan: catatan.trim(),
    };

    setSubmitting(true);
    try {
      let saved = existingRecord
        ? await updateKgbRecord(existingRecord.id, payload)
        : await createKgbRecord(teacherId, payload);

      if (selectedFile) {
        const uploaded = await uploadKgbDocument(saved.id, selectedFile);
        saved = uploaded.record;
      } else if (isEdit && removeExistingFile && existingRecord?.fileSk) {
        const deleted = await deleteKgbDocument(saved.id);
        saved = deleted.record;
      }

      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data SK KGB.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      disableClose={submitting}
      zIndexClass="z-[60]"
      title={isEdit ? 'Edit Riwayat SK Berkala (KGB)' : 'Tambah Riwayat SK Berkala (KGB)'}
      subtitle={
        <span>
          Guru: <strong>{teacherName}</strong>
        </span>
      }
      titleId="kgb-form-modal-title"
      closeLabel="Tutup form SK KGB"
      maxWidthClass="max-w-2xl"
      headerClassName="bg-slate-50/80 border-b border-slate-200"
      bodyClassName="p-4 sm:p-5 space-y-4"
      footerClassName="bg-slate-50/80 border-t border-slate-200"
      onSubmit={handleSubmit}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
          >
            {submitting
              ? 'Menyimpan...'
              : isEdit
                ? 'Simpan Perubahan SK'
                : 'Simpan SK KGB'}
          </button>
        </div>
      }
    >
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Nomor & Tanggal SK */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor SK Kenaikan Gaji Berkala <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={nomorSk}
                onChange={(e) => setNomorSk(e.target.value)}
                placeholder="Contoh: 822.3/045/BKPSDM/2026"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal SK <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tanggalSk}
                onChange={(e) => setTanggalSk(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                TMT KGB (Mulai Berlaku) <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tmtKgb}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setTmtKgb(nextDate);
                  if (!isEdit && !mkgTouched && teacher && nextDate) {
                    const mkAtDate = calculateMasaKerjaAtIsoDate(teacher, nextDate);
                    if (mkAtDate) {
                      setMasaKerjaTahun(String(mkAtDate.tahun));
                      setMasaKerjaBulan(String(mkAtDate.bulan));
                    }
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Masa Kerja (Thn)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={masaKerjaTahun}
                    onChange={(e) => {
                      setMkgTouched(true);
                      setMasaKerjaTahun(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Masa Kerja (Bln)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={masaKerjaBulan}
                    onChange={(e) => {
                      setMkgTouched(true);
                      setMasaKerjaBulan(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
              {teacher && initialAutoMk && (
                <button
                  type="button"
                  onClick={() => {
                    const computed = tmtKgb
                      ? calculateMasaKerjaAtIsoDate(teacher, tmtKgb)
                      : initialAutoMk;
                    if (computed) {
                      setMasaKerjaTahun(String(computed.tahun));
                      setMasaKerjaBulan(String(computed.bulan));
                      setMkgTouched(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1D63D8] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Hitung otomatis dari SK Awal ({initialAutoMk.skAwal.periodLabel})
                </button>
              )}
            </div>
          </div>

          {/* Golongan & Gaji */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pangkat / Golongan Sebelum Kenaikan
              </label>
              <input
                type="text"
                value={golonganSebelum}
                onChange={(e) => setGolonganSebelum(e.target.value)}
                placeholder="Contoh: III/a atau IX"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pangkat / Golongan Setelah Kenaikan
              </label>
              <input
                type="text"
                value={golonganSesudah}
                onChange={(e) => setGolonganSesudah(e.target.value)}
                placeholder="Contoh: III/b atau IX"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gaji Pokok Sebelum Kenaikan (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={gajiPokokSebelumStr}
                onChange={(e) =>
                  setGajiPokokSebelumStr(e.target.value.replace(/[^\d]/g, ''))
                }
                placeholder="Contoh: 2985400"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <span className="mt-1 block text-[11px] font-medium text-slate-500 tabular-nums">
                Terbaca: {formatRupiah(gajiPokokSebelum)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gaji Pokok Setelah Kenaikan (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={gajiPokokSesudahStr}
                onChange={(e) =>
                  setGajiPokokSesudahStr(e.target.value.replace(/[^\d]/g, ''))
                }
                placeholder="Contoh: 3179400"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <span className="mt-1 block text-[11px] font-medium text-emerald-700 tabular-nums">
                Terbaca: {formatRupiah(gajiPokokSesudah)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Gaji Sebelum Kenaikan (Opsional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={totalGajiSebelumStr}
                onChange={(e) =>
                  setTotalGajiSebelumStr(e.target.value.replace(/[^\d]/g, ''))
                }
                placeholder="Kosongkan jika tidak diisi"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {totalGajiSebelumStr && (
                <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">
                  {formatRupiah(parseOptionalInt(totalGajiSebelumStr))}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Gaji Setelah Kenaikan (Opsional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={totalGajiSesudahStr}
                onChange={(e) =>
                  setTotalGajiSesudahStr(e.target.value.replace(/[^\d]/g, ''))
                }
                placeholder="Kosongkan jika tidak diisi"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {totalGajiSesudahStr && (
                <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">
                  {formatRupiah(parseOptionalInt(totalGajiSesudahStr))}
                </span>
              )}
            </div>
          </div>

          {/* Persentase Kenaikan Otomatis & Pejabat Penetap */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
              <span className="block text-[11px] font-semibold text-slate-500">
                Persentase Kenaikan Gaji (Otomatis)
              </span>
              <div className="mt-1 text-base font-extrabold text-[#17325C] tabular-nums">
                {persentaseKenaikan > 0 ? `+${persentaseKenaikan}%` : `${persentaseKenaikan}%`}
              </div>
              <span className="block text-[11px] text-slate-500 tabular-nums">
                Selisih: {formatRupiah(Math.max(0, gajiPokokSesudah - gajiPokokSebelum))}
              </span>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pejabat yang Menetapkan SK
              </label>
              <input
                type="text"
                value={pejabatPenetap}
                onChange={(e) => setPejabatPenetap(e.target.value)}
                placeholder="Contoh: Kepala BKPSDM Kota Bekasi / Kepala Dinas Pendidikan"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Upload File SK KGB */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block text-xs font-bold text-[#17325C]">
                  Upload File SK KGB (PDF atau Foto)
                </span>
                <span className="block text-[11px] text-slate-500">
                  Format didukung: PDF, PNG, JPG, JPEG, WEBP · Maksimal 5 MB
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50 px-3 py-2 text-xs font-bold text-[#1D63D8] cursor-pointer">
                <FileUp className="w-3.5 h-3.5" />
                {selectedFile
                  ? 'Ganti File'
                  : existingRecord?.fileSk && !removeExistingFile
                    ? 'Unggah File Pengganti'
                    : 'Pilih File SK'}
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {selectedFile ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <span className="flex items-center gap-1.5 font-semibold truncate">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{selectedFile.name}</span>
                  <span className="text-[11px] text-emerald-700 shrink-0 tabular-nums">
                    ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="text-emerald-700 hover:text-rose-700 font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  Batalkan
                </button>
              </div>
            ) : existingRecord?.fileSk && !removeExistingFile ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                <span className="flex items-center gap-1.5 font-medium truncate">
                  <Paperclip className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{existingRecord.fileSk.originalName}</span>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                    ({Math.max(1, Math.round(existingRecord.fileSk.size / 1024))} KB)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setRemoveExistingFile(true)}
                  className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-semibold text-[11px] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Hapus File
                </button>
              </div>
            ) : removeExistingFile ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <span>Dokumen SK lama akan dihapus saat disimpan.</span>
                <button
                  type="button"
                  onClick={() => setRemoveExistingFile(false)}
                  className="font-bold underline cursor-pointer shrink-0"
                >
                  Urungkan
                </button>
              </div>
            ) : null}
          </div>

          {/* Catatan */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Catatan
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan tambahan terkait SK KGB (opsional)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
    </ModalShell>
  );
};
