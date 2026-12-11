import { createCategory, createSubcategory } from '@/src/data/categoryRepository';
import { createExpense, deleteExpenses, listExpenses } from '@/src/data/expenseRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  return testDb.db;
}

describe('deleteExpenses', () => {
  it('elimina solo le spese indicate', async () => {
    const db = await setup();
    const cat = await createCategory(db, 'Casa');
    const sub = await createSubcategory(db, cat, 'Affitto');
    const input = (n: number) => ({
      amountCents: n * 100,
      occurredAt: '2026-01-0' + n + 'T10:00:00',
      categoryId: cat,
      subcategoryId: sub,
    });
    const a = await createExpense(db, input(1));
    const b = await createExpense(db, input(2));
    const c = await createExpense(db, input(3));

    expect(await deleteExpenses(db, [a, c, a])).toBe(2);
    const left = await listExpenses(db, { month: 'all' });
    expect(left.map((e) => e.id)).toEqual([b]);
  });

  it('non fa nulla con una lista vuota', async () => {
    const db = await setup();
    expect(await deleteExpenses(db, [])).toBe(0);
  });
});
