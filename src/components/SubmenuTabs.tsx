import React from 'react';

export interface SubmenuTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  tone?: 'default' | 'warning';
}

interface SubmenuTabsProps<T extends string = string> {
  ariaLabel: string;
  items: ReadonlyArray<SubmenuTabOption<T>>;
  activeId: T;
  onChange: (id: T) => void;
  rightSlot?: React.ReactNode;
  variant?: 'default' | 'subtle';
  className?: string;
}

export function SubmenuTabs<T extends string = string>({
  ariaLabel,
  items,
  activeId,
  onChange,
  rightSlot,
  variant = 'default',
  className = '',
}: SubmenuTabsProps<T>) {
  const containerClass =
    variant === 'subtle'
      ? 'rounded-xl bg-[#F3F5EF] border border-[#DDE4D9] p-1'
      : 'rounded-2xl bg-[#FAFBF8] border border-[#D4DCD0] p-1.5 shadow-[0_2px_10px_rgba(24,39,31,0.04)]';

  return (
    <div
      className={`print:hidden print-hidden ${containerClass} ${
        rightSlot
          ? 'flex flex-col lg:flex-row lg:items-center justify-between gap-2.5'
          : ''
      } ${className}`}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
      >
        {items.map((item) => {
          const active = activeId === item.id;
          const isWarning = item.tone === 'warning';

          let stateClass =
            'text-[#52635A] hover:text-[#1B3429] hover:bg-[#EAF1E8]/80';
          if (active) {
            stateClass = isWarning
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-[#1F6347] text-white shadow-xs';
          } else if (isWarning) {
            stateClass =
              'bg-amber-50/90 text-amber-900 border border-amber-200/80 hover:bg-amber-100/80';
          }

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6347]/40 ${stateClass}`}
            >
              {item.icon && (
                <span className="inline-flex items-center shrink-0">
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-extrabold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : isWarning
                        ? 'bg-amber-200/70 text-amber-950'
                        : 'bg-[#E7ECE4] text-[#32463B]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {rightSlot && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 px-0.5 lg:px-1">
          {rightSlot}
        </div>
      )}
    </div>
  );
}
