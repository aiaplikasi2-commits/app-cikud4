import React, { useEffect, useState } from 'react';
import { BellRing, CheckCheck, ChevronRight, ShieldCheck } from 'lucide-react';
import {
  OFFICIAL_INFO_CATEGORY_LABEL,
  OFFICIAL_INFO_STATUS_META,
  type OfficialInfoHomeSummary,
} from '../types/officialEduInfo';
import {
  fetchOfficialEduInfoSummary,
  markAllOfficialEduInfoRead,
} from '../lib/officialEduInfoApi';
import { subscribeAppDataUpdated } from '../lib/liveSync';

interface OfficialInfoAlertBannerProps {
  onOpenOfficialInfo?: () => void;
  refreshSignal?: number | string;
}

const NOTIFIED_ITEM_STORAGE_KEY = 'school_official_edu_notified_id';

export const OfficialInfoAlertBanner: React.FC<OfficialInfoAlertBannerProps> = ({
  onOpenOfficialInfo,
  refreshSignal,
}) => {
  const [summary, setSummary] = useState<OfficialInfoHomeSummary | null>(null);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSummary = () => {
      fetchOfficialEduInfoSummary()
        .then((res) => {
          if (!active) return;
          setSummary(res);
          if (
            res.browserNotifyEnabled &&
            res.unreadNewCount > 0 &&
            res.latestItems.length > 0 &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            const topItem = res.latestItems[0];
            try {
              const lastNotified = window.localStorage.getItem(
                NOTIFIED_ITEM_STORAGE_KEY
              );
              if (lastNotified !== topItem.id) {
                window.localStorage.setItem(
                  NOTIFIED_ITEM_STORAGE_KEY,
                  topItem.id
                );
                new Notification('Info Pendidikan Resmi Baru', {
                  body: `${topItem.title} (${topItem.agency})`,
                });
              }
            } catch {
              // Ignore browser notification quota or storage restrictions
            }
          }
        })
        .catch(() => {
          // Non-blocking on home screen
        });
    };

    loadSummary();
    const unsubscribe = subscribeAppDataUpdated(loadSummary, {
      intervalMs: 45_000,
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshSignal]);

  if (!summary || summary.unreadNewCount <= 0) {
    return null;
  }

  const handleMarkRead = async () => {
    setMarking(true);
    try {
      await markAllOfficialEduInfoRead();
      setSummary((prev) => (prev ? { ...prev, unreadNewCount: 0 } : prev));
    } catch {
      // Ignore error and keep banner visible
    } finally {
      setMarking(false);
    }
  };

  const previewItems = summary.latestItems.slice(0, 2);

  return (
    <section
      aria-label="Informasi Pendidikan Resmi Terbaru"
      className="rounded-2xl bg-white/95 backdrop-blur-md border border-emerald-200/90 shadow-[0_6px_24px_rgba(15,35,66,0.06)] p-3 sm:p-4 space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold text-[#17325C] truncate">
              {summary.unreadNewCount} Informasi Pendidikan Resmi Baru / Diperbarui
            </h2>
            <p className="text-[11px] font-medium text-slate-500 truncate flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>Sumber resmi pemerintah (.go.id &amp; BAN-PDM)</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={marking}
            onClick={() => void handleMarkRead()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer min-h-[36px]"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Tandai Dibaca</span>
          </button>

          {onOpenOfficialInfo && (
            <button
              type="button"
              onClick={onOpenOfficialInfo}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap min-h-[36px]"
            >
              <span>Lihat Info Resmi</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {previewItems.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {previewItems.map((it) => {
            const st = OFFICIAL_INFO_STATUS_META[it.status];
            return (
              <div
                key={it.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2 space-y-0.5"
              >
                <div className="text-[10px] font-bold flex items-center gap-1.5 truncate">
                  <span className="text-[#1D63D8]">
                    {OFFICIAL_INFO_CATEGORY_LABEL[it.category]}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className={st?.toneClass || 'text-emerald-700'}>
                    {st?.label || it.status}
                  </span>
                </div>
                <p className="text-xs font-extrabold text-slate-900 line-clamp-1">
                  {it.title}
                </p>
                <p className="text-[11px] text-slate-500 truncate tabular-nums">
                  {it.agency}
                  {it.publishedDate ? ` · ${it.publishedDate}` : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
