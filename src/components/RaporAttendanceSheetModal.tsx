import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import type { StudentRaporLiveRow } from '../types/academic';
import type { TeacherListItem } from '../types/teacher';
import type { SchoolPaperSize, SchoolSemester, SchoolSettings } from '../types/settings';
import { resolveAssetUrl } from '../lib/authApi';
import { loadSchoolSettings } from '../lib/settingsStorage';
import { listTeachingAssignments } from '../lib/academicApi';
import { listTeachers } from '../lib/teacherApi';
import {
  formatCityDisplay,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
  resolveKopContext,
} from '../lib/sppdHelpers';
import {
  generateRaporAttendancePdf,
  type RaporAttendanceClassGroup,
  type RaporAttendanceRowHeight,
  type RaporAttendanceSignatureStyle,
} from '../lib/raporAttendancePdf';

interface RaporAttendanceSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  academicYear: string;
  semester: SchoolSemester;
  schoolName: string;
  defaultRombel: string; // 'ALL' or specific class
  rombels: string[];
  rows: StudentRaporLiveRow[];
  isGuru: boolean;
  assignedClass: string;
}

const DEFAULT_PEMDA_LOGO = '/assets/aistudio/LOGO_KOTA_44c6ccf7.png';
const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/logo_1128ead8.png';

function getTodayIsoJakarta(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

const HOMEROOM_STORAGE_PREFIX = 'rapor_attendance_homerooms_v1';

type HomeroomEntry = { name: string; nip: string };

function readSavedHomerooms(key: string): Record<string, HomeroomEntry> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const RaporAttendanceSheetModal: React.FC<RaporAttendanceSheetModalProps> = ({
  isOpen,
  onClose,
  academicYear,
  semester,
  schoolName,
  defaultRombel,
  rombels,
  rows,
  isGuru,
  assignedClass,
}) => {
  const storageKey = `${HOMEROOM_STORAGE_PREFIX}_${academicYear}_${semester}`;
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [homeroomMap, setHomeroomMap] = useState<Record<string, HomeroomEntry>>({});
  const [homeroomOverrides, setHomeroomOverrides] = useState<
    Record<string, HomeroomEntry>
  >(() => readSavedHomerooms(storageKey));
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [scopeRombel, setScopeRombel] = useState<string>(
    isGuru && assignedClass ? assignedClass : defaultRombel || 'ALL'
  );
  const [distributionDate, setDistributionDate] = useState<string>(() =>
    getTodayIsoJakarta()
  );
  const [cityOverride, setCityOverride] = useState<string>('');
  const [paperSize, setPaperSize] = useState<SchoolPaperSize>('A4');
  const [signatureStyle, setSignatureStyle] =
    useState<RaporAttendanceSignatureStyle>('ZIGZAG');
  const [rowHeightMode, setRowHeightMode] =
    useState<RaporAttendanceRowHeight>('STANDAR');
  const [showKop, setShowKop] = useState(true);
  const [showNisn, setShowNisn] = useState(true);
  const [showNotes, setShowNotes] = useState(true);
  const [onlyValidStudents, setOnlyValidStudents] = useState(true);
  const [showPrincipalSignatureImg, setShowPrincipalSignatureImg] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Sync saved overrides when academic year/semester changes
  useEffect(() => {
    setHomeroomOverrides(readSavedHomerooms(storageKey));
  }, [storageKey]);

  const updateClassHomeroom = (rombelKey: string, patch: Partial<HomeroomEntry>) => {
    const key = rombelKey.trim().toLowerCase();
    setHomeroomOverrides((prev) => {
      const auto = homeroomMap[key];
      const current = prev[key] ?? {
        name: auto?.name || '',
        nip: auto?.nip || '',
      };
      const next: Record<string, HomeroomEntry> = {
        ...prev,
        [key]: {
          name: patch.name !== undefined ? patch.name : current.name,
          nip: patch.nip !== undefined ? patch.nip : current.nip,
        },
      };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  // Sync default class scope whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    const initialRombel =
      isGuru && assignedClass ? assignedClass : defaultRombel || 'ALL';
    setScopeRombel(initialRombel);
    setFeedback(null);
  }, [isOpen, isGuru, assignedClass, defaultRombel]);

  // Lock body scroll while open & close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, downloading, onClose]);

  // Load school settings, homeroom teacher assignments & teachers list when opened
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingMeta(true);
    Promise.all([
      loadSchoolSettings().catch(() => null),
      listTeachingAssignments({ academicYear, semester }).catch(() => []),
      listTeachers().catch(() => null),
    ])
      .then(([loadedSettings, assignments, teacherRes]) => {
        if (!active) return;
        if (loadedSettings) {
          setSettings(loadedSettings);
          if (loadedSettings.identity.paperSize) {
            setPaperSize(loadedSettings.identity.paperSize);
          }
          if (loadedSettings.identity.city) {
            setCityOverride(formatCityDisplay(loadedSettings.identity.city));
          }
        }
        const map: Record<string, HomeroomEntry> = {};
        for (const a of assignments) {
          if (a.roleType === 'GURU_KELAS' && a.rombel?.trim()) {
            const key = a.rombel.trim().toLowerCase();
            if (!map[key]) {
              map[key] = {
                name: a.teacherNameSnapshot || '',
                nip: a.teacherNipSnapshot || '',
              };
            }
          }
        }
        setHomeroomMap(map);
        if (teacherRes?.teachers) {
          setTeachers(
            teacherRes.teachers
              .slice()
              .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          );
        }
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, academicYear, semester]);

  const kop = useMemo(
    () =>
      resolveKopContext(settings, {
        schoolName,
        department: 'DINAS PENDIDIKAN',
        city: 'KOTA BEKASI',
        address: '',
        principalName: '',
        principalPosition: 'Kepala Sekolah',
        principalNip: '',
        logoUrl: null,
        logoPemdaUrl: null,
        ttdUrl: null,
        stempelUrl: null,
      }),
    [settings, schoolName]
  );

  // Build sorted class groups strictly from rows matching scope & filter
  const classGroups = useMemo<RaporAttendanceClassGroup[]>(() => {
    const filtered = rows.filter((r) => {
      if (onlyValidStudents && (r.validationStatus === 'INVALID' || r.isUnmatched)) {
        return false;
      }
      if (scopeRombel !== 'ALL' && r.rombel.trim() !== scopeRombel.trim()) {
        return false;
      }
      return true;
    });

    const grouped = new Map<string, StudentRaporLiveRow[]>();
    for (const r of filtered) {
      const key = (r.rombel || 'Tanpa Kelas').trim();
      const arr = grouped.get(key) || [];
      arr.push(r);
      grouped.set(key, arr);
    }

    const keys = Array.from(grouped.keys()).sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true })
    );

    return keys.map((rombelKey) => {
      const k = rombelKey.toLowerCase();
      const autoTeacher = homeroomMap[k];
      const override = homeroomOverrides[k];
      const sortedStudents = (grouped.get(rombelKey) || [])
        .slice()
        .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'))
        .map((st) => ({
          studentId: st.studentId,
          studentName: st.studentName,
          nisn: st.nisn,
          nipd: st.nipd,
          rombel: st.rombel,
        }));

      return {
        rombel: rombelKey,
        homeroomTeacherName:
          override !== undefined ? override.name.trim() : autoTeacher?.name || '',
        homeroomTeacherNip:
          override !== undefined ? override.nip.trim() : autoTeacher?.nip || '',
        students: sortedStudents,
      };
    });
  }, [
    rows,
    onlyValidStudents,
    scopeRombel,
    homeroomMap,
    homeroomOverrides,
  ]);

  const totalStudents = useMemo(
    () => classGroups.reduce((acc, g) => acc + g.students.length, 0),
    [classGroups]
  );

  const cityDisplay = formatCityDisplay(cityOverride || kop.city || 'Kota Bekasi');
  const dayDateDisplay = distributionDate
    ? formatIndonesianDayAndDate(distributionDate)
    : '........................................';
  const dateOnlyDisplay = distributionDate
    ? formatIndonesianDateOnly(distributionDate)
    : '........................';

  const handleDownloadPdf = async () => {
    if (classGroups.length === 0) return;
    setDownloading(true);
    setFeedback(null);
    try {
      await generateRaporAttendancePdf(classGroups, kop, {
        academicYear,
        semester,
        distributionDate,
        cityLabel: cityDisplay,
        paperSize,
        signatureStyle,
        rowHeightMode,
        showKop,
        showNisn,
        showNotes,
        showPrincipalSignatureImg,
      });
      setFeedback({
        type: 'success',
        text: `PDF Daftar Hadir Pengambilan Rapor (${classGroups.length} kelas · ${totalStudents} siswa) berhasil diunduh.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal membuat file PDF daftar hadir rapor.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintBrowser = () => {
    if (classGroups.length === 0) return;
    document.body.classList.add('printing-rapor-attendance');
    const cleanup = () => {
      document.body.classList.remove('printing-rapor-attendance');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    // Allow CSS class to paint cleanly before opening print dialog
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 60);
  };

  if (!isOpen) return null;

  const isSingleClass = scopeRombel !== 'ALL';
  const rowHeightClass = rowHeightMode === 'LEGA' ? 'h-12' : 'h-9';
  const editableRombels = isSingleClass ? [scopeRombel] : classGroups.map((g) => g.rombel);
  const resolveImg = (url: string | null | undefined, fallback?: string): string => {
    const raw = (url || fallback || '').trim();
    if (!raw) return '';
    return raw.startsWith('/assets/') ? raw : resolveAssetUrl(raw) || '';
  };
  const pemdaLogoSrc = resolveImg(kop.logoPemdaUrl, DEFAULT_PEMDA_LOGO);
  const schoolLogoSrc = resolveImg(kop.logoUrl, DEFAULT_SCHOOL_LOGO);
  const stempelSrc = resolveImg(kop.stempelUrl);
  const ttdSrc = resolveImg(kop.ttdUrl);

  return createPortal(
    <div
      className="rapor-attendance-print-portal fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[2px] print:static print:bg-white print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Hadir Pengambilan Rapor"
    >
      {/* Modal Top Bar (hidden when printing) */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2 bg-white border-b border-[#D4DCD0] px-4 py-3 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EAF3EC] text-[#1F6347] flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#1B3429] truncate">
              Daftar Hadir Pengambilan Rapor
            </h2>
            <p className="text-[11px] text-[#52635A] truncate">
              TA {academicYear} · Semester {semester} · {classGroups.length} kelas ·{' '}
              {totalStudents} siswa siap cetak
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloading || classGroups.length === 0}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1F6347] hover:bg-[#174d37] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Unduh PDF Siap Cetak</span>
          </button>
          <button
            type="button"
            disabled={classGroups.length === 0}
            onClick={handlePrintBrowser}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2F5597] hover:bg-[#234177] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Langsung</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl border border-[#D4DCD0] bg-white hover:bg-[#F3F5EF] text-[#1B3429] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Feedback strip */}
      {feedback && (
        <div
          className={`print-hidden px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 shrink-0 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-b border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main split body: Left Controls + Right Live Paper Preview */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden print:block print:overflow-visible">
        {/* Controls Sidebar */}
        <aside className="print-hidden w-full lg:w-[290px] xl:w-[310px] shrink-0 bg-[#FAFBF8] border-b lg:border-b-0 lg:border-r border-[#D4DCD0] overflow-y-auto p-3.5 space-y-3 text-xs max-h-[36vh] lg:max-h-none">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                Cakupan Kelas
              </label>
              <select
                value={scopeRombel}
                disabled={isGuru && Boolean(assignedClass)}
                onChange={(e) => setScopeRombel(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold disabled:bg-[#F3F5EF]"
              >
                {!isGuru && (
                  <option value="ALL">Semua Kelas ({rombels.length})</option>
                )}
                {rombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-[#52635A]">
                  Hari &amp; Tanggal Rapor
                </label>
                <div className="flex items-center gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setDistributionDate(getTodayIsoJakarta())}
                    className="font-bold text-[#1F6347] hover:underline cursor-pointer"
                  >
                    Hari Ini
                  </button>
                  {distributionDate && (
                    <button
                      type="button"
                      onClick={() => setDistributionDate('')}
                      className="font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
              </div>
              <input
                type="date"
                value={distributionDate}
                onChange={(e) => setDistributionDate(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                Tempat / Kota (Tanda Tangan)
              </label>
              <input
                type="text"
                value={cityOverride}
                onChange={(e) => setCityOverride(e.target.value)}
                placeholder={formatCityDisplay(kop.city || 'Kota Bekasi')}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border border-[#D4DCD0] bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#52635A] mb-1">
                Ukuran Kertas
              </label>
              <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold">
                {(['A4', 'F4'] as SchoolPaperSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaperSize(sz)}
                    className={`min-h-[30px] rounded-lg cursor-pointer ${
                      paperSize === sz
                        ? 'bg-[#1F6347] text-white'
                        : 'text-[#52635A] hover:text-[#1B3429]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE4D9] bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-[#1B3429]">
                {isSingleClass
                  ? `Wali Kelas ${scopeRombel} & NIP`
                  : `Wali Kelas & NIP (${editableRombels.length} Kelas)`}
              </span>
              {loadingMeta && (
                <Loader2 className="w-3 h-3 animate-spin text-[#52635A]" />
              )}
            </div>

            <div
              className={`space-y-2 ${
                editableRombels.length > 2 ? 'max-h-[210px] overflow-y-auto pr-1' : ''
              }`}
            >
              {editableRombels.map((rb) => {
                const key = rb.trim().toLowerCase();
                const auto = homeroomMap[key];
                const ov = homeroomOverrides[key];
                const valName = ov !== undefined ? ov.name : auto?.name || '';
                const valNip = ov !== undefined ? ov.nip : auto?.nip || '';

                return (
                  <div
                    key={rb}
                    className="rounded-lg border border-[#E4EAE0] bg-[#FAFBF8] p-2 space-y-1.5"
                  >
                    {!isSingleClass && (
                      <div className="text-[10.5px] font-extrabold text-[#1E3A6D]">
                        Kelas {rb}
                      </div>
                    )}
                    {teachers.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const picked = teachers.find((t) => t.id === e.target.value);
                          if (picked) {
                            updateClassHomeroom(rb, {
                              name: picked.nama || '',
                              nip: picked.nip || '',
                            });
                          }
                        }}
                        className="w-full min-h-[30px] px-2 py-1 rounded-md border border-[#D4DCD0] bg-white text-[10.5px] text-[#32463B]"
                        title="Pilih guru dari Data Pendidik (PTK) untuk mengisi nama & NIP otomatis"
                      >
                        <option value="">Pilih dari Data Pendidik (PTK)...</option>
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nama}
                            {t.nip ? ` — ${t.nip}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="text"
                      value={valName}
                      onChange={(e) => updateClassHomeroom(rb, { name: e.target.value })}
                      placeholder="Nama lengkap wali kelas"
                      className="w-full min-h-[32px] px-2 py-1 rounded-md border border-[#D4DCD0] bg-white text-[11px]"
                    />
                    <input
                      type="text"
                      value={valNip}
                      onChange={(e) => updateClassHomeroom(rb, { nip: e.target.value })}
                      placeholder="NIP wali kelas (opsional)"
                      className="w-full min-h-[32px] px-2 py-1 rounded-md border border-[#D4DCD0] bg-white text-[11px] tabular-nums"
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-[#6A7B71] leading-snug">
              Tersimpan otomatis di perangkat ini untuk semester {semester} TA {academicYear}.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[#52635A]">
              Model Kolom Tanda Tangan
            </label>
            <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold text-[11px]">
              <button
                type="button"
                onClick={() => setSignatureStyle('ZIGZAG')}
                className={`min-h-[32px] px-2 rounded-lg cursor-pointer ${
                  signatureStyle === 'ZIGZAG'
                    ? 'bg-[#2F5597] text-white'
                    : 'text-[#52635A] hover:text-[#1B3429]'
                }`}
              >
                Zig-Zag 2 Kolom
              </button>
              <button
                type="button"
                onClick={() => setSignatureStyle('SINGLE')}
                className={`min-h-[32px] px-2 rounded-lg cursor-pointer ${
                  signatureStyle === 'SINGLE'
                    ? 'bg-[#2F5597] text-white'
                    : 'text-[#52635A] hover:text-[#1B3429]'
                }`}
              >
                1 Kolom Lurus
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[#52635A]">
              Tinggi Baris (Ruang TTD)
            </label>
            <div className="grid grid-cols-2 gap-1 bg-white rounded-xl border border-[#D4DCD0] p-0.5 font-bold text-[11px]">
              <button
                type="button"
                onClick={() => setRowHeightMode('STANDAR')}
                className={`min-h-[30px] px-2 rounded-lg cursor-pointer ${
                  rowHeightMode === 'STANDAR'
                    ? 'bg-[#1F6347] text-white'
                    : 'text-[#52635A] hover:text-[#1B3429]'
                }`}
              >
                Standar
              </button>
              <button
                type="button"
                onClick={() => setRowHeightMode('LEGA')}
                className={`min-h-[30px] px-2 rounded-lg cursor-pointer ${
                  rowHeightMode === 'LEGA'
                    ? 'bg-[#1F6347] text-white'
                    : 'text-[#52635A] hover:text-[#1B3429]'
                }`}
              >
                Lega
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE4D9] bg-white p-2.5 space-y-2">
            <div className="text-[11px] font-extrabold text-[#1B3429]">
              Opsi Tampilan
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
              <input
                type="checkbox"
                checked={showKop}
                onChange={(e) => setShowKop(e.target.checked)}
              />
              <span>Tampilkan Kop Surat Sekolah</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
              <input
                type="checkbox"
                checked={showNisn}
                onChange={(e) => setShowNisn(e.target.checked)}
              />
              <span>Tampilkan Kolom NISN</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
              <input
                type="checkbox"
                checked={showNotes}
                onChange={(e) => setShowNotes(e.target.checked)}
              />
              <span>Tampilkan Kolom Keterangan</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
              <input
                type="checkbox"
                checked={onlyValidStudents}
                onChange={(e) => setOnlyValidStudents(e.target.checked)}
              />
              <span>Hanya Siswa Aktif/Valid</span>
            </label>
            {(kop.ttdUrl || kop.stempelUrl) && (
              <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[#32463B]">
                <input
                  type="checkbox"
                  checked={showPrincipalSignatureImg}
                  onChange={(e) => setShowPrincipalSignatureImg(e.target.checked)}
                />
                <span>Sertakan TTD &amp; Stempel KS</span>
              </label>
            )}
          </div>
        </aside>

        {/* Live Print Preview Area */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 p-3 sm:p-6 print:bg-white print:p-0 print:overflow-visible">
          {classGroups.length === 0 ? (
            <div className="max-w-lg mx-auto rounded-2xl bg-white border border-[#D4DCD0] p-8 text-center space-y-2 mt-6">
              <ClipboardCheck className="w-8 h-8 text-[#9EB0A2] mx-auto" />
              <div className="text-sm font-bold text-[#1B3429]">
                Tidak ada siswa untuk dicetak
              </div>
              <p className="text-xs text-[#52635A]">
                Pilih kelas lain atau matikan filter &ldquo;Hanya Siswa Aktif/Valid&rdquo;.
              </p>
            </div>
          ) : (
            <div
              id="rapor-attendance-print-area"
              className="mx-auto space-y-6 print:space-y-0"
              style={{ maxWidth: paperSize === 'F4' ? '215mm' : '210mm' }}
            >
              {classGroups.map((group, groupIdx) => {
                const isLast = groupIdx === classGroups.length - 1;
                return (
                  <section
                    key={group.rombel}
                    className={`bg-white text-black shadow-lg border border-slate-300 px-5 sm:px-8 py-6 print:shadow-none print:border-0 print:px-0 print:py-0 ${
                      !isLast ? 'rapor-attendance-page-break' : ''
                    }`}
                    style={{
                      fontFamily: '"Times New Roman", Times, Georgia, serif',
                    }}
                  >
                    {/* Official Kop Surat */}
                    {showKop && (
                      <header className="mb-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={pemdaLogoSrc}
                            alt="Logo Pemerintah Daerah"
                            className="w-14 h-16 object-contain shrink-0"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display =
                                'none';
                            }}
                          />
                          <div className="flex-1 text-center leading-tight min-w-0">
                            <div className="text-[11px] sm:text-[12px] font-bold uppercase tracking-wide">
                              {(kop.city || 'KOTA BEKASI').trim().toUpperCase().startsWith('PEMERINTAH')
                                ? (kop.city || 'KOTA BEKASI').trim().toUpperCase()
                                : `PEMERINTAH ${(kop.city || 'KOTA BEKASI').trim().toUpperCase()}`}
                            </div>
                            <div className="text-[10.5px] sm:text-[11.5px] font-bold uppercase tracking-wide">
                              {(kop.department || 'DINAS PENDIDIKAN').trim().toUpperCase()}
                            </div>
                            <div className="text-[15px] sm:text-[17px] font-bold uppercase tracking-tight mt-0.5">
                              {(kop.schoolName || 'NAMA SEKOLAH').trim().toUpperCase()}
                            </div>
                            <div className="text-[9px] sm:text-[9.5px] mt-0.5 text-slate-800">
                              {(kop.address || cityDisplay).trim()}
                            </div>
                          </div>
                          <img
                            src={schoolLogoSrc}
                            alt="Logo Sekolah"
                            className="w-14 h-16 object-contain shrink-0"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display =
                                'none';
                            }}
                          />
                        </div>
                        <div className="mt-2 border-t border-[#1B3429]" />
                        <div className="mt-[2px] border-t-[3px] border-[#1B3429]" />
                      </header>
                    )}

                    {/* Title Block */}
                    <div className="text-center mb-3 mt-1">
                      <h3 className="text-[14px] sm:text-[15px] font-bold uppercase tracking-wide underline underline-offset-4 decoration-1">
                        DAFTAR HADIR PENGAMBILAN RAPOR
                      </h3>
                      <p className="text-[11px] font-bold uppercase mt-1 tracking-wide">
                        TAHUN PELAJARAN {academicYear} &nbsp;·&nbsp; SEMESTER{' '}
                        {semester.toUpperCase()}
                      </p>
                    </div>

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-0.5 text-[11px] mb-2.5">
                      <div className="grid grid-cols-[95px_10px_1fr]">
                        <span>Kelas / Rombel</span>
                        <span>:</span>
                        <span className="font-bold">{group.rombel}</span>
                      </div>
                      <div className="grid grid-cols-[95px_10px_1fr]">
                        <span>Hari / Tanggal</span>
                        <span>:</span>
                        <span className="font-bold">{dayDateDisplay}</span>
                      </div>
                      <div className="grid grid-cols-[95px_10px_1fr]">
                        <span>Wali Kelas</span>
                        <span>:</span>
                        <span className="font-bold">
                          {group.homeroomTeacherName ||
                            '...................................'}
                        </span>
                      </div>
                      <div className="grid grid-cols-[95px_10px_1fr]">
                        <span>Jumlah Siswa</span>
                        <span>:</span>
                        <span className="font-bold">
                          {group.students.length} Orang
                        </span>
                      </div>
                      <div className="grid grid-cols-[95px_10px_1fr]">
                        <span>NIP</span>
                        <span>:</span>
                        <span className="font-bold tabular-nums">
                          {group.homeroomTeacherNip?.trim() ||
                            '...............................'}
                        </span>
                      </div>
                    </div>

                    {/* Main Attendance & Signature Table */}
                    <table className="w-full border-collapse border border-black text-[10.5px]">
                      <thead>
                        <tr className="bg-[#E8EEF6] text-[#122036]">
                          <th className="border border-black px-1.5 py-2 text-center w-[32px]">
                            NO
                          </th>
                          <th className="border border-black px-2 py-2 text-center">
                            NAMA SISWA
                          </th>
                          {showNisn && (
                            <th className="border border-black px-1.5 py-2 text-center w-[92px]">
                              NISN
                            </th>
                          )}
                          <th className="border border-black px-2 py-2 text-center w-[145px]">
                            NAMA ORANG TUA / WALI
                          </th>
                          <th
                            colSpan={signatureStyle === 'ZIGZAG' ? 2 : 1}
                            className={`border border-black px-2 py-2 text-center ${
                              signatureStyle === 'ZIGZAG'
                                ? 'w-[184px]'
                                : 'w-[140px]'
                            }`}
                          >
                            TANDA TANGAN
                          </th>
                          {showNotes && (
                            <th className="border border-black px-1.5 py-2 text-center w-[64px]">
                              KET.
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {group.students.map((st, idx) => {
                          const num = idx + 1;
                          const isOdd = num % 2 === 1;
                          return (
                            <tr
                              key={`${group.rombel}-${st.studentId}-${num}`}
                              className={idx % 2 === 1 ? 'bg-[#FCFDFE]' : 'bg-white'}
                              style={{ breakInside: 'avoid' }}
                            >
                              <td className="border border-black px-1 py-1 text-center align-middle tabular-nums">
                                {num}
                              </td>
                              <td className="border border-black px-2 py-1 align-middle font-medium uppercase leading-snug">
                                {st.studentName}
                              </td>
                              {showNisn && (
                                <td className="border border-black px-1.5 py-1 text-center align-middle tabular-nums text-[10px]">
                                  {st.nisn || st.nipd || '-'}
                                </td>
                              )}
                              <td className="border border-black px-2 py-1 align-bottom" />
                              {signatureStyle === 'ZIGZAG' ? (
                                <>
                                  <td
                                    className={`border border-black px-1.5 pb-1 align-bottom w-[92px] ${rowHeightClass}`}
                                  >
                                    {isOdd && (
                                      <div className="flex items-end gap-0.5 text-[9.5px] leading-none">
                                        <span className="shrink-0">{num}.</span>
                                        <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`border border-black px-1.5 pb-1 align-bottom w-[92px] ${rowHeightClass}`}
                                  >
                                    {!isOdd && (
                                      <div className="flex items-end gap-0.5 text-[9.5px] leading-none">
                                        <span className="shrink-0">{num}.</span>
                                        <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                                      </div>
                                    )}
                                  </td>
                                </>
                              ) : (
                                <td
                                  className={`border border-black px-2 pb-1 align-bottom ${rowHeightClass}`}
                                >
                                  <div className="flex items-end gap-1 text-[9.5px] leading-none">
                                    <span className="shrink-0">{num}.</span>
                                    <span className="flex-1 border-b border-dotted border-slate-600 mb-[1px]" />
                                  </div>
                                </td>
                              )}
                              {showNotes && (
                                <td className="border border-black px-1.5 py-1 align-bottom" />
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Neat Footer Note */}
                    <p className="text-[9.5px] italic text-slate-700 mt-2">
                      Catatan: Orang tua/wali yang telah menerima buku rapor dimohon
                      menandatangani pada kolom tanda tangan sesuai nomor urut siswa.
                    </p>

                    {/* Official Principal & Homeroom Teacher Signature Block */}
                    <div
                      className="grid grid-cols-2 gap-6 mt-5 text-[11px]"
                      style={{ breakInside: 'avoid' }}
                    >
                      <div className="text-center">
                        <div>Mengetahui,</div>
                        <div>{kop.principalPosition?.trim() || 'Kepala Sekolah'}</div>
                        <div className="relative h-16 flex items-center justify-center">
                          {showPrincipalSignatureImg && stempelSrc && (
                            <img
                              src={stempelSrc}
                              alt="Stempel Sekolah"
                              className="h-14 w-14 object-contain opacity-90 -mr-5 pointer-events-none"
                            />
                          )}
                          {showPrincipalSignatureImg && ttdSrc && (
                            <img
                              src={ttdSrc}
                              alt="TTD Kepala Sekolah"
                              className="h-12 max-w-[120px] object-contain pointer-events-none"
                            />
                          )}
                        </div>
                        <div
                          className={
                            kop.principalName?.trim()
                              ? 'font-bold underline underline-offset-2'
                              : ''
                          }
                        >
                          {kop.principalName?.trim() ||
                            '........................................'}
                        </div>
                        <div className="text-[10.5px] tabular-nums">
                          {kop.principalNip?.trim()
                            ? `NIP. ${kop.principalNip.trim()}`
                            : 'NIP. ...............................'}
                        </div>
                      </div>

                      <div className="text-center">
                        <div>
                          {cityDisplay}, {dateOnlyDisplay}
                        </div>
                        <div>Wali Kelas {group.rombel}</div>
                        <div className="h-16" />
                        <div
                          className={
                            group.homeroomTeacherName?.trim()
                              ? 'font-bold underline underline-offset-2'
                              : ''
                          }
                        >
                          {group.homeroomTeacherName?.trim() ||
                            '........................................'}
                        </div>
                        <div className="text-[10.5px] tabular-nums">
                          {group.homeroomTeacherNip?.trim()
                            ? `NIP. ${group.homeroomTeacherNip.trim()}`
                            : 'NIP. ...............................'}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
