const CHANNEL_NAME = 'school_app_live_sync';
const STORAGE_SYNC_KEY = 'school_app_last_sync';
const EVENT_NAME = 'school-app:data-updated';

export interface LiveSyncDetail {
  topic: string;
  at: number;
}

export function notifyAppDataUpdated(topic = 'general'): void {
  if (typeof window === 'undefined') return;
  const detail: LiveSyncDetail = {
    topic,
    at: Date.now(),
  };

  try {
    window.dispatchEvent(new CustomEvent<LiveSyncDetail>(EVENT_NAME, { detail }));
  } catch {
    // Ignore custom event errors in restricted environments
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(detail);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }

  try {
    window.localStorage.setItem(STORAGE_SYNC_KEY, String(detail.at));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export interface LiveSyncOptions {
  intervalMs?: number;
  refreshOnFocus?: boolean;
  refreshOnVisible?: boolean;
  refreshOnOnline?: boolean;
}

export function subscribeAppDataUpdated(
  onUpdate: (reason: string) => void,
  options: LiveSyncOptions = {}
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const {
    intervalMs = 0,
    refreshOnFocus = true,
    refreshOnVisible = true,
    refreshOnOnline = true,
  } = options;

  let lastTriggerAt = 0;
  const trigger = (reason: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastTriggerAt < 400) return;
    lastTriggerAt = now;
    onUpdate(reason);
  };

  const handleCustomEvent = (e: Event) => {
    const custom = e as CustomEvent<LiveSyncDetail>;
    trigger(custom.detail?.topic || 'event', true);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_SYNC_KEY) {
      trigger('storage', true);
    }
  };

  const handleFocus = () => {
    if (refreshOnFocus) trigger('focus');
  };

  const handleOnline = () => {
    if (refreshOnOnline) trigger('online', true);
  };

  const handleVisibility = () => {
    if (refreshOnVisible && document.visibilityState === 'visible') {
      trigger('visible');
    }
  };

  window.addEventListener(EVENT_NAME, handleCustomEvent);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibility);

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = () => {
        trigger('broadcast', true);
      };
    }
  } catch {
    channel = null;
  }

  let timer: number | null = null;
  if (intervalMs > 0) {
    timer = window.setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      trigger('interval', true);
    }, intervalMs);
  }

  return () => {
    window.removeEventListener(EVENT_NAME, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    }
    if (timer !== null) {
      window.clearInterval(timer);
    }
  };
}
