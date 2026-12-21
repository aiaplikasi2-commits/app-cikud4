import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { SchoolSemester } from '../src/types/settings.ts';
import {
  DEFAULT_LEGER_CONFIG,
  type AcademicStoreSnapshot,
  type DailyAssessmentCategory,
  type DailyAssessmentColumn,
  type DailyGradebookInput,
  type DailyGradebookRecord,
  type LegerConfig,
  type LegerEkskulConfigItem,
  type LegerSubjectConfigItem,
  type LearningMaterialInput,
  type LearningMaterialRecord,
  type LearningMaterialStatus,
  type LearningMaterialType,
  type LessonScheduleInput,
  type LessonScheduleRecord,
  type QuestionBankInput,
  type QuestionBankRecord,
  type QuestionBankType,
  type QuestionDifficulty,
  type RaporAttendanceSnapshot,
  type RaporExtracurricularScore,
  type RaporImportBatchRecord,
  type RaporImportConflictMode,
  type RaporImportResultRow,
  type RaporImportSnapshotEntry,
  type RaporPromotionStatus,
  type RaporSubjectScore,
  type StudentRaporRecord,
  type TeacherPortfolioCategory,
  type TeacherPortfolioInput,
  type TeacherPortfolioRecord,
  type TeacherPortfolioStatus,
  type TeachingAssignmentInput,
  type TeachingAssignmentRecord,
  type TeachingJournalInput,
  type TeachingJournalRecord,
  type TeachingJournalStatus,
  type TeachingRoleType,
} from '../src/types/academic.ts';
import { isLegerLegendRowText } from './raporLegerExcel.ts';

function normalizeUnlinkedKeyPart(val: string): string {
  return (val || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildUnlinkedStudentId(params: {
  namaSiswa: string;
  nisn?: string;
  nis?: string;
  rombel?: string;
}): string {
  const nisn = (params.nisn || '').trim().replace(/\s+/g, '');
  if (nisn && /^\d{6,}$/.test(nisn)) return `UNLINKED::NISN_${nisn}`;
  const nis = (params.nis || '').trim().replace(/\s+/g, '');
  if (nis) return `UNLINKED::NIS_${normalizeUnlinkedKeyPart(nis)}`;
  const r = normalizeUnlinkedKeyPart(params.rombel || '');
  const n = normalizeUnlinkedKeyPart(params.namaSiswa || 'TANPA_NAMA');
  return `UNLINKED::NAME_${r}_${n}`;
}

export function isUnlinkedStudentId(studentId: string): boolean {
  return typeof studentId === 'string' && studentId.startsWith('UNLINKED::');
}

export class AcademicStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeSemester(val: unknown): SchoolSemester {
  return val === 'Genap' ? 'Genap' : 'Ganjil';
}

function sanitizeRoleType(val: unknown): TeachingRoleType {
  if (
    val === 'GURU_KELAS' ||
    val === 'GURU_MAPEL' ||
    val === 'PEMBINA_EKSKUL' ||
    val === 'TUGAS_TAMBAHAN'
  ) {
    return val;
  }
  return 'GURU_KELAS';
}

function sanitizeMaterialType(val: unknown): LearningMaterialType {
  if (val === 'TP_ATP' || val === 'MODUL_AJAR' || val === 'PROTA' || val === 'PROMES') {
    return val;
  }
  return 'MODUL_AJAR';
}

function sanitizeMaterialStatus(val: unknown): LearningMaterialStatus {
  if (
    val === 'DRAFT' ||
    val === 'DIAJUKAN' ||
    val === 'DISETUJUI' ||
    val === 'REVISI'
  ) {
    return val;
  }
  return 'DRAFT';
}

function sanitizePromotionStatus(val: unknown): RaporPromotionStatus {
  if (
    val === 'NAIK_KELAS' ||
    val === 'TINGGAL_KELAS' ||
    val === 'LULUS' ||
    val === 'BELUM_DITETAPKAN'
  ) {
    return val;
  }
  return 'BELUM_DITETAPKAN';
}

function computePredicate(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

function sanitizeScoreNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

function sanitizeJournalStatus(val: unknown): TeachingJournalStatus {
  return val === 'DIVERIFIKASI_KS' ? 'DIVERIFIKASI_KS' : 'TERCATAT';
}

function sanitizeQuestionType(val: unknown): QuestionBankType {
  if (val === 'PG' || val === 'ISIAN' || val === 'URAIAN' || val === 'PRAKTIK') {
    return val;
  }
  return 'PG';
}

function sanitizeQuestionDifficulty(val: unknown): QuestionDifficulty {
  if (val === 'MUDAH' || val === 'SEDANG' || val === 'SUKAR') {
    return val;
  }
  return 'SEDANG';
}

function sanitizePortfolioCategory(val: unknown): TeacherPortfolioCategory {
  if (
    val === 'DIKLAT_PMM' ||
    val === 'SUPERVISI' ||
    val === 'KARYA_INOVASI' ||
    val === 'SKP_PKG'
  ) {
    return val;
  }
  return 'DIKLAT_PMM';
}

function sanitizePortfolioStatus(val: unknown): TeacherPortfolioStatus {
  return val === 'DIVERIFIKASI' ? 'DIVERIFIKASI' : 'TERCATAT';
}

function sanitizeAssessmentCategory(val: unknown): DailyAssessmentCategory {
  return val === 'SUMATIF' ? 'SUMATIF' : 'FORMATIF';
}

function sanitizeGradebookColumns(raw: unknown): DailyAssessmentColumn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c, idx) => {
      if (!c || typeof c !== 'object') return null;
      const item = c as Partial<DailyAssessmentColumn>;
      const title = cleanStr(item.title, 80);
      if (!title) return null;
      const id =
        cleanStr(item.id, 64) ||
        `col_${idx + 1}_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
      return {
        id,
        title,
        category: sanitizeAssessmentCategory(item.category),
        date: cleanStr(item.date, 20),
      } satisfies DailyAssessmentColumn;
    })
    .filter((x): x is DailyAssessmentColumn => Boolean(x))
    .slice(0, 60);
}

function sanitizeGradebookScores(
  raw: unknown,
  validColumnIds: Set<string>
): Record<string, Record<string, number | null>> {
  const out: Record<string, Record<string, number | null>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [studentId, cols] of Object.entries(raw as Record<string, unknown>)) {
    const sid = cleanStr(studentId, 128);
    if (!sid || !cols || typeof cols !== 'object') continue;
    const row: Record<string, number | null> = {};
    for (const [colId, val] of Object.entries(cols as Record<string, unknown>)) {
      if (!validColumnIds.has(colId)) continue;
      row[colId] = sanitizeScoreNum(val);
    }
    out[sid] = row;
  }
  return out;
}

export function createAcademicStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'academic-store.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function cloneDefaultLegerConfig(): LegerConfig {
    return {
      subjects: DEFAULT_LEGER_CONFIG.subjects.map((s) => ({ ...s })),
      extracurriculars: DEFAULT_LEGER_CONFIG.extracurriculars.map((e) => ({ ...e })),
      minScore: DEFAULT_LEGER_CONFIG.minScore,
      maxScore: DEFAULT_LEGER_CONFIG.maxScore,
    };
  }

  function sanitizeLegerConfig(raw: unknown): LegerConfig {
    if (!raw || typeof raw !== 'object') return cloneDefaultLegerConfig();
    const obj = raw as Partial<LegerConfig>;
    const rawSubjects = Array.isArray(obj.subjects) ? obj.subjects : [];
    const looksLikeLegacyDefault =
      !obj.updatedAt &&
      rawSubjects.some(
        (s) =>
          s &&
          typeof s === 'object' &&
          (String(s.key || '').toUpperCase() === 'GKS' ||
            String(s.key || '').toUpperCase() === 'PJOK')
      );
    if (looksLikeLegacyDefault) {
      return cloneDefaultLegerConfig();
    }
    const seenSubjKeys = new Set<string>();
    const subjects: LegerSubjectConfigItem[] = rawSubjects
      .map((s, idx) => {
        if (!s || typeof s !== 'object') return null;
        const code = cleanStr(s.code, 24).toUpperCase();
        const label = cleanStr(s.label, 120);
        if (!code && !label) return null;
        let key = cleanStr(s.key, 48).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        if (!key) key = (code || `MAPEL_${idx + 1}`).replace(/[^A-Z0-9_]/g, '_');
        if (seenSubjKeys.has(key)) key = `${key}_${idx + 1}`;
        seenSubjKeys.add(key);
        return {
          key,
          code: code || key,
          label: label || code || key,
          enabled: s.enabled !== false,
        } satisfies LegerSubjectConfigItem;
      })
      .filter((x): x is LegerSubjectConfigItem => Boolean(x))
      .slice(0, 40);

    const rawEkskul = Array.isArray(obj.extracurriculars) ? obj.extracurriculars : [];
    const seenEkskulKeys = new Set<string>();
    const extracurriculars: LegerEkskulConfigItem[] = rawEkskul
      .map((e, idx) => {
        if (!e || typeof e !== 'object') return null;
        const label = cleanStr(e.label, 80);
        if (!label) return null;
        let key = cleanStr(e.key, 48).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        if (!key) key = label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || `EKSKUL_${idx + 1}`;
        if (seenEkskulKeys.has(key)) key = `${key}_${idx + 1}`;
        seenEkskulKeys.add(key);
        return {
          key,
          label,
          enabled: e.enabled !== false,
        } satisfies LegerEkskulConfigItem;
      })
      .filter((x): x is LegerEkskulConfigItem => Boolean(x))
      .slice(0, 25);

    const minRaw = Number(obj.minScore);
    const maxRaw = Number(obj.maxScore);
    const minScore = Number.isFinite(minRaw) ? Math.max(0, Math.min(99, Math.floor(minRaw))) : 0;
    const maxScore = Number.isFinite(maxRaw)
      ? Math.max(minScore + 1, Math.min(100, Math.ceil(maxRaw)))
      : 100;

    return {
      subjects: subjects.length > 0 ? subjects : cloneDefaultLegerConfig().subjects,
      extracurriculars:
        extracurriculars.length > 0
          ? extracurriculars
          : cloneDefaultLegerConfig().extracurriculars,
      minScore,
      maxScore,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
      updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    };
  }

  function emptySnapshot(): AcademicStoreSnapshot {
    return {
      teachingAssignments: [],
      learningMaterials: [],
      schedules: [],
      raporEntries: [],
      teachingJournals: [],
      dailyGradebooks: [],
      questionBank: [],
      teacherPortfolios: [],
      raporImportHistory: [],
      legerConfig: cloneDefaultLegerConfig(),
    };
  }

  function readAll(): AcademicStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return emptySnapshot();
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AcademicStoreSnapshot>;
      return {
        teachingAssignments: Array.isArray(parsed.teachingAssignments)
          ? parsed.teachingAssignments
          : [],
        learningMaterials: Array.isArray(parsed.learningMaterials)
          ? parsed.learningMaterials
          : [],
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
        raporEntries: Array.isArray(parsed.raporEntries) ? parsed.raporEntries : [],
        teachingJournals: Array.isArray(parsed.teachingJournals)
          ? parsed.teachingJournals
          : [],
        dailyGradebooks: Array.isArray(parsed.dailyGradebooks)
          ? parsed.dailyGradebooks
          : [],
        questionBank: Array.isArray(parsed.questionBank) ? parsed.questionBank : [],
        teacherPortfolios: Array.isArray(parsed.teacherPortfolios)
          ? parsed.teacherPortfolios
          : [],
        raporImportHistory: Array.isArray(parsed.raporImportHistory)
          ? sanitizeRaporImportHistory(parsed.raporImportHistory).history
          : [],
        legerConfig: parsed.legerConfig
          ? sanitizeLegerConfig(parsed.legerConfig)
          : cloneDefaultLegerConfig(),
      };
    } catch {
      return emptySnapshot();
    }
  }

  function writeAllAtomic(data: AcademicStoreSnapshot): void {
    ensureDir();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, dataFile);
  }

  function sanitizeRaporImportHistory(history: RaporImportBatchRecord[]): {
    history: RaporImportBatchRecord[];
    removedLegendRows: number;
  } {
    let removedLegendRows = 0;
    const cleaned = history.map((batch) => {
      const results = Array.isArray(batch.results) ? batch.results : [];
      const filtered = results.filter((r) => {
        const isGarbageLegend =
          !r.studentId &&
          !r.nisn &&
          !r.nis &&
          (r.scoreCount || 0) === 0 &&
          isLegerLegendRowText(r.namaSiswa);
        if (isGarbageLegend) {
          removedLegendRows += 1;
          return false;
        }
        return true;
      });
      if (filtered.length === results.length) {
        return batch;
      }
      const reindexed = filtered.map((r, idx) => ({
        ...r,
        rowIndex: idx + 1,
      }));
      const addedCount = reindexed.filter((r) => r.outcome === 'ADDED').length;
      const updatedCount = reindexed.filter((r) => r.outcome === 'UPDATED').length;
      const skippedCount = reindexed.filter((r) => r.outcome === 'SKIPPED').length;
      const failedCount = reindexed.filter((r) => r.outcome === 'FAILED').length;
      return {
        ...batch,
        results: reindexed,
        totalStudents: reindexed.length,
        addedCount,
        updatedCount,
        skippedCount,
        failedCount,
        successCount: addedCount + updatedCount,
      };
    });
    return { history: cleaned, removedLegendRows };
  }

  function compactRaporImportHistory(): { removedLegendRows: number } {
    if (!fs.existsSync(dataFile)) {
      return { removedLegendRows: 0 };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AcademicStoreSnapshot>;
      const rawHistory = Array.isArray(parsed.raporImportHistory)
        ? parsed.raporImportHistory
        : [];
      const { history, removedLegendRows } = sanitizeRaporImportHistory(rawHistory);
      if (removedLegendRows > 0) {
        const next: AcademicStoreSnapshot = {
          teachingAssignments: Array.isArray(parsed.teachingAssignments)
            ? parsed.teachingAssignments
            : [],
          learningMaterials: Array.isArray(parsed.learningMaterials)
            ? parsed.learningMaterials
            : [],
          schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
          raporEntries: Array.isArray(parsed.raporEntries) ? parsed.raporEntries : [],
          teachingJournals: Array.isArray(parsed.teachingJournals)
            ? parsed.teachingJournals
            : [],
          dailyGradebooks: Array.isArray(parsed.dailyGradebooks)
            ? parsed.dailyGradebooks
            : [],
          questionBank: Array.isArray(parsed.questionBank) ? parsed.questionBank : [],
          teacherPortfolios: Array.isArray(parsed.teacherPortfolios)
            ? parsed.teacherPortfolios
            : [],
          raporImportHistory: history,
          legerConfig: parsed.legerConfig
            ? sanitizeLegerConfig(parsed.legerConfig)
            : cloneDefaultLegerConfig(),
        };
        writeAllAtomic(next);
      }
      return { removedLegendRows };
    } catch {
      return { removedLegendRows: 0 };
    }
  }

  // --- Teaching Assignments ---
  function listTeachingAssignments(filters?: {
    academicYear?: string;
    semester?: string;
    teacherId?: string;
    rombel?: string;
  }): TeachingAssignmentRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const tid = cleanStr(filters?.teacherId, 128);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();

    return data.teachingAssignments
      .filter((item) => {
        if (ay && item.academicYear && item.academicYear !== ay) return false;
        if (sem && item.semester && item.semester !== sem) return false;
        if (tid && item.teacherId !== tid) return false;
        if (rombelKey && item.rombel.trim().toLowerCase() !== rombelKey) return false;
        return true;
      })
      .sort((a, b) => a.rombel.localeCompare(b.rombel, 'id') || a.teacherNameSnapshot.localeCompare(b.teacherNameSnapshot, 'id'));
  }

  function createTeachingAssignment(
    input: Partial<TeachingAssignmentInput>,
    teacherMeta: { name: string; nip: string }
  ): TeachingAssignmentRecord {
    const teacherId = cleanStr(input.teacherId, 128);
    const subjectName = cleanStr(input.subjectName, 160);
    if (!teacherId) {
      throw new AcademicStoreError(400, 'Guru / PTK wajib dipilih.');
    }
    if (!subjectName) {
      throw new AcademicStoreError(400, 'Mata pelajaran atau uraian tugas wajib diisi.');
    }

    const nowIso = new Date().toISOString();
    const record: TeachingAssignmentRecord = {
      id: `ta_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      teacherId,
      teacherNameSnapshot: cleanStr(teacherMeta.name, 160),
      teacherNipSnapshot: cleanStr(teacherMeta.nip, 40),
      roleType: sanitizeRoleType(input.roleType),
      subjectName,
      rombel: cleanStr(input.rombel, 80),
      weeklyHours: Math.max(0, Math.min(60, Number(input.weeklyHours) || 0)),
      skNumber: cleanStr(input.skNumber, 120),
      notes: cleanStr(input.notes, 400),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.teachingAssignments.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateTeachingAssignment(
    id: string,
    input: Partial<TeachingAssignmentInput>,
    teacherMeta?: { name: string; nip: string }
  ): TeachingAssignmentRecord {
    const data = readAll();
    const idx = data.teachingAssignments.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Data pembagian tugas tidak ditemukan.');
    }
    const existing = data.teachingAssignments[idx];
    const subjectName = cleanStr(input.subjectName ?? existing.subjectName, 160);
    if (!subjectName) {
      throw new AcademicStoreError(400, 'Mata pelajaran atau uraian tugas wajib diisi.');
    }

    const updated: TeachingAssignmentRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      teacherId: cleanStr(input.teacherId ?? existing.teacherId, 128) || existing.teacherId,
      teacherNameSnapshot: teacherMeta ? cleanStr(teacherMeta.name, 160) : existing.teacherNameSnapshot,
      teacherNipSnapshot: teacherMeta ? cleanStr(teacherMeta.nip, 40) : existing.teacherNipSnapshot,
      roleType: input.roleType ? sanitizeRoleType(input.roleType) : existing.roleType,
      subjectName,
      rombel: cleanStr(input.rombel ?? existing.rombel, 80),
      weeklyHours:
        input.weeklyHours !== undefined
          ? Math.max(0, Math.min(60, Number(input.weeklyHours) || 0))
          : existing.weeklyHours,
      skNumber: cleanStr(input.skNumber ?? existing.skNumber, 120),
      notes: cleanStr(input.notes ?? existing.notes, 400),
      updatedAt: new Date().toISOString(),
    };
    data.teachingAssignments[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteTeachingAssignment(id: string): boolean {
    const data = readAll();
    const before = data.teachingAssignments.length;
    data.teachingAssignments = data.teachingAssignments.filter((x) => x.id !== id);
    if (data.teachingAssignments.length === before) return false;
    writeAllAtomic(data);
    return true;
  }

  // --- Learning Materials (TP/ATP, Modul Ajar, Prota, Promes) ---
  function listLearningMaterials(filters?: {
    type?: string;
    academicYear?: string;
    semester?: string;
    teacherId?: string;
  }): LearningMaterialRecord[] {
    const data = readAll();
    const t = cleanStr(filters?.type, 40).toUpperCase();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const tid = cleanStr(filters?.teacherId, 128);

    return data.learningMaterials
      .filter((item) => {
        if (t && t !== 'ALL' && item.type !== t) return false;
        if (ay && item.academicYear && item.academicYear !== ay) return false;
        if (sem && item.semester && item.semester !== sem) return false;
        if (tid && item.teacherId !== tid) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function getLearningMaterialById(id: string): LearningMaterialRecord | null {
    return readAll().learningMaterials.find((x) => x.id === id) || null;
  }

  function createLearningMaterial(
    input: Partial<LearningMaterialInput>,
    teacherName: string
  ): LearningMaterialRecord {
    const title = cleanStr(input.title, 200);
    const subjectName = cleanStr(input.subjectName, 160);
    const teacherId = cleanStr(input.teacherId, 128);
    if (!title || !subjectName || !teacherId) {
      throw new AcademicStoreError(
        400,
        'Judul perangkat, mata pelajaran, dan nama guru wajib diisi.'
      );
    }

    const nowIso = new Date().toISOString();
    const record: LearningMaterialRecord = {
      id: `lm_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      type: sanitizeMaterialType(input.type),
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160),
      subjectName,
      phaseOrClass: cleanStr(input.phaseOrClass, 80),
      title,
      summary: cleanStr(input.summary, 1500),
      objectives: cleanStr(input.objectives, 2500),
      contentOutline: cleanStr(input.contentOutline, 4000),
      allocationHours: Math.max(0, Math.min(500, Number(input.allocationHours) || 0)),
      approvalStatus: sanitizeMaterialStatus(input.approvalStatus),
      approvalNote: cleanStr(input.approvalNote, 500),
      approvedBy: '',
      approvedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.learningMaterials.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateLearningMaterial(
    id: string,
    input: Partial<LearningMaterialInput>,
    options?: {
      teacherName?: string;
      approverName?: string;
      canApprove?: boolean;
    }
  ): LearningMaterialRecord {
    const data = readAll();
    const idx = data.learningMaterials.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Perangkat pembelajaran tidak ditemukan.');
    }
    const existing = data.learningMaterials[idx];
    const nextStatus = input.approvalStatus
      ? sanitizeMaterialStatus(input.approvalStatus)
      : existing.approvalStatus;

    if (
      (nextStatus === 'DISETUJUI' || nextStatus === 'REVISI') &&
      existing.approvalStatus !== nextStatus &&
      !options?.canApprove
    ) {
      throw new AcademicStoreError(
        403,
        'Hanya Kepala Sekolah atau Operator yang dapat menyetujui/meminta revisi perangkat.'
      );
    }

    const nowIso = new Date().toISOString();
    const updated: LearningMaterialRecord = {
      ...existing,
      type: input.type ? sanitizeMaterialType(input.type) : existing.type,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      teacherId: cleanStr(input.teacherId ?? existing.teacherId, 128) || existing.teacherId,
      teacherNameSnapshot: options?.teacherName
        ? cleanStr(options.teacherName, 160)
        : existing.teacherNameSnapshot,
      subjectName: cleanStr(input.subjectName ?? existing.subjectName, 160) || existing.subjectName,
      phaseOrClass: cleanStr(input.phaseOrClass ?? existing.phaseOrClass, 80),
      title: cleanStr(input.title ?? existing.title, 200) || existing.title,
      summary: cleanStr(input.summary ?? existing.summary, 1500),
      objectives: cleanStr(input.objectives ?? existing.objectives, 2500),
      contentOutline: cleanStr(input.contentOutline ?? existing.contentOutline, 4000),
      allocationHours:
        input.allocationHours !== undefined
          ? Math.max(0, Math.min(500, Number(input.allocationHours) || 0))
          : existing.allocationHours,
      approvalStatus: nextStatus,
      approvalNote: cleanStr(input.approvalNote ?? existing.approvalNote, 500),
      approvedBy:
        nextStatus === 'DISETUJUI'
          ? options?.approverName || existing.approvedBy || 'Kepala Sekolah'
          : existing.approvedBy,
      approvedAt:
        nextStatus === 'DISETUJUI'
          ? existing.approvedAt || nowIso
          : nextStatus === 'DRAFT' || nextStatus === 'DIAJUKAN'
            ? null
            : existing.approvedAt,
      updatedAt: nowIso,
    };

    data.learningMaterials[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteLearningMaterial(id: string): boolean {
    const data = readAll();
    const before = data.learningMaterials.length;
    data.learningMaterials = data.learningMaterials.filter((x) => x.id !== id);
    if (data.learningMaterials.length === before) return false;
    writeAllAtomic(data);
    return true;
  }

  // --- Lesson Schedules ---
  function listSchedules(filters?: {
    academicYear?: string;
    semester?: string;
    rombel?: string;
    teacherId?: string;
  }): LessonScheduleRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();
    const tid = cleanStr(filters?.teacherId, 128);

    return data.schedules
      .filter((item) => {
        if (ay && item.academicYear && item.academicYear !== ay) return false;
        if (sem && item.semester && item.semester !== sem) return false;
        if (rombelKey && item.rombel.trim().toLowerCase() !== rombelKey) return false;
        if (tid && item.teacherId !== tid) return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.dayOfWeek - b.dayOfWeek ||
          a.periodOrder - b.periodOrder ||
          a.startTime.localeCompare(b.startTime)
      );
  }

  function createSchedule(
    input: Partial<LessonScheduleInput>,
    teacherName: string
  ): LessonScheduleRecord {
    const rombel = cleanStr(input.rombel, 80);
    const subjectName = cleanStr(input.subjectName, 160);
    const teacherId = cleanStr(input.teacherId, 128);
    if (!rombel || !subjectName || !teacherId) {
      throw new AcademicStoreError(400, 'Rombel, mata pelajaran, dan guru wajib diisi.');
    }

    const dayOfWeek = Math.max(1, Math.min(6, Number(input.dayOfWeek) || 1));
    const periodOrder = Math.max(1, Math.min(12, Number(input.periodOrder) || 1));
    const nowIso = new Date().toISOString();

    const record: LessonScheduleRecord = {
      id: `sch_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      rombel,
      dayOfWeek,
      periodOrder,
      startTime: cleanStr(input.startTime, 10) || '07:00',
      endTime: cleanStr(input.endTime, 10) || '07:35',
      subjectName,
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160),
      roomName: cleanStr(input.roomName, 80),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.schedules.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateSchedule(
    id: string,
    input: Partial<LessonScheduleInput>,
    teacherName?: string
  ): LessonScheduleRecord {
    const data = readAll();
    const idx = data.schedules.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Jadwal pelajaran tidak ditemukan.');
    }
    const existing = data.schedules[idx];
    const updated: LessonScheduleRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      rombel: cleanStr(input.rombel ?? existing.rombel, 80) || existing.rombel,
      dayOfWeek:
        input.dayOfWeek !== undefined
          ? Math.max(1, Math.min(6, Number(input.dayOfWeek) || 1))
          : existing.dayOfWeek,
      periodOrder:
        input.periodOrder !== undefined
          ? Math.max(1, Math.min(12, Number(input.periodOrder) || 1))
          : existing.periodOrder,
      startTime: cleanStr(input.startTime ?? existing.startTime, 10) || existing.startTime,
      endTime: cleanStr(input.endTime ?? existing.endTime, 10) || existing.endTime,
      subjectName: cleanStr(input.subjectName ?? existing.subjectName, 160) || existing.subjectName,
      teacherId: cleanStr(input.teacherId ?? existing.teacherId, 128) || existing.teacherId,
      teacherNameSnapshot: teacherName
        ? cleanStr(teacherName, 160)
        : existing.teacherNameSnapshot,
      roomName: cleanStr(input.roomName ?? existing.roomName, 80),
      updatedAt: new Date().toISOString(),
    };
    data.schedules[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteSchedule(id: string): boolean {
    const data = readAll();
    const before = data.schedules.length;
    data.schedules = data.schedules.filter((x) => x.id !== id);
    if (data.schedules.length === before) return false;
    writeAllAtomic(data);
    return true;
  }

  // --- e-Rapor ---
  function listRaporEntries(filters?: {
    academicYear?: string;
    semester?: string;
    rombel?: string;
    studentId?: string;
  }): StudentRaporRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();
    const sid = cleanStr(filters?.studentId, 128);

    return data.raporEntries.filter((r) => {
      if (ay && r.academicYear !== ay) return false;
      if (sem && r.semester !== sem) return false;
      if (rombelKey && r.rombel.trim().toLowerCase() !== rombelKey) return false;
      if (sid && r.studentId !== sid) return false;
      return true;
    });
  }

  function upsertRaporEntry(params: {
    studentId: string;
    academicYear: string;
    semester: SchoolSemester;
    rombel: string;
    subjects: Array<Partial<RaporSubjectScore>>;
    attendanceSnapshot?: RaporAttendanceSnapshot;
    extracurricularScores?: RaporExtracurricularScore[];
    kokurikulerNote?: string;
    homeroomNote?: string;
    promotionStatus?: RaporPromotionStatus;
    updatedBy: string;
  }): StudentRaporRecord {
    const studentId = cleanStr(params.studentId, 128);
    const academicYear = cleanStr(params.academicYear, 40) || '2026/2027';
    const semester = sanitizeSemester(params.semester);
    if (!studentId) {
      throw new AcademicStoreError(400, 'ID siswa wajib diisi.');
    }

    const cleanSubjects: RaporSubjectScore[] = (Array.isArray(params.subjects) ? params.subjects : [])
      .map((s) => {
        const subjectName = cleanStr(s.subjectName, 160);
        if (!subjectName) return null;
        const formative = sanitizeScoreNum(s.formativeScore);
        const summative = sanitizeScoreNum(s.summativeScore);
        let finalScore = sanitizeScoreNum(s.finalScore);
        if (finalScore === null && (formative !== null || summative !== null)) {
          if (formative !== null && summative !== null) {
            finalScore = Math.round(((formative + summative) / 2) * 10) / 10;
          } else {
            finalScore = formative ?? summative;
          }
        }
        return {
          subjectName,
          ...(cleanStr(s.subjectCode, 24) ? { subjectCode: cleanStr(s.subjectCode, 24) } : {}),
          ...(cleanStr(s.subjectKey, 48) ? { subjectKey: cleanStr(s.subjectKey, 48) } : {}),
          teacherId: cleanStr(s.teacherId, 128),
          formativeScore: formative,
          summativeScore: summative,
          finalScore,
          predicate: cleanStr(s.predicate, 10) || computePredicate(finalScore),
          competencyDesc: cleanStr(s.competencyDesc, 600),
        } satisfies RaporSubjectScore;
      })
      .filter((x): x is RaporSubjectScore => Boolean(x));

    const data = readAll();
    const idx = data.raporEntries.findIndex(
      (r) =>
        r.studentId === studentId &&
        r.academicYear === academicYear &&
        r.semester === semester
    );
    const existing = idx >= 0 ? data.raporEntries[idx] : null;

    const cleanAttSnapshot: RaporAttendanceSnapshot | undefined =
      params.attendanceSnapshot
        ? {
            sakit:
              params.attendanceSnapshot.sakit !== null &&
              params.attendanceSnapshot.sakit !== undefined &&
              Number.isFinite(Number(params.attendanceSnapshot.sakit))
                ? Math.max(0, Math.floor(Number(params.attendanceSnapshot.sakit)))
                : null,
            izin:
              params.attendanceSnapshot.izin !== null &&
              params.attendanceSnapshot.izin !== undefined &&
              Number.isFinite(Number(params.attendanceSnapshot.izin))
                ? Math.max(0, Math.floor(Number(params.attendanceSnapshot.izin)))
                : null,
            alpa:
              params.attendanceSnapshot.alpa !== null &&
              params.attendanceSnapshot.alpa !== undefined &&
              Number.isFinite(Number(params.attendanceSnapshot.alpa))
                ? Math.max(0, Math.floor(Number(params.attendanceSnapshot.alpa)))
                : null,
          }
        : existing?.attendanceSnapshot;

    const cleanEkskulScores: RaporExtracurricularScore[] | undefined =
      Array.isArray(params.extracurricularScores)
        ? params.extracurricularScores
            .map((e) => ({
              ...(cleanStr(e.key, 48) ? { key: cleanStr(e.key, 48).toUpperCase() } : {}),
              name: cleanStr(e.name, 80),
              predicate: cleanStr(e.predicate, 10).toUpperCase(),
            }))
            .filter((e) => e.name)
        : existing?.extracurricularScores;

    const nowIso = new Date().toISOString();
    const record: StudentRaporRecord = {
      id: existing
        ? existing.id
        : `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      studentId,
      academicYear,
      semester,
      rombel: cleanStr(params.rombel, 80),
      subjects: cleanSubjects,
      ...(cleanAttSnapshot ? { attendanceSnapshot: cleanAttSnapshot } : {}),
      ...(cleanEkskulScores && cleanEkskulScores.length > 0
        ? { extracurricularScores: cleanEkskulScores }
        : {}),
      ...(existing?.importBatchId ? { importBatchId: existing.importBatchId } : {}),
      ...(existing?.validationStatus ? { validationStatus: existing.validationStatus } : {}),
      ...(existing?.validationMessage ? { validationMessage: existing.validationMessage } : {}),
      ...(existing?.unmatchedStudent ? { unmatchedStudent: existing.unmatchedStudent } : {}),
      kokurikulerNote: cleanStr(params.kokurikulerNote, 1000),
      homeroomNote: cleanStr(params.homeroomNote, 1000),
      promotionStatus: sanitizePromotionStatus(params.promotionStatus),
      updatedBy: cleanStr(params.updatedBy, 120) || 'Wali Kelas',
      updatedAt: nowIso,
    };

    if (idx >= 0) {
      data.raporEntries[idx] = record;
    } else {
      data.raporEntries.push(record);
    }
    writeAllAtomic(data);
    return record;
  }

  // --- Leger Config & Import Rapor ---
  function getLegerConfig(): LegerConfig {
    return readAll().legerConfig || cloneDefaultLegerConfig();
  }

  function saveLegerConfig(input: Partial<LegerConfig>, actorName: string): LegerConfig {
    const data = readAll();
    const next = sanitizeLegerConfig({
      ...input,
      updatedAt: new Date().toISOString(),
      updatedBy: cleanStr(actorName, 120) || 'Operator',
    });
    data.legerConfig = next;
    writeAllAtomic(data);
    return next;
  }

  function listRaporImportBatches(filters?: {
    academicYear?: string;
    semester?: string;
    rombel?: string;
  }): RaporImportBatchRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();
    return (data.raporImportHistory || [])
      .filter((b) => {
        if (ay && b.academicYear !== ay) return false;
        if (sem && b.semester !== sem) return false;
        if (rombelKey && b.rombel.trim().toLowerCase() !== rombelKey) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function getRaporImportBatchById(id: string): RaporImportBatchRecord | null {
    const batchId = cleanStr(id, 128);
    if (!batchId) return null;
    return (readAll().raporImportHistory || []).find((b) => b.id === batchId) || null;
  }

  function commitRaporImportBatch(params: {
    fileName: string;
    academicYear: string;
    semester: SchoolSemester;
    rombel: string;
    conflictMode: RaporImportConflictMode;
    actorName: string;
    actorUsername: string;
    items: Array<{
      rowIndex: number;
      excelRowNumber: number;
      studentId: string | null;
      namaSiswa: string;
      nisn: string;
      nis: string;
      rombel: string;
      scores: Record<string, number | null>;
      attendance: RaporAttendanceSnapshot;
      extracurriculars: Record<string, string>;
      errorReason?: string;
    }>;
  }): RaporImportBatchRecord {
    const data = readAll();
    const config = data.legerConfig || cloneDefaultLegerConfig();
    const academicYear = cleanStr(params.academicYear, 40) || '2026/2027';
    const semester = sanitizeSemester(params.semester);
    const defaultRombel = cleanStr(params.rombel, 80);
    const conflictMode: RaporImportConflictMode =
      params.conflictMode === 'UPDATE_EXISTING' || params.conflictMode === 'SKIP_EXISTING'
        ? params.conflictMode
        : 'ADD_NEW';

    const nowIso = new Date().toISOString();
    const batchId = `imp_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const actorName = cleanStr(params.actorName, 120) || 'Operator';
    const actorUsername = cleanStr(params.actorUsername, 80) || 'operator';

    const subjectMetaByKey = new Map(config.subjects.map((s) => [s.key, s]));
    const ekskulMetaByKey = new Map(config.extracurriculars.map((e) => [e.key, e]));

    const previousSnapshots: RaporImportSnapshotEntry[] = [];
    const snapshottedStudentIds = new Set<string>();
    const results: RaporImportResultRow[] = [];

    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let totalScoresImported = 0;

    for (const item of params.items) {
      const cleanScores: Record<string, number | null> = {};
      let rowScoreCount = 0;
      for (const [key, val] of Object.entries(item.scores || {})) {
        if (val === null || val === undefined) {
          cleanScores[key] = null;
        } else {
          const n = Number(val);
          if (Number.isFinite(n)) {
            cleanScores[key] = Math.round(n * 10) / 10;
            rowScoreCount++;
          } else {
            cleanScores[key] = null;
          }
        }
      }

      const cleanAtt: RaporAttendanceSnapshot = {
        sakit:
          item.attendance?.sakit !== null &&
          item.attendance?.sakit !== undefined &&
          Number.isFinite(Number(item.attendance.sakit))
            ? Math.max(0, Math.floor(Number(item.attendance.sakit)))
            : null,
        izin:
          item.attendance?.izin !== null &&
          item.attendance?.izin !== undefined &&
          Number.isFinite(Number(item.attendance.izin))
            ? Math.max(0, Math.floor(Number(item.attendance.izin)))
            : null,
        alpa:
          item.attendance?.alpa !== null &&
          item.attendance?.alpa !== undefined &&
          Number.isFinite(Number(item.attendance.alpa))
            ? Math.max(0, Math.floor(Number(item.attendance.alpa)))
            : null,
      };

      const cleanEkskul: Record<string, string> = {};
      for (const [k, v] of Object.entries(item.extracurriculars || {})) {
        const up = cleanStr(v, 10).toUpperCase();
        if (up) cleanEkskul[k] = up;
      }

      const targetRombel = cleanStr(item.rombel, 80) || defaultRombel;
      const isGuruBlock =
        Boolean(item.errorReason) &&
        /bukan kelas binaan/i.test(item.errorReason || '');
      const hasAnyData =
        rowScoreCount > 0 ||
        cleanAtt.sakit !== null ||
        cleanAtt.izin !== null ||
        cleanAtt.alpa !== null ||
        Object.keys(cleanEkskul).length > 0;
      const cleanNama = cleanStr(item.namaSiswa, 160);
      const cleanNisn = cleanStr(item.nisn, 30);
      const cleanNis = cleanStr(item.nis, 30);

      // If student is not found in DB (or has name mismatch) and has a real name + data,
      // STILL save into raporEntries as an INVALID entry so grades aren't lost and operator is prompted to update DB.
      if (item.errorReason || !item.studentId) {
        const canSaveAsInvalid =
          !isGuruBlock &&
          Boolean(cleanNama) &&
          !isLegerLegendRowText(cleanNama) &&
          (hasAnyData || Boolean(cleanNisn) || Boolean(cleanNis));

        if (canSaveAsInvalid) {
          const invalidStudentId = item.studentId
            ? item.studentId
            : buildUnlinkedStudentId({
                namaSiswa: cleanNama,
                nisn: cleanNisn,
                nis: cleanNis,
                rombel: targetRombel,
              });
          const invalidMsg = item.studentId
            ? cleanStr(item.errorReason || `Data ${cleanNama} bermasalah, silahkan periksa database.`, 260)
            : `Nama ${cleanNama} tidak ada dalam database, silahkan update database`;

          const subjectsArr: RaporSubjectScore[] = [];
          for (const [k, score] of Object.entries(cleanScores)) {
            if (score === null) continue;
            const meta = subjectMetaByKey.get(k);
            subjectsArr.push({
              subjectKey: k,
              subjectCode: meta?.code || k,
              subjectName: meta?.label || k,
              teacherId: '',
              formativeScore: null,
              summativeScore: score,
              finalScore: score,
              predicate: computePredicate(score),
              competencyDesc: '',
            });
          }
          const ekskulArr: RaporExtracurricularScore[] = Object.entries(cleanEkskul).map(
            ([k, pred]) => ({
              key: k,
              name: ekskulMetaByKey.get(k)?.label || k,
              predicate: pred,
            })
          );
          const attSnap =
            cleanAtt.sakit !== null || cleanAtt.izin !== null || cleanAtt.alpa !== null
              ? cleanAtt
              : undefined;

          // Do not overwrite an existing VALID record with a mismatched-name row
          const exInvalidIdx = data.raporEntries.findIndex(
            (r) =>
              r.studentId === invalidStudentId &&
              r.academicYear === academicYear &&
              r.semester === semester
          );
          const exRecord = exInvalidIdx >= 0 ? data.raporEntries[exInvalidIdx] : null;
          if (!exRecord || exRecord.validationStatus === 'INVALID' || isUnlinkedStudentId(invalidStudentId)) {
            const invalidRecord: StudentRaporRecord = {
              id: exRecord ? exRecord.id : `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
              studentId: invalidStudentId,
              academicYear,
              semester,
              rombel: targetRombel || exRecord?.rombel || '',
              subjects: subjectsArr,
              ...(attSnap ? { attendanceSnapshot: attSnap } : {}),
              ...(ekskulArr.length > 0 ? { extracurricularScores: ekskulArr } : {}),
              importBatchId: batchId,
              validationStatus: 'INVALID',
              validationMessage: invalidMsg,
              unmatchedStudent: {
                namaSiswa: cleanNama,
                nisn: cleanNisn,
                nis: cleanNis,
                rombel: targetRombel || exRecord?.rombel || '',
              },
              kokurikulerNote: exRecord?.kokurikulerNote || '',
              homeroomNote: exRecord?.homeroomNote || '',
              promotionStatus: exRecord?.promotionStatus || 'BELUM_DITETAPKAN',
              updatedBy: actorName,
              updatedAt: nowIso,
            };
            if (exInvalidIdx >= 0) {
              data.raporEntries[exInvalidIdx] = invalidRecord;
            } else {
              data.raporEntries.push(invalidRecord);
            }
          }
          totalScoresImported += rowScoreCount;
        }

        failedCount++;
        results.push({
          rowIndex: item.rowIndex,
          excelRowNumber: item.excelRowNumber,
          studentId: item.studentId,
          namaSiswa: cleanNama,
          nisn: cleanNisn,
          nis: cleanNis,
          rombel: targetRombel,
          outcome: 'FAILED',
          reason: canSaveAsInvalid
            ? `Dimasukkan sebagai INVALID — Nama ${cleanNama} tidak ada dalam database, silahkan update database.`
            : cleanStr(item.errorReason || 'Siswa tidak ditemukan di database.', 260),
          scoreCount: rowScoreCount,
          scores: cleanScores,
          attendance: cleanAtt,
          extracurriculars: cleanEkskul,
        });
        continue;
      }

      const studentId = item.studentId;
      const existingIdx = data.raporEntries.findIndex(
        (r) =>
          r.studentId === studentId &&
          r.academicYear === academicYear &&
          r.semester === semester
      );
      const existing = existingIdx >= 0 ? data.raporEntries[existingIdx] : null;

      if (existing && (conflictMode === 'ADD_NEW' || conflictMode === 'SKIP_EXISTING')) {
        skippedCount++;
        results.push({
          rowIndex: item.rowIndex,
          excelRowNumber: item.excelRowNumber,
          studentId,
          namaSiswa: cleanStr(item.namaSiswa, 160),
          nisn: cleanStr(item.nisn, 30),
          nis: cleanStr(item.nis, 30),
          rombel: targetRombel,
          outcome: 'SKIPPED',
          reason:
            conflictMode === 'ADD_NEW'
              ? 'Nilai sudah ada (mode: Tambahkan data baru saja).'
              : 'Dilewati karena data siswa sudah ada pada periode ini.',
          scoreCount: 0,
          scores: cleanScores,
          attendance: cleanAtt,
          extracurriculars: cleanEkskul,
        });
        continue;
      }

      // Snapshot prior record once per student before mutation for rollback
      if (!snapshottedStudentIds.has(studentId)) {
        snapshottedStudentIds.add(studentId);
        previousSnapshots.push({
          studentId,
          academicYear,
          semester,
          previousRecord: existing ? JSON.parse(JSON.stringify(existing)) : null,
        });
      }

      // Build merged subjects array (preserving non-imported subjects and never turning blank into 0)
      const mergedSubjects: RaporSubjectScore[] = existing
        ? existing.subjects.map((s) => ({ ...s }))
        : [];

      for (const [key, score] of Object.entries(cleanScores)) {
        const meta = subjectMetaByKey.get(key);
        const subjectLabel = meta?.label || key;
        const subjectCode = meta?.code || key;

        // Match by subjectKey first (prevents duplicate 'BI' collision!), then by subjectName if legacy entry
        let sIdx = mergedSubjects.findIndex(
          (s) => s.subjectKey && s.subjectKey.toUpperCase() === key.toUpperCase()
        );
        if (sIdx < 0) {
          sIdx = mergedSubjects.findIndex(
            (s) =>
              !s.subjectKey &&
              s.subjectName.trim().toLowerCase() === subjectLabel.trim().toLowerCase()
          );
        }

        if (score === null) {
          // Blank cell: NEVER coerce to 0! If updating, leave existing untouched.
          continue;
        }

        const pred = computePredicate(score);
        if (sIdx >= 0) {
          mergedSubjects[sIdx] = {
            ...mergedSubjects[sIdx],
            subjectKey: key,
            subjectCode,
            subjectName: mergedSubjects[sIdx].subjectName || subjectLabel,
            finalScore: score,
            summativeScore:
              mergedSubjects[sIdx].summativeScore === null
                ? score
                : mergedSubjects[sIdx].summativeScore,
            predicate: pred,
          };
        } else {
          mergedSubjects.push({
            subjectKey: key,
            subjectCode,
            subjectName: subjectLabel,
            teacherId: '',
            formativeScore: null,
            summativeScore: score,
            finalScore: score,
            predicate: pred,
            competencyDesc: '',
          });
        }
      }

      const hasAnyAtt =
        cleanAtt.sakit !== null || cleanAtt.izin !== null || cleanAtt.alpa !== null;
      const mergedAttendance: RaporAttendanceSnapshot | undefined = hasAnyAtt
        ? {
            sakit: cleanAtt.sakit ?? existing?.attendanceSnapshot?.sakit ?? null,
            izin: cleanAtt.izin ?? existing?.attendanceSnapshot?.izin ?? null,
            alpa: cleanAtt.alpa ?? existing?.attendanceSnapshot?.alpa ?? null,
          }
        : existing?.attendanceSnapshot;

      const ekskulMap = new Map<string, RaporExtracurricularScore>();
      if (existing?.extracurricularScores) {
        for (const e of existing.extracurricularScores) {
          ekskulMap.set((e.key || e.name).toUpperCase(), { ...e });
        }
      }
      for (const [k, pred] of Object.entries(cleanEkskul)) {
        const meta = ekskulMetaByKey.get(k);
        ekskulMap.set(k.toUpperCase(), {
          key: k,
          name: meta?.label || k,
          predicate: pred,
        });
      }
      const mergedEkskul = Array.from(ekskulMap.values());

      const nextRecord: StudentRaporRecord = {
        id: existing
          ? existing.id
          : `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        studentId,
        academicYear,
        semester,
        rombel: targetRombel || existing?.rombel || '',
        subjects: mergedSubjects,
        ...(mergedAttendance ? { attendanceSnapshot: mergedAttendance } : {}),
        ...(mergedEkskul.length > 0 ? { extracurricularScores: mergedEkskul } : {}),
        importBatchId: batchId,
        kokurikulerNote: existing?.kokurikulerNote || '',
        homeroomNote: existing?.homeroomNote || '',
        promotionStatus: existing?.promotionStatus || 'BELUM_DITETAPKAN',
        updatedBy: actorName,
        updatedAt: nowIso,
      };

      if (existingIdx >= 0) {
        data.raporEntries[existingIdx] = nextRecord;
        updatedCount++;
        results.push({
          rowIndex: item.rowIndex,
          excelRowNumber: item.excelRowNumber,
          studentId,
          namaSiswa: cleanStr(item.namaSiswa, 160),
          nisn: cleanStr(item.nisn, 30),
          nis: cleanStr(item.nis, 30),
          rombel: nextRecord.rombel,
          outcome: 'UPDATED',
          reason: `Nilai diperbarui (${rowScoreCount} nilai mapel).`,
          scoreCount: rowScoreCount,
          scores: cleanScores,
          attendance: cleanAtt,
          extracurriculars: cleanEkskul,
        });
      } else {
        data.raporEntries.push(nextRecord);
        addedCount++;
        results.push({
          rowIndex: item.rowIndex,
          excelRowNumber: item.excelRowNumber,
          studentId,
          namaSiswa: cleanStr(item.namaSiswa, 160),
          nisn: cleanStr(item.nisn, 30),
          nis: cleanStr(item.nis, 30),
          rombel: nextRecord.rombel,
          outcome: 'ADDED',
          reason: `Data baru ditambahkan (${rowScoreCount} nilai mapel).`,
          scoreCount: rowScoreCount,
          scores: cleanScores,
          attendance: cleanAtt,
          extracurriculars: cleanEkskul,
        });
      }
      totalScoresImported += rowScoreCount;
    }

    const batch: RaporImportBatchRecord = {
      id: batchId,
      createdAt: nowIso,
      updatedAt: nowIso,
      fileName: cleanStr(params.fileName, 180) || 'leger-nilai.xlsx',
      academicYear,
      semester,
      rombel: defaultRombel || 'Multi-Kelas',
      conflictMode,
      actorName,
      actorUsername,
      totalStudents: params.items.length,
      addedCount,
      updatedCount,
      skippedCount,
      failedCount,
      successCount: addedCount + updatedCount,
      totalScoresImported,
      status: 'SELESAI',
      rolledBackAt: null,
      rolledBackBy: null,
      results,
      previousSnapshots,
    };

    const history = Array.isArray(data.raporImportHistory)
      ? data.raporImportHistory
      : [];
    // Keep up to 1000 latest import batches (27+ years of 18 classes x 2 semesters)
    data.raporImportHistory = [batch, ...history].slice(0, 1000);
    writeAllAtomic(data);
    return batch;
  }

  function rollbackRaporImportBatch(
    batchId: string,
    actorName: string
  ): { batch: RaporImportBatchRecord; restoredCount: number; removedCount: number; skippedDueToLaterEdit: number } {
    const data = readAll();
    const history = Array.isArray(data.raporImportHistory)
      ? data.raporImportHistory
      : [];
    const idx = history.findIndex((b) => b.id === batchId);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Riwayat import tidak ditemukan.');
    }
    const batch = history[idx];
    if (batch.status === 'DIBATALKAN') {
      throw new AcademicStoreError(400, 'Import ini sudah pernah dibatalkan sebelumnya.');
    }

    let restoredCount = 0;
    let removedCount = 0;
    let skippedDueToLaterEdit = 0;

    for (const snap of batch.previousSnapshots || []) {
      const rIdx = data.raporEntries.findIndex(
        (r) =>
          r.studentId === snap.studentId &&
          r.academicYear === snap.academicYear &&
          r.semester === snap.semester
      );
      if (rIdx >= 0) {
        const cur = data.raporEntries[rIdx];
        // Safety check: do not overwrite if a later batch or manual edit modified this record
        if (cur.importBatchId !== batch.id || cur.updatedAt !== batch.createdAt) {
          skippedDueToLaterEdit++;
          continue;
        }
        if (snap.previousRecord) {
          data.raporEntries[rIdx] = snap.previousRecord;
          restoredCount++;
        } else {
          data.raporEntries.splice(rIdx, 1);
          removedCount++;
        }
      }
    }

    const nowIso = new Date().toISOString();
    const updatedBatch: RaporImportBatchRecord = {
      ...batch,
      status: 'DIBATALKAN',
      rolledBackAt: nowIso,
      rolledBackBy: cleanStr(actorName, 120) || 'Operator',
      updatedAt: nowIso,
    };
    history[idx] = updatedBatch;
    data.raporImportHistory = history;
    writeAllAtomic(data);
    return {
      batch: updatedBatch,
      restoredCount,
      removedCount,
      skippedDueToLaterEdit,
    };
  }

  // --- Teaching Journals (Jurnal Mengajar Harian) ---
  function listTeachingJournals(filters?: {
    academicYear?: string;
    semester?: string;
    teacherId?: string;
    rombel?: string;
    month?: string; // YYYY-MM
  }): TeachingJournalRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const tid = cleanStr(filters?.teacherId, 128);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();
    const month = cleanStr(filters?.month, 10);

    return (data.teachingJournals || [])
      .filter((item) => {
        if (ay && item.academicYear !== ay) return false;
        if (sem && item.semester !== sem) return false;
        if (tid && item.teacherId !== tid) return false;
        if (rombelKey && item.rombel.trim().toLowerCase() !== rombelKey) return false;
        if (month && !item.date.startsWith(month)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          a.periodStart - b.periodStart ||
          b.updatedAt.localeCompare(a.updatedAt)
      );
  }

  function getTeachingJournalById(id: string): TeachingJournalRecord | null {
    return (readAll().teachingJournals || []).find((x) => x.id === id) || null;
  }

  function createTeachingJournal(
    input: Partial<TeachingJournalInput>,
    teacherName: string,
    canApprove = false
  ): TeachingJournalRecord {
    const teacherId = cleanStr(input.teacherId, 128);
    const rombel = cleanStr(input.rombel, 80);
    const subjectName = cleanStr(input.subjectName, 160);
    const topic = cleanStr(input.topic, 300);
    const date = cleanStr(input.date, 20);
    if (!teacherId || !rombel || !subjectName || !topic || !date) {
      throw new AcademicStoreError(
        400,
        'Tanggal, rombel, mata pelajaran, materi pokok, dan guru wajib diisi.'
      );
    }

    const periodStart = Math.max(1, Math.min(12, Number(input.periodStart) || 1));
    const periodEnd = Math.max(periodStart, Math.min(12, Number(input.periodEnd) || periodStart));
    const status = canApprove ? sanitizeJournalStatus(input.status) : 'TERCATAT';
    const nowIso = new Date().toISOString();

    const record: TeachingJournalRecord = {
      id: `jrn_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      date,
      periodStart,
      periodEnd,
      rombel,
      subjectName,
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160),
      topic,
      learningObjective: cleanStr(input.learningObjective, 1000),
      teachingMethod: cleanStr(input.teachingMethod, 300),
      hadirCount: Math.max(0, Math.min(100, Number(input.hadirCount) || 0)),
      sakitCount: Math.max(0, Math.min(100, Number(input.sakitCount) || 0)),
      izinCount: Math.max(0, Math.min(100, Number(input.izinCount) || 0)),
      alpaCount: Math.max(0, Math.min(100, Number(input.alpaCount) || 0)),
      reflection: cleanStr(input.reflection, 1500),
      followUp: cleanStr(input.followUp, 1000),
      status,
      supervisorNote: canApprove ? cleanStr(input.supervisorNote, 500) : '',
      verifiedBy: '',
      verifiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.teachingJournals = [...(data.teachingJournals || []), record];
    writeAllAtomic(data);
    return record;
  }

  function updateTeachingJournal(
    id: string,
    input: Partial<TeachingJournalInput>,
    options?: {
      teacherName?: string;
      approverName?: string;
      canApprove?: boolean;
    }
  ): TeachingJournalRecord {
    const data = readAll();
    const list = data.teachingJournals || [];
    const idx = list.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Jurnal mengajar tidak ditemukan.');
    }
    const existing = list[idx];
    const nextStatus = input.status
      ? sanitizeJournalStatus(input.status)
      : existing.status;

    if (
      nextStatus === 'DIVERIFIKASI_KS' &&
      existing.status !== 'DIVERIFIKASI_KS' &&
      !options?.canApprove
    ) {
      throw new AcademicStoreError(
        403,
        'Hanya Kepala Sekolah atau Operator yang dapat memverifikasi jurnal mengajar.'
      );
    }

    const periodStart =
      input.periodStart !== undefined
        ? Math.max(1, Math.min(12, Number(input.periodStart) || 1))
        : existing.periodStart;
    const periodEnd =
      input.periodEnd !== undefined
        ? Math.max(periodStart, Math.min(12, Number(input.periodEnd) || periodStart))
        : Math.max(periodStart, existing.periodEnd);

    const nowIso = new Date().toISOString();
    const updated: TeachingJournalRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      date: cleanStr(input.date ?? existing.date, 20) || existing.date,
      periodStart,
      periodEnd,
      rombel: cleanStr(input.rombel ?? existing.rombel, 80) || existing.rombel,
      subjectName: cleanStr(input.subjectName ?? existing.subjectName, 160) || existing.subjectName,
      teacherId: cleanStr(input.teacherId ?? existing.teacherId, 128) || existing.teacherId,
      teacherNameSnapshot: options?.teacherName
        ? cleanStr(options.teacherName, 160)
        : existing.teacherNameSnapshot,
      topic: cleanStr(input.topic ?? existing.topic, 300) || existing.topic,
      learningObjective: cleanStr(input.learningObjective ?? existing.learningObjective, 1000),
      teachingMethod: cleanStr(input.teachingMethod ?? existing.teachingMethod, 300),
      hadirCount:
        input.hadirCount !== undefined
          ? Math.max(0, Math.min(100, Number(input.hadirCount) || 0))
          : existing.hadirCount,
      sakitCount:
        input.sakitCount !== undefined
          ? Math.max(0, Math.min(100, Number(input.sakitCount) || 0))
          : existing.sakitCount,
      izinCount:
        input.izinCount !== undefined
          ? Math.max(0, Math.min(100, Number(input.izinCount) || 0))
          : existing.izinCount,
      alpaCount:
        input.alpaCount !== undefined
          ? Math.max(0, Math.min(100, Number(input.alpaCount) || 0))
          : existing.alpaCount,
      reflection: cleanStr(input.reflection ?? existing.reflection, 1500),
      followUp: cleanStr(input.followUp ?? existing.followUp, 1000),
      status: nextStatus,
      supervisorNote: options?.canApprove
        ? cleanStr(input.supervisorNote ?? existing.supervisorNote, 500)
        : existing.supervisorNote,
      verifiedBy:
        nextStatus === 'DIVERIFIKASI_KS'
          ? options?.approverName || existing.verifiedBy || 'Kepala Sekolah'
          : '',
      verifiedAt:
        nextStatus === 'DIVERIFIKASI_KS' ? existing.verifiedAt || nowIso : null,
      updatedAt: nowIso,
    };

    list[idx] = updated;
    data.teachingJournals = list;
    writeAllAtomic(data);
    return updated;
  }

  function deleteTeachingJournal(id: string): boolean {
    const data = readAll();
    const list = data.teachingJournals || [];
    const next = list.filter((x) => x.id !== id);
    if (next.length === list.length) return false;
    data.teachingJournals = next;
    writeAllAtomic(data);
    return true;
  }

  // --- Daily Gradebooks (Daftar Nilai Formatif & Sumatif) ---
  function listDailyGradebooks(filters?: {
    academicYear?: string;
    semester?: string;
    rombel?: string;
    teacherId?: string;
  }): DailyGradebookRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const rombelKey = cleanStr(filters?.rombel, 80).toLowerCase();
    const tid = cleanStr(filters?.teacherId, 128);

    return (data.dailyGradebooks || [])
      .filter((item) => {
        if (ay && item.academicYear !== ay) return false;
        if (sem && item.semester !== sem) return false;
        if (rombelKey && item.rombel.trim().toLowerCase() !== rombelKey) return false;
        if (tid && item.teacherId !== tid) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function getDailyGradebookById(id: string): DailyGradebookRecord | null {
    return (readAll().dailyGradebooks || []).find((x) => x.id === id) || null;
  }

  function upsertDailyGradebook(
    input: Partial<DailyGradebookInput> & { id?: string },
    teacherName: string
  ): DailyGradebookRecord {
    const teacherId = cleanStr(input.teacherId, 128);
    const rombel = cleanStr(input.rombel, 80);
    const subjectName = cleanStr(input.subjectName, 160);
    const academicYear = cleanStr(input.academicYear, 40) || '2026/2027';
    const semester = sanitizeSemester(input.semester);
    if (!teacherId || !rombel || !subjectName) {
      throw new AcademicStoreError(
        400,
        'Rombel, mata pelajaran, dan guru pengampu wajib diisi.'
      );
    }

    const columns = sanitizeGradebookColumns(input.columns);
    const colIdSet = new Set(columns.map((c) => c.id));
    const scores = sanitizeGradebookScores(input.scores, colIdSet);
    const kktp = Math.max(0, Math.min(100, Number(input.kktp ?? 75) || 75));

    const data = readAll();
    const list = data.dailyGradebooks || [];
    const reqId = cleanStr(input.id, 128);
    const idx = reqId
      ? list.findIndex((x) => x.id === reqId)
      : list.findIndex(
          (x) =>
            x.academicYear === academicYear &&
            x.semester === semester &&
            x.rombel.trim().toLowerCase() === rombel.toLowerCase() &&
            x.subjectName.trim().toLowerCase() === subjectName.toLowerCase() &&
            x.teacherId === teacherId
        );

    const nowIso = new Date().toISOString();
    const existing = idx >= 0 ? list[idx] : null;
    const record: DailyGradebookRecord = {
      id: existing
        ? existing.id
        : `gbk_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear,
      semester,
      rombel,
      subjectName,
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160) || existing?.teacherNameSnapshot || 'Guru',
      kktp,
      columns,
      scores,
      lastSyncedRaporAt: existing?.lastSyncedRaporAt ?? null,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    data.dailyGradebooks = list;
    writeAllAtomic(data);
    return record;
  }

  function syncGradebookToRapor(
    gradebookId: string,
    studentIds: string[],
    updatedBy: string
  ): { gradebook: DailyGradebookRecord; syncedStudents: number } {
    const data = readAll();
    const list = data.dailyGradebooks || [];
    const idx = list.findIndex((x) => x.id === gradebookId);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Buku nilai tidak ditemukan.');
    }
    const gb = list[idx];
    const formatifCols = gb.columns.filter((c) => c.category === 'FORMATIF');
    const sumatifCols = gb.columns.filter((c) => c.category === 'SUMATIF');
    const nowIso = new Date().toISOString();
    let syncedStudents = 0;

    for (const sid of studentIds) {
      const rowScores = gb.scores[sid] || {};
      const avgOf = (cols: DailyAssessmentColumn[]): number | null => {
        const vals = cols
          .map((c) => rowScores[c.id])
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        if (vals.length === 0) return null;
        return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      };
      const formativeScore = avgOf(formatifCols);
      const summativeScore = avgOf(sumatifCols);
      if (formativeScore === null && summativeScore === null) continue;

      const finalScore =
        formativeScore !== null && summativeScore !== null
          ? Math.round(((formativeScore + summativeScore) / 2) * 10) / 10
          : formativeScore ?? summativeScore;
      const predicate = computePredicate(finalScore);

      const rIdx = data.raporEntries.findIndex(
        (r) =>
          r.studentId === sid &&
          r.academicYear === gb.academicYear &&
          r.semester === gb.semester
      );

      if (rIdx >= 0) {
        const existingRapor = data.raporEntries[rIdx];
        const subjects = [...existingRapor.subjects];
        const sIdx = subjects.findIndex(
          (s) => s.subjectName.trim().toLowerCase() === gb.subjectName.trim().toLowerCase()
        );
        const nextSubj: RaporSubjectScore = {
          subjectName: gb.subjectName,
          teacherId: gb.teacherId,
          formativeScore,
          summativeScore,
          finalScore,
          predicate,
          competencyDesc:
            sIdx >= 0 && subjects[sIdx].competencyDesc
              ? subjects[sIdx].competencyDesc
              : finalScore !== null && finalScore >= gb.kktp
                ? `Mencapai ketuntasan minimal (${gb.kktp}) pada mata pelajaran ${gb.subjectName}.`
                : `Perlu pendampingan lanjutan pada mata pelajaran ${gb.subjectName}.`,
        };
        if (sIdx >= 0) subjects[sIdx] = nextSubj;
        else subjects.push(nextSubj);

        data.raporEntries[rIdx] = {
          ...existingRapor,
          rombel: existingRapor.rombel || gb.rombel,
          subjects,
          updatedBy: cleanStr(updatedBy, 120) || 'Guru',
          updatedAt: nowIso,
        };
      } else {
        data.raporEntries.push({
          id: `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          studentId: sid,
          academicYear: gb.academicYear,
          semester: gb.semester,
          rombel: gb.rombel,
          subjects: [
            {
              subjectName: gb.subjectName,
              teacherId: gb.teacherId,
              formativeScore,
              summativeScore,
              finalScore,
              predicate,
              competencyDesc:
                finalScore !== null && finalScore >= gb.kktp
                  ? `Mencapai ketuntasan minimal (${gb.kktp}) pada mata pelajaran ${gb.subjectName}.`
                  : `Perlu pendampingan lanjutan pada mata pelajaran ${gb.subjectName}.`,
            },
          ],
          kokurikulerNote: '',
          homeroomNote: '',
          promotionStatus: 'BELUM_DITETAPKAN',
          updatedBy: cleanStr(updatedBy, 120) || 'Guru',
          updatedAt: nowIso,
        });
      }
      syncedStudents++;
    }

    const updatedGb: DailyGradebookRecord = {
      ...gb,
      lastSyncedRaporAt: nowIso,
      updatedAt: nowIso,
    };
    list[idx] = updatedGb;
    data.dailyGradebooks = list;
    writeAllAtomic(data);
    return { gradebook: updatedGb, syncedStudents };
  }

  function deleteDailyGradebook(id: string): boolean {
    const data = readAll();
    const list = data.dailyGradebooks || [];
    const next = list.filter((x) => x.id !== id);
    if (next.length === list.length) return false;
    data.dailyGradebooks = next;
    writeAllAtomic(data);
    return true;
  }

  // --- Question Bank (Bank Soal & Kisi-Kisi) ---
  function listQuestionBank(filters?: {
    academicYear?: string;
    semester?: string;
    subjectName?: string;
    gradeOrPhase?: string;
    teacherId?: string;
  }): QuestionBankRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const subj = cleanStr(filters?.subjectName, 160).toLowerCase();
    const grade = cleanStr(filters?.gradeOrPhase, 80).toLowerCase();
    const tid = cleanStr(filters?.teacherId, 128);

    return (data.questionBank || [])
      .filter((item) => {
        if (ay && item.academicYear !== ay) return false;
        if (sem && item.semester !== sem) return false;
        if (subj && item.subjectName.trim().toLowerCase() !== subj) return false;
        if (grade && item.gradeOrPhase.trim().toLowerCase() !== grade) return false;
        if (tid && item.teacherId !== tid) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function getQuestionById(id: string): QuestionBankRecord | null {
    return (readAll().questionBank || []).find((x) => x.id === id) || null;
  }

  function createQuestion(
    input: Partial<QuestionBankInput>,
    teacherName: string
  ): QuestionBankRecord {
    const subjectName = cleanStr(input.subjectName, 160);
    const questionText = cleanStr(input.questionText, 3000);
    const teacherId = cleanStr(input.teacherId, 128);
    if (!subjectName || !questionText || !teacherId) {
      throw new AcademicStoreError(
        400,
        'Mata pelajaran, butir soal, dan guru penyusun wajib diisi.'
      );
    }

    const options = Array.isArray(input.options)
      ? input.options.map((o) => cleanStr(o, 400)).filter(Boolean).slice(0, 6)
      : [];
    const nowIso = new Date().toISOString();
    const record: QuestionBankRecord = {
      id: `qst_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      subjectName,
      gradeOrPhase: cleanStr(input.gradeOrPhase, 80),
      topic: cleanStr(input.topic, 300),
      questionType: sanitizeQuestionType(input.questionType),
      difficulty: sanitizeQuestionDifficulty(input.difficulty),
      questionText,
      options,
      answerKey: cleanStr(input.answerKey, 1000),
      scoringRubric: cleanStr(input.scoringRubric, 1500),
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.questionBank = [...(data.questionBank || []), record];
    writeAllAtomic(data);
    return record;
  }

  function updateQuestion(
    id: string,
    input: Partial<QuestionBankInput>,
    teacherName?: string
  ): QuestionBankRecord {
    const data = readAll();
    const list = data.questionBank || [];
    const idx = list.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Butir soal tidak ditemukan.');
    }
    const existing = list[idx];
    const updated: QuestionBankRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      subjectName: cleanStr(input.subjectName ?? existing.subjectName, 160) || existing.subjectName,
      gradeOrPhase: cleanStr(input.gradeOrPhase ?? existing.gradeOrPhase, 80),
      topic: cleanStr(input.topic ?? existing.topic, 300),
      questionType: input.questionType ? sanitizeQuestionType(input.questionType) : existing.questionType,
      difficulty: input.difficulty ? sanitizeQuestionDifficulty(input.difficulty) : existing.difficulty,
      questionText: cleanStr(input.questionText ?? existing.questionText, 3000) || existing.questionText,
      options: Array.isArray(input.options)
        ? input.options.map((o) => cleanStr(o, 400)).filter(Boolean).slice(0, 6)
        : existing.options,
      answerKey: cleanStr(input.answerKey ?? existing.answerKey, 1000),
      scoringRubric: cleanStr(input.scoringRubric ?? existing.scoringRubric, 1500),
      teacherNameSnapshot: teacherName
        ? cleanStr(teacherName, 160)
        : existing.teacherNameSnapshot,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    data.questionBank = list;
    writeAllAtomic(data);
    return updated;
  }

  function deleteQuestion(id: string): boolean {
    const data = readAll();
    const list = data.questionBank || [];
    const next = list.filter((x) => x.id !== id);
    if (next.length === list.length) return false;
    data.questionBank = next;
    writeAllAtomic(data);
    return true;
  }

  // --- Teacher Portfolios (Diklat/PMM, Supervisi, Karya Inovasi, SKP/PKG) ---
  function listTeacherPortfolios(filters?: {
    category?: string;
    academicYear?: string;
    teacherId?: string;
  }): TeacherPortfolioRecord[] {
    const data = readAll();
    const cat = cleanStr(filters?.category, 40).toUpperCase();
    const ay = cleanStr(filters?.academicYear, 40);
    const tid = cleanStr(filters?.teacherId, 128);

    return (data.teacherPortfolios || [])
      .filter((item) => {
        if (cat && cat !== 'ALL' && item.category !== cat) return false;
        if (ay && item.academicYear !== ay) return false;
        if (tid && item.teacherId !== tid) return false;
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || b.updatedAt.localeCompare(a.updatedAt));
  }

  function getTeacherPortfolioById(id: string): TeacherPortfolioRecord | null {
    return (readAll().teacherPortfolios || []).find((x) => x.id === id) || null;
  }

  function createTeacherPortfolio(
    input: Partial<TeacherPortfolioInput>,
    teacherName: string,
    canApprove = false
  ): TeacherPortfolioRecord {
    const teacherId = cleanStr(input.teacherId, 128);
    const title = cleanStr(input.title, 240);
    if (!teacherId || !title) {
      throw new AcademicStoreError(400, 'Judul kegiatan/karya dan nama guru wajib diisi.');
    }
    const status = canApprove ? sanitizePortfolioStatus(input.status) : 'TERCATAT';
    const nowIso = new Date().toISOString();
    const record: TeacherPortfolioRecord = {
      id: `ptf_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      category: sanitizePortfolioCategory(input.category),
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      teacherId,
      teacherNameSnapshot: cleanStr(teacherName, 160),
      title,
      organizer: cleanStr(input.organizer, 200),
      eventDate: cleanStr(input.eventDate, 20) || nowIso.slice(0, 10),
      jpHours: Math.max(0, Math.min(1000, Number(input.jpHours) || 0)),
      certificateNumber: cleanStr(input.certificateNumber, 120),
      scoreOrPredicate: cleanStr(input.scoreOrPredicate, 80),
      summary: cleanStr(input.summary, 2000),
      status,
      verifierNote: canApprove ? cleanStr(input.verifierNote, 500) : '',
      verifiedBy: '',
      verifiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.teacherPortfolios = [...(data.teacherPortfolios || []), record];
    writeAllAtomic(data);
    return record;
  }

  function updateTeacherPortfolio(
    id: string,
    input: Partial<TeacherPortfolioInput>,
    options?: {
      teacherName?: string;
      approverName?: string;
      canApprove?: boolean;
    }
  ): TeacherPortfolioRecord {
    const data = readAll();
    const list = data.teacherPortfolios || [];
    const idx = list.findIndex((x) => x.id === id);
    if (idx === -1) {
      throw new AcademicStoreError(404, 'Portofolio guru tidak ditemukan.');
    }
    const existing = list[idx];
    const nextStatus = input.status
      ? sanitizePortfolioStatus(input.status)
      : existing.status;

    if (
      nextStatus === 'DIVERIFIKASI' &&
      existing.status !== 'DIVERIFIKASI' &&
      !options?.canApprove
    ) {
      throw new AcademicStoreError(
        403,
        'Hanya Kepala Sekolah atau Operator yang dapat memverifikasi portofolio guru.'
      );
    }

    const nowIso = new Date().toISOString();
    const updated: TeacherPortfolioRecord = {
      ...existing,
      category: input.category ? sanitizePortfolioCategory(input.category) : existing.category,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      teacherId: cleanStr(input.teacherId ?? existing.teacherId, 128) || existing.teacherId,
      teacherNameSnapshot: options?.teacherName
        ? cleanStr(options.teacherName, 160)
        : existing.teacherNameSnapshot,
      title: cleanStr(input.title ?? existing.title, 240) || existing.title,
      organizer: cleanStr(input.organizer ?? existing.organizer, 200),
      eventDate: cleanStr(input.eventDate ?? existing.eventDate, 20) || existing.eventDate,
      jpHours:
        input.jpHours !== undefined
          ? Math.max(0, Math.min(1000, Number(input.jpHours) || 0))
          : existing.jpHours,
      certificateNumber: cleanStr(input.certificateNumber ?? existing.certificateNumber, 120),
      scoreOrPredicate: cleanStr(input.scoreOrPredicate ?? existing.scoreOrPredicate, 80),
      summary: cleanStr(input.summary ?? existing.summary, 2000),
      status: nextStatus,
      verifierNote: options?.canApprove
        ? cleanStr(input.verifierNote ?? existing.verifierNote, 500)
        : existing.verifierNote,
      verifiedBy:
        nextStatus === 'DIVERIFIKASI'
          ? options?.approverName || existing.verifiedBy || 'Kepala Sekolah'
          : '',
      verifiedAt:
        nextStatus === 'DIVERIFIKASI' ? existing.verifiedAt || nowIso : null,
      updatedAt: nowIso,
    };

    list[idx] = updated;
    data.teacherPortfolios = list;
    writeAllAtomic(data);
    return updated;
  }

  function deleteTeacherPortfolio(id: string): boolean {
    const data = readAll();
    const list = data.teacherPortfolios || [];
    const next = list.filter((x) => x.id !== id);
    if (next.length === list.length) return false;
    data.teacherPortfolios = next;
    writeAllAtomic(data);
    return true;
  }

  function getSnapshot(): AcademicStoreSnapshot {
    return readAll();
  }

  function restoreFromCloud(
    incoming: Partial<AcademicStoreSnapshot> | undefined
  ): { restored: number; updated: number } {
    if (!incoming || typeof incoming !== 'object') {
      return { restored: 0, updated: 0 };
    }
    const current = readAll();
    let restored = 0;
    let updated = 0;

    function mergeById<T extends { id: string; updatedAt?: string }>(
      localArr: T[],
      remoteArr: unknown
    ): T[] {
      if (!Array.isArray(remoteArr)) return localArr;
      const map = new Map<string, T>();
      for (const item of localArr) map.set(item.id, item);
      for (const item of remoteArr as T[]) {
        if (!item?.id) continue;
        const ex = map.get(item.id);
        if (!ex) {
          map.set(item.id, item);
          restored++;
        } else if ((item.updatedAt || '') > (ex.updatedAt || '')) {
          map.set(item.id, item);
          updated++;
        }
      }
      return Array.from(map.values());
    }

    const next: AcademicStoreSnapshot = {
      teachingAssignments: mergeById(current.teachingAssignments, incoming.teachingAssignments),
      learningMaterials: mergeById(current.learningMaterials, incoming.learningMaterials),
      schedules: mergeById(current.schedules, incoming.schedules),
      raporEntries: mergeById(current.raporEntries, incoming.raporEntries),
      teachingJournals: mergeById(current.teachingJournals || [], incoming.teachingJournals),
      dailyGradebooks: mergeById(current.dailyGradebooks || [], incoming.dailyGradebooks),
      questionBank: mergeById(current.questionBank || [], incoming.questionBank),
      teacherPortfolios: mergeById(current.teacherPortfolios || [], incoming.teacherPortfolios),
      raporImportHistory: sanitizeRaporImportHistory(
        mergeById(current.raporImportHistory || [], incoming.raporImportHistory)
      ).history,
      legerConfig:
        incoming.legerConfig &&
        (incoming.legerConfig.updatedAt || '') > (current.legerConfig?.updatedAt || '')
          ? sanitizeLegerConfig(incoming.legerConfig)
          : current.legerConfig || cloneDefaultLegerConfig(),
    };
    if (
      restored > 0 ||
      updated > 0 ||
      (incoming.legerConfig &&
        (incoming.legerConfig.updatedAt || '') > (current.legerConfig?.updatedAt || ''))
    ) {
      writeAllAtomic(next);
    }
    return { restored, updated };
  }

  function listAvailableAcademicYears(defaultYear?: string): string[] {
    const data = readAll();
    const set = new Set<string>();
    const add = (val: unknown) => {
      if (typeof val !== 'string') return;
      const trimmed = val.trim();
      if (/^\d{4}\/\d{4}$/.test(trimmed)) set.add(trimmed);
    };
    add(defaultYear);
    for (const r of data.raporEntries || []) add(r.academicYear);
    for (const h of data.raporImportHistory || []) add(h.academicYear);
    for (const a of data.teachingAssignments || []) add(a.academicYear);
    for (const j of data.teachingJournals || []) add(j.academicYear);
    for (const g of data.dailyGradebooks || []) add(g.academicYear);
    if (set.size === 0) {
      set.add('2026/2027');
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'id', { numeric: true }));
  }

  function deleteRaporEntry(params: {
    studentId: string;
    academicYear: string;
    semester: SchoolSemester;
  }): boolean {
    const data = readAll();
    const ay = cleanStr(params.academicYear, 40);
    const sem = sanitizeSemester(params.semester);
    const idx = data.raporEntries.findIndex(
      (r) => r.studentId === params.studentId && r.academicYear === ay && r.semester === sem
    );
    if (idx === -1) return false;
    data.raporEntries.splice(idx, 1);
    writeAllAtomic(data);
    return true;
  }

  function deleteRaporEntriesBulk(params: {
    academicYear: string;
    semester: SchoolSemester;
    rombel?: string;
    includeHistory?: boolean;
  }): { deletedEntriesCount: number; deletedHistoryCount: number } {
    const data = readAll();
    const ay = cleanStr(params.academicYear, 40);
    const sem = sanitizeSemester(params.semester);
    const rombelRaw = cleanStr(params.rombel, 80);
    const isAll = !rombelRaw || rombelRaw.toUpperCase() === 'ALL';
    const normRombel = (v: string) =>
      (v || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const targetNorm = normRombel(rombelRaw);

    const beforeEntries = data.raporEntries.length;
    data.raporEntries = data.raporEntries.filter((r) => {
      if (r.academicYear !== ay || r.semester !== sem) return true;
      if (isAll) return false;
      const entryRombel = normRombel(r.unmatchedStudent?.rombel || r.rombel || '');
      return entryRombel !== targetNorm;
    });
    const deletedEntriesCount = beforeEntries - data.raporEntries.length;

    let deletedHistoryCount = 0;
    if (params.includeHistory) {
      const history = Array.isArray(data.raporImportHistory) ? data.raporImportHistory : [];
      const beforeHist = history.length;
      data.raporImportHistory = history.filter((h) => {
        if (h.academicYear !== ay || h.semester !== sem) return true;
        if (isAll) return false;
        return normRombel(h.rombel || '') !== targetNorm;
      });
      deletedHistoryCount = beforeHist - data.raporImportHistory.length;
    }

    if (deletedEntriesCount > 0 || deletedHistoryCount > 0) {
      writeAllAtomic(data);
    }
    return { deletedEntriesCount, deletedHistoryCount };
  }

  function deleteRaporImportBatch(batchId: string): boolean {
    const data = readAll();
    const history = Array.isArray(data.raporImportHistory) ? data.raporImportHistory : [];
    const idx = history.findIndex((b) => b.id === batchId);
    if (idx === -1) return false;
    history.splice(idx, 1);
    data.raporImportHistory = history;
    writeAllAtomic(data);
    return true;
  }

  function recoverUnmatchedFromHistory(): { recoveredCount: number } {
    const data = readAll();
    const config = data.legerConfig || cloneDefaultLegerConfig();
    const subjectMetaByKey = new Map(config.subjects.map((s) => [s.key, s]));
    const ekskulMetaByKey = new Map(config.extracurriculars.map((e) => [e.key, e]));
    let recoveredCount = 0;

    for (const batch of data.raporImportHistory || []) {
      if (batch.status === 'DIBATALKAN') continue;
      for (const r of batch.results || []) {
        if (r.outcome !== 'FAILED' || r.studentId) continue;
        const nama = cleanStr(r.namaSiswa, 160);
        if (!nama || isLegerLegendRowText(nama)) continue;
        const hasScores = Object.values(r.scores || {}).some((v) => v !== null && v !== undefined);
        const hasAtt =
          r.attendance &&
          (r.attendance.sakit !== null || r.attendance.izin !== null || r.attendance.alpa !== null);
        const hasEks = Object.values(r.extracurriculars || {}).some((v) => Boolean(v));
        if (!hasScores && !hasAtt && !hasEks && !r.nisn && !r.nis) continue;

        const invalidStudentId = buildUnlinkedStudentId({
          namaSiswa: nama,
          nisn: r.nisn,
          nis: r.nis,
          rombel: r.rombel || batch.rombel,
        });
        const exists = data.raporEntries.some(
          (e) =>
            e.studentId === invalidStudentId &&
            e.academicYear === batch.academicYear &&
            e.semester === batch.semester
        );
        if (exists) continue;

        const subjectsArr: RaporSubjectScore[] = [];
        for (const [k, score] of Object.entries(r.scores || {})) {
          if (score === null || score === undefined) continue;
          const num = Number(score);
          if (!Number.isFinite(num)) continue;
          const meta = subjectMetaByKey.get(k);
          subjectsArr.push({
            subjectKey: k,
            subjectCode: meta?.code || k,
            subjectName: meta?.label || k,
            teacherId: '',
            formativeScore: null,
            summativeScore: num,
            finalScore: num,
            predicate: computePredicate(num),
            competencyDesc: '',
          });
        }
        const ekskulArr: RaporExtracurricularScore[] = Object.entries(r.extracurriculars || {})
          .filter(([, pred]) => Boolean(pred))
          .map(([k, pred]) => ({
            key: k,
            name: ekskulMetaByKey.get(k)?.label || k,
            predicate: String(pred).toUpperCase(),
          }));

        data.raporEntries.push({
          id: `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          studentId: invalidStudentId,
          academicYear: batch.academicYear,
          semester: batch.semester,
          rombel: r.rombel || batch.rombel,
          subjects: subjectsArr,
          ...(hasAtt ? { attendanceSnapshot: r.attendance } : {}),
          ...(ekskulArr.length > 0 ? { extracurricularScores: ekskulArr } : {}),
          importBatchId: batch.id,
          validationStatus: 'INVALID',
          validationMessage: `Nama ${nama} tidak ada dalam database, silahkan update database`,
          unmatchedStudent: {
            namaSiswa: nama,
            nisn: r.nisn || '',
            nis: r.nis || '',
            rombel: r.rombel || batch.rombel,
          },
          kokurikulerNote: '',
          homeroomNote: '',
          promotionStatus: 'BELUM_DITETAPKAN',
          updatedBy: batch.actorName || 'System',
          updatedAt: batch.updatedAt || new Date().toISOString(),
        });
        recoveredCount += 1;
      }
    }

    if (recoveredCount > 0) {
      writeAllAtomic(data);
    }
    return { recoveredCount };
  }

  function reconcileUnlinkedRaporEntries(
    activeStudents: Array<{
      id: string;
      nama: string;
      nisn: string;
      nipd: string;
      rombelSaatIni: string;
    }>
  ): { relinkedCount: number } {
    const data = readAll();
    const unlinked = data.raporEntries.filter(
      (r) => isUnlinkedStudentId(r.studentId) && r.unmatchedStudent
    );
    if (unlinked.length === 0) return { relinkedCount: 0 };

    const byNisn = new Map<string, (typeof activeStudents)[number]>();
    const byNisnPad = new Map<string, (typeof activeStudents)[number]>();
    const byNipd = new Map<string, (typeof activeStudents)[number]>();
    const byName = new Map<string, Array<(typeof activeStudents)[number]>>();

    const normName = (v: string) =>
      (v || '').trim().toUpperCase().replace(/[^A-Z0-9\s]/g, '').replace(/\s+/g, ' ');

    for (const s of activeStudents) {
      const nisn = (s.nisn || '').trim();
      const nipd = (s.nipd || '').trim();
      if (nisn) {
        byNisn.set(nisn, s);
        if (/^\d{8,10}$/.test(nisn)) byNisnPad.set(nisn.padStart(10, '0'), s);
      }
      if (nipd) byNipd.set(nipd, s);
      const nk = normName(s.nama);
      if (nk) {
        const list = byName.get(nk) || [];
        list.push(s);
        byName.set(nk, list);
      }
    }

    let relinkedCount = 0;
    const nextEntries: StudentRaporRecord[] = [];
    for (const entry of data.raporEntries) {
      if (!isUnlinkedStudentId(entry.studentId) || !entry.unmatchedStudent) {
        nextEntries.push(entry);
        continue;
      }
      const u = entry.unmatchedStudent;
      const nisnClean = (u.nisn || '').trim();
      const nipdClean = (u.nis || '').trim();
      const nameKey = normName(u.namaSiswa);
      let matched =
        (nisnClean && byNisn.get(nisnClean)) ||
        (nisnClean && /^\d{8,10}$/.test(nisnClean) && byNisnPad.get(nisnClean.padStart(10, '0'))) ||
        (nipdClean && byNipd.get(nipdClean)) ||
        null;
      if (!matched && nameKey) {
        const candidates = byName.get(nameKey) || [];
        if (candidates.length === 1) matched = candidates[0];
      }

      if (!matched) {
        nextEntries.push(entry);
        continue;
      }

      // Matched! Check if a valid record already exists for this student+year+semester
      const alreadyExists = data.raporEntries.some(
        (other) =>
          other.id !== entry.id &&
          other.studentId === matched!.id &&
          other.academicYear === entry.academicYear &&
          other.semester === entry.semester
      );
      if (alreadyExists) {
        // Drop redundant invalid entry because student already has a synced record
        relinkedCount += 1;
        continue;
      }
      nextEntries.push({
        ...entry,
        studentId: matched.id,
        rombel: matched.rombelSaatIni || entry.rombel,
        validationStatus: 'VALID',
        validationMessage: undefined,
        unmatchedStudent: undefined,
        updatedAt: new Date().toISOString(),
      });
      relinkedCount += 1;
    }

    if (relinkedCount > 0) {
      data.raporEntries = nextEntries;
      writeAllAtomic(data);
    }
    return { relinkedCount };
  }

  return {
    listAvailableAcademicYears,
    deleteRaporEntry,
    deleteRaporEntriesBulk,
    deleteRaporImportBatch,
    recoverUnmatchedFromHistory,
    reconcileUnlinkedRaporEntries,
    listTeachingAssignments,
    createTeachingAssignment,
    updateTeachingAssignment,
    deleteTeachingAssignment,
    listLearningMaterials,
    getLearningMaterialById,
    createLearningMaterial,
    updateLearningMaterial,
    deleteLearningMaterial,
    listSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    listRaporEntries,
    upsertRaporEntry,
    getLegerConfig,
    saveLegerConfig,
    listRaporImportBatches,
    getRaporImportBatchById,
    commitRaporImportBatch,
    rollbackRaporImportBatch,
    listTeachingJournals,
    getTeachingJournalById,
    createTeachingJournal,
    updateTeachingJournal,
    deleteTeachingJournal,
    listDailyGradebooks,
    getDailyGradebookById,
    upsertDailyGradebook,
    syncGradebookToRapor,
    deleteDailyGradebook,
    listQuestionBank,
    getQuestionById,
    createQuestion,
    updateQuestion,
    deleteQuestion,
    listTeacherPortfolios,
    getTeacherPortfolioById,
    createTeacherPortfolio,
    updateTeacherPortfolio,
    deleteTeacherPortfolio,
    getSnapshot,
    restoreFromCloud,
    compactRaporImportHistory,
  };
}
