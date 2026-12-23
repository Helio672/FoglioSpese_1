import { desc, eq } from 'drizzle-orm';

import { ensureDefaultSubcategory } from '@/src/data/importRepository';
import { notifyDbChanged } from '@/src/db/events';
import { expenses, notificationImports } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import type { ImportPrecedente } from '@/src/domain/notifiche';

export type SpesaDaNotifica = {
  amountCents: number;
  occurredAt: string;
  categoryId: string;
  /** Vuota: va nella Sottocategoria "Altro" della Categoria. */
  subcategoryId: string;
  note: string | null;
  impronte: string[];
};

/** Spese dalla più recente, per i doppioni e per suggerire la categoria. */
export async function listExpensesForNotifications(db: AppDatabase) {
  return db
    .select({
      id: expenses.id,
      occurredAt: expenses.occurredAt,
      amountCents: expenses.amountCents,
      categoryId: expenses.categoryId,
      subcategoryId: expenses.subcategoryId,
      note: expenses.note,
    })
    .from(expenses)
    .orderBy(desc(expenses.occurredAt));
}

export async function listNotificationImports(db: AppDatabase): Promise<ImportPrecedente[]> {
  return db
    .select({
      impronta: notificationImports.fingerprint,
      expenseId: notificationImports.expenseId,
    })
    .from(notificationImports);
}

let counter = 0;

/** Salva Spese e impronte delle notifiche in un'unica transazione. Il testo non viene salvato. */
export async function saveNotificationExpenses(
  db: AppDatabase,
  items: SpesaDaNotifica[],
): Promise<number> {
  if (items.length === 0) return 0;
  const stamp = new Date().toISOString();

  db.transaction((tx) => {
    for (const item of items) {
      counter += 1;
      const id = `exp-${Date.now()}-${counter}-${Math.random().toString(16).slice(2)}`;
      const subcategoryId =
        item.subcategoryId || ensureDefaultSubcategory(tx, item.categoryId);
      tx.insert(expenses)
        .values({
          id,
          amountCents: item.amountCents,
          currency: 'EUR',
          occurredAt: item.occurredAt,
          categoryId: item.categoryId,
          subcategoryId,
          note: item.note,
          createdAt: stamp,
          updatedAt: stamp,
        })
        .run();
      for (const fingerprint of item.impronte) {
        // L'utente può reimportare di proposito: l'impronta punta alla Spesa più recente.
        tx.delete(notificationImports)
          .where(eq(notificationImports.fingerprint, fingerprint))
          .run();
        tx.insert(notificationImports).values({ fingerprint, expenseId: id, createdAt: stamp }).run();
      }
    }
  });

  notifyDbChanged();
  return items.length;
}
