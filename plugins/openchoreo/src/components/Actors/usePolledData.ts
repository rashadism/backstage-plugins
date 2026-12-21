import { useCallback, useEffect, useRef, useState } from 'react';

export const REFRESH_INTERVAL_MS = 15_000;

export interface PolledData<T> {
  data?: T;
  /** The last load's error. `data` still holds the last good answer. */
  error?: Error;
  loading: boolean;
  refreshing: boolean;
  updatedAt?: Date;
  refresh: () => Promise<void>;
}

/**
 * Loads on mount, whenever `load` changes, every 15 s while the tab is visible, and on `refresh`.
 * `load` must be stable (useCallback), and `undefined` means there is nothing to load yet.
 */
export function usePolledData<T>(
  load: (() => Promise<T>) | undefined,
): PolledData<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(Boolean(load));
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const latest = useRef(0);
  const inFlight = useRef(false);
  const current = useRef(load);
  current.current = load;

  const run = useCallback(async (first: boolean) => {
    const loadNow = current.current;
    if (!loadNow) {
      return;
    }
    const id = ++latest.current;
    inFlight.current = true;
    if (first) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const result = await loadNow();
      if (id === latest.current) {
        setData(result);
        setError(undefined);
        setUpdatedAt(new Date());
      }
    } catch (e) {
      if (id === latest.current) {
        setError(e instanceof Error ? e : new Error(String(e)));
      }
    } finally {
      if (id === latest.current) {
        inFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    setData(undefined);
    setError(undefined);
    setUpdatedAt(undefined);
    // Drops the answer of a load that was for the previous `load`.
    latest.current++;
    inFlight.current = false;
    if (!load) {
      setLoading(false);
      return undefined;
    }
    run(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !inFlight.current) {
        run(false);
      }
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [load, run]);

  const refresh = useCallback(() => run(false), [run]);

  return { data, error, loading, refreshing, updatedAt, refresh };
}
