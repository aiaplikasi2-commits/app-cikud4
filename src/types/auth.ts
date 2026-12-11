import type { RolePermissionProfile } from './rolePermissions';

export type UserRole =
  | 'OPERATOR'
  | 'ADMIN_SISTEM'
  | 'KEPALA_SEKOLAH'
  | 'TATA_USAHA'
  | 'GURU'
  | 'SISWA'
  | 'DASHBOARD_INFO';

export type StaffRole =
  | 'OPERATOR'
  | 'ADMIN_SISTEM'
  | 'KEPALA_SEKOLAH'
  | 'TATA_USAHA'
  | 'GURU';

export type AccountStatus = 'ACTIVE' | 'INACTIVE';

export interface AuthUser {
  id: string;
  fullName: string;
  nip: string;
  username: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  teacherRecordId?: string | null;
  studentRecordId?: string | null;
  assignedClass?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAccount {
  id: string;
  fullName: string;
  nip: string;
  username: string;
  email: string;
  role: StaffRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  teacherRecordId?: string | null;
  assignedClass?: string;
  createdAt: string;
  updatedAt: string;
  deactivatedAt: string | null;
}

export interface TeacherAccount {
  id: string;
  fullName: string;
  nip: string;
  username: string;
  email: string;
  role: 'GURU';
  status: AccountStatus;
  mustChangePassword?: boolean;
  teacherRecordId?: string | null;
  assignedClass?: string;
  createdAt: string;
  updatedAt: string;
  deactivatedAt: string | null;
}

export interface StudentAccount {
  id: string;
  fullName: string;
  nisn: string;
  nipd: string;
  username: string;
  role: 'SISWA';
  status: AccountStatus;
  mustChangePassword?: boolean;
  studentRecordId?: string | null;
  assignedClass?: string;
  createdAt: string;
  updatedAt: string;
  deactivatedAt: string | null;
}

export interface ClassOptionItem {
  name: string;
  occupiedByName: string | null;
  occupiedByTeacherId: string | null;
  occupiedByAccountId: string | null;
  isMine: boolean;
}

export interface PublicSchoolInfo {
  schoolName: string;
  city: string;
  department: string;
  address?: string;
  logoUrl: string | null;
  logoPemdaUrl?: string | null;
}

export type CloudSyncReason = 'OK' | 'PERMISSION_DENIED' | 'UNCONFIGURED' | 'ERROR';

export interface CloudSyncStatus {
  connected: boolean;
  reason: CloudSyncReason;
  lastSyncedAt: string | null;
}

export interface AuthStatusResponse {
  needsInitialSetup: boolean;
  authenticated: boolean;
  user: AuthUser | null;
  permissions?: RolePermissionProfile | null;
  school: PublicSchoolInfo;
  cloudSync?: CloudSyncStatus;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  message: string;
  previewResetUrl?: string;
}

export interface ResetTokenValidationResponse {
  valid: boolean;
  username?: string;
  fullName?: string;
  error?: string;
}

export interface BulkGenerateAccountsResponse {
  createdAccounts: TeacherAccount[];
  createdCount: number;
  skippedExistingCount: number;
  skippedNoId: Array<{
    id: string;
    nama: string;
    reason: string;
  }>;
}

export interface BulkGenerateStudentAccountsResponse {
  createdAccounts: StudentAccount[];
  createdCount: number;
  skippedExistingCount: number;
  skippedNoNisn: Array<{
    id: string;
    nama: string;
    reason: string;
  }>;
}
