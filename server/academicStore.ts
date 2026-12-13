import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { SchoolSemester } from '../src/types/settings.ts';
import type {
  AcademicStoreSnapshot,
  DailyAssessmentCategory,
  DailyAssessmentColumn,
  DailyGradebookInput,
  DailyGradebookRecord,
  LearningMaterialInput,
  LearningMaterialRecord,
  LearningMaterialStatus,
  LearningMaterialType,
  LessonScheduleInput,
  LessonScheduleRecord,
  QuestionBankInput,
  QuestionBankRecord,
  QuestionBankType,
  QuestionDifficulty,
  RaporPromotionStatus,
  RaporSubjectScore,
  StudentRaporRecord,
  TeacherPortfolioCategory,
  TeacherPortfolioInput,
  TeacherPortfolioRecord,
  TeacherPortfolioStatus,
  TeachingAssignmentInput,
  TeachingAssignmentRecord,
  TeachingJournalInput,
  TeachingJournalRecord,
  TeachingJournalStatus,
  TeachingRoleType,
} from '../src/types/academic.ts';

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

    const nowIso = new Date().toISOString();
    const record: StudentRaporRecord = {
      id:
        idx >= 0
          ? data.raporEntries[idx].id
          : `rpr_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      studentId,
      academicYear,
      semester,
      rombel: cleanStr(params.rombel, 80),
      subjects: cleanSubjects,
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
    };
    if (restored > 0 || updated > 0) {
      writeAllAtomic(next);
    }
    return { restored, updated };
  }

  return {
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
  };
}
