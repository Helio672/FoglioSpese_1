import { asc, eq } from 'drizzle-orm';

import { notifyDbChanged } from '@/src/db/events';
import { instruments } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import { isinRequired, isValidIsin, normalizeIsin } from '@/src/domain/investments';
import type { Instrument, InstrumentType } from '@/src/domain/types';

export type InstrumentInput = {
  name: string;
  instrumentType: InstrumentType;
  isin?: string | null;
};

function newId(): string {
  return `ins-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function listInstruments(db: AppDatabase): Promise<Instrument[]> {
  return db.select().from(instruments).orderBy(asc(instruments.name));
}

export async function getInstrument(db: AppDatabase, id: string): Promise<Instrument | null> {
  const [row] = await db.select().from(instruments).where(eq(instruments.id, id)).limit(1);
  return row ?? null;
}

async function validate(
  db: AppDatabase,
  input: InstrumentInput,
  selfId?: string,
): Promise<{ name: string; isin: string | null }> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Il nome dello strumento è obbligatorio.');
  }
  const rawIsin = input.isin?.trim() ?? '';
  if (!rawIsin) {
    if (isinRequired(input.instrumentType)) {
      throw new Error("L'ISIN è obbligatorio per gli strumenti quotati.");
    }
    return { name, isin: null };
  }
  if (!isValidIsin(rawIsin)) {
    throw new Error('ISIN non valido: servono 12 caratteri con la cifra di controllo corretta.');
  }
  const isin = normalizeIsin(rawIsin);
  const [duplicate] = await db.select().from(instruments).where(eq(instruments.isin, isin)).limit(1);
  if (duplicate && duplicate.id !== selfId) {
    throw new Error(`Esiste già uno strumento con questo ISIN: ${duplicate.name}.`);
  }
  return { name, isin };
}

export async function createInstrument(db: AppDatabase, input: InstrumentInput): Promise<string> {
  const { name, isin } = await validate(db, input);
  const id = newId();
  await db.insert(instruments).values({
    id,
    name,
    isin,
    instrumentType: input.instrumentType,
    createdAt: new Date().toISOString(),
  });
  notifyDbChanged();
  return id;
}

export async function updateInstrument(
  db: AppDatabase,
  id: string,
  input: InstrumentInput,
): Promise<void> {
  const { name, isin } = await validate(db, input, id);
  await db
    .update(instruments)
    .set({ name, isin, instrumentType: input.instrumentType })
    .where(eq(instruments.id, id));
  notifyDbChanged();
}

/** Salva (o cancella, se vuoto) il Simbolo con cui la Fonte prezzi riconosce lo Strumento. */
export async function setPriceSymbol(db: AppDatabase, id: string, symbol: string | null): Promise<void> {
  const value = symbol?.trim().toUpperCase() || null;
  await db.update(instruments).set({ priceSymbol: value }).where(eq(instruments.id, id));
  notifyDbChanged();
}
