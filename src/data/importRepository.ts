import { asc, eq } from 'drizzle-orm';

import { notifyDbChanged } from '@/src/db/events';
import { categories, expenses, subcategories } from '@/src/db/schema';
import type { AppDatabase } from '@/src/db/types';
import {
  DEFAULT_SUBCATEGORY_NAME,
  IMPORT_TIME,
  type ExistingCategory,
  type ExistingExpense,
  type ImportRow,
} from '@/src/domain/csvImport';

/** Categorie con le loro Sottocategorie, per riconoscere i nomi del foglio. */
export async function listCategoriesWithSubs(db: AppDatabase): Promise<ExistingCategory[]> {
  const [cats, subs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select().from(subcategories),
  ]);
  return cats.map((category) => ({
    id: category.id,
    name: category.name,
    subcategories: subs
      .filter((sub) => sub.categoryId === category.id)
      .map((sub) => ({ id: sub.id, name: sub.name })),
  }));
}

export async function listExpensesForDuplicateCheck(db: AppDatabase): Promise<ExistingExpense[]> {
  return db
    .select({
      occurredAt: expenses.occurredAt,
      amountCents: expenses.amountCents,
      categoryId: expenses.categoryId,
      note: expenses.note,
    })
    .from(expenses);
}

let counter = 0;
function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}-${Math.random().toString(16).slice(2)}`;
}

type Transaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

/** Id della Sottocategoria "Altro" della Categoria, creata se manca. */
export function ensureDefaultSubcategory(tx: Transaction, categoryId: string): string {
  const subs = tx.select().from(subcategories).where(eq(subcategories.categoryId, categoryId)).all();
  const found = subs.find(
    (sub) => sub.name.trim().toLowerCase() === DEFAULT_SUBCATEGORY_NAME.toLowerCase(),
  );
  if (found) {
    return found.id;
  }
  const id = newId('sub');
  tx.insert(subcategories)
    .values({ id, categoryId, name: DEFAULT_SUBCATEGORY_NAME, sortOrder: subs.length })
    .run();
  return id;
}

/**
 * Salva le righe in un'unica transazione: o entrano tutte o nessuna.
 * Le categorie mancanti vengono create, e ogni Spesa va nella Sottocategoria
 * "Altro" della sua Categoria (creata se manca), perché il foglio non ha sottocategorie.
 */
export async function importExpenses(db: AppDatabase, rows: ImportRow[]): Promise<number> {
  const toSave = rows.filter((row) => row.status === 'new');
  if (toSave.length === 0) {
    return 0;
  }
  const stamp = new Date().toISOString();

  db.transaction((tx) => {
    const cats = tx.select().from(categories).orderBy(asc(categories.sortOrder)).all();
    const byName = new Map(cats.map((c) => [c.name.trim().toLowerCase(), c.id]));
    const defaultSub = new Map<string, string>();
    let nextOrder = cats.length;

    for (const row of toSave) {
      const name = (row.categoryName ?? '').trim();
      const nameKey = name.toLowerCase();
      let categoryId = byName.get(nameKey);
      if (!categoryId) {
        categoryId = newId('cat');
        tx.insert(categories)
          .values({ id: categoryId, name, sortOrder: nextOrder++, createdAt: stamp })
          .run();
        byName.set(nameKey, categoryId);
      }

      let subId = defaultSub.get(categoryId);
      if (!subId) {
        subId = ensureDefaultSubcategory(tx, categoryId);
        defaultSub.set(categoryId, subId);
      }

      tx.insert(expenses)
        .values({
          id: newId('exp'),
          amountCents: row.amountCents as number,
          currency: 'EUR',
          occurredAt: `${row.date}T${IMPORT_TIME}`,
          categoryId,
          subcategoryId: subId,
          note: row.note ?? null,
          createdAt: stamp,
          updatedAt: stamp,
        })
        .run();
    }
  });

  notifyDbChanged();
  return toSave.length;
}
