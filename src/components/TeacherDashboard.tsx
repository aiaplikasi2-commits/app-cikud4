import React from 'react';
import type { AuthUser, PublicSchoolInfo } from '../types/auth';
import type { SchoolDashboardSummary } from '../types/dashboardInfo';
import type { AppMenuId } from '../types/rolePermissions';
import { SchoolHeader } from './SchoolHeader';
import { GURU_MENU_ITEMS, MenuGrid, MenuItem } from './MenuGrid';

interface TeacherDashboardProps {
  user: AuthUser;
  school: PublicSchoolInfo;
  selectedMenuId: string | null;
  refreshSignal?: number;
  menuItems?: MenuItem[];
  summary?: SchoolDashboardSummary | null;
  allowedMenuIds?: Set<string>;
  onNavigateMenu?: (menuId: AppMenuId) => void;
  onSelectMenu: (menu: MenuItem) => void;
  onOpenProfil?: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  school,
  selectedMenuId,
  menuItems,
  onSelectMenu,
}) => {
  const activeMenuItems = menuItems && menuItems.length > 0 ? menuItems : GURU_MENU_ITEMS;

  return (
    <div className="space-y-4 sm:space-y-5">
      <SchoolHeader
        identity={{
          schoolName: school.schoolName,
          city: school.city,
          department: school.department,
          address: school.address || '',
          academicYear: '',
        }}
        logoUrl={school.logoUrl}
        logoPemdaUrl={school.logoPemdaUrl}
      />

      {/* Beranda Guru: Hanya Menampilkan Menu */}
      <MenuGrid
        items={activeMenuItems}
        grouped={true}
        selectedMenuId={selectedMenuId}
        onSelectMenu={onSelectMenu}
      />
    </div>
  );
};
