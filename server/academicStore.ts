import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { SchoolSemester } from '../src/types/settings.ts';
import type {
  AcademicStoreSnapshot,
  LearningMaterialInput,
  LearningMaterialRecord,
  LearningMaterialStatus,
  LearningMaterialType,
  LessonScheduleInput,
  LessonScheduleRecord,
  RaporPromotionStatus,
  RaporSubjectScore,
  StudentRaporRecord,
  TeachingAssignmentInput,
  TeachingAssignmentRecord,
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

export function createAcademicStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'academic-store.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): AcademicStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return {
        teachingAssignments: [],
        learningMaterials: [],
        schedules: [],
        raporEntries: [],
      };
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
      };
    } catch {
      return {
        teachingAssignments: [],
        learningMaterials: [],
        schedules: [],
        raporEntries: [],
      };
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
    getSnapshot,
    restoreFromCloud,
  };
}
