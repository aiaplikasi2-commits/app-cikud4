import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FilePlus2,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  DEFAULT_SPPD_ATTENTION_TEXT,
  DEFAULT_SPPD_BUDGET_ACCOUNT_CODE,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdBackPageData,
  type SppdFollower,
  type SppdInputPayload,
  type SppdKopContext,
  type SppdRecord,
  type SppdTransitStage,
} from '../types/sppd';
import type { SchoolSettings } from '../types/settings';
import type { TeacherListItem, TeacherRecord } from '../types/teacher';
import {
  createSppd,
  deleteSppd,
  listSppds,
  updateSppd,
} from '../lib/sppdApi';
import {
  applyTeacherToSppdPayload,
  calculateTravelDays,
  createDefaultSppdPayload,
  formatIndonesianDateOnly,
  formatIndonesianDayAndDate,
  generateAutoSppdNumber,
  resolveKopContext,
  resolveSyncedBackPageStage1,
} from '../lib/sppdHelpers';
import { generateSppdPdf } from '../lib/sppdPdf';
import { getTeacherDetail, listTeachers } from '../lib/teacherApi';
import { SppdDocumentPreview } from './SppdDocumentPreview';
import { ModalShell } from './ModalShell';
import { SppdIcon } from './MenuIcons';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';

interface SppdPageProps {
  userRole: 'OPERATOR' | 'GURU';
  settings: SchoolSettings;
  initialTeacher?: TeacherRecord | null;
  onClearInitialTeacher?: () => void;
  onNavigateTeachers?: () => void;
  onNavigateSettings?: () => void;
  onBack: () => void;
}

type SppdTab = 'editor' | 'archive';
type TransitStageKey = 'stage2' | 'stage3' | 'stage4' | 'stage5';

const TRANSIT_STAGE_META: Array<{ key: TransitStageKey; roman: string; title: string }> = [
  { key: 'stage2', roman: 'II', title: 'Persinggahan / Tujuan II' },
  { key: 'stage3', roman: 'III', title: 'Persinggahan / Tujuan III' },
  { key: 'stage4', roman: 'IV', title: 'Persinggahan / Tujuan IV' },
  { key: 'stage5', roman: 'V', title: 'Persinggahan / Tujuan V' },
];

const TRANSPORT_PRESETS = [
  'Kendaraan Pribadi',
  'Kendaraan Dinas',
  'Angkutan Umum',
  'Kereta Api',
  'Pesawat Terbang',
  'Kapal Laut',
];

function createFollowerRow(): SppdFollower {
  const uid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: `flw-${uid}`,
    name: '',
    birthDate: '',
    notes: '',
  };
}

export const SppdPage: React.FC<SppdPageProps> = ({
  userRole,
  settings,
  initialTeacher = null,
  onClearInitialTeacher,
  onNavigateTeachers,
  onNavigateSettings,
  onBack,
}) => {
  const isOperator = userRole === 'OPERATOR';

  const [activeTab, setActiveTab] = useState<SppdTab>(
    isOperator ? 'editor' : 'archive'
  );
  const [sppds, setSppds] = useState<SppdRecord[]>([]);
  const [totalAll, setTotalAll] = useState(0);
  const [nextSequenceNumber, setNextSequenceNumber] = useState(1);
  const [serverKopContext, setServerKopContext] =
    useState<SppdKopContext | null>(null);
  const [loading, setLoading] = useState(true);

  // Teacher directory for OPERATOR auto-fill
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [loadingTeachers, setLoadingTeachers] = useState(isOperator);
  const [loadingTeacherDetail, setLoadingTeacherDetail] = useState(false);

  // Active editor form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasInitializedForm, setHasInitializedForm] = useState(false);
  const [formData, setFormData] = useState<SppdInputPayload>(() =>
    createDefaultSppdPayload(resolveKopContext(settings, null), 1, [])
  );
  const [showBackPageEditor, setShowBackPageEditor] = useState(false);

  // Preview, Print & Archive interaction state
  const [archiveSearch, setArchiveSearch] = useState('');
  const [visiblePage, setVisiblePage] = useState<'all' | 'front' | 'back'>('all');
  const [previewModalRecord, setPreviewModalRecord] =
    useState<SppdInputPayload | null>(null);
  const [printOverrideRecord, setPrintOverrideRecord] =
    useState<SppdInputPayload | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SppdRecord | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const effectiveKop = useMemo(
    () => resolveKopContext(settings, serverKopContext),
    [settings, serverKopContext]
  );

  const existingNumbers = useMemo(
    () => sppds.map((item) => item.sppdNumber),
    [sppds]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listSppds();
      setSppds(data.sppds);
      setTotalAll(data.totalAll);
      setNextSequenceNumber(data.nextSequenceNumber);
      setServerKopContext(data.kopContext);

      if (!hasInitializedForm && isOperator) {
        const resolved = resolveKopContext(settings, data.kopContext);
        setFormData(
          createDefaultSppdPayload(
            resolved,
            data.nextSequenceNumber,
            data.sppds.map((s) => s.sppdNumber)
          )
        );
        setHasInitializedForm(true);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data SPPD.'
      );
    } finally {
      setLoading(false);
    }
  }, [hasInitializedForm, isOperator, settings]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isOperator) return;
    let mounted = true;
    setLoadingTeachers(true);
    listTeachers()
      .then((res) => {
        if (mounted) {
          setTeachers(res.teachers);
        }
      })
      .catch(() => {
        // Keep teacher list empty if request fails transiently
      })
      .finally(() => {
        if (mounted) setLoadingTeachers(false);
      });
    return () => {
      mounted = false;
    };
  }, [isOperator]);

  // Keep fresh untitled form synced when SchoolSettings updates in Operator mode
  useEffect(() => {
    if (!isOperator || editingId !== null || !hasInitializedForm) return;
    setFormData((prev) => {
      if (prev.employeeName.trim() || prev.purpose.trim()) {
        return prev;
      }
      const nextCity = effectiveKop.city
        ? effectiveKop.city.replace(/^KOTA\s+/i, '')
        : prev.issuedPlace;
      const principalTitle = effectiveKop.principalPosition || 'Kepala Sekolah';
      const authorizing = effectiveKop.schoolName
        ? `${principalTitle} ${effectiveKop.schoolName}`
        : principalTitle;

      return {
        ...prev,
        sppdNumber:
          prev.sppdNumber.startsWith('421/') ||
          prev.sppdNumber.includes('/SEKOLAH/')
            ? generateAutoSppdNumber(
                nextSequenceNumber,
                effectiveKop.schoolName,
                prev.departureDate || prev.issuedDate,
                existingNumbers
              )
            : prev.sppdNumber,
        authorizingOfficer: authorizing,
        departurePlace: effectiveKop.schoolName || prev.departurePlace,
        budgetSkpd: effectiveKop.schoolName || prev.budgetSkpd,
        budgetAccountCode:
          prev.budgetAccountCode || DEFAULT_SPPD_BUDGET_ACCOUNT_CODE,
        issuedPlace: nextCity || prev.issuedPlace,
        signerPosition: principalTitle,
        signerName: effectiveKop.principalName || prev.signerName,
        signerNip: effectiveKop.principalNip || prev.signerNip,
        backPage: {
          ...prev.backPage,
          stage1: {
            ...prev.backPage.stage1,
            departFrom:
              effectiveKop.schoolName || prev.backPage.stage1.departFrom,
            domicile: effectiveKop.address || prev.backPage.stage1.domicile,
            signerTitle: authorizing,
            signerName:
              effectiveKop.principalName || prev.backPage.stage1.signerName,
            signerNip:
              effectiveKop.principalNip || prev.backPage.stage1.signerNip,
          },
          stage6: {
            ...prev.backPage.stage6,
            arrivedAt: effectiveKop.schoolName || prev.backPage.stage6.arrivedAt,
            signerName:
              effectiveKop.principalName || prev.backPage.stage6.signerName,
            signerNip:
              effectiveKop.principalNip || prev.backPage.stage6.signerNip,
          },
        },
      };
    });
  }, [effectiveKop, editingId, existingNumbers, hasInitializedForm, isOperator, nextSequenceNumber]);

  // Pre-fill new SPPD draft when navigated directly from Data Guru / Tendik
  useEffect(() => {
    if (!isOperator || !initialTeacher || loading) return;
    const freshDraft = createDefaultSppdPayload(
      effectiveKop,
      nextSequenceNumber,
      sppds.map((s) => s.sppdNumber)
    );
    setEditingId(null);
    setErrorMsg(null);
    setSuccessMsg(
      `Data pegawai "${initialTeacher.nama}" otomatis dimuat ke formulir SPPD.`
    );
    setFormData(applyTeacherToSppdPayload(freshDraft, initialTeacher, effectiveKop));
    setHasInitializedForm(true);
    setActiveTab('editor');
    onClearInitialTeacher?.();
  }, [
    effectiveKop,
    initialTeacher,
    isOperator,
    loading,
    nextSequenceNumber,
    onClearInitialTeacher,
    sppds,
  ]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.nama.toLowerCase().includes(q) ||
        (t.nip && t.nip.toLowerCase().includes(q)) ||
        (t.jabatan && t.jabatan.toLowerCase().includes(q)) ||
        (t.jenisPtk && t.jenisPtk.toLowerCase().includes(q))
    );
  }, [teachers, teacherSearch]);

  const filteredArchive = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return sppds;
    return sppds.filter(
      (item) =>
        item.sppdNumber.toLowerCase().includes(q) ||
        item.employeeName.toLowerCase().includes(q) ||
        item.employeeNip.toLowerCase().includes(q) ||
        item.destinationPlace.toLowerCase().includes(q) ||
        item.purpose.toLowerCase().includes(q)
    );
  }, [sppds, archiveSearch]);

  const updateField = <K extends keyof SppdInputPayload>(
    key: K,
    value: SppdInputPayload[K]
  ) => {
    setFormData((prev) => {
      const next: SppdInputPayload = { ...prev, [key]: value };
      if (key === 'authorizingOfficer') {
        next.backPage = {
          ...prev.backPage,
          stage1: {
            ...prev.backPage.stage1,
            signerTitle: String(value),
          },
        };
      } else if (key === 'signerName') {
        next.backPage = {
          ...prev.backPage,
          stage1: {
            ...prev.backPage.stage1,
            signerName: String(value),
          },
          stage6: {
            ...prev.backPage.stage6,
            signerName: String(value),
          },
        };
      } else if (key === 'signerNip') {
        next.backPage = {
          ...prev.backPage,
          stage1: {
            ...prev.backPage.stage1,
            signerNip: String(value),
          },
          stage6: {
            ...prev.backPage.stage6,
            signerNip: String(value),
          },
        };
      }
      return next;
    });
  };

  const updateBackPageField = <K extends keyof SppdBackPageData>(
    key: K,
    value: SppdBackPageData[K]
  ) => {
    setFormData((prev) => ({
      ...prev,
      backPage: {
        ...prev.backPage,
        [key]: value,
      },
    }));
  };

  const updateTransitStageField = (
    stageKey: TransitStageKey,
    field: keyof SppdTransitStage,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      backPage: {
        ...prev.backPage,
        [stageKey]: {
          ...prev.backPage[stageKey],
          [field]: value,
        },
      },
    }));
  };

  const handleSelectTeacher = async (teacherId: string) => {
    if (!teacherId) {
      updateField('teacherId', null);
      return;
    }
    const listMatch = teachers.find((t) => t.id === teacherId);
    if (listMatch) {
      setFormData((prev) =>
        applyTeacherToSppdPayload(
          prev,
          {
            ...listMatch,
            nuptk: listMatch.nuptk || '',
            agama: '',
            alamatJalan: '',
            rt: '',
            rw: '',
            namaDusun: '',
            desaKelurahan: '',
            kecamatan: '',
            kodePos: '',
            telepon: '',
            skCpns: '',
            tanggalCpns: '',
            skPengangkatan: '',
            tmtPengangkatan: '',
            lembagaPengangkatan: '',
            sumberGaji: '',
            tmtPns: '',
            namaIbuKandung: '',
            statusPerkawinan: '',
            namaSuamiIstri: '',
            nipSuamiIstri: '',
            pekerjaanSuamiIstri: '',
            sudahLisensi: '',
            kepalaSekolah: '',
            pernahDiklatKepengawasan: '',
            keahlianBraille: '',
            keahlianBahasaIsyarat: '',
            npwp: '',
            namaWajibPajak: '',
            kewarganegaraan: '',
            bank: '',
            nomorRekeningBank: '',
            rekeningAtasNama: '',
            nik: '',
            noKk: '',
            karpeg: '',
            karisKarsu: '',
            lintang: '',
            bujur: '',
            nuks: '',
            createdAt: '',
          },
          effectiveKop
        )
      );
    }

    setLoadingTeacherDetail(true);
    try {
      const detail = await getTeacherDetail(teacherId);
      setFormData((prev) =>
        applyTeacherToSppdPayload(prev, detail, effectiveKop)
      );
    } catch {
      // List item match already populated essential fields cleanly
    } finally {
      setLoadingTeacherDetail(false);
    }
  };

  const handleDepartureDateChange = (nextDate: string) => {
    setFormData((prev) => {
      const adjustedReturn =
        prev.returnDate && nextDate && prev.returnDate < nextDate
          ? nextDate
          : prev.returnDate;
      const days = calculateTravelDays(nextDate, adjustedReturn);
      const formattedDepart = formatIndonesianDateOnly(nextDate);
      const formattedReturn = formatIndonesianDateOnly(adjustedReturn);
      return {
        ...prev,
        departureDate: nextDate,
        returnDate: adjustedReturn,
        durationDays: days,
        durationText: `${days} Hari`,
        backPage: {
          ...prev.backPage,
          stage1: {
            ...prev.backPage.stage1,
            departDate: formattedDepart || prev.backPage.stage1.departDate,
          },
          stage6: {
            ...prev.backPage.stage6,
            arrivedDate: formattedReturn || prev.backPage.stage6.arrivedDate,
          },
        },
      };
    });
  };

  const handleReturnDateChange = (nextDate: string) => {
    setFormData((prev) => {
      const days = calculateTravelDays(prev.departureDate, nextDate);
      const formattedReturn = formatIndonesianDateOnly(nextDate);
      return {
        ...prev,
        returnDate: nextDate,
        durationDays: days,
        durationText: `${days} Hari`,
        backPage: {
          ...prev.backPage,
          stage6: {
            ...prev.backPage.stage6,
            arrivedDate: formattedReturn || prev.backPage.stage6.arrivedDate,
          },
        },
      };
    });
  };

  const handleDestinationChange = (nextDest: string) => {
    setFormData((prev) => ({
      ...prev,
      destinationPlace: nextDest,
      backPage: {
        ...prev.backPage,
        stage1: {
          ...prev.backPage.stage1,
          destination: nextDest,
        },
      },
    }));
  };

  const handleDeparturePlaceChange = (nextDepart: string) => {
    setFormData((prev) => ({
      ...prev,
      departurePlace: nextDepart,
      backPage: {
        ...prev.backPage,
        stage1: {
          ...prev.backPage.stage1,
          departFrom: nextDepart,
        },
        stage6: {
          ...prev.backPage.stage6,
          arrivedAt: nextDepart,
        },
      },
    }));
  };

  const handleRegenerateNumber = () => {
    const otherNumbers = sppds
      .filter((item) => item.id !== editingId)
      .map((item) => item.sppdNumber);
    const nextNum = generateAutoSppdNumber(
      nextSequenceNumber,
      effectiveKop.schoolName,
      formData.departureDate || formData.issuedDate,
      otherNumbers
    );
    updateField('sppdNumber', nextNum);
  };

  const handleAddFollower = () => {
    updateField('followers', [...formData.followers, createFollowerRow()]);
  };

  const handleUpdateFollower = (
    id: string,
    field: 'name' | 'birthDate' | 'notes',
    value: string
  ) => {
    updateField(
      'followers',
      formData.followers.map((row) =>
        row.id === id ? { ...row, [field]: value } : row
      )
    );
  };

  const handleRemoveFollower = (id: string) => {
    updateField(
      'followers',
      formData.followers.filter((row) => row.id !== id)
    );
  };

  const handleResetNew = () => {
    setEditingId(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormData(
      createDefaultSppdPayload(
        effectiveKop,
        nextSequenceNumber,
        sppds.map((s) => s.sppdNumber)
      )
    );
  };

  const handleEditRecord = (record: SppdRecord) => {
    setEditingId(record.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFormData({
      sheetNumber: record.sheetNumber,
      codeNumber: record.codeNumber,
      sppdNumber: record.sppdNumber,
      teacherId: record.teacherId,
      authorizingOfficer: record.authorizingOfficer,
      employeeName: record.employeeName,
      employeeNip: record.employeeNip,
      rankGrade: record.rankGrade,
      positionInstitution: record.positionInstitution,
      travelCostLevel: record.travelCostLevel,
      purpose: record.purpose,
      transportMode: record.transportMode,
      departurePlace: record.departurePlace,
      destinationPlace: record.destinationPlace,
      departureDate: record.departureDate,
      returnDate: record.returnDate,
      durationDays: record.durationDays,
      durationText: record.durationText,
      followers: record.followers.map((f) => ({ ...f })),
      budgetSkpd: record.budgetSkpd,
      budgetAccountCode: record.budgetAccountCode,
      otherNotes: record.otherNotes,
      issuedPlace: record.issuedPlace,
      issuedDate: record.issuedDate,
      signerPosition: record.signerPosition,
      signerName: record.signerName,
      signerNip: record.signerNip,
      showKop: record.showKop,
      showSignatureAssets: record.showSignatureAssets,
      backPage: {
        stage1: { ...record.backPage.stage1 },
        stage2: { ...record.backPage.stage2 },
        stage3: { ...record.backPage.stage3 },
        stage4: { ...record.backPage.stage4 },
        stage5: { ...record.backPage.stage5 },
        stage6: { ...record.backPage.stage6 },
        section7Notes: record.backPage.section7Notes,
      },
    });
    setActiveTab('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!formData.sppdNumber.trim()) {
      setErrorMsg('Nomor SPPD wajib diisi.');
      return;
    }
    if (!formData.authorizingOfficer.trim()) {
      setErrorMsg('1. Pejabat berwenang yang memberi perintah wajib diisi.');
      return;
    }
    if (!formData.employeeName.trim()) {
      setErrorMsg('2a. Nama pegawai yang melaksanakan perjalanan dinas wajib diisi.');
      return;
    }
    if (!formData.travelCostLevel.trim()) {
      setErrorMsg('3c. Tingkat biaya perjalanan dinas wajib diisi.');
      return;
    }
    if (!formData.purpose.trim()) {
      setErrorMsg('4. Maksud perjalanan dinas wajib diisi.');
      return;
    }
    if (!formData.destinationPlace.trim()) {
      setErrorMsg('6b. Tempat tujuan wajib diisi.');
      return;
    }
    if (!formData.departureDate.trim()) {
      setErrorMsg('7b. Tanggal berangkat wajib diisi.');
      return;
    }
    if (!formData.returnDate.trim()) {
      setErrorMsg('7c. Tanggal harus kembali / tiba di tempat baru wajib diisi.');
      return;
    }
    if (!formData.budgetAccountCode.trim()) {
      setErrorMsg('9b. Kode Rekening wajib diisi.');
      return;
    }
    if (!formData.issuedDate.trim()) {
      setErrorMsg('Tanggal dikeluarkan wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const cleanedFollowers = formData.followers.filter(
        (f) => f.name.trim() || f.birthDate.trim() || f.notes.trim()
      );
      const syncedStage1 = resolveSyncedBackPageStage1(formData, effectiveKop);
      const payloadToSave: SppdInputPayload = {
        ...formData,
        followers: cleanedFollowers,
        backPage: {
          ...formData.backPage,
          stage1: syncedStage1,
          stage6: {
            ...formData.backPage.stage6,
            arrivedAt:
              formData.backPage.stage6.arrivedAt.trim() ||
              formData.departurePlace.trim(),
            arrivedDate:
              formData.backPage.stage6.arrivedDate.trim() ||
              formatIndonesianDateOnly(formData.returnDate),
          },
        },
      };

      if (editingId) {
        const updated = await updateSppd(editingId, payloadToSave);
        setSppds((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        setFormData((prev) => ({ ...prev, backPage: updated.backPage }));
        setSuccessMsg(
          `Perubahan SPPD nomor ${updated.sppdNumber} berhasil disimpan ke database.`
        );
      } else {
        const created = await createSppd(payloadToSave);
        setEditingId(created.id);
        setFormData((prev) => ({ ...prev, backPage: created.backPage }));
        const refreshed = await listSppds();
        setSppds(refreshed.sppds);
        setTotalAll(refreshed.totalAll);
        setNextSequenceNumber(refreshed.nextSequenceNumber);
        setServerKopContext(refreshed.kopContext);
        setSuccessMsg(
          `SPPD nomor ${created.sppdNumber} berhasil disimpan ke database.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan dokumen SPPD.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteSppd(deleteTarget.id);
      if (editingId === deleteTarget.id) {
        setEditingId(null);
      }
      const refreshed = await listSppds();
      setSppds(refreshed.sppds);
      setTotalAll(refreshed.totalAll);
      setNextSequenceNumber(refreshed.nextSequenceNumber);
      setServerKopContext(refreshed.kopContext);
      setSuccessMsg(`SPPD nomor ${deleteTarget.sppdNumber} telah dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus data SPPD.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadPdf = async (
    target: SppdInputPayload,
    actionKey = 'editor'
  ) => {
    setErrorMsg(null);
    setDownloadingPdfId(actionKey);
    try {
      await generateSppdPdf(target, effectiveKop);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat file PDF SPPD.'
      );
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const handlePrintDocument = (target: SppdInputPayload) => {
    setPrintOverrideRecord(target);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  useEffect(() => {
    const onAfterPrint = () => {
      setPrintOverrideRecord(null);
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const activePrintTarget = printOverrideRecord ?? formData;

  const handleShareSppd = (target: SppdInputPayload) => {
    const followersText =
      target.followers.length > 0
        ? target.followers
            .map((f) => f.name)
            .filter(Boolean)
            .join(', ')
        : 'Tidak ada';
    setSharePayload({
      title: `SPPD No. ${target.sppdNumber || '-'}`,
      subtitle: `${target.employeeName || '-'} — ${target.destinationPlace || '-'}`,
      downloadFilename: `sppd-${(target.sppdNumber || 'draft').replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
      message: formatWhatsAppReport({
        title: 'SURAT PERINTAH PERJALANAN DINAS (SPPD)',
        schoolName: effectiveKop.schoolName || settings.identity.schoolName,
        lines: [
          `Nomor SPPD: ${target.sppdNumber || '-'}`,
          `Pegawai: ${target.employeeName || '-'}${target.employeeNip ? ` (NIP ${target.employeeNip})` : ''}`,
          `Jabatan: ${target.positionInstitution || '-'}`,
          `Maksud Perjalanan: ${target.purpose || '-'}`,
          `Tempat Tujuan: ${target.destinationPlace || '-'}`,
          `Berangkat: ${formatIndonesianDayAndDate(target.departureDate) || target.departureDate || '-'}`,
          `Kembali: ${formatIndonesianDayAndDate(target.returnDate) || target.returnDate || '-'}`,
          `Lama Tugas: ${target.durationText || `${target.durationDays} Hari`}`,
          `Angkutan: ${target.transportMode || '-'}`,
          `Pengikut: ${followersText}`,
          `Pejabat Perintah: ${target.authorizingOfficer || '-'}`,
        ],
      }),
    });
  };

  const handleDownloadArchiveExcel = () => {
    downloadWorkbookXlsx({
      filename: 'rekap-sppd-sekolah',
      sheets: [
        {
          name: 'Rekap SPPD',
          title: 'REKAPITULASI SURAT PERINTAH PERJALANAN DINAS (SPPD)',
          subtitle: effectiveKop.schoolName || settings.identity.schoolName || 'Sekolah',
          headers: [
            'No',
            'Nomor SPPD',
            'Nama Pegawai',
            'NIP',
            'Pangkat / Golongan',
            'Jabatan / Instansi',
            'Tujuan',
            'Maksud Perjalanan',
            'Tanggal Berangkat',
            'Tanggal Kembali',
            'Lama',
            'Alat Angkutan',
            'Pengikut',
          ],
          rows: filteredArchive.map((item, idx) => [
            idx + 1,
            item.sppdNumber,
            item.employeeName,
            item.employeeNip || '-',
            item.rankGrade || '-',
            item.positionInstitution || '-',
            item.destinationPlace,
            item.purpose,
            formatIndonesianDayAndDate(item.departureDate) || item.departureDate || '-',
            formatIndonesianDayAndDate(item.returnDate) || item.returnDate || '-',
            item.durationText || `${item.durationDays} Hari`,
            item.transportMode || '-',
            item.followers.map((f) => f.name).filter(Boolean).join(', ') || '-',
          ]),
        },
      ],
    });
    setSuccessMsg(`Rekap ${filteredArchive.length} data SPPD berhasil diunduh ke Excel.`);
  };

  const handleShareArchiveSummary = () => {
    const lines = filteredArchive.slice(0, 15).map((item, idx) => {
      return `${idx + 1}. ${item.sppdNumber} | ${item.employeeName} -> ${item.destinationPlace} (${formatIndonesianDateOnly(item.departureDate) || item.departureDate})`;
    });
    if (filteredArchive.length > 15) {
      lines.push(`... dan ${filteredArchive.length - 15} SPPD lainnya.`);
    }
    setSharePayload({
      title: 'Rekap Data SPPD Sekolah',
      subtitle: `${filteredArchive.length} SPPD`,
      downloadFilename: 'rekap-sppd-sekolah',
      message: formatWhatsAppReport({
        title: 'REKAP DATA SPPD SEKOLAH',
        schoolName: effectiveKop.schoolName || settings.identity.schoolName,
        subtitle: `Total ditampilkan: ${filteredArchive.length} dari ${totalAll} SPPD`,
        lines: lines.length > 0 ? lines : ['Belum ada data SPPD.'],
      }),
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Bar */}
      <div className="print-hidden rounded-2xl bg-white/90 backdrop-blur-xs border border-slate-200/80 shadow-xs p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Kembali ke menu utama"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <SppdIcon className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#122B52] tracking-tight">
                SPPD (Surat Perintah Perjalanan Dinas)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOperator && onNavigateTeachers && (
              <button
                type="button"
                onClick={onNavigateTeachers}
                className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-slate-600" />
                Data Guru
              </button>
            )}
            {isOperator && onNavigateSettings && (
              <button
                type="button"
                onClick={onNavigateSettings}
                className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <SettingsIcon className="w-4 h-4 text-slate-600" />
                Kop &amp; Logo
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="h-10 min-w-[112px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              />
              Muat Ulang
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        {isOperator && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`h-10 min-w-[136px] inline-flex items-center justify-center gap-2 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'editor'
                  ? 'bg-[#17325C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
              }`}
            >
              <FilePlus2 className="w-4 h-4" />
              {editingId ? 'Edit SPPD' : 'Buat SPPD'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('archive')}
              className={`h-10 min-w-[136px] inline-flex items-center justify-center gap-2 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'archive'
                  ? 'bg-[#17325C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
              }`}
            >
              <Archive className="w-4 h-4" />
              Arsip SPPD ({totalAll})
            </button>
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-start justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800 font-medium"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="print-hidden flex items-start justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-800 font-medium"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* EDITOR VIEW (OPERATOR ONLY) */}
      {isOperator && activeTab === 'editor' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSave}
            className="print-hidden rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#17325C]">
                  {editingId
                    ? `Mengedit SPPD: ${formData.sppdNumber}`
                    : 'Formulir Pembuatan SPPD'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih pegawai dari Data Guru untuk pengisian otomatis, seluruh kolom tetap dapat diedit sebelum dicetak.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={handleResetNew}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer self-start"
                >
                  <Plus className="w-4 h-4" />
                  Buat SPPD Baru
                </button>
              )}
            </div>

            {/* Section A: Identitas Surat & Pilih Pegawai */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600" />
                1. Identitas Surat & Data Pegawai
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lembar ke
                  </label>
                  <input
                    type="text"
                    value={formData.sheetNumber}
                    onChange={(e) => updateField('sheetNumber', e.target.value)}
                    placeholder="01"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode No
                  </label>
                  <input
                    type="text"
                    value={formData.codeNumber}
                    onChange={(e) => updateField('codeNumber', e.target.value)}
                    placeholder="Opsional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor SPPD (Otomatis & Unik) *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={formData.sppdNumber}
                      onChange={(e) => updateField('sppdNumber', e.target.value)}
                      placeholder="421.2/001/SDN.CU04/XII/2026"
                      required
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#122B52] focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleRegenerateNumber}
                      title="Buat nomor SPPD otomatis berikutnya"
                      className="px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer shrink-0"
                    >
                      Otomatis
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Format baku: <span className="font-mono">421.2/001/SDN.CU04/XII/2026</span>
                  </p>
                </div>
              </div>

              {/* Pilih Pegawai dari Data Guru */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-600" />
                    Ambil Otomatis dari Data Guru ({teachers.length} Pegawai)
                  </label>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                      placeholder="Cari nama / NIP guru..."
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <select
                  value={formData.teacherId ?? ''}
                  onChange={(e) => void handleSelectTeacher(e.target.value)}
                  disabled={loadingTeachers}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">
                    {loadingTeachers
                      ? 'Memuat daftar guru...'
                      : '-- Pilih Pegawai / Guru (atau isi manual di bawah) --'}
                  </option>
                  {filteredTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama}
                      {t.nip ? ` — NIP. ${t.nip}` : ''}
                      {t.jabatan || t.jenisPtk
                        ? ` (${t.jabatan || t.jenisPtk})`
                        : ''}
                    </option>
                  ))}
                </select>
                {loadingTeacherDetail && (
                  <p className="text-[11px] text-blue-600 font-medium">
                    Mengisi detail pangkat & jabatan pegawai...
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    1. Pejabat berwenang yang memberi perintah
                  </label>
                  <input
                    type="text"
                    value={formData.authorizingOfficer}
                    onChange={(e) =>
                      updateField('authorizingOfficer', e.target.value)
                    }
                    placeholder="Contoh: KEPALA SEKOLAH SDN ..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    2a. Nama Pegawai yang melaksanakan Perjalanan Dinas *
                  </label>
                  <input
                    type="text"
                    value={formData.employeeName}
                    onChange={(e) =>
                      updateField('employeeName', e.target.value)
                    }
                    required
                    placeholder="Nama lengkap beserta gelar"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    2b. NIP Pegawai
                  </label>
                  <input
                    type="text"
                    value={formData.employeeNip}
                    onChange={(e) => updateField('employeeNip', e.target.value)}
                    placeholder="Kosongkan jika non-PNS"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    3a. Pangkat & Golongan (PP No. 6 Tahun 1977)
                  </label>
                  <input
                    type="text"
                    value={formData.rankGrade}
                    onChange={(e) => updateField('rankGrade', e.target.value)}
                    placeholder="Contoh: Penata / III.c atau -"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    3b. Jabatan / Instansi
                  </label>
                  <input
                    type="text"
                    value={formData.positionInstitution}
                    onChange={(e) =>
                      updateField('positionInstitution', e.target.value)
                    }
                    placeholder="Contoh: Guru / SDN ..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    3c. Tingkat Biaya Perjalanan Dinas <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.travelCostLevel}
                    onChange={(e) =>
                      updateField('travelCostLevel', e.target.value)
                    }
                    required
                    placeholder="Contoh: Rp 150.000 atau Tingkat C (Wajib diisi)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Section B: Rincian Perjalanan */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-600" />
                2. Rincian Perjalanan, Tujuan & Waktu (Butir 4 - 7)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    4. Maksud Perjalanan Dinas *
                  </label>
                  <textarea
                    rows={2}
                    value={formData.purpose}
                    onChange={(e) => updateField('purpose', e.target.value)}
                    required
                    placeholder="Uraikan kegiatan / rapat / workshop / tugas kedinasan"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    5. Alat Angkutan yang Dipergunakan
                  </label>
                  <input
                    type="text"
                    list="sppd-transport-presets"
                    value={formData.transportMode}
                    onChange={(e) =>
                      updateField('transportMode', e.target.value)
                    }
                    placeholder="Kendaraan Pribadi / Umum"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <datalist id="sppd-transport-presets">
                    {TRANSPORT_PRESETS.map((mode) => (
                      <option key={mode} value={mode} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    6a. Tempat Berangkat
                  </label>
                  <input
                    type="text"
                    value={formData.departurePlace}
                    onChange={(e) => handleDeparturePlaceChange(e.target.value)}
                    placeholder="Nama sekolah / lokasi asal"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    6b. Tempat Tujuan *
                  </label>
                  <input
                    type="text"
                    value={formData.destinationPlace}
                    onChange={(e) => handleDestinationChange(e.target.value)}
                    required
                    placeholder="Lokasi / instansi tujuan perjalanan dinas"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    7b. Tanggal Berangkat <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.departureDate}
                    onChange={(e) => handleDepartureDateChange(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tercetak: {formatIndonesianDayAndDate(formData.departureDate)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    7c. Tanggal Harus Kembali / Tiba di Tempat Baru <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.returnDate}
                    min={formData.departureDate || undefined}
                    onChange={(e) => handleReturnDateChange(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tercetak: {formatIndonesianDayAndDate(formData.returnDate)}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    7a. Lamanya Perjalanan Dinas (terhitung otomatis, tetap bisa diedit)
                  </label>
                  <input
                    type="text"
                    value={formData.durationText}
                    onChange={(e) => {
                      const val = e.target.value;
                      const parsed = Number.parseInt(val, 10);
                      setFormData((prev) => ({
                        ...prev,
                        durationText: val,
                        durationDays:
                          Number.isFinite(parsed) && parsed > 0
                            ? parsed
                            : prev.durationDays,
                      }));
                    }}
                    placeholder="Contoh: 1 Hari"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Section C: Pengikut, Anggaran & Pengesahan */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  3. Pengikut (Butir 8) — Opsional
                </h3>
                <button
                  type="button"
                  onClick={handleAddFollower}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pengikut
                </button>
              </div>

              {formData.followers.length === 0 ? (
                <p className="text-xs text-slate-500 italic">
                  Tidak ada pengikut tambahan (tabel cetak tetap menyediakan 3 baris kosong sesuai format resmi).
                </p>
              ) : (
                <div className="space-y-2">
                  {formData.followers.map((row, index) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_170px_1fr_auto] gap-2 items-center bg-slate-50 border border-slate-200/80 rounded-xl p-2.5"
                    >
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          handleUpdateFollower(row.id, 'name', e.target.value)
                        }
                        placeholder={`Nama Pengikut ${index + 1}`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <input
                        type="text"
                        value={row.birthDate}
                        onChange={(e) =>
                          handleUpdateFollower(
                            row.id,
                            'birthDate',
                            e.target.value
                          )
                        }
                        placeholder="Tanggal Lahir"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <input
                        type="text"
                        value={row.notes}
                        onChange={(e) =>
                          handleUpdateFollower(row.id, 'notes', e.target.value)
                        }
                        placeholder="Keterangan"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFollower(row.id)}
                        aria-label="Hapus baris pengikut"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    9a. Pembebanan Anggaran — SKPD
                  </label>
                  <input
                    type="text"
                    value={formData.budgetSkpd}
                    onChange={(e) => updateField('budgetSkpd', e.target.value)}
                    placeholder="Nama Sekolah / SKPD"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      9b. Kode Rekening <span className="text-rose-600">*</span>
                    </label>
                    {formData.budgetAccountCode !== DEFAULT_SPPD_BUDGET_ACCOUNT_CODE && (
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'budgetAccountCode',
                            DEFAULT_SPPD_BUDGET_ACCOUNT_CODE
                          )
                        }
                        className="text-[11px] font-bold text-[#1D63D8] hover:underline cursor-pointer"
                      >
                        Pakai Default
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.budgetAccountCode}
                    onChange={(e) =>
                      updateField('budgetAccountCode', e.target.value)
                    }
                    required
                    placeholder={DEFAULT_SPPD_BUDGET_ACCOUNT_CODE}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#122B52] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    10. Keterangan Lain-Lain
                  </label>
                  <input
                    type="text"
                    value={formData.otherNotes}
                    onChange={(e) => updateField('otherNotes', e.target.value)}
                    placeholder="Keterangan tambahan (opsional)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Dikeluarkan di & Penandatangan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dikeluarkan di
                  </label>
                  <input
                    type="text"
                    value={formData.issuedPlace}
                    onChange={(e) => updateField('issuedPlace', e.target.value)}
                    placeholder="Bekasi"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Dikeluarkan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.issuedDate}
                    onChange={(e) => updateField('issuedDate', e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jabatan Penandatangan
                  </label>
                  <input
                    type="text"
                    value={formData.signerPosition}
                    onChange={(e) =>
                      updateField('signerPosition', e.target.value)
                    }
                    placeholder="Kepala Sekolah"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={formData.signerName}
                    onChange={(e) => updateField('signerName', e.target.value)}
                    placeholder="Otomatis dari Pengaturan"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    NIP Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    value={formData.signerNip}
                    onChange={(e) => updateField('signerNip', e.target.value)}
                    placeholder="Otomatis dari Pengaturan"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex flex-col justify-center gap-2 pt-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.showKop}
                      onChange={(e) => updateField('showKop', e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Tampilkan Kop Surat (Logo Pemda & Sekolah)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.showSignatureAssets}
                      onChange={(e) =>
                        updateField('showSignatureAssets', e.target.checked)
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Tampilkan TTD & Stempel Sekolah (jika tersedia di Pengaturan)
                  </label>
                </div>
              </div>
            </div>

            {/* Section D: Halaman Belakang SPPD (Bagian I - VII) */}
            <div className="border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowBackPageEditor((prev) => !prev)}
                className="w-full flex items-center justify-between rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 px-4 py-3 text-left transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                    4. Pengisian Halaman Belakang SPPD (Bagian I – VIII)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Sesuaikan isi Bagian I (keberangkatan), II–V (persinggahan), VI (tiba kembali & pemeriksaan), serta VII (catatan lain-lain).
                  </p>
                </div>
                {showBackPageEditor ? (
                  <ChevronUp className="w-5 h-5 text-slate-600 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-600 shrink-0" />
                )}
              </button>

              {showBackPageEditor && (
                <div className="mt-4 space-y-5">
                  {/* Bagian I */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#17325C]">
                      Bagian I — Berangkat Awal (Kolom Kanan Atas)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Berangkat dari
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage1.departFrom}
                          onChange={(e) =>
                            updateBackPageField('stage1', {
                              ...formData.backPage.stage1,
                              departFrom: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Tempat Kedudukan
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage1.domicile}
                          onChange={(e) =>
                            updateBackPageField('stage1', {
                              ...formData.backPage.stage1,
                              domicile: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Ke (Tujuan)
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage1.destination}
                          onChange={(e) =>
                            updateBackPageField('stage1', {
                              ...formData.backPage.stage1,
                              destination: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Pada Tanggal
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage1.departDate}
                          onChange={(e) =>
                            updateBackPageField('stage1', {
                              ...formData.backPage.stage1,
                              departDate: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Jabatan Pejabat Penandatangan
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage1.signerTitle}
                          onChange={(e) =>
                            updateBackPageField('stage1', {
                              ...formData.backPage.stage1,
                              signerTitle: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Nama Pejabat
                          </label>
                          <input
                            type="text"
                            value={formData.backPage.stage1.signerName}
                            onChange={(e) =>
                              updateBackPageField('stage1', {
                                ...formData.backPage.stage1,
                                signerName: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            NIP Pejabat
                          </label>
                          <input
                            type="text"
                            value={formData.backPage.stage1.signerNip}
                            onChange={(e) =>
                              updateBackPageField('stage1', {
                                ...formData.backPage.stage1,
                                signerNip: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bagian II - V */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {TRANSIT_STAGE_META.map(({ key, roman, title }) => {
                      const stage = formData.backPage[key];
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-slate-200 p-3.5 space-y-3"
                        >
                          <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#17325C]">
                            Bagian {roman} — {title}
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-2 border-b sm:border-b-0 sm:border-r border-slate-100 pb-2 sm:pb-0 sm:pr-2.5">
                              <p className="text-[11px] font-bold text-slate-500">
                                Kolom Kiri (Tiba)
                              </p>
                              <input
                                type="text"
                                value={stage.arrivedAt}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'arrivedAt',
                                    e.target.value
                                  )
                                }
                                placeholder="Tiba di"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.arrivedDate}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'arrivedDate',
                                    e.target.value
                                  )
                                }
                                placeholder="Pada tanggal"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.arrivedHeadTitle}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'arrivedHeadTitle',
                                    e.target.value
                                  )
                                }
                                placeholder="Kepala"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.arrivedHeadName}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'arrivedHeadName',
                                    e.target.value
                                  )
                                }
                                placeholder="Nama pejabat tujuan (opsional)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.arrivedHeadNip}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'arrivedHeadNip',
                                    e.target.value
                                  )
                                }
                                placeholder="NIP pejabat tujuan (opsional)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                            </div>

                            <div className="space-y-2">
                              <p className="text-[11px] font-bold text-slate-500">
                                Kolom Kanan (Berangkat)
                              </p>
                              <input
                                type="text"
                                value={stage.departedFrom}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedFrom',
                                    e.target.value
                                  )
                                }
                                placeholder="Berangkat dari"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.departedTo}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedTo',
                                    e.target.value
                                  )
                                }
                                placeholder="Ke"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.departedDate}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedDate',
                                    e.target.value
                                  )
                                }
                                placeholder="Pada tanggal"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.departedHeadTitle}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedHeadTitle',
                                    e.target.value
                                  )
                                }
                                placeholder="Kepala"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.departedHeadName}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedHeadName',
                                    e.target.value
                                  )
                                }
                                placeholder="Nama pejabat (opsional)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={stage.departedHeadNip}
                                onChange={(e) =>
                                  updateTransitStageField(
                                    key,
                                    'departedHeadNip',
                                    e.target.value
                                  )
                                }
                                placeholder="NIP pejabat (opsional)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bagian VI, VII, VIII */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#17325C]">
                      Bagian VI – VIII — Tiba Kembali, Pemeriksaan & Catatan
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          VI. Tiba Di (Tempat Kedudukan)
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage6.arrivedAt}
                          onChange={(e) =>
                            updateBackPageField('stage6', {
                              ...formData.backPage.stage6,
                              arrivedAt: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Pada Tanggal
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage6.arrivedDate}
                          onChange={(e) =>
                            updateBackPageField('stage6', {
                              ...formData.backPage.stage6,
                              arrivedDate: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Pejabat yang Memberi Perintah
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.stage6.signerTitle}
                          onChange={(e) =>
                            updateBackPageField('stage6', {
                              ...formData.backPage.stage6,
                              signerTitle: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Nama Kepala Sekolah
                          </label>
                          <input
                            type="text"
                            value={formData.backPage.stage6.signerName}
                            onChange={(e) =>
                              updateBackPageField('stage6', {
                                ...formData.backPage.stage6,
                                signerName: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            NIP Kepala Sekolah
                          </label>
                          <input
                            type="text"
                            value={formData.backPage.stage6.signerNip}
                            onChange={(e) =>
                              updateBackPageField('stage6', {
                                ...formData.backPage.stage6,
                                signerNip: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Keterangan Pemeriksaan
                        </label>
                        <textarea
                          rows={2}
                          value={
                            formData.backPage.stage6.examinationNote ||
                            DEFAULT_SPPD_EXAMINATION_NOTE
                          }
                          onChange={(e) =>
                            updateBackPageField('stage6', {
                              ...formData.backPage.stage6,
                              examinationNote: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          VII. Catatan Lain - Lain
                        </label>
                        <input
                          type="text"
                          value={formData.backPage.section7Notes}
                          onChange={(e) =>
                            updateBackPageField('section7Notes', e.target.value)
                          }
                          placeholder="Catatan tambahan (opsional)"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                      <span className="font-bold text-slate-700">
                        VIII. PERHATIAN:
                      </span>{' '}
                      {DEFAULT_SPPD_ATTENTION_TEXT}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setPreviewModalRecord(formData)}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-blue-600" />
                  Pratinjau
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintDocument(formData)}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-slate-700" />
                  Cetak PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(formData, 'editor')}
                  disabled={downloadingPdfId === 'editor'}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-amber-700" />
                  {downloadingPdfId === 'editor' ? 'Membuat...' : 'Unduh PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleShareSppd(formData)}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  Bagikan WA
                </button>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {editingId && (
                  <button
                    type="button"
                    onClick={handleResetNew}
                    className="h-10 min-w-[104px] inline-flex items-center justify-center px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Batal Edit
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 min-w-[136px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#17325C] text-white text-xs font-bold hover:bg-[#102545] disabled:opacity-60 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  {saving
                    ? 'Menyimpan...'
                    : editingId
                    ? 'Simpan Ubah'
                    : 'Simpan SPPD'}
                </button>
              </div>
            </div>
          </form>

          {/* Inline Live Preview Section */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-4">
            <div className="print-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#17325C]">
                  Pratinjau Dokumen Resmi (A4 Portrait — 2 Halaman)
                </h3>
                <p className="text-xs text-slate-500">
                  Menampilkan halaman depan & halaman belakang sebagai satu dokumen utuh siap cetak.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'Semua (2 Hal.)' },
                    { id: 'front', label: 'Halaman 1 (Depan)' },
                    { id: 'back', label: 'Halaman 2 (Belakang)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVisiblePage(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      visiblePage === item.id
                        ? 'bg-white text-[#17325C] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto py-2 bg-slate-100/70 rounded-xl print:bg-white print:p-0 print:overflow-visible">
              <SppdDocumentPreview
                sppd={activePrintTarget}
                kop={effectiveKop}
                visiblePage={visiblePage}
              />
            </div>
          </div>
        </div>
      )}

      {/* ARCHIVE VIEW (OPERATOR & GURU) */}
      {(activeTab === 'archive' || !isOperator) && (
        <div className="space-y-4">
          <div className="print-hidden rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#17325C]">
                  {isOperator
                    ? 'Arsip Dokumen SPPD Tersimpan'
                    : 'Riwayat & Dokumen SPPD Anda'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isOperator
                    ? 'Lihat kembali, edit, cetak ulang, atau unduh PDF dua halaman untuk setiap SPPD.'
                    : 'Anda dapat melihat pratinjau, mencetak, atau mengunduh PDF dua halaman untuk SPPD Anda.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    placeholder="Cari nomor SPPD, nama, tujuan..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadArchiveExcel}
                  disabled={filteredArchive.length === 0}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  Unduh (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={handleShareArchiveSummary}
                  className="h-10 min-w-[116px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Bagikan WA
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500 font-medium">
                Memuat arsip SPPD dari database...
              </div>
            ) : filteredArchive.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700">
                  {archiveSearch.trim()
                    ? 'Tidak ada SPPD yang cocok dengan pencarian Anda.'
                    : isOperator
                    ? 'Belum ada dokumen SPPD yang tersimpan.'
                    : 'Belum ada SPPD yang diterbitkan untuk akun guru Anda.'}
                </p>
                {isOperator && !archiveSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('editor')}
                    className="h-10 inline-flex items-center justify-center gap-1.5 mt-2 px-4 rounded-xl bg-[#17325C] text-white text-xs font-bold hover:bg-[#102545] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Buat SPPD Pertama
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredArchive.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white hover:border-blue-300 transition-colors p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-extrabold text-[#17325C]">
                          No: {item.sppdNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatIndonesianDayAndDate(item.departureDate)} (
                          {item.durationText || `${item.durationDays} Hari`})
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                        {item.employeeName}
                        {item.employeeNip ? (
                          <span className="ml-2 text-xs font-semibold text-slate-500">
                            NIP. {item.employeeNip}
                          </span>
                        ) : null}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Tujuan:
                        </span>{' '}
                        {item.destinationPlace} — {item.purpose}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewModalRecord(item)}
                        className="h-9 min-w-[84px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        Lihat
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintDocument(item)}
                        className="h-9 min-w-[84px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-700" />
                        Cetak
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadPdf(item, item.id)}
                        disabled={downloadingPdfId === item.id}
                        className="h-9 min-w-[84px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-amber-700" />
                        {downloadingPdfId === item.id ? 'PDF...' : 'PDF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareSppd(item)}
                        className="h-9 min-w-[72px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WA
                      </button>
                      {isOperator && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEditRecord(item)}
                            className="h-9 min-w-[76px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="h-9 min-w-[76px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dedicated hidden print sheet when printing from Archive/Guru tab */}
          <div className="hidden print:block">
            <SppdDocumentPreview
              sppd={activePrintTarget}
              kop={effectiveKop}
              visiblePage="all"
            />
          </div>
        </div>
      )}

      {/* Modal Pratinjau 2 Halaman */}
      <ModalShell
        isOpen={Boolean(previewModalRecord)}
        onClose={() => setPreviewModalRecord(null)}
        title={`Pratinjau SPPD ${previewModalRecord?.sppdNumber || ''}`}
        subtitle="Format A4 Portrait — Halaman Depan & Halaman Belakang"
        maxWidthClass="max-w-5xl"
        overlayClassName="print:hidden"
        headerActions={
          previewModalRecord && (
            <div className="flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={() => handlePrintDocument(previewModalRecord)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadPdf(previewModalRecord, 'modal')
                }
                disabled={downloadingPdfId === 'modal'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17325C] text-white text-xs font-bold hover:bg-[#102545] disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingPdfId === 'modal' ? 'PDF...' : 'Unduh PDF'}
              </button>
              <button
                type="button"
                onClick={() => handleShareSppd(previewModalRecord)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WA
              </button>
            </div>
          )
        }
        bodyClassName="p-3 sm:p-5 bg-slate-100/80"
      >
        {previewModalRecord && (
          <div className="space-y-3">
            <div className="flex justify-center">
              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs">
                {(
                  [
                    { id: 'all', label: 'Semua (2 Halaman)' },
                    { id: 'front', label: 'Halaman 1 (Depan)' },
                    { id: 'back', label: 'Halaman 2 (Belakang)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVisiblePage(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      visiblePage === item.id
                        ? 'bg-[#17325C] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <SppdDocumentPreview
              sppd={previewModalRecord}
              kop={effectiveKop}
              visiblePage={visiblePage}
            />
          </div>
        )}
      </ModalShell>

      {/* Modal Konfirmasi Hapus SPPD */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Hapus Dokumen SPPD?"
        subtitle="Tindakan ini akan menghapus data SPPD secara permanen dari arsip."
        maxWidthClass="max-w-md"
        disableClose={deleting}
        overlayClassName="print:hidden"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
            >
              {deleting ? 'Menghapus...' : 'Ya, Hapus SPPD'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs sm:text-sm text-rose-900 space-y-1">
            <p className="font-bold">Nomor: {deleteTarget.sppdNumber}</p>
            <p>Pegawai: {deleteTarget.employeeName}</p>
            <p>Tujuan: {deleteTarget.destinationPlace}</p>
          </div>
        )}
      </ModalShell>

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
