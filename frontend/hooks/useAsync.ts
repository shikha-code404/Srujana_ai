"use client";

import { useCallback, useEffect, useState } from "react";

type State<T> = { key: string; data?: T; error?: string };

/**
 * Loads data for `key`. `reload` refreshes in the background and keeps showing the
 * current data, so live updates do not flash a loading state. A null key loads nothing.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ key: "" });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (key === null) return;
    let stale = false;
    load().then(
      (data) => !stale && setState({ key, data }),
      (error: Error) =>
        !stale &&
        setState((old) => ({
          key,
          data: old.key === key ? old.data : undefined,
          error: error.message,
        })),
    );
    return () => {
      stale = true;
    };
    // `load` is recreated on every render; `key` says when its inputs changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: key !== null && !current,
    reload,
  };
}
