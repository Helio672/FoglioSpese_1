import { and, desc, eq } from 'drizzle-orm';

import { notifyDbChanged } from '@/src/db/events';
import { accounts, balances } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import type { Balance } from '@/src/domain/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function newId(): string {
  return `bal-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function listBalances(db: AppDatabase, accountId: string): Promise<Balance[]> {
  return db
    .select()
    .from(balances)
    .where(eq(balances.accountId, accountId))
    .orderBy(desc(balances.date));
}

export async function listAllBalances(db: AppDatabase): Promise<Balance[]> {
  return db.select().from(balances).orderBy(desc(balances.date));
}

/**
 * Registra il Saldo di un Conto a una data. Se esiste già un Saldo per quella
 * data lo sostituisce (un solo Saldo per Conto e giorno).
 */
export async function saveBalance(
  db: AppDatabase,
  input: { accountId: string; date: string; amountCents: number; note?: string | null },
): Promise<void> {
  if (!DATE_RE.test(input.date)) {
    throw new Error('La data del saldo non è valida.');
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents < 0) {
    throw new Error("L'importo del saldo non può essere negativo.");
  }
  const [account] = await db.select().from(accounts).where(eq(accounts.id, input.accountId)).limit(1);
  if (!account) {
    throw new Error('Conto non trovato.');
  }
  if (account.kind === 'investment') {
    throw new Error('I conti di investimento non hanno Saldi: si valorizzano con i Movimenti.');
  }
  const note = input.note?.trim() ? input.note.trim() : null;
  await db
    .insert(balances)
    .values({
      id: newId(),
      accountId: input.accountId,
      date: input.date,
      amountCents: input.amountCents,
      note,
    })
    .onConflictDoUpdate({
      target: [balances.accountId, balances.date],
      set: { amountCents: input.amountCents, note },
    });
  notifyDbChanged();
}

export async function deleteBalance(db: AppDatabase, accountId: string, id: string): Promise<void> {
  await db.delete(balances).where(and(eq(balances.id, id), eq(balances.accountId, accountId)));
  notifyDbChanged();
}
