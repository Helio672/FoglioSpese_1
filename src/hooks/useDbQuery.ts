import { useCallback, useEffect, useRef, useState } from 'react';

import { subscribeDb } from '@/src/db/events';
import type { AppDatabase } from '@/src/db/types';
import { useAppDb } from '@/src/hooks/useAppDb';

export type QueryState<T> = { data: T; loading: boolean; error: string | null };

/**
 * Esegue una lettura sul database e la ripete a ogni modifica.
 * `key` identifica i parametri della lettura: cambiandolo si ricarica.
 */
export function useDbQuery<T>(
  load: (db: AppDatabase) => Promise<T>,
  initial: T,
  errorMessage: string,
  key: string | undefined = '',
): QueryState<T> {
  const db = useAppDb();
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const reload = useCallback(async () => {
    try {
      setError(null);
      setData(await loadRef.current(db));
    } catch (err) {
      setError(err instanceof Error ? err.message : errorMessage);
    } finally {
      setLoading(false);
    }
    // `key` rilancia la lettura quando cambiano i parametri.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, errorMessage, key]);

  useEffect(() => {
    void reload();
    return subscribeDb(() => {
      void reload();
    });
  }, [reload]);

  return { data, loading, error };
}
