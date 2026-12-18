import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import type { StoredUserRecord } from '../../server/authStore';
import type { SchoolFileSlot, SchoolSettings } from '../types/settings';
import type { ParentGuardianInfo, StudentRecord } from '../types/student';
import type { TeacherRecord } from '../types/teacher';
import type { LetterRecord } from '../types/letter';
import {
  createEmptySppdTransitStage,
  DEFAULT_SPPD_EXAMINATION_NOTE,
  type SppdFollower,
  type SppdRecord,
  type SppdTransitStage,
} from '../types/sppd';
import type {
  AttendanceAuditLogEntry,
  AttendanceSheetRecord,
  AttendanceStatus,
  AttendanceStorePayload,
  AttendanceStudentEntry,
  ClassHomeroomAssignment,
  ExtracurricularActivity,
  ExtracurricularSheetRecord,
} from '../types/attendance';
import {
  DEFAULT_AGENDA_CATEGORIES,
  type AgendaConfig,
  type AgendaRecord,
  type AgendaStatus,
  type AgendaStoreSnapshot,
  type AgendaVisibility,
} from '../types/agenda';
import type {
  AdminNotificationRecord,
  AdminNotificationStoreSnapshot,
  AdminNotificationType,
} from '../types/notification';
import type {
  KgbFileSyncPayload,
  KgbRecord,
  KgbReminderConfig,
  KgbStoreSnapshot,
} from '../types/kgb';
import type {
  DinasReportRecord,
  DinasReportStatus,
} from '../types/dashboardInfo';
import type {
  FinanceCategory,
  FinanceFundSource,
  FinanceRecord,
  FinanceTxType,
} from '../types/finance';
import type {
  AssetCategory,
  AssetCondition,
  AssetFundSource,
  BookBorrowerType,
  BookCategory,
  BookLoanStatus,
  InventoryItemRecord,
  LibraryBookRecord,
  LibraryLoanRecord,
  SarprasStoreSnapshot,
} from '../types/sarpras';
import type {
  GuestLogRecord,
  GuestVisitorType,
  IncidentCategory,
  IncidentLogRecord,
  SchoolDocCategory,
  SchoolDocumentChunkSyncPayload,
  SchoolDocumentRecord,
  SchoolOpsStoreSnapshot,
  StaffAttendanceEntry,
  StaffAttendanceSheet,
  StaffAttendanceStatus,
} from '../types/schoolOps';
import {
  DEFAULT_NIPD_CONFIG,
  type NipdConfig,
  type StudentMutationRecord,
  type StudentMutationStoreSnapshot,
} from '../types/mutation';
import type {
  AnnouncementAttachmentMeta,
  AnnouncementCategory,
  AnnouncementFileSyncPayload,
  AnnouncementPriority,
  AnnouncementRecord,
  AnnouncementStoreSnapshot,
} from '../types/announcement';
import {
  normalizeSafeExternalUrl,
  type WorkLinkCategory,
  type WorkLinkRecord,
  type WorkLinkStoreSnapshot,
} from '../types/workLink';
import type {
  NipdAuditAction,
  NipdAuditEntry,
  NipdHistorySnapshot,
  NipdLedgerEntry,
} from '../types/nipdValidation';
import type {
  ProposalDocumentData,
  ProposalRecord,
  ProposalStatusId,
  ProposalTypeId,
} from '../types/proposal';
import { createEmptyProposalDraft } from './proposalHelpers';
import type {
  NotulenPaperSize,
  NotulenParticipant,
  NotulenRecord,
} from '../types/notulen';
import type { UserRole, StaffRole } from '../types/auth';
import type {
  AcademicStoreSnapshot,
  DailyGradebookRecord,
  LearningMaterialRecord,
  LessonScheduleRecord,
  QuestionBankRecord,
  StudentRaporRecord,
  TeacherPortfolioRecord,
  TeachingAssignmentRecord,
  TeachingJournalRecord,
} from '../types/academic';
import type {
  AlumniRecord,
  PpdbRegistrationRecord,
  StudentAchievementRecord,
  StudentAffairsStoreSnapshot,
} from '../types/studentAffairs';
import type {
  EduCalendarCategory,
  EduCalendarEventRecord,
  EduCalendarStoreSnapshot,
} from '../types/calendar';
import {
  ALL_MENU_IDS,
  DEFAULT_ROLE_PERMISSION_PROFILES,
  type AppMenuId,
  type RolePermissionMatrix,
  type RolePermissionProfile,
} from '../types/rolePermissions';
import type {
  OfficialEduInfoItem,
  OfficialEduInfoStoreSnapshot,
  OfficialRefreshRunRecord,
  OfficialSchedulerConfig,
} from '../types/officialEduInfo';
import { notifyAppDataUpdated } from './liveSync';
import {
  ALLOWED_CLOUD_ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  isAllowedCloudAdminUser,
  OperationType,
  signInWithGoogleForCloudSync,
  signOutFromCloudSync,
} from './firebase';
import { buildAuthHeaders, resolveApiUrl } from './authApi';

const SCHOOL_ID = 'main';
const SCHOOL_DOC_PATH = `schools/${SCHOOL_ID}`;
const ASSETS_COL_PATH = `schools/${SCHOOL_ID}/assets`;
const ACCOUNTS_COL_PATH = `schools/${SCHOOL_ID}/accounts`;
const STUDENTS_COL_PATH = `schools/${SCHOOL_ID}/students`;
const TEACHERS_COL_PATH = `schools/${SCHOOL_ID}/teachers`;
const LETTERS_COL_PATH = `schools/${SCHOOL_ID}/letters`;
const SPPDS_COL_PATH = `schools/${SCHOOL_ID}/sppds`;
const ATTENDANCE_COL_PATH = `schools/${SCHOOL_ID}/attendance`;
const AGENDAS_COL_PATH = `schools/${SCHOOL_ID}/agendas`;
const NOTIFICATIONS_COL_PATH = `schools/${SCHOOL_ID}/notifications`;
const KGB_COL_PATH = `schools/${SCHOOL_ID}/kgb`;
const KGB_FILES_COL_PATH = `schools/${SCHOOL_ID}/kgbFiles`;
const DINAS_REPORTS_COL_PATH = `schools/${SCHOOL_ID}/dinasReports`;
const FINANCE_COL_PATH = `schools/${SCHOOL_ID}/financeEntries`;
const INVENTORY_COL_PATH = `schools/${SCHOOL_ID}/inventoryItems`;
const BOOKS_COL_PATH = `schools/${SCHOOL_ID}/libraryBooks`;
const LOANS_COL_PATH = `schools/${SCHOOL_ID}/libraryLoans`;
const SCHOOL_OPS_COL_PATH = `schools/${SCHOOL_ID}/schoolOps`;
const SCHOOL_DOC_CHUNKS_COL_PATH = `schools/${SCHOOL_ID}/schoolDocChunks`;
const STUDENT_MUTATIONS_COL_PATH = `schools/${SCHOOL_ID}/studentMutations`;
const ANNOUNCEMENTS_COL_PATH = `schools/${SCHOOL_ID}/announcements`;
const ANNOUNCEMENT_FILES_COL_PATH = `schools/${SCHOOL_ID}/announcementFiles`;
const WORK_LINKS_COL_PATH = `schools/${SCHOOL_ID}/workLinks`;
const NIPD_HISTORY_COL_PATH = `schools/${SCHOOL_ID}/nipdHistory`;
const PROPOSALS_COL_PATH = `schools/${SCHOOL_ID}/proposals`;
const NOTULEN_COL_PATH = `schools/${SCHOOL_ID}/notulen`;
const EXTRACURRICULARS_COL_PATH = `schools/${SCHOOL_ID}/extracurriculars`;
const ACADEMIC_DATA_COL_PATH = `schools/${SCHOOL_ID}/academicData`;
const STUDENT_AFFAIRS_COL_PATH = `schools/${SCHOOL_ID}/studentAffairs`;
const EDU_CALENDAR_COL_PATH = `schools/${SCHOOL_ID}/eduCalendar`;
const ROLE_PERMISSIONS_COL_PATH = `schools/${SCHOOL_ID}/rolePermissions`;
const OFFICIAL_EDU_INFO_COL_PATH = `schools/${SCHOOL_ID}/officialEduInfo`;
const HOMEROOM_DOC_ID = 'homeroom_assignments';
const ATTENDANCE_AUDIT_DOC_ID = 'attendance_audit_latest';
const AGENDA_CONFIG_DOC_ID = 'agenda_config';
const KGB_CONFIG_DOC_ID = 'kgb_config';
const NIPD_CONFIG_DOC_ID = 'nipd_config';
const NIPD_META_DOC_ID = 'meta_validation';
const KGB_FILE_CHUNK_LENGTH = 700_000;

export interface CloudAssetPayload {
  slot: SchoolFileSlot;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface ServerSyncSnapshot {
  settings: SchoolSettings;
  assets: CloudAssetPayload[];
  accounts: StoredUserRecord[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  letters: LetterRecord[];
  sppds?: SppdRecord[];
  attendance?: AttendanceStorePayload;
  extracurriculars?: ExtracurricularActivity[];
  agendas?: AgendaStoreSnapshot;
  notifications?: AdminNotificationStoreSnapshot;
  kgb?: KgbStoreSnapshot;
  kgbFiles?: KgbFileSyncPayload[];
  dinasReports?: DinasReportRecord[];
  finance?: FinanceRecord[];
  sarpras?: SarprasStoreSnapshot;
  schoolOps?: SchoolOpsStoreSnapshot;
  schoolDocFiles?: SchoolDocumentChunkSyncPayload[];
  studentMutations?: StudentMutationStoreSnapshot;
  announcements?: AnnouncementStoreSnapshot;
  announcementFiles?: AnnouncementFileSyncPayload[];
  workLinks?: WorkLinkStoreSnapshot;
  nipdHistory?: NipdHistorySnapshot;
  proposals?: ProposalRecord[];
  notulen?: NotulenRecord[];
  academicData?: AcademicStoreSnapshot;
  studentAffairs?: StudentAffairsStoreSnapshot;
  eduCalendar?: EduCalendarStoreSnapshot;
  rolePermissions?: RolePermissionMatrix;
  officialEduInfo?: OfficialEduInfoStoreSnapshot;
}

export interface CloudSyncSummary {
  restoredFromCloud: {
    hasData: boolean;
    accounts: number;
    students: number;
    teachers: number;
    letters: number;
    sppds: number;
    attendance: number;
    extracurriculars?: number;
    agendas: number;
    notifications: number;
    kgb: number;
    dinasReports: number;
    finance: number;
    sarpras: number;
    schoolOps: number;
    studentMutations?: number;
    announcements?: number;
    workLinks?: number;
    nipdHistory?: number;
    proposals?: number;
    notulen?: number;
    academicData?: number;
    studentAffairs?: number;
    eduCalendar?: number;
    rolePermissions?: number;
    officialEduInfo?: number;
    assets: number;
    settingsUpdated: boolean;
  };
  pushedToCloud: {
    accounts: number;
    students: number;
    teachers: number;
    letters: number;
    sppds: number;
    attendance: number;
    agendas: number;
    notifications: number;
    kgb: number;
    dinasReports: number;
    finance: number;
    sarpras: number;
    schoolOps: number;
    studentMutations?: number;
    announcements?: number;
    workLinks?: number;
    nipdHistory?: number;
    proposals?: number;
    notulen?: number;
    extracurriculars?: number;
    academicData?: number;
    studentAffairs?: number;
    eduCalendar?: number;
    rolePermissions?: number;
    officialEduInfo?: number;
    assets: number;
  };
}

function cut(val: unknown, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function cleanParent(p: Partial<ParentGuardianInfo> | undefined): ParentGuardianInfo {
  return {
    nama: cut(p?.nama, 150),
    tahunLahir: cut(p?.tahunLahir, 20),
    jenjangPendidikan: cut(p?.jenjangPendidikan, 80),
    pekerjaan: cut(p?.pekerjaan, 100),
    penghasilan: cut(p?.penghasilan, 100),
    nik: cut(p?.nik, 40),
  };
}

function getAuthenticatedCloudUid(): string | null {
  const user = auth.currentUser;
  if (!isAllowedCloudAdminUser(user)) return null;
  return user.uid;
}

function buildSchoolPayload(
  settings: SchoolSettings,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    schoolName: cut(settings.identity?.schoolName, 200),
    city: cut(settings.identity?.city, 120),
    department: cut(settings.identity?.department, 200),
    address: cut(settings.identity?.address, 300),
    academicYear: cut(settings.identity?.academicYear, 40),
    semester: settings.identity?.semester === 'Genap' ? 'Genap' : 'Ganjil',
    paperSize: settings.identity?.paperSize === 'F4' ? 'F4' : 'A4',
    principalName: cut(settings.principal?.name, 150),
    principalPosition: cut(settings.principal?.position, 150),
    principalNip: cut(settings.principal?.nip, 40),
    operatorName: cut(settings.operator?.name, 150),
    operatorPosition: cut(settings.operator?.position, 150),
    operatorNip: cut(settings.operator?.nip, 40),
    logoUrl: cut(settings.files?.logo?.url, 500),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildAssetPayload(
  asset: CloudAssetPayload,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    slot: asset.slot,
    filename: cut(asset.filename, 200),
    originalName: cut(asset.originalName, 200),
    mimeType: cut(asset.mimeType, 60),
    size: Math.max(0, Math.min(10485760, Number(asset.size) || 0)),
    dataUrl: cut(asset.dataUrl, 950000),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildAccountPayload(
  account: StoredUserRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(account.id, 128),
    fullName: cut(account.fullName, 150) || 'Pengguna',
    nip: cut(account.nip, 40),
    username: cut(account.username, 60) || 'user',
    email: cut(account.email, 150),
    role:
      account.role === 'OPERATOR' ||
      account.role === 'ADMIN_SISTEM' ||
      account.role === 'KEPALA_SEKOLAH' ||
      account.role === 'TATA_USAHA' ||
      account.role === 'GURU' ||
      account.role === 'SISWA' ||
      account.role === 'DASHBOARD_INFO'
        ? account.role
        : 'GURU',
    status: account.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    mustChangePassword: Boolean(account.mustChangePassword),
    teacherRecordId: cut(account.teacherRecordId, 128),
    studentRecordId: cut(account.studentRecordId, 128),
    assignedClass: cut(account.assignedClass, 80),
    passwordSalt: cut(account.passwordSalt, 128),
    passwordHash: cut(account.passwordHash, 256),
    deactivatedAt: cut(account.deactivatedAt, 64),
    clientCreatedAt: cut(account.createdAt, 64),
    clientUpdatedAt: cut(account.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildStudentPayload(
  s: StudentRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(s.id, 128),
    no: cut(s.no, 20),
    nama: cut(s.nama, 200) || 'Siswa',
    nipd: cut(s.nipd, 40),
    jk: cut(s.jk, 10),
    nisn: cut(s.nisn, 40),
    tempatLahir: cut(s.tempatLahir, 120),
    tanggalLahir: cut(s.tanggalLahir, 40),
    rombelSaatIni: cut(s.rombelSaatIni, 80),
    statusData: s.statusData === 'LENGKAP' ? 'LENGKAP' : 'PERLU_PERIKSA',
    details: {
      nik: cut(s.nik, 40),
      agama: cut(s.agama, 50),
      noRegistrasiAktaLahir: cut(s.noRegistrasiAktaLahir, 80),
      noKk: cut(s.noKk, 40),
      kebutuhanKhusus: cut(s.kebutuhanKhusus, 120),
      anakKeBerapa: cut(s.anakKeBerapa, 20),
      jmlSaudaraKandung: cut(s.jmlSaudaraKandung, 20),
      alamat: cut(s.alamat, 250),
      rt: cut(s.rt, 16),
      rw: cut(s.rw, 16),
      dusun: cut(s.dusun, 120),
      kelurahan: cut(s.kelurahan, 120),
      kecamatan: cut(s.kecamatan, 120),
      kodePos: cut(s.kodePos, 20),
      jenisTinggal: cut(s.jenisTinggal, 80),
      alatTransportasi: cut(s.alatTransportasi, 80),
      telepon: cut(s.telepon, 40),
      hp: cut(s.hp, 40),
      email: cut(s.email, 150),
      lintang: cut(s.lintang, 40),
      bujur: cut(s.bujur, 40),
      jarakRumahKeSekolahKm: cut(s.jarakRumahKeSekolahKm, 30),
      ayah: cleanParent(s.ayah),
      ibu: cleanParent(s.ibu),
      wali: cleanParent(s.wali),
      sekolahAsal: cut(s.sekolahAsal, 150),
      skhun: cut(s.skhun, 80),
      noPesertaUjianNasional: cut(s.noPesertaUjianNasional, 80),
      noSeriIjazah: cut(s.noSeriIjazah, 80),
      penerimaKps: cut(s.penerimaKps, 20),
      noKps: cut(s.noKps, 60),
      penerimaKip: cut(s.penerimaKip, 20),
      nomorKip: cut(s.nomorKip, 60),
      namaDiKip: cut(s.namaDiKip, 150),
      nomorKks: cut(s.nomorKks, 60),
      bank: cut(s.bank, 80),
      nomorRekeningBank: cut(s.nomorRekeningBank, 60),
      rekeningAtasNama: cut(s.rekeningAtasNama, 150),
      layakPip: cut(s.layakPip, 20),
      alasanLayakPip: cut(s.alasanLayakPip, 200),
      beratBadan: cut(s.beratBadan, 20),
      tinggiBadan: cut(s.tinggiBadan, 20),
      lingkarKepala: cut(s.lingkarKepala, 20),
      statusMutasi:
        s.statusMutasi === 'KELUAR'
          ? 'KELUAR'
          : s.statusMutasi === 'LULUS'
            ? 'LULUS'
            : 'AKTIF',
      ...(s.mutationInfo
        ? {
            mutationInfo: {
              type: s.mutationInfo.type === 'KELUAR' ? 'KELUAR' : 'MASUK',
              date: cut(s.mutationInfo.date, 40),
              schoolName: cut(s.mutationInfo.schoolName, 200),
              reason: cut(s.mutationInfo.reason, 400),
              letterId: cut(s.mutationInfo.letterId, 128),
              letterNumber: cut(s.mutationInfo.letterNumber, 120),
              recordedAt: cut(s.mutationInfo.recordedAt, 64),
            },
          }
        : {}),
      ...(Array.isArray(s.classHistory) && s.classHistory.length > 0
        ? {
            classHistory: s.classHistory.slice(-30).map((h) => ({
              fromRombel: cut(h.fromRombel, 80),
              toRombel: cut(h.toRombel, 80),
              changedAt: cut(h.changedAt, 64),
              reason: cut(h.reason, 180),
              academicYear: cut(h.academicYear, 40),
            })),
          }
        : {}),
    },
    clientCreatedAt: cut(s.createdAt, 64),
    clientUpdatedAt: cut(s.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildTeacherPayload(
  t: TeacherRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(t.id, 128),
    no: cut(t.no, 20),
    nama: cut(t.nama, 200) || 'Guru',
    nip: cut(t.nip, 40),
    nuptk: cut(t.nuptk, 40),
    jk: cut(t.jk, 10),
    tempatLahir: cut(t.tempatLahir, 120),
    tanggalLahir: cut(t.tanggalLahir, 40),
    statusKepegawaian: cut(t.statusKepegawaian, 100),
    jenisPtk: cut(t.jenisPtk, 100),
    email: cut(t.email, 150),
    statusData: t.statusData === 'LENGKAP' ? 'LENGKAP' : 'PERLU_PERIKSA',
    linkedAccountId: cut(t.linkedAccountId, 128),
    assignedClass: cut(t.assignedClass, 80),
    details: {
      agama: cut(t.agama, 50),
      alamatJalan: cut(t.alamatJalan, 250),
      rt: cut(t.rt, 16),
      rw: cut(t.rw, 16),
      namaDusun: cut(t.namaDusun, 120),
      desaKelurahan: cut(t.desaKelurahan, 120),
      kecamatan: cut(t.kecamatan, 120),
      kodePos: cut(t.kodePos, 20),
      telepon: cut(t.telepon, 40),
      hp: cut(t.hp, 40),
      tugasTambahan: cut(t.tugasTambahan, 120),
      skCpns: cut(t.skCpns, 100),
      tanggalCpns: cut(t.tanggalCpns, 40),
      skPengangkatan: cut(t.skPengangkatan, 100),
      tmtPengangkatan: cut(t.tmtPengangkatan, 40),
      lembagaPengangkatan: cut(t.lembagaPengangkatan, 120),
      pangkatGolongan: cut(t.pangkatGolongan, 60),
      sumberGaji: cut(t.sumberGaji, 80),
      tmtPns: cut(t.tmtPns, 40),
      namaIbuKandung: cut(t.namaIbuKandung, 150),
      statusPerkawinan: cut(t.statusPerkawinan, 40),
      namaSuamiIstri: cut(t.namaSuamiIstri, 150),
      nipSuamiIstri: cut(t.nipSuamiIstri, 40),
      pekerjaanSuamiIstri: cut(t.pekerjaanSuamiIstri, 100),
      sudahLisensi: cut(t.sudahLisensi, 20),
      kepalaSekolah: cut(t.kepalaSekolah, 20),
      pernahDiklatKepengawasan: cut(t.pernahDiklatKepengawasan, 20),
      keahlianBraille: cut(t.keahlianBraille, 20),
      keahlianBahasaIsyarat: cut(t.keahlianBahasaIsyarat, 20),
      npwp: cut(t.npwp, 40),
      namaWajibPajak: cut(t.namaWajibPajak, 150),
      kewarganegaraan: cut(t.kewarganegaraan, 60),
      bank: cut(t.bank, 80),
      nomorRekeningBank: cut(t.nomorRekeningBank, 60),
      rekeningAtasNama: cut(t.rekeningAtasNama, 150),
      nik: cut(t.nik, 40),
      noKk: cut(t.noKk, 40),
      karpeg: cut(t.karpeg, 60),
      karisKarsu: cut(t.karisKarsu, 60),
      lintang: cut(t.lintang, 40),
      bujur: cut(t.bujur, 40),
      nuks: cut(t.nuks, 60),
      jabatan: cut(t.jabatan, 120),
      unitKerja: cut(t.unitKerja, 180),
      tmtBekerja: cut(t.tmtBekerja, 40),
      pendidikanTerakhir: cut(t.pendidikanTerakhir, 120),
      catatan: cut(t.catatan, 600),
      skAwalBulan: cut(t.skAwalBulan, 10),
      skAwalTahun: cut(t.skAwalTahun, 10),
      batasUsiaPensiun: cut(t.batasUsiaPensiun, 10),
    },
    clientCreatedAt: cut(t.createdAt, 64),
    clientUpdatedAt: cut(t.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildLetterPayload(
  l: LetterRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const d = l.data;
  const letterType =
    l.type === 'SUKET_PINDAH_SEKOLAH'
      ? 'SUKET_PINDAH_SEKOLAH'
      : l.type === 'SURAT_LAIN_LAIN'
        ? 'SURAT_LAIN_LAIN'
        : 'SUKET_SISWA_DITERIMA';
  const defaultTitle =
    letterType === 'SUKET_PINDAH_SEKOLAH'
      ? 'Surat Keterangan Pindah Sekolah'
      : letterType === 'SURAT_LAIN_LAIN'
        ? cut(d?.customTitle, 150) || 'Surat Lain-lain'
        : 'Surat Mutasi Keluar';
  const firstRecipientLine = String(d?.customRecipient ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  const resolvedRecipient =
    letterType === 'SURAT_LAIN_LAIN'
      ? cut(
          l.recipientName ||
            firstRecipientLine ||
            d?.customSubject ||
            d?.customTitle,
          200
        ) || 'Umum'
      : cut(l.recipientName || d?.studentName, 200) || 'Siswa';
  const paperSize =
    d?.paperSize === 'LEGAL'
      ? 'LEGAL'
      : d?.paperSize === 'A4'
        ? 'A4'
        : 'F4';

  return {
    ownerUid,
    id: cut(l.id, 128),
    type: letterType,
    title: cut(l.title, 150) || defaultTitle,
    letterNumber: cut(l.letterNumber || d?.letterNumber, 100) || '-',
    letterDate: cut(l.letterDate || d?.letterDate, 40),
    studentId: letterType === 'SURAT_LAIN_LAIN' ? '' : cut(l.studentId, 128),
    recipientName: resolvedRecipient,
    data: {
      letterNumber: cut(d?.letterNumber || l.letterNumber, 100) || '-',
      letterDate: cut(d?.letterDate || l.letterDate, 40),
      letterCity: cut(d?.letterCity, 120),
      schoolLocationLine: cut(d?.schoolLocationLine, 250),
      studentId:
        letterType === 'SURAT_LAIN_LAIN'
          ? ''
          : cut(d?.studentId ?? l.studentId, 128),
      studentName:
        letterType === 'SURAT_LAIN_LAIN'
          ? cut(d?.studentName, 200)
          : cut(d?.studentName || l.recipientName, 200) || 'Siswa',
      birthPlace: cut(d?.birthPlace, 120),
      birthDate: cut(d?.birthDate, 40),
      gender: cut(d?.gender, 40),
      religion: cut(d?.religion, 50),
      address: cut(d?.address, 300),
      originSchool: cut(d?.originSchool, 150),
      targetClass: cut(d?.targetClass, 40),
      requirementClause: cut(d?.requirementClause, 500),
      closingClause: cut(d?.closingClause, 500),
      nipdNisn: cut(d?.nipdNisn, 80),
      nisn: cut(d?.nisn, 40),
      nipd: cut(d?.nipd, 40),
      autoGenerateNipd: d?.autoGenerateNipd !== false,
      mutationDate: cut(d?.mutationDate, 40),
      syncedStudentId: cut(d?.syncedStudentId, 128),
      parentName: cut(d?.parentName, 150),
      parentJob: cut(d?.parentJob, 100),
      destinationSchool: cut(d?.destinationSchool, 180),
      transferReason: cut(d?.transferReason, 250),
      paperSize,
      showKop: Boolean(d?.showKop),
      showSignatureAssets: Boolean(d?.showSignatureAssets),
      customTitle: cut(d?.customTitle, 150),
      customSubject: cut(d?.customSubject, 250),
      customAttachment: cut(d?.customAttachment, 150),
      customRecipient: cut(d?.customRecipient, 600),
      customBody: cut(d?.customBody, 20000),
      customCc: cut(d?.customCc, 600),
      customUseSettingsSigner: d?.customUseSettingsSigner !== false,
      customSignerPosition: cut(d?.customSignerPosition, 150),
      customSignerName: cut(d?.customSignerName, 150),
      customSignerNip: cut(d?.customSignerNip, 60),
    },
    clientCreatedAt: cut(l.createdAt, 64),
    clientUpdatedAt: cut(l.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeAttendanceStatus(val: unknown): AttendanceStatus {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'H' || s === 'S' || s === 'I' || s === 'A') return s;
  return '';
}

function computeHomeroomsVersion(
  homerooms: Record<string, ClassHomeroomAssignment>
): string {
  const entries = Object.entries(homerooms)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v.teacherId || ''}:${v.teacherName}:${v.teacherNip}:${v.updatedAt || ''}`);
  return entries.join('|').slice(0, 64) || 'empty';
}

function buildHomeroomDocPayload(
  homerooms: Record<string, ClassHomeroomAssignment>,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanMap: Record<
    string,
    {
      rombel: string;
      teacherId: string;
      teacherName: string;
      teacherNip: string;
      updatedAt: string;
    }
  > = {};

  let count = 0;
  for (const [key, val] of Object.entries(homerooms || {})) {
    if (count >= 150) break;
    const cleanKey = cut(key, 80).trim();
    if (!cleanKey || !val) continue;
    cleanMap[cleanKey] = {
      rombel: cut(val.rombel || cleanKey, 80),
      teacherId: cut(val.teacherId, 128),
      teacherName: cut(val.teacherName, 150),
      teacherNip: cut(val.teacherNip, 40),
      updatedAt: cut(val.updatedAt, 64),
    };
    count++;
  }

  return {
    ownerUid,
    id: HOMEROOM_DOC_ID,
    kind: 'HOMEROOM_MAP',
    date: '',
    rombel: 'ALL',
    waliKelasId: '',
    waliKelasName: '',
    waliKelasNip: '',
    updatedBy: 'Operator',
    entries: cleanMap,
    clientCreatedAt: 'homerooms',
    clientUpdatedAt: computeHomeroomsVersion(homerooms),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildAttendanceSheetPayload(
  sheet: AttendanceSheetRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanEntries: Record<string, { status: AttendanceStatus; note: string }> =
    {};
  let count = 0;
  for (const [studentId, entry] of Object.entries(sheet.entries || {})) {
    if (count >= 150) break;
    const cleanId = cut(studentId, 128).trim();
    if (!cleanId || !entry) continue;
    cleanEntries[cleanId] = {
      status: sanitizeAttendanceStatus(entry.status),
      note: cut(entry.note, 200),
    };
    count++;
  }

  return {
    ownerUid,
    id: cut(sheet.id, 128),
    kind: 'DAILY_SHEET',
    date: cut(sheet.date, 40),
    rombel: cut(sheet.rombel, 80),
    waliKelasId: cut(sheet.waliKelasId, 128),
    waliKelasName: cut(sheet.waliKelasName, 150),
    waliKelasNip: cut(sheet.waliKelasNip, 40),
    updatedBy: cut(sheet.updatedBy, 150) || 'Pengguna',
    entries: cleanEntries,
    clientCreatedAt: cut(sheet.createdAt, 64),
    clientUpdatedAt: cut(sheet.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildEkskulSheetPayload(
  sheet: ExtracurricularSheetRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanEntries: Record<string, { status: AttendanceStatus; note: string }> = {};
  let count = 0;
  for (const [studentId, entry] of Object.entries(sheet.entries || {})) {
    if (count >= 300) break;
    const cleanId = cut(studentId, 128).trim();
    if (!cleanId || !entry) continue;
    cleanEntries[cleanId] = {
      status: sanitizeAttendanceStatus(entry.status),
      note: cut(entry.note, 200),
    };
    count++;
  }
  return {
    ownerUid,
    id: cut(sheet.id, 128),
    kind: 'EKSKUL_SHEET',
    date: cut(sheet.date, 40),
    rombel: cut(sheet.ekskulId, 128),
    waliKelasId: cut(sheet.pembinaTeacherId, 128),
    waliKelasName: cut(sheet.pembinaName || sheet.ekskulName, 160),
    waliKelasNip: cut(sheet.pembinaNip, 50),
    updatedBy: cut(sheet.updatedBy, 150) || 'Pembina',
    entries: cleanEntries,
    clientCreatedAt: cut(sheet.createdAt, 64),
    clientUpdatedAt: cut(sheet.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function computeAuditsVersion(audits: AttendanceAuditLogEntry[]): string {
  const top = audits[0];
  return `${audits.length}:${cut(top?.id, 32)}:${cut(top?.timestamp, 24)}`.slice(0, 64);
}

function buildAttendanceAuditBatchPayload(
  audits: AttendanceAuditLogEntry[],
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const entries: Record<string, Record<string, unknown>> = {};
  for (const a of (audits || []).slice(0, 150)) {
    if (!a?.id) continue;
    entries[cut(a.id, 128)] = {
      id: cut(a.id, 128),
      timestamp: cut(a.timestamp, 64),
      actorName: cut(a.actorName, 140),
      actorRole: cut(a.actorRole, 30),
      targetType: a.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS',
      targetId: cut(a.targetId, 128),
      targetName: cut(a.targetName, 160),
      date: cut(a.date, 40),
      action: cut(a.action, 40),
      details: cut(a.details, 400),
      affectedCount: Math.max(0, Math.round(Number(a.affectedCount) || 0)),
    };
  }
  return {
    ownerUid,
    id: ATTENDANCE_AUDIT_DOC_ID,
    kind: 'AUDIT_BATCH',
    date: '',
    rombel: 'AUDIT',
    waliKelasId: '',
    waliKelasName: '',
    waliKelasNip: '',
    updatedBy: 'System',
    entries,
    clientCreatedAt: 'audits',
    clientUpdatedAt: computeAuditsVersion(audits),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildExtracurricularPayload(
  act: ExtracurricularActivity,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanMembers = Array.isArray(act.memberStudentIds)
    ? Array.from(
        new Set(act.memberStudentIds.map((m) => cut(m, 128).trim()).filter(Boolean))
      ).slice(0, 500)
    : [];
  return {
    ownerUid,
    id: cut(act.id, 128),
    name: cut(act.name, 160) || 'Ekstrakurikuler',
    category: cut(act.category, 100),
    schedule: cut(act.schedule, 160),
    location: cut(act.location, 160),
    description: cut(act.description, 400),
    pembinaTeacherId: cut(act.pembinaTeacherId, 128),
    pembinaName: cut(act.pembinaName, 160),
    pembinaNip: cut(act.pembinaNip, 50),
    memberStudentIds: cleanMembers,
    active: act.active !== false,
    clientCreatedAt: cut(act.createdAt, 64),
    clientUpdatedAt: cut(act.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeAgendaStatus(val: unknown): AgendaStatus {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'DIRENCANAKAN' ||
    s === 'BERLANGSUNG' ||
    s === 'SELESAI' ||
    s === 'DIBATALKAN'
  ) {
    return s;
  }
  return 'DIRENCANAKAN';
}

function sanitizeAgendaVisibility(val: unknown): AgendaVisibility {
  return String(val ?? '').trim().toUpperCase() === 'PERSONAL'
    ? 'PERSONAL'
    : 'SCHOOL';
}

function computeAgendaConfigVersion(config: AgendaConfig): string {
  return `${config.allowGuruCreate ? '1' : '0'}:${config.allowOperatorViewGuruPersonal ? '1' : '0'}:${config.updatedAt || ''}:${(config.categories || []).join('|')}`.slice(
    0,
    64
  );
}

function buildAgendaConfigPayload(
  config: AgendaConfig,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanCategories = (config.categories || [])
    .map((c) => cut(c, 80).trim())
    .filter(Boolean)
    .slice(0, 50);
  return {
    ownerUid,
    id: AGENDA_CONFIG_DOC_ID,
    kind: 'AGENDA_CONFIG',
    title: 'Konfigurasi Agenda Harian',
    date: '',
    startTime: '',
    endTime: '',
    category: '',
    picId: '',
    picName: '',
    participantIds: [],
    participantNames: [],
    extraParticipants: '',
    location: '',
    description: '',
    notes: '',
    status: 'DIRENCANAKAN',
    visibility: 'SCHOOL',
    createdByUserId: '',
    createdByName: 'Operator',
    createdByRole: 'OPERATOR',
    updatedByName: 'Operator',
    categories:
      cleanCategories.length > 0
        ? cleanCategories
        : [...DEFAULT_AGENDA_CATEGORIES],
    allowGuruCreate: config.allowGuruCreate !== false,
    allowOperatorViewGuruPersonal:
      config.allowOperatorViewGuruPersonal !== false,
    clientCreatedAt: 'agenda_config',
    clientUpdatedAt: cut(config.updatedAt || computeAgendaConfigVersion(config), 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildAgendaItemPayload(
  item: AgendaRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(item.id, 128),
    kind: 'AGENDA_ITEM',
    title: cut(item.title, 200) || 'Kegiatan Sekolah',
    date: cut(item.date, 20),
    startTime: cut(item.startTime, 10),
    endTime: cut(item.endTime, 10),
    category: cut(item.category, 80) || 'Kegiatan lainnya',
    picId: cut(item.picId, 128),
    picName: cut(item.picName, 150),
    participantIds: (item.participantIds || [])
      .map((x) => cut(x, 128))
      .filter(Boolean)
      .slice(0, 100),
    participantNames: (item.participantNames || [])
      .map((x) => cut(x, 150))
      .filter(Boolean)
      .slice(0, 100),
    extraParticipants: cut(item.extraParticipants, 300),
    location: cut(item.location, 180),
    description: cut(item.description, 1500),
    notes: cut(item.notes, 800),
    status: sanitizeAgendaStatus(item.status),
    visibility: sanitizeAgendaVisibility(item.visibility),
    createdByUserId: cut(item.createdByUserId, 128) || 'system',
    createdByName: cut(item.createdByName, 150) || 'Pengguna',
    createdByRole: item.createdByRole === 'GURU' ? 'GURU' : 'OPERATOR',
    updatedByName: cut(item.updatedByName, 150) || 'Pengguna',
    categories: [],
    allowGuruCreate: true,
    allowOperatorViewGuruPersonal: true,
    clientCreatedAt: cut(item.createdAt, 64),
    clientUpdatedAt: cut(item.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudStudentDoc(data: DocumentData): StudentRecord {
  const details = (data.details || {}) as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    no: String(data.no ?? ''),
    nama: String(data.nama ?? ''),
    nipd: String(data.nipd ?? ''),
    jk: String(data.jk ?? ''),
    nisn: String(data.nisn ?? ''),
    tempatLahir: String(data.tempatLahir ?? ''),
    tanggalLahir: String(data.tanggalLahir ?? ''),
    rombelSaatIni: String(data.rombelSaatIni ?? ''),
    statusData:
      data.statusData === 'LENGKAP' ? 'LENGKAP' : 'PERLU_PERIKSA',
    nik: String(details.nik ?? ''),
    agama: String(details.agama ?? ''),
    noRegistrasiAktaLahir: String(details.noRegistrasiAktaLahir ?? ''),
    noKk: String(details.noKk ?? ''),
    kebutuhanKhusus: String(details.kebutuhanKhusus ?? ''),
    anakKeBerapa: String(details.anakKeBerapa ?? ''),
    jmlSaudaraKandung: String(details.jmlSaudaraKandung ?? ''),
    alamat: String(details.alamat ?? ''),
    rt: String(details.rt ?? ''),
    rw: String(details.rw ?? ''),
    dusun: String(details.dusun ?? ''),
    kelurahan: String(details.kelurahan ?? ''),
    kecamatan: String(details.kecamatan ?? ''),
    kodePos: String(details.kodePos ?? ''),
    jenisTinggal: String(details.jenisTinggal ?? ''),
    alatTransportasi: String(details.alatTransportasi ?? ''),
    telepon: String(details.telepon ?? ''),
    hp: String(details.hp ?? ''),
    email: String(details.email ?? ''),
    lintang: String(details.lintang ?? ''),
    bujur: String(details.bujur ?? ''),
    jarakRumahKeSekolahKm: String(details.jarakRumahKeSekolahKm ?? ''),
    ayah: cleanParent(details.ayah as Partial<ParentGuardianInfo> | undefined),
    ibu: cleanParent(details.ibu as Partial<ParentGuardianInfo> | undefined),
    wali: cleanParent(details.wali as Partial<ParentGuardianInfo> | undefined),
    sekolahAsal: String(details.sekolahAsal ?? ''),
    skhun: String(details.skhun ?? ''),
    noPesertaUjianNasional: String(details.noPesertaUjianNasional ?? ''),
    noSeriIjazah: String(details.noSeriIjazah ?? ''),
    penerimaKps: String(details.penerimaKps ?? ''),
    noKps: String(details.noKps ?? ''),
    penerimaKip: String(details.penerimaKip ?? ''),
    nomorKip: String(details.nomorKip ?? ''),
    namaDiKip: String(details.namaDiKip ?? ''),
    nomorKks: String(details.nomorKks ?? ''),
    bank: String(details.bank ?? ''),
    nomorRekeningBank: String(details.nomorRekeningBank ?? ''),
    rekeningAtasNama: String(details.rekeningAtasNama ?? ''),
    layakPip: String(details.layakPip ?? ''),
    alasanLayakPip: String(details.alasanLayakPip ?? ''),
    beratBadan: String(details.beratBadan ?? ''),
    tinggiBadan: String(details.tinggiBadan ?? ''),
    lingkarKepala: String(details.lingkarKepala ?? ''),
    statusMutasi:
      details.statusMutasi === 'KELUAR'
        ? 'KELUAR'
        : details.statusMutasi === 'LULUS'
          ? 'LULUS'
          : 'AKTIF',
    mutationInfo:
      details.mutationInfo && typeof details.mutationInfo === 'object'
        ? {
            type:
              (details.mutationInfo as Record<string, unknown>).type === 'KELUAR'
                ? 'KELUAR'
                : 'MASUK',
            date: String((details.mutationInfo as Record<string, unknown>).date ?? ''),
            schoolName: String(
              (details.mutationInfo as Record<string, unknown>).schoolName ?? ''
            ),
            reason: String(
              (details.mutationInfo as Record<string, unknown>).reason ?? ''
            ),
            letterId: String(
              (details.mutationInfo as Record<string, unknown>).letterId ?? ''
            ),
            letterNumber: String(
              (details.mutationInfo as Record<string, unknown>).letterNumber ?? ''
            ),
            recordedAt: String(
              (details.mutationInfo as Record<string, unknown>).recordedAt ?? ''
            ),
          }
        : undefined,
    classHistory: Array.isArray(details.classHistory)
      ? details.classHistory
          .filter((h) => h && typeof h === 'object')
          .map((h) => ({
            fromRombel: String((h as Record<string, unknown>).fromRombel ?? ''),
            toRombel: String((h as Record<string, unknown>).toRombel ?? ''),
            changedAt: String((h as Record<string, unknown>).changedAt ?? ''),
            reason: String((h as Record<string, unknown>).reason ?? ''),
            academicYear: String((h as Record<string, unknown>).academicYear ?? ''),
          }))
      : undefined,
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudTeacherDoc(data: DocumentData): TeacherRecord {
  const details = (data.details || {}) as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    no: String(data.no ?? ''),
    nama: String(data.nama ?? ''),
    nip: String(data.nip ?? ''),
    nuptk: String(data.nuptk ?? ''),
    jk: String(data.jk ?? ''),
    tempatLahir: String(data.tempatLahir ?? ''),
    tanggalLahir: String(data.tanggalLahir ?? ''),
    statusKepegawaian: String(data.statusKepegawaian ?? ''),
    jenisPtk: String(data.jenisPtk ?? ''),
    email: String(data.email ?? ''),
    statusData:
      data.statusData === 'LENGKAP' ? 'LENGKAP' : 'PERLU_PERIKSA',
    linkedAccountId:
      typeof data.linkedAccountId === 'string' && data.linkedAccountId.trim()
        ? data.linkedAccountId.trim()
        : null,
    assignedClass: String(data.assignedClass ?? '').trim(),
    agama: String(details.agama ?? ''),
    alamatJalan: String(details.alamatJalan ?? ''),
    rt: String(details.rt ?? ''),
    rw: String(details.rw ?? ''),
    namaDusun: String(details.namaDusun ?? ''),
    desaKelurahan: String(details.desaKelurahan ?? ''),
    kecamatan: String(details.kecamatan ?? ''),
    kodePos: String(details.kodePos ?? ''),
    telepon: String(details.telepon ?? ''),
    hp: String(details.hp ?? ''),
    tugasTambahan: String(details.tugasTambahan ?? ''),
    skCpns: String(details.skCpns ?? ''),
    tanggalCpns: String(details.tanggalCpns ?? ''),
    skPengangkatan: String(details.skPengangkatan ?? ''),
    tmtPengangkatan: String(details.tmtPengangkatan ?? ''),
    lembagaPengangkatan: String(details.lembagaPengangkatan ?? ''),
    pangkatGolongan: String(details.pangkatGolongan ?? ''),
    sumberGaji: String(details.sumberGaji ?? ''),
    tmtPns: String(details.tmtPns ?? ''),
    namaIbuKandung: String(details.namaIbuKandung ?? ''),
    statusPerkawinan: String(details.statusPerkawinan ?? ''),
    namaSuamiIstri: String(details.namaSuamiIstri ?? ''),
    nipSuamiIstri: String(details.nipSuamiIstri ?? ''),
    pekerjaanSuamiIstri: String(details.pekerjaanSuamiIstri ?? ''),
    sudahLisensi: String(details.sudahLisensi ?? ''),
    kepalaSekolah: String(details.kepalaSekolah ?? ''),
    pernahDiklatKepengawasan: String(details.pernahDiklatKepengawasan ?? ''),
    keahlianBraille: String(details.keahlianBraille ?? ''),
    keahlianBahasaIsyarat: String(details.keahlianBahasaIsyarat ?? ''),
    npwp: String(details.npwp ?? ''),
    namaWajibPajak: String(details.namaWajibPajak ?? ''),
    kewarganegaraan: String(details.kewarganegaraan ?? ''),
    bank: String(details.bank ?? ''),
    nomorRekeningBank: String(details.nomorRekeningBank ?? ''),
    rekeningAtasNama: String(details.rekeningAtasNama ?? ''),
    nik: String(details.nik ?? ''),
    noKk: String(details.noKk ?? ''),
    karpeg: String(details.karpeg ?? ''),
    karisKarsu: String(details.karisKarsu ?? ''),
    lintang: String(details.lintang ?? ''),
    bujur: String(details.bujur ?? ''),
    nuks: String(details.nuks ?? ''),
    jabatan: String(details.jabatan ?? ''),
    unitKerja: String(details.unitKerja ?? ''),
    tmtBekerja: String(details.tmtBekerja ?? ''),
    pendidikanTerakhir: String(details.pendidikanTerakhir ?? ''),
    catatan: String(details.catatan ?? ''),
    skAwalBulan: String(details.skAwalBulan ?? ''),
    skAwalTahun: String(details.skAwalTahun ?? ''),
    batasUsiaPensiun: String(details.batasUsiaPensiun ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function cleanSppdTransitStage(raw: Partial<SppdTransitStage> | undefined): SppdTransitStage {
  const empty = createEmptySppdTransitStage();
  if (!raw) return empty;
  return {
    arrivedAt: cut(raw.arrivedAt, 200),
    arrivedDate: cut(raw.arrivedDate, 80),
    arrivedHeadTitle: cut(raw.arrivedHeadTitle, 120) || 'Kepala',
    arrivedHeadName: cut(raw.arrivedHeadName, 160),
    arrivedHeadNip: cut(raw.arrivedHeadNip, 80),
    departedFrom: cut(raw.departedFrom, 200),
    departedTo: cut(raw.departedTo, 200),
    departedDate: cut(raw.departedDate, 80),
    departedHeadTitle: cut(raw.departedHeadTitle, 120) || 'Kepala',
    departedHeadName: cut(raw.departedHeadName, 160),
    departedHeadNip: cut(raw.departedHeadNip, 80),
  };
}

function buildSppdPayload(
  s: SppdRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const followers: SppdFollower[] = Array.isArray(s.followers)
    ? s.followers.slice(0, 20).map((f, idx) => ({
        id: cut(f?.id, 80) || `follower-${idx + 1}`,
        name: cut(f?.name, 160),
        birthDate: cut(f?.birthDate, 80),
        notes: cut(f?.notes, 200),
      }))
    : [];
  const bp = s.backPage;
  return {
    ownerUid,
    id: cut(s.id, 128),
    sppdNumber: cut(s.sppdNumber, 120) || '-',
    sheetNumber: cut(s.sheetNumber, 30) || '01',
    codeNumber: cut(s.codeNumber, 60),
    teacherId: cut(s.teacherId, 128),
    employeeName: cut(s.employeeName, 180) || 'Pegawai',
    employeeNip: cut(s.employeeNip, 80),
    destinationPlace: cut(s.destinationPlace, 200),
    departureDate: cut(s.departureDate, 40),
    returnDate: cut(s.returnDate, 40),
    purpose: cut(s.purpose, 600),
    data: {
      authorizingOfficer: cut(s.authorizingOfficer, 240),
      rankGrade: cut(s.rankGrade, 160) || '-',
      positionInstitution: cut(s.positionInstitution, 200),
      travelCostLevel: cut(s.travelCostLevel, 160),
      transportMode: cut(s.transportMode, 160),
      departurePlace: cut(s.departurePlace, 200),
      durationDays: Math.max(1, Math.min(365, Math.round(Number(s.durationDays) || 1))),
      durationText: cut(s.durationText, 60) || '1 Hari',
      followers,
      budgetSkpd: cut(s.budgetSkpd, 200),
      budgetAccountCode: cut(s.budgetAccountCode, 120),
      otherNotes: cut(s.otherNotes, 500),
      issuedPlace: cut(s.issuedPlace, 120),
      issuedDate: cut(s.issuedDate, 40),
      signerPosition: cut(s.signerPosition, 180),
      signerName: cut(s.signerName, 160),
      signerNip: cut(s.signerNip, 80),
      showKop: s.showKop !== false,
      showSignatureAssets: s.showSignatureAssets !== false,
      backPage: {
        stage1: {
          departFrom: cut(bp?.stage1?.departFrom, 200),
          domicile: cut(bp?.stage1?.domicile, 300),
          destination: cut(bp?.stage1?.destination, 200),
          departDate: cut(bp?.stage1?.departDate, 80),
          signerTitle: cut(bp?.stage1?.signerTitle, 180),
          signerName: cut(bp?.stage1?.signerName, 160),
          signerNip: cut(bp?.stage1?.signerNip, 80),
        },
        stage2: cleanSppdTransitStage(bp?.stage2),
        stage3: cleanSppdTransitStage(bp?.stage3),
        stage4: cleanSppdTransitStage(bp?.stage4),
        stage5: cleanSppdTransitStage(bp?.stage5),
        stage6: {
          arrivedAt: cut(bp?.stage6?.arrivedAt, 200),
          arrivedDate: cut(bp?.stage6?.arrivedDate, 80),
          signerTitle:
            cut(bp?.stage6?.signerTitle, 180) ||
            'Pejabat yang memberi perintah',
          signerName: cut(bp?.stage6?.signerName, 160),
          signerNip: cut(bp?.stage6?.signerNip, 80),
          examinationNote:
            cut(bp?.stage6?.examinationNote, 600) ||
            DEFAULT_SPPD_EXAMINATION_NOTE,
        },
        section7Notes: cut(bp?.section7Notes, 500),
      },
    },
    clientCreatedAt: cut(s.createdAt, 64),
    clientUpdatedAt: cut(s.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudSppdDoc(data: DocumentData): SppdRecord {
  const d = (data.data || {}) as Record<string, any>;
  const bp = (d.backPage || {}) as Record<string, any>;
  const rawFollowers = Array.isArray(d.followers) ? d.followers : [];
  const followers: SppdFollower[] = rawFollowers.map((f: any, idx: number) => ({
    id: String(f?.id ?? `follower-${idx + 1}`),
    name: String(f?.name ?? ''),
    birthDate: String(f?.birthDate ?? ''),
    notes: String(f?.notes ?? ''),
  }));
  const rawDays = Number(d.durationDays ?? 1);
  const durationDays = Number.isFinite(rawDays) && rawDays >= 1 ? Math.round(rawDays) : 1;

  return {
    id: String(data.id ?? ''),
    sheetNumber: String(data.sheetNumber ?? '01') || '01',
    codeNumber: String(data.codeNumber ?? ''),
    sppdNumber: String(data.sppdNumber ?? ''),
    teacherId:
      typeof data.teacherId === 'string' && data.teacherId.trim()
        ? data.teacherId.trim()
        : null,
    authorizingOfficer: String(d.authorizingOfficer ?? ''),
    employeeName: String(data.employeeName ?? ''),
    employeeNip: String(data.employeeNip ?? ''),
    rankGrade: String(d.rankGrade ?? '-') || '-',
    positionInstitution: String(d.positionInstitution ?? ''),
    travelCostLevel: String(d.travelCostLevel ?? ''),
    purpose: String(data.purpose ?? ''),
    transportMode: String(d.transportMode ?? ''),
    departurePlace: String(d.departurePlace ?? ''),
    destinationPlace: String(data.destinationPlace ?? ''),
    departureDate: String(data.departureDate ?? ''),
    returnDate: String(data.returnDate ?? ''),
    durationDays,
    durationText: String(d.durationText ?? `${durationDays} Hari`),
    followers,
    budgetSkpd: String(d.budgetSkpd ?? ''),
    budgetAccountCode: String(d.budgetAccountCode ?? ''),
    otherNotes: String(d.otherNotes ?? ''),
    issuedPlace: String(d.issuedPlace ?? ''),
    issuedDate: String(d.issuedDate ?? ''),
    signerPosition: String(d.signerPosition ?? ''),
    signerName: String(d.signerName ?? ''),
    signerNip: String(d.signerNip ?? ''),
    showKop: d.showKop !== false,
    showSignatureAssets: d.showSignatureAssets !== false,
    backPage: {
      stage1: {
        departFrom: String(bp?.stage1?.departFrom ?? ''),
        domicile: String(bp?.stage1?.domicile ?? ''),
        destination: String(bp?.stage1?.destination ?? ''),
        departDate: String(bp?.stage1?.departDate ?? ''),
        signerTitle: String(bp?.stage1?.signerTitle ?? ''),
        signerName: String(bp?.stage1?.signerName ?? ''),
        signerNip: String(bp?.stage1?.signerNip ?? ''),
      },
      stage2: cleanSppdTransitStage(bp?.stage2),
      stage3: cleanSppdTransitStage(bp?.stage3),
      stage4: cleanSppdTransitStage(bp?.stage4),
      stage5: cleanSppdTransitStage(bp?.stage5),
      stage6: {
        arrivedAt: String(bp?.stage6?.arrivedAt ?? ''),
        arrivedDate: String(bp?.stage6?.arrivedDate ?? ''),
        signerTitle:
          String(bp?.stage6?.signerTitle ?? '') ||
          'Pejabat yang memberi perintah',
        signerName: String(bp?.stage6?.signerName ?? ''),
        signerNip: String(bp?.stage6?.signerNip ?? ''),
        examinationNote:
          String(bp?.stage6?.examinationNote ?? '') ||
          DEFAULT_SPPD_EXAMINATION_NOTE,
      },
      section7Notes: String(bp?.section7Notes ?? ''),
    },
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudAccountDoc(data: DocumentData): StoredUserRecord {
  return {
    id: String(data.id ?? ''),
    fullName: String(data.fullName ?? ''),
    nip: String(data.nip ?? ''),
    username: String(data.username ?? ''),
    email: String(data.email ?? ''),
    role: (
      data.role === 'OPERATOR' ||
      data.role === 'ADMIN_SISTEM' ||
      data.role === 'KEPALA_SEKOLAH' ||
      data.role === 'TATA_USAHA' ||
      data.role === 'GURU' ||
      data.role === 'SISWA' ||
      data.role === 'DASHBOARD_INFO'
        ? data.role
        : 'GURU'
    ) as UserRole,
    status: data.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    mustChangePassword: Boolean(data.mustChangePassword),
    teacherRecordId:
      typeof data.teacherRecordId === 'string' && data.teacherRecordId.trim()
        ? data.teacherRecordId.trim()
        : null,
    studentRecordId:
      typeof data.studentRecordId === 'string' && data.studentRecordId.trim()
        ? data.studentRecordId.trim()
        : null,
    assignedClass: String(data.assignedClass ?? '').trim(),
    passwordSalt: String(data.passwordSalt ?? ''),
    passwordHash: String(data.passwordHash ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
    deactivatedAt:
      typeof data.deactivatedAt === 'string' && data.deactivatedAt.trim()
        ? data.deactivatedAt.trim()
        : null,
  };
}

function fromCloudLetterDoc(data: DocumentData): LetterRecord {
  const payload = (data.data || {}) as Record<string, unknown>;
  const rawStudentId =
    typeof data.studentId === 'string' && data.studentId.trim()
      ? data.studentId.trim()
      : typeof payload.studentId === 'string' && payload.studentId.trim()
        ? payload.studentId.trim()
        : null;
  const letterType =
    data.type === 'SUKET_PINDAH_SEKOLAH'
      ? 'SUKET_PINDAH_SEKOLAH'
      : data.type === 'SURAT_LAIN_LAIN'
        ? 'SURAT_LAIN_LAIN'
        : 'SUKET_SISWA_DITERIMA';

  return {
    id: String(data.id ?? ''),
    type: letterType,
    title: String(
      data.title ??
        (letterType === 'SUKET_PINDAH_SEKOLAH'
          ? 'Surat Keterangan Pindah Sekolah'
          : letterType === 'SURAT_LAIN_LAIN'
            ? String(payload.customTitle ?? '') || 'Surat Lain-lain'
            : 'Surat Mutasi Keluar')
    ),
    letterNumber: String(data.letterNumber ?? payload.letterNumber ?? ''),
    letterDate: String(data.letterDate ?? payload.letterDate ?? ''),
    studentId: letterType === 'SURAT_LAIN_LAIN' ? null : rawStudentId,
    recipientName: String(data.recipientName ?? payload.studentName ?? ''),
    data: {
      letterNumber: String(payload.letterNumber ?? data.letterNumber ?? ''),
      letterDate: String(payload.letterDate ?? data.letterDate ?? ''),
      letterCity: String(payload.letterCity ?? ''),
      schoolLocationLine: String(payload.schoolLocationLine ?? ''),
      studentId: letterType === 'SURAT_LAIN_LAIN' ? null : rawStudentId,
      studentName:
        letterType === 'SURAT_LAIN_LAIN'
          ? String(payload.studentName ?? '')
          : String(payload.studentName ?? data.recipientName ?? ''),
      birthPlace: String(payload.birthPlace ?? ''),
      birthDate: String(payload.birthDate ?? ''),
      gender: String(payload.gender ?? ''),
      religion: String(payload.religion ?? ''),
      address: String(payload.address ?? ''),
      originSchool: String(payload.originSchool ?? ''),
      targetClass: String(payload.targetClass ?? ''),
      requirementClause: String(payload.requirementClause ?? ''),
      closingClause: String(payload.closingClause ?? ''),
      nipdNisn: String(payload.nipdNisn ?? ''),
      nisn: String(payload.nisn ?? ''),
      nipd: String(payload.nipd ?? ''),
      autoGenerateNipd: payload.autoGenerateNipd !== false,
      mutationDate: String(payload.mutationDate ?? ''),
      syncedStudentId:
        typeof payload.syncedStudentId === 'string' && payload.syncedStudentId.trim()
          ? payload.syncedStudentId.trim()
          : null,
      parentName: String(payload.parentName ?? ''),
      parentJob: String(payload.parentJob ?? ''),
      destinationSchool: String(payload.destinationSchool ?? ''),
      transferReason:
        String(payload.transferReason ?? '') || 'permintaan orang tua / wali siswa',
      paperSize:
        payload.paperSize === 'LEGAL'
          ? 'LEGAL'
          : payload.paperSize === 'A4'
            ? 'A4'
            : 'F4',
      showKop: payload.showKop !== false,
      showSignatureAssets: payload.showSignatureAssets !== false,
      customTitle: String(payload.customTitle ?? ''),
      customSubject: String(payload.customSubject ?? ''),
      customAttachment: String(payload.customAttachment ?? ''),
      customRecipient: String(payload.customRecipient ?? ''),
      customBody: String(payload.customBody ?? ''),
      customCc: String(payload.customCc ?? ''),
      customUseSettingsSigner: payload.customUseSettingsSigner !== false,
      customSignerPosition: String(payload.customSignerPosition ?? ''),
      customSignerName: String(payload.customSignerName ?? ''),
      customSignerNip: String(payload.customSignerNip ?? ''),
    },
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudHomeroomMap(
  data: DocumentData
): Record<string, ClassHomeroomAssignment> {
  const result: Record<string, ClassHomeroomAssignment> = {};
  const entries = (data.entries || {}) as Record<string, Record<string, unknown>>;
  for (const [rombelKey, val] of Object.entries(entries)) {
    if (!val || typeof val !== 'object') continue;
    const rombel = String(val.rombel ?? rombelKey).trim();
    if (!rombel) continue;
    result[rombel] = {
      rombel,
      teacherId:
        typeof val.teacherId === 'string' && val.teacherId.trim()
          ? val.teacherId.trim()
          : null,
      teacherName: String(val.teacherName ?? ''),
      teacherNip: String(val.teacherNip ?? ''),
      updatedAt: String(val.updatedAt ?? ''),
    };
  }
  return result;
}

function fromCloudAttendanceSheet(data: DocumentData): AttendanceSheetRecord {
  const rawEntries = (data.entries || {}) as Record<
    string,
    Partial<AttendanceStudentEntry>
  >;
  const entries: Record<string, AttendanceStudentEntry> = {};
  for (const [studentId, entry] of Object.entries(rawEntries)) {
    if (!studentId || !entry) continue;
    entries[studentId] = {
      status: sanitizeAttendanceStatus(entry.status),
      note: String(entry.note ?? ''),
    };
  }

  return {
    id: String(data.id ?? ''),
    date: String(data.date ?? ''),
    rombel: String(data.rombel ?? ''),
    waliKelasId:
      typeof data.waliKelasId === 'string' && data.waliKelasId.trim()
        ? data.waliKelasId.trim()
        : null,
    waliKelasName: String(data.waliKelasName ?? ''),
    waliKelasNip: String(data.waliKelasNip ?? ''),
    entries,
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudEkskulSheet(
  data: DocumentData,
  ekskulNameMap: Map<string, string>
): ExtracurricularSheetRecord {
  const rawEntries = (data.entries || {}) as Record<
    string,
    Partial<AttendanceStudentEntry>
  >;
  const entries: Record<string, AttendanceStudentEntry> = {};
  for (const [studentId, entry] of Object.entries(rawEntries)) {
    if (!studentId || !entry) continue;
    entries[studentId] = {
      status: sanitizeAttendanceStatus(entry.status),
      note: String(entry.note ?? ''),
    };
  }
  const ekskulId = String(data.rombel ?? '').trim();
  return {
    id: String(data.id ?? ''),
    ekskulId,
    ekskulName: ekskulNameMap.get(ekskulId) || String(data.waliKelasName ?? ''),
    date: String(data.date ?? ''),
    pembinaTeacherId:
      typeof data.waliKelasId === 'string' && data.waliKelasId.trim()
        ? data.waliKelasId.trim()
        : null,
    pembinaName: String(data.waliKelasName ?? ''),
    pembinaNip: String(data.waliKelasNip ?? ''),
    entries,
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudAttendanceAuditBatch(
  data: DocumentData
): AttendanceAuditLogEntry[] {
  const raw = (data.entries || {}) as Record<string, Record<string, unknown>>;
  const list: AttendanceAuditLogEntry[] = [];
  for (const [id, item] of Object.entries(raw)) {
    if (!id || !item || typeof item !== 'object') continue;
    list.push({
      id: String(item.id ?? id),
      timestamp: String(item.timestamp ?? ''),
      actorName: String(item.actorName ?? 'Pengguna'),
      actorRole: String(item.actorRole ?? 'OPERATOR'),
      targetType:
        item.targetType === 'EXTRACURRICULAR' ? 'EXTRACURRICULAR' : 'CLASS',
      targetId: String(item.targetId ?? ''),
      targetName: String(item.targetName ?? ''),
      date: String(item.date ?? ''),
      action: String(item.action ?? 'PATCH_MONTHLY') as AttendanceAuditLogEntry['action'],
      details: String(item.details ?? ''),
      affectedCount: Math.max(0, Number(item.affectedCount ?? 0) || 0),
    });
  }
  return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function fromCloudExtracurricularDoc(
  data: DocumentData
): ExtracurricularActivity | null {
  const id = String(data.id ?? '').trim();
  const name = String(data.name ?? '').trim();
  if (!id || !name) return null;
  const members = Array.isArray(data.memberStudentIds)
    ? Array.from(
        new Set(data.memberStudentIds.map((m) => String(m ?? '').trim()).filter(Boolean))
      )
    : [];
  return {
    id,
    name,
    category: String(data.category ?? ''),
    schedule: String(data.schedule ?? ''),
    location: String(data.location ?? ''),
    description: String(data.description ?? ''),
    pembinaTeacherId:
      typeof data.pembinaTeacherId === 'string' && data.pembinaTeacherId.trim()
        ? data.pembinaTeacherId.trim()
        : null,
    pembinaName: String(data.pembinaName ?? ''),
    pembinaNip: String(data.pembinaNip ?? ''),
    memberStudentIds: members,
    active: data.active !== false,
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudAgendaConfig(data: DocumentData): AgendaConfig {
  const rawCats = Array.isArray(data.categories)
    ? data.categories.map((c) => String(c ?? '').trim()).filter(Boolean)
    : [];
  return {
    categories:
      rawCats.length > 0 ? rawCats : [...DEFAULT_AGENDA_CATEGORIES],
    allowGuruCreate: data.allowGuruCreate !== false,
    allowOperatorViewGuruPersonal:
      data.allowOperatorViewGuruPersonal !== false,
    updatedAt:
      typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
        ? data.clientUpdatedAt.trim()
        : null,
  };
}

function fromCloudAgendaItem(data: DocumentData): AgendaRecord {
  return {
    id: String(data.id ?? ''),
    title: String(data.title ?? ''),
    date: String(data.date ?? ''),
    startTime: String(data.startTime ?? ''),
    endTime: String(data.endTime ?? ''),
    category: String(data.category ?? 'Kegiatan lainnya'),
    picId:
      typeof data.picId === 'string' && data.picId.trim()
        ? data.picId.trim()
        : null,
    picName: String(data.picName ?? ''),
    participantIds: Array.isArray(data.participantIds)
      ? data.participantIds.map((x) => String(x ?? '').trim()).filter(Boolean)
      : [],
    participantNames: Array.isArray(data.participantNames)
      ? data.participantNames.map((x) => String(x ?? '').trim()).filter(Boolean)
      : [],
    extraParticipants: String(data.extraParticipants ?? ''),
    location: String(data.location ?? ''),
    description: String(data.description ?? ''),
    notes: String(data.notes ?? ''),
    status: sanitizeAgendaStatus(data.status),
    visibility: sanitizeAgendaVisibility(data.visibility),
    createdByUserId: String(data.createdByUserId ?? ''),
    createdByName: String(data.createdByName ?? ''),
    createdByRole: data.createdByRole === 'GURU' ? 'GURU' : 'OPERATOR',
    updatedByName: String(data.updatedByName ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeNotificationType(val: unknown): AdminNotificationType {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'TEACHER_PROFILE_UPDATED') return 'TEACHER_PROFILE_UPDATED';
  if (s === 'AGENDA_CREATED') return 'AGENDA_CREATED';
  return 'STUDENT_UPDATED';
}

function buildNotificationPayload(
  n: AdminNotificationRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(n.id, 128),
    type: sanitizeNotificationType(n.type),
    actorUserId: cut(n.actorUserId, 128),
    actorName: cut(n.actorName, 150) || 'Guru',
    actorUsername: cut(n.actorUsername, 60),
    title: cut(n.title, 200) || 'Pemberitahuan Aktivitas Guru',
    summary: cut(n.summary, 600),
    targetId: cut(n.targetId, 128),
    targetName: cut(n.targetName, 200),
    changedFields: (n.changedFields || [])
      .map((f) => cut(f, 160))
      .filter(Boolean)
      .slice(0, 40),
    eventDate: cut(n.eventDate, 40),
    readAt: cut(n.readAt, 64),
    clientCreatedAt: cut(n.createdAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudNotificationDoc(data: DocumentData): AdminNotificationRecord {
  const rawReadAt = String(data.readAt ?? '').trim();
  return {
    id: String(data.id ?? ''),
    type: sanitizeNotificationType(data.type),
    actorUserId: String(data.actorUserId ?? ''),
    actorName: String(data.actorName ?? ''),
    actorUsername: String(data.actorUsername ?? ''),
    title: String(data.title ?? ''),
    summary: String(data.summary ?? ''),
    targetId: String(data.targetId ?? ''),
    targetName: String(data.targetName ?? ''),
    changedFields: Array.isArray(data.changedFields)
      ? data.changedFields.map((f) => String(f ?? '').trim()).filter(Boolean)
      : [],
    eventDate: String(data.eventDate ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    readAt: rawReadAt || null,
  };
}

function clampKgbNum(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeDinasReportStatus(val: unknown): DinasReportStatus {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'SEDANG_DIKERJAKAN') return 'SEDANG_DIKERJAKAN';
  if (s === 'SUDAH_SELESAI') return 'SUDAH_SELESAI';
  if (s === 'SUDAH_DIKIRIM') return 'SUDAH_DIKIRIM';
  return 'BELUM_DIKERJAKAN';
}

function buildDinasReportPayload(
  report: DinasReportRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(report.id, 128),
    documentName: cut(report.documentName, 220) || 'Laporan Dinas',
    recipient: cut(report.recipient, 200),
    reportDate: cut(report.reportDate, 20),
    deadlineDate: cut(report.deadlineDate, 20),
    status: sanitizeDinasReportStatus(report.status),
    notes: cut(report.notes, 500),
    sentDate: cut(report.sentDate, 20),
    clientCreatedAt: cut(report.createdAt, 64),
    clientUpdatedAt: cut(report.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudDinasReportDoc(data: DocumentData): DinasReportRecord {
  return {
    id: String(data.id ?? ''),
    documentName: String(data.documentName ?? ''),
    recipient: String(data.recipient ?? ''),
    reportDate: String(data.reportDate ?? ''),
    deadlineDate: String(data.deadlineDate ?? ''),
    status: sanitizeDinasReportStatus(data.status),
    notes: String(data.notes ?? ''),
    sentDate: String(data.sentDate ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeFinanceType(val: unknown): FinanceTxType {
  return String(val ?? '').trim().toUpperCase() === 'MASUK'
    ? 'MASUK'
    : 'KELUAR';
}

function sanitizeFinanceFundSource(val: unknown): FinanceFundSource {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'BOP_DAERAH' || s === 'KOMITE' || s === 'LAINNYA') return s;
  return 'BOS_REGULER';
}

function sanitizeFinanceCategory(val: unknown): FinanceCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'OPERASIONAL_SEKOLAH' ||
    s === 'BELANJA_BARANG_JASA' ||
    s === 'BELANJA_MODAL_SARPRAS' ||
    s === 'HONOR_PEGAWAI' ||
    s === 'PEMELIHARAAN' ||
    s === 'KEGIATAN_SISWA' ||
    s === 'PENERIMAAN_DANA'
  ) {
    return s;
  }
  return 'LAINNYA';
}

function buildFinancePayload(
  entry: FinanceRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(entry.id, 128),
    txDate: cut(entry.txDate, 20),
    type: sanitizeFinanceType(entry.type),
    fundSource: sanitizeFinanceFundSource(entry.fundSource),
    category: sanitizeFinanceCategory(entry.category),
    description: cut(entry.description, 240) || 'Transaksi Keuangan',
    proofNumber: cut(entry.proofNumber, 80),
    amount: Math.round(clampKgbNum(entry.amount, 0, 100_000_000_000, 0)),
    notes: cut(entry.notes, 500),
    createdByName: cut(entry.createdByName, 150),
    clientCreatedAt: cut(entry.createdAt, 64),
    clientUpdatedAt: cut(entry.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudFinanceDoc(data: DocumentData): FinanceRecord {
  return {
    id: String(data.id ?? ''),
    txDate: String(data.txDate ?? ''),
    type: sanitizeFinanceType(data.type),
    fundSource: sanitizeFinanceFundSource(data.fundSource),
    category: sanitizeFinanceCategory(data.category),
    description: String(data.description ?? ''),
    proofNumber: String(data.proofNumber ?? ''),
    amount: Math.round(clampKgbNum(data.amount, 0, 100_000_000_000, 0)),
    notes: String(data.notes ?? ''),
    createdByName: String(data.createdByName ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeAssetCategory(val: unknown): AssetCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'MEBELAIR' ||
    s === 'ELEKTRONIK_IT' ||
    s === 'ALAT_PERAGA' ||
    s === 'FASILITAS_RUANG' ||
    s === 'OLAHRAGA_SENI'
  ) {
    return s;
  }
  return 'LAINNYA';
}

function sanitizeAssetCondition(val: unknown): AssetCondition {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'RUSAK_RINGAN' || s === 'RUSAK_BERAT') return s;
  return 'BAIK';
}

function sanitizeAssetFundSource(val: unknown): AssetFundSource {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'PEMDA' || s === 'HIBAH' || s === 'LAINNYA') {
    return s;
  }
  return 'BOS';
}

function buildInventoryPayload(
  item: InventoryItemRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(item.id, 128),
    itemCode: cut(item.itemCode, 60),
    name: cut(item.name, 200) || 'Barang Inventaris',
    category: sanitizeAssetCategory(item.category),
    roomLocation: cut(item.roomLocation, 120),
    quantity: Math.round(clampKgbNum(item.quantity, 0, 1_000_000, 0)),
    unit: cut(item.unit, 40),
    condition: sanitizeAssetCondition(item.condition),
    acquisitionYear: cut(item.acquisitionYear, 10),
    fundSource: sanitizeAssetFundSource(item.fundSource),
    unitValue: Math.round(clampKgbNum(item.unitValue, 0, 100_000_000_000, 0)),
    notes: cut(item.notes, 500),
    clientCreatedAt: cut(item.createdAt, 64),
    clientUpdatedAt: cut(item.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudInventoryDoc(data: DocumentData): InventoryItemRecord {
  return {
    id: String(data.id ?? ''),
    itemCode: String(data.itemCode ?? ''),
    name: String(data.name ?? ''),
    category: sanitizeAssetCategory(data.category),
    roomLocation: String(data.roomLocation ?? ''),
    quantity: Math.round(clampKgbNum(data.quantity, 0, 1_000_000, 0)),
    unit: String(data.unit ?? 'Unit'),
    condition: sanitizeAssetCondition(data.condition),
    acquisitionYear: String(data.acquisitionYear ?? ''),
    fundSource: sanitizeAssetFundSource(data.fundSource),
    unitValue: Math.round(clampKgbNum(data.unitValue, 0, 100_000_000_000, 0)),
    notes: String(data.notes ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeBookCategory(val: unknown): BookCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'FIKSI' ||
    s === 'REFERENSI' ||
    s === 'PENUNJANG' ||
    s === 'LAINNYA'
  ) {
    return s;
  }
  return 'BUKU_PAKET';
}

function buildLibraryBookPayload(
  book: LibraryBookRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(book.id, 128),
    bookCode: cut(book.bookCode, 60),
    title: cut(book.title, 240) || 'Buku Perpustakaan',
    author: cut(book.author, 160),
    publisher: cut(book.publisher, 160),
    category: sanitizeBookCategory(book.category),
    totalStock: Math.round(clampKgbNum(book.totalStock, 0, 100_000, 0)),
    shelfLocation: cut(book.shelfLocation, 80),
    notes: cut(book.notes, 400),
    clientCreatedAt: cut(book.createdAt, 64),
    clientUpdatedAt: cut(book.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudLibraryBookDoc(data: DocumentData): LibraryBookRecord {
  return {
    id: String(data.id ?? ''),
    bookCode: String(data.bookCode ?? ''),
    title: String(data.title ?? ''),
    author: String(data.author ?? ''),
    publisher: String(data.publisher ?? ''),
    category: sanitizeBookCategory(data.category),
    totalStock: Math.round(clampKgbNum(data.totalStock, 0, 100_000, 0)),
    shelfLocation: String(data.shelfLocation ?? ''),
    notes: String(data.notes ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeBookLoanStatus(val: unknown): BookLoanStatus {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'DIKEMBALIKAN' || s === 'HILANG') return s;
  return 'DIPINJAM';
}

function sanitizeBookBorrowerType(val: unknown): BookBorrowerType {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'GURU' || s === 'TENDIK') return s;
  return 'SISWA';
}

function buildLibraryLoanPayload(
  loan: LibraryLoanRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(loan.id, 128),
    bookId: cut(loan.bookId, 128) || 'unknown',
    bookTitle: cut(loan.bookTitle, 240),
    borrowerType: sanitizeBookBorrowerType(loan.borrowerType),
    borrowerId: cut(loan.borrowerId, 128),
    borrowerName: cut(loan.borrowerName, 180) || 'Peminjam',
    borrowerClassOrRole: cut(loan.borrowerClassOrRole, 80),
    quantity: Math.round(clampKgbNum(loan.quantity, 1, 10_000, 1)),
    loanDate: cut(loan.loanDate, 20),
    dueDate: cut(loan.dueDate, 20),
    returnDate: cut(loan.returnDate, 20),
    status: sanitizeBookLoanStatus(loan.status),
    notes: cut(loan.notes, 300),
    clientCreatedAt: cut(loan.createdAt, 64),
    clientUpdatedAt: cut(loan.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudLibraryLoanDoc(data: DocumentData): LibraryLoanRecord {
  return {
    id: String(data.id ?? ''),
    bookId: String(data.bookId ?? ''),
    bookTitle: String(data.bookTitle ?? ''),
    borrowerType: sanitizeBookBorrowerType(data.borrowerType),
    borrowerId: String(data.borrowerId ?? ''),
    borrowerName: String(data.borrowerName ?? ''),
    borrowerClassOrRole: String(data.borrowerClassOrRole ?? ''),
    quantity: Math.round(clampKgbNum(data.quantity, 1, 10_000, 1)),
    loanDate: String(data.loanDate ?? ''),
    dueDate: String(data.dueDate ?? ''),
    returnDate: String(data.returnDate ?? ''),
    status: sanitizeBookLoanStatus(data.status),
    notes: String(data.notes ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeStaffStatus(val: unknown): StaffAttendanceStatus | '' {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'HADIR' ||
    s === 'DINAS_LUAR' ||
    s === 'SAKIT' ||
    s === 'IZIN' ||
    s === 'CUTI'
  ) {
    return s;
  }
  return '';
}

function sanitizeGuestVisitorType(val: unknown): GuestVisitorType {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'PENGAWAS' || s === 'DINAS' || s === 'WALI_MURID') return s;
  return 'TAMU_UMUM';
}

function sanitizeIncidentCategory(val: unknown): IncidentCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'UKS_KESEHATAN' ||
    s === 'KEDISIPLINAN' ||
    s === 'PRESTASI' ||
    s === 'KONSELING'
  ) {
    return s;
  }
  return 'LAINNYA';
}

function sanitizeSchoolDocCategory(val: unknown): SchoolDocCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'SK_SEKOLAH' ||
    s === 'AKREDITASI' ||
    s === 'KURIKULUM_JADWAL' ||
    s === 'KEPEGAWAIAN' ||
    s === 'KESISWAAN' ||
    s === 'SARPRAS_KEUANGAN'
  ) {
    return s;
  }
  return 'LAINNYA';
}

function buildStaffSheetOpPayload(
  sheet: StaffAttendanceSheet,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanEntries: Record<string, StaffAttendanceEntry> = {};
  let count = 0;
  for (const [tid, entry] of Object.entries(sheet.entries || {})) {
    if (count >= 150) break;
    const cleanTid = cut(tid, 128).trim();
    if (!cleanTid || !entry) continue;
    cleanEntries[cleanTid] = {
      teacherId: cleanTid,
      teacherName: cut(entry.teacherName, 160),
      teacherNip: cut(entry.teacherNip, 40),
      roleLabel: cut(entry.roleLabel, 80),
      status: sanitizeStaffStatus(entry.status),
      checkInTime: cut(entry.checkInTime, 10),
      isDutyOfficer: Boolean(entry.isDutyOfficer),
      note: cut(entry.note, 200),
    };
    count++;
  }
  const docId = `sheet_${cut(sheet.date, 20)}`;
  return {
    docId,
    payload: {
      ownerUid,
      id: docId,
      kind: 'STAFF_SHEET',
      recordDate: cut(sheet.date, 20),
      title: `Presensi PTK ${cut(sheet.date, 20)}`,
      data: {
        date: cut(sheet.date, 20),
        dutyNotes: cut(sheet.dutyNotes, 500),
        updatedBy: cut(sheet.updatedBy, 150),
      },
      entries: cleanEntries,
      clientCreatedAt: cut(sheet.updatedAt, 64),
      clientUpdatedAt: cut(sheet.updatedAt, 64),
      createdAt: existingCreatedAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  };
}

function buildGuestOpPayload(
  guest: GuestLogRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(guest.id, 128),
    kind: 'GUEST_LOG',
    recordDate: cut(guest.visitDate, 20),
    title: cut(guest.guestName, 200) || 'Tamu Sekolah',
    data: {
      visitDate: cut(guest.visitDate, 20),
      visitTime: cut(guest.visitTime, 10),
      guestName: cut(guest.guestName, 160),
      institution: cut(guest.institution, 180),
      visitorType: sanitizeGuestVisitorType(guest.visitorType),
      purpose: cut(guest.purpose, 400),
      metWith: cut(guest.metWith, 160),
      phone: cut(guest.phone, 40),
      notes: cut(guest.notes, 300),
      createdByName: cut(guest.createdByName, 150),
    },
    entries: {},
    clientCreatedAt: cut(guest.createdAt, 64),
    clientUpdatedAt: cut(guest.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildIncidentOpPayload(
  inc: IncidentLogRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(inc.id, 128),
    kind: 'INCIDENT_LOG',
    recordDate: cut(inc.incidentDate, 20),
    title: cut(inc.title, 200) || 'Catatan Kejadian',
    data: {
      incidentDate: cut(inc.incidentDate, 20),
      studentId: cut(inc.studentId, 128),
      studentName: cut(inc.studentName, 160),
      className: cut(inc.className, 80),
      category: sanitizeIncidentCategory(inc.category),
      description: cut(inc.description, 1000),
      handling: cut(inc.handling, 500),
      recordedByName: cut(inc.recordedByName, 150),
    },
    entries: {},
    clientCreatedAt: cut(inc.createdAt, 64),
    clientUpdatedAt: cut(inc.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildSchoolDocOpPayload(
  docItem: SchoolDocumentRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(docItem.id, 128),
    kind: 'SCHOOL_DOC',
    recordDate: cut(docItem.documentDate, 20),
    title: cut(docItem.title, 220) || 'Dokumen Sekolah',
    data: {
      category: sanitizeSchoolDocCategory(docItem.category),
      documentNumber: cut(docItem.documentNumber, 120),
      documentDate: cut(docItem.documentDate, 20),
      academicYear: cut(docItem.academicYear, 40),
      notes: cut(docItem.notes, 400),
      fileName: cut(docItem.fileName, 200),
      fileOriginalName: cut(docItem.fileOriginalName, 200),
      fileMimeType: cut(docItem.fileMimeType, 80),
      fileSize: Math.round(clampKgbNum(docItem.fileSize, 0, 10_485_760, 0)),
      uploadedByName: cut(docItem.uploadedByName, 150),
    },
    entries: {},
    clientCreatedAt: cut(docItem.createdAt, 64),
    clientUpdatedAt: cut(docItem.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudStaffSheetOp(data: DocumentData): StaffAttendanceSheet | null {
  const meta = (data.data || {}) as Record<string, unknown>;
  const date = String(meta.date ?? data.recordDate ?? '').trim();
  if (!date) return null;
  const rawEntries = (data.entries || {}) as Record<
    string,
    Partial<StaffAttendanceEntry>
  >;
  const entries: Record<string, StaffAttendanceEntry> = {};
  for (const [tid, entry] of Object.entries(rawEntries)) {
    if (!tid || !entry) continue;
    entries[tid] = {
      teacherId: String(entry.teacherId ?? tid),
      teacherName: String(entry.teacherName ?? ''),
      teacherNip: String(entry.teacherNip ?? ''),
      roleLabel: String(entry.roleLabel ?? ''),
      status: sanitizeStaffStatus(entry.status),
      checkInTime: String(entry.checkInTime ?? ''),
      isDutyOfficer: Boolean(entry.isDutyOfficer),
      note: String(entry.note ?? ''),
    };
  }
  return {
    date,
    dutyNotes: String(meta.dutyNotes ?? ''),
    updatedBy: String(meta.updatedBy ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
    entries,
  };
}

function fromCloudGuestOp(data: DocumentData): GuestLogRecord {
  const meta = (data.data || {}) as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    visitDate: String(meta.visitDate ?? data.recordDate ?? ''),
    visitTime: String(meta.visitTime ?? ''),
    guestName: String(meta.guestName ?? data.title ?? ''),
    institution: String(meta.institution ?? ''),
    visitorType: sanitizeGuestVisitorType(meta.visitorType),
    purpose: String(meta.purpose ?? ''),
    metWith: String(meta.metWith ?? ''),
    phone: String(meta.phone ?? ''),
    notes: String(meta.notes ?? ''),
    createdByName: String(meta.createdByName ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudIncidentOp(data: DocumentData): IncidentLogRecord {
  const meta = (data.data || {}) as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    incidentDate: String(meta.incidentDate ?? data.recordDate ?? ''),
    studentId: String(meta.studentId ?? ''),
    studentName: String(meta.studentName ?? ''),
    className: String(meta.className ?? ''),
    category: sanitizeIncidentCategory(meta.category),
    title: String(data.title ?? ''),
    description: String(meta.description ?? ''),
    handling: String(meta.handling ?? ''),
    recordedByName: String(meta.recordedByName ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function fromCloudSchoolDocOp(data: DocumentData): SchoolDocumentRecord {
  const meta = (data.data || {}) as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    title: String(data.title ?? ''),
    category: sanitizeSchoolDocCategory(meta.category),
    documentNumber: String(meta.documentNumber ?? ''),
    documentDate: String(meta.documentDate ?? data.recordDate ?? ''),
    academicYear: String(meta.academicYear ?? ''),
    notes: String(meta.notes ?? ''),
    fileName: String(meta.fileName ?? ''),
    fileOriginalName: String(meta.fileOriginalName ?? ''),
    fileMimeType: String(meta.fileMimeType ?? 'application/pdf'),
    fileSize: Math.round(clampKgbNum(meta.fileSize, 0, 10_485_760, 0)),
    uploadedByName: String(meta.uploadedByName ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function buildSchoolDocChunkPayloads(
  file: SchoolDocumentChunkSyncPayload,
  ownerUid: string,
  existingMap: Map<string, DocumentData>
): Array<{ chunkDocId: string; data: Record<string, unknown> }> {
  const dataUrl = String(file.dataUrl || '');
  if (!dataUrl || !file.docId) return [];

  const slices: string[] = [];
  for (let i = 0; i < dataUrl.length; i += KGB_FILE_CHUNK_LENGTH) {
    slices.push(dataUrl.slice(i, i + KGB_FILE_CHUNK_LENGTH));
  }
  if (slices.length === 0 || slices.length > 32) return [];

  const allowedMime = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
  ].includes(file.mimeType)
    ? file.mimeType
    : 'application/pdf';

  return slices.map((chunkStr, idx) => {
    const chunkDocId = `${cut(file.docId, 110)}_p${idx}`;
    const prev = existingMap.get(chunkDocId);
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : ownerUid;
    return {
      chunkDocId,
      data: {
        ownerUid: effectiveOwner,
        id: chunkDocId,
        docId: cut(file.docId, 128),
        chunkIndex: idx,
        totalChunks: slices.length,
        fileName: cut(file.fileName, 200) || 'dokumen-sekolah',
        originalName: cut(file.originalName, 200),
        mimeType: allowedMime,
        size: Math.round(clampKgbNum(file.size, 0, 10_485_760, 0)),
        dataUrlChunk: chunkStr,
        clientUpdatedAt: cut(file.updatedAt, 64),
        createdAt: prev?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    };
  });
}

function reassembleSchoolDocChunks(
  chunksMap: Map<string, DocumentData>
): SchoolDocumentChunkSyncPayload[] {
  const byDoc = new Map<string, DocumentData[]>();
  chunksMap.forEach((val) => {
    const docId = String(val.docId ?? '').trim();
    if (!docId) return;
    const list = byDoc.get(docId) || [];
    list.push(val);
    byDoc.set(docId, list);
  });

  const result: SchoolDocumentChunkSyncPayload[] = [];
  for (const [docId, chunks] of byDoc.entries()) {
    const sorted = chunks
      .slice()
      .sort((a, b) => Number(a.chunkIndex ?? 0) - Number(b.chunkIndex ?? 0));
    const totalChunks = Number(sorted[0]?.totalChunks ?? 0);
    if (!totalChunks || sorted.length !== totalChunks) continue;
    let validSequence = true;
    for (let i = 0; i < sorted.length; i++) {
      if (Number(sorted[i]?.chunkIndex ?? -1) !== i) {
        validSequence = false;
        break;
      }
    }
    if (!validSequence) continue;

    const dataUrl = sorted.map((c) => String(c.dataUrlChunk ?? '')).join('');
    if (!dataUrl.startsWith('data:')) continue;
    result.push({
      docId,
      fileName: String(sorted[0]?.fileName ?? 'dokumen-sekolah'),
      originalName: String(
        sorted[0]?.originalName ?? sorted[0]?.fileName ?? 'dokumen-sekolah'
      ),
      mimeType: String(sorted[0]?.mimeType ?? 'application/pdf'),
      size: Number(sorted[0]?.size ?? 0),
      dataUrl,
      updatedAt: String(sorted[0]?.clientUpdatedAt ?? ''),
    });
  }
  return result;
}

function buildKgbConfigPayload(
  config: KgbReminderConfig,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cycleMonths = Math.round(clampKgbNum(config.cycleMonths, 6, 120, 24));
  const reminderDaysBefore = Math.round(
    clampKgbNum(config.reminderDaysBefore, 1, 365, 60)
  );
  return {
    ownerUid,
    id: KGB_CONFIG_DOC_ID,
    kind: 'KGB_CONFIG',
    teacherId: '',
    nomorSk: 'CONFIG',
    tanggalSk: '',
    tmtKgb: '',
    masaKerjaTahun: 0,
    masaKerjaBulan: 0,
    golonganSebelum: '',
    golonganSesudah: '',
    gajiPokokSebelum: 0,
    gajiPokokSesudah: 0,
    totalGajiSebelum: -1,
    totalGajiSesudah: -1,
    persentaseKenaikan: 0,
    pejabatPenetap: '',
    fileId: '',
    fileName: '',
    fileOriginalName: '',
    fileMimeType: '',
    fileSize: 0,
    fileUploadedAt: '',
    catatan: '',
    cycleMonths,
    reminderDaysBefore,
    clientCreatedAt: 'kgb_config',
    clientUpdatedAt: cut(
      config.updatedAt || `${cycleMonths}:${reminderDaysBefore}`,
      64
    ),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildKgbRecordPayload(
  item: KgbRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const totalGajiSebelum =
    item.totalGajiSebelum === null || item.totalGajiSebelum === undefined
      ? -1
      : clampKgbNum(item.totalGajiSebelum, 0, 1_000_000_000, -1);
  const totalGajiSesudah =
    item.totalGajiSesudah === null || item.totalGajiSesudah === undefined
      ? -1
      : clampKgbNum(item.totalGajiSesudah, 0, 1_000_000_000, -1);
  return {
    ownerUid,
    id: cut(item.id, 128),
    kind: 'KGB_RECORD',
    teacherId: cut(item.teacherId, 128),
    nomorSk: cut(item.nomorSk, 120) || '-',
    tanggalSk: cut(item.tanggalSk, 20),
    tmtKgb: cut(item.tmtKgb, 20),
    masaKerjaTahun: Math.round(clampKgbNum(item.masaKerjaTahun, 0, 60, 0)),
    masaKerjaBulan: Math.round(clampKgbNum(item.masaKerjaBulan, 0, 11, 0)),
    golonganSebelum: cut(item.golonganSebelum, 60),
    golonganSesudah: cut(item.golonganSesudah, 60),
    gajiPokokSebelum: Math.round(clampKgbNum(item.gajiPokokSebelum, 0, 1_000_000_000, 0)),
    gajiPokokSesudah: Math.round(clampKgbNum(item.gajiPokokSesudah, 0, 1_000_000_000, 0)),
    totalGajiSebelum,
    totalGajiSesudah,
    persentaseKenaikan: clampKgbNum(item.persentaseKenaikan, -100, 10000, 0),
    pejabatPenetap: cut(item.pejabatPenetap, 150),
    fileId: cut(item.fileSk?.fileId, 128),
    fileName: cut(item.fileSk?.filename, 200),
    fileOriginalName: cut(item.fileSk?.originalName, 200),
    fileMimeType: cut(item.fileSk?.mimeType, 80),
    fileSize: Math.round(clampKgbNum(item.fileSk?.size, 0, 10_485_760, 0)),
    fileUploadedAt: cut(item.fileSk?.uploadedAt, 64),
    catatan: cut(item.catatan, 600),
    cycleMonths: 24,
    reminderDaysBefore: 60,
    clientCreatedAt: cut(item.createdAt, 64),
    clientUpdatedAt: cut(item.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildKgbFileChunkPayloads(
  file: KgbFileSyncPayload,
  ownerUid: string,
  existingMap: Map<string, DocumentData>
): Array<{
  chunkDocId: string;
  data: Record<string, unknown>;
}> {
  const dataUrl = String(file.dataUrl || '');
  if (!dataUrl || !file.fileId || !file.kgbId) return [];

  const slices: string[] = [];
  for (let i = 0; i < dataUrl.length; i += KGB_FILE_CHUNK_LENGTH) {
    slices.push(dataUrl.slice(i, i + KGB_FILE_CHUNK_LENGTH));
  }
  if (slices.length === 0 || slices.length > 32) return [];

  const allowedMime = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
  ].includes(file.mimeType)
    ? file.mimeType
    : 'application/pdf';

  return slices.map((chunkStr, idx) => {
    const chunkDocId = `${cut(file.fileId, 110)}_p${idx}`;
    const prev = existingMap.get(chunkDocId);
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : ownerUid;
    return {
      chunkDocId,
      data: {
        ownerUid: effectiveOwner,
        id: chunkDocId,
        fileId: cut(file.fileId, 128),
        kgbId: cut(file.kgbId, 128),
        chunkIndex: idx,
        totalChunks: slices.length,
        filename: cut(file.filename, 200) || 'sk-kgb',
        originalName: cut(file.originalName, 200),
        mimeType: allowedMime,
        size: Math.round(clampKgbNum(file.size, 0, 10_485_760, 0)),
        dataUrlChunk: chunkStr,
        clientUpdatedAt: cut(file.updatedAt, 64),
        createdAt: prev?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    };
  });
}

function fromCloudKgbConfig(data: DocumentData): KgbReminderConfig {
  return {
    cycleMonths: Math.round(clampKgbNum(data.cycleMonths, 6, 120, 24)),
    reminderDaysBefore: Math.round(clampKgbNum(data.reminderDaysBefore, 1, 365, 60)),
    updatedAt:
      typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
        ? data.clientUpdatedAt.trim()
        : null,
  };
}

function fromCloudKgbRecord(data: DocumentData): KgbRecord {
  const fileId = String(data.fileId ?? '').trim();
  const fileName = String(data.fileName ?? '').trim();
  const rawTotalSebelum = Number(data.totalGajiSebelum ?? -1);
  const rawTotalSesudah = Number(data.totalGajiSesudah ?? -1);
  return {
    id: String(data.id ?? ''),
    teacherId: String(data.teacherId ?? ''),
    nomorSk: String(data.nomorSk ?? ''),
    tanggalSk: String(data.tanggalSk ?? ''),
    tmtKgb: String(data.tmtKgb ?? ''),
    masaKerjaTahun: Math.round(clampKgbNum(data.masaKerjaTahun, 0, 60, 0)),
    masaKerjaBulan: Math.round(clampKgbNum(data.masaKerjaBulan, 0, 11, 0)),
    golonganSebelum: String(data.golonganSebelum ?? ''),
    golonganSesudah: String(data.golonganSesudah ?? ''),
    gajiPokokSebelum: Math.round(clampKgbNum(data.gajiPokokSebelum, 0, 1_000_000_000, 0)),
    gajiPokokSesudah: Math.round(clampKgbNum(data.gajiPokokSesudah, 0, 1_000_000_000, 0)),
    totalGajiSebelum:
      Number.isFinite(rawTotalSebelum) && rawTotalSebelum >= 0
        ? Math.round(rawTotalSebelum)
        : null,
    totalGajiSesudah:
      Number.isFinite(rawTotalSesudah) && rawTotalSesudah >= 0
        ? Math.round(rawTotalSesudah)
        : null,
    persentaseKenaikan: clampKgbNum(data.persentaseKenaikan, -100, 10000, 0),
    pejabatPenetap: String(data.pejabatPenetap ?? ''),
    fileSk:
      fileId && fileName
        ? {
            fileId,
            filename: fileName,
            originalName: String(data.fileOriginalName ?? fileName),
            mimeType: String(data.fileMimeType ?? 'application/pdf'),
            size: Math.round(clampKgbNum(data.fileSize, 0, 10_485_760, 0)),
            uploadedAt: String(data.fileUploadedAt ?? ''),
          }
        : null,
    catatan: String(data.catatan ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function reassembleKgbFileChunks(
  chunksMap: Map<string, DocumentData>
): KgbFileSyncPayload[] {
  const byFile = new Map<string, DocumentData[]>();
  chunksMap.forEach((val) => {
    const fileId = String(val.fileId ?? '').trim();
    if (!fileId) return;
    const list = byFile.get(fileId) || [];
    list.push(val);
    byFile.set(fileId, list);
  });

  const result: KgbFileSyncPayload[] = [];
  for (const [fileId, chunks] of byFile.entries()) {
    const sorted = chunks
      .slice()
      .sort((a, b) => Number(a.chunkIndex ?? 0) - Number(b.chunkIndex ?? 0));
    const totalChunks = Number(sorted[0]?.totalChunks ?? 0);
    if (!totalChunks || sorted.length !== totalChunks) continue;
    let validSequence = true;
    for (let i = 0; i < sorted.length; i++) {
      if (Number(sorted[i]?.chunkIndex ?? -1) !== i) {
        validSequence = false;
        break;
      }
    }
    if (!validSequence) continue;

    const dataUrl = sorted.map((c) => String(c.dataUrlChunk ?? '')).join('');
    if (!dataUrl.startsWith('data:')) continue;
    result.push({
      fileId,
      kgbId: String(sorted[0]?.kgbId ?? ''),
      filename: String(sorted[0]?.filename ?? 'sk-kgb'),
      originalName: String(sorted[0]?.originalName ?? sorted[0]?.filename ?? 'sk-kgb'),
      mimeType: String(sorted[0]?.mimeType ?? 'application/pdf'),
      size: Number(sorted[0]?.size ?? 0),
      dataUrl,
      updatedAt: String(sorted[0]?.clientUpdatedAt ?? ''),
    });
  }
  return result;
}

function buildNipdConfigPayload(
  config: NipdConfig,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: NIPD_CONFIG_DOC_ID,
    kind: 'NIPD_CONFIG',
    prefix: cut(config.prefix, 20),
    separator: cut(config.separator, 5),
    yearFormat:
      config.yearFormat === 'NONE' || config.yearFormat === 'YYYY'
        ? config.yearFormat
        : 'YY',
    digits: Math.max(3, Math.min(6, Math.round(Number(config.digits || 4)))),
    nextSequence: Math.max(1, Math.round(Number(config.nextSequence || 1))),
    autoGenerateOnAccept: config.autoGenerateOnAccept !== false,
    clientUpdatedAt: cut(config.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudNipdConfig(data: DocumentData): NipdConfig {
  const yf = String(data.yearFormat ?? '').toUpperCase();
  return {
    prefix: String(data.prefix ?? ''),
    separator: String(data.separator ?? ''),
    yearFormat: yf === 'NONE' || yf === 'YYYY' ? yf : 'YY',
    digits: Math.max(3, Math.min(6, Math.round(Number(data.digits ?? 4)))),
    nextSequence: Math.max(1, Math.round(Number(data.nextSequence ?? 1))),
    autoGenerateOnAccept: data.autoGenerateOnAccept !== false,
    updatedAt:
      typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt
        ? data.clientUpdatedAt
        : null,
  };
}

function buildStudentMutationPayload(
  m: StudentMutationRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(m.id, 128),
    kind: 'MUTATION_RECORD',
    mutationType: m.mutationType === 'KELUAR' ? 'KELUAR' : 'MASUK',
    studentId: cut(m.studentId, 128),
    studentName: cut(m.studentName, 200) || 'Siswa',
    nisn: cut(m.nisn, 40),
    nipd: cut(m.nipd, 40),
    birthPlace: cut(m.birthPlace, 120),
    birthDate: cut(m.birthDate, 40),
    gender: cut(m.gender, 20),
    originSchool: cut(m.originSchool, 200),
    destinationSchool: cut(m.destinationSchool, 200),
    mutationDate: cut(m.mutationDate, 20),
    academicYear: cut(m.academicYear, 40),
    targetClass: cut(m.targetClass, 80),
    letterId: cut(m.letterId, 128),
    letterNumber: cut(m.letterNumber, 120),
    reasonOrNote: cut(m.reasonOrNote, 500),
    createdByName: cut(m.createdByName, 120) || 'Operator',
    clientCreatedAt: cut(m.createdAt, 64),
    clientUpdatedAt: cut(m.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudStudentMutationDoc(data: DocumentData): StudentMutationRecord {
  return {
    id: String(data.id ?? ''),
    mutationType: data.mutationType === 'KELUAR' ? 'KELUAR' : 'MASUK',
    studentId:
      typeof data.studentId === 'string' && data.studentId.trim()
        ? data.studentId.trim()
        : null,
    studentName: String(data.studentName ?? ''),
    nisn: String(data.nisn ?? ''),
    nipd: String(data.nipd ?? ''),
    birthPlace: String(data.birthPlace ?? ''),
    birthDate: String(data.birthDate ?? ''),
    gender: String(data.gender ?? ''),
    originSchool: String(data.originSchool ?? ''),
    destinationSchool: String(data.destinationSchool ?? ''),
    mutationDate: String(data.mutationDate ?? ''),
    academicYear: String(data.academicYear ?? ''),
    targetClass: String(data.targetClass ?? ''),
    letterId:
      typeof data.letterId === 'string' && data.letterId.trim()
        ? data.letterId.trim()
        : null,
    letterNumber: String(data.letterNumber ?? ''),
    reasonOrNote: String(data.reasonOrNote ?? ''),
    createdByName: String(data.createdByName ?? 'Operator'),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeAnnCategory(val: unknown): AnnouncementCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'AKADEMIK' ||
    s === 'KESISWAAN' ||
    s === 'KEGIATAN' ||
    s === 'DINAS' ||
    s === 'RAPAT' ||
    s === 'LAINNYA'
  ) {
    return s;
  }
  return 'UMUM';
}

function sanitizeAnnPriority(val: unknown): AnnouncementPriority {
  return String(val ?? '').trim().toUpperCase() === 'PENTING'
    ? 'PENTING'
    : 'NORMAL';
}

function buildAnnouncementPayload(
  a: AnnouncementRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(a.id, 128),
    title: cut(a.title, 200) || 'Pengumuman',
    content: cut(a.content, 4000),
    category: sanitizeAnnCategory(a.category),
    priority: sanitizeAnnPriority(a.priority),
    createdDate: cut(a.createdDate, 20),
    startDate: cut(a.startDate, 20),
    endDate: cut(a.endDate, 20),
    attachment: a.attachment
      ? {
          fileId: cut(a.attachment.fileId, 128),
          fileName: cut(a.attachment.fileName, 200),
          originalName: cut(a.attachment.originalName, 200),
          mimeType: cut(a.attachment.mimeType, 80),
          size: Math.round(clampKgbNum(a.attachment.size, 0, 10_485_760, 0)),
          uploadedAt: cut(a.attachment.uploadedAt, 64),
        }
      : null,
    createdByName: cut(a.createdByName, 120) || 'Operator',
    clientCreatedAt: cut(a.createdAt, 64),
    clientUpdatedAt: cut(a.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudAnnouncementDoc(data: DocumentData): AnnouncementRecord {
  const attRaw =
    data.attachment && typeof data.attachment === 'object'
      ? (data.attachment as Record<string, unknown>)
      : null;
  const attachment: AnnouncementAttachmentMeta | null =
    attRaw && attRaw.fileId
      ? {
          fileId: String(attRaw.fileId ?? ''),
          fileName: String(attRaw.fileName ?? ''),
          originalName: String(attRaw.originalName ?? ''),
          mimeType: String(attRaw.mimeType ?? 'application/octet-stream'),
          size: Math.round(clampKgbNum(attRaw.size, 0, 10_485_760, 0)),
          uploadedAt: String(attRaw.uploadedAt ?? ''),
        }
      : null;

  return {
    id: String(data.id ?? ''),
    title: String(data.title ?? ''),
    content: String(data.content ?? ''),
    category: sanitizeAnnCategory(data.category),
    priority: sanitizeAnnPriority(data.priority),
    createdDate: String(data.createdDate ?? ''),
    startDate: String(data.startDate ?? ''),
    endDate: String(data.endDate ?? ''),
    attachment,
    createdByName: String(data.createdByName ?? 'Operator'),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function buildAnnouncementFileChunkPayloads(
  file: AnnouncementFileSyncPayload,
  ownerUid: string,
  existingMap: Map<string, DocumentData>
): Array<{ chunkDocId: string; data: Record<string, unknown> }> {
  const dataUrl = String(file.dataUrl || '');
  if (!dataUrl || !file.fileId) return [];

  const slices: string[] = [];
  for (let i = 0; i < dataUrl.length; i += KGB_FILE_CHUNK_LENGTH) {
    slices.push(dataUrl.slice(i, i + KGB_FILE_CHUNK_LENGTH));
  }
  if (slices.length === 0 || slices.length > 32) return [];

  const allowedMime = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
  ].includes(file.mimeType)
    ? file.mimeType
    : 'application/pdf';

  return slices.map((chunkStr, idx) => {
    const chunkDocId = `${cut(file.fileId, 110)}_p${idx}`;
    const prev = existingMap.get(chunkDocId);
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : ownerUid;
    return {
      chunkDocId,
      data: {
        ownerUid: effectiveOwner,
        id: chunkDocId,
        fileId: cut(file.fileId, 128),
        announcementId: cut(file.announcementId, 128),
        chunkIndex: idx,
        totalChunks: slices.length,
        fileName: cut(file.fileName, 200) || 'lampiran-pengumuman',
        originalName: cut(file.originalName, 200),
        mimeType: allowedMime,
        size: Math.round(clampKgbNum(file.size, 0, 10_485_760, 0)),
        dataUrlChunk: chunkStr,
        clientUpdatedAt: cut(file.updatedAt, 64),
        createdAt: prev?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    };
  });
}

function reassembleAnnouncementFileChunks(
  chunksMap: Map<string, DocumentData>
): AnnouncementFileSyncPayload[] {
  const byFile = new Map<string, DocumentData[]>();
  chunksMap.forEach((val) => {
    const fileId = String(val.fileId ?? '').trim();
    if (!fileId) return;
    const list = byFile.get(fileId) || [];
    list.push(val);
    byFile.set(fileId, list);
  });

  const result: AnnouncementFileSyncPayload[] = [];
  for (const [fileId, chunks] of byFile.entries()) {
    const sorted = chunks
      .slice()
      .sort((a, b) => Number(a.chunkIndex ?? 0) - Number(b.chunkIndex ?? 0));
    const totalChunks = Number(sorted[0]?.totalChunks ?? 0);
    if (!totalChunks || sorted.length !== totalChunks) continue;
    let validSequence = true;
    for (let i = 0; i < sorted.length; i++) {
      if (Number(sorted[i]?.chunkIndex ?? -1) !== i) {
        validSequence = false;
        break;
      }
    }
    if (!validSequence) continue;

    const dataUrl = sorted.map((c) => String(c.dataUrlChunk ?? '')).join('');
    if (!dataUrl.startsWith('data:')) continue;
    result.push({
      fileId,
      announcementId: String(sorted[0]?.announcementId ?? ''),
      fileName: String(sorted[0]?.fileName ?? 'lampiran-pengumuman'),
      originalName: String(
        sorted[0]?.originalName ?? sorted[0]?.fileName ?? 'lampiran-pengumuman'
      ),
      mimeType: String(sorted[0]?.mimeType ?? 'application/pdf'),
      size: Number(sorted[0]?.size ?? 0),
      dataUrl,
      updatedAt: String(sorted[0]?.clientUpdatedAt ?? ''),
    });
  }
  return result;
}

function sanitizeWorkLinkCategory(val: unknown): WorkLinkCategory {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'DAPODIK' ||
    s === 'VERVAL' ||
    s === 'DINAS' ||
    s === 'KEPEGAWAIAN' ||
    s === 'LAINNYA'
  ) {
    return s;
  }
  return 'LAINNYA';
}

function buildWorkLinkPayload(
  w: WorkLinkRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const safeUrl = normalizeSafeExternalUrl(w.url) || 'https://example.com';
  return {
    ownerUid,
    id: cut(w.id, 128),
    title: cut(w.title, 160) || 'Link Terkait',
    url: cut(safeUrl, 500),
    category: sanitizeWorkLinkCategory(w.category),
    notes: cut(w.notes, 400),
    createdByName: cut(w.createdByName, 120) || 'Operator',
    clientCreatedAt: cut(w.createdAt, 64),
    clientUpdatedAt: cut(w.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudWorkLinkDoc(data: DocumentData): WorkLinkRecord | null {
  const safeUrl = normalizeSafeExternalUrl(data.url);
  const id = String(data.id ?? '').trim();
  const title = String(data.title ?? '').trim();
  if (!id || !title || !safeUrl) return null;
  return {
    id,
    title,
    url: safeUrl,
    category: sanitizeWorkLinkCategory(data.category),
    notes: String(data.notes ?? ''),
    createdByName: String(data.createdByName ?? 'Operator'),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeNipdLedgerEntryType(val: unknown): NipdLedgerEntry['entryType'] {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'SISWA_BARU' ||
    s === 'SISWA_PINDAHAN' ||
    s === 'IMPORT' ||
    s === 'REPAIR'
  ) {
    return s;
  }
  return 'EXISTING';
}

function sanitizeNipdAuditAction(val: unknown): NipdAuditAction {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'GENERATE_NEW' ||
    s === 'GENERATE_TRANSFER' ||
    s === 'REUSE_TRANSFER' ||
    s === 'BATCH_GENERATE' ||
    s === 'REPAIR_NISN'
  ) {
    return s;
  }
  return 'REPAIR_NIPD';
}

function buildNipdLedgerPayload(
  l: NipdLedgerEntry,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(l.id, 128),
    kind: 'LEDGER',
    nipd: cut(l.nipd, 40),
    yearCode: cut(l.yearCode, 8),
    classCode: cut(l.classCode, 8),
    sequenceNumber: Math.max(0, Math.min(9999, Number(l.sequenceNumber) || 0)),
    comboKey: cut(l.comboKey, 20),
    studentId: cut(l.studentId, 128),
    studentName: cut(l.studentName, 200),
    nisn: cut(l.nisn, 40),
    entryType: sanitizeNipdLedgerEntryType(l.entryType),
    originSchool: cut(l.originSchool, 200),
    academicYear: cut(l.academicYear, 40),
    targetClass: cut(l.targetClass, 80),
    previousNipd: '',
    auditAction: '',
    reason: '',
    actorName: cut(l.issuedBy, 150) || 'Operator',
    active: l.active !== false,
    lastValidatedAt: '',
    clientCreatedAt: cut(l.issuedAt, 64),
    clientUpdatedAt: cut(l.issuedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildNipdAuditPayload(
  a: NipdAuditEntry,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(a.id, 128),
    kind: 'AUDIT',
    nipd: cut(a.newNipd, 40),
    yearCode: '',
    classCode: '',
    sequenceNumber: 0,
    comboKey: '',
    studentId: cut(a.studentId, 128),
    studentName: cut(a.studentName, 200),
    nisn: cut(a.nisn, 40),
    entryType: '',
    originSchool: '',
    academicYear: '',
    targetClass: '',
    previousNipd: cut(a.previousNipd, 40),
    auditAction: sanitizeNipdAuditAction(a.action),
    reason: cut(a.reason, 400),
    actorName: cut(a.approvedBy, 150) || 'Operator',
    active: true,
    lastValidatedAt: '',
    clientCreatedAt: cut(a.createdAt, 64),
    clientUpdatedAt: cut(a.createdAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildNipdMetaPayload(
  lastValidatedAt: string,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: NIPD_META_DOC_ID,
    kind: 'META',
    nipd: '',
    yearCode: '',
    classCode: '',
    sequenceNumber: 0,
    comboKey: '',
    studentId: '',
    studentName: '',
    nisn: '',
    entryType: '',
    originSchool: '',
    academicYear: '',
    targetClass: '',
    previousNipd: '',
    auditAction: '',
    reason: '',
    actorName: 'Sistem',
    active: true,
    lastValidatedAt: cut(lastValidatedAt, 64),
    clientCreatedAt: cut(lastValidatedAt, 64),
    clientUpdatedAt: cut(lastValidatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudNipdLedgerDoc(data: DocumentData): NipdLedgerEntry | null {
  const id = String(data.id ?? '').trim();
  const nipd = String(data.nipd ?? '').trim();
  if (!id || !nipd) return null;
  return {
    id,
    nipd,
    yearCode: String(data.yearCode ?? ''),
    classCode: String(data.classCode ?? ''),
    sequenceNumber: Math.max(0, Math.min(9999, Number(data.sequenceNumber) || 0)),
    comboKey: String(data.comboKey ?? ''),
    studentId:
      typeof data.studentId === 'string' && data.studentId.trim()
        ? data.studentId.trim()
        : null,
    studentName: String(data.studentName ?? ''),
    nisn: String(data.nisn ?? ''),
    entryType: sanitizeNipdLedgerEntryType(data.entryType),
    originSchool: String(data.originSchool ?? ''),
    academicYear: String(data.academicYear ?? ''),
    targetClass: String(data.targetClass ?? ''),
    issuedBy: String(data.actorName ?? 'Operator'),
    issuedAt: String(data.clientCreatedAt ?? ''),
    active: data.active !== false,
  };
}

function fromCloudNipdAuditDoc(data: DocumentData): NipdAuditEntry | null {
  const id = String(data.id ?? '').trim();
  if (!id) return null;
  return {
    id,
    studentId: String(data.studentId ?? ''),
    studentName: String(data.studentName ?? ''),
    nisn: String(data.nisn ?? ''),
    previousNipd: String(data.previousNipd ?? ''),
    newNipd: String(data.nipd ?? ''),
    action: sanitizeNipdAuditAction(data.auditAction),
    reason: String(data.reason ?? ''),
    approvedBy: String(data.actorName ?? 'Operator'),
    createdAt: String(data.clientCreatedAt ?? ''),
  };
}

function sanitizeProposalType(val: unknown): ProposalTypeId {
  const s = String(val ?? '').trim().toUpperCase();
  if (
    s === 'KEGIATAN_SEKOLAH' ||
    s === 'BANTUAN_DANA_SARPRAS' ||
    s === 'PERINGATAN_HARI_BESAR' ||
    s === 'PENGADAAN_BARANG' ||
    s === 'KEGIATAN_SISWA' ||
    s === 'PELATIHAN_GURU' ||
    s === 'LAINNYA'
  ) {
    return s;
  }
  return 'KEGIATAN_SEKOLAH';
}

function sanitizeProposalStatus(val: unknown): ProposalStatusId {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'FINAL' || s === 'SIAP_CETAK' || s === 'DIAJUKAN') {
    return s;
  }
  return 'DRAFT';
}

function sanitizeCloudProposalDocument(raw: unknown): ProposalDocumentData {
  const base = createEmptyProposalDraft().documentData;
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProposalDocumentData>;
  return {
    supplementalIdentity: {
      ...base.supplementalIdentity,
      ...(d.supplementalIdentity || {}),
    },
    cover: {
      ...base.cover,
      ...(d.cover || {}),
    },
    showIdentitySection: d.showIdentitySection !== false,
    sections: Array.isArray(d.sections) ? d.sections.slice(0, 40) : [],
    approval: {
      ...base.approval,
      ...(d.approval || {}),
    },
    styleConfig: {
      ...base.styleConfig,
      ...(d.styleConfig || {}),
    },
    aiWarnings: Array.isArray(d.aiWarnings) ? d.aiWarnings.slice(0, 20) : [],
  };
}

function buildProposalPayload(
  p: ProposalRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  let promptJson = JSON.stringify(p.promptInput || {});
  if (promptJson.length > 16000) {
    promptJson = JSON.stringify({
      proposalType: sanitizeProposalType(p.proposalType),
      title: cut(p.promptInput?.title || p.title, 240),
      purpose: cut(p.promptInput?.purpose, 1500),
      background: cut(p.promptInput?.background, 3000),
      recipient: cut(p.promptInput?.recipient || p.recipient, 240),
      budgetAmount: cut(p.promptInput?.budgetAmount, 80),
      additionalNotes: cut(p.promptInput?.additionalNotes, 1500),
    }).slice(0, 16000);
  }

  let documentJson = JSON.stringify(p.documentData || {});
  if (documentJson.length > 450000) {
    const trimmed = sanitizeCloudProposalDocument(p.documentData);
    trimmed.sections = trimmed.sections.slice(0, 20).map((sec) => ({
      ...sec,
      paragraphs: (sec.paragraphs || []).slice(0, 15).map((para) => cut(para, 3000)),
    }));
    documentJson = JSON.stringify(trimmed).slice(0, 450000);
  }

  const budgetVal = Number(p.targetBudget);
  const safeBudget = Number.isFinite(budgetVal)
    ? Math.max(0, Math.min(100_000_000_000, Math.round(budgetVal)))
    : 0;

  return {
    ownerUid,
    id: cut(p.id, 128),
    proposalNumber: cut(p.proposalNumber, 120),
    title: cut(p.title, 240) || 'Proposal Sekolah',
    proposalType: sanitizeProposalType(p.proposalType),
    status: sanitizeProposalStatus(p.status),
    createdDate: cut(p.createdDate, 30),
    recipient: cut(p.recipient, 240),
    targetBudget: safeBudget,
    createdByName: cut(p.createdByName, 120) || 'Operator',
    promptJson,
    documentJson,
    clientCreatedAt: cut(p.createdAt, 64),
    clientUpdatedAt: cut(p.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudProposalDoc(data: DocumentData): ProposalRecord | null {
  const id = String(data.id ?? '').trim();
  const title = String(data.title ?? '').trim();
  if (!id || !title) return null;

  let parsedPrompt: Record<string, unknown> = {};
  try {
    const raw = JSON.parse(String(data.promptJson ?? '{}'));
    if (raw && typeof raw === 'object') parsedPrompt = raw as Record<string, unknown>;
  } catch {
    parsedPrompt = {};
  }

  let parsedDoc: unknown = {};
  try {
    parsedDoc = JSON.parse(String(data.documentJson ?? '{}'));
  } catch {
    parsedDoc = {};
  }

  const proposalType = sanitizeProposalType(data.proposalType);
  const recipient = String(data.recipient ?? '');
  return {
    id,
    proposalNumber: String(data.proposalNumber ?? ''),
    title,
    proposalType,
    status: sanitizeProposalStatus(data.status),
    createdDate: String(data.createdDate ?? ''),
    recipient,
    targetBudget: Math.max(0, Math.round(Number(data.targetBudget ?? 0) || 0)),
    createdByName: String(data.createdByName ?? 'Operator'),
    promptInput: {
      proposalType,
      title: String(parsedPrompt.title ?? title),
      purpose: String(parsedPrompt.purpose ?? ''),
      background: String(parsedPrompt.background ?? ''),
      recipient: String(parsedPrompt.recipient ?? recipient),
      budgetAmount: String(parsedPrompt.budgetAmount ?? ''),
      additionalNotes: String(parsedPrompt.additionalNotes ?? ''),
    },
    documentData: sanitizeCloudProposalDocument(parsedDoc),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function sanitizeCloudNotulenPaperSize(val: unknown): NotulenPaperSize {
  return val === 'F4' ? 'F4' : 'A4';
}

function sanitizeCloudNotulenParticipants(raw: unknown): NotulenParticipant[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: NotulenParticipant[] = [];
  for (const item of raw.slice(0, 150)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<NotulenParticipant>;
    const name = cut(String(obj.name ?? '').trim(), 160);
    if (!name) continue;
    const teacherId = cut(String(obj.teacherId ?? '').trim(), 128);
    const dedupKey = teacherId ? `T:${teacherId}` : `M:${name.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push({
      id: cut(String(obj.id ?? '').trim(), 128) || `${Date.now()}-${out.length}`,
      teacherId,
      name,
      role: cut(String(obj.role ?? '').trim(), 120),
      nip: cut(String(obj.nip ?? '').trim(), 60),
      source: obj.source === 'GURU' || Boolean(teacherId) ? 'GURU' : 'MANUAL',
    });
  }
  return out;
}

function buildNotulenPayload(
  n: NotulenRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  const cleanParticipants = sanitizeCloudNotulenParticipants(n.participants);
  let participantsJson = JSON.stringify(cleanParticipants);
  if (participantsJson.length > 30000) {
    const trimmed = [...cleanParticipants];
    while (trimmed.length > 0 && JSON.stringify(trimmed).length > 30000) {
      trimmed.pop();
    }
    participantsJson = JSON.stringify(trimmed);
  }

  return {
    ownerUid,
    id: cut(n.id, 128),
    notulenNumber: cut(n.notulenNumber, 120) || '-',
    meetingDate: cut(n.meetingDate, 30),
    meetingDay: cut(n.meetingDay, 40),
    meetingTime: cut(n.meetingTime, 80),
    location: cut(n.location, 240),
    leaderTeacherId: cut(n.leaderTeacherId, 128),
    leaderName: cut(n.leaderName, 160),
    leaderNip: cut(n.leaderNip, 60),
    leaderRole: cut(n.leaderRole, 120),
    notulisTeacherId: cut(n.notulisTeacherId, 128),
    notulisName: cut(n.notulisName, 160),
    notulisNip: cut(n.notulisNip, 60),
    notulisRole: cut(n.notulisRole, 120),
    participantsJson,
    title: cut(n.title, 240) || 'Notulen Rapat',
    discussion: cut(n.discussion, 30000),
    decisions: cut(n.decisions, 12000),
    followUp: cut(n.followUp, 12000),
    notes: cut(n.notes, 6000),
    paperSize: sanitizeCloudNotulenPaperSize(n.paperSize),
    showKop: n.showKop !== false,
    showSignatureAssets: Boolean(n.showSignatureAssets),
    createdByName: cut(n.createdByName, 120) || 'Operator',
    clientCreatedAt: cut(n.createdAt, 64),
    clientUpdatedAt: cut(n.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudNotulenDoc(data: DocumentData): NotulenRecord | null {
  const id = String(data.id ?? '').trim();
  const title = String(data.title ?? '').trim();
  if (!id || !title) return null;

  let parsedParticipants: unknown = [];
  try {
    parsedParticipants = JSON.parse(String(data.participantsJson ?? '[]'));
  } catch {
    parsedParticipants = [];
  }

  return {
    id,
    notulenNumber: String(data.notulenNumber ?? ''),
    meetingDate: String(data.meetingDate ?? ''),
    meetingDay: String(data.meetingDay ?? ''),
    meetingTime: String(data.meetingTime ?? ''),
    location: String(data.location ?? ''),
    leaderTeacherId: String(data.leaderTeacherId ?? ''),
    leaderName: String(data.leaderName ?? ''),
    leaderNip: String(data.leaderNip ?? ''),
    leaderRole: String(data.leaderRole ?? ''),
    notulisTeacherId: String(data.notulisTeacherId ?? ''),
    notulisName: String(data.notulisName ?? ''),
    notulisNip: String(data.notulisNip ?? ''),
    notulisRole: String(data.notulisRole ?? ''),
    participants: sanitizeCloudNotulenParticipants(parsedParticipants),
    title,
    discussion: String(data.discussion ?? ''),
    decisions: String(data.decisions ?? ''),
    followUp: String(data.followUp ?? ''),
    notes: String(data.notes ?? ''),
    paperSize: sanitizeCloudNotulenPaperSize(data.paperSize),
    showKop: data.showKop !== false,
    showSignatureAssets: Boolean(data.showSignatureAssets),
    createdByName: String(data.createdByName ?? 'Operator'),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

const VALID_CLOUD_APP_MENUS = new Set<string>(ALL_MENU_IDS);
const VALID_CLOUD_STAFF_ROLES: StaffRole[] = [
  'OPERATOR',
  'ADMIN_SISTEM',
  'KEPALA_SEKOLAH',
  'TATA_USAHA',
  'GURU',
];

function buildCloudAcademicEntryPayload(
  kind:
    | 'TEACHING_ASSIGNMENT'
    | 'LEARNING_MATERIAL'
    | 'LESSON_SCHEDULE'
    | 'RAPOR_ENTRY'
    | 'TEACHING_JOURNAL'
    | 'DAILY_GRADEBOOK'
    | 'QUESTION_BANK'
    | 'TEACHER_PORTFOLIO',
  item: { id: string; academicYear: string; semester?: string; updatedAt: string; createdAt?: string },
  title: string,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  let payloadJson = JSON.stringify(item);
  if (payloadJson.length > 90000) {
    payloadJson = payloadJson.slice(0, 90000);
  }
  return {
    ownerUid,
    id: cut(item.id, 128),
    kind,
    academicYear: cut(item.academicYear, 40) || '2026/2027',
    semester: item.semester === 'Genap' ? 'Genap' : 'Ganjil',
    title: cut(title, 200) || kind,
    payloadJson,
    clientCreatedAt: cut(item.createdAt || item.updatedAt, 64),
    clientUpdatedAt: cut(item.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function parseCloudJsonRecord<T>(raw: unknown): T | null {
  try {
    const parsed = JSON.parse(String(raw ?? ''));
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

function buildCloudStudentAffairPayload(
  kind: 'PPDB' | 'ACHIEVEMENT' | 'ALUMNI',
  item: { id: string; createdAt?: string; updatedAt: string },
  academicYear: string,
  status: string,
  title: string,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  let payloadJson = JSON.stringify(item);
  if (payloadJson.length > 90000) {
    payloadJson = payloadJson.slice(0, 90000);
  }
  return {
    ownerUid,
    id: cut(item.id, 128),
    kind,
    academicYear: cut(academicYear, 40),
    status: cut(status, 60),
    title: cut(title, 200) || kind,
    payloadJson,
    clientCreatedAt: cut(item.createdAt || item.updatedAt, 64),
    clientUpdatedAt: cut(item.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeClientCloudCalendarCategory(val: unknown): EduCalendarCategory {
  if (
    val === 'HARI_EFEKTIF' ||
    val === 'LIBUR_NASIONAL' ||
    val === 'LIBUR_SEMESTER' ||
    val === 'UJIAN_PENILAIAN' ||
    val === 'KEGIATAN_SEKOLAH' ||
    val === 'RAPAT_DINAS'
  ) {
    return val;
  }
  return 'KEGIATAN_SEKOLAH';
}

function buildCloudEduCalendarPayload(
  ev: EduCalendarEventRecord,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(ev.id, 128),
    academicYear: cut(ev.academicYear, 40) || '2026/2027',
    semester: ev.semester === 'Ganjil' || ev.semester === 'Genap' ? ev.semester : 'Semua',
    title: cut(ev.title, 200) || 'Agenda Kalender',
    startDate: cut(ev.startDate, 20),
    endDate: cut(ev.endDate || ev.startDate, 20),
    category: sanitizeClientCloudCalendarCategory(ev.category),
    syncToAgenda: Boolean(ev.syncToAgenda),
    linkedAgendaId: cut(ev.linkedAgendaId, 128),
    description: cut(ev.description, 1000),
    clientCreatedAt: cut(ev.createdAt, 64),
    clientUpdatedAt: cut(ev.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudEduCalendarDoc(data: DocumentData): EduCalendarEventRecord | null {
  const id = String(data.id ?? '').trim();
  const title = String(data.title ?? '').trim();
  const startDate = String(data.startDate ?? '').trim();
  if (!id || !title || !startDate) return null;
  return {
    id,
    academicYear: String(data.academicYear ?? '2026/2027'),
    semester: data.semester === 'Ganjil' || data.semester === 'Genap' ? data.semester : 'Semua',
    title,
    startDate,
    endDate: String(data.endDate ?? startDate) || startDate,
    category: sanitizeClientCloudCalendarCategory(data.category),
    syncToAgenda: Boolean(data.syncToAgenda),
    linkedAgendaId:
      typeof data.linkedAgendaId === 'string' && data.linkedAgendaId.trim()
        ? data.linkedAgendaId.trim()
        : null,
    description: String(data.description ?? ''),
    createdAt: String(data.clientCreatedAt ?? ''),
    updatedAt: String(data.clientUpdatedAt ?? ''),
  };
}

function buildCloudRolePermissionPayload(
  profile: RolePermissionProfile,
  meta: { updatedAt: string; updatedBy: string },
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: profile.role,
    role: profile.role,
    label: cut(profile.label, 80),
    description: cut(profile.description, 240),
    allowedMenus: (Array.isArray(profile.allowedMenus) ? profile.allowedMenus : []).filter((m) =>
      VALID_CLOUD_APP_MENUS.has(m)
    ),
    canManageSettings: Boolean(profile.canManageSettings),
    canManageAccounts: Boolean(profile.canManageAccounts),
    canManagePermissions: Boolean(profile.canManagePermissions),
    canEditAcademic: Boolean(profile.canEditAcademic),
    canEditStudents: Boolean(profile.canEditStudents),
    canEditOffice: Boolean(profile.canEditOffice),
    canApproveDocuments: Boolean(profile.canApproveDocuments),
    updatedBy: cut(meta.updatedBy, 120),
    clientUpdatedAt: cut(meta.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function fromCloudRolePermissionDoc(
  data: DocumentData
): { profile: RolePermissionProfile; updatedAt: string; updatedBy: string } | null {
  const role = String(data.role ?? data.id ?? '').trim() as StaffRole;
  if (!VALID_CLOUD_STAFF_ROLES.includes(role)) return null;
  const def = DEFAULT_ROLE_PERMISSION_PROFILES[role];
  const allowedMenus = Array.isArray(data.allowedMenus)
    ? Array.from(
        new Set(
          data.allowedMenus
            .map((m) => String(m ?? '').trim())
            .filter((m): m is AppMenuId => VALID_CLOUD_APP_MENUS.has(m))
        )
      )
    : [...def.allowedMenus];
  return {
    profile: {
      role,
      label: String(data.label ?? '').trim() || def.label,
      description: String(data.description ?? '').trim() || def.description,
      allowedMenus,
      canManageSettings: Boolean(data.canManageSettings ?? def.canManageSettings),
      canManageAccounts: Boolean(data.canManageAccounts ?? def.canManageAccounts),
      canManagePermissions: Boolean(data.canManagePermissions ?? def.canManagePermissions),
      canEditAcademic: Boolean(data.canEditAcademic ?? def.canEditAcademic),
      canEditStudents: Boolean(data.canEditStudents ?? def.canEditStudents),
      canEditOffice: Boolean(data.canEditOffice ?? def.canEditOffice),
      canApproveDocuments: Boolean(data.canApproveDocuments ?? def.canApproveDocuments),
    },
    updatedAt: String(data.clientUpdatedAt ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
  };
}

function buildCloudOfficialEduInfoDocPayload(
  kind: 'INFO_ITEM' | 'REFRESH_RUN' | 'SCHEDULER_CONFIG',
  docId: string,
  meta: { category: string; status: string; title: string; createdAt?: string; updatedAt?: string },
  payload: unknown,
  ownerUid: string,
  existingCreatedAt: unknown
) {
  return {
    ownerUid,
    id: cut(docId, 128),
    kind,
    category: cut(meta.category, 40),
    status: cut(meta.status, 40),
    title: cut(meta.title, 280) || 'Informasi Pendidikan Resmi',
    payloadJson: JSON.stringify(payload).slice(0, 89_000),
    clientCreatedAt: cut(meta.createdAt, 64),
    clientUpdatedAt: cut(meta.updatedAt, 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function ensureSchoolDocExists(
  settings?: SchoolSettings
): Promise<{ ownerUid: string }> {
  const uid = getAuthenticatedCloudUid();
  if (!uid) {
    throw new Error('Akun Google belum terhubung untuk sinkronisasi database online.');
  }

  const schoolRef = doc(db, 'schools', SCHOOL_ID);
  let snap;
  try {
    snap = await getDoc(schoolRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, SCHOOL_DOC_PATH);
  }

  if (snap.exists()) {
    const data = snap.data();
    const ownerUid = String(data.ownerUid || uid);
    if (settings) {
      const payload = buildSchoolPayload(settings, ownerUid, data.createdAt);
      try {
        await setDoc(schoolRef, payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, SCHOOL_DOC_PATH);
      }
    }
    return { ownerUid };
  }

  const empty: SchoolSettings = settings || {
    identity: { schoolName: '', city: '', department: '', address: '', academicYear: '' },
    principal: { name: '', position: '', nip: '' },
    operator: { name: '', position: '', nip: '' },
    files: { logo: null, logoPemda: null, kop: null, ttd: null, stempel: null },
    updatedAt: null,
  };
  const payload = buildSchoolPayload(empty, uid, null);
  try {
    await setDoc(schoolRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SCHOOL_DOC_PATH);
  }
  return { ownerUid: uid };
}

async function fetchExistingMap(
  colPath: string,
  colSegments: [string, string, string]
): Promise<Map<string, DocumentData>> {
  try {
    const snap = await getDocs(collection(db, ...colSegments));
    const map = new Map<string, DocumentData>();
    snap.forEach((d) => map.set(d.id, d.data()));
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function syncSnapshotToCloud(
  snapshot: ServerSyncSnapshot
): Promise<{
  accounts: number;
  students: number;
  teachers: number;
  letters: number;
  sppds: number;
  attendance: number;
  agendas: number;
  notifications: number;
  kgb: number;
  dinasReports: number;
  finance: number;
  sarpras: number;
  schoolOps: number;
  studentMutations: number;
  announcements: number;
  workLinks: number;
  nipdHistory: number;
  proposals: number;
  notulen: number;
  extracurriculars?: number;
  academicData?: number;
  studentAffairs?: number;
  eduCalendar?: number;
  rolePermissions?: number;
  officialEduInfo?: number;
  assets: number;
}> {
  const uid = getAuthenticatedCloudUid();
  if (!uid) {
    return {
      accounts: 0,
      students: 0,
      teachers: 0,
      letters: 0,
      sppds: 0,
      attendance: 0,
      agendas: 0,
      notifications: 0,
      kgb: 0,
      dinasReports: 0,
      finance: 0,
      sarpras: 0,
      schoolOps: 0,
      studentMutations: 0,
      announcements: 0,
      workLinks: 0,
      nipdHistory: 0,
      proposals: 0,
      notulen: 0,
      extracurriculars: 0,
      academicData: 0,
      studentAffairs: 0,
      eduCalendar: 0,
      rolePermissions: 0,
      officialEduInfo: 0,
      assets: 0,
    };
  }

  await ensureSchoolDocExists(snapshot.settings);

  const [
    existingAssets,
    existingAccounts,
    existingStudents,
    existingTeachers,
    existingLetters,
    existingSppds,
    existingAttendance,
    existingAgendas,
    existingNotifications,
    existingKgb,
    existingKgbFiles,
    existingDinasReports,
    existingFinance,
    existingInventory,
    existingBooks,
    existingLoans,
    existingSchoolOps,
    existingSchoolDocChunks,
    existingStudentMutations,
    existingAnnouncements,
    existingAnnouncementFiles,
    existingWorkLinks,
    existingNipdHistory,
    existingProposals,
    existingNotulen,
    existingExtracurriculars,
    existingAcademicData,
    existingStudentAffairs,
    existingEduCalendar,
    existingRolePermissions,
    existingOfficialEduInfo,
  ] = await Promise.all([
    fetchExistingMap(ASSETS_COL_PATH, ['schools', SCHOOL_ID, 'assets']),
    fetchExistingMap(ACCOUNTS_COL_PATH, ['schools', SCHOOL_ID, 'accounts']),
    fetchExistingMap(STUDENTS_COL_PATH, ['schools', SCHOOL_ID, 'students']),
    fetchExistingMap(TEACHERS_COL_PATH, ['schools', SCHOOL_ID, 'teachers']),
    fetchExistingMap(LETTERS_COL_PATH, ['schools', SCHOOL_ID, 'letters']),
    fetchExistingMap(SPPDS_COL_PATH, ['schools', SCHOOL_ID, 'sppds']),
    fetchExistingMap(ATTENDANCE_COL_PATH, ['schools', SCHOOL_ID, 'attendance']),
    fetchExistingMap(AGENDAS_COL_PATH, ['schools', SCHOOL_ID, 'agendas']),
    fetchExistingMap(NOTIFICATIONS_COL_PATH, ['schools', SCHOOL_ID, 'notifications']),
    fetchExistingMap(KGB_COL_PATH, ['schools', SCHOOL_ID, 'kgb']),
    fetchExistingMap(KGB_FILES_COL_PATH, ['schools', SCHOOL_ID, 'kgbFiles']),
    fetchExistingMap(DINAS_REPORTS_COL_PATH, ['schools', SCHOOL_ID, 'dinasReports']),
    fetchExistingMap(FINANCE_COL_PATH, ['schools', SCHOOL_ID, 'financeEntries']),
    fetchExistingMap(INVENTORY_COL_PATH, ['schools', SCHOOL_ID, 'inventoryItems']),
    fetchExistingMap(BOOKS_COL_PATH, ['schools', SCHOOL_ID, 'libraryBooks']),
    fetchExistingMap(LOANS_COL_PATH, ['schools', SCHOOL_ID, 'libraryLoans']),
    fetchExistingMap(SCHOOL_OPS_COL_PATH, ['schools', SCHOOL_ID, 'schoolOps']),
    fetchExistingMap(SCHOOL_DOC_CHUNKS_COL_PATH, ['schools', SCHOOL_ID, 'schoolDocChunks']),
    fetchExistingMap(STUDENT_MUTATIONS_COL_PATH, ['schools', SCHOOL_ID, 'studentMutations']),
    fetchExistingMap(ANNOUNCEMENTS_COL_PATH, ['schools', SCHOOL_ID, 'announcements']),
    fetchExistingMap(ANNOUNCEMENT_FILES_COL_PATH, ['schools', SCHOOL_ID, 'announcementFiles']),
    fetchExistingMap(WORK_LINKS_COL_PATH, ['schools', SCHOOL_ID, 'workLinks']),
    fetchExistingMap(NIPD_HISTORY_COL_PATH, ['schools', SCHOOL_ID, 'nipdHistory']),
    fetchExistingMap(PROPOSALS_COL_PATH, ['schools', SCHOOL_ID, 'proposals']),
    fetchExistingMap(NOTULEN_COL_PATH, ['schools', SCHOOL_ID, 'notulen']),
    fetchExistingMap(EXTRACURRICULARS_COL_PATH, ['schools', SCHOOL_ID, 'extracurriculars']),
    fetchExistingMap(ACADEMIC_DATA_COL_PATH, ['schools', SCHOOL_ID, 'academicData']),
    fetchExistingMap(STUDENT_AFFAIRS_COL_PATH, ['schools', SCHOOL_ID, 'studentAffairs']),
    fetchExistingMap(EDU_CALENDAR_COL_PATH, ['schools', SCHOOL_ID, 'eduCalendar']),
    fetchExistingMap(ROLE_PERMISSIONS_COL_PATH, ['schools', SCHOOL_ID, 'rolePermissions']),
    fetchExistingMap(OFFICIAL_EDU_INFO_COL_PATH, ['schools', SCHOOL_ID, 'officialEduInfo']),
  ]);

  const ops: Array<{
    path: string;
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
    kind:
      | 'asset'
      | 'account'
      | 'student'
      | 'teacher'
      | 'letter'
      | 'sppd'
      | 'attendance'
      | 'agenda'
      | 'notification'
      | 'kgb'
      | 'kgbFile'
      | 'dinasReport'
      | 'finance'
      | 'sarpras'
      | 'schoolOps'
      | 'schoolDocChunk'
      | 'studentMutation'
      | 'announcement'
      | 'announcementFile'
      | 'workLink'
      | 'nipdHistory'
      | 'proposal'
      | 'notulen'
      | 'extracurricular'
      | 'academicData'
      | 'studentAffairs'
      | 'eduCalendar'
      | 'rolePermissions'
      | 'officialEduInfo';
  }> = [];

  for (const asset of snapshot.assets || []) {
    if (!asset?.slot) continue;
    const prev = existingAssets.get(asset.slot);
    if (
      prev &&
      prev.filename === asset.filename &&
      prev.size === asset.size &&
      prev.dataUrl === asset.dataUrl
    ) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ASSETS_COL_PATH}/${asset.slot}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'assets', asset.slot),
      data: buildAssetPayload(asset, effectiveOwner, prev?.createdAt),
      kind: 'asset',
    });
  }

  for (const acc of snapshot.accounts || []) {
    if (!acc?.id) continue;
    const prev = existingAccounts.get(acc.id);
    if (
      prev &&
      prev.clientUpdatedAt === acc.updatedAt &&
      prev.status === acc.status &&
      prev.role === acc.role &&
      prev.passwordHash === acc.passwordHash &&
      String(prev.studentRecordId ?? '') === String(acc.studentRecordId ?? '') &&
      String(prev.assignedClass ?? '') === String(acc.assignedClass ?? '')
    ) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACCOUNTS_COL_PATH}/${acc.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'accounts', acc.id),
      data: buildAccountPayload(acc, effectiveOwner, prev?.createdAt),
      kind: 'account',
    });
  }

  for (const student of snapshot.students || []) {
    if (!student?.id) continue;
    const prev = existingStudents.get(student.id);
    if (prev && prev.clientUpdatedAt === student.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${STUDENTS_COL_PATH}/${student.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'students', student.id),
      data: buildStudentPayload(student, effectiveOwner, prev?.createdAt),
      kind: 'student',
    });
  }

  for (const teacher of snapshot.teachers || []) {
    if (!teacher?.id) continue;
    const prev = existingTeachers.get(teacher.id);
    if (
      prev &&
      prev.clientUpdatedAt === teacher.updatedAt &&
      prev.linkedAccountId === (teacher.linkedAccountId || '') &&
      String(prev.assignedClass ?? '') === String(teacher.assignedClass ?? '')
    ) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${TEACHERS_COL_PATH}/${teacher.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'teachers', teacher.id),
      data: buildTeacherPayload(teacher, effectiveOwner, prev?.createdAt),
      kind: 'teacher',
    });
  }

  for (const letter of snapshot.letters || []) {
    if (!letter?.id) continue;
    const prev = existingLetters.get(letter.id);
    if (prev && prev.clientUpdatedAt === letter.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${LETTERS_COL_PATH}/${letter.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'letters', letter.id),
      data: buildLetterPayload(letter, effectiveOwner, prev?.createdAt),
      kind: 'letter',
    });
  }

  for (const sppd of snapshot.sppds || []) {
    if (!sppd?.id) continue;
    const prev = existingSppds.get(sppd.id);
    if (prev && prev.clientUpdatedAt === sppd.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${SPPDS_COL_PATH}/${sppd.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'sppds', sppd.id),
      data: buildSppdPayload(sppd, effectiveOwner, prev?.createdAt),
      kind: 'sppd',
    });
  }

  const attendanceHomerooms = snapshot.attendance?.homerooms || {};
  if (Object.keys(attendanceHomerooms).length > 0) {
    const prevHm = existingAttendance.get(HOMEROOM_DOC_ID);
    const nextVersion = computeHomeroomsVersion(attendanceHomerooms);
    if (!prevHm || prevHm.clientUpdatedAt !== nextVersion) {
      const effectiveOwner = prevHm?.ownerUid ? String(prevHm.ownerUid) : uid;
      ops.push({
        path: `${ATTENDANCE_COL_PATH}/${HOMEROOM_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'attendance', HOMEROOM_DOC_ID),
        data: buildHomeroomDocPayload(
          attendanceHomerooms,
          effectiveOwner,
          prevHm?.createdAt
        ),
        kind: 'attendance',
      });
    }
  }

  for (const sheet of snapshot.attendance?.sheets || []) {
    if (!sheet?.id) continue;
    const prev = existingAttendance.get(sheet.id);
    if (prev && prev.clientUpdatedAt === sheet.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ATTENDANCE_COL_PATH}/${sheet.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'attendance', sheet.id),
      data: buildAttendanceSheetPayload(sheet, effectiveOwner, prev?.createdAt),
      kind: 'attendance',
    });
  }

  for (const eksSheet of snapshot.attendance?.ekskulSheets || []) {
    if (!eksSheet?.id) continue;
    const prev = existingAttendance.get(eksSheet.id);
    if (prev && prev.clientUpdatedAt === eksSheet.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ATTENDANCE_COL_PATH}/${eksSheet.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'attendance', eksSheet.id),
      data: buildEkskulSheetPayload(eksSheet, effectiveOwner, prev?.createdAt),
      kind: 'attendance',
    });
  }

  const attAudits = snapshot.attendance?.audits || [];
  if (attAudits.length > 0) {
    const prevAud = existingAttendance.get(ATTENDANCE_AUDIT_DOC_ID);
    const nextAudVer = computeAuditsVersion(attAudits);
    if (!prevAud || prevAud.clientUpdatedAt !== nextAudVer) {
      const effectiveOwner = prevAud?.ownerUid ? String(prevAud.ownerUid) : uid;
      ops.push({
        path: `${ATTENDANCE_COL_PATH}/${ATTENDANCE_AUDIT_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'attendance', ATTENDANCE_AUDIT_DOC_ID),
        data: buildAttendanceAuditBatchPayload(
          attAudits,
          effectiveOwner,
          prevAud?.createdAt
        ),
        kind: 'attendance',
      });
    }
  }

  for (const act of snapshot.extracurriculars || []) {
    if (!act?.id || !act?.name) continue;
    const prev = existingExtracurriculars.get(act.id);
    if (prev && prev.clientUpdatedAt === act.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${EXTRACURRICULARS_COL_PATH}/${act.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'extracurriculars', act.id),
      data: buildExtracurricularPayload(act, effectiveOwner, prev?.createdAt),
      kind: 'extracurricular',
    });
  }

  if (snapshot.agendas?.config) {
    const prevCfg = existingAgendas.get(AGENDA_CONFIG_DOC_ID);
    const nextVersion = cut(
      snapshot.agendas.config.updatedAt ||
        computeAgendaConfigVersion(snapshot.agendas.config),
      64
    );
    if (!prevCfg || prevCfg.clientUpdatedAt !== nextVersion) {
      const effectiveOwner = prevCfg?.ownerUid ? String(prevCfg.ownerUid) : uid;
      ops.push({
        path: `${AGENDAS_COL_PATH}/${AGENDA_CONFIG_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'agendas', AGENDA_CONFIG_DOC_ID),
        data: buildAgendaConfigPayload(
          snapshot.agendas.config,
          effectiveOwner,
          prevCfg?.createdAt
        ),
        kind: 'agenda',
      });
    }
  }

  for (const agenda of snapshot.agendas?.items || []) {
    if (!agenda?.id) continue;
    const prev = existingAgendas.get(agenda.id);
    if (prev && prev.clientUpdatedAt === agenda.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${AGENDAS_COL_PATH}/${agenda.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'agendas', agenda.id),
      data: buildAgendaItemPayload(agenda, effectiveOwner, prev?.createdAt),
      kind: 'agenda',
    });
  }

  const deletedNotifSet = new Set(snapshot.notifications?.deletedIds || []);
  for (const notif of snapshot.notifications?.items || []) {
    if (!notif?.id || deletedNotifSet.has(notif.id)) continue;
    const prev = existingNotifications.get(notif.id);
    if (
      prev &&
      prev.clientCreatedAt === notif.createdAt &&
      String(prev.readAt ?? '') === String(notif.readAt ?? '')
    ) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${NOTIFICATIONS_COL_PATH}/${notif.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'notifications', notif.id),
      data: buildNotificationPayload(notif, effectiveOwner, prev?.createdAt),
      kind: 'notification',
    });
  }

  // KGB config + records + chunked SK documents
  if (snapshot.kgb?.config) {
    const prevCfg = existingKgb.get(KGB_CONFIG_DOC_ID);
    const cfgVersion = cut(
      snapshot.kgb.config.updatedAt ||
        `${snapshot.kgb.config.cycleMonths}:${snapshot.kgb.config.reminderDaysBefore}`,
      64
    );
    if (!prevCfg || prevCfg.clientUpdatedAt !== cfgVersion) {
      const effectiveOwner = prevCfg?.ownerUid ? String(prevCfg.ownerUid) : uid;
      ops.push({
        path: `${KGB_COL_PATH}/${KGB_CONFIG_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'kgb', KGB_CONFIG_DOC_ID),
        data: buildKgbConfigPayload(
          snapshot.kgb.config,
          effectiveOwner,
          prevCfg?.createdAt
        ),
        kind: 'kgb',
      });
    }
  }

  const deletedKgbSet = new Set(snapshot.kgb?.deletedIds || []);
  for (const rec of snapshot.kgb?.items || []) {
    if (!rec?.id || deletedKgbSet.has(rec.id)) continue;
    const prev = existingKgb.get(rec.id);
    if (prev && prev.clientUpdatedAt === rec.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${KGB_COL_PATH}/${rec.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'kgb', rec.id),
      data: buildKgbRecordPayload(rec, effectiveOwner, prev?.createdAt),
      kind: 'kgb',
    });
  }

  const deletedKgbFileSet = new Set(snapshot.kgb?.deletedFileIds || []);
  for (const filePayload of snapshot.kgbFiles || []) {
    if (!filePayload?.fileId || deletedKgbFileSet.has(filePayload.fileId)) continue;
    const firstChunkId = `${cut(filePayload.fileId, 110)}_p0`;
    const prevFirst = existingKgbFiles.get(firstChunkId);
    if (prevFirst && prevFirst.clientUpdatedAt === filePayload.updatedAt) {
      continue;
    }
    const chunks = buildKgbFileChunkPayloads(filePayload, uid, existingKgbFiles);
    for (const chunk of chunks) {
      ops.push({
        path: `${KGB_FILES_COL_PATH}/${chunk.chunkDocId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'kgbFiles', chunk.chunkDocId),
        data: chunk.data,
        kind: 'kgbFile',
      });
    }
  }

  for (const rep of snapshot.dinasReports || []) {
    if (!rep?.id) continue;
    const prev = existingDinasReports.get(rep.id);
    if (prev && prev.clientUpdatedAt === rep.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${DINAS_REPORTS_COL_PATH}/${rep.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'dinasReports', rep.id),
      data: buildDinasReportPayload(rep, effectiveOwner, prev?.createdAt),
      kind: 'dinasReport',
    });
  }

  // Finance BKU
  for (const fin of snapshot.finance || []) {
    if (!fin?.id) continue;
    const prev = existingFinance.get(fin.id);
    if (prev && prev.clientUpdatedAt === fin.updatedAt) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${FINANCE_COL_PATH}/${fin.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'financeEntries', fin.id),
      data: buildFinancePayload(fin, effectiveOwner, prev?.createdAt),
      kind: 'finance',
    });
  }

  // Sarpras Inventory, Library Books, Library Loans
  for (const inv of snapshot.sarpras?.inventory || []) {
    if (!inv?.id) continue;
    const prev = existingInventory.get(inv.id);
    if (prev && prev.clientUpdatedAt === inv.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${INVENTORY_COL_PATH}/${inv.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'inventoryItems', inv.id),
      data: buildInventoryPayload(inv, effectiveOwner, prev?.createdAt),
      kind: 'sarpras',
    });
  }

  for (const book of snapshot.sarpras?.books || []) {
    if (!book?.id) continue;
    const prev = existingBooks.get(book.id);
    if (prev && prev.clientUpdatedAt === book.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${BOOKS_COL_PATH}/${book.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'libraryBooks', book.id),
      data: buildLibraryBookPayload(book, effectiveOwner, prev?.createdAt),
      kind: 'sarpras',
    });
  }

  for (const loan of snapshot.sarpras?.loans || []) {
    if (!loan?.id) continue;
    const prev = existingLoans.get(loan.id);
    if (prev && prev.clientUpdatedAt === loan.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${LOANS_COL_PATH}/${loan.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'libraryLoans', loan.id),
      data: buildLibraryLoanPayload(loan, effectiveOwner, prev?.createdAt),
      kind: 'sarpras',
    });
  }

  // School Ops: Staff Sheets, Guests, Incidents, School Docs + Chunks
  for (const sheet of Object.values(snapshot.schoolOps?.staffSheets || {})) {
    if (!sheet?.date) continue;
    const built = buildStaffSheetOpPayload(
      sheet,
      uid,
      existingSchoolOps.get(`sheet_${cut(sheet.date, 20)}`)?.createdAt
    );
    const prev = existingSchoolOps.get(built.docId);
    if (prev && prev.clientUpdatedAt === sheet.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${SCHOOL_OPS_COL_PATH}/${built.docId}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'schoolOps', built.docId),
      data: { ...built.payload, ownerUid: effectiveOwner },
      kind: 'schoolOps',
    });
  }

  for (const guest of snapshot.schoolOps?.guests || []) {
    if (!guest?.id) continue;
    const prev = existingSchoolOps.get(guest.id);
    if (prev && prev.clientUpdatedAt === guest.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${SCHOOL_OPS_COL_PATH}/${guest.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'schoolOps', guest.id),
      data: buildGuestOpPayload(guest, effectiveOwner, prev?.createdAt),
      kind: 'schoolOps',
    });
  }

  for (const inc of snapshot.schoolOps?.incidents || []) {
    if (!inc?.id) continue;
    const prev = existingSchoolOps.get(inc.id);
    if (prev && prev.clientUpdatedAt === inc.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${SCHOOL_OPS_COL_PATH}/${inc.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'schoolOps', inc.id),
      data: buildIncidentOpPayload(inc, effectiveOwner, prev?.createdAt),
      kind: 'schoolOps',
    });
  }

  for (const sdoc of snapshot.schoolOps?.documents || []) {
    if (!sdoc?.id) continue;
    const prev = existingSchoolOps.get(sdoc.id);
    if (prev && prev.clientUpdatedAt === sdoc.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${SCHOOL_OPS_COL_PATH}/${sdoc.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'schoolOps', sdoc.id),
      data: buildSchoolDocOpPayload(sdoc, effectiveOwner, prev?.createdAt),
      kind: 'schoolOps',
    });
  }

  for (const filePayload of snapshot.schoolDocFiles || []) {
    if (!filePayload?.docId) continue;
    const firstChunkId = `${cut(filePayload.docId, 110)}_p0`;
    const prevFirst = existingSchoolDocChunks.get(firstChunkId);
    if (prevFirst && prevFirst.clientUpdatedAt === filePayload.updatedAt) {
      continue;
    }
    const chunks = buildSchoolDocChunkPayloads(
      filePayload,
      uid,
      existingSchoolDocChunks
    );
    for (const chunk of chunks) {
      ops.push({
        path: `${SCHOOL_DOC_CHUNKS_COL_PATH}/${chunk.chunkDocId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'schoolDocChunks', chunk.chunkDocId),
        data: chunk.data,
        kind: 'schoolDocChunk',
      });
    }
  }

  // Student Mutations & NIPD Config
  if (snapshot.studentMutations?.config) {
    const prevCfg = existingStudentMutations.get(NIPD_CONFIG_DOC_ID);
    const cfgTs = snapshot.studentMutations.config.updatedAt || '';
    if (!prevCfg || (cfgTs && prevCfg.clientUpdatedAt !== cfgTs)) {
      const effectiveOwner = prevCfg?.ownerUid ? String(prevCfg.ownerUid) : uid;
      ops.push({
        path: `${STUDENT_MUTATIONS_COL_PATH}/${NIPD_CONFIG_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'studentMutations', NIPD_CONFIG_DOC_ID),
        data: buildNipdConfigPayload(
          snapshot.studentMutations.config,
          effectiveOwner,
          prevCfg?.createdAt
        ),
        kind: 'studentMutation',
      });
    }
  }

  for (const mut of snapshot.studentMutations?.items || []) {
    if (!mut?.id) continue;
    const prev = existingStudentMutations.get(mut.id);
    if (prev && prev.clientUpdatedAt === mut.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${STUDENT_MUTATIONS_COL_PATH}/${mut.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'studentMutations', mut.id),
      data: buildStudentMutationPayload(mut, effectiveOwner, prev?.createdAt),
      kind: 'studentMutation',
    });
  }

  // Announcements & Chunks
  const deletedAnnSet = new Set(snapshot.announcements?.deletedIds || []);
  for (const ann of snapshot.announcements?.items || []) {
    if (!ann?.id || deletedAnnSet.has(ann.id)) continue;
    const prev = existingAnnouncements.get(ann.id);
    if (prev && prev.clientUpdatedAt === ann.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ANNOUNCEMENTS_COL_PATH}/${ann.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'announcements', ann.id),
      data: buildAnnouncementPayload(ann, effectiveOwner, prev?.createdAt),
      kind: 'announcement',
    });
  }

  const deletedAnnFileSet = new Set(snapshot.announcements?.deletedFileIds || []);
  for (const filePayload of snapshot.announcementFiles || []) {
    if (
      !filePayload?.fileId ||
      deletedAnnFileSet.has(filePayload.fileId) ||
      deletedAnnSet.has(filePayload.announcementId)
    ) {
      continue;
    }
    const firstChunkId = `${cut(filePayload.fileId, 110)}_p0`;
    const prevFirst = existingAnnouncementFiles.get(firstChunkId);
    if (prevFirst && prevFirst.clientUpdatedAt === filePayload.updatedAt) {
      continue;
    }
    const chunks = buildAnnouncementFileChunkPayloads(
      filePayload,
      uid,
      existingAnnouncementFiles
    );
    for (const chunk of chunks) {
      ops.push({
        path: `${ANNOUNCEMENT_FILES_COL_PATH}/${chunk.chunkDocId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'announcementFiles', chunk.chunkDocId),
        data: chunk.data,
        kind: 'announcementFile',
      });
    }
  }

  // Work Links (Link Terkait)
  const deletedWorkLinkSet = new Set(snapshot.workLinks?.deletedIds || []);
  for (const wlink of snapshot.workLinks?.items || []) {
    if (!wlink?.id || deletedWorkLinkSet.has(wlink.id)) continue;
    if (!normalizeSafeExternalUrl(wlink.url)) continue;
    const prev = existingWorkLinks.get(wlink.id);
    if (prev && prev.clientUpdatedAt === wlink.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${WORK_LINKS_COL_PATH}/${wlink.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'workLinks', wlink.id),
      data: buildWorkLinkPayload(wlink, effectiveOwner, prev?.createdAt),
      kind: 'workLink',
    });
  }

  // NIPD Ledger, Audit, & Meta Validation
  for (const ledgerEntry of snapshot.nipdHistory?.ledger || []) {
    if (!ledgerEntry?.id || !ledgerEntry?.nipd) continue;
    const prev = existingNipdHistory.get(ledgerEntry.id);
    if (
      prev &&
      prev.clientUpdatedAt === ledgerEntry.issuedAt &&
      prev.active === ledgerEntry.active &&
      String(prev.studentId ?? '') === String(ledgerEntry.studentId ?? '') &&
      String(prev.nisn ?? '') === String(ledgerEntry.nisn ?? '')
    ) {
      continue;
    }
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${NIPD_HISTORY_COL_PATH}/${ledgerEntry.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'nipdHistory', ledgerEntry.id),
      data: buildNipdLedgerPayload(ledgerEntry, effectiveOwner, prev?.createdAt),
      kind: 'nipdHistory',
    });
  }

  for (const auditEntry of snapshot.nipdHistory?.audits || []) {
    if (!auditEntry?.id) continue;
    const prev = existingNipdHistory.get(auditEntry.id);
    if (prev && prev.clientUpdatedAt === auditEntry.createdAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${NIPD_HISTORY_COL_PATH}/${auditEntry.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'nipdHistory', auditEntry.id),
      data: buildNipdAuditPayload(auditEntry, effectiveOwner, prev?.createdAt),
      kind: 'nipdHistory',
    });
  }

  if (snapshot.nipdHistory?.lastValidatedAt) {
    const prevMeta = existingNipdHistory.get(NIPD_META_DOC_ID);
    if (
      !prevMeta ||
      prevMeta.lastValidatedAt !== snapshot.nipdHistory.lastValidatedAt
    ) {
      const effectiveOwner = prevMeta?.ownerUid ? String(prevMeta.ownerUid) : uid;
      ops.push({
        path: `${NIPD_HISTORY_COL_PATH}/${NIPD_META_DOC_ID}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'nipdHistory', NIPD_META_DOC_ID),
        data: buildNipdMetaPayload(
          snapshot.nipdHistory.lastValidatedAt,
          effectiveOwner,
          prevMeta?.createdAt
        ),
        kind: 'nipdHistory',
      });
    }
  }

  // Proposal Otomatis AI
  for (const prop of snapshot.proposals || []) {
    if (!prop?.id || !prop?.title) continue;
    const prev = existingProposals.get(prop.id);
    if (prev && prev.clientUpdatedAt === prop.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${PROPOSALS_COL_PATH}/${prop.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'proposals', prop.id),
      data: buildProposalPayload(prop, effectiveOwner, prev?.createdAt),
      kind: 'proposal',
    });
  }

  // Notulen Rapat
  for (const notu of snapshot.notulen || []) {
    if (!notu?.id || !notu?.title) continue;
    const prev = existingNotulen.get(notu.id);
    if (prev && prev.clientUpdatedAt === notu.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${NOTULEN_COL_PATH}/${notu.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'notulen', notu.id),
      data: buildNotulenPayload(notu, effectiveOwner, prev?.createdAt),
      kind: 'notulen',
    });
  }

  for (const ta of snapshot.academicData?.teachingAssignments || []) {
    if (!ta?.id) continue;
    const prev = existingAcademicData.get(ta.id);
    if (prev && prev.clientUpdatedAt === ta.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${ta.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', ta.id),
      data: buildCloudAcademicEntryPayload(
        'TEACHING_ASSIGNMENT',
        ta,
        `${ta.teacherNameSnapshot} - ${ta.subjectName}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const lm of snapshot.academicData?.learningMaterials || []) {
    if (!lm?.id) continue;
    const prev = existingAcademicData.get(lm.id);
    if (prev && prev.clientUpdatedAt === lm.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${lm.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', lm.id),
      data: buildCloudAcademicEntryPayload(
        'LEARNING_MATERIAL',
        lm,
        lm.title,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const sch of snapshot.academicData?.schedules || []) {
    if (!sch?.id) continue;
    const prev = existingAcademicData.get(sch.id);
    if (prev && prev.clientUpdatedAt === sch.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${sch.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', sch.id),
      data: buildCloudAcademicEntryPayload(
        'LESSON_SCHEDULE',
        sch,
        `${sch.rombel} - ${sch.subjectName}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const rpr of snapshot.academicData?.raporEntries || []) {
    if (!rpr?.id) continue;
    const prev = existingAcademicData.get(rpr.id);
    if (prev && prev.clientUpdatedAt === rpr.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${rpr.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', rpr.id),
      data: buildCloudAcademicEntryPayload(
        'RAPOR_ENTRY',
        rpr,
        `Rapor ${rpr.rombel} ${rpr.studentId}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const jrn of snapshot.academicData?.teachingJournals || []) {
    if (!jrn?.id) continue;
    const prev = existingAcademicData.get(jrn.id);
    if (prev && prev.clientUpdatedAt === jrn.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${jrn.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', jrn.id),
      data: buildCloudAcademicEntryPayload(
        'TEACHING_JOURNAL',
        jrn,
        `${jrn.date} ${jrn.rombel} - ${jrn.subjectName}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const gbk of snapshot.academicData?.dailyGradebooks || []) {
    if (!gbk?.id) continue;
    const prev = existingAcademicData.get(gbk.id);
    if (prev && prev.clientUpdatedAt === gbk.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${gbk.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', gbk.id),
      data: buildCloudAcademicEntryPayload(
        'DAILY_GRADEBOOK',
        gbk,
        `Nilai ${gbk.rombel} - ${gbk.subjectName}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const qst of snapshot.academicData?.questionBank || []) {
    if (!qst?.id) continue;
    const prev = existingAcademicData.get(qst.id);
    if (prev && prev.clientUpdatedAt === qst.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${qst.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', qst.id),
      data: buildCloudAcademicEntryPayload(
        'QUESTION_BANK',
        qst,
        `${qst.subjectName} - ${qst.topic || qst.questionType}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const ptf of snapshot.academicData?.teacherPortfolios || []) {
    if (!ptf?.id) continue;
    const prev = existingAcademicData.get(ptf.id);
    if (prev && prev.clientUpdatedAt === ptf.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${ACADEMIC_DATA_COL_PATH}/${ptf.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'academicData', ptf.id),
      data: buildCloudAcademicEntryPayload(
        'TEACHER_PORTFOLIO',
        ptf,
        `${ptf.teacherNameSnapshot} - ${ptf.title}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'academicData',
    });
  }

  for (const ppdb of snapshot.studentAffairs?.ppdbRegistrations || []) {
    if (!ppdb?.id) continue;
    const prev = existingStudentAffairs.get(ppdb.id);
    if (prev && prev.clientUpdatedAt === ppdb.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${STUDENT_AFFAIRS_COL_PATH}/${ppdb.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'studentAffairs', ppdb.id),
      data: buildCloudStudentAffairPayload(
        'PPDB',
        ppdb,
        ppdb.academicYear,
        ppdb.status,
        ppdb.fullName,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'studentAffairs',
    });
  }

  for (const ach of snapshot.studentAffairs?.studentAchievements || []) {
    if (!ach?.id) continue;
    const prev = existingStudentAffairs.get(ach.id);
    if (prev && prev.clientUpdatedAt === ach.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${STUDENT_AFFAIRS_COL_PATH}/${ach.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'studentAffairs', ach.id),
      data: buildCloudStudentAffairPayload(
        'ACHIEVEMENT',
        ach,
        ach.eventDate.slice(0, 4),
        ach.type,
        ach.title,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'studentAffairs',
    });
  }

  for (const alm of snapshot.studentAffairs?.alumniRecords || []) {
    if (!alm?.id) continue;
    const prev = existingStudentAffairs.get(alm.id);
    if (prev && prev.clientUpdatedAt === alm.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${STUDENT_AFFAIRS_COL_PATH}/${alm.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'studentAffairs', alm.id),
      data: buildCloudStudentAffairPayload(
        'ALUMNI',
        alm,
        alm.graduationYear,
        alm.continuationStatus,
        `Alumni ${alm.studentId}`,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'studentAffairs',
    });
  }

  for (const ev of snapshot.eduCalendar?.events || []) {
    if (!ev?.id || !ev?.title) continue;
    const prev = existingEduCalendar.get(ev.id);
    if (prev && prev.clientUpdatedAt === ev.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${EDU_CALENDAR_COL_PATH}/${ev.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'eduCalendar', ev.id),
      data: buildCloudEduCalendarPayload(ev, effectiveOwner, prev?.createdAt),
      kind: 'eduCalendar',
    });
  }

  if (snapshot.rolePermissions?.updatedAt) {
    for (const roleKey of VALID_CLOUD_STAFF_ROLES) {
      const prof = snapshot.rolePermissions.roles[roleKey];
      if (!prof) continue;
      const prev = existingRolePermissions.get(roleKey);
      if (prev && prev.clientUpdatedAt === snapshot.rolePermissions.updatedAt) continue;
      const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
      ops.push({
        path: `${ROLE_PERMISSIONS_COL_PATH}/${roleKey}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'rolePermissions', roleKey),
        data: buildCloudRolePermissionPayload(
          prof,
          {
            updatedAt: snapshot.rolePermissions.updatedAt,
            updatedBy: snapshot.rolePermissions.updatedBy,
          },
          effectiveOwner,
          prev?.createdAt
        ),
        kind: 'rolePermissions',
      });
    }
  }

  for (const infoItem of (snapshot.officialEduInfo?.items || []).slice(0, 300)) {
    if (!infoItem?.id || !infoItem?.officialUrl) continue;
    const prev = existingOfficialEduInfo.get(infoItem.id);
    if (prev && prev.clientUpdatedAt === infoItem.updatedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${OFFICIAL_EDU_INFO_COL_PATH}/${infoItem.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'officialEduInfo', infoItem.id),
      data: buildCloudOfficialEduInfoDocPayload(
        'INFO_ITEM',
        infoItem.id,
        {
          category: infoItem.category,
          status: infoItem.status,
          title: infoItem.title,
          createdAt: infoItem.createdAt,
          updatedAt: infoItem.updatedAt,
        },
        infoItem,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'officialEduInfo',
    });
  }

  for (const run of (snapshot.officialEduInfo?.refreshRuns || []).slice(0, 30)) {
    if (!run?.id) continue;
    const prev = existingOfficialEduInfo.get(run.id);
    if (prev && prev.clientUpdatedAt === run.finishedAt) continue;
    const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
    ops.push({
      path: `${OFFICIAL_EDU_INFO_COL_PATH}/${run.id}`,
      ref: doc(db, 'schools', SCHOOL_ID, 'officialEduInfo', run.id),
      data: buildCloudOfficialEduInfoDocPayload(
        'REFRESH_RUN',
        run.id,
        {
          category: run.trigger,
          status: run.status,
          title: `Refresh ${run.startedAt.slice(0, 16)} (${run.newCount} baru, ${run.updatedCount} diperbarui)`,
          createdAt: run.startedAt,
          updatedAt: run.finishedAt,
        },
        run,
        effectiveOwner,
        prev?.createdAt
      ),
      kind: 'officialEduInfo',
    });
  }

  if (snapshot.officialEduInfo?.schedulerConfig?.updatedAt) {
    const cfg = snapshot.officialEduInfo.schedulerConfig;
    const prev = existingOfficialEduInfo.get('official_scheduler_config');
    if (!prev || prev.clientUpdatedAt !== cfg.updatedAt) {
      const effectiveOwner = prev?.ownerUid ? String(prev.ownerUid) : uid;
      ops.push({
        path: `${OFFICIAL_EDU_INFO_COL_PATH}/official_scheduler_config`,
        ref: doc(db, 'schools', SCHOOL_ID, 'officialEduInfo', 'official_scheduler_config'),
        data: buildCloudOfficialEduInfoDocPayload(
          'SCHEDULER_CONFIG',
          'official_scheduler_config',
          {
            category: cfg.interval,
            status: cfg.enabled ? 'ACTIVE' : 'MANUAL',
            title: `Penjadwalan Informasi Resmi (${cfg.interval})`,
            createdAt: cfg.updatedAt,
            updatedAt: cfg.updatedAt,
          },
          cfg,
          effectiveOwner,
          prev?.createdAt
        ),
        kind: 'officialEduInfo',
      });
    }
  }

  const deleteCloudRefs: Array<{ path: string; ref: ReturnType<typeof doc> }> = [];
  for (const deletedId of deletedNotifSet) {
    if (existingNotifications.has(deletedId)) {
      deleteCloudRefs.push({
        path: `${NOTIFICATIONS_COL_PATH}/${deletedId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'notifications', deletedId),
      });
    }
  }
  for (const deletedKgbId of deletedKgbSet) {
    if (existingKgb.has(deletedKgbId)) {
      deleteCloudRefs.push({
        path: `${KGB_COL_PATH}/${deletedKgbId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'kgb', deletedKgbId),
      });
    }
  }
  if (deletedKgbFileSet.size > 0 || deletedKgbSet.size > 0) {
    existingKgbFiles.forEach((chunkData, chunkId) => {
      const fid = String(chunkData.fileId ?? '');
      const kid = String(chunkData.kgbId ?? '');
      if (deletedKgbFileSet.has(fid) || deletedKgbSet.has(kid)) {
        deleteCloudRefs.push({
          path: `${KGB_FILES_COL_PATH}/${chunkId}`,
          ref: doc(db, 'schools', SCHOOL_ID, 'kgbFiles', chunkId),
        });
      }
    });
  }
  for (const deletedAnnId of deletedAnnSet) {
    if (existingAnnouncements.has(deletedAnnId)) {
      deleteCloudRefs.push({
        path: `${ANNOUNCEMENTS_COL_PATH}/${deletedAnnId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'announcements', deletedAnnId),
      });
    }
  }
  if (deletedAnnFileSet.size > 0 || deletedAnnSet.size > 0) {
    existingAnnouncementFiles.forEach((chunkData, chunkId) => {
      const fid = String(chunkData.fileId ?? '');
      const aid = String(chunkData.announcementId ?? '');
      if (deletedAnnFileSet.has(fid) || deletedAnnSet.has(aid)) {
        deleteCloudRefs.push({
          path: `${ANNOUNCEMENT_FILES_COL_PATH}/${chunkId}`,
          ref: doc(db, 'schools', SCHOOL_ID, 'announcementFiles', chunkId),
        });
      }
    });
  }
  for (const deletedWorkLinkId of deletedWorkLinkSet) {
    if (existingWorkLinks.has(deletedWorkLinkId)) {
      deleteCloudRefs.push({
        path: `${WORK_LINKS_COL_PATH}/${deletedWorkLinkId}`,
        ref: doc(db, 'schools', SCHOOL_ID, 'workLinks', deletedWorkLinkId),
      });
    }
  }

  const counts = {
    accounts: 0,
    students: 0,
    teachers: 0,
    letters: 0,
    sppds: 0,
    attendance: 0,
    agendas: 0,
    notifications: 0,
    kgb: 0,
    dinasReports: 0,
    finance: 0,
    sarpras: 0,
    schoolOps: 0,
    studentMutations: 0,
    announcements: 0,
    workLinks: 0,
    nipdHistory: 0,
    proposals: 0,
    notulen: 0,
    extracurriculars: 0,
    academicData: 0,
    studentAffairs: 0,
    eduCalendar: 0,
    rolePermissions: 0,
    officialEduInfo: 0,
    assets: 0,
  };
  const CHUNK_SIZE = 200;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(op.ref, op.data);
      if (op.kind === 'asset') counts.assets++;
      if (op.kind === 'account') counts.accounts++;
      if (op.kind === 'student') counts.students++;
      if (op.kind === 'teacher') counts.teachers++;
      if (op.kind === 'letter') counts.letters++;
      if (op.kind === 'sppd') counts.sppds++;
      if (op.kind === 'attendance') counts.attendance++;
      if (op.kind === 'agenda') counts.agendas++;
      if (op.kind === 'notification') counts.notifications++;
      if (op.kind === 'kgb') counts.kgb++;
      if (op.kind === 'dinasReport') counts.dinasReports++;
      if (op.kind === 'finance') counts.finance++;
      if (op.kind === 'sarpras') counts.sarpras++;
      if (op.kind === 'schoolOps') counts.schoolOps++;
      if (op.kind === 'studentMutation') counts.studentMutations++;
      if (op.kind === 'announcement') counts.announcements++;
      if (op.kind === 'workLink') counts.workLinks++;
      if (op.kind === 'nipdHistory') counts.nipdHistory++;
      if (op.kind === 'proposal') counts.proposals++;
      if (op.kind === 'notulen') counts.notulen++;
      if (op.kind === 'extracurricular') counts.extracurriculars++;
      if (op.kind === 'academicData') counts.academicData++;
      if (op.kind === 'studentAffairs') counts.studentAffairs++;
      if (op.kind === 'eduCalendar') counts.eduCalendar++;
      if (op.kind === 'rolePermissions') counts.rolePermissions++;
      if (op.kind === 'officialEduInfo') counts.officialEduInfo++;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, chunk[0]?.path ?? SCHOOL_DOC_PATH);
    }
  }

  for (let i = 0; i < deleteCloudRefs.length; i += CHUNK_SIZE) {
    const chunk = deleteCloudRefs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const del of chunk) {
      batch.delete(del.ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        chunk[0]?.path ?? NOTIFICATIONS_COL_PATH
      );
    }
  }

  return counts;
}

export async function fetchCloudSnapshot(): Promise<{
  hasData: boolean;
  settings?: SchoolSettings;
  assets: CloudAssetPayload[];
  accounts: StoredUserRecord[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  letters: LetterRecord[];
  sppds: SppdRecord[];
  attendance: AttendanceStorePayload;
  agendas: AgendaStoreSnapshot;
  notifications: AdminNotificationStoreSnapshot;
  kgb: KgbStoreSnapshot;
  kgbFiles: KgbFileSyncPayload[];
  dinasReports: DinasReportRecord[];
  finance: FinanceRecord[];
  sarpras: SarprasStoreSnapshot;
  schoolOps: SchoolOpsStoreSnapshot;
  schoolDocFiles: SchoolDocumentChunkSyncPayload[];
  studentMutations: StudentMutationStoreSnapshot;
  announcements: AnnouncementStoreSnapshot;
  announcementFiles: AnnouncementFileSyncPayload[];
  workLinks: WorkLinkStoreSnapshot;
  nipdHistory: NipdHistorySnapshot;
  proposals: ProposalRecord[];
  notulen: NotulenRecord[];
  extracurriculars: ExtracurricularActivity[];
  academicData: AcademicStoreSnapshot;
  studentAffairs: StudentAffairsStoreSnapshot;
  eduCalendar: EduCalendarStoreSnapshot;
  rolePermissions?: RolePermissionMatrix;
  officialEduInfo?: OfficialEduInfoStoreSnapshot;
}> {
  const emptyAgendaSnapshot: AgendaStoreSnapshot = {
    config: {
      categories: [...DEFAULT_AGENDA_CATEGORIES],
      allowGuruCreate: true,
      allowOperatorViewGuruPersonal: true,
      updatedAt: null,
    },
    items: [],
  };
  const emptyKgbSnapshot: KgbStoreSnapshot = {
    config: {
      cycleMonths: 24,
      reminderDaysBefore: 60,
      updatedAt: null,
    },
    items: [],
    deletedIds: [],
    deletedFileIds: [],
  };
  const emptySarpras: SarprasStoreSnapshot = {
    inventory: [],
    books: [],
    loans: [],
  };
  const emptySchoolOps: SchoolOpsStoreSnapshot = {
    staffSheets: {},
    guests: [],
    incidents: [],
    documents: [],
  };

  const emptyMutations: StudentMutationStoreSnapshot = {
    config: { ...DEFAULT_NIPD_CONFIG },
    items: [],
  };
  const emptyAnnouncements: AnnouncementStoreSnapshot = {
    items: [],
    deletedIds: [],
    deletedFileIds: [],
  };
  const emptyWorkLinks: WorkLinkStoreSnapshot = {
    items: [],
    deletedIds: [],
  };
  const emptyNipdHistory: NipdHistorySnapshot = {
    ledger: [],
    audits: [],
    lastValidatedAt: null,
  };
  const emptyAcademicData: AcademicStoreSnapshot = {
    teachingAssignments: [],
    learningMaterials: [],
    schedules: [],
    raporEntries: [],
    teachingJournals: [],
    dailyGradebooks: [],
    questionBank: [],
    teacherPortfolios: [],
  };
  const emptyStudentAffairs: StudentAffairsStoreSnapshot = {
    ppdbRegistrations: [],
    studentAchievements: [],
    alumniRecords: [],
  };
  const emptyEduCalendar: EduCalendarStoreSnapshot = {
    events: [],
  };

  const uid = getAuthenticatedCloudUid();
  if (!uid) {
    return {
      hasData: false,
      assets: [],
      accounts: [],
      students: [],
      teachers: [],
      letters: [],
      sppds: [],
      attendance: { homerooms: {}, sheets: [] },
      agendas: emptyAgendaSnapshot,
      notifications: { items: [], deletedIds: [] },
      kgb: emptyKgbSnapshot,
      kgbFiles: [],
      dinasReports: [],
      finance: [],
      sarpras: emptySarpras,
      schoolOps: emptySchoolOps,
      schoolDocFiles: [],
      studentMutations: emptyMutations,
      announcements: emptyAnnouncements,
      announcementFiles: [],
      workLinks: emptyWorkLinks,
      nipdHistory: emptyNipdHistory,
      proposals: [],
      notulen: [],
      extracurriculars: [],
      academicData: emptyAcademicData,
      studentAffairs: emptyStudentAffairs,
      eduCalendar: emptyEduCalendar,
    };
  }

  const schoolRef = doc(db, 'schools', SCHOOL_ID);
  let schoolSnap;
  try {
    schoolSnap = await getDoc(schoolRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, SCHOOL_DOC_PATH);
  }

  if (!schoolSnap.exists()) {
    return {
      hasData: false,
      assets: [],
      accounts: [],
      students: [],
      teachers: [],
      letters: [],
      sppds: [],
      attendance: { homerooms: {}, sheets: [], ekskulSheets: [], audits: [] },
      agendas: emptyAgendaSnapshot,
      notifications: { items: [], deletedIds: [] },
      kgb: emptyKgbSnapshot,
      kgbFiles: [],
      dinasReports: [],
      finance: [],
      sarpras: emptySarpras,
      schoolOps: emptySchoolOps,
      schoolDocFiles: [],
      studentMutations: emptyMutations,
      announcements: emptyAnnouncements,
      announcementFiles: [],
      workLinks: emptyWorkLinks,
      nipdHistory: emptyNipdHistory,
      proposals: [],
      notulen: [],
      extracurriculars: [],
      academicData: emptyAcademicData,
      studentAffairs: emptyStudentAffairs,
      eduCalendar: emptyEduCalendar,
    };
  }

  const [
    assetsMap,
    accountsMap,
    studentsMap,
    teachersMap,
    lettersMap,
    sppdsMap,
    attendanceMap,
    agendasMap,
    notificationsMap,
    kgbMap,
    kgbFilesMap,
    dinasReportsMap,
    financeMap,
    inventoryMap,
    booksMap,
    loansMap,
    schoolOpsMap,
    schoolDocChunksMap,
    studentMutationsMap,
    announcementsMap,
    announcementFilesMap,
    workLinksMap,
    nipdHistoryMap,
    proposalsMap,
    notulenMap,
    extracurricularsMap,
    academicDataMap,
    studentAffairsMap,
    eduCalendarMap,
    rolePermissionsMap,
    officialEduInfoMap,
  ] = await Promise.all([
    fetchExistingMap(ASSETS_COL_PATH, ['schools', SCHOOL_ID, 'assets']),
    fetchExistingMap(ACCOUNTS_COL_PATH, ['schools', SCHOOL_ID, 'accounts']),
    fetchExistingMap(STUDENTS_COL_PATH, ['schools', SCHOOL_ID, 'students']),
    fetchExistingMap(TEACHERS_COL_PATH, ['schools', SCHOOL_ID, 'teachers']),
    fetchExistingMap(LETTERS_COL_PATH, ['schools', SCHOOL_ID, 'letters']),
    fetchExistingMap(SPPDS_COL_PATH, ['schools', SCHOOL_ID, 'sppds']),
    fetchExistingMap(ATTENDANCE_COL_PATH, ['schools', SCHOOL_ID, 'attendance']),
    fetchExistingMap(AGENDAS_COL_PATH, ['schools', SCHOOL_ID, 'agendas']),
    fetchExistingMap(NOTIFICATIONS_COL_PATH, ['schools', SCHOOL_ID, 'notifications']),
    fetchExistingMap(KGB_COL_PATH, ['schools', SCHOOL_ID, 'kgb']),
    fetchExistingMap(KGB_FILES_COL_PATH, ['schools', SCHOOL_ID, 'kgbFiles']),
    fetchExistingMap(DINAS_REPORTS_COL_PATH, ['schools', SCHOOL_ID, 'dinasReports']),
    fetchExistingMap(FINANCE_COL_PATH, ['schools', SCHOOL_ID, 'financeEntries']),
    fetchExistingMap(INVENTORY_COL_PATH, ['schools', SCHOOL_ID, 'inventoryItems']),
    fetchExistingMap(BOOKS_COL_PATH, ['schools', SCHOOL_ID, 'libraryBooks']),
    fetchExistingMap(LOANS_COL_PATH, ['schools', SCHOOL_ID, 'libraryLoans']),
    fetchExistingMap(SCHOOL_OPS_COL_PATH, ['schools', SCHOOL_ID, 'schoolOps']),
    fetchExistingMap(SCHOOL_DOC_CHUNKS_COL_PATH, ['schools', SCHOOL_ID, 'schoolDocChunks']),
    fetchExistingMap(STUDENT_MUTATIONS_COL_PATH, ['schools', SCHOOL_ID, 'studentMutations']),
    fetchExistingMap(ANNOUNCEMENTS_COL_PATH, ['schools', SCHOOL_ID, 'announcements']),
    fetchExistingMap(ANNOUNCEMENT_FILES_COL_PATH, ['schools', SCHOOL_ID, 'announcementFiles']),
    fetchExistingMap(WORK_LINKS_COL_PATH, ['schools', SCHOOL_ID, 'workLinks']),
    fetchExistingMap(NIPD_HISTORY_COL_PATH, ['schools', SCHOOL_ID, 'nipdHistory']),
    fetchExistingMap(PROPOSALS_COL_PATH, ['schools', SCHOOL_ID, 'proposals']),
    fetchExistingMap(NOTULEN_COL_PATH, ['schools', SCHOOL_ID, 'notulen']),
    fetchExistingMap(EXTRACURRICULARS_COL_PATH, ['schools', SCHOOL_ID, 'extracurriculars']),
    fetchExistingMap(ACADEMIC_DATA_COL_PATH, ['schools', SCHOOL_ID, 'academicData']),
    fetchExistingMap(STUDENT_AFFAIRS_COL_PATH, ['schools', SCHOOL_ID, 'studentAffairs']),
    fetchExistingMap(EDU_CALENDAR_COL_PATH, ['schools', SCHOOL_ID, 'eduCalendar']),
    fetchExistingMap(ROLE_PERMISSIONS_COL_PATH, ['schools', SCHOOL_ID, 'rolePermissions']),
    fetchExistingMap(OFFICIAL_EDU_INFO_COL_PATH, ['schools', SCHOOL_ID, 'officialEduInfo']),
  ]);

  const sd = schoolSnap.data();
  const updatedIso =
    typeof sd.updatedAt?.toDate === 'function'
      ? sd.updatedAt.toDate().toISOString()
      : new Date().toISOString();

  const assets: CloudAssetPayload[] = [];
  assetsMap.forEach((val) => {
    const slot = String(val.slot ?? '') as SchoolFileSlot;
    if (
      (slot === 'logo' || slot === 'logoPemda' || slot === 'kop' || slot === 'ttd' || slot === 'stempel') &&
      val.dataUrl
    ) {
      assets.push({
        slot,
        filename: String(val.filename ?? `${slot}.png`),
        originalName: String(val.originalName ?? `${slot}.png`),
        mimeType: String(val.mimeType ?? 'image/png'),
        size: Number(val.size ?? 0),
        dataUrl: String(val.dataUrl ?? ''),
      });
    }
  });

  const accounts: StoredUserRecord[] = [];
  accountsMap.forEach((val) => {
    const parsed = fromCloudAccountDoc(val);
    if (parsed.id && parsed.username) accounts.push(parsed);
  });

  const students: StudentRecord[] = [];
  studentsMap.forEach((val) => {
    const parsed = fromCloudStudentDoc(val);
    if (parsed.id && parsed.nama) students.push(parsed);
  });

  const teachers: TeacherRecord[] = [];
  teachersMap.forEach((val) => {
    const parsed = fromCloudTeacherDoc(val);
    if (parsed.id && parsed.nama) teachers.push(parsed);
  });

  const letters: LetterRecord[] = [];
  lettersMap.forEach((val) => {
    const parsed = fromCloudLetterDoc(val);
    if (parsed.id && parsed.letterNumber && parsed.recipientName) {
      letters.push(parsed);
    }
  });

  const sppds: SppdRecord[] = [];
  sppdsMap.forEach((val) => {
    const parsed = fromCloudSppdDoc(val);
    if (parsed.id && parsed.sppdNumber && parsed.employeeName) {
      sppds.push(parsed);
    }
  });

  const extracurriculars: ExtracurricularActivity[] = [];
  const ekskulNameMap = new Map<string, string>();
  extracurricularsMap.forEach((val) => {
    const parsed = fromCloudExtracurricularDoc(val);
    if (parsed) {
      extracurriculars.push(parsed);
      ekskulNameMap.set(parsed.id, parsed.name);
    }
  });

  let homerooms: Record<string, ClassHomeroomAssignment> = {};
  const sheets: AttendanceSheetRecord[] = [];
  const ekskulSheets: ExtracurricularSheetRecord[] = [];
  let attendanceAudits: AttendanceAuditLogEntry[] = [];
  attendanceMap.forEach((val, docId) => {
    if (val.kind === 'HOMEROOM_MAP' || docId === HOMEROOM_DOC_ID) {
      homerooms = { ...homerooms, ...fromCloudHomeroomMap(val) };
    } else if (val.kind === 'DAILY_SHEET') {
      const parsed = fromCloudAttendanceSheet(val);
      if (parsed.id && parsed.date && parsed.rombel) {
        sheets.push(parsed);
      }
    } else if (val.kind === 'EKSKUL_SHEET') {
      const parsed = fromCloudEkskulSheet(val, ekskulNameMap);
      if (parsed.id && parsed.date && parsed.ekskulId) {
        ekskulSheets.push(parsed);
      }
    } else if (
      val.kind === 'AUDIT_BATCH' ||
      docId === ATTENDANCE_AUDIT_DOC_ID
    ) {
      attendanceAudits = [
        ...attendanceAudits,
        ...fromCloudAttendanceAuditBatch(val),
      ];
    }
  });

  let agendaConfig: AgendaConfig = emptyAgendaSnapshot.config;
  let hasAgendaConfig = false;
  const agendaItems: AgendaRecord[] = [];
  agendasMap.forEach((val, docId) => {
    if (val.kind === 'AGENDA_CONFIG' || docId === AGENDA_CONFIG_DOC_ID) {
      agendaConfig = fromCloudAgendaConfig(val);
      hasAgendaConfig = true;
    } else if (val.kind === 'AGENDA_ITEM') {
      const parsed = fromCloudAgendaItem(val);
      if (parsed.id && parsed.title && parsed.date) {
        agendaItems.push(parsed);
      }
    }
  });

  const notifications: AdminNotificationRecord[] = [];
  notificationsMap.forEach((val) => {
    const parsed = fromCloudNotificationDoc(val);
    if (parsed.id && parsed.title) {
      notifications.push(parsed);
    }
  });

  let kgbConfig: KgbReminderConfig = emptyKgbSnapshot.config;
  let hasKgbConfig = false;
  const kgbItems: KgbRecord[] = [];
  kgbMap.forEach((val, docId) => {
    if (val.kind === 'KGB_CONFIG' || docId === KGB_CONFIG_DOC_ID) {
      kgbConfig = fromCloudKgbConfig(val);
      hasKgbConfig = true;
    } else if (val.kind === 'KGB_RECORD') {
      const parsed = fromCloudKgbRecord(val);
      if (parsed.id && parsed.teacherId) {
        kgbItems.push(parsed);
      }
    }
  });
  const kgbFiles = reassembleKgbFileChunks(kgbFilesMap);

  const dinasReports: DinasReportRecord[] = [];
  dinasReportsMap.forEach((val) => {
    const parsed = fromCloudDinasReportDoc(val);
    if (parsed.id && parsed.documentName) {
      dinasReports.push(parsed);
    }
  });

  const finance: FinanceRecord[] = [];
  financeMap.forEach((val) => {
    const parsed = fromCloudFinanceDoc(val);
    if (parsed.id && parsed.txDate && parsed.description) {
      finance.push(parsed);
    }
  });

  const inventory: InventoryItemRecord[] = [];
  inventoryMap.forEach((val) => {
    const parsed = fromCloudInventoryDoc(val);
    if (parsed.id && parsed.name) inventory.push(parsed);
  });

  const books: LibraryBookRecord[] = [];
  booksMap.forEach((val) => {
    const parsed = fromCloudLibraryBookDoc(val);
    if (parsed.id && parsed.title) books.push(parsed);
  });

  const loans: LibraryLoanRecord[] = [];
  loansMap.forEach((val) => {
    const parsed = fromCloudLibraryLoanDoc(val);
    if (parsed.id && parsed.bookId && parsed.borrowerName) loans.push(parsed);
  });

  const staffSheets: Record<string, StaffAttendanceSheet> = {};
  const guests: GuestLogRecord[] = [];
  const incidents: IncidentLogRecord[] = [];
  const documents: SchoolDocumentRecord[] = [];
  schoolOpsMap.forEach((val) => {
    if (val.kind === 'STAFF_SHEET') {
      const sheet = fromCloudStaffSheetOp(val);
      if (sheet) staffSheets[sheet.date] = sheet;
    } else if (val.kind === 'GUEST_LOG') {
      const g = fromCloudGuestOp(val);
      if (g.id && g.guestName) guests.push(g);
    } else if (val.kind === 'INCIDENT_LOG') {
      const inc = fromCloudIncidentOp(val);
      if (inc.id && inc.studentName) incidents.push(inc);
    } else if (val.kind === 'SCHOOL_DOC') {
      const sdoc = fromCloudSchoolDocOp(val);
      if (sdoc.id && sdoc.title) documents.push(sdoc);
    }
  });
  const schoolDocFiles = reassembleSchoolDocChunks(schoolDocChunksMap);

  let nipdConfig: NipdConfig = { ...DEFAULT_NIPD_CONFIG };
  let hasNipdConfig = false;
  const mutationItems: StudentMutationRecord[] = [];
  studentMutationsMap.forEach((val, docId) => {
    if (val.kind === 'NIPD_CONFIG' || docId === NIPD_CONFIG_DOC_ID) {
      nipdConfig = fromCloudNipdConfig(val);
      hasNipdConfig = true;
    } else if (val.kind === 'MUTATION_RECORD') {
      const parsed = fromCloudStudentMutationDoc(val);
      if (parsed.id && parsed.studentName) {
        mutationItems.push(parsed);
      }
    }
  });

  const announcementItems: AnnouncementRecord[] = [];
  announcementsMap.forEach((val) => {
    const parsed = fromCloudAnnouncementDoc(val);
    if (parsed.id && parsed.title) {
      announcementItems.push(parsed);
    }
  });
  const announcementFiles = reassembleAnnouncementFileChunks(announcementFilesMap);

  const workLinkItems: WorkLinkRecord[] = [];
  workLinksMap.forEach((val) => {
    const parsed = fromCloudWorkLinkDoc(val);
    if (parsed) workLinkItems.push(parsed);
  });

  const nipdLedger: NipdLedgerEntry[] = [];
  const nipdAudits: NipdAuditEntry[] = [];
  let nipdLastValidatedAt: string | null = null;
  nipdHistoryMap.forEach((val, docId) => {
    const kind = String(val.kind ?? '').toUpperCase();
    if (kind === 'META' || docId === NIPD_META_DOC_ID) {
      const ts = String(val.lastValidatedAt ?? '').trim();
      if (ts) nipdLastValidatedAt = ts;
    } else if (kind === 'LEDGER') {
      const parsed = fromCloudNipdLedgerDoc(val);
      if (parsed) nipdLedger.push(parsed);
    } else if (kind === 'AUDIT') {
      const parsed = fromCloudNipdAuditDoc(val);
      if (parsed) nipdAudits.push(parsed);
    }
  });

  const proposals: ProposalRecord[] = [];
  proposalsMap.forEach((val) => {
    const parsed = fromCloudProposalDoc(val);
    if (parsed) proposals.push(parsed);
  });

  const notulen: NotulenRecord[] = [];
  notulenMap.forEach((val) => {
    const parsed = fromCloudNotulenDoc(val);
    if (parsed) notulen.push(parsed);
  });

  const teachingAssignments: TeachingAssignmentRecord[] = [];
  const learningMaterials: LearningMaterialRecord[] = [];
  const schedules: LessonScheduleRecord[] = [];
  const raporEntries: StudentRaporRecord[] = [];
  const teachingJournals: TeachingJournalRecord[] = [];
  const dailyGradebooks: DailyGradebookRecord[] = [];
  const questionBank: QuestionBankRecord[] = [];
  const teacherPortfolios: TeacherPortfolioRecord[] = [];
  academicDataMap.forEach((val) => {
    const kind = String(val.kind ?? '');
    if (kind === 'TEACHING_ASSIGNMENT') {
      const p = parseCloudJsonRecord<TeachingAssignmentRecord>(val.payloadJson);
      if (p?.id) teachingAssignments.push(p);
    } else if (kind === 'LEARNING_MATERIAL') {
      const p = parseCloudJsonRecord<LearningMaterialRecord>(val.payloadJson);
      if (p?.id) learningMaterials.push(p);
    } else if (kind === 'LESSON_SCHEDULE') {
      const p = parseCloudJsonRecord<LessonScheduleRecord>(val.payloadJson);
      if (p?.id) schedules.push(p);
    } else if (kind === 'RAPOR_ENTRY') {
      const p = parseCloudJsonRecord<StudentRaporRecord>(val.payloadJson);
      if (p?.id) raporEntries.push(p);
    } else if (kind === 'TEACHING_JOURNAL') {
      const p = parseCloudJsonRecord<TeachingJournalRecord>(val.payloadJson);
      if (p?.id) teachingJournals.push(p);
    } else if (kind === 'DAILY_GRADEBOOK') {
      const p = parseCloudJsonRecord<DailyGradebookRecord>(val.payloadJson);
      if (p?.id) dailyGradebooks.push(p);
    } else if (kind === 'QUESTION_BANK') {
      const p = parseCloudJsonRecord<QuestionBankRecord>(val.payloadJson);
      if (p?.id) questionBank.push(p);
    } else if (kind === 'TEACHER_PORTFOLIO') {
      const p = parseCloudJsonRecord<TeacherPortfolioRecord>(val.payloadJson);
      if (p?.id) teacherPortfolios.push(p);
    }
  });

  const ppdbRegistrations: PpdbRegistrationRecord[] = [];
  const studentAchievements: StudentAchievementRecord[] = [];
  const alumniRecords: AlumniRecord[] = [];
  studentAffairsMap.forEach((val) => {
    const kind = String(val.kind ?? '');
    if (kind === 'PPDB') {
      const p = parseCloudJsonRecord<PpdbRegistrationRecord>(val.payloadJson);
      if (p?.id) ppdbRegistrations.push(p);
    } else if (kind === 'ACHIEVEMENT') {
      const p = parseCloudJsonRecord<StudentAchievementRecord>(val.payloadJson);
      if (p?.id) studentAchievements.push(p);
    } else if (kind === 'ALUMNI') {
      const p = parseCloudJsonRecord<AlumniRecord>(val.payloadJson);
      if (p?.id) alumniRecords.push(p);
    }
  });

  const eduCalendarEvents: EduCalendarEventRecord[] = [];
  eduCalendarMap.forEach((val) => {
    const parsed = fromCloudEduCalendarDoc(val);
    if (parsed) eduCalendarEvents.push(parsed);
  });

  let cloudRolePermissions: RolePermissionMatrix | undefined = undefined;
  if (rolePermissionsMap.size > 0) {
    const rolesMap: Record<StaffRole, RolePermissionProfile> = {
      OPERATOR: { ...DEFAULT_ROLE_PERMISSION_PROFILES.OPERATOR },
      ADMIN_SISTEM: { ...DEFAULT_ROLE_PERMISSION_PROFILES.ADMIN_SISTEM },
      KEPALA_SEKOLAH: { ...DEFAULT_ROLE_PERMISSION_PROFILES.KEPALA_SEKOLAH },
      TATA_USAHA: { ...DEFAULT_ROLE_PERMISSION_PROFILES.TATA_USAHA },
      GURU: { ...DEFAULT_ROLE_PERMISSION_PROFILES.GURU },
    };
    let latestRpUpdatedAt = '';
    let latestRpUpdatedBy = '';
    rolePermissionsMap.forEach((val) => {
      const parsed = fromCloudRolePermissionDoc(val);
      if (parsed) {
        rolesMap[parsed.profile.role] = parsed.profile;
        if (parsed.updatedAt > latestRpUpdatedAt) {
          latestRpUpdatedAt = parsed.updatedAt;
          latestRpUpdatedBy = parsed.updatedBy;
        }
      }
    });
    cloudRolePermissions = {
      roles: rolesMap,
      updatedAt: latestRpUpdatedAt,
      updatedBy: latestRpUpdatedBy,
    };
  }

  const cloudOfficialItems: OfficialEduInfoItem[] = [];
  const cloudOfficialRuns: OfficialRefreshRunRecord[] = [];
  let cloudOfficialScheduler: OfficialSchedulerConfig | undefined = undefined;
  let latestOfficialUpdatedAt = '';
  officialEduInfoMap.forEach((val) => {
    const kind = String(val.kind ?? '');
    const updatedAtVal = String(val.clientUpdatedAt ?? '');
    if (updatedAtVal > latestOfficialUpdatedAt) latestOfficialUpdatedAt = updatedAtVal;
    if (kind === 'INFO_ITEM') {
      const parsed = parseCloudJsonRecord<OfficialEduInfoItem>(val.payloadJson);
      if (parsed?.id && parsed?.officialUrl) cloudOfficialItems.push(parsed);
    } else if (kind === 'REFRESH_RUN') {
      const parsed = parseCloudJsonRecord<OfficialRefreshRunRecord>(val.payloadJson);
      if (parsed?.id && parsed?.startedAt) cloudOfficialRuns.push(parsed);
    } else if (kind === 'SCHEDULER_CONFIG') {
      const parsed = parseCloudJsonRecord<OfficialSchedulerConfig>(val.payloadJson);
      if (parsed && typeof parsed.interval === 'string') cloudOfficialScheduler = parsed;
    }
  });
  const cloudOfficialEduInfo: OfficialEduInfoStoreSnapshot | undefined =
    officialEduInfoMap.size > 0
      ? {
          items: cloudOfficialItems,
          refreshRuns: cloudOfficialRuns,
          schedulerConfig: cloudOfficialScheduler || {
            interval: 'MANUAL',
            enabled: false,
            browserNotifyEnabled: false,
            lastRunAt: null,
            nextRunAt: null,
            updatedAt: '',
            updatedBy: '',
          },
          updatedAt: latestOfficialUpdatedAt,
        }
      : undefined;

  const settings: SchoolSettings = {
    identity: {
      schoolName: String(sd.schoolName ?? ''),
      city: String(sd.city ?? ''),
      department: String(sd.department ?? ''),
      address: String(sd.address ?? ''),
      academicYear: String(sd.academicYear ?? ''),
      semester: sd.semester === 'Genap' ? 'Genap' : 'Ganjil',
      paperSize: sd.paperSize === 'F4' ? 'F4' : 'A4',
    },
    principal: {
      name: String(sd.principalName ?? ''),
      position: String(sd.principalPosition ?? ''),
      nip: String(sd.principalNip ?? ''),
    },
    operator: {
      name: String(sd.operatorName ?? ''),
      position: String(sd.operatorPosition ?? ''),
      nip: String(sd.operatorNip ?? ''),
    },
    files: {
      logo: null,
      logoPemda: null,
      kop: null,
      ttd: null,
      stempel: null,
    },
    updatedAt: updatedIso,
  };

  const hasData =
    Boolean(settings.identity.schoolName) ||
    assets.length > 0 ||
    accounts.length > 0 ||
    students.length > 0 ||
    teachers.length > 0 ||
    letters.length > 0 ||
    sppds.length > 0 ||
    Object.keys(homerooms).length > 0 ||
    sheets.length > 0 ||
    hasAgendaConfig ||
    agendaItems.length > 0 ||
    notifications.length > 0 ||
    hasKgbConfig ||
    kgbItems.length > 0 ||
    dinasReports.length > 0 ||
    finance.length > 0 ||
    inventory.length > 0 ||
    books.length > 0 ||
    loans.length > 0 ||
    Object.keys(staffSheets).length > 0 ||
    guests.length > 0 ||
    incidents.length > 0 ||
    documents.length > 0 ||
    hasNipdConfig ||
    mutationItems.length > 0 ||
    announcementItems.length > 0 ||
    workLinkItems.length > 0 ||
    nipdLedger.length > 0 ||
    nipdAudits.length > 0 ||
    proposals.length > 0 ||
    notulen.length > 0 ||
    extracurriculars.length > 0 ||
    teachingAssignments.length > 0 ||
    learningMaterials.length > 0 ||
    schedules.length > 0 ||
    raporEntries.length > 0 ||
    teachingJournals.length > 0 ||
    dailyGradebooks.length > 0 ||
    questionBank.length > 0 ||
    teacherPortfolios.length > 0 ||
    ppdbRegistrations.length > 0 ||
    studentAchievements.length > 0 ||
    alumniRecords.length > 0 ||
    eduCalendarEvents.length > 0 ||
    Boolean(cloudRolePermissions) ||
    officialEduInfoMap.size > 0;

  return {
    hasData,
    settings,
    assets,
    accounts,
    students,
    teachers,
    letters,
    sppds,
    attendance: { homerooms, sheets, ekskulSheets, audits: attendanceAudits },
    agendas: { config: agendaConfig, items: agendaItems },
    notifications: { items: notifications, deletedIds: [] },
    kgb: {
      config: kgbConfig,
      items: kgbItems,
      deletedIds: [],
      deletedFileIds: [],
    },
    kgbFiles,
    dinasReports,
    finance,
    sarpras: { inventory, books, loans },
    schoolOps: { staffSheets, guests, incidents, documents },
    schoolDocFiles,
    studentMutations: { config: nipdConfig, items: mutationItems },
    announcements: {
      items: announcementItems,
      deletedIds: [],
      deletedFileIds: [],
    },
    announcementFiles,
    workLinks: {
      items: workLinkItems,
      deletedIds: [],
    },
    nipdHistory: {
      ledger: nipdLedger,
      audits: nipdAudits,
      lastValidatedAt: nipdLastValidatedAt,
    },
    proposals,
    notulen,
    extracurriculars,
    academicData: {
      teachingAssignments,
      learningMaterials,
      schedules,
      raporEntries,
      teachingJournals,
      dailyGradebooks,
      questionBank,
      teacherPortfolios,
    },
    studentAffairs: {
      ppdbRegistrations,
      studentAchievements,
      alumniRecords,
    },
    eduCalendar: { events: eduCalendarEvents },
    rolePermissions: cloudRolePermissions,
    officialEduInfo: cloudOfficialEduInfo,
  };
}

export async function syncServerSnapshotIfOperator(
  authHeaders: Record<string, string> = buildAuthHeaders()
): Promise<boolean> {
  const uid = getAuthenticatedCloudUid();
  if (!uid) return false;

  const res = await fetch(resolveApiUrl('/api/sync/snapshot'), {
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders,
  });
  if (!res.ok) return false;
  const snapshot = (await res.json()) as ServerSyncSnapshot;
  await syncSnapshotToCloud(snapshot);
  return true;
}

let inFlightSyncPromise: Promise<CloudSyncSummary> | null = null;

async function executeFullCloudSync(
  authHeaders: Record<string, string>,
  isOperatorSession: boolean
): Promise<CloudSyncSummary> {
  const cloud = await fetchCloudSnapshot();
  const summary: CloudSyncSummary = {
    restoredFromCloud: {
      hasData: cloud.hasData,
      accounts: 0,
      students: 0,
      teachers: 0,
      letters: 0,
      sppds: 0,
      attendance: 0,
      agendas: 0,
      notifications: 0,
      kgb: 0,
      dinasReports: 0,
      finance: 0,
      sarpras: 0,
      schoolOps: 0,
      studentMutations: 0,
      announcements: 0,
      workLinks: 0,
      nipdHistory: 0,
      proposals: 0,
      notulen: 0,
      extracurriculars: 0,
      academicData: 0,
      studentAffairs: 0,
      eduCalendar: 0,
      rolePermissions: 0,
      officialEduInfo: 0,
      assets: cloud.assets.length,
      settingsUpdated: false,
    },
    pushedToCloud: {
      accounts: 0,
      students: 0,
      teachers: 0,
      letters: 0,
      sppds: 0,
      attendance: 0,
      agendas: 0,
      notifications: 0,
      kgb: 0,
      dinasReports: 0,
      finance: 0,
      sarpras: 0,
      schoolOps: 0,
      studentMutations: 0,
      announcements: 0,
      workLinks: 0,
      nipdHistory: 0,
      proposals: 0,
      notulen: 0,
      extracurriculars: 0,
      academicData: 0,
      studentAffairs: 0,
      eduCalendar: 0,
      rolePermissions: 0,
      officialEduInfo: 0,
      assets: 0,
    },
  };

  if (cloud.hasData) {
    const restoreRes = await fetch(resolveApiUrl('/api/sync/restore'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        settings: cloud.settings,
        assets: cloud.assets,
        accounts: cloud.accounts,
        students: cloud.students,
        teachers: cloud.teachers,
        letters: cloud.letters,
        sppds: cloud.sppds,
        attendance: cloud.attendance,
        extracurriculars: cloud.extracurriculars,
        agendas: cloud.agendas,
        notifications: cloud.notifications,
        kgb: cloud.kgb,
        kgbFiles: cloud.kgbFiles,
        dinasReports: cloud.dinasReports,
        finance: cloud.finance,
        sarpras: cloud.sarpras,
        schoolOps: cloud.schoolOps,
        schoolDocFiles: cloud.schoolDocFiles,
        studentMutations: cloud.studentMutations,
        announcements: cloud.announcements,
        announcementFiles: cloud.announcementFiles,
        workLinks: cloud.workLinks,
        nipdHistory: cloud.nipdHistory,
        proposals: cloud.proposals,
        notulen: cloud.notulen,
        academicData: cloud.academicData,
        studentAffairs: cloud.studentAffairs,
        eduCalendar: cloud.eduCalendar,
        rolePermissions: cloud.rolePermissions,
        officialEduInfo: cloud.officialEduInfo,
      }),
    });

    if (!restoreRes.ok) {
      let errMsg = `Gagal memulihkan data dari cloud (HTTP ${restoreRes.status}).`;
      try {
        const errBody = (await restoreRes.json()) as { error?: string };
        if (errBody?.error) errMsg = errBody.error;
      } catch {
        // Ignore parse error
      }
      throw new Error(errMsg);
    }

    const restoreData = (await restoreRes.json()) as {
      settingsUpdated?: boolean;
      accounts?: { restored?: number; updated?: number };
      students?: { restored?: number; updated?: number };
      teachers?: { restored?: number; updated?: number };
      letters?: { restored?: number; updated?: number };
      sppds?: { restored?: number; updated?: number };
      attendance?: {
        homerooms?: number;
        sheetsRestored?: number;
        sheetsUpdated?: number;
      };
      agendas?: {
        configUpdated?: boolean;
        restored?: number;
        updated?: number;
      };
      notifications?: {
        restored?: number;
        updated?: number;
      };
      kgb?: {
        configUpdated?: boolean;
        restored?: number;
        updated?: number;
      };
      dinasReports?: {
        restored?: number;
        updated?: number;
      };
      finance?: number;
      sarpras?: number;
      schoolOps?: number;
      studentMutations?: {
        configUpdated?: boolean;
        restored?: number;
        updated?: number;
      };
      announcements?: {
        restored?: number;
        updated?: number;
      };
      workLinks?: {
        restored?: number;
        updated?: number;
      };
      nipdHistory?: {
        restored?: number;
        updated?: number;
      };
      proposals?: {
        restored?: number;
        updated?: number;
      };
      notulen?: {
        restored?: number;
        updated?: number;
      };
      extracurriculars?: {
        restored?: number;
        updated?: number;
      };
      academicData?: {
        restored?: number;
        updated?: number;
      };
      studentAffairs?: {
        restored?: number;
        updated?: number;
      };
      eduCalendar?: {
        restored?: number;
        updated?: number;
      };
      rolePermissions?: number;
      officialEduInfo?: number;
      compactedDeletedStudentIds?: string[];
      compactedDeletedAttendanceIds?: string[];
      compactedDeletedAccountIds?: string[];
    };
    summary.restoredFromCloud.settingsUpdated = Boolean(
      restoreData.settingsUpdated
    );
    summary.restoredFromCloud.accounts =
      (restoreData.accounts?.restored || 0) +
      (restoreData.accounts?.updated || 0);
    summary.restoredFromCloud.students =
      (restoreData.students?.restored || 0) +
      (restoreData.students?.updated || 0);
    summary.restoredFromCloud.teachers =
      (restoreData.teachers?.restored || 0) +
      (restoreData.teachers?.updated || 0);
    summary.restoredFromCloud.letters =
      (restoreData.letters?.restored || 0) +
      (restoreData.letters?.updated || 0);
    summary.restoredFromCloud.sppds =
      (restoreData.sppds?.restored || 0) +
      (restoreData.sppds?.updated || 0);
    summary.restoredFromCloud.attendance =
      (restoreData.attendance?.homerooms || 0) +
      (restoreData.attendance?.sheetsRestored || 0) +
      (restoreData.attendance?.sheetsUpdated || 0);
    summary.restoredFromCloud.agendas =
      (restoreData.agendas?.restored || 0) +
      (restoreData.agendas?.updated || 0) +
      (restoreData.agendas?.configUpdated ? 1 : 0);
    summary.restoredFromCloud.notifications =
      (restoreData.notifications?.restored || 0) +
      (restoreData.notifications?.updated || 0);
    summary.restoredFromCloud.kgb =
      (restoreData.kgb?.restored || 0) +
      (restoreData.kgb?.updated || 0) +
      (restoreData.kgb?.configUpdated ? 1 : 0);
    summary.restoredFromCloud.dinasReports =
      (restoreData.dinasReports?.restored || 0) +
      (restoreData.dinasReports?.updated || 0);
    summary.restoredFromCloud.finance = Number(restoreData.finance || 0);
    summary.restoredFromCloud.sarpras = Number(restoreData.sarpras || 0);
    summary.restoredFromCloud.schoolOps = Number(restoreData.schoolOps || 0);
    summary.restoredFromCloud.studentMutations =
      (restoreData.studentMutations?.restored || 0) +
      (restoreData.studentMutations?.updated || 0) +
      (restoreData.studentMutations?.configUpdated ? 1 : 0);
    summary.restoredFromCloud.announcements =
      (restoreData.announcements?.restored || 0) +
      (restoreData.announcements?.updated || 0);
    summary.restoredFromCloud.workLinks =
      (restoreData.workLinks?.restored || 0) +
      (restoreData.workLinks?.updated || 0);
    summary.restoredFromCloud.nipdHistory =
      (restoreData.nipdHistory?.restored || 0) +
      (restoreData.nipdHistory?.updated || 0);
    summary.restoredFromCloud.proposals =
      (restoreData.proposals?.restored || 0) +
      (restoreData.proposals?.updated || 0);
    summary.restoredFromCloud.notulen =
      (restoreData.notulen?.restored || 0) +
      (restoreData.notulen?.updated || 0);
    summary.restoredFromCloud.extracurriculars =
      (restoreData.extracurriculars?.restored || 0) +
      (restoreData.extracurriculars?.updated || 0);
    summary.restoredFromCloud.academicData =
      (restoreData.academicData?.restored || 0) +
      (restoreData.academicData?.updated || 0);
    summary.restoredFromCloud.studentAffairs =
      (restoreData.studentAffairs?.restored || 0) +
      (restoreData.studentAffairs?.updated || 0);
    summary.restoredFromCloud.eduCalendar =
      (restoreData.eduCalendar?.restored || 0) +
      (restoreData.eduCalendar?.updated || 0);
    summary.restoredFromCloud.rolePermissions = Number(restoreData.rolePermissions || 0);
    summary.restoredFromCloud.officialEduInfo = Number(restoreData.officialEduInfo || 0);

    if (isOperatorSession) {
      if (restoreData.compactedDeletedStudentIds?.length) {
        await deleteStudentsFromCloud(restoreData.compactedDeletedStudentIds);
      }
      if (restoreData.compactedDeletedAttendanceIds?.length) {
        await deleteAttendanceSheetsFromCloud(restoreData.compactedDeletedAttendanceIds);
      }
      if (restoreData.compactedDeletedAccountIds?.length) {
        await deleteAccountsFromCloud(restoreData.compactedDeletedAccountIds);
      }
    }
  }

  if (isOperatorSession) {
    const snapRes = await fetch(resolveApiUrl('/api/sync/snapshot'), {
      cache: 'no-store',
      credentials: 'include',
      headers: authHeaders,
    });
    if (snapRes.ok) {
      const snapshot = (await snapRes.json()) as ServerSyncSnapshot;
      summary.pushedToCloud = await syncSnapshotToCloud(snapshot);
    }
  }

  const restoredTotal =
    (summary.restoredFromCloud.settingsUpdated ? 1 : 0) +
    summary.restoredFromCloud.accounts +
    summary.restoredFromCloud.students +
    summary.restoredFromCloud.teachers +
    summary.restoredFromCloud.letters +
    summary.restoredFromCloud.sppds +
    summary.restoredFromCloud.attendance +
    summary.restoredFromCloud.agendas +
    summary.restoredFromCloud.notifications +
    summary.restoredFromCloud.kgb +
    summary.restoredFromCloud.dinasReports +
    summary.restoredFromCloud.finance +
    summary.restoredFromCloud.sarpras +
    summary.restoredFromCloud.schoolOps +
    (summary.restoredFromCloud.studentMutations ?? 0) +
    (summary.restoredFromCloud.announcements ?? 0) +
    (summary.restoredFromCloud.workLinks ?? 0) +
    (summary.restoredFromCloud.nipdHistory ?? 0) +
    (summary.restoredFromCloud.proposals ?? 0) +
    (summary.restoredFromCloud.notulen ?? 0) +
    (summary.restoredFromCloud.extracurriculars ?? 0) +
    (summary.restoredFromCloud.academicData ?? 0) +
    (summary.restoredFromCloud.studentAffairs ?? 0) +
    (summary.restoredFromCloud.eduCalendar ?? 0) +
    (summary.restoredFromCloud.rolePermissions ?? 0) +
    (summary.restoredFromCloud.officialEduInfo ?? 0);

  const pushedTotal =
    summary.pushedToCloud.accounts +
    summary.pushedToCloud.students +
    summary.pushedToCloud.teachers +
    summary.pushedToCloud.letters +
    summary.pushedToCloud.sppds +
    summary.pushedToCloud.attendance +
    summary.pushedToCloud.agendas +
    summary.pushedToCloud.notifications +
    summary.pushedToCloud.kgb +
    summary.pushedToCloud.dinasReports +
    summary.pushedToCloud.finance +
    summary.pushedToCloud.sarpras +
    summary.pushedToCloud.schoolOps +
    (summary.pushedToCloud.studentMutations ?? 0) +
    (summary.pushedToCloud.announcements ?? 0) +
    (summary.pushedToCloud.workLinks ?? 0) +
    (summary.pushedToCloud.nipdHistory ?? 0) +
    (summary.pushedToCloud.proposals ?? 0) +
    (summary.pushedToCloud.notulen ?? 0) +
    (summary.pushedToCloud.extracurriculars ?? 0) +
    (summary.pushedToCloud.academicData ?? 0) +
    (summary.pushedToCloud.studentAffairs ?? 0) +
    (summary.pushedToCloud.eduCalendar ?? 0) +
    (summary.pushedToCloud.rolePermissions ?? 0) +
    (summary.pushedToCloud.officialEduInfo ?? 0);

  if (restoredTotal > 0 || pushedTotal > 0) {
    notifyAppDataUpdated('cloud-sync');
  }

  return summary;
}

export function runFullCloudSync(
  authHeaders: Record<string, string>,
  isOperatorSession: boolean
): Promise<CloudSyncSummary> {
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }
  inFlightSyncPromise = executeFullCloudSync(authHeaders, isOperatorSession).finally(
    () => {
      inFlightSyncPromise = null;
    }
  );
  return inFlightSyncPromise;
}

export async function restoreCloudSnapshotFromLogin(): Promise<{
  summary: CloudSyncSummary;
  googleEmail: string;
}> {
  let user = auth.currentUser;
  if (!isAllowedCloudAdminUser(user)) {
    if (user) {
      await signOutFromCloudSync().catch(() => {});
    }
    user = await signInWithGoogleForCloudSync();
  }
  if (!isAllowedCloudAdminUser(user)) {
    throw new Error(
      `Akun Google resmi yang diizinkan untuk memulihkan database adalah ${ALLOWED_CLOUD_ADMIN_EMAIL}.`
    );
  }
  const idToken = await user.getIdToken();
  const summary = await runFullCloudSync(
    { 'X-Firebase-Id-Token': idToken },
    false
  );
  return {
    summary,
    googleEmail: user.email || '',
  };
}

export async function deleteSchoolAssetFromCloud(
  slot: SchoolFileSlot
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid) return;
  const path = `${ASSETS_COL_PATH}/${slot}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'assets', slot));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAccountFromCloud(accountId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !accountId) return;
  const path = `${ACCOUNTS_COL_PATH}/${accountId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'accounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteStudentFromCloud(studentId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !studentId) return;
  const path = `${STUDENTS_COL_PATH}/${studentId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteTeacherFromCloud(teacherId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !teacherId) return;
  const path = `${TEACHERS_COL_PATH}/${teacherId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'teachers', teacherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteLetterFromCloud(letterId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !letterId) return;
  const path = `${LETTERS_COL_PATH}/${letterId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'letters', letterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSppdFromCloud(sppdId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !sppdId) return;
  const path = `${SPPDS_COL_PATH}/${sppdId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'sppds', sppdId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAttendanceFromCloud(
  attendanceId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !attendanceId) return;
  const path = `${ATTENDANCE_COL_PATH}/${attendanceId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'attendance', attendanceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAgendaFromCloud(agendaId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !agendaId) return;
  const path = `${AGENDAS_COL_PATH}/${agendaId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'agendas', agendaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteNotificationFromCloud(
  notificationId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !notificationId) return;
  const path = `${NOTIFICATIONS_COL_PATH}/${notificationId}`;
  try {
    await deleteDoc(
      doc(db, 'schools', SCHOOL_ID, 'notifications', notificationId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteNotificationsFromCloud(
  notificationIds: string[]
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || notificationIds.length === 0) return;
  const CHUNK_SIZE = 200;
  for (let i = 0; i < notificationIds.length; i += CHUNK_SIZE) {
    const chunk = notificationIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      if (!id) continue;
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'notifications', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        NOTIFICATIONS_COL_PATH
      );
    }
  }
}

export async function deleteKgbFromCloud(
  kgbId: string,
  fileId?: string | null
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !kgbId) return;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'kgb', kgbId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${KGB_COL_PATH}/${kgbId}`);
  }
  await deleteKgbFileChunksFromCloud(fileId || null, kgbId);
}

export async function deleteKgbFileChunksFromCloud(
  fileId: string | null,
  kgbId?: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || (!fileId && !kgbId)) return;
  const existing = await fetchExistingMap(KGB_FILES_COL_PATH, [
    'schools',
    SCHOOL_ID,
    'kgbFiles',
  ]);
  const toDelete: string[] = [];
  existing.forEach((val, docId) => {
    const matchFile = fileId && String(val.fileId ?? '') === fileId;
    const matchKgb = kgbId && String(val.kgbId ?? '') === kgbId;
    if (matchFile || matchKgb) toDelete.push(docId);
  });
  if (toDelete.length === 0) return;

  const CHUNK_SIZE = 200;
  for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
    const chunk = toDelete.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const chunkId of chunk) {
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'kgbFiles', chunkId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, KGB_FILES_COL_PATH);
    }
  }
}

export async function deleteDinasReportFromCloud(
  reportId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !reportId) return;
  const path = `${DINAS_REPORTS_COL_PATH}/${reportId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'dinasReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteFinanceFromCloud(entryId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !entryId) return;
  const path = `${FINANCE_COL_PATH}/${entryId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'financeEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteInventoryFromCloud(itemId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !itemId) return;
  const path = `${INVENTORY_COL_PATH}/${itemId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'inventoryItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteBookFromCloud(bookId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !bookId) return;
  const path = `${BOOKS_COL_PATH}/${bookId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'libraryBooks', bookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteLoanFromCloud(loanId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !loanId) return;
  const path = `${LOANS_COL_PATH}/${loanId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'libraryLoans', loanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSchoolOpFromCloud(opId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !opId) return;
  const path = `${SCHOOL_OPS_COL_PATH}/${opId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'schoolOps', opId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSchoolDocChunksFromCloud(
  docId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !docId) return;
  const existing = await fetchExistingMap(SCHOOL_DOC_CHUNKS_COL_PATH, [
    'schools',
    SCHOOL_ID,
    'schoolDocChunks',
  ]);
  const toDelete: string[] = [];
  existing.forEach((val, chunkId) => {
    if (String(val.docId ?? '') === docId) {
      toDelete.push(chunkId);
    }
  });
  if (toDelete.length === 0) return;

  const CHUNK_SIZE = 200;
  for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
    const chunk = toDelete.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const chunkId of chunk) {
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'schoolDocChunks', chunkId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        SCHOOL_DOC_CHUNKS_COL_PATH
      );
    }
  }
}

export async function deleteStudentMutationFromCloud(
  mutationId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !mutationId) return;
  const path = `${STUDENT_MUTATIONS_COL_PATH}/${mutationId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'studentMutations', mutationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAnnouncementFromCloud(
  announcementId: string,
  fileId?: string | null
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !announcementId) return;
  const path = `${ANNOUNCEMENTS_COL_PATH}/${announcementId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  await deleteAnnouncementFileChunksFromCloud(fileId || null, announcementId);
}

export async function deleteAnnouncementFileChunksFromCloud(
  fileId: string | null,
  announcementId?: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || (!fileId && !announcementId)) return;
  const existing = await fetchExistingMap(ANNOUNCEMENT_FILES_COL_PATH, [
    'schools',
    SCHOOL_ID,
    'announcementFiles',
  ]);
  const toDelete: string[] = [];
  existing.forEach((val, chunkId) => {
    const matchFile = fileId && String(val.fileId ?? '') === fileId;
    const matchAnn =
      announcementId && String(val.announcementId ?? '') === announcementId;
    if (matchFile || matchAnn) {
      toDelete.push(chunkId);
    }
  });
  if (toDelete.length === 0) return;

  const CHUNK_SIZE = 200;
  for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
    const chunk = toDelete.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const chunkId of chunk) {
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'announcementFiles', chunkId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        ANNOUNCEMENT_FILES_COL_PATH
      );
    }
  }
}

export async function deleteWorkLinkFromCloud(linkId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !linkId) return;
  const path = `${WORK_LINKS_COL_PATH}/${linkId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'workLinks', linkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteProposalFromCloud(proposalId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !proposalId) return;
  const path = `${PROPOSALS_COL_PATH}/${proposalId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'proposals', proposalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteNotulenFromCloud(notulenId: string): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !notulenId) return;
  const path = `${NOTULEN_COL_PATH}/${notulenId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'notulen', notulenId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteExtracurricularFromCloud(
  ekskulId: string
): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || !ekskulId) return;
  const path = `${EXTRACURRICULARS_COL_PATH}/${ekskulId}`;
  try {
    await deleteDoc(doc(db, 'schools', SCHOOL_ID, 'extracurriculars', ekskulId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteStudentsFromCloud(studentIds: string[]): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || studentIds.length === 0) return;
  const CHUNK_SIZE = 200;
  for (let i = 0; i < studentIds.length; i += CHUNK_SIZE) {
    const chunk = studentIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      if (!id) continue;
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'students', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, STUDENTS_COL_PATH);
    }
  }
}

export async function deleteAccountsFromCloud(accountIds: string[]): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || accountIds.length === 0) return;
  const CHUNK_SIZE = 200;
  for (let i = 0; i < accountIds.length; i += CHUNK_SIZE) {
    const chunk = accountIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      if (!id) continue;
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'accounts', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, ACCOUNTS_COL_PATH);
    }
  }
}

export async function deleteAttendanceSheetsFromCloud(sheetIds: string[]): Promise<void> {
  const uid = getAuthenticatedCloudUid();
  if (!uid || sheetIds.length === 0) return;
  const CHUNK_SIZE = 200;
  for (let i = 0; i < sheetIds.length; i += CHUNK_SIZE) {
    const chunk = sheetIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      if (!id) continue;
      batch.delete(doc(db, 'schools', SCHOOL_ID, 'attendance', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, ATTENDANCE_COL_PATH);
    }
  }
}



