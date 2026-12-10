export type SchoolFileSlot = 'logo' | 'logoPemda' | 'kop' | 'ttd' | 'stempel';

export interface StoredFileMeta {
  slot: SchoolFileSlot;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  updatedAt: string;
}

export type SchoolSemester = 'Ganjil' | 'Genap';
export type SchoolPaperSize = 'A4' | 'F4';

export interface SchoolIdentity {
  schoolName: string;
  city: string;
  department: string;
  address: string;
  academicYear: string;
  semester?: SchoolSemester;
  paperSize?: SchoolPaperSize;
}

export interface OfficialPerson {
  name: string;
  position: string;
  nip: string;
}

export interface SchoolSettings {
  identity: SchoolIdentity;
  principal: OfficialPerson;
  operator: OfficialPerson;
  files: Record<SchoolFileSlot, StoredFileMeta | null>;
  updatedAt: string | null;
}

export const EMPTY_SCHOOL_SETTINGS: SchoolSettings = {
  identity: {
    schoolName: '',
    city: '',
    department: '',
    address: '',
    academicYear: '',
    semester: 'Ganjil',
    paperSize: 'A4',
  },
  principal: {
    name: '',
    position: '',
    nip: '',
  },
  operator: {
    name: '',
    position: '',
    nip: '',
  },
  files: {
    logo: null,
    logoPemda: null,
    kop: null,
    ttd: null,
    stempel: null,
  },
  updatedAt: null,
};
