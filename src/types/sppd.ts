export interface SppdFollower {
  id: string;
  name: string;
  birthDate: string;
  notes: string;
}

export interface SppdTransitStage {
  arrivedAt: string;
  arrivedDate: string;
  arrivedHeadTitle: string;
  arrivedHeadName: string;
  arrivedHeadNip: string;
  departedFrom: string;
  departedTo: string;
  departedDate: string;
  departedHeadTitle: string;
  departedHeadName: string;
  departedHeadNip: string;
}

export interface SppdStage1Data {
  departFrom: string;
  domicile: string;
  destination: string;
  departDate: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
}

export interface SppdStage6Data {
  arrivedAt: string;
  arrivedDate: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
  examinationNote: string;
}

export interface SppdBackPageData {
  stage1: SppdStage1Data;
  stage2: SppdTransitStage;
  stage3: SppdTransitStage;
  stage4: SppdTransitStage;
  stage5: SppdTransitStage;
  stage6: SppdStage6Data;
  section7Notes: string;
}

export interface SppdInputPayload {
  sheetNumber: string;
  codeNumber: string;
  sppdNumber: string;
  teacherId: string | null;
  authorizingOfficer: string;
  employeeName: string;
  employeeNip: string;
  rankGrade: string;
  positionInstitution: string;
  travelCostLevel: string;
  purpose: string;
  transportMode: string;
  departurePlace: string;
  destinationPlace: string;
  departureDate: string;
  returnDate: string;
  durationDays: number;
  durationText: string;
  followers: SppdFollower[];
  budgetSkpd: string;
  budgetAccountCode: string;
  otherNotes: string;
  issuedPlace: string;
  issuedDate: string;
  signerPosition: string;
  signerName: string;
  signerNip: string;
  showKop: boolean;
  showSignatureAssets: boolean;
  backPage: SppdBackPageData;
}

export interface SppdRecord extends SppdInputPayload {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface SppdKopContext {
  schoolName: string;
  department: string;
  city: string;
  address: string;
  principalName: string;
  principalPosition: string;
  principalNip: string;
  logoUrl: string | null;
  logoPemdaUrl: string | null;
  ttdUrl: string | null;
  stempelUrl: string | null;
}

export interface SppdListResponse {
  totalAll: number;
  nextSequenceNumber: number;
  sppds: SppdRecord[];
  kopContext: SppdKopContext;
}

export const DEFAULT_SPPD_BUDGET_ACCOUNT_CODE = '5.1.2.88.88.8888.760';

export const DEFAULT_SPPD_EXAMINATION_NOTE =
  'Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas perintah dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.';

export const DEFAULT_SPPD_ATTENTION_TEXT =
  'Pengguna Anggaran/Kuasa Pengguna Anggaran yang menerbitkan SPD, pegawai yang melakukan Perjalanan Dinas, para pejabat yang mengesahkan tanggal berangkat/tiba, serta bendahara pengeluaran bertanggung jawab berdasarkan peraturan-peraturan Keuangan Daerah apabila daerah menderita rugi akibat kesalahan, kelalaian, dan kealpaanya.';

export function createEmptySppdTransitStage(): SppdTransitStage {
  return {
    arrivedAt: '',
    arrivedDate: '',
    arrivedHeadTitle: 'Kepala',
    arrivedHeadName: '',
    arrivedHeadNip: '',
    departedFrom: '',
    departedTo: '',
    departedDate: '',
    departedHeadTitle: 'Kepala',
    departedHeadName: '',
    departedHeadNip: '',
  };
}
