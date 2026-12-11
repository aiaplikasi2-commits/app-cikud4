import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  EduCalendarCategory,
  EduCalendarEventInput,
  EduCalendarEventRecord,
  EduCalendarStoreSnapshot,
} from '../src/types/calendar.ts';

export class CalendarStoreError extends Error {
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

function sanitizeCategory(val: unknown): EduCalendarCategory {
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

function sanitizeSemester(val: unknown): 'Ganjil' | 'Genap' | 'Semua' {
  if (val === 'Ganjil' || val === 'Genap') return val;
  return 'Semua';
}

export function createCalendarStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'calendar-store.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): EduCalendarStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return { events: [] };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<EduCalendarStoreSnapshot>;
      return {
        events: Array.isArray(parsed.events) ? parsed.events : [],
      };
    } catch {
      return { events: [] };
    }
  }

  function writeAllAtomic(data: EduCalendarStoreSnapshot): void {
    ensureDir();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, dataFile);
  }

  function listEvents(filters?: {
    academicYear?: string;
    semester?: string;
    category?: string;
    month?: string;
  }): EduCalendarEventRecord[] {
    const data = readAll();
    const ay = cleanStr(filters?.academicYear, 40);
    const sem = cleanStr(filters?.semester, 20);
    const cat = cleanStr(filters?.category, 40).toUpperCase();
    const month = cleanStr(filters?.month, 7);

    return data.events
      .filter((ev) => {
        if (ay && ev.academicYear && ev.academicYear !== ay) return false;
        if (
          sem &&
          sem !== 'Semua' &&
          ev.semester !== 'Semua' &&
          ev.semester !== sem
        ) {
          return false;
        }
        if (cat && cat !== 'ALL' && ev.category !== cat) return false;
        if (month && /^\d{4}-\d{2}$/.test(month)) {
          const startYm = ev.startDate.slice(0, 7);
          const endYm = (ev.endDate || ev.startDate).slice(0, 7);
          if (month < startYm || month > endYm) return false;
        }
        return true;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }

  function getEventById(id: string): EduCalendarEventRecord | null {
    return readAll().events.find((e) => e.id === id) || null;
  }

  function createEvent(
    input: Partial<EduCalendarEventInput>,
    linkedAgendaId: string | null = null
  ): EduCalendarEventRecord {
    const title = cleanStr(input.title, 200);
    const startDate = cleanStr(input.startDate, 20);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      throw new CalendarStoreError(
        400,
        'Judul kegiatan dan tanggal mulai (YYYY-MM-DD) wajib diisi.'
      );
    }
    const rawEnd = cleanStr(input.endDate, 20);
    const endDate =
      /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) && rawEnd >= startDate
        ? rawEnd
        : startDate;
    const nowIso = new Date().toISOString();

    const record: EduCalendarEventRecord = {
      id: `cal_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      academicYear: cleanStr(input.academicYear, 40) || '2026/2027',
      semester: sanitizeSemester(input.semester),
      title,
      startDate,
      endDate,
      category: sanitizeCategory(input.category),
      syncToAgenda: Boolean(input.syncToAgenda),
      linkedAgendaId,
      description: cleanStr(input.description, 1000),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.events.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateEvent(
    id: string,
    input: Partial<EduCalendarEventInput> & { linkedAgendaId?: string | null }
  ): EduCalendarEventRecord {
    const data = readAll();
    const idx = data.events.findIndex((e) => e.id === id);
    if (idx === -1) {
      throw new CalendarStoreError(404, 'Agenda kalender pendidikan tidak ditemukan.');
    }
    const existing = data.events[idx];
    const startDate =
      input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate.trim())
        ? input.startDate.trim()
        : existing.startDate;
    const rawEnd = cleanStr(input.endDate ?? existing.endDate, 20);
    const endDate =
      /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) && rawEnd >= startDate
        ? rawEnd
        : startDate;

    const updated: EduCalendarEventRecord = {
      ...existing,
      academicYear: cleanStr(input.academicYear ?? existing.academicYear, 40) || existing.academicYear,
      semester: input.semester ? sanitizeSemester(input.semester) : existing.semester,
      title: cleanStr(input.title ?? existing.title, 200) || existing.title,
      startDate,
      endDate,
      category: input.category ? sanitizeCategory(input.category) : existing.category,
      syncToAgenda:
        input.syncToAgenda !== undefined ? Boolean(input.syncToAgenda) : existing.syncToAgenda,
      linkedAgendaId:
        input.linkedAgendaId !== undefined
          ? input.linkedAgendaId
          : existing.linkedAgendaId,
      description: cleanStr(input.description ?? existing.description, 1000),
      updatedAt: new Date().toISOString(),
    };

    data.events[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function deleteEvent(id: string): EduCalendarEventRecord | null {
    const data = readAll();
    const idx = data.events.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const [removed] = data.events.splice(idx, 1);
    writeAllAtomic(data);
    return removed;
  }

  function getSnapshot(): EduCalendarStoreSnapshot {
    return readAll();
  }

  function restoreFromCloud(
    incoming: Partial<EduCalendarStoreSnapshot> | undefined
  ): { restored: number; updated: number } {
    if (!incoming || !Array.isArray(incoming.events)) {
      return { restored: 0, updated: 0 };
    }
    const current = readAll();
    const map = new Map<string, EduCalendarEventRecord>();
    for (const item of current.events) map.set(item.id, item);

    let restored = 0;
    let updated = 0;
    for (const item of incoming.events) {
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

    if (restored > 0 || updated > 0) {
      writeAllAtomic({ events: Array.from(map.values()) });
    }
    return { restored, updated };
  }

  return {
    listEvents,
    getEventById,
    createEvent,
    updateEvent,
    deleteEvent,
    getSnapshot,
    restoreFromCloud,
  };
}
