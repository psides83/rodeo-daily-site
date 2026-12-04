'use client';
import { useCallback, useEffect, useRef } from 'react';

export const liveRefreshTimeout = 12000;

// One request at a time; a slow response cannot overwrite a newer refresh.
export function useResultsRefresh(load: (signal: AbortSignal) => Promise<void>) {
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
    void refresh();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);
  return refresh;
}
