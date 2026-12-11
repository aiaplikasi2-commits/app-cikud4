import type { PublicSchoolInfo } from '../src/types/auth.ts';
import type { AgendaRecord, AgendaStoreSnapshot } from '../src/types/agenda.ts';
import type { DashboardAnnouncementItem } from '../src/types/announcement.ts';
import type {
  DashboardAgendaItem,
  DashboardDinasItem,
  DashboardInfoPayload,
  DashboardMutasiItem,
  DashboardMutasiType,
  DinasReportRecord,
  DinasReportStatus,
} from '../src/types/dashboardInfo.ts';
import type { KgbReminderItem } from '../src/types/kgb.ts';
import type { LetterRecord } from '../src/types/letter.ts';
import type { StudentMutationRecord } from '../src/types/mutation.ts';
import type { StudentRecord } from '../src/types/student.ts';
import type { StaffAttendanceSheet } from '../src/types/schoolOps.ts';
import { diffDaysIso, getTodayJakartaIso } from './kgbStore.ts';

function normalizeNameKey(name: string): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

function compareAgendaToday(a: AgendaRecord, b: AgendaRecord): number {
  const ta = a.startTime || '23:59';
  const tb = b.startTime || '23:59';
  if (ta !== tb) return ta.localeCompare(tb);
  return (a.createdAt || '').localeCompare(b.createdAt || '');
}

function mapAgendaToDashboardItem(a: AgendaRecord): DashboardAgendaItem {
  return {
    id: a.id,
    title: a.title,
    date: a.date,
    startTime: a.startTime || '',
    endTime: a.endTime || '',
    category: a.category || '',
    location: a.location || '',
    picName: a.picName || '',
    description: a.description || '',
    notes: a.notes || '',
    status: a.status,
  };
}

function isDinasRelatedAgenda(agenda: AgendaRecord): boolean {
  if (agenda.visibility !== 'SCHOOL' || agenda.status === 'DIBATALKAN') {
    return false;
  }
  const cat = (agenda.category || '').toLowerCase();
  const title = (agenda.title || '').toLowerCase();
  const desc = (agenda.description || '').toLowerCase();
  const notes = (agenda.notes || '').toLowerCase();

  if (cat === 'kegiatan dinas') return true;
  if (
    title.includes('dinas') ||
    title.includes('laporan ke dinas') ||
    title.includes('pelaporan dinas') ||
    desc.includes('kirim ke dinas') ||
    desc.includes('dikirim ke dinas') ||
    notes.includes('dinas')
  ) {
    return true;
  }
  return false;
}

function mapAgendaStatusToDinasStatus(agenda: AgendaRecord): DinasReportStatus {
  const noteText = `${agenda.notes || ''} ${agenda.description || ''}`.toLowerCase();
  if (agenda.status === 'SELESAI') {
    if (
      noteText.includes('sudah dikirim') ||
      noteText.includes('terkirim') ||
      noteText.includes('sudah diserahkan') ||
      noteText.includes('sudah kirim')
    ) {
      return 'SUDAH_DIKIRIM';
    }
    return 'SUDAH_SELESAI';
  }
  if (agenda.status === 'BERLANGSUNG') {
    return 'SEDANG_DIKERJAKAN';
  }
  return 'BELUM_DIKERJAKAN';
}

function isDinasRelatedLetter(letter: LetterRecord): boolean {
  if (letter.type !== 'SURAT_LAIN_LAIN') return false;
  const hay = [
    letter.title,
    letter.recipientName,
    letter.data.customTitle,
    letter.data.customSubject,
    letter.data.customRecipient,
  ]
    .join(' ')
    .toLowerCase();
  return (
    hay.includes('dinas') ||
    hay.includes('korwil') ||
    hay.includes('disdik') ||
    hay.includes('uptd') ||
    hay.includes('pengawas')
  );
}

function resolveEffectiveDinasStatus(
  status: DinasReportStatus,
  notes: string
): DinasReportStatus {
  if (status === 'SUDAH_SELESAI' || status === 'SUDAH_DIKIRIM') {
    return status;
  }
  const cleanNotes = (notes || '').trim().toLowerCase();
  if (!cleanNotes) return status;
  const hasNegation =
    /\b(?:belum\s+selesai|belum\s+dikirim|tidak\s+selesai|belum\s+tuntas)\b/i.test(
      cleanNotes
    );
  if (hasNegation) return status;
  if (
    /\b(?:sudah\s+dikirim|telah\s+dikirim|selesai\s+dikirim|sudah\s+diserahkan)\b/i.test(
      cleanNotes
    )
  ) {
    return 'SUDAH_DIKIRIM';
  }
  if (
    /\b(?:sudah\s+selesai|telah\s+selesai|selesai\s+dikerjakan|laporan\s+selesai)\b/i.test(
      cleanNotes
    )
  ) {
    return 'SUDAH_SELESAI';
  }
  return status;
}

function buildDinasItemFlags(params: {
  id: string;
  documentName: string;
  recipient: string;
  reportDate: string;
  deadlineDate: string;
  status: DinasReportStatus;
  notes: string;
  sentDate: string;
  sourceType: DashboardDinasItem['sourceType'];
  updatedAt: string;
  todayDate: string;
}): DashboardDinasItem {
  const validDeadline = isValidIsoDate(params.deadlineDate)
    ? params.deadlineDate
    : '';
  const validReportDate = isValidIsoDate(params.reportDate)
    ? params.reportDate
    : '';
  const validSentDate = isValidIsoDate(params.sentDate) ? params.sentDate : '';
  const daysRemaining = validDeadline
    ? diffDaysIso(params.todayDate, validDeadline)
    : null;

  const effectiveStatus = resolveEffectiveDinasStatus(
    params.status,
    params.notes
  );
  const isCompleted =
    effectiveStatus === 'SUDAH_SELESAI' || effectiveStatus === 'SUDAH_DIKIRIM';
  const isIncomplete = !isCompleted;
  const isUnsent = isIncomplete;
  const isNotStarted = effectiveStatus === 'BELUM_DIKERJAKAN';

  // Peringatan & notifikasi otomatis berhenti jika status Sudah Selesai atau Sudah Dikirim
  const isOverdue =
    isIncomplete && daysRemaining !== null && daysRemaining < 0;
  const isApproachingDeadline =
    isIncomplete &&
    daysRemaining !== null &&
    daysRemaining >= 0 &&
    daysRemaining <= 7;

  return {
    id: params.id,
    documentName: params.documentName,
    recipient: params.recipient,
    reportDate: validReportDate,
    deadlineDate: validDeadline,
    status: effectiveStatus,
    notes: params.notes,
    sentDate: validSentDate,
    sourceType: params.sourceType,
    isNotStarted,
    isIncomplete,
    isCompleted,
    isUnsent,
    isOverdue,
    isApproachingDeadline,
    daysRemaining,
    updatedAt: params.updatedAt,
  };
}

function getDinasSortRank(item: DashboardDinasItem): number {
  if (item.isOverdue) return 0;
  if (item.isApproachingDeadline && item.daysRemaining === 0) return 1;
  if (item.isApproachingDeadline) return 2;
  if (item.isNotStarted) return 3;
  if (item.status === 'SEDANG_DIKERJAKAN') return 4;
  if (item.status === 'SUDAH_SELESAI') return 5;
  return 6; // SUDAH_DIKIRIM
}

export function buildDashboardInfoPayload(deps: {
  school: PublicSchoolInfo;
  agendaSnapshot: AgendaStoreSnapshot;
  announcements?: DashboardAnnouncementItem[];
  letters: LetterRecord[];
  students: StudentRecord[];
  mutations?: StudentMutationRecord[];
  dinasManualReports: DinasReportRecord[];
  kgbReminders: KgbReminderItem[];
  todayStaffSheet?: StaffAttendanceSheet | null;
  teachersCount?: number;
}): DashboardInfoPayload {
  const todayDate = getTodayJakartaIso();
  const tomorrowDate = shiftIsoDate(todayDate, 1);
  const serverTimeIso = new Date().toISOString();

  // 1. Pengingat Agenda Hari Ini & Besok (agenda sekolah aktif, tidak dibatalkan)
  const agendasTodayRaw = deps.agendaSnapshot.items
    .filter(
      (item) =>
        item.visibility === 'SCHOOL' &&
        item.date === todayDate &&
        item.status !== 'DIBATALKAN'
    )
    .sort(compareAgendaToday);
  const agendasToday = agendasTodayRaw.map(mapAgendaToDashboardItem);

  const agendasTomorrowRaw = deps.agendaSnapshot.items
    .filter(
      (item) =>
        item.visibility === 'SCHOOL' &&
        item.date === tomorrowDate &&
        item.status !== 'DIBATALKAN'
    )
    .sort(compareAgendaToday);
  const agendasTomorrow = agendasTomorrowRaw.map(mapAgendaToDashboardItem);

  const agendaOngoingCount = agendasToday.filter(
    (a) => a.status === 'BERLANGSUNG'
  ).length;

  // 2. Informasi Siswa Mutasi (sinkron otomatis dengan data surat mutasi + data siswa live)
  const studentById = new Map<string, StudentRecord>();
  const studentByName = new Map<string, StudentRecord>();
  for (const st of deps.students) {
    studentById.set(st.id, st);
    const key = normalizeNameKey(st.nama);
    if (key && !studentByName.has(key)) {
      studentByName.set(key, st);
    }
  }

  const mutasiFromLetters: DashboardMutasiItem[] = deps.letters
    .filter(
      (l) =>
        l.type === 'SUKET_SISWA_DITERIMA' ||
        l.type === 'SUKET_PINDAH_SEKOLAH'
    )
    .map((letter) => {
      const linkedStudent =
        (letter.studentId ? studentById.get(letter.studentId) : undefined) ||
        studentByName.get(normalizeNameKey(letter.data.studentName || letter.recipientName));

      const mutationType: DashboardMutasiType =
        letter.type === 'SUKET_SISWA_DITERIMA' ? 'MASUK' : 'KELUAR';
      const studentName =
        linkedStudent?.nama?.trim() ||
        letter.data.studentName?.trim() ||
        letter.recipientName?.trim() ||
        '-';
      const className =
        linkedStudent?.rombelSaatIni?.trim() ||
        letter.data.targetClass?.trim() ||
        '';
      const mutationDate =
        letter.data.letterDate?.trim() ||
        letter.letterDate?.trim() ||
        letter.createdAt.slice(0, 10);
      const originOrDestinationSchool =
        mutationType === 'MASUK'
          ? letter.data.originSchool?.trim() || ''
          : letter.data.destinationSchool?.trim() || '';
      const reasonOrNote =
        mutationType === 'KELUAR'
          ? letter.data.transferReason?.trim() || ''
          : letter.data.originSchool?.trim()
            ? `Pindahan dari ${letter.data.originSchool.trim()}`
            : 'Mutasi Masuk';

      const latestUpdatedAt =
        linkedStudent &&
        Date.parse(linkedStudent.updatedAt || '') >
          Date.parse(letter.updatedAt || '')
          ? linkedStudent.updatedAt
          : letter.updatedAt;

      return {
        id: letter.id,
        studentId: linkedStudent?.id ?? letter.studentId ?? null,
        studentName,
        className,
        mutationType,
        mutationDate,
        originOrDestinationSchool,
        reasonOrNote,
        letterNumber: letter.letterNumber || '',
        updatedAt: latestUpdatedAt || letter.createdAt,
      };
    });

  const seenLetterIds = new Set<string>(mutasiFromLetters.map((m) => m.id));
  const seenMutasiCompositeKeys = new Set<string>(
    mutasiFromLetters.map(
      (m) =>
        `${m.mutationType}|${m.studentId || normalizeNameKey(m.studentName)}|${m.mutationDate}`
    )
  );

  const mutasiFromStore: DashboardMutasiItem[] = [];
  for (const mut of deps.mutations || []) {
    if (mut.letterId && seenLetterIds.has(mut.letterId)) continue;
    const linkedStudent =
      (mut.studentId ? studentById.get(mut.studentId) : undefined) ||
      studentByName.get(normalizeNameKey(mut.studentName));
    const studentName = linkedStudent?.nama?.trim() || mut.studentName?.trim() || '-';
    const mutationDate = mut.mutationDate?.trim() || mut.createdAt.slice(0, 10);
    const compositeKey = `${mut.mutationType}|${linkedStudent?.id || mut.studentId || normalizeNameKey(studentName)}|${mutationDate}`;
    if (seenMutasiCompositeKeys.has(compositeKey)) continue;
    seenMutasiCompositeKeys.add(compositeKey);

    const latestUpdatedAt =
      linkedStudent &&
      Date.parse(linkedStudent.updatedAt || '') >
        Date.parse(mut.updatedAt || mut.createdAt || '')
        ? linkedStudent.updatedAt
        : mut.updatedAt || mut.createdAt;

    mutasiFromStore.push({
      id: mut.id,
      studentId: linkedStudent?.id ?? mut.studentId ?? null,
      studentName,
      className: linkedStudent?.rombelSaatIni?.trim() || mut.targetClass?.trim() || '',
      mutationType: mut.mutationType,
      mutationDate,
      originOrDestinationSchool:
        mut.mutationType === 'MASUK'
          ? mut.originSchool?.trim() || ''
          : mut.destinationSchool?.trim() || '',
      reasonOrNote: mut.reasonOrNote?.trim() || (mut.mutationType === 'MASUK' ? 'Mutasi Masuk' : 'Mutasi Keluar'),
      letterNumber: mut.letterNumber || '',
      updatedAt: latestUpdatedAt,
    });
  }

  const mutasiStudents: DashboardMutasiItem[] = [
    ...mutasiFromLetters,
    ...mutasiFromStore,
  ].sort((a, b) => {
    const dateCmp = (b.mutationDate || '').localeCompare(a.mutationDate || '');
    if (dateCmp !== 0) return dateCmp;
    return Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '');
  });

  const mutasiMasukCount = mutasiStudents.filter(
    (m) => m.mutationType === 'MASUK'
  ).length;
  const mutasiKeluarCount = mutasiStudents.filter(
    (m) => m.mutationType === 'KELUAR'
  ).length;

  // 3. Laporan Dokumen untuk Dikirim ke Dinas (100% data riil, tanpa dummy)
  const dinasItems: DashboardDinasItem[] = [];
  const seenDocNames = new Set<string>();

  // 3a. Data langsung dari Menu Laporan (Operator)
  for (const rep of deps.dinasManualReports) {
    const key = normalizeNameKey(rep.documentName);
    if (key) seenDocNames.add(key);
    dinasItems.push(
      buildDinasItemFlags({
        id: `manual:${rep.id}`,
        documentName: rep.documentName,
        recipient: rep.recipient || 'Dinas Pendidikan',
        reportDate: rep.reportDate || '',
        deadlineDate: rep.deadlineDate,
        status: rep.status,
        notes: rep.notes,
        sentDate: rep.sentDate || '',
        sourceType: 'MANUAL_DINAS',
        updatedAt: rep.updatedAt,
        todayDate,
      })
    );
  }

  // 3b. Agenda bertema Dinas dari Agenda Harian sekolah
  for (const agenda of deps.agendaSnapshot.items) {
    if (!isDinasRelatedAgenda(agenda)) continue;
    const key = normalizeNameKey(agenda.title);
    if (key && seenDocNames.has(key)) continue;
    if (key) seenDocNames.add(key);
    dinasItems.push(
      buildDinasItemFlags({
        id: `agenda:${agenda.id}`,
        documentName: agenda.title,
        recipient: agenda.location || 'Dinas Pendidikan',
        reportDate: agenda.createdAt ? agenda.createdAt.slice(0, 10) : '',
        deadlineDate: agenda.date,
        status: mapAgendaStatusToDinasStatus(agenda),
        notes: agenda.notes || agenda.picName || 'Agenda Dinas',
        sentDate: '',
        sourceType: 'AGENDA',
        updatedAt: agenda.updatedAt,
        todayDate,
      })
    );
  }

  // 3c. Surat resmi yang ditujukan ke Dinas / Pengawas / Korwil
  for (const letter of deps.letters) {
    if (!isDinasRelatedLetter(letter)) continue;
    const docName =
      letter.data.customSubject?.trim() ||
      letter.data.customTitle?.trim() ||
      letter.title;
    const key = normalizeNameKey(docName);
    if (key && seenDocNames.has(key)) continue;
    if (key) seenDocNames.add(key);

    const bodyLower = `${letter.data.customSubject || ''} ${letter.data.customBody || ''}`.toLowerCase();
    const status: DinasReportStatus =
      bodyLower.includes('terkirim') || bodyLower.includes('sudah dikirim')
        ? 'SUDAH_DIKIRIM'
        : 'SUDAH_SELESAI';

    dinasItems.push(
      buildDinasItemFlags({
        id: `letter:${letter.id}`,
        documentName: docName,
        recipient:
          letter.recipientName?.trim() ||
          letter.data.customRecipient?.trim() ||
          'Dinas Pendidikan',
        reportDate: letter.createdAt ? letter.createdAt.slice(0, 10) : '',
        deadlineDate: isValidIsoDate(letter.letterDate) ? letter.letterDate : '',
        status,
        notes: letter.letterNumber
          ? `No. Surat: ${letter.letterNumber}`
          : 'Arsip Surat Dinas',
        sentDate:
          status === 'SUDAH_DIKIRIM' && isValidIsoDate(letter.letterDate)
            ? letter.letterDate
            : '',
        sourceType: 'SURAT',
        updatedAt: letter.updatedAt,
        todayDate,
      })
    );
  }

  // 3d. Berkas KGB Guru yang mendekati / jatuh tempo untuk pengajuan ke Dinas
  for (const rem of deps.kgbReminders) {
    if (
      rem.reminderStatus !== 'JATUH_TEMPO' &&
      rem.reminderStatus !== 'MENDEKATI'
    ) {
      continue;
    }
    const docName = `Usulan SK KGB — ${rem.nama}`;
    const key = normalizeNameKey(docName);
    if (key && seenDocNames.has(key)) continue;
    if (key) seenDocNames.add(key);

    dinasItems.push(
      buildDinasItemFlags({
        id: `kgb:${rem.teacherId}`,
        documentName: docName,
        recipient: 'Dinas Pendidikan / BKD',
        reportDate: rem.latestTmtKgb || '',
        deadlineDate: rem.nextKgbDate || '',
        status: 'BELUM_DIKERJAKAN',
        notes: rem.nip ? `NIP ${rem.nip} • ${rem.statusKepegawaian || 'KGB'}` : 'Pengajuan KGB Guru',
        sentDate: '',
        sourceType: 'KGB',
        updatedAt: rem.latestTmtKgb || serverTimeIso,
        todayDate,
      })
    );
  }

  dinasItems.sort((a, b) => {
    const rankDiff = getDinasSortRank(a) - getDinasSortRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.deadlineDate && b.deadlineDate && a.deadlineDate !== b.deadlineDate) {
      return a.deadlineDate.localeCompare(b.deadlineDate);
    }
    if (a.deadlineDate && !b.deadlineDate) return -1;
    if (!a.deadlineDate && b.deadlineDate) return 1;
    return Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '');
  });

  const notStartedCount = dinasItems.filter((d) => d.isNotStarted).length;
  const inProgressCount = dinasItems.filter(
    (d) => d.status === 'SEDANG_DIKERJAKAN'
  ).length;
  const dinasIncompleteCount = dinasItems.filter((d) => d.isIncomplete).length;
  const dinasCompletedCount = dinasItems.filter((d) => d.isCompleted).length;
  const unsentCount = dinasItems.filter((d) => d.isUnsent).length;
  const approachingDeadlineCount = dinasItems.filter(
    (d) => d.isApproachingDeadline
  ).length;
  const overdueCount = dinasItems.filter((d) => d.isOverdue).length;

  const urgentItems = dinasItems.filter(
    (d) =>
      d.isOverdue ||
      d.isApproachingDeadline ||
      d.isIncomplete
  );

  const dinasSentCount = dinasItems.filter(
    (d) => d.status === 'SUDAH_DIKIRIM'
  ).length;

  const staffEntries = Object.values(deps.todayStaffSheet?.entries || {});
  const recordedEntries = staffEntries.filter((e) => Boolean(e.status));
  const presentCount = recordedEntries.filter((e) => e.status === 'HADIR').length;
  const dutyOfficers = staffEntries
    .filter((e) => e.isDutyOfficer && e.teacherName)
    .map((e) => ({
      name: e.teacherName,
      roleLabel: e.roleLabel || 'Guru Piket',
    }));

  const activeAnnouncements = Array.isArray(deps.announcements)
    ? deps.announcements
    : [];
  const announcementImportantCount = activeAnnouncements.filter(
    (a) => a.priority === 'PENTING'
  ).length;

  const activeDinasItems = dinasItems.filter(
    (d) =>
      !d.isCompleted &&
      d.status !== 'SUDAH_SELESAI' &&
      d.status !== 'SUDAH_DIKIRIM'
  );

  return {
    school: deps.school,
    todayDate,
    tomorrowDate,
    serverTimeIso,
    agendasToday,
    agendasTomorrow,
    announcements: activeAnnouncements,
    mutasiStudents,
    dinasReports: activeDinasItems,
    warnings: {
      hasWarnings:
        overdueCount > 0 ||
        approachingDeadlineCount > 0 ||
        dinasIncompleteCount > 0,
      notStartedCount,
      inProgressCount,
      unsentCount,
      approachingDeadlineCount,
      overdueCount,
      urgentItems,
    },
    stats: {
      agendaTodayCount: agendasToday.length,
      agendaTomorrowCount: agendasTomorrow.length,
      agendaReminderCount: agendasToday.length + agendasTomorrow.length,
      agendaOngoingCount,
      mutasiTotalCount: mutasiStudents.length,
      mutasiMasukCount,
      mutasiKeluarCount,
      announcementActiveCount: activeAnnouncements.length,
      announcementImportantCount,
      dinasTotalCount: activeDinasItems.length,
      dinasPendingCount: unsentCount,
      dinasSentCount,
      dinasIncompleteCount,
      dinasCompletedCount,
      dinasOverdueCount: overdueCount,
      dinasApproachingCount: approachingDeadlineCount,
    },
    staffSummary: {
      totalStaff: Math.max(deps.teachersCount ?? 0, staffEntries.length),
      recordedCount: recordedEntries.length,
      presentCount,
      dutyOfficers,
      dutyNotes: deps.todayStaffSheet?.dutyNotes || '',
    },
  };
}
