import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  GuestLogInputPayload,
  GuestLogRecord,
  GuestVisitorType,
  IncidentCategory,
  IncidentLogInputPayload,
  IncidentLogRecord,
  SchoolDocCategory,
  SchoolDocumentChunkSyncPayload,
  SchoolDocumentRecord,
  SchoolOpsStoreSnapshot,
  StaffAttendanceEntry,
  StaffAttendanceSheet,
  StaffAttendanceStatus,
} from '../src/types/schoolOps.ts';

export class SchoolOpsStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_STAFF_STATUS = new Set<StaffAttendanceStatus | ''>([
  '',
  'HADIR',
  'DINAS_LUAR',
  'SAKIT',
  'IZIN',
  'CUTI',
]);
const VALID_VISITOR_TYPES = new Set<GuestVisitorType>([
  'PENGAWAS',
  'DINAS',
  'WALI_MURID',
  'TAMU_UMUM',
]);
const VALID_INCIDENT_CATS = new Set<IncidentCategory>([
  'UKS_KESEHATAN',
  'KEDISIPLINAN',
  'PRESTASI',
  'KONSELING',
  'LAINNYA',
]);
const VALID_DOC_CATS = new Set<SchoolDocCategory>([
  'SK_SEKOLAH',
  'AKREDITASI',
  'KURIKULUM_JADWAL',
  'KEPEGAWAIAN',
  'KESISWAAN',
  'SARPRAS_KEUANGAN',
  'LAINNYA',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeDate(val: unknown): string {
  const s = cleanStr(val, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

export function createSchoolOpsStore(storageDir: string) {
  const opsFile = path.resolve(storageDir, 'school-ops.json');
  const docsDir = path.resolve(storageDir, 'school-docs');

  function ensureDirs(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
    if (!fs.existsSync(docsDir)) {
      fs.mkdirSync(docsDir, { recursive: true });
    }
  }

  function readAll(): SchoolOpsStoreSnapshot {
    ensureDirs();
    if (!fs.existsSync(opsFile)) {
      return { staffSheets: {}, guests: [], incidents: [], documents: [] };
    }
    try {
      const raw = fs.readFileSync(opsFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SchoolOpsStoreSnapshot>;
      return {
        staffSheets:
          parsed.staffSheets && typeof parsed.staffSheets === 'object'
            ? parsed.staffSheets
            : {},
        guests: Array.isArray(parsed.guests) ? parsed.guests : [],
        incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      };
    } catch {
      return { staffSheets: {}, guests: [], incidents: [], documents: [] };
    }
  }

  function writeAllAtomic(data: SchoolOpsStoreSnapshot): void {
    ensureDirs();
    const tempPath = `${opsFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, opsFile);
  }

  // ==================== STAFF ATTENDANCE & PIKET ====================

  function getStaffSheet(dateIso: string): StaffAttendanceSheet | null {
    const cleanDate = sanitizeDate(dateIso);
    if (!cleanDate) return null;
    const data = readAll();
    return data.staffSheets[cleanDate] || null;
  }

  function saveStaffSheet(payload: {
    date: string;
    dutyNotes?: string;
    updatedBy: string;
    entries: Array<{
      teacherId: string;
      teacherName: string;
      teacherNip?: string;
      roleLabel?: string;
      status: string;
      checkInTime?: string;
      isDutyOfficer?: boolean;
      note?: string;
    }>;
  }): StaffAttendanceSheet {
    const cleanDate = sanitizeDate(payload.date);
    if (!cleanDate) {
      throw new SchoolOpsStoreError(400, 'Tanggal presensi PTK tidak valid.');
    }

    const entriesMap: Record<string, StaffAttendanceEntry> = {};
    for (const item of payload.entries || []) {
      const tid = cleanStr(item.teacherId, 128);
      if (!tid) continue;
      const st = String(item.status ?? '').trim().toUpperCase() as StaffAttendanceStatus | '';
      entriesMap[tid] = {
        teacherId: tid,
        teacherName: cleanStr(item.teacherName, 150) || 'PTK',
        teacherNip: cleanStr(item.teacherNip, 40),
        roleLabel: cleanStr(item.roleLabel, 80) || 'Guru',
        status: VALID_STAFF_STATUS.has(st) ? st : '',
        checkInTime: cleanStr(item.checkInTime, 10),
        isDutyOfficer: Boolean(item.isDutyOfficer),
        note: cleanStr(item.note, 200),
      };
    }

    const sheet: StaffAttendanceSheet = {
      date: cleanDate,
      dutyNotes: cleanStr(payload.dutyNotes, 500),
      updatedBy: cleanStr(payload.updatedBy, 120) || 'Operator',
      updatedAt: new Date().toISOString(),
      entries: entriesMap,
    };

    const data = readAll();
    data.staffSheets[cleanDate] = sheet;
    writeAllAtomic(data);
    return sheet;
  }

  function getMonthlyStaffSheets(monthYm: string): StaffAttendanceSheet[] {
    if (!/^\d{4}-\d{2}$/.test((monthYm || '').trim())) return [];
    const data = readAll();
    return Object.values(data.staffSheets)
      .filter((s) => s.date.startsWith(monthYm))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // ==================== GUESTBOOK ====================

  function listGuests(search?: string): GuestLogRecord[] {
    const data = readAll();
    const q = (search || '').trim().toLowerCase();
    return data.guests
      .filter((g) => {
        if (!q) return true;
        return `${g.guestName} ${g.institution} ${g.purpose} ${g.metWith} ${g.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (a.visitDate !== b.visitDate) return b.visitDate.localeCompare(a.visitDate);
        return (b.visitTime || '').localeCompare(a.visitTime || '');
      });
  }

  function createGuest(
    payload: Partial<GuestLogInputPayload>,
    createdByName: string
  ): GuestLogRecord {
    const visitDate = sanitizeDate(payload.visitDate);
    if (!visitDate) {
      throw new SchoolOpsStoreError(400, 'Tanggal kunjungan wajib diisi.');
    }
    const guestName = cleanStr(payload.guestName, 160);
    if (!guestName) {
      throw new SchoolOpsStoreError(400, 'Nama tamu wajib diisi.');
    }
    const purpose = cleanStr(payload.purpose, 300);
    if (!purpose) {
      throw new SchoolOpsStoreError(400, 'Keperluan kunjungan wajib diisi.');
    }
    const vtRaw = String(payload.visitorType ?? 'TAMU_UMUM')
      .trim()
      .toUpperCase() as GuestVisitorType;
    const now = new Date().toISOString();

    const record: GuestLogRecord = {
      id: `gst_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      visitDate,
      visitTime: cleanStr(payload.visitTime, 10) || '08:00',
      guestName,
      institution: cleanStr(payload.institution, 160),
      visitorType: VALID_VISITOR_TYPES.has(vtRaw) ? vtRaw : 'TAMU_UMUM',
      purpose,
      metWith: cleanStr(payload.metWith, 150),
      phone: cleanStr(payload.phone, 40),
      notes: cleanStr(payload.notes, 400),
      createdByName: cleanStr(createdByName, 120) || 'Petugas Piket',
      createdAt: now,
      updatedAt: now,
    };

    const data = readAll();
    data.guests.push(record);
    writeAllAtomic(data);
    return record;
  }

  function removeGuest(id: string): void {
    const data = readAll();
    const next = data.guests.filter((g) => g.id !== id);
    if (next.length === data.guests.length) {
      throw new SchoolOpsStoreError(404, 'Data buku tamu tidak ditemukan.');
    }
    data.guests = next;
    writeAllAtomic(data);
  }

  // ==================== INCIDENT / UKS LOGS ====================

  function listIncidents(filters?: {
    category?: string;
    search?: string;
  }): IncidentLogRecord[] {
    const data = readAll();
    const cat = (filters?.category || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();
    return data.incidents
      .filter((i) => {
        if (cat && cat !== 'ALL' && i.category !== cat) return false;
        if (q) {
          const hay =
            `${i.studentName} ${i.className} ${i.title} ${i.description} ${i.handling}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.incidentDate.localeCompare(a.incidentDate));
  }

  function createIncident(
    payload: Partial<IncidentLogInputPayload>,
    recordedByName: string
  ): IncidentLogRecord {
    const incidentDate = sanitizeDate(payload.incidentDate);
    if (!incidentDate) {
      throw new SchoolOpsStoreError(400, 'Tanggal catatan wajib diisi.');
    }
    const studentName = cleanStr(payload.studentName, 160);
    if (!studentName) {
      throw new SchoolOpsStoreError(400, 'Nama siswa wajib diisi.');
    }
    const title = cleanStr(payload.title, 200);
    if (!title) {
      throw new SchoolOpsStoreError(400, 'Judul kejadian / keluhan UKS wajib diisi.');
    }
    const catRaw = String(payload.category ?? 'UKS_KESEHATAN')
      .trim()
      .toUpperCase() as IncidentCategory;
    const now = new Date().toISOString();

    const record: IncidentLogRecord = {
      id: `inc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      incidentDate,
      studentId: cleanStr(payload.studentId, 128),
      studentName,
      className: cleanStr(payload.className, 60),
      category: VALID_INCIDENT_CATS.has(catRaw) ? catRaw : 'LAINNYA',
      title,
      description: cleanStr(payload.description, 600),
      handling: cleanStr(payload.handling, 500),
      recordedByName: cleanStr(recordedByName, 120) || 'Petugas Piket',
      createdAt: now,
      updatedAt: now,
    };

    const data = readAll();
    data.incidents.push(record);
    writeAllAtomic(data);
    return record;
  }

  function removeIncident(id: string): void {
    const data = readAll();
    const next = data.incidents.filter((i) => i.id !== id);
    if (next.length === data.incidents.length) {
      throw new SchoolOpsStoreError(404, 'Catatan kejadian / UKS tidak ditemukan.');
    }
    data.incidents = next;
    writeAllAtomic(data);
  }

  // ==================== SCHOOL DOCUMENTS VAULT ====================

  function listDocuments(filters?: {
    category?: string;
    search?: string;
  }): SchoolDocumentRecord[] {
    const data = readAll();
    const cat = (filters?.category || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();
    return data.documents
      .filter((d) => {
        if (cat && cat !== 'ALL' && d.category !== cat) return false;
        if (q) {
          const hay =
            `${d.title} ${d.documentNumber} ${d.academicYear} ${d.notes} ${d.fileOriginalName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  function parseDataUrl(
    dataUrl: string,
    fallbackMime?: string
  ): { buffer: Buffer; mimeType: string } {
    const match = /^data:([^;]+);base64,(.+)$/i.exec((dataUrl || '').trim());
    if (!match) {
      throw new SchoolOpsStoreError(400, 'Format berkas unggahan tidak valid.');
    }
    const mimeType = (match[1] || fallbackMime || '').toLowerCase();
    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      throw new SchoolOpsStoreError(
        400,
        'Format berkas harus PDF, PNG, JPG, atau WEBP.'
      );
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      throw new SchoolOpsStoreError(
        400,
        'Ukuran dokumen maksimal 5 MB.'
      );
    }
    return { buffer, mimeType };
  }

  function getExtFromMime(mimeType: string): string {
    if (mimeType === 'application/pdf') return 'pdf';
    if (mimeType === 'image/png') return 'png';
    if (mimeType === 'image/webp') return 'webp';
    return 'jpg';
  }

  function createDocument(payload: {
    title: string;
    category: SchoolDocCategory;
    documentNumber?: string;
    documentDate?: string;
    academicYear?: string;
    notes?: string;
    originalName: string;
    mimeType?: string;
    dataUrl: string;
    uploadedByName: string;
  }): SchoolDocumentRecord {
    const title = cleanStr(payload.title, 200);
    if (!title) {
      throw new SchoolOpsStoreError(400, 'Judul dokumen wajib diisi.');
    }
    const { buffer, mimeType } = parseDataUrl(payload.dataUrl, payload.mimeType);
    const id = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const ext = getExtFromMime(mimeType);
    const fileName = `${id}.${ext}`;
    ensureDirs();
    const fullPath = path.resolve(docsDir, fileName);
    if (!fullPath.startsWith(docsDir + path.sep)) {
      throw new SchoolOpsStoreError(400, 'Nama berkas tidak valid.');
    }
    fs.writeFileSync(fullPath, buffer);

    const catRaw = String(payload.category ?? 'SK_SEKOLAH')
      .trim()
      .toUpperCase() as SchoolDocCategory;
    const now = new Date().toISOString();

    const record: SchoolDocumentRecord = {
      id,
      title,
      category: VALID_DOC_CATS.has(catRaw) ? catRaw : 'LAINNYA',
      documentNumber: cleanStr(payload.documentNumber, 100),
      documentDate: sanitizeDate(payload.documentDate),
      academicYear: cleanStr(payload.academicYear, 40),
      notes: cleanStr(payload.notes, 400),
      fileName,
      fileOriginalName: cleanStr(payload.originalName, 180) || fileName,
      fileMimeType: mimeType,
      fileSize: buffer.length,
      uploadedByName: cleanStr(payload.uploadedByName, 120) || 'Operator',
      createdAt: now,
      updatedAt: now,
    };

    const data = readAll();
    data.documents.push(record);
    writeAllAtomic(data);
    return record;
  }

  function getDocumentFile(id: string): {
    record: SchoolDocumentRecord;
    filePath: string;
  } | null {
    const data = readAll();
    const record = data.documents.find((d) => d.id === id);
    if (!record || !record.fileName) return null;
    const safeName = path.basename(record.fileName);
    const filePath = path.resolve(docsDir, safeName);
    if (!filePath.startsWith(docsDir + path.sep) || !fs.existsSync(filePath)) {
      return null;
    }
    return { record, filePath };
  }

  function removeDocument(id: string): void {
    const data = readAll();
    const target = data.documents.find((d) => d.id === id);
    if (!target) {
      throw new SchoolOpsStoreError(404, 'Dokumen sekolah tidak ditemukan.');
    }
    if (target.fileName) {
      const safeName = path.basename(target.fileName);
      const filePath = path.resolve(docsDir, safeName);
      if (filePath.startsWith(docsDir + path.sep) && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore file unlink failure
        }
      }
    }
    data.documents = data.documents.filter((d) => d.id !== id);
    writeAllAtomic(data);
  }

  function getDocumentSyncPayloads(): SchoolDocumentChunkSyncPayload[] {
    const data = readAll();
    const results: SchoolDocumentChunkSyncPayload[] = [];
    for (const doc of data.documents) {
      if (!doc.fileName) continue;
      const safeName = path.basename(doc.fileName);
      const fullPath = path.resolve(docsDir, safeName);
      if (!fullPath.startsWith(docsDir + path.sep) || !fs.existsSync(fullPath)) {
        continue;
      }
      try {
        const buf = fs.readFileSync(fullPath);
        if (buf.length > 5 * 1024 * 1024) continue;
        results.push({
          docId: doc.id,
          fileName: doc.fileName,
          originalName: doc.fileOriginalName,
          mimeType: doc.fileMimeType,
          size: buf.length,
          dataUrl: `data:${doc.fileMimeType};base64,${buf.toString('base64')}`,
          updatedAt: doc.updatedAt,
        });
      } catch {
        // Skip unreadable file
      }
    }
    return results;
  }

  function getSnapshot(): SchoolOpsStoreSnapshot {
    return readAll();
  }

  function mergeSnapshot(
    incoming: Partial<SchoolOpsStoreSnapshot>,
    incomingFiles?: SchoolDocumentChunkSyncPayload[]
  ): number {
    const current = readAll();
    let added = 0;

    for (const [dateKey, sheet] of Object.entries(incoming.staffSheets || {})) {
      if (!sheet?.date) continue;
      const prev = current.staffSheets[dateKey];
      if (!prev || (sheet.updatedAt || '') > (prev.updatedAt || '')) {
        current.staffSheets[dateKey] = sheet;
        if (!prev) added++;
      }
    }

    const guestMap = new Map(current.guests.map((g) => [g.id, g]));
    for (const g of incoming.guests || []) {
      if (!g?.id || !g.guestName) continue;
      const prev = guestMap.get(g.id);
      if (!prev) {
        guestMap.set(g.id, g);
        added++;
      } else if ((g.updatedAt || '') > (prev.updatedAt || '')) {
        guestMap.set(g.id, g);
      }
    }

    const incMap = new Map(current.incidents.map((i) => [i.id, i]));
    for (const i of incoming.incidents || []) {
      if (!i?.id || !i.studentName) continue;
      const prev = incMap.get(i.id);
      if (!prev) {
        incMap.set(i.id, i);
        added++;
      } else if ((i.updatedAt || '') > (prev.updatedAt || '')) {
        incMap.set(i.id, i);
      }
    }

    const docMap = new Map(current.documents.map((d) => [d.id, d]));
    for (const d of incoming.documents || []) {
      if (!d?.id || !d.title) continue;
      const prev = docMap.get(d.id);
      if (!prev) {
        docMap.set(d.id, d);
        added++;
      } else if ((d.updatedAt || '') > (prev.updatedAt || '')) {
        docMap.set(d.id, d);
      }
    }

    if (Array.isArray(incomingFiles)) {
      ensureDirs();
      for (const file of incomingFiles) {
        if (!file?.fileName || !file.dataUrl) continue;
        const safeName = path.basename(file.fileName);
        const fullPath = path.resolve(docsDir, safeName);
        if (!fullPath.startsWith(docsDir + path.sep)) continue;
        const match = /^data:[^;]+;base64,(.+)$/i.exec(file.dataUrl);
        if (!match) continue;
        try {
          fs.writeFileSync(fullPath, Buffer.from(match[1], 'base64'));
        } catch {
          // Ignore restore error
        }
      }
    }

    writeAllAtomic({
      staffSheets: current.staffSheets,
      guests: Array.from(guestMap.values()),
      incidents: Array.from(incMap.values()),
      documents: Array.from(docMap.values()),
    });
    return added;
  }

  return {
    getStaffSheet,
    saveStaffSheet,
    getMonthlyStaffSheets,
    listGuests,
    createGuest,
    removeGuest,
    listIncidents,
    createIncident,
    removeIncident,
    listDocuments,
    createDocument,
    getDocumentFile,
    removeDocument,
    getDocumentSyncPayloads,
    getSnapshot,
    mergeSnapshot,
  };
}
