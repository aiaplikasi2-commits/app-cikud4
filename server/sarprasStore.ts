import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AssetCategory,
  AssetCondition,
  AssetFundSource,
  BookBorrowerType,
  BookCategory,
  BookLoanStatus,
  InventoryInputPayload,
  InventoryItemRecord,
  LibraryBookInputPayload,
  LibraryBookRecord,
  LibraryBookWithAvailability,
  LibraryLoanInputPayload,
  LibraryLoanRecord,
  SarprasStoreSnapshot,
} from '../src/types/sarpras.ts';

export class SarprasStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_CONDITIONS = new Set<AssetCondition>([
  'BAIK',
  'RUSAK_RINGAN',
  'RUSAK_BERAT',
]);
const VALID_ASSET_CATS = new Set<AssetCategory>([
  'MEBELAIR',
  'ELEKTRONIK_IT',
  'ALAT_PERAGA',
  'FASILITAS_RUANG',
  'OLAHRAGA_SENI',
  'LAINNYA',
]);
const VALID_ASSET_SOURCES = new Set<AssetFundSource>([
  'BOS',
  'PEMDA',
  'HIBAH',
  'LAINNYA',
]);
const VALID_BOOK_CATS = new Set<BookCategory>([
  'BUKU_PAKET',
  'FIKSI',
  'REFERENSI',
  'PENUNJANG',
  'LAINNYA',
]);
const VALID_BORROWER_TYPES = new Set<BookBorrowerType>([
  'SISWA',
  'GURU',
  'TENDIK',
]);
const VALID_LOAN_STATUSES = new Set<BookLoanStatus>([
  'DIPINJAM',
  'DIKEMBALIKAN',
  'HILANG',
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

export function createSarprasStore(storageDir: string) {
  const sarprasFile = path.resolve(storageDir, 'sarpras-library.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function readAll(): SarprasStoreSnapshot {
    ensureDir();
    if (!fs.existsSync(sarprasFile)) {
      return { inventory: [], books: [], loans: [] };
    }
    try {
      const raw = fs.readFileSync(sarprasFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SarprasStoreSnapshot>;
      return {
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
        books: Array.isArray(parsed.books) ? parsed.books : [],
        loans: Array.isArray(parsed.loans) ? parsed.loans : [],
      };
    } catch {
      return { inventory: [], books: [], loans: [] };
    }
  }

  function writeAllAtomic(data: SarprasStoreSnapshot): void {
    ensureDir();
    const tempPath = `${sarprasFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, sarprasFile);
  }

  // ==================== INVENTORY (SARPRAS) ====================

  function listInventory(filters?: {
    condition?: string;
    category?: string;
    room?: string;
    search?: string;
  }): InventoryItemRecord[] {
    const { inventory } = readAll();
    const cond = (filters?.condition || '').trim().toUpperCase();
    const cat = (filters?.category || '').trim().toUpperCase();
    const room = (filters?.room || '').trim().toLowerCase();
    const q = (filters?.search || '').trim().toLowerCase();

    return inventory
      .filter((item) => {
        if (cond && cond !== 'ALL' && item.condition !== cond) return false;
        if (cat && cat !== 'ALL' && item.category !== cat) return false;
        if (room && room !== 'all' && item.roomLocation.toLowerCase() !== room) {
          return false;
        }
        if (q) {
          const hay =
            `${item.itemCode} ${item.name} ${item.roomLocation} ${item.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  function createInventory(
    payload: Partial<InventoryInputPayload>
  ): InventoryItemRecord {
    const name = cleanStr(payload.name, 200);
    if (!name) {
      throw new SarprasStoreError(400, 'Nama barang / aset wajib diisi.');
    }
    const roomLocation = cleanStr(payload.roomLocation, 120) || 'Gudang / Umum';
    const quantity = Math.max(0, Math.round(Number(payload.quantity ?? 1) || 0));
    if (quantity <= 0) {
      throw new SarprasStoreError(400, 'Jumlah barang minimal 1.');
    }
    const condRaw = String(payload.condition ?? 'BAIK').trim().toUpperCase() as AssetCondition;
    const catRaw = String(payload.category ?? 'LAINNYA').trim().toUpperCase() as AssetCategory;
    const srcRaw = String(payload.fundSource ?? 'BOS').trim().toUpperCase() as AssetFundSource;

    const data = readAll();
    const nextNum = data.inventory.length + 1;
    const autoCode = `INV-${String(nextNum).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const record: InventoryItemRecord = {
      id: `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      itemCode: cleanStr(payload.itemCode, 60) || autoCode,
      name,
      category: VALID_ASSET_CATS.has(catRaw) ? catRaw : 'LAINNYA',
      roomLocation,
      quantity,
      unit: cleanStr(payload.unit, 40) || 'Unit',
      condition: VALID_CONDITIONS.has(condRaw) ? condRaw : 'BAIK',
      acquisitionYear: cleanStr(payload.acquisitionYear, 10) || String(new Date().getFullYear()),
      fundSource: VALID_ASSET_SOURCES.has(srcRaw) ? srcRaw : 'BOS',
      unitValue: Math.max(0, Math.round(Number(payload.unitValue ?? 0) || 0)),
      notes: cleanStr(payload.notes, 400),
      createdAt: now,
      updatedAt: now,
    };

    data.inventory.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateInventory(
    id: string,
    payload: Partial<InventoryInputPayload>
  ): InventoryItemRecord {
    const data = readAll();
    const idx = data.inventory.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new SarprasStoreError(404, 'Data barang inventaris tidak ditemukan.');
    }
    const existing = data.inventory[idx];
    const name =
      payload.name !== undefined ? cleanStr(payload.name, 200) : existing.name;
    if (!name) {
      throw new SarprasStoreError(400, 'Nama barang / aset wajib diisi.');
    }
    const quantity =
      payload.quantity !== undefined
        ? Math.max(0, Math.round(Number(payload.quantity) || 0))
        : existing.quantity;
    if (quantity <= 0) {
      throw new SarprasStoreError(400, 'Jumlah barang minimal 1.');
    }

    const condRaw =
      payload.condition !== undefined
        ? (String(payload.condition).trim().toUpperCase() as AssetCondition)
        : existing.condition;
    const catRaw =
      payload.category !== undefined
        ? (String(payload.category).trim().toUpperCase() as AssetCategory)
        : existing.category;
    const srcRaw =
      payload.fundSource !== undefined
        ? (String(payload.fundSource).trim().toUpperCase() as AssetFundSource)
        : existing.fundSource;

    const updated: InventoryItemRecord = {
      ...existing,
      itemCode:
        payload.itemCode !== undefined
          ? cleanStr(payload.itemCode, 60) || existing.itemCode
          : existing.itemCode,
      name,
      category: VALID_ASSET_CATS.has(catRaw) ? catRaw : existing.category,
      roomLocation:
        payload.roomLocation !== undefined
          ? cleanStr(payload.roomLocation, 120) || 'Gudang / Umum'
          : existing.roomLocation,
      quantity,
      unit:
        payload.unit !== undefined
          ? cleanStr(payload.unit, 40) || 'Unit'
          : existing.unit,
      condition: VALID_CONDITIONS.has(condRaw) ? condRaw : existing.condition,
      acquisitionYear:
        payload.acquisitionYear !== undefined
          ? cleanStr(payload.acquisitionYear, 10)
          : existing.acquisitionYear,
      fundSource: VALID_ASSET_SOURCES.has(srcRaw) ? srcRaw : existing.fundSource,
      unitValue:
        payload.unitValue !== undefined
          ? Math.max(0, Math.round(Number(payload.unitValue) || 0))
          : existing.unitValue,
      notes:
        payload.notes !== undefined ? cleanStr(payload.notes, 400) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    data.inventory[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function removeInventory(id: string): void {
    const data = readAll();
    const next = data.inventory.filter((i) => i.id !== id);
    if (next.length === data.inventory.length) {
      throw new SarprasStoreError(404, 'Data barang inventaris tidak ditemukan.');
    }
    data.inventory = next;
    writeAllAtomic(data);
  }

  // ==================== LIBRARY BOOKS & LOANS ====================

  function listBooks(search?: string): LibraryBookWithAvailability[] {
    const data = readAll();
    const q = (search || '').trim().toLowerCase();

    const activeBorrowMap = new Map<string, number>();
    for (const loan of data.loans) {
      if (loan.status === 'DIPINJAM') {
        activeBorrowMap.set(
          loan.bookId,
          (activeBorrowMap.get(loan.bookId) || 0) + loan.quantity
        );
      }
    }

    return data.books
      .filter((b) => {
        if (!q) return true;
        return `${b.bookCode} ${b.title} ${b.author} ${b.publisher} ${b.shelfLocation}`
          .toLowerCase()
          .includes(q);
      })
      .map((b) => {
        const borrowedCount = activeBorrowMap.get(b.id) || 0;
        return {
          ...b,
          borrowedCount,
          availableStock: Math.max(0, b.totalStock - borrowedCount),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'id'));
  }

  function createBook(
    payload: Partial<LibraryBookInputPayload>
  ): LibraryBookRecord {
    const title = cleanStr(payload.title, 200);
    if (!title) {
      throw new SarprasStoreError(400, 'Judul buku wajib diisi.');
    }
    const totalStock = Math.max(0, Math.round(Number(payload.totalStock ?? 1) || 0));
    if (totalStock <= 0) {
      throw new SarprasStoreError(400, 'Stok buku minimal 1.');
    }
    const catRaw = String(payload.category ?? 'BUKU_PAKET')
      .trim()
      .toUpperCase() as BookCategory;

    const data = readAll();
    const nextNum = data.books.length + 1;
    const now = new Date().toISOString();
    const record: LibraryBookRecord = {
      id: `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      bookCode: cleanStr(payload.bookCode, 60) || `BK-${String(nextNum).padStart(4, '0')}`,
      title,
      author: cleanStr(payload.author, 150),
      publisher: cleanStr(payload.publisher, 150),
      category: VALID_BOOK_CATS.has(catRaw) ? catRaw : 'BUKU_PAKET',
      totalStock,
      shelfLocation: cleanStr(payload.shelfLocation, 80),
      notes: cleanStr(payload.notes, 400),
      createdAt: now,
      updatedAt: now,
    };

    data.books.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateBook(
    id: string,
    payload: Partial<LibraryBookInputPayload>
  ): LibraryBookRecord {
    const data = readAll();
    const idx = data.books.findIndex((b) => b.id === id);
    if (idx === -1) {
      throw new SarprasStoreError(404, 'Data buku tidak ditemukan.');
    }
    const existing = data.books[idx];
    const title =
      payload.title !== undefined ? cleanStr(payload.title, 200) : existing.title;
    if (!title) {
      throw new SarprasStoreError(400, 'Judul buku wajib diisi.');
    }
    const totalStock =
      payload.totalStock !== undefined
        ? Math.max(0, Math.round(Number(payload.totalStock) || 0))
        : existing.totalStock;
    const catRaw =
      payload.category !== undefined
        ? (String(payload.category).trim().toUpperCase() as BookCategory)
        : existing.category;

    const updated: LibraryBookRecord = {
      ...existing,
      bookCode:
        payload.bookCode !== undefined
          ? cleanStr(payload.bookCode, 60) || existing.bookCode
          : existing.bookCode,
      title,
      author:
        payload.author !== undefined ? cleanStr(payload.author, 150) : existing.author,
      publisher:
        payload.publisher !== undefined
          ? cleanStr(payload.publisher, 150)
          : existing.publisher,
      category: VALID_BOOK_CATS.has(catRaw) ? catRaw : existing.category,
      totalStock,
      shelfLocation:
        payload.shelfLocation !== undefined
          ? cleanStr(payload.shelfLocation, 80)
          : existing.shelfLocation,
      notes: payload.notes !== undefined ? cleanStr(payload.notes, 400) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    data.books[idx] = updated;
    // Sync book title to loans
    for (const loan of data.loans) {
      if (loan.bookId === id) {
        loan.bookTitle = updated.title;
      }
    }
    writeAllAtomic(data);
    return updated;
  }

  function removeBook(id: string): void {
    const data = readAll();
    const hasActiveLoan = data.loans.some(
      (l) => l.bookId === id && l.status === 'DIPINJAM'
    );
    if (hasActiveLoan) {
      throw new SarprasStoreError(
        400,
        'Buku masih memiliki peminjaman aktif. Tandai dikembalikan terlebih dahulu.'
      );
    }
    const next = data.books.filter((b) => b.id !== id);
    if (next.length === data.books.length) {
      throw new SarprasStoreError(404, 'Data buku tidak ditemukan.');
    }
    data.books = next;
    writeAllAtomic(data);
  }

  function listLoans(filters?: {
    status?: string;
    search?: string;
  }): LibraryLoanRecord[] {
    const data = readAll();
    const statusFilter = (filters?.status || '').trim().toUpperCase();
    const q = (filters?.search || '').trim().toLowerCase();

    return data.loans
      .filter((l) => {
        if (statusFilter && statusFilter !== 'ALL' && l.status !== statusFilter) {
          return false;
        }
        if (q) {
          const hay =
            `${l.bookTitle} ${l.borrowerName} ${l.borrowerClassOrRole} ${l.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'DIPINJAM' && b.status !== 'DIPINJAM') return -1;
        if (a.status !== 'DIPINJAM' && b.status === 'DIPINJAM') return 1;
        return (b.loanDate || '').localeCompare(a.loanDate || '');
      });
  }

  function createLoan(
    payload: Partial<LibraryLoanInputPayload>
  ): LibraryLoanRecord {
    const data = readAll();
    const book = data.books.find((b) => b.id === payload.bookId);
    if (!book) {
      throw new SarprasStoreError(404, 'Buku yang dipilih tidak ditemukan.');
    }
    const borrowerName = cleanStr(payload.borrowerName, 160);
    if (!borrowerName) {
      throw new SarprasStoreError(400, 'Nama peminjam wajib diisi.');
    }
    const loanDate = sanitizeDate(payload.loanDate);
    if (!loanDate) {
      throw new SarprasStoreError(400, 'Tanggal pinjam wajib diisi (YYYY-MM-DD).');
    }
    const quantity = Math.max(1, Math.round(Number(payload.quantity ?? 1) || 1));

    const currentlyBorrowed = data.loans
      .filter((l) => l.bookId === book.id && l.status === 'DIPINJAM')
      .reduce((acc, l) => acc + l.quantity, 0);
    if (currentlyBorrowed + quantity > book.totalStock) {
      throw new SarprasStoreError(
        400,
        `Stok buku tersedia hanya ${Math.max(0, book.totalStock - currentlyBorrowed)} eksemplar.`
      );
    }

    const borrowerTypeRaw = String(payload.borrowerType ?? 'SISWA')
      .trim()
      .toUpperCase() as BookBorrowerType;
    const now = new Date().toISOString();

    const record: LibraryLoanRecord = {
      id: `ln_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      bookId: book.id,
      bookTitle: book.title,
      borrowerType: VALID_BORROWER_TYPES.has(borrowerTypeRaw)
        ? borrowerTypeRaw
        : 'SISWA',
      borrowerId: cleanStr(payload.borrowerId, 128),
      borrowerName,
      borrowerClassOrRole: cleanStr(payload.borrowerClassOrRole, 80),
      quantity,
      loanDate,
      dueDate: sanitizeDate(payload.dueDate),
      returnDate: '',
      status: 'DIPINJAM',
      notes: cleanStr(payload.notes, 300),
      createdAt: now,
      updatedAt: now,
    };

    data.loans.push(record);
    writeAllAtomic(data);
    return record;
  }

  function updateLoanStatus(
    id: string,
    payload: {
      status?: BookLoanStatus;
      returnDate?: string;
      notes?: string;
    }
  ): LibraryLoanRecord {
    const data = readAll();
    const idx = data.loans.findIndex((l) => l.id === id);
    if (idx === -1) {
      throw new SarprasStoreError(404, 'Catatan peminjaman tidak ditemukan.');
    }
    const existing = data.loans[idx];
    const nextStatus =
      payload.status && VALID_LOAN_STATUSES.has(payload.status)
        ? payload.status
        : existing.status;

    const todayIso = new Date().toISOString().slice(0, 10);
    const updated: LibraryLoanRecord = {
      ...existing,
      status: nextStatus,
      returnDate:
        nextStatus === 'DIKEMBALIKAN'
          ? sanitizeDate(payload.returnDate) || existing.returnDate || todayIso
          : nextStatus === 'DIPINJAM'
            ? ''
            : existing.returnDate,
      notes: payload.notes !== undefined ? cleanStr(payload.notes, 300) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    data.loans[idx] = updated;
    writeAllAtomic(data);
    return updated;
  }

  function removeLoan(id: string): void {
    const data = readAll();
    const next = data.loans.filter((l) => l.id !== id);
    if (next.length === data.loans.length) {
      throw new SarprasStoreError(404, 'Catatan peminjaman tidak ditemukan.');
    }
    data.loans = next;
    writeAllAtomic(data);
  }

  function getSnapshot(): SarprasStoreSnapshot {
    return readAll();
  }

  function mergeSnapshot(incoming: Partial<SarprasStoreSnapshot>): number {
    const current = readAll();
    let added = 0;

    const invMap = new Map(current.inventory.map((i) => [i.id, i]));
    for (const item of incoming.inventory || []) {
      if (!item?.id || !item.name) continue;
      const prev = invMap.get(item.id);
      if (!prev) {
        invMap.set(item.id, item);
        added++;
      } else if ((item.updatedAt || '') > (prev.updatedAt || '')) {
        invMap.set(item.id, item);
      }
    }

    const bookMap = new Map(current.books.map((b) => [b.id, b]));
    for (const item of incoming.books || []) {
      if (!item?.id || !item.title) continue;
      const prev = bookMap.get(item.id);
      if (!prev) {
        bookMap.set(item.id, item);
        added++;
      } else if ((item.updatedAt || '') > (prev.updatedAt || '')) {
        bookMap.set(item.id, item);
      }
    }

    const loanMap = new Map(current.loans.map((l) => [l.id, l]));
    for (const item of incoming.loans || []) {
      if (!item?.id || !item.bookId) continue;
      const prev = loanMap.get(item.id);
      if (!prev) {
        loanMap.set(item.id, item);
        added++;
      } else if ((item.updatedAt || '') > (prev.updatedAt || '')) {
        loanMap.set(item.id, item);
      }
    }

    writeAllAtomic({
      inventory: Array.from(invMap.values()),
      books: Array.from(bookMap.values()),
      loans: Array.from(loanMap.values()),
    });
    return added;
  }

  return {
    listInventory,
    createInventory,
    updateInventory,
    removeInventory,
    listBooks,
    createBook,
    updateBook,
    removeBook,
    listLoans,
    createLoan,
    updateLoanStatus,
    removeLoan,
    getSnapshot,
    mergeSnapshot,
  };
}
