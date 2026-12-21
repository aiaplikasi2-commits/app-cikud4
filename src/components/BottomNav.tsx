import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUp, Home, LayoutGrid, Search, User, X } from 'lucide-react';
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
  const [quickQuery, setQuickQuery] = useState('');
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
    if (!menuSheetOpen) {
      setQuickQuery('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuSheetOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [menuSheetOpen]);

  const filteredMenuItems = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [menuItems, quickQuery]);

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
          className="print-hidden fixed bottom-[76px] right-3.5 md:bottom-20 md:right-6 z-30 w-11 h-11 rounded-full bg-[#FAFBF8]/95 backdrop-blur-md border border-[#D4DCD0] shadow-[0_6px_20px_rgba(24,48,36,0.15)] text-[#1B3429] hover:bg-[#EAF1E8] hover:text-[#1F6347] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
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
          className="print-hidden fixed inset-0 z-50 flex items-end justify-center bg-[#15241C]/45 backdrop-blur-xs md:items-center md:p-4"
        >
          <div className="w-full md:max-w-xl rounded-t-3xl md:rounded-2xl bg-[#FAFBF8] border-t md:border border-[#D4DCD0] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <div
              aria-hidden="true"
              className="md:hidden w-10 h-1 rounded-full bg-[#C6D0C2] mx-auto mt-2.5"
            />
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E4EAE0] gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#1B3429]">
                  Menu Cepat
                </h2>
                <p className="text-[11px] text-[#5C6B62] tabular-nums">
                  {filteredMenuItems.length} menu tersedia
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuSheetOpen(false)}
                aria-label="Tutup menu cepat"
                className="w-10 h-10 rounded-xl border border-[#D4DCD0] bg-white text-[#52635A] hover:text-[#1B3429] hover:bg-[#EEF2EC] flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {menuItems.length > 6 && (
              <div className="px-3.5 pt-3">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#5C6B62] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="Cari menu cepat..."
                    aria-label="Cari di menu cepat"
                    className="w-full min-h-[38px] rounded-xl border border-[#D4DCD0] bg-white pl-8.5 pr-8 py-1.5 text-xs font-medium text-[#18271F] placeholder:text-[#74847A] focus:border-[#1F6347] focus:outline-none focus:ring-2 focus:ring-[#1F6347]/15"
                  />
                  {quickQuery && (
                    <button
                      type="button"
                      onClick={() => setQuickQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-[#5C6B62] hover:bg-[#EAF0E7] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="p-3.5 max-h-[62dvh] overflow-y-auto overscroll-contain grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {filteredMenuItems.length === 0 ? (
                <div className="col-span-full py-8 text-center text-xs font-semibold text-[#5C6B62]">
                  Menu tidak ditemukan untuk &ldquo;{quickQuery.trim()}&rdquo;.
                </div>
              ) : (
                filteredMenuItems.map((item) => {
                  const isSelected = selectedMenuId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleQuickMenuPick(item)}
                      className={`group relative overflow-hidden flex flex-col items-center justify-center text-center rounded-2xl border px-2.5 py-3 min-h-[100px] active:scale-[0.98] transition-all duration-150 cursor-pointer ${
                        item.cardClass
                      } ${isSelected ? 'ring-2 ring-[#1B3429] ring-offset-2' : ''}`}
                    >
                      <div className="w-11 h-11 flex items-center justify-center shrink-0 pointer-events-none [&>svg]:w-11 [&>svg]:h-11">
                        {item.icon}
                      </div>
                      <span
                        className={`mt-1.5 text-xs font-extrabold leading-tight line-clamp-2 ${item.titleClass}`}
                      >
                        {item.title}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bilah Navigasi Ibu Jari (Bottom Dock) */}
      <nav
        aria-label="Navigasi Utama"
        className="print-hidden fixed bottom-0 inset-x-0 z-40 bg-[#FAFBF8]/95 backdrop-blur-xl border-t border-[#D4DCD0] shadow-[0_-4px_24px_rgba(24,48,36,0.08)] pb-[env(safe-area-inset-bottom)] md:max-w-md md:left-1/2 md:-translate-x-1/2 md:bottom-4 md:rounded-2xl md:border md:border-[#DCE3D7] md:shadow-[0_12px_32px_rgba(24,48,36,0.12)] md:pb-0"
      >
        <div className={`grid ${gridColsClass} items-stretch`}>
          {canGoBack && onBack && (
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                onBack();
              }}
              className="relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 text-[#52635A] hover:text-[#1F6347] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F6347] cursor-pointer active:scale-95"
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
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F6347] cursor-pointer active:scale-95 ${
              activeTab === 'beranda' && !canGoBack
                ? 'text-[#1F6347]'
                : 'text-[#5C6B62] hover:text-[#1B3429]'
            }`}
          >
            {activeTab === 'beranda' && !canGoBack && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[3px] rounded-b-full bg-gradient-to-r from-[#1F6347] to-[#3E8E63]"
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
                  ? 'font-bold text-[#1F6347]'
                  : 'font-medium text-[#5C6B62]'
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
              className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F6347] cursor-pointer active:scale-95 ${
                menuSheetOpen
                  ? 'text-[#1F6347]'
                  : 'text-[#5C6B62] hover:text-[#1B3429]'
              }`}
            >
              <LayoutGrid
                className="w-[21px] h-[21px] shrink-0"
                strokeWidth={menuSheetOpen ? 2.2 : 1.8}
              />
              <span
                className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                  menuSheetOpen
                    ? 'font-bold text-[#1F6347]'
                    : 'font-medium text-[#5C6B62]'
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
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F6347] cursor-pointer active:scale-95 ${
              activeTab === 'profil'
                ? 'text-[#1F6347]'
                : 'text-[#5C6B62] hover:text-[#1B3429]'
            }`}
          >
            {activeTab === 'profil' && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[3px] rounded-b-full bg-gradient-to-r from-[#1F6347] to-[#3E8E63]"
              />
            )}
            <User
              className="w-[21px] h-[21px] shrink-0"
              strokeWidth={activeTab === 'profil' ? 2.2 : 1.8}
            />
            <span
              className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                activeTab === 'profil'
                  ? 'font-bold text-[#1F6347]'
                  : 'font-medium text-[#5C6B62]'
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
