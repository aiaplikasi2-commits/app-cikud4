import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AnnouncementAttachmentMeta,
  AnnouncementCategory,
  AnnouncementFileSyncPayload,
  AnnouncementInputPayload,
  AnnouncementPriority,
  AnnouncementRecord,
  AnnouncementStatus,
  AnnouncementStoreSnapshot,
  DashboardAnnouncementItem,
} from '../src/types/announcement.ts';
import { getTodayJakartaIso } from './kgbStore.ts';

export class AnnouncementStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_CATEGORIES = new Set<AnnouncementCategory>([
  'UMUM',
  'AKADEMIK',
  'KESISWAAN',
  'KEGIATAN',
  'DINAS',
  'RAPAT',
  'LAINNYA',
]);

const ALLOWED_MIMES = new Set([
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

function cleanIsoDate(val: unknown): string {
  const s = cleanStr(val, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function sanitizeCategory(val: unknown): AnnouncementCategory {
  const s = String(val ?? '').trim().toUpperCase() as AnnouncementCategory;
  return VALID_CATEGORIES.has(s) ? s : 'UMUM';
}

function sanitizePriority(val: unknown): AnnouncementPriority {
  return String(val ?? '').trim().toUpperCase() === 'PENTING'
    ? 'PENTING'
    : 'NORMAL';
}

export function computeAnnouncementStatus(
  startDate: string,
  endDate: string,
  todayIso: string
): AnnouncementStatus {
  if (startDate && todayIso < startDate) return 'TERJADWAL';
  if (endDate && todayIso > endDate) return 'KADALUARSA';
  return 'AKTIF';
}

function getExtFromMime(mimeType: string): string {
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

function parseDataUrl(
  dataUrl: string,
  fallbackMime?: string
): { buffer: Buffer; mimeType: string } {
  const match = /^data:([^;]+);base64,(.+)$/i.exec((dataUrl || '').trim());
  if (!match) {
    throw new AnnouncementStoreError(400, 'Format lampiran pengumuman tidak valid.');
  }
  const mimeType = (match[1] || fallbackMime || '').toLowerCase();
  if (!ALLOWED_MIMES.has(mimeType)) {
    throw new AnnouncementStoreError(
      400,
      'Format lampiran harus PNG, JPG, WEBP, atau PDF.'
    );
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw new AnnouncementStoreError(400, 'Ukuran lampiran maksimal 5 MB.');
  }
  return { buffer, mimeType };
}

export function createAnnouncementStore(storageDir: string) {
  const announcementsFile = path.resolve(storageDir, 'announcements.json');
  const filesDir = path.resolve(storageDir, 'announcements-files');

  function ensureDirs(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
    if (!fs.existsSync(filesDir)) {
      fs.mkdirSync(filesDir, { recursive: true });
    }
  }

  function readAll(): AnnouncementStoreSnapshot {
    ensureDirs();
    if (!fs.existsSync(announcementsFile)) {
      return { items: [], deletedIds: [], deletedFileIds: [] };
    }
    try {
      const raw = fs.readFileSync(announcementsFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AnnouncementStoreSnapshot>;
      return {
        items: Array.isArray(parsed.items) ? parsed.items : [],
        deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
        deletedFileIds: Array.isArray(parsed.deletedFileIds)
          ? parsed.deletedFileIds
          : [],
      };
    } catch {
      return { items: [], deletedIds: [], deletedFileIds: [] };
    }
  }

  function writeAllAtomic(data: AnnouncementStoreSnapshot): void {
    ensureDirs();
    const tempPath = `${announcementsFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, announcementsFile);
  }

  function removeFileFromDisk(fileName: string | undefined): void {
    if (!fileName) return;
    const safeName = path.basename(fileName);
    const fullPath = path.resolve(filesDir, safeName);
    if (fullPath.startsWith(filesDir + path.sep) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  function writeAttachmentBuffer(
    fileId: string,
    originalName: string,
    mimeType: string,
    buffer: Buffer
  ): AnnouncementAttachmentMeta {
    ensureDirs();
    const ext = getExtFromMime(mimeType);
    const fileName = `${fileId}.${ext}`;
    const fullPath = path.resolve(filesDir, fileName);
    if (!fullPath.startsWith(filesDir + path.sep)) {
      throw new AnnouncementStoreError(400, 'Nama berkas lampiran tidak valid.');
    }
    fs.writeFileSync(fullPath, buffer);
    return {
      fileId,
      fileName,
      originalName: cleanStr(originalName, 180) || fileName,
      mimeType,
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    };
  }

  function listAnnouncements(filters?: {
    status?: string;
    category?: string;
    search?: string;
  }): {
    items: AnnouncementRecord[];
    counts: {
      total: number;
      active: number;
      scheduled: number;
      expired: number;
    };
  } {
    const data = readAll();
    const todayIso = getTodayJakartaIso();

    const enriched = data.items.map((item) => ({
      ...item,
      status: computeAnnouncementStatus(item.startDate, item.endDate, todayIso),
    }));

    const counts = {
      total: enriched.length,
      active: enriched.filter((i) => i.status === 'AKTIF').length,
      scheduled: enriched.filter((i) => i.status === 'TERJADWAL').length,
      expired: enriched.filter((i) => i.status === 'KADALUARSA').length,
    };

    const statusFilter = (filters?.status || '').trim().toUpperCase();
    const catFilter = (filters?.category || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();

    const filtered = enriched
      .filter((item) => {
        if (
          statusFilter &&
          statusFilter !== 'ALL' &&
          item.status !== statusFilter
        ) {
          return false;
        }
        if (catFilter && catFilter !== 'ALL' && item.category !== catFilter) {
          return false;
        }
        if (q) {
          const hay = `${item.title} ${item.content} ${item.category} ${item.createdByName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Active first, then important, then latest createdDate
        const rank = (s?: AnnouncementStatus) =>
          s === 'AKTIF' ? 0 : s === 'TERJADWAL' ? 1 : 2;
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        if (a.priority !== b.priority) {
          return a.priority === 'PENTING' ? -1 : 1;
        }
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    return { items: filtered, counts };
  }

  function listActiveForDashboard(todayIso = getTodayJakartaIso()): DashboardAnnouncementItem[] {
    const data = readAll();
    return data.items
      .filter(
        (item) =>
          computeAnnouncementStatus(item.startDate, item.endDate, todayIso) === 'AKTIF'
      )
      .sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority === 'PENTING' ? -1 : 1;
        }
        if (a.startDate !== b.startDate) {
          return (b.startDate || '').localeCompare(a.startDate || '');
        }
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      })
      .map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        category: item.category,
        priority: item.priority,
        createdDate: item.createdDate,
        startDate: item.startDate,
        endDate: item.endDate,
        attachment: item.attachment || null,
        createdByName: item.createdByName,
        updatedAt: item.updatedAt,
      }));
  }

  function createAnnouncement(
    payload: Partial<AnnouncementInputPayload>,
    createdByName: string
  ): AnnouncementRecord {
    const title = cleanStr(payload.title, 200);
    if (!title) {
      throw new AnnouncementStoreError(400, 'Judul pengumuman wajib diisi.');
    }
    const content = cleanStr(payload.content, 4000);
    if (!content) {
      throw new AnnouncementStoreError(400, 'Isi pengumuman wajib diisi.');
    }

    const todayIso = getTodayJakartaIso();
    const startDate = cleanIsoDate(payload.startDate) || todayIso;
    const endDate = cleanIsoDate(payload.endDate) || startDate;
    if (endDate < startDate) {
      throw new AnnouncementStoreError(
        400,
        'Tanggal selesai tampil tidak boleh lebih awal dari tanggal mulai.'
      );
    }

    const nowIso = new Date().toISOString();
    const id = `ann_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    let attachment: AnnouncementAttachmentMeta | null = null;
    if (payload.attachmentDataUrl?.trim()) {
      const { buffer, mimeType } = parseDataUrl(
        payload.attachmentDataUrl,
        payload.attachmentMimeType
      );
      const fileId = `annf_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      attachment = writeAttachmentBuffer(
        fileId,
        payload.attachmentOriginalName || `lampiran-${id}`,
        mimeType,
        buffer
      );
    }

    const record: AnnouncementRecord = {
      id,
      title,
      content,
      category: sanitizeCategory(payload.category),
      priority: sanitizePriority(payload.priority),
      createdDate: todayIso,
      startDate,
      endDate,
      attachment,
      createdByName: cleanStr(createdByName, 120) || 'Operator',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const data = readAll();
    data.items.push(record);
    data.deletedIds = data.deletedIds.filter((d) => d !== id);
    writeAllAtomic(data);

    return {
      ...record,
      status: computeAnnouncementStatus(record.startDate, record.endDate, todayIso),
    };
  }

  function updateAnnouncement(
    id: string,
    payload: Partial<AnnouncementInputPayload>
  ): { record: AnnouncementRecord; replacedFileId: string | null } {
    const data = readAll();
    const idx = data.items.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new AnnouncementStoreError(404, 'Pengumuman tidak ditemukan.');
    }
    const existing = data.items[idx];
    const title =
      payload.title !== undefined ? cleanStr(payload.title, 200) : existing.title;
    if (!title) {
      throw new AnnouncementStoreError(400, 'Judul pengumuman wajib diisi.');
    }
    const content =
      payload.content !== undefined
        ? cleanStr(payload.content, 4000)
        : existing.content;
    if (!content) {
      throw new AnnouncementStoreError(400, 'Isi pengumuman wajib diisi.');
    }

    const startDate =
      payload.startDate !== undefined
        ? cleanIsoDate(payload.startDate) || existing.startDate
        : existing.startDate;
    const endDate =
      payload.endDate !== undefined
        ? cleanIsoDate(payload.endDate) || existing.endDate
        : existing.endDate;
    if (endDate < startDate) {
      throw new AnnouncementStoreError(
        400,
        'Tanggal selesai tampil tidak boleh lebih awal dari tanggal mulai.'
      );
    }

    let attachment = existing.attachment || null;
    let replacedFileId: string | null = null;

    if (payload.removeAttachment && attachment) {
      replacedFileId = attachment.fileId;
      removeFileFromDisk(attachment.fileName);
      if (!data.deletedFileIds.includes(attachment.fileId)) {
        data.deletedFileIds.push(attachment.fileId);
      }
      attachment = null;
    }

    if (payload.attachmentDataUrl?.trim()) {
      const { buffer, mimeType } = parseDataUrl(
        payload.attachmentDataUrl,
        payload.attachmentMimeType
      );
      if (attachment) {
        replacedFileId = attachment.fileId;
        removeFileFromDisk(attachment.fileName);
        if (!data.deletedFileIds.includes(attachment.fileId)) {
          data.deletedFileIds.push(attachment.fileId);
        }
      }
      const fileId = `annf_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      attachment = writeAttachmentBuffer(
        fileId,
        payload.attachmentOriginalName || `lampiran-${id}`,
        mimeType,
        buffer
      );
    }

    const updated: AnnouncementRecord = {
      ...existing,
      title,
      content,
      category:
        payload.category !== undefined
          ? sanitizeCategory(payload.category)
          : existing.category,
      priority:
        payload.priority !== undefined
          ? sanitizePriority(payload.priority)
          : existing.priority,
      startDate,
      endDate,
      attachment,
      updatedAt: new Date().toISOString(),
    };

    data.items[idx] = updated;
    writeAllAtomic(data);

    const todayIso = getTodayJakartaIso();
    return {
      record: {
        ...updated,
        status: computeAnnouncementStatus(updated.startDate, updated.endDate, todayIso),
      },
      replacedFileId,
    };
  }

  function deleteAnnouncement(id: string): { deletedFileId: string | null } {
    const data = readAll();
    const target = data.items.find((i) => i.id === id);
    if (!target) {
      throw new AnnouncementStoreError(404, 'Pengumuman tidak ditemukan.');
    }
    let deletedFileId: string | null = null;
    if (target.attachment) {
      deletedFileId = target.attachment.fileId;
      removeFileFromDisk(target.attachment.fileName);
      if (!data.deletedFileIds.includes(deletedFileId)) {
        data.deletedFileIds.push(deletedFileId);
      }
    }
    data.items = data.items.filter((i) => i.id !== id);
    if (!data.deletedIds.includes(id)) {
      data.deletedIds.push(id);
    }
    writeAllAtomic(data);
    return { deletedFileId };
  }

  function getAttachmentFile(id: string): {
    meta: AnnouncementAttachmentMeta;
    filePath: string;
  } | null {
    const data = readAll();
    const record = data.items.find((i) => i.id === id);
    if (!record?.attachment?.fileName) return null;
    const safeName = path.basename(record.attachment.fileName);
    const filePath = path.resolve(filesDir, safeName);
    if (!filePath.startsWith(filesDir + path.sep) || !fs.existsSync(filePath)) {
      return null;
    }
    return { meta: record.attachment, filePath };
  }

  function getFileSyncPayloads(): AnnouncementFileSyncPayload[] {
    const data = readAll();
    const payloads: AnnouncementFileSyncPayload[] = [];
    for (const item of data.items) {
      if (!item.attachment?.fileName) continue;
      const safeName = path.basename(item.attachment.fileName);
      const fullPath = path.resolve(filesDir, safeName);
      if (!fullPath.startsWith(filesDir + path.sep) || !fs.existsSync(fullPath)) {
        continue;
      }
      try {
        const buf = fs.readFileSync(fullPath);
        if (buf.length > 5 * 1024 * 1024) continue;
        payloads.push({
          fileId: item.attachment.fileId,
          announcementId: item.id,
          fileName: item.attachment.fileName,
          originalName: item.attachment.originalName,
          mimeType: item.attachment.mimeType,
          size: buf.length,
          dataUrl: `data:${item.attachment.mimeType};base64,${buf.toString('base64')}`,
          updatedAt: item.attachment.uploadedAt || item.updatedAt,
        });
      } catch {
        // Ignore unreadable file
      }
    }
    return payloads;
  }

  function getSnapshot(): AnnouncementStoreSnapshot {
    return readAll();
  }

  function mergeSnapshot(
    incoming: Partial<AnnouncementStoreSnapshot> | undefined,
    incomingFiles?: AnnouncementFileSyncPayload[]
  ): { restored: number; updated: number } {
    const current = readAll();
    const deletedSet = new Set([
      ...current.deletedIds,
      ...(incoming?.deletedIds || []),
    ]);
    const deletedFileSet = new Set([
      ...current.deletedFileIds,
      ...(incoming?.deletedFileIds || []),
    ]);

    const byId = new Map<string, number>();
    current.items.forEach((a, idx) => byId.set(a.id, idx));

    let restored = 0;
    let updated = 0;

    for (const raw of incoming?.items || []) {
      if (!raw?.id || !raw.title) continue;
      if (deletedSet.has(raw.id)) continue;
      const idx = byId.get(raw.id);
      if (idx === undefined) {
        byId.set(raw.id, current.items.length);
        current.items.push(raw);
        restored++;
      } else {
        const prev = current.items[idx];
        const prevMs = Date.parse(prev.updatedAt || prev.createdAt) || 0;
        const incMs = Date.parse(raw.updatedAt || raw.createdAt) || 0;
        if (incMs > prevMs) {
          current.items[idx] = raw;
          updated++;
        }
      }
    }

    if (Array.isArray(incomingFiles)) {
      ensureDirs();
      for (const file of incomingFiles) {
        if (!file?.fileName || !file.dataUrl) continue;
        if (deletedFileSet.has(file.fileId) || deletedSet.has(file.announcementId)) {
          continue;
        }
        const safeName = path.basename(file.fileName);
        const fullPath = path.resolve(filesDir, safeName);
        if (!fullPath.startsWith(filesDir + path.sep)) continue;
        const match = /^data:[^;]+;base64,(.+)$/i.exec(file.dataUrl);
        if (!match) continue;
        try {
          fs.writeFileSync(fullPath, Buffer.from(match[1], 'base64'));
        } catch {
          // Ignore file restore failure
        }
      }
    }

    writeAllAtomic({
      items: current.items,
      deletedIds: Array.from(deletedSet),
      deletedFileIds: Array.from(deletedFileSet),
    });

    return { restored, updated };
  }

  return {
    listAnnouncements,
    listActiveForDashboard,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    getAttachmentFile,
    getFileSyncPayloads,
    getSnapshot,
    mergeSnapshot,
  };
}
