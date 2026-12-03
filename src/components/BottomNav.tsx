import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUp, Home, LayoutGrid, User, X } from 'lucide-react';
import type { MenuItem } from './MenuGrid';

export type NavTabId = 'beranda' | 'profil';

interface BottomNavProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  canGoBack?: boolean;
  onBack?: () => void;
  menuItems?: MenuItem[];
  selectedMenuId?: string | null;
  onSelectMenu?: (menu: MenuItem) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  canGoBack = false,
  onBack,
  menuItems = [],
  selectedMenuId = null,
  onSelectMenu,
}) => {
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 280);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!menuSheetOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuSheetOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [menuSheetOpen]);

  const hasQuickMenu = menuItems.length > 0 && Boolean(onSelectMenu);
  const colCount =
    (canGoBack ? 1 : 0) + 1 + (hasQuickMenu ? 1 : 0) + 1;
  const gridColsClass =
    colCount === 4
      ? 'grid-cols-4'
      : colCount === 3
        ? 'grid-cols-3'
        : 'grid-cols-2';

  const handleQuickMenuPick = (item: MenuItem) => {
    setMenuSheetOpen(false);
    onSelectMenu?.(item);
  };

  return (
    <>
      {/* Tombol Ke Atas cepat untuk satu tangan saat halaman panjang */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas"
          className="print-hidden fixed bottom-[76px] right-3.5 md:bottom-20 md:right-6 z-30 w-11 h-11 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_6px_20px_rgba(15,35,66,0.16)] text-[#17325C] hover:bg-blue-50 hover:text-[#1D63D8] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      {/* Drawer Menu Cepat di Bawah (Ergonomis Satu Tangan) */}
      {menuSheetOpen && hasQuickMenu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Cepat"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuSheetOpen(false);
          }}
          className="print-hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs md:items-center md:p-4"
        >
          <div className="w-full md:max-w-lg rounded-t-3xl md:rounded-2xl bg-white border-t md:border border-slate-200 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <div
              aria-hidden="true"
              className="md:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5"
            />
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <h2 className="text-sm font-extrabold text-[#17325C]">
                Menu Cepat
              </h2>
              <button
                type="button"
                onClick={() => setMenuSheetOpen(false)}
                aria-label="Tutup menu cepat"
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center active:scale-95 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 max-h-[65dvh] overflow-y-auto overscroll-contain grid grid-cols-3 gap-2.5">
              {menuItems.map((item) => {
                const isSelected = selectedMenuId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickMenuPick(item)}
                    className={`flex flex-col items-center justify-center text-center rounded-2xl border px-2 py-3 min-h-[92px] active:scale-95 transition-transform cursor-pointer ${
                      item.cardClass
                    } ${isSelected ? 'ring-2 ring-[#17325C]' : ''}`}
                  >
                    <div className="scale-[0.68] -my-2 pointer-events-none">
                      {item.icon}
                    </div>
                    <span
                      className={`mt-1 text-[11px] font-extrabold leading-tight line-clamp-2 ${item.titleClass}`}
                    >
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bilah Navigasi Ibu Jari (Bottom Dock) */}
      <nav
        aria-label="Navigasi Utama"
        className="print-hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-4px_24px_rgba(15,35,66,0.08)] pb-[env(safe-area-inset-bottom)] md:max-w-md md:left-1/2 md:-translate-x-1/2 md:bottom-4 md:rounded-2xl md:border md:border-white/90 md:shadow-[0_12px_32px_rgba(15,35,66,0.12)] md:pb-0"
      >
        <div className={`grid ${gridColsClass} items-stretch`}>
          {canGoBack && onBack && (
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                onBack();
              }}
              className="relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 text-slate-600 hover:text-[#1D63D8] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-[21px] h-[21px] shrink-0" strokeWidth={2} />
              <span className="mt-1 text-[11px] font-semibold leading-none whitespace-nowrap">
                Kembali
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuSheetOpen(false);
              onSelectTab('beranda');
            }}
            aria-current={activeTab === 'beranda' && !canGoBack ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer active:scale-95 ${
              activeTab === 'beranda' && !canGoBack
                ? 'text-[#1D63D8]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {activeTab === 'beranda' && !canGoBack && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[3px] rounded-b-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9]"
              />
            )}
            <Home
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeTab === 'beranda' && !canGoBack ? 2.2 : 1.8}
              fill={activeTab === 'beranda' && !canGoBack ? 'currentColor' : 'none'}
            />
            <span
              className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                activeTab === 'beranda' && !canGoBack
                  ? 'font-bold text-[#1D63D8]'
                  : 'font-medium text-slate-500'
              }`}
            >
              Beranda
            </span>
          </button>

          {hasQuickMenu && (
            <button
              type="button"
              onClick={() => setMenuSheetOpen((prev) => !prev)}
              aria-expanded={menuSheetOpen}
              className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer active:scale-95 ${
                menuSheetOpen
                  ? 'text-[#1D63D8]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid
                className="w-[21px] h-[21px] shrink-0"
                strokeWidth={menuSheetOpen ? 2.2 : 1.8}
              />
              <span
                className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                  menuSheetOpen
                    ? 'font-bold text-[#1D63D8]'
                    : 'font-medium text-slate-500'
                }`}
              >
                Menu
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuSheetOpen(false);
              onSelectTab('profil');
            }}
            aria-current={activeTab === 'profil' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer active:scale-95 ${
              activeTab === 'profil'
                ? 'text-[#1D63D8]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {activeTab === 'profil' && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[3px] rounded-b-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9]"
              />
            )}
            <User
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeTab === 'profil' ? 2.2 : 1.8}
            />
            <span
              className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                activeTab === 'profil'
                  ? 'font-bold text-[#1D63D8]'
                  : 'font-medium text-slate-500'
              }`}
            >
              Profil
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
