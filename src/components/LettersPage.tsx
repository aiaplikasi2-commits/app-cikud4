import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  MessageCircle,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  LETTER_TYPE_REGISTRY,
  type LetterPaperSize,
  type LetterRecord,
  type LetterTypeId,
  type StudentAcceptedLetterData,
} from '../types/letter';
import type { SchoolSettings } from '../types/settings';
import type { StudentListItem, StudentRecord } from '../types/student';
import type { TeacherListItem, TeacherRecord } from '../types/teacher';
import { getStudentDetail, listStudents } from '../lib/studentApi';
import { getTeacherDetail, listTeachers } from '../lib/teacherApi';
import {
  createLetterWithIntegration,
  deleteLetter,
  listLetters,
  updateLetterWithIntegration,
  type LetterIntegrationInfo,
} from '../lib/letterApi';
import { previewNextNipd } from '../lib/mutationApi';
import {
  applyStudentToLetterData,
  applyTeacherToSuratTugasData,
  buildSuratTugasParagraph,
  createDefaultLetterData,
  DEFAULT_SURAT_TUGAS_CLOSING,
  formatIndonesianFullDate,
  generateDefaultLetterNumber,
  isStandardLetterNumberStale,
  normalizeLetterNumberKey,
  resolveCustomLetterSigner,
  resolveSuratTugasSigner,
  syncStandardLetterNumberDate,
} from '../lib/letterHelpers';
import { downloadLetterPdf } from '../lib/letterPdf';
import { SuratKeteranganDiterimaPreview } from './SuratKeteranganDiterimaPreview';
import { SuratPindahSekolahPreview } from './SuratPindahSekolahPreview';
import { SuratLainLainPreview } from './SuratLainLainPreview';
import { SuratTugasPreview } from './SuratTugasPreview';
import { ModalShell } from './ModalShell';
import { DinasReportModal } from './DinasReportModal';
import { SuratIcon } from './MenuIcons';
import { WhatsAppShareModal, type WhatsAppSharePayload } from './WhatsAppShareModal';
import { downloadWorkbookXlsx, formatWhatsAppReport } from '../lib/exportAndShare';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import {
  canonicalNipdKeyClient,
  classifyNipdIssueClient,
} from '../types/nipdValidation';

interface LettersPageProps {
  settings: SchoolSettings;
  initialStudent?: StudentRecord | null;
  onClearInitialStudent?: () => void;
  initialTeacher?: TeacherRecord | null;
  onClearInitialTeacher?: () => void;
  onBack: () => void;
  onNavigateSettings: () => void;
  onNavigateStudents: () => void;
  onNavigateMutations?: () => void;
  onNavigateNipdValidation?: () => void;
  onNavigateNoNipd?: () => void;
}

type LettersTab = 'editor' | 'archive';

function buildTeacherAssignmentBody(
  teacher?: Partial<TeacherRecord> | null,
  schoolName?: string
): string {
  const nama = teacher?.nama?.trim() || '[Nama Guru / Tendik]';
  const nip = teacher?.nip?.trim() || teacher?.nuptk?.trim() || '-';
  const pangkat = teacher?.pangkatGolongan?.trim() || '-';
  const jabatan =
    teacher?.jabatan?.trim() || teacher?.jenisPtk?.trim() || 'Guru / Tenaga Kependidikan';
  const unit =
    teacher?.unitKerja?.trim() || schoolName?.trim() || 'Sekolah';

  return `Kepala ${unit} dengan ini menugaskan kepada:\n\nNama             : ${nama}\nNIP / NUPTK      : ${nip}\nPangkat / Gol.   : ${pangkat}\nJabatan          : ${jabatan}\nUnit Kerja       : ${unit}\n\nUntuk melaksanakan tugas kedinasan berupa [uraian kegiatan / tugas] pada tanggal [tanggal pelaksanaan] di [tempat pelaksanaan].\n\nDemikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab dan melaporkan hasilnya setelah selesai bertugas.`;
}

export const LettersPage: React.FC<LettersPageProps> = ({
  settings,
  initialStudent,
  onClearInitialStudent,
  initialTeacher,
  onClearInitialTeacher,
  onBack,
  onNavigateSettings,
  onNavigateStudents,
  onNavigateMutations,
  onNavigateNipdValidation,
  onNavigateNoNipd,
}) => {
  const [activeTab, setActiveTab] = useState<LettersTab>('editor');
  const [selectedType, setSelectedType] = useState<LetterTypeId>(
    'SUKET_SISWA_DITERIMA'
  );

  // Saved letters archive state
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [allArchiveRecords, setAllArchiveRecords] = useState<LetterRecord[]>([]);
  const [totalLetters, setTotalLetters] = useState(0);
  const [nextSeq, setNextSeq] = useState(1);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveTypeFilter, setArchiveTypeFilter] = useState<'ALL' | LetterTypeId>('ALL');
  const [loadingArchive, setLoadingArchive] = useState(true);

  // Linked student directory for auto-fill & rombel suggestions
  const [studentOptions, setStudentOptions] = useState<StudentListItem[]>([]);
  const [activeRombels, setActiveRombels] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingStudentDetail, setLoadingStudentDetail] = useState(false);

  // Linked teacher/tendik directory for Surat Tugas & custom letters
  const [teacherOptions, setTeacherOptions] = useState<TeacherListItem[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [loadingTeacherDetail, setLoadingTeacherDetail] = useState(false);

  const filteredStudentOptions = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return studentOptions;
    return studentOptions.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        (s.nisn && s.nisn.toLowerCase().includes(q)) ||
        (s.nipd && s.nipd.toLowerCase().includes(q)) ||
        (s.rombelSaatIni && s.rombelSaatIni.toLowerCase().includes(q))
    );
  }, [studentOptions, studentSearch]);

  const studentNipdDuplicates = useMemo(() => {
    const map = new Map<string, StudentListItem[]>();
    for (const s of studentOptions) {
      const key = canonicalNipdKeyClient(s.nipd || '');
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(s);
      map.set(key, arr);
    }
    const keys = new Set<string>();
    for (const [k, arr] of map.entries()) {
      if (arr.length > 1) keys.add(k);
    }
    return { map, keys };
  }, [studentOptions]);

  // Active editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<StudentAcceptedLetterData>(() =>
    createDefaultLetterData(settings, 1)
  );
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [generatingNipd, setGeneratingNipd] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LetterRecord | null>(null);
  const [dinasModalOpen, setDinasModalOpen] = useState(false);
  const [integrationBanner, setIntegrationBanner] =
    useState<LetterIntegrationInfo | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<WhatsAppSharePayload | null>(null);

  const existingLetterNumbers = useMemo(
    () =>
      allArchiveRecords
        .filter((item) => item.id !== editingId)
        .map((item) => item.letterNumber),
    [allArchiveRecords, editingId]
  );

  const duplicateLetterRecord = useMemo(() => {
    const key = normalizeLetterNumberKey(formData.letterNumber);
    if (!key) return null;
    return (
      allArchiveRecords.find(
        (item) =>
          item.id !== editingId &&
          normalizeLetterNumberKey(item.letterNumber) === key
      ) ?? null
    );
  }, [allArchiveRecords, editingId, formData.letterNumber]);

  const missingSettingsFields: string[] = [];
  if (!settings.identity.schoolName?.trim()) missingSettingsFields.push('Nama Sekolah');
  if (!settings.principal.name?.trim()) missingSettingsFields.push('Kepala Sekolah');

  const fetchArchive = useCallback(
    async (searchValue?: string, typeValue?: 'ALL' | LetterTypeId, silent = false) => {
      if (!silent) {
        setLoadingArchive(true);
      }
      const effectiveType = typeValue ?? archiveTypeFilter;
      const trimmedSearch = (searchValue ?? '').trim();
      try {
        const res = await listLetters({
          type: effectiveType === 'ALL' ? undefined : effectiveType,
          search: searchValue ?? '',
        });
        setLetters(res.letters);
        setTotalLetters(res.totalAll);
        setNextSeq(res.nextSequenceNumber);

        let fullRecords = res.letters;
        if (effectiveType !== 'ALL' || trimmedSearch !== '') {
          const fullRes = await listLetters();
          fullRecords = fullRes.letters;
        }
        setAllArchiveRecords(fullRecords);
        const usedNumbers = fullRecords.map((item) => item.letterNumber);

        setFormData((prev) => {
          if (editingId) return prev;
          const prevKey = normalizeLetterNumberKey(prev.letterNumber);
          const collides = usedNumbers.some(
            (num) => normalizeLetterNumberKey(num) === prevKey
          );
          const isInitialUntouched =
            !prev.studentName &&
            !prev.customTitle &&
            !prev.customBody &&
            !prev.assigneeName &&
            !prev.taskDescription;
          const staleNumber = isStandardLetterNumberStale(
            prev.letterNumber,
            settings.identity.schoolName
          );
          if (
            (collides ||
              staleNumber ||
              (prev.letterNumber.startsWith('421.2/001/') &&
                res.nextSequenceNumber > 1)) &&
            isInitialUntouched
          ) {
            return {
              ...prev,
              letterNumber: generateDefaultLetterNumber(
                res.nextSequenceNumber,
                settings.identity.schoolName,
                prev.letterDate,
                usedNumbers
              ),
            };
          }
          return prev;
        });
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat arsip surat.'
          );
        }
      } finally {
        if (!silent) {
          setLoadingArchive(false);
        }
      }
    },
    [archiveTypeFilter, editingId, settings.identity.schoolName]
  );

  useEffect(() => {
    void fetchArchive('', archiveTypeFilter);
  }, [fetchArchive, archiveTypeFilter]);

  const refreshStudentDirectory = useCallback(async () => {
    setLoadingStudents(true);
    try {
      const res = await listStudents();
      setStudentOptions(res.students);
      setActiveRombels(res.rombels || []);
    } catch {
      // Non-fatal if student directory is empty
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const refreshTeacherDirectory = useCallback(async () => {
    setLoadingTeachers(true);
    try {
      const res = await listTeachers();
      setTeacherOptions(res.teachers);
    } catch {
      // Non-fatal if teacher directory is empty
    } finally {
      setLoadingTeachers(false);
    }
  }, []);

  useEffect(() => {
    void refreshStudentDirectory();
    void refreshTeacherDirectory();
  }, [refreshStudentDirectory, refreshTeacherDirectory]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        void fetchArchive(archiveSearch, archiveTypeFilter, true);
        void refreshStudentDirectory();
        void refreshTeacherDirectory();
      },
      { intervalMs: 25_000 }
    );
  }, [
    archiveSearch,
    archiveTypeFilter,
    fetchArchive,
    refreshStudentDirectory,
    refreshTeacherDirectory,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchArchive(archiveSearch, archiveTypeFilter);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [archiveSearch, archiveTypeFilter, fetchArchive]);

  useEffect(() => {
    setFormData((prev) => {
      if (editingId) return prev;
      const nextCity = prev.letterCity || settings.identity.city?.trim() || '';
      const nextLoc =
        prev.schoolLocationLine || settings.identity.city?.trim() || '';
      const isInitialUntouched =
        !prev.studentName &&
        !prev.customTitle &&
        !prev.customBody &&
        !prev.assigneeName &&
        !prev.taskDescription;
      const shouldUpdateNumber =
        Boolean(settings.identity.schoolName?.trim()) &&
        (prev.letterNumber.includes('/SEKOLAH/') ||
          prev.letterNumber.includes('/SDN.C04/') ||
          prev.letterNumber.includes('/SDN.CU4/') ||
          prev.letterNumber.startsWith('421/') ||
          (isInitialUntouched &&
            isStandardLetterNumberStale(
              prev.letterNumber,
              settings.identity.schoolName
            )));
      return {
        ...prev,
        letterCity: nextCity,
        schoolLocationLine: nextLoc,
        letterNumber: shouldUpdateNumber
          ? generateDefaultLetterNumber(
              nextSeq,
              settings.identity.schoolName,
              prev.letterDate,
              existingLetterNumbers
            )
          : prev.letterNumber,
      };
    });
  }, [settings, editingId, nextSeq, existingLetterNumbers]);

  useEffect(() => {
    if (!teacherOptions.length) return;
    const principalNip = (settings.principal.nip || '').replace(/\s+/g, '');
    const principalName = (settings.principal.name || '').trim().toLowerCase();
    const matchedPrincipal = teacherOptions.find(
      (t) =>
        (principalNip && (t.nip || '').replace(/\s+/g, '') === principalNip) ||
        (principalName && t.nama.trim().toLowerCase() === principalName)
    );
    if (!matchedPrincipal?.pangkatGolongan) return;
    setFormData((prev) => {
      if (prev.signerRankGrade?.trim()) return prev;
      return {
        ...prev,
        signerRankGrade: matchedPrincipal.pangkatGolongan,
      };
    });
  }, [teacherOptions, settings.principal.nip, settings.principal.name]);

  useEffect(() => {
    if (!initialStudent) return;
    setEditingId(null);
    setLastSavedSnapshot(null);
    setSelectedType('SUKET_PINDAH_SEKOLAH');
    setActiveTab('editor');
    setErrorMsg(null);
    setSuccessMsg(`Data "${initialStudent.nama}" dimuat.`);
    setFormData((prev) => applyStudentToLetterData(prev, initialStudent));
    onClearInitialStudent?.();
  }, [initialStudent, onClearInitialStudent]);

  useEffect(() => {
    if (!initialTeacher) return;
    setEditingId(null);
    setLastSavedSnapshot(null);
    setSelectedType('SURAT_TUGAS');
    setActiveTab('editor');
    setSelectedTeacherId(initialTeacher.id);
    setErrorMsg(null);
    setFormData((prev) => ({
      ...applyTeacherToSuratTugasData(prev, initialTeacher),
      customUseSettingsSigner: true,
      taskDescription:
        prev.taskDescription?.trim() ||
        'melaksanakan tugas mengajar / tugas kedinasan sesuai pembagian tugas',
      taskClosingClause:
        prev.taskClosingClause?.trim() || DEFAULT_SURAT_TUGAS_CLOSING,
    }));
    setSuccessMsg(`Surat Tugas untuk "${initialTeacher.nama}" siap dibuat.`);
    onClearInitialTeacher?.();
  }, [initialTeacher, onClearInitialTeacher]);

  const handleSelectTeacherForSuratTugas = async (teacherId: string) => {
    setSelectedTeacherId(teacherId);
    if (!teacherId) {
      setFormData((prev) => ({
        ...prev,
        assigneeTeacherId: null,
      }));
      return;
    }
    const quick = teacherOptions.find((t) => t.id === teacherId);
    if (quick) {
      setFormData((prev) => applyTeacherToSuratTugasData(prev, quick));
    }
    setLoadingTeacherDetail(true);
    setErrorMsg(null);
    try {
      const detail = await getTeacherDetail(teacherId);
      setFormData((prev) => applyTeacherToSuratTugasData(prev, detail));
      setSuccessMsg(`Data "${detail.nama}" dimuat ke Surat Tugas.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengambil data Guru/PTK.'
      );
    } finally {
      setLoadingTeacherDetail(false);
    }
  };

  const handleSelectTeacherForCustomLetter = async (teacherId: string) => {
    setSelectedTeacherId(teacherId);
    if (!teacherId) return;
    setLoadingTeacherDetail(true);
    setErrorMsg(null);
    try {
      const detail = await getTeacherDetail(teacherId);
      setFormData((prev) => ({
        ...prev,
        paperSize: 'A4',
        customTitle: 'SURAT TUGAS',
        customSubject: prev.customSubject || 'Surat Tugas Mengajar / Tugas Kedinasan',
        customRecipient: detail.nama,
        customBody: buildTeacherAssignmentBody(detail, settings.identity.schoolName),
      }));
      setSuccessMsg(`Data Guru/PTK "${detail.nama}" dimasukkan ke surat.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengambil data Guru/PTK.'
      );
    } finally {
      setLoadingTeacherDetail(false);
    }
  };

  const applyCustomTemplatePreset = (
    preset: 'SURAT_TUGAS' | 'AKTIF_SISWA' | 'UNDANGAN_RAPAT'
  ) => {
    const schoolLabel = settings.identity.schoolName?.trim() || 'Sekolah';
    if (preset === 'SURAT_TUGAS') {
      const picked = teacherOptions.find((t) => t.id === selectedTeacherId);
      setFormData((prev) => ({
        ...prev,
        paperSize: 'A4',
        customTitle: 'SURAT TUGAS',
        customSubject: 'Surat Tugas Mengajar / Tugas Kedinasan',
        customAttachment: '-',
        customRecipient: picked?.nama || prev.customRecipient || 'Guru / Tenaga Kependidikan',
        customBody: buildTeacherAssignmentBody(picked || null, schoolLabel),
      }));
      return;
    }

    if (preset === 'AKTIF_SISWA') {
      const studentName = formData.studentName?.trim() || '[Nama Lengkap Siswa]';
      const studentClass = formData.targetClass?.trim() || '[Kelas / Rombel]';
      const nisn = formData.nipdNisn?.trim() || '[NIPD / NISN]';
      setFormData((prev) => ({
        ...prev,
        paperSize: 'A4',
        customTitle: 'SURAT KETERANGAN AKTIF SEKOLAH',
        customSubject: 'Keterangan Siswa Aktif',
        customAttachment: '-',
        customRecipient: studentName,
        customBody: `Yang bertanda tangan di bawah ini Kepala ${schoolLabel}, menerangkan dengan sesungguhnya bahwa:\n\nNama Siswa       : ${studentName}\nNIPD / NISN      : ${nisn}\nKelas / Rombel   : ${studentClass}\n\nAdalah benar peserta didik yang terdaftar dan aktif mengikuti kegiatan belajar mengajar di ${schoolLabel} pada Tahun Pelajaran ${settings.identity.academicYear?.trim() || 'berjalan'}.\n\nDemikian surat keterangan ini dibuat agar dapat dipergunakan sebagaimana mestinya.`,
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      paperSize: 'A4',
      customTitle: 'SURAT UNDANGAN',
      customSubject: 'Undangan Rapat Koordinasi Sekolah',
      customAttachment: '-',
      customRecipient:
        'Bapak/Ibu Guru, Tendik & Orang Tua/Wali Murid\ndi Tempat',
      customBody: `Dengan hormat,\n\nSehubungan dengan agenda program kerja ${schoolLabel}, kami mengundang Bapak/Ibu untuk hadir pada:\n\nHari / Tanggal   : [Hari, Tanggal]\nWaktu            : 08.00 WIB s.d. selesai\nTempat           : Ruang Rapat / Aula ${schoolLabel}\nAcara            : Rapat Koordinasi Sekolah\n\nMengingat pentingnya agenda tersebut, kami mengharapkan kehadiran Bapak/Ibu tepat pada waktunya.\n\nDemikian undangan ini kami sampaikan. Atas perhatian dan kehadirannya kami ucapkan terima kasih.`,
    }));
  };

  const handleSelectStudentFromDirectory = async (studentId: string) => {
    if (!studentId) {
      setFormData((prev) => ({
        ...prev,
        studentId: null,
      }));
      return;
    }

    setLoadingStudentDetail(true);
    setErrorMsg(null);
    try {
      const detail = await getStudentDetail(studentId);
      setFormData((prev) => applyStudentToLetterData(prev, detail));
      setSuccessMsg(`Data "${detail.nama}" dimuat.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengambil data siswa.'
      );
    } finally {
      setLoadingStudentDetail(false);
    }
  };

  const handleResetNewLetter = (targetType?: LetterTypeId) => {
    const effectiveType = targetType ?? selectedType;
    setEditingId(null);
    setLastSavedSnapshot(null);
    setSelectedTeacherId('');
    setErrorMsg(null);
    setSuccessMsg(null);
    setStudentSearch('');
    const base = createDefaultLetterData(settings, nextSeq);
    base.letterNumber = generateDefaultLetterNumber(
      nextSeq,
      settings.identity.schoolName,
      base.letterDate,
      allArchiveRecords.map((item) => item.letterNumber)
    );
    setFormData(
      effectiveType === 'SURAT_LAIN_LAIN' || effectiveType === 'SURAT_TUGAS'
        ? { ...base, paperSize: 'A4' }
        : base
    );
  };

  const handleSelectType = (nextType: LetterTypeId) => {
    setSelectedType(nextType);
    setErrorMsg(null);
    if (!editingId) {
      setFormData((prev) => {
        const next = { ...prev };
        if (nextType === 'SUKET_SISWA_DITERIMA' && next.studentId) {
          setStudentSearch('');
          next.studentId = null;
          next.studentName = '';
          next.birthPlace = '';
          next.birthDate = '';
          next.gender = 'Laki - Laki';
          next.religion = 'Islam';
          next.address = '';
          next.originSchool = '';
          next.targetClass = '';
        }
        if (
          (nextType === 'SURAT_LAIN_LAIN' || nextType === 'SURAT_TUGAS') &&
          next.paperSize === 'F4' &&
          !next.customTitle &&
          !next.customBody
        ) {
          next.paperSize = 'A4';
        } else if (nextType === 'SUKET_PINDAH_SEKOLAH' && next.paperSize === 'A4') {
          next.paperSize = 'F4';
        }
        return next;
      });
    }
  };

  const handleOpenArchivedLetter = (record: LetterRecord) => {
    const hydrated: StudentAcceptedLetterData = {
      ...createDefaultLetterData(settings, nextSeq),
      ...record.data,
    };
    setEditingId(record.id);
    setSelectedType(record.type);
    setSelectedTeacherId(record.data.assigneeTeacherId || '');
    setFormData(hydrated);
    setLastSavedSnapshot(JSON.stringify({ type: record.type, data: hydrated }));
    setActiveTab('editor');
    setErrorMsg(null);
    setSuccessMsg(`Arsip ${record.letterNumber} dibuka.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePreviewNipd = async () => {
    setGeneratingNipd(true);
    setErrorMsg(null);
    try {
      const res = await previewNextNipd({
        targetClass: formData.targetClass || 'Kelas 1',
        academicYear: settings.identity.academicYear || '',
        entryDate: formData.letterDate,
      });
      if (res.limitReached) {
        setErrorMsg(
          res.warning || 'Nomor urut NIPD pada kombinasi tahun dan kelas ini sudah mencapai batas maksimal 9999.'
        );
        return;
      }
      setFormData((prev) => {
        const cleanNisn = (prev.nisn || '').trim();
        return {
          ...prev,
          nipd: res.nipd,
          nipdNisn: cleanNisn ? `${res.nipd} / ${cleanNisn}` : res.nipd,
        };
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat pratinjau NIPD.'
      );
    } finally {
      setGeneratingNipd(false);
    }
  };

  const handleSave = async (): Promise<LetterRecord | null> => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIntegrationBanner(null);

    if (!formData.letterNumber.trim()) {
      setErrorMsg('Nomor surat wajib diisi.');
      return null;
    }
    if (duplicateLetterRecord) {
      setErrorMsg(
        `Nomor surat "${formData.letterNumber}" sudah ada di arsip (${duplicateLetterRecord.title} — ${duplicateLetterRecord.recipientName}). Gunakan nomor surat berbeda agar tidak ganda.`
      );
      return null;
    }
    if (selectedType === 'SURAT_TUGAS') {
      if (!(formData.assigneeName || '').trim()) {
        setErrorMsg('Nama pegawai yang ditugaskan wajib diisi.');
        return null;
      }
      if (!(formData.taskDescription || '').trim()) {
        setErrorMsg('Uraian tugas wajib diisi.');
        return null;
      }
    } else if (selectedType === 'SURAT_LAIN_LAIN') {
      if (!formData.customTitle.trim()) {
        setErrorMsg('Judul surat wajib diisi.');
        return null;
      }
      if (!formData.customBody.trim()) {
        setErrorMsg('Isi surat wajib diisi.');
        return null;
      }
    } else if (!formData.studentName.trim()) {
      setErrorMsg('Nama siswa wajib diisi.');
      return null;
    } else if (
      selectedType === 'SUKET_SISWA_DITERIMA' &&
      !formData.nisn?.trim() &&
      !formData.nipd?.trim() &&
      formData.autoGenerateNipd === false
    ) {
      setErrorMsg(
        'Isi NISN/NIPD atau aktifkan "Buat NIPD Otomatis" agar siswa dapat didaftarkan ke Data Siswa.'
      );
      return null;
    }

    setSaving(true);
    try {
      const result = editingId
        ? await updateLetterWithIntegration(editingId, {
            type: selectedType,
            data: formData,
          })
        : await createLetterWithIntegration({
            type: selectedType,
            data: formData,
          });

      const saved = result.letter;
      const hydrated: StudentAcceptedLetterData = {
        ...createDefaultLetterData(settings, nextSeq),
        ...saved.data,
      };
      setEditingId(saved.id);
      setFormData(hydrated);
      setLastSavedSnapshot(JSON.stringify({ type: saved.type, data: hydrated }));

      if (result.integration) {
        setIntegrationBanner(result.integration);
        if (result.integration.action === 'STUDENT_EXITED') {
          setSuccessMsg(
            `Surat ${saved.letterNumber} tersimpan ke arsip. "${result.integration.studentName}" berstatus Keluar dan dipindahkan ke Rekap Mutasi.`
          );
        } else {
          setSuccessMsg(
            `Surat ${saved.letterNumber} tersimpan ke arsip. "${result.integration.studentName}" terdaftar aktif (NIPD: ${result.integration.nipd || '—'}) di kelas ${result.integration.targetClass || '—'}.`
          );
        }
        await refreshStudentDirectory();
      } else {
        setSuccessMsg(
          editingId
            ? `Surat ${saved.letterNumber} diperbarui & tersimpan di Arsip.`
            : `Surat ${saved.letterNumber} otomatis tersimpan ke Arsip.`
        );
      }

      await fetchArchive(archiveSearch, archiveTypeFilter);
      return saved;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan surat.'
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const ensureLetterArchived = async (): Promise<StudentAcceptedLetterData | null> => {
    const currentSnapshot = JSON.stringify({ type: selectedType, data: formData });
    if (editingId && lastSavedSnapshot === currentSnapshot) {
      return formData;
    }
    const saved = await handleSave();
    return saved ? saved.data : null;
  };

  const handleDownloadPdf = async () => {
    setErrorMsg(null);
    setDownloadingPdf(true);
    try {
      const archivedData = await ensureLetterArchived();
      if (!archivedData) return;
      await downloadLetterPdf(selectedType, archivedData, settings);
      setSuccessMsg('Surat tersimpan otomatis ke Arsip & PDF berhasil diunduh.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh PDF surat.'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintLetter = async () => {
    const archivedData = await ensureLetterArchived();
    if (!archivedData) return;
    window.requestAnimationFrame(() => {
      window.print();
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteLetter(deleteTarget.id);
      if (editingId === deleteTarget.id) {
        setEditingId(null);
        setLastSavedSnapshot(null);
        setFormData(createDefaultLetterData(settings, Math.max(1, nextSeq - 1)));
      }
      setSuccessMsg(`Arsip ${deleteTarget.letterNumber} dihapus.`);
      setDeleteTarget(null);
      await fetchArchive(archiveSearch, archiveTypeFilter);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus arsip.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const paperLabel =
    selectedType === 'SUKET_PINDAH_SEKOLAH'
      ? formData.paperSize === 'LEGAL'
        ? 'Legal'
        : 'F4'
      : selectedType === 'SURAT_LAIN_LAIN' || selectedType === 'SURAT_TUGAS'
        ? formData.paperSize === 'LEGAL'
          ? 'Legal'
          : formData.paperSize === 'F4'
            ? 'F4'
            : 'A4'
        : 'A4';

  const resolvedCustomSigner = resolveCustomLetterSigner(formData, settings);
  const resolvedTugasSigner = resolveSuratTugasSigner(formData, settings);

  const handleShareLetterDraft = (
    type: LetterTypeId,
    data: StudentAcceptedLetterData
  ) => {
    const typeLabel =
      type === 'SUKET_PINDAH_SEKOLAH'
        ? 'Surat Keterangan Pindah Sekolah'
        : type === 'SURAT_TUGAS'
          ? 'Surat Tugas'
          : type === 'SURAT_LAIN_LAIN'
            ? data.customTitle?.trim() || 'Surat Sekolah'
            : 'Surat Keterangan Siswa Diterima';

    const lines: string[] = [
      `Jenis Surat: ${typeLabel}`,
      `Nomor Surat: ${data.letterNumber || '-'}`,
      `Tanggal Surat: ${formatIndonesianFullDate(data.letterDate) || data.letterDate || '-'}`,
    ];

    if (type === 'SURAT_TUGAS') {
      lines.push(`Yang Ditugaskan: ${data.assigneeName || '-'}`);
      lines.push(`NIP/NIK: ${data.assigneeNipNik || '-'}`);
      lines.push(`Jabatan: ${data.assigneePosition || '-'}`);
      lines.push('');
      lines.push(buildSuratTugasParagraph(data));
    } else if (type === 'SURAT_LAIN_LAIN') {
      lines.push(`Perihal: ${data.customSubject || '-'}`);
      lines.push(`Tujuan/Penerima: ${data.customRecipient || '-'}`);
      if (data.customBody?.trim()) {
        lines.push('');
        lines.push(data.customBody.trim().slice(0, 700));
      }
    } else {
      lines.push(`Nama Siswa: ${data.studentName || '-'}`);
      if (data.nipdNisn || data.nisn || data.nipd) {
        lines.push(
          `NIPD / NISN: ${data.nipdNisn || [data.nipd, data.nisn].filter(Boolean).join(' / ') || '-'}`
        );
      }
      lines.push(`Kelas / Rombel: ${data.targetClass || '-'}`);
      if (type === 'SUKET_PINDAH_SEKOLAH') {
        lines.push(`Sekolah Tujuan: ${data.destinationSchool || '-'}`);
        lines.push(`Alasan Pindah: ${data.transferReason || '-'}`);
      } else {
        lines.push(`Asal Sekolah: ${data.originSchool || '-'}`);
      }
    }

    setSharePayload({
      title: typeLabel,
      subtitle: data.letterNumber || 'Draft Surat',
      downloadFilename: `surat-${(data.letterNumber || 'draft').replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
      message: formatWhatsAppReport({
        title: typeLabel,
        schoolName: settings.identity.schoolName,
        lines,
      }),
    });
  };

  const handleDownloadArchiveXlsx = () => {
    downloadWorkbookXlsx({
      filename: 'arsip-surat-sekolah',
      sheets: [
        {
          name: 'Arsip Surat',
          title: 'ARSIP SURAT RESMI SEKOLAH',
          subtitle: settings.identity.schoolName || 'Sekolah',
          headers: [
            'No',
            'Jenis Surat',
            'Nomor Surat',
            'Tujuan / Nama',
            'Kelas / Perihal / Tugas',
            'Tanggal Surat',
            'Sekolah Asal / Tujuan',
          ],
          rows: letters.map((l, idx) => [
            idx + 1,
            l.type === 'SUKET_PINDAH_SEKOLAH'
              ? 'Pindah Sekolah'
              : l.type === 'SURAT_TUGAS'
                ? 'Surat Tugas'
                : l.type === 'SURAT_LAIN_LAIN'
                  ? l.data.customTitle?.trim() || l.title || 'Surat Lain-lain'
                  : 'Ket. Diterima',
            l.letterNumber,
            l.recipientName,
            l.type === 'SURAT_TUGAS'
              ? l.data.taskDescription || l.data.assigneePosition || '-'
              : l.type === 'SURAT_LAIN_LAIN'
                ? l.data.customSubject || '-'
                : l.data.targetClass || '-',
            formatIndonesianFullDate(l.letterDate) || l.letterDate || '-',
            l.type === 'SUKET_PINDAH_SEKOLAH'
              ? l.data.destinationSchool || '-'
              : l.type === 'SUKET_SISWA_DITERIMA'
                ? l.data.originSchool || '-'
                : '-',
          ]),
        },
      ],
    });
    setSuccessMsg(`Rekap ${letters.length} arsip surat berhasil diunduh ke Excel.`);
  };

  const handleShareArchiveSummary = () => {
    const sampleLines = letters.slice(0, 15).map((l, idx) => {
      const label =
        l.type === 'SUKET_PINDAH_SEKOLAH'
          ? 'Pindah'
          : l.type === 'SURAT_TUGAS'
            ? 'Tugas'
            : l.type === 'SURAT_LAIN_LAIN'
              ? l.data.customTitle?.trim() || 'Surat'
              : 'Diterima';
      return `${idx + 1}. [${label}] ${l.letterNumber} — ${l.recipientName} (${formatIndonesianFullDate(l.letterDate) || l.letterDate})`;
    });
    if (letters.length > 15) {
      sampleLines.push(`... dan ${letters.length - 15} surat lainnya.`);
    }
    setSharePayload({
      title: 'Rekap Arsip Surat Sekolah',
      subtitle: `${letters.length} surat ditampilkan`,
      downloadFilename: 'rekap-arsip-surat',
      message: formatWhatsAppReport({
        title: 'REKAP ARSIP SURAT SEKOLAH',
        schoolName: settings.identity.schoolName,
        subtitle: `Total ditampilkan: ${letters.length} dari ${totalLetters} arsip`,
        lines:
          sampleLines.length > 0
            ? sampleLines
            : ['Belum ada arsip surat yang cocok dengan filter saat ini.'],
      }),
    });
  };

  return (
    <div className="pt-4 sm:pt-6 space-y-4">
      {/* Header Halaman Surat */}
      <div className="print-hidden relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFE3B3] via-[#F7BE72] to-[#E59337] border border-[#FFD38C]/90 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_10px_24px_-6px_rgba(229,147,55,0.38)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/90 hover:bg-white text-[#2D1804] shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <SuratIcon className="w-11 h-11 shrink-0 hidden sm:block drop-shadow-xs" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-[#2D1804] leading-tight truncate">
              Surat Sekolah
            </h1>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-1 rounded-xl bg-black/10 p-1 self-start sm:self-auto backdrop-blur-xs">
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            className={`inline-flex items-center justify-center gap-1.5 h-9 min-w-[106px] rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              activeTab === 'editor'
                ? 'bg-white text-[#2D1804] shadow-xs'
                : 'text-[#3B2005] hover:bg-white/45'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Buat Surat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`inline-flex items-center justify-center gap-1.5 h-9 min-w-[106px] rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer tabular-nums ${
              activeTab === 'archive'
                ? 'bg-white text-[#2D1804] shadow-xs'
                : 'text-[#3B2005] hover:bg-white/45'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            Arsip ({totalLetters})
          </button>
          <button
            type="button"
            onClick={() => setDinasModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 min-w-[106px] rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-all cursor-pointer text-[#3B2005] hover:bg-white/60 bg-white/30"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Laporan Dinas
          </button>
        </div>
      </div>

      {/* Ringkasan Sekolah */}
      <div className="print-hidden">
        {missingSettingsFields.length > 0 ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Lengkapi <strong>{missingSettingsFields.join(', ')}</strong> di Pengaturan.
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateSettings}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              Pengaturan
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
              <strong className="text-[#17325C]">{settings.identity.schoolName}</strong>
              <span>
                Kepsek: <strong className="text-[#17325C]">{settings.principal.name}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onNavigateNoNipd && (
                <button
                  type="button"
                  onClick={onNavigateNoNipd}
                  className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[104px] rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3 text-xs font-semibold text-amber-900 whitespace-nowrap cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
                  Tanpa NIPD
                </button>
              )}
              {onNavigateNipdValidation && (
                <button
                  type="button"
                  onClick={onNavigateNipdValidation}
                  className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[104px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 text-xs font-semibold text-[#1D63D8] whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Cek NIPD
                </button>
              )}
              {onNavigateMutations && (
                <button
                  type="button"
                  onClick={onNavigateMutations}
                  className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[104px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 text-xs font-semibold text-[#1D63D8] whitespace-nowrap cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Rekap Mutasi
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateStudents}
                className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[104px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-blue-600" />
                Data Siswa
              </button>
              <button
                type="button"
                onClick={onNavigateSettings}
                className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[104px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <SettingsIcon className="w-3.5 h-3.5 text-blue-600" />
                Pengaturan
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Notifikasi */}
      {successMsg && (
        <div
          role="status"
          className="print-hidden flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs sm:text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {integrationBanner && (
              <>
                <button
                  type="button"
                  onClick={onNavigateStudents}
                  className="rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 cursor-pointer whitespace-nowrap"
                >
                  Cek Data Siswa
                </button>
                {onNavigateMutations && (
                  <button
                    type="button"
                    onClick={onNavigateMutations}
                    className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    Lihat Rekap Mutasi
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setSuccessMsg(null);
                setIntegrationBanner(null);
              }}
              className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="print-hidden flex items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2 text-xs sm:text-sm text-rose-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-rose-700 hover:text-rose-900 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'editor' ? (
        <div className="space-y-4">
          {/* Pemilih Jenis Surat */}
          <section className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Jenis Surat
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={() => handleResetNewLetter()}
                  className="inline-flex items-center justify-center gap-1.5 h-9 min-w-[116px] rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3.5 text-xs font-bold text-[#1D63D8] whitespace-nowrap cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Surat Baru
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {LETTER_TYPE_REGISTRY.map((item) => {
                const isSelected = selectedType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectType(item.id)}
                    className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1D63D8] bg-blue-50/70 ring-2 ring-blue-600/15'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-extrabold text-[#17325C]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Formulir Input */}
          <section className="print-hidden bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-4">
            {/* Ambil Data Siswa (khusus Surat Keterangan Pindah Sekolah; Surat Ket. Diterima diisi manual) */}
            {selectedType === 'SUKET_PINDAH_SEKOLAH' && (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="letter-student-picker"
                    className="text-xs font-extrabold text-[#17325C] flex items-center gap-1.5"
                  >
                    <Users className="w-4 h-4 text-[#1D63D8]" />
                    Data Siswa ({studentOptions.length})
                  </label>
                {formData.studentId && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, studentId: null }))
                    }
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    Lepas Siswa
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="letter-student-search"
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    disabled={loadingStudents}
                    placeholder="Cari nama anak, NISN, atau kelas..."
                    aria-label="Cari nama anak"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  {studentSearch && (
                    <button
                      type="button"
                      onClick={() => setStudentSearch('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {studentSearch.trim() !== '' && (
                  <div className="rounded-xl border border-blue-200 bg-white max-h-44 overflow-y-auto divide-y divide-slate-100 shadow-xs">
                    {filteredStudentOptions.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-slate-500">
                        Tidak ditemukan. Isi manual di bawah.
                      </p>
                    ) : (
                      filteredStudentOptions.slice(0, 25).map((s) => {
                        const isSelected = formData.studentId === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={loadingStudentDetail}
                            onClick={() => {
                              handleSelectStudentFromDirectory(s.id);
                              setStudentSearch('');
                            }}
                            className={`w-full text-left px-3 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50 text-[#1D63D8] font-bold'
                                : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <span className="truncate font-semibold">{s.nama}</span>
                            <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                              {[s.rombelSaatIni, s.nisn ? `NISN ${s.nisn}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                <select
                  id="letter-student-picker"
                  value={formData.studentId || ''}
                  disabled={loadingStudents || loadingStudentDetail}
                  onChange={(e) => handleSelectStudentFromDirectory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">
                    {loadingStudents
                      ? 'Memuat siswa...'
                      : '— Pilih Siswa atau Isi Manual —'}
                  </option>
                    {filteredStudentOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama}
                        {s.nisn ? ` · ${s.nisn}` : ''}
                        {s.rombelSaatIni ? ` (${s.rombelSaatIni})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Metadata Surat */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="letter-number"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Nomor Surat *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        letterNumber: generateDefaultLetterNumber(
                          nextSeq,
                          settings.identity.schoolName,
                          prev.letterDate,
                          existingLetterNumbers
                        ),
                      }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D63D8] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Otomatis
                  </button>
                </div>
                <input
                  id="letter-number"
                  type="text"
                  value={formData.letterNumber}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      letterNumber: e.target.value,
                    }))
                  }
                  placeholder="421.2/001/SDN.CU04/XII/2026"
                  className={`w-full rounded-xl border bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    duplicateLetterRecord
                      ? 'border-rose-400 focus:border-rose-600 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                  }`}
                />
                {duplicateLetterRecord && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    Nomor ganda! Sudah dipakai di arsip ({duplicateLetterRecord.title} — {duplicateLetterRecord.recipientName}). Klik &quot;Otomatis&quot; untuk nomor baru.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="letter-date"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Tanggal Surat
                </label>
                <input
                  id="letter-date"
                  type="date"
                  value={formData.letterDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      letterDate: nextDate,
                      letterNumber: editingId
                        ? prev.letterNumber
                        : syncStandardLetterNumberDate(
                            prev.letterNumber,
                            nextDate,
                            settings.identity.schoolName
                          ),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="letter-city"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Kota / Kabupaten
                </label>
                <input
                  id="letter-city"
                  type="text"
                  value={formData.letterCity}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      letterCity: e.target.value,
                    }))
                  }
                  placeholder="Bekasi"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="school-location-line"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Wilayah Sekolah
                </label>
                <input
                  id="school-location-line"
                  type="text"
                  value={formData.schoolLocationLine}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      schoolLocationLine: e.target.value,
                    }))
                  }
                  placeholder="Kecamatan Bantargebang Kota Bekasi"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {(selectedType === 'SUKET_PINDAH_SEKOLAH' ||
                selectedType === 'SURAT_TUGAS' ||
                selectedType === 'SURAT_LAIN_LAIN') && (
                <div>
                  <label
                    htmlFor="letter-paper-size"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Ukuran Kertas Cetak
                  </label>
                  <select
                    id="letter-paper-size"
                    value={formData.paperSize}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        paperSize: e.target.value as LetterPaperSize,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {(selectedType === 'SURAT_LAIN_LAIN' ||
                      selectedType === 'SURAT_TUGAS') && (
                      <option value="A4">A4 (210 x 297 mm)</option>
                    )}
                    <option value="F4">F4 (215 x 330 mm)</option>
                    <option value="LEGAL">Legal (215,9 x 355,6 mm)</option>
                  </select>
                </div>
              )}
            </div>

            {/* Form Spesifik Jenis Surat */}
            {selectedType === 'SURAT_TUGAS' ? (
              <div className="pt-3 border-t border-slate-100 space-y-4">
                {/* Tarik Data Guru / Tendik */}
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/45 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="surat-tugas-teacher-picker"
                      className="text-xs font-extrabold text-[#17325C] flex items-center gap-1.5"
                    >
                      <Users className="w-4 h-4 text-[#1D63D8]" />
                      Pilih Guru / Tendik ({teacherOptions.length})
                    </label>
                    {selectedTeacherId && (
                      <button
                        type="button"
                        onClick={() => handleSelectTeacherForSuratTugas('')}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                      >
                        Lepas Pilihan
                      </button>
                    )}
                  </div>
                  <select
                    id="surat-tugas-teacher-picker"
                    value={selectedTeacherId}
                    disabled={loadingTeachers || loadingTeacherDetail}
                    onChange={(e) => handleSelectTeacherForSuratTugas(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">
                      {loadingTeachers
                        ? 'Memuat daftar Guru/Tendik...'
                        : '— Pilih Guru / Tendik atau Isi Manual —'}
                    </option>
                    {teacherOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nama}
                        {t.jabatan || t.jenisPtk ? ` · ${t.jabatan || t.jenisPtk}` : ''}
                        {t.nip ? ` (${t.nip})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Blok 1: Pemberi Tugas (Yang bertanda tangan dibawah ini) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Pemberi Tugas (Yang bertanda tangan)
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#17325C] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.customUseSettingsSigner !== false}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            customUseSettingsSigner: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-blue-600"
                      />
                      Otomatis dari Pengaturan Kepala Sekolah
                    </label>
                  </div>

                  {formData.customUseSettingsSigner !== false ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 space-y-0.5">
                        <p>
                          <span className="text-slate-500">Nama:</span>{' '}
                          <strong className="text-[#17325C]">
                            {resolvedTugasSigner.name}
                          </strong>
                        </p>
                        <p>
                          <span className="text-slate-500">NIP:</span>{' '}
                          {resolvedTugasSigner.nip || '—'} ·{' '}
                          <span className="text-slate-500">Jabatan:</span>{' '}
                          {resolvedTugasSigner.positionLine}
                        </p>
                      </div>
                      <div>
                        <label
                          htmlFor="tugas-signer-rank"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Pangkat / Golongan
                        </label>
                        <input
                          id="tugas-signer-rank"
                          type="text"
                          value={formData.signerRankGrade || ''}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              signerRankGrade: e.target.value,
                            }))
                          }
                          placeholder="Pembina Utama Muda/IV/C"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="tugas-signer-name"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Nama Pemberi Tugas
                        </label>
                        <input
                          id="tugas-signer-name"
                          type="text"
                          value={formData.customSignerName}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerName: e.target.value,
                            }))
                          }
                          placeholder={settings.principal.name || 'Nama & gelar'}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="tugas-signer-nip"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          NIP
                        </label>
                        <input
                          id="tugas-signer-nip"
                          type="text"
                          value={formData.customSignerNip}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerNip: e.target.value,
                            }))
                          }
                          placeholder={settings.principal.nip || 'NIP'}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="tugas-signer-rank"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Pangkat / Golongan
                        </label>
                        <input
                          id="tugas-signer-rank"
                          type="text"
                          value={formData.signerRankGrade || ''}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              signerRankGrade: e.target.value,
                            }))
                          }
                          placeholder="Pembina Utama Muda/IV/C"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="tugas-signer-position"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Jabatan
                        </label>
                        <input
                          id="tugas-signer-position"
                          type="text"
                          value={formData.customSignerPosition}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerPosition: e.target.value,
                            }))
                          }
                          placeholder={settings.principal.position || 'Kepala Sekolah'}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Blok 2: Menugaskan Kepada */}
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Menugaskan Kepada
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="tugas-assignee-name"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Nama Pegawai *
                      </label>
                      <input
                        id="tugas-assignee-name"
                        type="text"
                        value={formData.assigneeName || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            assigneeName: e.target.value,
                          }))
                        }
                        placeholder="PUJI RIANTI, M.Pd"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="tugas-assignee-nip"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        NIP / NIK
                      </label>
                      <input
                        id="tugas-assignee-nip"
                        type="text"
                        value={formData.assigneeNipNik || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            assigneeNipNik: e.target.value,
                          }))
                        }
                        placeholder="19851030 202321 2 021"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="tugas-assignee-position"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Jabatan
                      </label>
                      <input
                        id="tugas-assignee-position"
                        type="text"
                        value={formData.assigneePosition || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            assigneePosition: e.target.value,
                          }))
                        }
                        placeholder="Guru Kelas"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>
                </div>

                {/* Blok 3: Uraian Tugas & Tanggal */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="tugas-description"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Untuk (Uraian Tugas) *
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            taskDescription:
                              'menjadi bendahara pengeluaran/Bendahara BOSP tahun anggaran 2026',
                          }))
                        }
                        className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 text-[11px] font-bold text-indigo-800 whitespace-nowrap cursor-pointer"
                      >
                        Bendahara BOSP
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            taskDescription:
                              'melaksanakan tugas sebagai Guru Kelas dan kegiatan belajar mengajar',
                          }))
                        }
                        className="h-8 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap cursor-pointer"
                      >
                        Wali Kelas / Mengajar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            taskDescription:
                              'melaksanakan tugas sebagai Panitia Kegiatan Sekolah',
                          }))
                        }
                        className="h-8 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 text-[11px] font-bold text-blue-800 whitespace-nowrap cursor-pointer"
                      >
                        Panitia Kegiatan
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="tugas-description"
                    rows={2}
                    value={formData.taskDescription || ''}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        taskDescription: e.target.value,
                      }))
                    }
                    placeholder="menjadi bendahara pengeluaran/Bendahara BOSP tahun anggaran 2026"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="tugas-start-date"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Tanggal Mulai Berlaku
                      </label>
                      <input
                        id="tugas-start-date"
                        type="date"
                        value={formData.taskStartDate || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            taskStartDate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="tugas-end-date"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Tanggal Selesai Berlaku
                      </label>
                      <input
                        id="tugas-end-date"
                        type="date"
                        value={formData.taskEndDate || ''}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            taskEndDate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tugas-closing"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Kalimat Penutup
                    </label>
                    <textarea
                      id="tugas-closing"
                      rows={2}
                      value={formData.taskClosingClause ?? DEFAULT_SURAT_TUGAS_CLOSING}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          taskClosingClause: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>
              </div>
            ) : selectedType === 'SURAT_LAIN_LAIN' ? (
              <div className="pt-3 border-t border-slate-100 space-y-4">
                {/* Banner Sinkronisasi Pengaturan */}
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-700 space-y-0.5">
                    <p className="font-extrabold text-[#17325C]">
                      Format &amp; Identitas Otomatis Tersinkron dengan Pengaturan
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Kop:{' '}
                      <strong>
                        {settings.files.kop?.url
                          ? 'Gambar Kop Terpasang'
                          : 'Otomatis Logo + Identitas Sekolah'}
                      </strong>{' '}
                      · Logo:{' '}
                      <strong>
                        {settings.files.logo?.url ? 'Ada' : 'Belum diunggah'}
                      </strong>{' '}
                      · TTD &amp; Stempel:{' '}
                      <strong>
                        {settings.files.ttd?.url || settings.files.stempel?.url
                          ? 'Terpasang'
                          : 'Belum diunggah'}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-[#1D63D8] whitespace-nowrap cursor-pointer"
                  >
                    <SettingsIcon className="w-3.5 h-3.5" />
                    Ubah di Pengaturan
                  </button>
                </div>

                {/* Template Cepat & Tarik Data Guru/PTK */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#17325C]">
                      Template Cepat &amp; Tarik Data Guru/PTK
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyCustomTemplatePreset('SURAT_TUGAS')}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-800 cursor-pointer whitespace-nowrap"
                      >
                        Template Surat Tugas
                      </button>
                      <button
                        type="button"
                        onClick={() => applyCustomTemplatePreset('AKTIF_SISWA')}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        Ket. Aktif Siswa
                      </button>
                      <button
                        type="button"
                        onClick={() => applyCustomTemplatePreset('UNDANGAN_RAPAT')}
                        className="rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800 cursor-pointer whitespace-nowrap"
                      >
                        Undangan Rapat
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <label
                      htmlFor="custom-letter-teacher-picker"
                      className="text-[11px] font-semibold text-slate-600"
                    >
                      Isi otomatis Surat Tugas dari Data Guru &amp; Tendik ({teacherOptions.length}):
                    </label>
                    <select
                      id="custom-letter-teacher-picker"
                      value={selectedTeacherId}
                      disabled={loadingTeachers || loadingTeacherDetail}
                      onChange={(e) => handleSelectTeacherForCustomLetter(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="">
                        {loadingTeachers
                          ? 'Memuat daftar Guru/PTK...'
                          : '— Pilih Guru / Tendik (Opsional) —'}
                      </option>
                      {teacherOptions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nama}
                          {t.jabatan || t.jenisPtk ? ` · ${t.jabatan || t.jenisPtk}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Judul, Lampiran, Perihal & Tujuan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="custom-letter-title"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Judul Surat *
                    </label>
                    <input
                      id="custom-letter-title"
                      type="text"
                      list="custom-letter-title-suggestions"
                      value={formData.customTitle}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          customTitle: e.target.value,
                        }))
                      }
                      placeholder="Contoh: SURAT PEMBERITAHUAN / SURAT UNDANGAN / SURAT TUGAS"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <datalist id="custom-letter-title-suggestions">
                      <option value="SURAT PEMBERITAHUAN" />
                      <option value="SURAT UNDANGAN" />
                      <option value="SURAT TUGAS" />
                      <option value="SURAT EDARAN" />
                      <option value="SURAT KETERANGAN" />
                      <option value="SURAT PERMOHONAN" />
                      <option value="SURAT PERNYATAAN" />
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="custom-letter-subject"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Perihal (Opsional)
                    </label>
                    <input
                      id="custom-letter-subject"
                      type="text"
                      value={formData.customSubject}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          customSubject: e.target.value,
                        }))
                      }
                      placeholder="Contoh: Undangan Rapat Wali Murid"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="custom-letter-attachment"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Lampiran (Opsional)
                    </label>
                    <input
                      id="custom-letter-attachment"
                      type="text"
                      value={formData.customAttachment}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          customAttachment: e.target.value,
                        }))
                      }
                      placeholder="Contoh: - atau 1 (Satu) Berkas"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="custom-letter-recipient"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Tujuan Surat / Kepada Yth. (Opsional)
                    </label>
                    <textarea
                      id="custom-letter-recipient"
                      rows={2}
                      value={formData.customRecipient}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          customRecipient: e.target.value,
                        }))
                      }
                      placeholder={"Contoh:\nBapak/Ibu Orang Tua / Wali Murid Kelas I - VI\ndi Tempat"}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                {/* Isi Surat Bebas */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="custom-letter-body"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Isi Surat *
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            customBody: prev.customBody.trim()
                              ? `Dengan hormat,\n\n${prev.customBody}`
                              : 'Dengan hormat,\n\nSehubungan dengan ...',
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        + Salam Pembuka
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            customBody: prev.customBody.trim()
                              ? `${prev.customBody.replace(/\s+$/, '')}\n\nDemikian surat ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.`
                              : 'Demikian surat ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.',
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        + Penutup Resmi
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="custom-letter-body"
                    rows={10}
                    value={formData.customBody}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        customBody: e.target.value,
                      }))
                    }
                    placeholder="Ketik isi surat secara bebas di sini. Gunakan baris kosong untuk memisahkan paragraf..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <p className="text-[11px] text-slate-500">
                    Tips: Tekan Enter dua kali untuk membuat jarak antar paragraf secara rapi pada pratinjau &amp; PDF.
                  </p>
                </div>

                {/* Penandatangan Surat (Otomatis Pengaturan atau Custom) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Penandatangan Surat
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#17325C] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.customUseSettingsSigner !== false}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            customUseSettingsSigner: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-blue-600"
                      />
                      Otomatis dari Pengaturan Kepala Sekolah
                    </label>
                  </div>

                  {formData.customUseSettingsSigner !== false ? (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-slate-500">
                          {resolvedCustomSigner.position}:
                        </span>{' '}
                        <strong className="text-[#17325C]">
                          {resolvedCustomSigner.name}
                        </strong>{' '}
                        <span className="text-slate-500">
                          (NIP. {resolvedCustomSigner.nip || '—'})
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Mengikuti Pengaturan Terbaru
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="custom-signer-position"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Jabatan Penandatangan
                        </label>
                        <input
                          id="custom-signer-position"
                          type="text"
                          value={formData.customSignerPosition}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerPosition: e.target.value,
                            }))
                          }
                          placeholder={settings.principal.position || 'Kepala Sekolah'}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="custom-signer-name"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Nama Penandatangan
                        </label>
                        <input
                          id="custom-signer-name"
                          type="text"
                          value={formData.customSignerName}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerName: e.target.value,
                            }))
                          }
                          placeholder={settings.principal.name || 'Nama lengkap & gelar'}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="custom-signer-nip"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          NIP (Opsional)
                        </label>
                        <input
                          id="custom-signer-nip"
                          type="text"
                          value={formData.customSignerNip}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              customSignerNip: e.target.value,
                            }))
                          }
                          placeholder="Kosongkan jika tidak ada NIP"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Tembusan / Catatan Tambahan */}
                <div>
                  <label
                    htmlFor="custom-letter-cc"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Tembusan / Catatan Kaki (Opsional)
                  </label>
                  <textarea
                    id="custom-letter-cc"
                    rows={2}
                    value={formData.customCc}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        customCc: e.target.value,
                      }))
                    }
                    placeholder={"Contoh:\n1. Pengawas Sekolah Dasar\n2. Arsip"}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            ) : selectedType === 'SUKET_PINDAH_SEKOLAH' ? (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Data Siswa &amp; Tujuan Pindah
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="student-name"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Nama Siswa *
                    </label>
                    <input
                      id="student-name"
                      type="text"
                      value={formData.studentName}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          studentName: e.target.value,
                        }))
                      }
                      placeholder="Nama lengkap siswa"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-nipd-nisn"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      No Induk / NISN
                    </label>
                    <input
                      id="student-nipd-nisn"
                      type="text"
                      value={formData.nipdNisn}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          nipdNisn: e.target.value,
                        }))
                      }
                      placeholder="Contoh: 252601129"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-gender"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Jenis Kelamin
                    </label>
                    <select
                      id="student-gender"
                      value={formData.gender}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          gender: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="Laki - Laki">Laki - Laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="student-target-class"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Kelas
                    </label>
                    <input
                      id="student-target-class"
                      type="text"
                      value={formData.targetClass}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          targetClass: e.target.value,
                        }))
                      }
                      placeholder="Contoh: I D"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="parent-name"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Nama Orang Tua / Wali
                    </label>
                    <input
                      id="parent-name"
                      type="text"
                      value={formData.parentName}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          parentName: e.target.value,
                        }))
                      }
                      placeholder="Nama orang tua / wali"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="parent-job"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Pekerjaan
                    </label>
                    <input
                      id="parent-job"
                      type="text"
                      value={formData.parentJob}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          parentJob: e.target.value,
                        }))
                      }
                      placeholder="Contoh: Wiraswasta"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="destination-school"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Sekolah Tujuan
                    </label>
                    <input
                      id="destination-school"
                      type="text"
                      value={formData.destinationSchool}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          destinationSchool: e.target.value,
                        }))
                      }
                      placeholder="Contoh: SDN Pasirangin 04"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="transfer-reason"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Alasan Pindah
                    </label>
                    <input
                      id="transfer-reason"
                      type="text"
                      value={formData.transferReason}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          transferReason: e.target.value,
                        }))
                      }
                      placeholder="permintaan orang tua / wali siswa"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="exit-mutation-date"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Tanggal Keluar / Mutasi
                    </label>
                    <input
                      id="exit-mutation-date"
                      type="date"
                      value={formData.mutationDate || formData.letterDate}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          mutationDate: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Identitas Siswa &amp; Penempatan Rombel
                    </h3>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Otomatis masuk Data Siswa &amp; Rekap Mutasi
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="student-name"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Nama Siswa *
                      </label>
                      <input
                        id="student-name"
                        type="text"
                        value={formData.studentName}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            studentName: e.target.value,
                          }))
                        }
                        placeholder="Nama lengkap siswa"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="student-nisn"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        NISN
                      </label>
                      <input
                        id="student-nisn"
                        type="text"
                        value={formData.nisn || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData((prev) => ({
                            ...prev,
                            nisn: val,
                            nipdNisn: [prev.nipd?.trim(), val.trim()]
                              .filter(Boolean)
                              .join(' / '),
                          }));
                        }}
                        placeholder="10 digit angka NISN"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="student-nipd"
                          className="block text-xs font-bold text-slate-700"
                        >
                          NIPD
                        </label>
                        <button
                          type="button"
                          disabled={generatingNipd}
                          onClick={() => {
                            void handlePreviewNipd();
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63D8] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${generatingNipd ? 'animate-spin' : ''}`}
                          />
                          {generatingNipd ? 'Membuat...' : 'Pratinjau NIPD'}
                        </button>
                      </div>
                      <input
                        id="student-nipd"
                        type="text"
                        value={formData.nipd || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData((prev) => ({
                            ...prev,
                            nipd: val,
                            nipdNisn: [val.trim(), prev.nisn?.trim()]
                              .filter(Boolean)
                              .join(' / '),
                          }));
                        }}
                        placeholder={
                          formData.autoGenerateNipd !== false
                            ? 'Kosongkan untuk dibuat otomatis saat simpan'
                            : 'Masukkan NIPD unik'
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                      <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.autoGenerateNipd !== false}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              autoGenerateNipd: e.target.checked,
                            }))
                          }
                          className="w-3.5 h-3.5 rounded border-slate-300 text-[#1D63D8]"
                        />
                        Buat NIPD otomatis sesuai format jika dikosongkan
                      </label>
                      {(() => {
                        const rawNipd = (formData.nipd || '').trim();
                        if (!rawNipd) return null;
                        const canon = canonicalNipdKeyClient(rawNipd);
                        const conflicts = (studentNipdDuplicates.map.get(canon) || []).filter(
                          (s) => s.id !== formData.syncedStudentId
                        );
                        const conflictKeys = new Set(conflicts.length > 0 ? [canon] : []);
                        const issue = classifyNipdIssueClient(rawNipd, conflictKeys);
                        if (!issue.isInvalidYearPrefix && !issue.isInvalidFormat && !issue.isDuplicate) {
                          return null;
                        }
                        return (
                          <div className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800 space-y-1">
                            <p className="font-bold">
                              {issue.isDuplicate
                                ? `NIPD ganda dengan: ${conflicts.map((c) => c.nama).join(', ')}.`
                                : issue.isInvalidYearPrefix
                                  ? 'NIPD tidak berawalan tahun ajaran (contoh valid: 212201030 atau 2627-01-0001).'
                                  : 'NIPD harus berupa angka berawalan tahun ajaran yang valid (format baru TTTT-KK-NNNN).'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {onNavigateNoNipd && (
                                <button
                                  type="button"
                                  onClick={onNavigateNoNipd}
                                  className="font-bold underline text-amber-800 cursor-pointer"
                                >
                                  Buka Tanpa NIPD
                                </button>
                              )}
                              {onNavigateNipdValidation && (
                                <button
                                  type="button"
                                  onClick={onNavigateNipdValidation}
                                  className="font-bold underline text-[#1D63D8] cursor-pointer"
                                >
                                  Cek NIPD
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <label
                        htmlFor="student-birth-place"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Tempat Lahir
                      </label>
                      <input
                        id="student-birth-place"
                        type="text"
                        value={formData.birthPlace}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            birthPlace: e.target.value,
                          }))
                        }
                        placeholder="Bekasi"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="student-birth-date"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Tanggal Lahir
                      </label>
                      <input
                        id="student-birth-date"
                        type="date"
                        value={
                          /^\d{4}-\d{2}-\d{2}$/.test(formData.birthDate)
                            ? formData.birthDate
                            : ''
                        }
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            birthDate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="student-gender"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Jenis Kelamin
                      </label>
                      <select
                        id="student-gender"
                        value={formData.gender}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            gender: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        <option value="Laki - Laki">Laki - Laki</option>
                        <option value="Perempuan">Perempuan</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="student-religion"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Agama
                      </label>
                      <input
                        id="student-religion"
                        type="text"
                        value={formData.religion}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            religion: e.target.value,
                          }))
                        }
                        placeholder="Islam"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="accepted-parent-name"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Nama Orang Tua / Wali
                      </label>
                      <input
                        id="accepted-parent-name"
                        type="text"
                        value={formData.parentName}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            parentName: e.target.value,
                          }))
                        }
                        placeholder="Nama ayah / ibu / wali"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="accepted-mutation-date"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Tanggal Diterima / Masuk
                      </label>
                      <input
                        id="accepted-mutation-date"
                        type="date"
                        value={formData.mutationDate || formData.letterDate}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            mutationDate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="student-address"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Alamat / Domisili
                      </label>
                      <input
                        id="student-address"
                        type="text"
                        value={formData.address}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            address: e.target.value,
                          }))
                        }
                        placeholder="Alamat lengkap"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="student-origin-school"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Asal Sekolah Sebelumnya
                      </label>
                      <input
                        id="student-origin-school"
                        type="text"
                        value={formData.originSchool}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            originSchool: e.target.value,
                          }))
                        }
                        placeholder="Nama sekolah asal"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="student-target-class"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Masuk Kelas / Rombel Tujuan
                      </label>
                      <div className="space-y-1.5">
                        {activeRombels.length > 0 && (
                          <select
                            aria-label="Pilih rombel terdaftar"
                            value={
                              activeRombels.includes(formData.targetClass)
                                ? formData.targetClass
                                : ''
                            }
                            onChange={(e) => {
                              if (e.target.value) {
                                setFormData((prev) => ({
                                  ...prev,
                                  targetClass: e.target.value,
                                }));
                              }
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          >
                            <option value="">— Pilih dari Rombel Aktif —</option>
                            {activeRombels.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          id="student-target-class"
                          type="text"
                          list="roman-class-list"
                          value={formData.targetClass}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              targetClass: e.target.value,
                            }))
                          }
                          placeholder="Contoh: Kelas 4A atau IV"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <datalist id="roman-class-list">
                          {activeRombels.map((r) => (
                            <option key={r} value={r} />
                          ))}
                          <option value="I" />
                          <option value="II" />
                          <option value="III" />
                          <option value="IV" />
                          <option value="V" />
                          <option value="VI" />
                        </datalist>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 gap-3">
                  <div>
                    <label
                      htmlFor="letter-requirement-clause"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Kalimat Ketentuan
                    </label>
                    <input
                      id="letter-requirement-clause"
                      type="text"
                      value={formData.requirementClause}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          requirementClause: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="letter-closing-clause"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Kalimat Penutup
                    </label>
                    <textarea
                      id="letter-closing-clause"
                      rows={2}
                      value={formData.closingClause}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          closingClause: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Opsi Kop & TTD */}
            <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.showKop}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      showKop: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-blue-600"
                />
                Kop Surat
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.showSignatureAssets}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      showSignatureAssets: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-blue-600"
                />
                TTD &amp; Stempel
              </label>
            </div>

            {/* Tombol Aksi Singkat & Auto-Arsip */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs text-slate-500">
                {editingId
                  ? 'Mode Edit Arsip · Perubahan tersimpan otomatis saat Cetak/PDF.'
                  : 'Draft Baru · Setiap surat otomatis diarsipkan saat Simpan, Cetak, atau Unduh PDF.'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving || Boolean(duplicateLetterRecord)}
                  onClick={() => {
                    void handleSave();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[122px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] disabled:opacity-60 px-4 text-xs sm:text-sm font-bold text-white shadow-xs whitespace-nowrap cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf || saving || Boolean(duplicateLetterRecord)}
                  onClick={() => {
                    void handleDownloadPdf();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[126px] rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3.5 text-xs sm:text-sm font-bold text-emerald-800 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {downloadingPdf ? 'Mengunduh...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleShareLetterDraft(selectedType, formData)}
                  className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[122px] rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 text-xs sm:text-sm font-bold text-emerald-800 whitespace-nowrap cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Bagikan WA
                </button>
                <button
                  type="button"
                  disabled={saving || Boolean(duplicateLetterRecord)}
                  onClick={() => {
                    void handlePrintLetter();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[116px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 px-3.5 text-xs sm:text-sm font-bold text-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak
                </button>
              </div>
            </div>
          </section>

          {/* Pratinjau Hasil Cetak */}
          <section className="space-y-2.5">
            <div className="print-hidden flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Pratinjau ({paperLabel})
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={downloadingPdf || saving || Boolean(duplicateLetterRecord)}
                  onClick={() => {
                    void handleDownloadPdf();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D63D8] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleShareLetterDraft(selectedType, formData)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Bagikan WA
                </button>
                <button
                  type="button"
                  disabled={saving || Boolean(duplicateLetterRecord)}
                  onClick={() => {
                    void handlePrintLetter();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak
                </button>
              </div>
            </div>

            <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
              {selectedType === 'SUKET_PINDAH_SEKOLAH' ? (
                <SuratPindahSekolahPreview data={formData} settings={settings} />
              ) : selectedType === 'SURAT_TUGAS' ? (
                <SuratTugasPreview data={formData} settings={settings} />
              ) : selectedType === 'SURAT_LAIN_LAIN' ? (
                <SuratLainLainPreview data={formData} settings={settings} />
              ) : (
                <SuratKeteranganDiterimaPreview
                  data={formData}
                  settings={settings}
                />
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Tab Arsip Surat */
        <div className="print-hidden space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
                placeholder="Cari nomor surat, judul, perihal, tugas, tujuan, atau nama..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <select
              aria-label="Filter jenis surat"
              value={archiveTypeFilter}
              onChange={(e) =>
                setArchiveTypeFilter(e.target.value as 'ALL' | LetterTypeId)
              }
              className="h-10 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-3 text-xs sm:text-sm font-semibold text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="SUKET_SISWA_DITERIMA">Ket. Diterima</option>
              <option value="SUKET_PINDAH_SEKOLAH">Pindah Sekolah</option>
              <option value="SURAT_TUGAS">Surat Tugas</option>
              <option value="SURAT_LAIN_LAIN">Surat Lain-lain</option>
            </select>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadArchiveXlsx}
                disabled={letters.length === 0}
                className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[122px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 text-xs sm:text-sm font-bold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4 text-blue-600" />
                Unduh Rekap
              </button>
              <button
                type="button"
                onClick={handleShareArchiveSummary}
                className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[122px] rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 text-xs sm:text-sm font-bold text-emerald-800 whitespace-nowrap cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                Bagikan WA
              </button>
              <button
                type="button"
                onClick={() => {
                  handleResetNewLetter();
                  setActiveTab('editor');
                }}
                className="inline-flex items-center justify-center gap-1.5 h-10 min-w-[122px] rounded-xl bg-[#1D63D8] hover:bg-[#1753B8] px-3.5 text-xs sm:text-sm font-bold text-white whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                Surat Baru
              </button>
            </div>
          </div>

          {loadingArchive ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Memuat arsip...
            </div>
          ) : letters.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {totalLetters === 0
                  ? 'Belum ada arsip surat.'
                  : 'Tidak ada arsip yang cocok.'}
              </p>
            </div>
          ) : (
            <>
              {/* Tabel Desktop */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-4 py-3">Jenis</th>
                        <th className="px-4 py-3">Nomor Surat</th>
                        <th className="px-4 py-3">Tujuan / Nama</th>
                        <th className="px-4 py-3">Keterangan / Kelas</th>
                        <th className="px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {letters.map((l) => (
                        <tr
                          key={l.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                            {l.type === 'SUKET_PINDAH_SEKOLAH'
                              ? 'Pindah Sekolah'
                              : l.type === 'SURAT_TUGAS'
                                ? 'Surat Tugas'
                                : l.type === 'SURAT_LAIN_LAIN'
                                  ? l.data.customTitle?.trim() ||
                                    l.title ||
                                    'Surat Lain-lain'
                                  : 'Ket. Diterima'}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#17325C]">
                            {l.letterNumber}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {l.recipientName}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800 max-w-[260px] truncate">
                            {l.type === 'SURAT_TUGAS'
                              ? l.data.taskDescription || l.data.assigneePosition || '—'
                              : l.type === 'SURAT_LAIN_LAIN'
                                ? l.data.customSubject || '—'
                                : l.data.targetClass || '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {formatIndonesianFullDate(l.letterDate) || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenArchivedLetter(l)}
                                className="inline-flex items-center justify-center gap-1 h-9 min-w-[74px] rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 text-xs font-semibold text-blue-700 whitespace-nowrap cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Buka
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleShareLetterDraft(l.type, l.data)
                                }
                                className="inline-flex items-center justify-center gap-1 h-9 w-9 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-700 cursor-pointer"
                                aria-label={`Bagikan WA ${l.letterNumber}`}
                                title="Bagikan info surat ke WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(l)}
                                className="inline-flex items-center justify-center gap-1 h-9 w-9 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                                aria-label={`Hapus surat ${l.letterNumber}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Kartu Mobile / Android */}
              <div className="md:hidden space-y-3">
                {letters.map((l) => (
                  <article
                    key={l.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-2.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-[11px] font-bold text-[#1D63D8]">
                          {l.letterNumber}
                        </p>
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {l.type === 'SUKET_PINDAH_SEKOLAH'
                            ? 'Pindah Sekolah'
                            : l.type === 'SURAT_TUGAS'
                              ? 'Surat Tugas'
                              : l.type === 'SURAT_LAIN_LAIN'
                                ? l.data.customTitle?.trim() ||
                                  l.title ||
                                  'Surat Lain-lain'
                                : 'Ket. Diterima'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1">
                        {l.recipientName}
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-slate-500 block">
                          {l.type === 'SURAT_TUGAS'
                            ? 'Tugas / Jabatan'
                            : l.type === 'SURAT_LAIN_LAIN'
                              ? 'Perihal'
                              : 'Kelas'}
                        </span>
                        <span className="font-semibold text-slate-800 line-clamp-2">
                          {l.type === 'SURAT_TUGAS'
                            ? l.data.taskDescription || l.data.assigneePosition || '—'
                            : l.type === 'SURAT_LAIN_LAIN'
                              ? l.data.customSubject || '—'
                              : l.data.targetClass || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Tanggal</span>
                        <span className="font-medium text-slate-800">
                          {formatIndonesianFullDate(l.letterDate) || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenArchivedLetter(l)}
                        className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 text-xs font-semibold text-blue-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareLetterDraft(l.type, l.data)}
                        className="h-9 min-w-[74px] inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 text-xs font-semibold text-emerald-700 cursor-pointer"
                        aria-label={`Bagikan WA ${l.letterNumber}`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WA
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(l)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                        aria-label={`Hapus surat ${l.letterNumber}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        disableClose={deleting}
        title="Hapus Arsip"
        titleId="modal-delete-letter-title"
        maxWidthClass="max-w-md"
        overlayClassName="print-hidden"
        headerIcon={
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
            <Trash2 className="w-4 h-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-slate-700 leading-relaxed">
            Hapus surat <strong>{deleteTarget.letterNumber}</strong> (
            <strong>{deleteTarget.recipientName}</strong>)?
          </p>
        )}
      </ModalShell>

      <DinasReportModal
        isOpen={dinasModalOpen}
        onClose={() => setDinasModalOpen(false)}
      />

      <WhatsAppShareModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
};
