export type NotulenPaperSize = 'A4' | 'F4';

export interface NotulenParticipant {
  id: string;
  teacherId: string;
  name: string;
  role: string;
  nip: string;
  source: 'GURU' | 'MANUAL';
}

export interface NotulenRecord {
  id: string;
  notulenNumber: string;
  meetingDate: string;
  meetingDay: string;
  meetingTime: string;
  location: string;
  leaderTeacherId: string;
  leaderName: string;
  leaderNip: string;
  leaderRole: string;
  notulisTeacherId: string;
  notulisName: string;
  notulisNip: string;
  notulisRole: string;
  participants: NotulenParticipant[];
  title: string;
  discussion: string;
  decisions: string;
  followUp: string;
  notes: string;
  paperSize: NotulenPaperSize;
  showKop: boolean;
  showSignatureAssets: boolean;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type NotulenInputPayload = Omit<
  NotulenRecord,
  'id' | 'createdByName' | 'createdAt' | 'updatedAt'
> & {
  id?: string;
};
