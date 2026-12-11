import { useCallback, useEffect, useState } from 'react';

import { listAllBalances, listBalances } from '@/src/data/balanceRepository';
import { subscribeDb } from '@/src/db/events';
import type { Balance } from '@/src/domain/types';
import { useAppDb } from '@/src/hooks/useAppDb';

type BalancesState = { items: Balance[]; loading: boolean; error: string | null };

/** Saldi di un Conto, dal più recente. Si aggiorna a ogni modifica del database. */
export function useSaldiConto(accountId: string | undefined): BalancesState {
  const db = useAppDb();
  const [items, setItems] = useState<Balance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setItems(accountId ? await listBalances(db, accountId) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile caricare i saldi.');
    } finally {
      setLoading(false);
    }
  }, [db, accountId]);

  useEffect(() => {
    void reload();
    return subscribeDb(() => {
      void reload();
    });
  }, [reload]);

  return { items, loading, error };
}

/** Saldi di tutti i Conti, per il Net worth. */
export function useTuttiISaldi(): BalancesState {
  const db = useAppDb();
  const [items, setItems] = useState<Balance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setItems(await listAllBalances(db));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile caricare i saldi.');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void reload();
    return subscribeDb(() => {
      void reload();
    });
  }, [reload]);

  return { items, loading, error };
}
