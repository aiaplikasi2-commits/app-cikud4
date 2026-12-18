import type {
  MonthlyAttendanceResponse,
  MonthlyAttendanceStudentRow,
  PeriodAttendanceRecapResponse,
  RecapStudentRow,
} from '../types/attendance';
import { formatWhatsAppReport } from './exportAndShare';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS_FULL_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatIndonesianDateFull(isoDate: string): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((isoDate || '').trim());
  if (!m) return isoDate || '-';
  const y = Number.parseInt(m[1], 10);
  const mo = Number.parseInt(m[2], 10);
  const d = Number.parseInt(m[3], 10);
  const monthName = INDONESIAN_MONTHS[mo - 1] || m[2];
  const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  const dayName = WEEKDAYS_FULL_ID[wd] || '';
  return `${dayName ? `${dayName}, ` : ''}${String(d).padStart(2, '0')} ${monthName} ${y}`;
}

export function formatIndonesianMonthLabel(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec((monthIso || '').trim());
  if (!m) return monthIso || '-';
  const monthName = INDONESIAN_MONTHS[Number.parseInt(m[2], 10) - 1] || m[2];
  return `${monthName} ${m[1]}`;
}

function deduplicateById<
  T extends { id: string; nama?: string; nisn?: string; nipd?: string },
>(items: T[]): T[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item || !item.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    const cleanName = (item.nama || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const rawNisn = (item.nisn || '').replace(/\D/g, '');
    const cleanNisn = rawNisn.length >= 6 && !/^0+$/.test(rawNisn) ? rawNisn.replace(/^0+/, '') : '';
    const cleanNipd = (item.nipd || '').replace(/[\s-]+/g, '').toUpperCase();
    const identityKey =
      cleanName && cleanNisn
        ? `nisn:${cleanNisn}:${cleanName}`
        : cleanName && cleanNipd
          ? `nipd:${cleanName}:${cleanNipd}`
          : '';
    if (identityKey && seenKeys.has(identityKey)) continue;
    if (identityKey) seenKeys.add(identityKey);
    result.push(item);
  }
  return result;
}

function statusFullLabel(st: string): string {
  if (st === 'S') return 'Sakit';
  if (st === 'I') return 'Izin';
  if (st === 'A') return 'Alpa';
  if (st === 'H') return 'Hadir';
  return 'Belum diisi';
}

export function buildDailyAttendanceShareText(
  data: MonthlyAttendanceResponse,
  dateIso: string
): string {
  const isEkskul = data.targetType === 'EXTRACURRICULAR' || Boolean(data.ekskul);
  const targetLabel = isEkskul
    ? `Ekstrakurikuler ${data.ekskul?.name || data.selectedRombel || '-'}`
    : `Kelas ${data.selectedRombel || '-'}`;
  const leaderLabel = isEkskul
    ? `Pembina: ${data.ekskul?.pembinaName || data.waliKelas.teacherName || '-'}`
    : `Wali Kelas: ${data.waliKelas.teacherName || '-'}`;

  const students = deduplicateById<MonthlyAttendanceStudentRow>(data.students || []);
  let male = 0;
  let female = 0;
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;
  let belum = 0;

  const nonPresent: Array<{
    nama: string;
    status: 'S' | 'I' | 'A';
    note: string;
  }> = [];

  for (const st of students) {
    const jk = (st.jk || '').trim().toUpperCase();
    if (jk === 'L') male++;
    if (jk === 'P') female++;

    const raw = st.statuses?.[dateIso] ?? '';
    const note = (st.notes?.[dateIso] || '').trim();
    if (raw === 'H') hadir++;
    else if (raw === 'S') {
      sakit++;
      nonPresent.push({ nama: st.nama, status: 'S', note });
    } else if (raw === 'I') {
      izin++;
      nonPresent.push({ nama: st.nama, status: 'I', note });
    } else if (raw === 'A') {
      alpa++;
      nonPresent.push({ nama: st.nama, status: 'A', note });
    } else if (raw !== 'LIBUR') {
      belum++;
    }
  }

  const recorded = hadir + sakit + izin + alpa;
  const pct = recorded > 0 ? Math.round((hadir / recorded) * 1000) / 10 : 0;

  const lines: string[] = [
    `Tanggal Absensi: *${formatIndonesianDateFull(dateIso)}*`,
    leaderLabel,
    `Jumlah Peserta: ${students.length} (L: ${male} | P: ${female})`,
    '',
    '*Ringkasan Kehadiran:*',
    `• Hadir (H): ${hadir}`,
    `• Sakit (S): ${sakit}`,
    `• Izin (I): ${izin}`,
    `• Alpa (A): ${alpa}`,
  ];

  if (belum > 0) {
    lines.push(`• Belum Diisi: ${belum}`);
  }
  lines.push(`• Persentase Hadir: ${recorded > 0 ? `${pct}%` : 'Belum ada data terisi'}`);
  lines.push('');

  if (nonPresent.length > 0) {
    lines.push(`*Daftar Siswa Tidak Hadir (${nonPresent.length}):*`);
    const maxList = 35;
    nonPresent.slice(0, maxList).forEach((item, idx) => {
      const noteText = item.note ? ` — _${item.note}_` : '';
      lines.push(`${idx + 1}. ${item.nama} (*${statusFullLabel(item.status)}*)${noteText}`);
    });
    if (nonPresent.length > maxList) {
      lines.push(`... dan ${nonPresent.length - maxList} siswa lainnya.`);
    }
  } else if (recorded > 0 && belum === 0) {
    lines.push('Semua peserta tercatat *Hadir (100%)* pada tanggal ini.');
  } else if (recorded === 0) {
    lines.push('Belum ada absensi yang diisi pada tanggal ini.');
  } else {
    lines.push('Tidak ada siswa Sakit/Izin/Alpa pada tanggal yang sudah diisi.');
  }

  return formatWhatsAppReport({
    title: `LAPORAN ABSENSI HARIAN (${targetLabel})`,
    schoolName: data.context.schoolName,
    subtitle: `TA ${data.context.academicYear || '-'} · Semester ${data.context.semester || '-'}`,
    lines,
  });
}

export function buildMonthlyAttendanceShareText(
  data: MonthlyAttendanceResponse
): string {
  const isEkskul = data.targetType === 'EXTRACURRICULAR' || Boolean(data.ekskul);
  const targetLabel = isEkskul
    ? `Ekstrakurikuler ${data.ekskul?.name || data.selectedRombel || '-'}`
    : `Kelas ${data.selectedRombel || '-'}`;
  const leaderLabel = isEkskul
    ? `Pembina: ${data.ekskul?.pembinaName || data.waliKelas.teacherName || '-'}`
    : `Wali Kelas: ${data.waliKelas.teacherName || '-'}`;

  const students = deduplicateById<MonthlyAttendanceStudentRow>(data.students || []);
  let male = 0;
  let female = 0;
  let totalH = 0;
  let totalS = 0;
  let totalI = 0;
  let totalA = 0;
  let totalBelum = 0;

  const absentRows: MonthlyAttendanceStudentRow[] = [];

  for (const st of students) {
    const jk = (st.jk || '').trim().toUpperCase();
    if (jk === 'L') male++;
    if (jk === 'P') female++;

    totalH += st.totals.hadir || 0;
    totalS += st.totals.sakit || 0;
    totalI += st.totals.izin || 0;
    totalA += st.totals.alpa || 0;
    totalBelum += st.totals.belum || 0;

    if ((st.totals.sakit || 0) + (st.totals.izin || 0) + (st.totals.alpa || 0) > 0) {
      absentRows.push(st);
    }
  }

  absentRows.sort((a, b) => {
    const scoreA = a.totals.alpa * 100 + a.totals.izin * 10 + a.totals.sakit;
    const scoreB = b.totals.alpa * 100 + b.totals.izin * 10 + b.totals.sakit;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.nama.localeCompare(b.nama, 'id');
  });

  const recorded = totalH + totalS + totalI + totalA;
  const rate = recorded > 0 ? Math.round((totalH / recorded) * 1000) / 10 : 0;

  const lines: string[] = [
    `Periode: *Bulan ${formatIndonesianMonthLabel(data.month)}*`,
    leaderLabel,
    `Jumlah Peserta: ${students.length} (L: ${male} | P: ${female})`,
    '',
    '*Rekapitulasi Kehadiran Bulan Ini:*',
    `• Hadir (H): ${totalH}`,
    `• Sakit (S): ${totalS}`,
    `• Izin (I): ${totalI}`,
    `• Alpa (A): ${totalA}`,
  ];
  if (totalBelum > 0) {
    lines.push(`• Hari Efektif Belum Diisi: ${totalBelum}`);
  }
  lines.push(`• Tingkat Kehadiran: ${recorded > 0 ? `${rate}%` : 'Belum ada data'}`);
  lines.push('');

  if (absentRows.length > 0) {
    lines.push(`*Siswa dengan Catatan Ketidakhadiran (${absentRows.length}):*`);
    const maxList = 30;
    absentRows.slice(0, maxList).forEach((st, idx) => {
      const parts: string[] = [];
      if (st.totals.sakit > 0) parts.push(`S:${st.totals.sakit}`);
      if (st.totals.izin > 0) parts.push(`I:${st.totals.izin}`);
      if (st.totals.alpa > 0) parts.push(`A:${st.totals.alpa}`);
      lines.push(
        `${idx + 1}. ${st.nama} — ${parts.join(', ')} (H:${st.totals.hadir}, ${st.totals.percentage}%)`
      );
    });
    if (absentRows.length > maxList) {
      lines.push(`... dan ${absentRows.length - maxList} siswa lainnya.`);
    }
  } else if (recorded > 0) {
    lines.push('Seluruh peserta yang tercatat hadir penuh tanpa S/I/A.');
  } else {
    lines.push('Belum ada data kehadiran yang diisi pada bulan ini.');
  }

  return formatWhatsAppReport({
    title: `REKAP ABSENSI BULANAN (${targetLabel})`,
    schoolName: data.context.schoolName,
    subtitle: `TA ${data.context.academicYear || '-'} · Semester ${data.context.semester || '-'}`,
    lines,
  });
}

export function buildPeriodRecapShareText(
  recap: PeriodAttendanceRecapResponse
): string {
  const isAnnual = recap.periodKind === 'ANNUAL';
  const isEkskul = recap.targetType === 'EXTRACURRICULAR';
  const targetLabel = isEkskul
    ? `Ekstrakurikuler ${recap.selectedTargetLabel || '-'}`
    : `Kelas ${recap.selectedTargetLabel || '-'}`;

  const students = deduplicateById<RecapStudentRow>(recap.students || []);
  let male = 0;
  let female = 0;
  let totalH = 0;
  let totalS = 0;
  let totalI = 0;
  let totalA = 0;
  let totalBelum = 0;

  const absentRows: RecapStudentRow[] = [];

  for (const st of students) {
    const jk = (st.jk || '').trim().toUpperCase();
    if (jk === 'L') male++;
    if (jk === 'P') female++;

    totalH += st.totals.hadir || 0;
    totalS += st.totals.sakit || 0;
    totalI += st.totals.izin || 0;
    totalA += st.totals.alpa || 0;
    totalBelum += st.totals.belum || 0;

    if ((st.totals.sakit || 0) + (st.totals.izin || 0) + (st.totals.alpa || 0) > 0) {
      absentRows.push(st);
    }
  }

  absentRows.sort((a, b) => {
    const scoreA = a.totals.alpa * 100 + a.totals.izin * 10 + a.totals.sakit;
    const scoreB = b.totals.alpa * 100 + b.totals.izin * 10 + b.totals.sakit;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.nama.localeCompare(b.nama, 'id');
  });

  const recorded = totalH + totalS + totalI + totalA;
  const rate = recorded > 0 ? Math.round((totalH / recorded) * 1000) / 10 : 0;

  const lines: string[] = [
    `Periode: *${isAnnual ? 'Tahunan' : `Semester ${recap.semester}`} · TA ${recap.academicYear}*`,
    `${recap.leaderLabel}: ${recap.leaderName || '-'}`,
    `Jumlah Peserta: ${students.length} (L: ${male} | P: ${female})`,
    '',
    '*Rekapitulasi Total Periode:*',
    `• Hadir (H): ${totalH}`,
    `• Sakit (S): ${totalS}`,
    `• Izin (I): ${totalI}`,
    `• Alpa (A): ${totalA}`,
  ];
  if (totalBelum > 0) {
    lines.push(`• Hari Efektif Belum Diisi: ${totalBelum}`);
  }
  lines.push(`• Tingkat Kehadiran: ${recorded > 0 ? `${rate}%` : 'Belum ada data'}`);

  const monthLines: string[] = [];
  for (const m of recap.months) {
    let mh = 0;
    let ms = 0;
    let mi = 0;
    let ma = 0;
    for (const st of students) {
      const cell = st.monthlyBreakdown[m.month];
      if (!cell) continue;
      mh += cell.hadir || 0;
      ms += cell.sakit || 0;
      mi += cell.izin || 0;
      ma += cell.alpa || 0;
    }
    const mRec = mh + ms + mi + ma;
    if (mRec > 0) {
      const mPct = Math.round((mh / mRec) * 1000) / 10;
      monthLines.push(`• ${m.label}: H=${mh}, S=${ms}, I=${mi}, A=${ma} (${mPct}%)`);
    }
  }

  if (monthLines.length > 0) {
    lines.push('');
    lines.push('*Ringkasan Per Bulan:*');
    lines.push(...monthLines);
  }

  lines.push('');
  if (absentRows.length > 0) {
    lines.push(`*Siswa dengan Catatan S/I/A (${absentRows.length}):*`);
    const maxList = 30;
    absentRows.slice(0, maxList).forEach((st, idx) => {
      const parts: string[] = [];
      if (st.totals.sakit > 0) parts.push(`S:${st.totals.sakit}`);
      if (st.totals.izin > 0) parts.push(`I:${st.totals.izin}`);
      if (st.totals.alpa > 0) parts.push(`A:${st.totals.alpa}`);
      lines.push(
        `${idx + 1}. ${st.nama} — ${parts.join(', ')} (H:${st.totals.hadir}, ${st.totals.percentage}%)`
      );
    });
    if (absentRows.length > maxList) {
      lines.push(`... dan ${absentRows.length - maxList} siswa lainnya.`);
    }
  } else if (recorded > 0) {
    lines.push('Seluruh peserta hadir penuh tanpa catatan S/I/A.');
  } else {
    lines.push('Belum ada data absensi pada periode ini.');
  }

  return formatWhatsAppReport({
    title: isAnnual
      ? `REKAP ABSENSI TAHUNAN (${targetLabel})`
      : `REKAP ABSENSI SEMESTER ${recap.semester.toUpperCase()} (${targetLabel})`,
    schoolName: recap.context.schoolName,
    lines,
  });
}
