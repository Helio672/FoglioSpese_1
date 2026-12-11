import { and, desc, eq, sql } from 'drizzle-orm';

import { notifyDbChanged } from '@/src/db/events';
import { instruments, prices } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import type { Price } from '@/src/domain/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function listPrices(db: AppDatabase, instrumentId: string): Promise<Price[]> {
  return db
    .select()
    .from(prices)
    .where(eq(prices.instrumentId, instrumentId))
    .orderBy(desc(prices.date));
}

export async function listAllPrices(db: AppDatabase): Promise<Price[]> {
  return db.select().from(prices).orderBy(desc(prices.date));
}

/**
 * Registra a mano la Quotazione di uno Strumento a una data. Se per quel giorno
 * ne esiste già una (anche automatica) la sostituisce: la manuale ha sempre la precedenza.
 */
export async function saveManualPrice(
  db: AppDatabase,
  input: { instrumentId: string; date: string; priceCents: number },
): Promise<void> {
  if (!DATE_RE.test(input.date)) {
    throw new Error('La data della quotazione non è valida.');
  }
  if (!Number.isInteger(input.priceCents) || input.priceCents <= 0) {
    throw new Error('Il prezzo deve essere maggiore di zero.');
  }
  const [instrument] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.id, input.instrumentId))
    .limit(1);
  if (!instrument) {
    throw new Error('Strumento non trovato.');
  }
  await db
    .insert(prices)
    .values({
      instrumentId: input.instrumentId,
      date: input.date,
      priceCents: input.priceCents,
      source: 'manual',
    })
    .onConflictDoUpdate({
      target: [prices.instrumentId, prices.date],
      set: { priceCents: input.priceCents, source: 'manual' },
    });
  notifyDbChanged();
}

export async function deletePrice(db: AppDatabase, instrumentId: string, date: string): Promise<void> {
  await db.delete(prices).where(and(eq(prices.instrumentId, instrumentId), eq(prices.date, date)));
  notifyDbChanged();
}

/**
 * Salva Quotazioni scaricate da una Fonte automatica. Non sovrascrive mai una
 * Quotazione manuale dello stesso giorno; aggiorna invece una automatica già presente.
 */
export async function saveFetchedPrices(
  db: AppDatabase,
  instrumentId: string,
  points: { date: string; priceCents: number }[],
): Promise<void> {
  for (const point of points) {
    if (!DATE_RE.test(point.date) || !Number.isInteger(point.priceCents) || point.priceCents <= 0) continue;
    await db
      .insert(prices)
      .values({ instrumentId, date: point.date, priceCents: point.priceCents, source: 'yahoo' })
      .onConflictDoUpdate({
        target: [prices.instrumentId, prices.date],
        set: { priceCents: point.priceCents },
        setWhere: sql`${prices.source} = 'yahoo'`,
      });
  }
  notifyDbChanged();
}
