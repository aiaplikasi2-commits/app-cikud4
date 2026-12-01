export type FinanceTxType = 'MASUK' | 'KELUAR';

export type FinanceFundSource =
  | 'BOS_REGULER'
  | 'BOP_DAERAH'
  | 'KOMITE'
  | 'LAINNYA';

export type FinanceCategory =
  | 'OPERASIONAL_SEKOLAH'
  | 'BELANJA_BARANG_JASA'
  | 'BELANJA_MODAL_SARPRAS'
  | 'HONOR_PEGAWAI'
  | 'PEMELIHARAAN'
  | 'KEGIATAN_SISWA'
  | 'PENERIMAAN_DANA'
  | 'LAINNYA';

export interface FinanceRecord {
  id: string;
  txDate: string; // YYYY-MM-DD
  type: FinanceTxType;
  fundSource: FinanceFundSource;
  category: FinanceCategory;
  description: string;
  proofNumber: string;
  amount: number;
  notes: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceInputPayload {
  txDate: string;
  type: FinanceTxType;
  fundSource: FinanceFundSource;
  category: FinanceCategory;
  description: string;
  proofNumber?: string;
  amount: number;
  notes?: string;
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  totalCount: number;
}

export interface FinanceListResponse {
  entries: FinanceRecord[];
  summary: FinanceSummary;
  overallSummary: FinanceSummary;
}
