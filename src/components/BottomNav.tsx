import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUp, Home, LayoutGrid, Search, User, X } from 'lucide-react';
import {
  getMenuCategoryMeta,
  renderMenuLineIcon,
  type MenuItem,
} from './MenuGrid';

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
          className="print-hidden fixed bottom-[76px] right-3.5 md:bottom-20 md:right-6 z-30 w-11 h-11 rounded-full bg-white/95 backdrop-blur-md border border-[#E5EAE7] shadow-[0_6px_18px_rgba(38,50,56,0.12)] text-[#263238] hover:bg-[#EBF4F0] hover:text-[#176B50] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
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
          className="print-hidden fixed inset-0 z-50 flex items-end justify-center bg-[#263238]/40 backdrop-blur-xs md:items-center md:p-4"
        >
          <div className="w-full md:max-w-xl rounded-t-3xl md:rounded-2xl bg-[#F5F7F5] border-t md:border border-[#E5EAE7] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <div
              aria-hidden="true"
              className="md:hidden w-10 h-1 rounded-full bg-[#CBD5D0] mx-auto mt-2.5"
            />
            <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-[#E5EAE7] gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#263238]">
                  Menu Cepat
                </h2>
                <p className="text-[11px] text-[#718096] tabular-nums">
                  {filteredMenuItems.length} menu tersedia
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuSheetOpen(false)}
                aria-label="Tutup menu cepat"
                className="w-9 h-9 rounded-xl border border-[#E5EAE7] bg-white text-[#718096] hover:text-[#263238] hover:bg-[#F5F7F5] flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {menuItems.length > 6 && (
              <div className="px-3.5 pt-3">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#8A9A96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="Cari menu cepat..."
                    aria-label="Cari di menu cepat"
                    className="w-full min-h-[38px] rounded-xl border border-[#E5EAE7] bg-white pl-8.5 pr-8 py-1.5 text-xs font-normal text-[#263238] placeholder:text-[#8A9A96] focus:border-[#176B50] focus:outline-none focus:ring-2 focus:ring-[#176B50]/12"
                  />
                  {quickQuery && (
                    <button
                      type="button"
                      onClick={() => setQuickQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-[#718096] hover:bg-[#E5EAE7] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="p-3.5 max-h-[62dvh] overflow-y-auto overscroll-contain grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {filteredMenuItems.length === 0 ? (
                <div className="col-span-full py-8 text-center text-xs font-medium text-[#718096]">
                  Menu tidak ditemukan untuk &ldquo;{quickQuery.trim()}&rdquo;.
                </div>
              ) : (
                filteredMenuItems.map((item) => {
                  const isSelected = selectedMenuId === item.id;
                  const catMeta = getMenuCategoryMeta(item.category);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleQuickMenuPick(item)}
                      className={`group flex flex-col items-start justify-between text-left rounded-[13px] bg-white border p-3 min-h-[92px] shadow-[0_1px_2px_rgba(38,50,56,0.03)] active:scale-[0.98] transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'border-[#176B50] ring-2 ring-[#176B50]/15'
                          : `border-[#E5EAE7] ${catMeta.hoverBorder}`
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-[10px] border flex items-center justify-center shrink-0 transition-colors duration-200 ${catMeta.accentBg} ${catMeta.accentText} ${catMeta.accentBorder} ${catMeta.iconHoverBg}`}
                      >
                        {renderMenuLineIcon(item.id, 'w-[18px] h-[18px]')}
                      </div>
                      <span className="mt-2 text-xs font-semibold text-[#263238] leading-snug line-clamp-2 group-hover:text-[#176B50] transition-colors">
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
        className="print-hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-[#E5EAE7] shadow-[0_-4px_20px_rgba(38,50,56,0.06)] pb-[env(safe-area-inset-bottom)] md:max-w-md md:left-1/2 md:-translate-x-1/2 md:bottom-4 md:rounded-2xl md:border md:border-[#E5EAE7] md:shadow-[0_10px_28px_rgba(38,50,56,0.1)] md:pb-0"
      >
        <div className={`grid ${gridColsClass} items-stretch`}>
          {canGoBack && onBack && (
            <button
              type="button"
              onClick={() => {
                setMenuSheetOpen(false);
                onBack();
              }}
              className="relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 text-[#718096] hover:text-[#176B50] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#176B50] cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-[20px] h-[20px] shrink-0" strokeWidth={1.9} />
              <span className="mt-1 text-[11px] font-medium leading-none whitespace-nowrap">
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
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#176B50] cursor-pointer active:scale-95 ${
              activeTab === 'beranda' && !canGoBack
                ? 'text-[#176B50]'
                : 'text-[#718096] hover:text-[#263238]'
            }`}
          >
            {activeTab === 'beranda' && !canGoBack && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[2.5px] rounded-b-full bg-[#176B50]"
              />
            )}
            <Home
              className="w-[20px] h-[20px] shrink-0"
              strokeWidth={activeTab === 'beranda' && !canGoBack ? 2.1 : 1.8}
              fill={activeTab === 'beranda' && !canGoBack ? 'currentColor' : 'none'}
            />
            <span
              className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                activeTab === 'beranda' && !canGoBack
                  ? 'font-semibold text-[#176B50]'
                  : 'font-medium text-[#718096]'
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
              className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#176B50] cursor-pointer active:scale-95 ${
                menuSheetOpen
                  ? 'text-[#176B50]'
                  : 'text-[#718096] hover:text-[#263238]'
              }`}
            >
              <LayoutGrid
                className="w-[20px] h-[20px] shrink-0"
                strokeWidth={menuSheetOpen ? 2.1 : 1.8}
              />
              <span
                className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                  menuSheetOpen
                    ? 'font-semibold text-[#176B50]'
                    : 'font-medium text-[#718096]'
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
            className={`relative flex flex-col items-center justify-center min-h-[56px] px-2 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#176B50] cursor-pointer active:scale-95 ${
              activeTab === 'profil'
                ? 'text-[#176B50]'
                : 'text-[#718096] hover:text-[#263238]'
            }`}
          >
            {activeTab === 'profil' && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-5 right-5 h-[2.5px] rounded-b-full bg-[#176B50]"
              />
            )}
            <User
              className="w-[20px] h-[20px] shrink-0"
              strokeWidth={activeTab === 'profil' ? 2.1 : 1.8}
            />
            <span
              className={`mt-1 text-[11px] leading-none whitespace-nowrap ${
                activeTab === 'profil'
                  ? 'font-semibold text-[#176B50]'
                  : 'font-medium text-[#718096]'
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
