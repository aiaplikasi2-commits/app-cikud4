import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

let activeModalCount = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';

function lockDocumentScroll(): void {
  if (typeof document === 'undefined') return;
  if (activeModalCount === 0) {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  activeModalCount += 1;
}

function unlockDocumentScroll(): void {
  if (typeof document === 'undefined') return;
  activeModalCount = Math.max(0, activeModalCount - 1);
  if (activeModalCount === 0) {
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
  }
}

export interface ModalShellProps {
  isOpen?: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  titleId?: string;
  headerIcon?: React.ReactNode;
  headerActions?: React.ReactNode;
  subHeader?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  heightClass?: string;
  zIndexClass?: string;
  surfaceClass?: string;
  headerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  overlayClassName?: string;
  closeLabel?: string;
  disableClose?: boolean;
  closeOnBackdropClick?: boolean;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  noValidate?: boolean;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen = true,
  onClose,
  title,
  subtitle,
  titleId,
  headerIcon,
  headerActions,
  subHeader,
  footer,
  children,
  maxWidthClass = 'max-w-lg',
  heightClass = 'max-h-[calc(100dvh-1.25rem)] sm:max-h-[90dvh]',
  zIndexClass = 'z-50',
  surfaceClass = 'bg-white',
  headerClassName = 'bg-white border-b border-slate-200',
  bodyClassName = 'p-4 sm:p-5 space-y-4',
  footerClassName = 'bg-white border-t border-slate-200',
  overlayClassName = '',
  closeLabel = 'Tutup jendela',
  disableClose = false,
  closeOnBackdropClick = false,
  onSubmit,
  noValidate = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    lockDocumentScroll();
    return () => {
      unlockDocumentScroll();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, disableClose, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const innerContent = (
    <>
      {subHeader && (
        <div className="shrink-0 border-b border-slate-200 bg-white">
          {subHeader}
        </div>
      )}

      <div
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}
      >
        {children}
      </div>

      {footer && (
        <div
          className={`shrink-0 px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 ${footerClassName}`}
        >
          {footer}
        </div>
      )}
    </>
  );

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={
        closeOnBackdropClick && !disableClose
          ? (e) => {
              if (e.target === e.currentTarget) {
                onClose();
              }
            }
          : undefined
      }
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-xs p-0 sm:p-5 overflow-hidden ${overlayClassName}`}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[90dvh] ${heightClass} flex flex-col rounded-t-3xl sm:rounded-2xl ${surfaceClass} shadow-2xl border-t sm:border border-slate-200/90 overflow-hidden`}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 shrink-0"
        />
        {/* Sticky Header */}
        <div
          className={`shrink-0 flex items-center justify-between gap-2.5 px-4 sm:px-5 py-3 sm:py-3.5 ${headerClassName}`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {headerIcon && <div className="shrink-0">{headerIcon}</div>}
            <div className="min-w-0 flex-1">
              <h2
                id={titleId}
                className="text-sm sm:text-base font-extrabold text-[#17325C] leading-snug truncate"
              >
                {title}
              </h2>
              {subtitle && (
                <div className="mt-0.5 text-xs text-slate-600 truncate">
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <button
              type="button"
              disabled={disableClose}
              onClick={onClose}
              aria-label={closeLabel}
              className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl border border-slate-200/90 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 active:scale-95 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body + Sticky Footer (wrapped in <form> when onSubmit is provided) */}
        {onSubmit ? (
          <form
            onSubmit={onSubmit}
            noValidate={noValidate}
            className="flex-1 min-h-0 flex flex-col"
          >
            {innerContent}
          </form>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col">{innerContent}</div>
        )}
      </div>
    </div>
  );

  return createPortal(modalMarkup, document.body);
};
