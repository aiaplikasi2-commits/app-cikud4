import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { StaffRole } from '../src/types/auth.ts';
import {
  ALL_MENU_IDS,
  DEFAULT_ROLE_PERMISSION_PROFILES,
  type AppMenuId,
  type RolePermissionMatrix,
  type RolePermissionProfile,
} from '../src/types/rolePermissions.ts';

export class RolePermissionStoreError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const VALID_MENU_SET = new Set<string>(ALL_MENU_IDS);
const STAFF_ROLES: StaffRole[] = [
  'OPERATOR',
  'ADMIN_SISTEM',
  'KEPALA_SEKOLAH',
  'TATA_USAHA',
  'GURU',
];

function cloneDefaultProfile(role: StaffRole): RolePermissionProfile {
  const def = DEFAULT_ROLE_PERMISSION_PROFILES[role];
  return {
    ...def,
    allowedMenus: [...def.allowedMenus],
  };
}

function sanitizeProfile(
  role: StaffRole,
  raw: Partial<RolePermissionProfile> | undefined
): RolePermissionProfile {
  const def = cloneDefaultProfile(role);
  if (!raw || typeof raw !== 'object') return def;

  const allowedMenus = Array.isArray(raw.allowedMenus)
    ? Array.from(
        new Set(
          raw.allowedMenus
            .map((m) => String(m ?? '').trim())
            .filter((m): m is AppMenuId => VALID_MENU_SET.has(m))
        )
      )
    : def.allowedMenus;

  // Keep OPERATOR and ADMIN_SISTEM protected from locking themselves out of Settings, Dapodik Sync & Hak Akses
  if (role === 'OPERATOR' || role === 'ADMIN_SISTEM') {
    if (!allowedMenus.includes('pengaturan')) allowedMenus.push('pengaturan');
    if (!allowedMenus.includes('tarik-dapodik')) allowedMenus.push('tarik-dapodik');
    if (!allowedMenus.includes('hak-akses')) allowedMenus.push('hak-akses');
    if (!allowedMenus.includes('manajemen-akun-guru')) {
      allowedMenus.push('manajemen-akun-guru');
    }
  }

  return {
    role,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 80) : def.label,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 240)
        : def.description,
    allowedMenus,
    canManageSettings:
      role === 'OPERATOR' || role === 'ADMIN_SISTEM'
        ? true
        : Boolean(raw.canManageSettings ?? def.canManageSettings),
    canManageAccounts:
      role === 'OPERATOR' || role === 'ADMIN_SISTEM'
        ? true
        : Boolean(raw.canManageAccounts ?? def.canManageAccounts),
    canManagePermissions:
      role === 'OPERATOR' || role === 'ADMIN_SISTEM'
        ? true
        : Boolean(raw.canManagePermissions ?? def.canManagePermissions),
    canEditAcademic: Boolean(raw.canEditAcademic ?? def.canEditAcademic),
    canEditStudents: Boolean(raw.canEditStudents ?? def.canEditStudents),
    canEditOffice: Boolean(raw.canEditOffice ?? def.canEditOffice),
    canApproveDocuments: Boolean(raw.canApproveDocuments ?? def.canApproveDocuments),
  };
}

export function createRolePermissionStore(storageDir: string) {
  const dataFile = path.resolve(storageDir, 'role-permissions.json');

  function ensureDir(): void {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  }

  function createDefaultMatrix(): RolePermissionMatrix {
    return {
      roles: {
        OPERATOR: cloneDefaultProfile('OPERATOR'),
        ADMIN_SISTEM: cloneDefaultProfile('ADMIN_SISTEM'),
        KEPALA_SEKOLAH: cloneDefaultProfile('KEPALA_SEKOLAH'),
        TATA_USAHA: cloneDefaultProfile('TATA_USAHA'),
        GURU: cloneDefaultProfile('GURU'),
      },
      updatedAt: '',
      updatedBy: '',
      migratedFlags: [
        'TEACHER_MENUS_V1',
        'OFFICIAL_EDU_INFO_V1',
        'MENU_UNDUH_V1',
        'IMPORT_NILAI_RAPOR_V1',
      ],
    };
  }

  function applyAdditiveTeacherMenuMigration(
    roles: Record<StaffRole, RolePermissionProfile>,
    flags: string[]
  ): { changed: boolean; flags: string[] } {
    let changed = false;
    const nextFlags = [...flags];
    const ensureMenus = (role: StaffRole, ids: AppMenuId[]) => {
      for (const id of ids) {
        if (!roles[role].allowedMenus.includes(id)) {
          roles[role].allowedMenus.push(id);
        }
      }
    };

    if (!nextFlags.includes('TEACHER_MENUS_V1')) {
      const newTeacherMenus: AppMenuId[] = [
        'jurnal-mengajar',
        'penilaian-harian',
        'portofolio-guru',
      ];
      ensureMenus('OPERATOR', newTeacherMenus);
      ensureMenus('ADMIN_SISTEM', newTeacherMenus);
      ensureMenus('KEPALA_SEKOLAH', newTeacherMenus);
      ensureMenus('GURU', [...newTeacherMenus, 'sarpras']);
      nextFlags.push('TEACHER_MENUS_V1');
      changed = true;
    }

    if (!nextFlags.includes('OFFICIAL_EDU_INFO_V1')) {
      const eduInfoMenu: AppMenuId[] = ['info-pendidikan-resmi'];
      ensureMenus('OPERATOR', eduInfoMenu);
      ensureMenus('ADMIN_SISTEM', eduInfoMenu);
      ensureMenus('KEPALA_SEKOLAH', eduInfoMenu);
      ensureMenus('TATA_USAHA', eduInfoMenu);
      ensureMenus('GURU', eduInfoMenu);
      nextFlags.push('OFFICIAL_EDU_INFO_V1');
      changed = true;
    }

    if (!nextFlags.includes('MENU_UNDUH_V1')) {
      const unduhMenu: AppMenuId[] = ['menu-unduh'];
      ensureMenus('OPERATOR', unduhMenu);
      ensureMenus('ADMIN_SISTEM', unduhMenu);
      ensureMenus('KEPALA_SEKOLAH', unduhMenu);
      ensureMenus('TATA_USAHA', unduhMenu);
      ensureMenus('GURU', unduhMenu);
      nextFlags.push('MENU_UNDUH_V1');
      changed = true;
    }

    if (!nextFlags.includes('IMPORT_NILAI_RAPOR_V1')) {
      const importMenu: AppMenuId[] = ['import-nilai-rapor'];
      ensureMenus('OPERATOR', importMenu);
      ensureMenus('ADMIN_SISTEM', importMenu);
      ensureMenus('KEPALA_SEKOLAH', importMenu);
      ensureMenus('GURU', importMenu);
      nextFlags.push('IMPORT_NILAI_RAPOR_V1');
      changed = true;
    }

    if (!nextFlags.includes('UNIFY_LEGER_IMPORT_V1')) {
      for (const r of STAFF_ROLES) {
        if (roles[r].allowedMenus.includes('e-rapor')) {
          if (!roles[r].allowedMenus.includes('import-nilai-rapor')) {
            roles[r].allowedMenus.push('import-nilai-rapor');
          }
          roles[r].allowedMenus = roles[r].allowedMenus.filter((m) => m !== 'e-rapor');
        }
      }
      nextFlags.push('UNIFY_LEGER_IMPORT_V1');
      changed = true;
    }

    return {
      changed,
      flags: nextFlags,
    };
  }

  function readMatrix(): RolePermissionMatrix {
    ensureDir();
    if (!fs.existsSync(dataFile)) {
      return createDefaultMatrix();
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<RolePermissionMatrix>;
      const roles = createDefaultMatrix().roles;
      for (const r of STAFF_ROLES) {
        roles[r] = sanitizeProfile(r, parsed.roles?.[r]);
      }
      const existingFlags = Array.isArray(parsed.migratedFlags)
        ? parsed.migratedFlags.map((x) => String(x)).filter(Boolean)
        : [];
      const migrated = applyAdditiveTeacherMenuMigration(roles, existingFlags);
      const matrix: RolePermissionMatrix = {
        roles,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
        migratedFlags: migrated.flags,
      };
      if (migrated.changed) {
        writeAtomic(matrix);
      }
      return matrix;
    } catch {
      return createDefaultMatrix();
    }
  }

  function writeAtomic(matrix: RolePermissionMatrix): void {
    ensureDir();
    const tmp = `${dataFile}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(matrix, null, 2), 'utf-8');
    fs.renameSync(tmp, dataFile);
  }

  function getMatrix(): RolePermissionMatrix {
    return readMatrix();
  }

  function getProfileForRole(role: string): RolePermissionProfile | null {
    if (!STAFF_ROLES.includes(role as StaffRole)) return null;
    const matrix = readMatrix();
    return matrix.roles[role as StaffRole];
  }

  function canAccessMenu(role: string, menuId: AppMenuId): boolean {
    if (role === 'OPERATOR' || role === 'ADMIN_SISTEM') return true;
    const profile = getProfileForRole(role);
    if (!profile) return false;
    return profile.allowedMenus.includes(menuId);
  }

  function updateRoleProfile(
    role: StaffRole,
    input: Partial<RolePermissionProfile>,
    actorName: string
  ): RolePermissionMatrix {
    if (!STAFF_ROLES.includes(role)) {
      throw new RolePermissionStoreError(400, 'Peran pengguna tidak valid.');
    }
    const matrix = readMatrix();
    matrix.roles[role] = sanitizeProfile(role, {
      ...matrix.roles[role],
      ...input,
      role,
    });
    matrix.updatedAt = new Date().toISOString();
    matrix.updatedBy = actorName.trim().slice(0, 120) || 'Admin';
    writeAtomic(matrix);
    return matrix;
  }

  function resetRoleToDefault(
    role: StaffRole,
    actorName: string
  ): RolePermissionMatrix {
    if (!STAFF_ROLES.includes(role)) {
      throw new RolePermissionStoreError(400, 'Peran pengguna tidak valid.');
    }
    const matrix = readMatrix();
    matrix.roles[role] = cloneDefaultProfile(role);
    matrix.updatedAt = new Date().toISOString();
    matrix.updatedBy = actorName.trim().slice(0, 120) || 'Admin';
    writeAtomic(matrix);
    return matrix;
  }

  function restoreFromCloud(
    incoming: Partial<RolePermissionMatrix> | undefined
  ): number {
    if (!incoming || typeof incoming !== 'object' || !incoming.roles) {
      return 0;
    }
    const current = readMatrix();
    const incomingTime = Date.parse(incoming.updatedAt || '') || 0;
    const currentTime = Date.parse(current.updatedAt || '') || 0;
    if (current.updatedAt && incomingTime <= currentTime) {
      return 0;
    }
    const next = createDefaultMatrix();
    for (const r of STAFF_ROLES) {
      next.roles[r] = sanitizeProfile(r, incoming.roles[r]);
    }
    const flags = Array.isArray(incoming.migratedFlags)
      ? incoming.migratedFlags.map((x) => String(x)).filter(Boolean)
      : [];
    const migrated = applyAdditiveTeacherMenuMigration(next.roles, flags);
    next.migratedFlags = migrated.flags;
    next.updatedAt =
      typeof incoming.updatedAt === 'string' && incoming.updatedAt
        ? incoming.updatedAt
        : new Date().toISOString();
    next.updatedBy =
      typeof incoming.updatedBy === 'string' ? incoming.updatedBy : 'Cloud';
    writeAtomic(next);
    return 1;
  }

  return {
    getMatrix,
    getProfileForRole,
    canAccessMenu,
    updateRoleProfile,
    resetRoleToDefault,
    restoreFromCloud,
  };
}
