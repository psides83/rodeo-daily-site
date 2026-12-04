'use client';
import { useCallback, useEffect, useRef } from 'react';

export const liveRefreshInterval = 10000;
export const liveRefreshTimeout = 12000;

// One request at a time; a slow response cannot overwrite a newer refresh.
export function useLiveRefresh(load: (signal: AbortSignal) => Promise<void>) {
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort('timeout'), liveRefreshTimeout);
    try { await load(controller.signal); }
    finally {
      clearTimeout(timeout);
      if (active.current === controller) active.current = null;
    }
  }, [load]);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void refresh();
    };
    check();
    const timer = setInterval(check, liveRefreshInterval);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);
  return refresh;
}
