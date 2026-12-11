import { asc, isNotNull } from 'drizzle-orm';

import { saveFetchedPrices } from '@/src/data/priceRepository';
import { PriceSourceError, type PriceSource } from '@/src/data/priceSource/types';
import { instruments, prices, transactions } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';

/** Dove ricordare il giorno dell'ultimo aggiornamento (non è una cache delle risposte). */
export type RefreshStore = {
  getLastRefreshDate(): string | null;
  setLastRefreshDate(date: string): void;
};

export type RefreshResult = {
  /** Strumenti aggiornati con successo. */
  updated: number;
  /** Strumenti con Simbolo che hanno dato errore (o non sono stati provati per il limite di frequenza). */
  failed: number;
  /** Avvisi da mostrare all'utente, senza duplicati. */
  warnings: string[];
};

/** L'aggiornamento automatico parte solo se l'ultimo è di un altro giorno. */
export function shouldAutoRefresh(lastRefreshDate: string | null, today: string): boolean {
  return lastRefreshDate !== today;
}

/**
 * Da quando scaricare lo storico di uno Strumento: dal primo Movimento se mancano
 * Quotazioni a partire da quella data, altrimenti dall'ultima Quotazione già nota
 * (si rinfrescano gli ultimi giorni). Senza Movimenti né Quotazioni basta l'ultima.
 */
export function historyStart(
  firstMovementDate: string | null,
  earliestPriceDate: string | null,
  latestPriceDate: string | null,
): string | null {
  if (firstMovementDate && (!earliestPriceDate || earliestPriceDate > firstMovementDate)) {
    return firstMovementDate;
  }
  return latestPriceDate ?? firstMovementDate;
}

/**
 * Aggiorna le Quotazioni di tutti gli Strumenti con un Simbolo, uno alla volta
 * (la Fonte limita già la frequenza). Un errore su uno Strumento non blocca gli altri;
 * un 429 ferma invece il giro. Le Quotazioni manuali non vengono mai toccate.
 */
export async function refreshAllPrices(db: AppDatabase, source: PriceSource): Promise<RefreshResult> {
  const withSymbol = await db
    .select()
    .from(instruments)
    .where(isNotNull(instruments.priceSymbol))
    .orderBy(asc(instruments.name));
  const allPrices = await db.select().from(prices);
  const allTransactions = await db.select().from(transactions);

  const result: RefreshResult = { updated: 0, failed: 0, warnings: [] };
  const warn = (text: string) => {
    if (!result.warnings.includes(text)) result.warnings.push(text);
  };

  for (let i = 0; i < withSymbol.length; i++) {
    const instrument = withSymbol[i];
    const symbol = instrument.priceSymbol?.trim();
    if (!symbol) continue;
    const dates = (rows: { date: string }[]) => rows.map((row) => row.date).sort();
    const movement = dates(allTransactions.filter((row) => row.instrumentId === instrument.id));
    const known = dates(allPrices.filter((row) => row.instrumentId === instrument.id));
    const from = historyStart(movement[0] ?? null, known[0] ?? null, known[known.length - 1] ?? null);
    try {
      const points = from ? await source.history(symbol, from) : [await source.latest(symbol)];
      await saveFetchedPrices(db, instrument.id, points);
      result.updated += 1;
    } catch (err) {
      result.failed += 1;
      if (err instanceof PriceSourceError) {
        warn(err.message);
        if (err.rateLimited) {
          result.failed += withSymbol.length - i - 1;
          break;
        }
      } else {
        warn(`Aggiornamento di ${instrument.name} non riuscito.`);
      }
    }
  }
  return result;
}

/**
 * Aggiornamento all'apertura della tab: salta se già fatto oggi.
 * Il giorno si registra solo se almeno uno Strumento è stato aggiornato,
 * così senza rete si riprova alla prossima apertura.
 */
export async function refreshIfNewDay(
  db: AppDatabase,
  source: PriceSource,
  store: RefreshStore,
  today: string,
): Promise<RefreshResult | null> {
  if (!shouldAutoRefresh(store.getLastRefreshDate(), today)) return null;
  return refreshAndRecord(db, source, store, today);
}

/** Aggiornamento forzato (pull-to-refresh). */
export async function refreshAndRecord(
  db: AppDatabase,
  source: PriceSource,
  store: RefreshStore,
  today: string,
): Promise<RefreshResult> {
  const result = await refreshAllPrices(db, source);
  if (result.updated > 0) store.setLastRefreshDate(today);
  return result;
}

