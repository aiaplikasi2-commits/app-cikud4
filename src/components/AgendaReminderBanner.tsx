import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  UserCheck,
} from 'lucide-react';
import type { AgendaRecord, AgendaSummary } from '../types/agenda';
import { fetchAgendaSummary } from '../lib/agendaApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';
import {
  AGENDA_STATUS_META,
  formatAgendaDateShort,
  formatAgendaTimeRange,
} from './agendaStyles';

interface AgendaReminderBannerProps {
  onOpenAgenda?: () => void;
  refreshSignal?: number | string;
}

interface ReminderEntry {
  item: AgendaRecord;
  dayTag: 'HARI_INI' | 'BESOK';
}

export const AgendaReminderBanner: React.FC<AgendaReminderBannerProps> = ({
  onOpenAgenda,
  refreshSignal,
}) => {
  const [summary, setSummary] = useState<AgendaSummary | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const loadLatest = () => {
      fetchAgendaSummary()
        .then((res) => {
          if (!active) return;
          setSummary(res.summary);
          setLoaded(true);
        })
        .catch(() => {
          if (!active) return;
          setLoaded(true);
        });
    };

    loadLatest();
    const unsubscribe = subscribeAppDataUpdated(loadLatest, {
      intervalMs: 20_000,
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshSignal]);

  const reminderEntries = useMemo<ReminderEntry[]>(() => {
    if (!summary) return [];
    const todayActive = (summary.todayAgendas || [])
      .filter((a) => a.status !== 'DIBATALKAN')
      .sort((a, b) => {
        const rank = (s: AgendaRecord['status']) =>
          s === 'BERLANGSUNG' ? 0 : s === 'DIRENCANAKAN' ? 1 : 2;
        return rank(a.status) - rank(b.status);
      });
    const tomorrowActive = (summary.tomorrowAgendas || []).filter(
      (a) => a.status !== 'DIBATALKAN'
    );

    return [
      ...todayActive.map((item) => ({ item, dayTag: 'HARI_INI' as const })),
      ...tomorrowActive.map((item) => ({ item, dayTag: 'BESOK' as const })),
    ];
  }, [summary]);

  if (!loaded || !summary) {
    return null;
  }

  const todayCount = (summary.todayAgendas || []).filter(
    (a) => a.status !== 'DIBATALKAN'
  ).length;
  const tomorrowCount = (summary.tomorrowAgendas || []).filter(
    (a) => a.status !== 'DIBATALKAN'
  ).length;

  if (reminderEntries.length === 0) {
    return (
      <section
        aria-label="Agenda Hari Ini"
        className="rounded-2xl bg-white/92 backdrop-blur-md border border-slate-200/80 shadow-xs px-3.5 py-2 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
          <Bell className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">Agenda hari ini kosong</span>
        </div>
        {onOpenAgenda && (
          <button
            type="button"
            onClick={onOpenAgenda}
            className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap min-h-[36px] px-1"
          >
            <span>Buka</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </section>
    );
  }

  const visibleEntries = reminderEntries.slice(0, 4);
  const remainingCount = reminderEntries.length - visibleEntries.length;

  return (
    <section
      aria-label="Agenda Terdekat"
      className="rounded-2xl bg-white/95 backdrop-blur-md border border-amber-200/90 shadow-[0_6px_24px_rgba(15,35,66,0.06)] p-3 sm:p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold text-[#17325C] truncate">
              Agenda Terdekat
            </h2>
            <p className="text-[11px] font-medium text-slate-500 tabular-nums truncate">
              Hari Ini ({todayCount}) · Besok ({tomorrowCount})
            </p>
          </div>
        </div>

        {onOpenAgenda && (
          <button
            type="button"
            onClick={onOpenAgenda}
            className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 px-3 py-1.5 text-xs font-bold text-teal-800 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
          >
            <span>Semua</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {visibleEntries.map(({ item, dayTag }) => {
          const isTomorrow = dayTag === 'BESOK';
          const statusMeta = AGENDA_STATUS_META[item.status];
          const cardClassName = `w-full text-left rounded-xl border px-3 py-2.5 transition-colors space-y-1 ${
            onOpenAgenda ? 'cursor-pointer ' : ''
          }${
            isTomorrow
              ? `border-indigo-200 bg-indigo-50/45 ${onOpenAgenda ? 'hover:bg-indigo-50/80' : ''}`
              : item.status === 'BERLANGSUNG'
                ? `border-amber-300 bg-amber-50/60 ${onOpenAgenda ? 'hover:bg-amber-50' : ''}`
                : `border-slate-200 bg-slate-50/70 ${onOpenAgenda ? 'hover:bg-slate-100/70' : ''}`
          }`;
          const cardBody = (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
                      isTomorrow
                        ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                        : 'bg-[#17325C] text-white border-[#17325C]'
                    }`}
                  >
                    {isTomorrow ? 'Besok' : 'Hari Ini'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 tabular-nums truncate">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    {formatAgendaTimeRange(item.startTime, item.endTime)}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${statusMeta.chipClass}`}
                >
                  {statusMeta.shortLabel}
                </span>
              </div>

              <p className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-1">
                {item.title}
              </p>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                  {formatAgendaDateShort(item.date)}
                </span>
                {item.location && (
                  <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    {item.location}
                  </span>
                )}
                {item.picName && (
                  <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                    <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    {item.picName}
                  </span>
                )}
              </div>
            </>
          );
          return onOpenAgenda ? (
            <button
              key={`${dayTag}-${item.id}`}
              type="button"
              onClick={onOpenAgenda}
              className={cardClassName}
            >
              {cardBody}
            </button>
          ) : (
            <div key={`${dayTag}-${item.id}`} className={cardClassName}>
              {cardBody}
            </div>
          );
        })}
      </div>

      {remainingCount > 0 && (
        <div className="text-[11px] font-semibold text-amber-900 text-right">
          +{remainingCount} agenda lainnya
        </div>
      )}
    </section>
  );
};
