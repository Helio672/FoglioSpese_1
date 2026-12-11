import { and, desc, eq } from 'drizzle-orm';

import { notifyDbChanged } from '@/src/db/events';
import { accounts, instruments, transactions } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import { checkSale } from '@/src/domain/investments';
import type { Transaction, TransactionKind } from '@/src/domain/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type TransactionInput = {
  accountId: string;
  instrumentId: string;
  kind: TransactionKind;
  date: string;
  /** Solo acquisto e vendita. */
  quantity?: number;
  unitPriceCents?: number;
  feesCents?: number;
  /** Solo provento. */
  amountCents?: number;
  note?: string | null;
};

function newId(): string {
  return `trx-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function listTransactions(db: AppDatabase, accountId: string): Promise<Transaction[]> {
  return db
    .select()
    .from(transactions)
    .where(eq(transactions.accountId, accountId))
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
}

export async function listAllTransactions(db: AppDatabase): Promise<Transaction[]> {
  return db.select().from(transactions).orderBy(desc(transactions.date), desc(transactions.createdAt));
}

export async function addTransaction(db: AppDatabase, input: TransactionInput): Promise<string> {
  if (!DATE_RE.test(input.date)) {
    throw new Error('La data del movimento non è valida.');
  }
  const [account] = await db.select().from(accounts).where(eq(accounts.id, input.accountId)).limit(1);
  if (!account) {
    throw new Error('Conto non trovato.');
  }
  if (account.kind !== 'investment') {
    throw new Error('I movimenti si registrano solo sui conti di investimento.');
  }
  const [instrument] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.id, input.instrumentId))
    .limit(1);
  if (!instrument) {
    throw new Error('Strumento non trovato.');
  }

  const note = input.note?.trim() ? input.note.trim() : null;
  const base = {
    id: newId(),
    accountId: input.accountId,
    instrumentId: input.instrumentId,
    kind: input.kind,
    date: input.date,
    note,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (input.kind === 'income') {
    if (!Number.isInteger(input.amountCents) || (input.amountCents ?? 0) <= 0) {
      throw new Error("L'importo del provento deve essere maggiore di zero.");
    }
    await db.insert(transactions).values({
      ...base,
      quantity: null,
      unitPriceCents: null,
      feesCents: 0,
      amountCents: input.amountCents,
    });
    notifyDbChanged();
    return base.id;
  }

  const quantity = input.quantity;
  if (quantity == null || !Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('La quantità deve essere maggiore di zero.');
  }
  if (!Number.isInteger(input.unitPriceCents) || (input.unitPriceCents ?? 0) <= 0) {
    throw new Error('Il prezzo unitario deve essere maggiore di zero.');
  }
  const feesCents = input.feesCents ?? 0;
  if (!Number.isInteger(feesCents) || feesCents < 0) {
    throw new Error('Le commissioni non possono essere negative.');
  }
  if (input.kind === 'sell') {
    const existing = await listTransactions(db, input.accountId);
    const check = checkSale(existing, {
      accountId: input.accountId,
      instrumentId: input.instrumentId,
      date: input.date,
      quantity,
    });
    if (!check.ok) {
      throw new Error(check.message);
    }
  }
  await db.insert(transactions).values({
    ...base,
    quantity,
    unitPriceCents: input.unitPriceCents,
    feesCents,
    amountCents: null,
  });
  notifyDbChanged();
  return base.id;
}

/**
 * Elimina un Movimento. Un acquisto non si elimina se le vendite successive
 * resterebbero scoperte: la storia deve restare coerente.
 */
export async function deleteTransaction(db: AppDatabase, accountId: string, id: string): Promise<void> {
  const existing = await listTransactions(db, accountId);
  const target = existing.find((t) => t.id === id);
  if (!target) {
    return;
  }
  if (target.kind === 'buy') {
    const remaining = existing.filter((t) => t.id !== id && t.instrumentId === target.instrumentId);
    const sells = remaining.filter((t) => t.kind === 'sell');
    for (const sale of sells) {
      const check = checkSale(
        remaining.filter((t) => t.id !== sale.id),
        { accountId, instrumentId: sale.instrumentId, date: sale.date, quantity: sale.quantity ?? 0 },
      );
      if (!check.ok) {
        throw new Error(
          "Non puoi eliminare questo acquisto: le vendite successive supererebbero la quantità detenuta.",
        );
      }
    }
  }
  await db.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.accountId, accountId)));
  notifyDbChanged();
}
