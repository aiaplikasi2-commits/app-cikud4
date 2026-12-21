import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type { StaffRole } from '../types/auth';
import {
  DEFAULT_ROLE_PERMISSION_PROFILES,
  type AppMenuId,
  type RoleCapabilityFlag,
  type RolePermissionMatrix,
  type RolePermissionProfile,
} from '../types/rolePermissions';
import { ALL_MENU_ITEMS, MENU_CATEGORIES } from './MenuGrid';
import {
  fetchRolePermissions,
  resetRolePermissionProfile,
  updateRolePermissionProfile,
} from '../lib/rolePermissionApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import { HakAksesIcon } from './MenuIcons';
import { SubmenuTabs } from './SubmenuTabs';

interface HakAksesPageProps {
  onBack: () => void;
  currentUserRole: StaffRole;
  canManagePermissions?: boolean;
  onPermissionsUpdated?: () => void;
}

const ROLE_ORDER: StaffRole[] = [
  'OPERATOR',
  'ADMIN_SISTEM',
  'KEPALA_SEKOLAH',
  'TATA_USAHA',
  'GURU',
];

const CAPABILITY_ITEMS: Array<{
  key: RoleCapabilityFlag;
  label: string;
  description: string;
}> = [
  {
    key: 'canManageSettings',
    label: 'Kelola Pengaturan Sekolah',
    description: 'Identitas sekolah, kop surat, TTD kepala sekolah, dan backup/restore.',
  },
  {
    key: 'canManageAccounts',
    label: 'Kelola Akun Pengguna',
    description: 'Membuat, reset password, dan mengaktifkan/nonaktifkan akun staf.',
  },
  {
    key: 'canManagePermissions',
    label: 'Kelola Matriks Hak Akses',
    description: 'Mengatur izin menu dan kapabilitas untuk setiap peran sistem.',
  },
  {
    key: 'canEditAcademic',
    label: 'Kelola Akademik & Pembelajaran',
    description: 'Mengelola tugas mengajar, perangkat ajar, jadwal, dan penilaian.',
  },
  {
    key: 'canEditStudents',
    label: 'Kelola Data Induk & PPDB Siswa',
    description: 'Menambah, mengubah, impor Dapodik, dan memproses PPDB/alumni.',
  },
  {
    key: 'canEditOffice',
    label: 'Kelola Tata Usaha & Persuratan',
    description: 'Mengelola surat resmi, SPPD, proposal, notulen, sarpras, dan arsip.',
  },
  {
    key: 'canApproveDocuments',
    label: 'Persetujuan Dokumen & Perangkat',
    description: 'Menyetujui atau memberi catatan revisi pada perangkat ajar & surat.',
  },
];

const CORE_ADMIN_MENUS: AppMenuId[] = ['hak-akses', 'manajemen-akun-guru'];

export const HakAksesPage: React.FC<HakAksesPageProps> = ({
  onBack,
  currentUserRole,
  canManagePermissions,
  onPermissionsUpdated,
}) => {
  const [matrix, setMatrix] = useState<RolePermissionMatrix | null>(null);
  const [selectedRole, setSelectedRole] = useState<StaffRole>('GURU');
  const [draft, setDraft] = useState<RolePermissionProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const allowEdit =
    canManagePermissions ??
    (currentUserRole === 'OPERATOR' || currentUserRole === 'ADMIN_SISTEM');

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRolePermissions();
      setMatrix(data);
      const profile =
        data.roles[selectedRole] || DEFAULT_ROLE_PERMISSION_PROFILES[selectedRole];
      setDraft({ ...profile, allowedMenus: [...profile.allowedMenus] });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat matriks hak akses.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedRole]);

  const isDirty = useMemo(() => {
    if (!matrix || !draft) return false;
    const saved =
      matrix.roles[selectedRole] || DEFAULT_ROLE_PERMISSION_PROFILES[selectedRole];
    if (
      saved.canManageSettings !== draft.canManageSettings ||
      saved.canManageAccounts !== draft.canManageAccounts ||
      saved.canManagePermissions !== draft.canManagePermissions ||
      saved.canEditAcademic !== draft.canEditAcademic ||
      saved.canEditStudents !== draft.canEditStudents ||
      saved.canEditOffice !== draft.canEditOffice ||
      saved.canApproveDocuments !== draft.canApproveDocuments
    ) {
      return true;
    }
    if (saved.allowedMenus.length !== draft.allowedMenus.length) return true;
    const savedSet = new Set(saved.allowedMenus);
    return draft.allowedMenus.some((id) => !savedSet.has(id));
  }, [matrix, draft, selectedRole]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  useEffect(() => {
    return subscribeAppDataUpdated(
      () => {
        if (!saving && !resetting && !isDirty) {
          void loadMatrix();
        }
      },
      { refreshOnFocus: false, refreshOnVisible: false }
    );
  }, [loadMatrix, saving, resetting, isDirty]);

  const handleSelectRole = (role: StaffRole) => {
    setSelectedRole(role);
    setNotice(null);
    if (matrix) {
      const p = matrix.roles[role] || DEFAULT_ROLE_PERMISSION_PROFILES[role];
      setDraft({ ...p, allowedMenus: [...p.allowedMenus] });
    }
  };

  const isLockedAdminRole =
    selectedRole === 'OPERATOR' || selectedRole === 'ADMIN_SISTEM';

  const toggleMenu = (menuId: AppMenuId) => {
    if (!allowEdit || !draft) return;
    if (isLockedAdminRole && CORE_ADMIN_MENUS.includes(menuId)) {
      return;
    }
    const exists = draft.allowedMenus.includes(menuId);
    const nextMenus = exists
      ? draft.allowedMenus.filter((id) => id !== menuId)
      : [...draft.allowedMenus, menuId];
    setDraft({ ...draft, allowedMenus: nextMenus });
  };

  const toggleCategory = (categoryMenuIds: AppMenuId[], enableAll: boolean) => {
    if (!allowEdit || !draft) return;
    const current = new Set(draft.allowedMenus);
    for (const id of categoryMenuIds) {
      if (isLockedAdminRole && CORE_ADMIN_MENUS.includes(id)) {
        current.add(id);
        continue;
      }
      if (enableAll) current.add(id);
      else current.delete(id);
    }
    setDraft({ ...draft, allowedMenus: Array.from(current) });
  };

  const toggleCapability = (flag: RoleCapabilityFlag) => {
    if (!allowEdit || !draft) return;
    if (isLockedAdminRole && flag === 'canManagePermissions') return;
    setDraft({ ...draft, [flag]: !draft[flag] });
  };

  const handleSave = async () => {
    if (!allowEdit || !draft) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await updateRolePermissionProfile(selectedRole, {
        label: draft.label,
        description: draft.description,
        allowedMenus: draft.allowedMenus,
        canManageSettings: draft.canManageSettings,
        canManageAccounts: draft.canManageAccounts,
        canManagePermissions: draft.canManagePermissions,
        canEditAcademic: draft.canEditAcademic,
        canEditStudents: draft.canEditStudents,
        canEditOffice: draft.canEditOffice,
        canApproveDocuments: draft.canApproveDocuments,
      });
      setMatrix(res.matrix);
      setDraft({
        ...res.profile,
        allowedMenus: [...res.profile.allowedMenus],
      });
      setNotice(`Hak akses peran ${res.profile.label} berhasil disimpan.`);
      onPermissionsUpdated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan hak akses peran.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (!allowEdit) return;
    setResetting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resetRolePermissionProfile(selectedRole);
      setMatrix(res.matrix);
      setDraft({
        ...res.profile,
        allowedMenus: [...res.profile.allowedMenus],
      });
      setNotice(`Hak akses ${res.profile.label} dikembalikan ke pengaturan default.`);
      onPermissionsUpdated?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengembalikan hak akses default.'
      );
    } finally {
      setResetting(false);
    }
  };

  const groupedMenus = useMemo(() => {
    return MENU_CATEGORIES.map((category) => ({
      category,
      items: ALL_MENU_ITEMS.filter((item) => item.category === category.id),
    }));
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] px-4 py-3.5 sm:px-5 sm:py-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke Beranda"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#D4DCD0] bg-white text-[#1B3429] hover:bg-[#F3F5EF] active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <HakAksesIcon className="w-11 h-11 shrink-0 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-[#1B3429] tracking-tight truncate">
              Hak Akses &amp; Otorisasi Peran
            </h1>
            <p className="text-xs text-[#52635A] mt-0.5 truncate">
              Atur akses menu dan kapabilitas sistem untuk tiap peran staf sekolah
            </p>
          </div>
        </div>

        {allowEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading || resetting || saving}
              onClick={handleResetDefault}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4DCD0] bg-white text-xs font-bold text-[#1B3429] hover:bg-[#F3F5EF] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {resetting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>Reset Default</span>
            </button>
            <button
              type="button"
              disabled={loading || saving || resetting}
              onClick={handleSave}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6347] hover:bg-[#184E38] text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan Perubahan</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Role Selector */}
      <SubmenuTabs
        ariaLabel="Pilih Peran Hak Akses"
        activeId={selectedRole}
        onChange={handleSelectRole}
        items={ROLE_ORDER.map((role) => {
          const prof =
            matrix?.roles[role] || DEFAULT_ROLE_PERMISSION_PROFILES[role];
          return {
            id: role,
            label: prof.label,
            count: prof.allowedMenus.length,
            icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
          };
        })}
      />

      {loading || !draft ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat konfigurasi hak akses...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Capabilities column */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Kapabilitas Fungsional
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{draft.description}</p>
            </div>

            <div className="divide-y divide-slate-100">
              {CAPABILITY_ITEMS.map((cap) => {
                const checked = Boolean(draft[cap.key]);
                const disabled =
                  !allowEdit ||
                  (isLockedAdminRole && cap.key === 'canManagePermissions');
                return (
                  <label
                    key={cap.key}
                    className={`flex items-start gap-3 py-2.5 ${
                      disabled ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleCapability(cap.key)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-[#1D63D8]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800">
                        {cap.label}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">
                        {cap.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {matrix?.updatedAt && (
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
                Terakhir diperbarui: {matrix.updatedAt.slice(0, 16).replace('T', ' ')}
                {matrix.updatedBy ? ` · ${matrix.updatedBy}` : ''}
              </div>
            )}
          </div>

          {/* Menu Permissions grouped by 4 Categories */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-4 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#17325C]">
                  Akses Menu Berdasarkan 4 Kategori Utama
                </h2>
                <p className="text-xs text-slate-500">
                  Terpilih {draft.allowedMenus.length} dari {ALL_MENU_ITEMS.length} modul aktif.
                </p>
              </div>
              {isLockedAdminRole && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Menu inti admin (Manajemen Akun & Hak Akses) terkunci aktif.
                </span>
              )}
            </div>

            <div className="space-y-4">
              {groupedMenus.map(({ category, items }) => {
                const catIds = items.map((i) => i.id);
                const selectedCount = catIds.filter((id) =>
                  draft.allowedMenus.includes(id)
                ).length;
                const allSelected = selectedCount === catIds.length;
                return (
                  <div
                    key={category.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-[#17325C]">
                          {category.label}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {selectedCount} / {catIds.length} menu aktif
                        </div>
                      </div>
                      {allowEdit && (
                        <button
                          type="button"
                          onClick={() => toggleCategory(catIds, !allSelected)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          {allSelected ? 'Nonaktifkan Kategori' : 'Pilih Semua'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {items.map((item) => {
                        const checked = draft.allowedMenus.includes(item.id);
                        const locked =
                          isLockedAdminRole && CORE_ADMIN_MENUS.includes(item.id);
                        const disabled = !allowEdit || locked;
                        return (
                          <label
                            key={item.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                              checked
                                ? 'border-blue-200 bg-blue-50/50 text-[#17325C]'
                                : 'border-slate-200 bg-white text-slate-600'
                            } ${disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={disabled}
                                onChange={() => toggleMenu(item.id)}
                                className="w-4 h-4 rounded border-slate-300 text-[#1D63D8] focus:ring-[#1D63D8]"
                              />
                              <div className="min-w-0">
                                <div className="font-bold truncate">{item.title}</div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {item.description}
                                </div>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
