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

  const run = useCallback(
    async (first: boolean) => {
      if (!load) {
        return;
      }
      const id = ++latest.current;
      if (first) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const result = await load();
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
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [load],
  );

  useEffect(() => {
    setData(undefined);
    setError(undefined);
    setUpdatedAt(undefined);
    if (!load) {
      setLoading(false);
      return undefined;
    }
    run(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        run(false);
      }
    }, REFRESH_INTERVAL_MS);
    return () => {
      latest.current++;
      window.clearInterval(timer);
    };
  }, [load, run]);

  const refresh = useCallback(() => run(false), [run]);

  return { data, error, loading, refreshing, updatedAt, refresh };
}
