import { createCategory, createSubcategory } from '@/src/data/categoryRepository';
import {
  createExpense,
  deleteExpenses,
  listExpenseMonths,
  listExpenses,
  sumExpenses,
} from '@/src/data/expenseRepository';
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

describe('filtro per mese specifico', () => {
  it('filtra per mese/anno e elenca i mesi con spese', async () => {
    const db = await setup();
    const cat = await createCategory(db, 'Casa');
    const sub = await createSubcategory(db, cat, 'Affitto');
    const add = (occurredAt: string, amountCents: number) =>
      createExpense(db, { amountCents, occurredAt, categoryId: cat, subcategoryId: sub });
    await add('2025-12-31T23:30:00', 100);
    await add('2026-01-01T00:00:00', 200);
    await add('2026-01-15T10:00:00', 300);
    await add('2026-02-01T00:00:00', 400);

    expect((await listExpenses(db, { month: '2026-01' })).map((e) => e.amountCents).sort()).toEqual([
      200, 300,
    ]);
    expect(await sumExpenses(db, { month: '2025-12' })).toBe(100);
    expect(await listExpenseMonths(db)).toEqual(['2026-02', '2026-01', '2025-12']);
  });
});
