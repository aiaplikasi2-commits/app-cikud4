import type { StaffRole } from '../types/auth';
import type {
  RolePermissionMatrix,
  RolePermissionProfile,
} from '../types/rolePermissions';
import { apiFetch, buildAuthHeaders, readJsonSafe } from './authApi';
import { syncServerSnapshotIfOperator } from './firestoreSync';

export async function fetchRolePermissions(): Promise<RolePermissionMatrix> {
  const response = await apiFetch('/api/role-permissions', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await readJsonSafe<{ matrix: RolePermissionMatrix }>(
    response,
    'Gagal memuat matriks hak akses peran.'
  );
  return data.matrix;
}

export async function updateRolePermissionProfile(
  role: StaffRole,
  payload: Partial<
    Pick<
      RolePermissionProfile,
      | 'label'
      | 'description'
      | 'allowedMenus'
      | 'canManageSettings'
      | 'canManageAccounts'
      | 'canManagePermissions'
      | 'canEditAcademic'
      | 'canEditStudents'
      | 'canEditOffice'
      | 'canApproveDocuments'
    >
  >
): Promise<{ matrix: RolePermissionMatrix; profile: RolePermissionProfile }> {
  const response = await apiFetch(
    `/api/role-permissions/${encodeURIComponent(role)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await readJsonSafe<{
    matrix: RolePermissionMatrix;
    profile: RolePermissionProfile;
  }>(response, 'Gagal memperbarui hak akses peran.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}

export async function resetRolePermissionProfile(
  role: StaffRole
): Promise<{ matrix: RolePermissionMatrix; profile: RolePermissionProfile }> {
  const response = await apiFetch(
    `/api/role-permissions/${encodeURIComponent(role)}/reset`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    }
  );
  const data = await readJsonSafe<{
    matrix: RolePermissionMatrix;
    profile: RolePermissionProfile;
  }>(response, 'Gagal mengembalikan hak akses default.');
  await syncServerSnapshotIfOperator(buildAuthHeaders()).catch(() => false);
  return data;
}
