export type AssetCondition = 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT';

export type AssetCategory =
  | 'MEBELAIR'
  | 'ELEKTRONIK_IT'
  | 'ALAT_PERAGA'
  | 'FASILITAS_RUANG'
  | 'OLAHRAGA_SENI'
  | 'LAINNYA';

export type AssetFundSource = 'BOS' | 'PEMDA' | 'HIBAH' | 'LAINNYA';

export interface InventoryItemRecord {
  id: string;
  itemCode: string;
  name: string;
  category: AssetCategory;
  roomLocation: string;
  quantity: number;
  unit: string;
  condition: AssetCondition;
  acquisitionYear: string;
  fundSource: AssetFundSource;
  unitValue: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryInputPayload {
  itemCode?: string;
  name: string;
  category: AssetCategory;
  roomLocation: string;
  quantity: number;
  unit?: string;
  condition: AssetCondition;
  acquisitionYear?: string;
  fundSource: AssetFundSource;
  unitValue?: number;
  notes?: string;
}

export type BookCategory =
  | 'BUKU_PAKET'
  | 'FIKSI'
  | 'REFERENSI'
  | 'PENUNJANG'
  | 'LAINNYA';

export interface LibraryBookRecord {
  id: string;
  bookCode: string;
  title: string;
  author: string;
  publisher: string;
  category: BookCategory;
  totalStock: number;
  shelfLocation: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryBookWithAvailability extends LibraryBookRecord {
  borrowedCount: number;
  availableStock: number;
}

export interface LibraryBookInputPayload {
  bookCode?: string;
  title: string;
  author?: string;
  publisher?: string;
  category: BookCategory;
  totalStock: number;
  shelfLocation?: string;
  notes?: string;
}

export type BookLoanStatus = 'DIPINJAM' | 'DIKEMBALIKAN' | 'HILANG';
export type BookBorrowerType = 'SISWA' | 'GURU' | 'TENDIK';

export interface LibraryLoanRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerType: BookBorrowerType;
  borrowerId: string;
  borrowerName: string;
  borrowerClassOrRole: string;
  quantity: number;
  loanDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  returnDate: string; // YYYY-MM-DD or ''
  status: BookLoanStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryLoanInputPayload {
  bookId: string;
  borrowerType: BookBorrowerType;
  borrowerId?: string;
  borrowerName: string;
  borrowerClassOrRole?: string;
  quantity: number;
  loanDate: string;
  dueDate?: string;
  returnDate?: string;
  status?: BookLoanStatus;
  notes?: string;
}

export interface SarprasStoreSnapshot {
  inventory: InventoryItemRecord[];
  books: LibraryBookRecord[];
  loans: LibraryLoanRecord[];
}
