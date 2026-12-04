import React, { useEffect, useRef } from 'react';

interface AutoScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  speedPxPerSec?: number;
  topPauseMs?: number;
  bottomPauseMs?: number;
  resetKey?: string | number;
  enabled?: boolean;
  onCycleComplete?: () => void;
  onOverflowChange?: (hasOverflow: boolean) => void;
}

type ScrollPhase = 'TOP_PAUSE' | 'SCROLLING' | 'BOTTOM_PAUSE';

export const AutoScrollContainer: React.FC<AutoScrollContainerProps> = ({
  children,
  className = '',
  speedPxPerSec = 18,
  topPauseMs = 3000,
  bottomPauseMs = 3500,
  resetKey,
  enabled = true,
  onCycleComplete,
  onOverflowChange,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  const onCycleCompleteRef = useRef(onCycleComplete);
  onCycleCompleteRef.current = onCycleComplete;
  const onOverflowChangeRef = useRef(onOverflowChange);
  onOverflowChangeRef.current = onOverflowChange;

  const isHoveredRef = useRef(false);
  const userPausedUntilRef = useRef(0);
  const lastOverflowRef = useRef<boolean | null>(null);

  const animStateRef = useRef<{
    phase: ScrollPhase;
    phaseStartedAt: number;
    virtualY: number;
    lastTickAt: number;
  }>({
    phase: 'TOP_PAUSE',
    phaseStartedAt: performance.now(),
    virtualY: 0,
    lastTickAt: performance.now(),
  });

  // Reset scroll position smoothly back to top whenever resetKey changes
  useEffect(() => {
    const el = scrollRef.current;
    const now = performance.now();
    animStateRef.current = {
      phase: 'TOP_PAUSE',
      phaseStartedAt: now,
      virtualY: 0,
      lastTickAt: now,
    };
    if (el) {
      el.scrollTop = 0;
    }
  }, [resetKey]);

  useEffect(() => {
    const el = scrollRef.current;
    const inner = innerRef.current;
    if (!el) return;

    const notifyOverflow = () => {
      const hasOverflow = el.scrollHeight > el.clientHeight + 4;
      if (lastOverflowRef.current !== hasOverflow) {
        lastOverflowRef.current = hasOverflow;
        onOverflowChangeRef.current?.(hasOverflow);
      }
      return hasOverflow;
    };

    notifyOverflow();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const hasOverflow = notifyOverflow();
            if (!hasOverflow) {
              const now = performance.now();
              animStateRef.current = {
                phase: 'TOP_PAUSE',
                phaseStartedAt: now,
                virtualY: 0,
                lastTickAt: now,
              };
              el.scrollTop = 0;
            }
          })
        : null;

    if (resizeObserver) {
      resizeObserver.observe(el);
      if (inner) resizeObserver.observe(inner);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!enabled || prefersReducedMotion) {
      return () => {
        resizeObserver?.disconnect();
      };
    }

    let rafId = 0;
    const step = (now: number) => {
      const state = animStateRef.current;
      const dtSec = Math.min(0.1, Math.max(0, (now - state.lastTickAt) / 1000));
      state.lastTickAt = now;

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const hasOverflow = maxScroll > 4;
      if (lastOverflowRef.current !== hasOverflow) {
        lastOverflowRef.current = hasOverflow;
        onOverflowChangeRef.current?.(hasOverflow);
      }

      if (!hasOverflow) {
        state.phase = 'TOP_PAUSE';
        state.phaseStartedAt = now;
        state.virtualY = 0;
        if (el.scrollTop !== 0) el.scrollTop = 0;
      } else if (!isHoveredRef.current && now >= userPausedUntilRef.current) {
        if (state.phase === 'TOP_PAUSE') {
          if (now - state.phaseStartedAt >= topPauseMs) {
            state.phase = 'SCROLLING';
            state.phaseStartedAt = now;
            state.virtualY = el.scrollTop;
          }
        } else if (state.phase === 'SCROLLING') {
          // Sync if user manually dragged scrollbar significantly
          if (Math.abs(el.scrollTop - state.virtualY) > 24) {
            state.virtualY = el.scrollTop;
          }
          state.virtualY += speedPxPerSec * dtSec;
          if (state.virtualY >= maxScroll) {
            state.virtualY = maxScroll;
            el.scrollTop = maxScroll;
            state.phase = 'BOTTOM_PAUSE';
            state.phaseStartedAt = now;
          } else {
            el.scrollTop = state.virtualY;
          }
        } else if (state.phase === 'BOTTOM_PAUSE') {
          if (now - state.phaseStartedAt >= bottomPauseMs) {
            state.virtualY = 0;
            el.scrollTop = 0;
            state.phase = 'TOP_PAUSE';
            state.phaseStartedAt = now;
            onCycleCompleteRef.current?.();
          }
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [enabled, speedPxPerSec, topPauseMs, bottomPauseMs]);

  const markManualInteraction = () => {
    const el = scrollRef.current;
    userPausedUntilRef.current = performance.now() + 5000;
    if (el) {
      animStateRef.current.virtualY = el.scrollTop;
    }
  };

  return (
    <div
      ref={scrollRef}
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        const el = scrollRef.current;
        if (el) animStateRef.current.virtualY = el.scrollTop;
      }}
      onWheel={markManualInteraction}
      onTouchStart={markManualInteraction}
      onTouchMove={markManualInteraction}
      className={`tv-autoscroll overflow-y-auto ${className}`}
    >
      <div ref={innerRef} className="w-full">
        {children}
      </div>
    </div>
  );
};
