import {
  createCategory,
  createSubcategory,
  listCategories,
  listSubcategories,
  moveCategoryUnder,
} from '@/src/data/categoryRepository';
import { createExpense, listExpenses } from '@/src/data/expenseRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  const db = testDb.db;
  const alimentari = await createCategory(db, 'Alimentari');
  const fuori = await createCategory(db, 'Cibo fuori');
  const pizza = await createSubcategory(db, fuori, 'Pizzeria');
  const bar = await createSubcategory(db, fuori, 'Bar');
  for (const [subcategoryId, amountCents] of [
    [pizza, 1200],
    [bar, 150],
  ] as const) {
    await createExpense(db, {
      amountCents,
      occurredAt: '2026-12-11T12:00:00',
      categoryId: fuori,
      subcategoryId,
      note: null,
    });
  }
  return { db, alimentari, fuori };
}

describe('moveCategoryUnder', () => {
  it('crea la sottocategoria, sposta le spese ed elimina la vecchia categoria', async () => {
    const { db, alimentari, fuori } = await setup();

    await moveCategoryUnder(db, fuori, alimentari);

    expect((await listCategories(db)).map((c) => c.name)).toEqual(['Alimentari']);
    expect((await listSubcategories(db, alimentari)).map((s) => s.name)).toEqual(['Cibo fuori']);
    expect(await listSubcategories(db, fuori)).toEqual([]);
    const moved = await listExpenses(db, { month: 'all' });
    expect(moved.map((e) => [e.categoryName, e.subcategoryName])).toEqual([
      ['Alimentari', 'Cibo fuori'],
      ['Alimentari', 'Cibo fuori'],
    ]);
    expect(moved.reduce((sum, e) => sum + e.amountCents, 0)).toBe(1350);
  });

  it('riusa una sottocategoria con lo stesso nome', async () => {
    const { db, alimentari, fuori } = await setup();
    const existing = await createSubcategory(db, alimentari, 'cibo fuori');

    await moveCategoryUnder(db, fuori, alimentari);

    expect(await listSubcategories(db, alimentari)).toHaveLength(1);
    const moved = await listExpenses(db, { month: 'all' });
    expect(moved.every((e) => e.subcategoryId === existing)).toBe(true);
  });

  it('rifiuta la stessa categoria o una inesistente senza toccare nulla', async () => {
    const { db, fuori } = await setup();

    await expect(moveCategoryUnder(db, fuori, fuori)).rejects.toThrow('diversa');
    await expect(moveCategoryUnder(db, fuori, 'manca')).rejects.toThrow('non trovata');

    expect(await listSubcategories(db, fuori)).toHaveLength(2);
    expect((await listExpenses(db, { month: 'all' })).every((e) => e.categoryId === fuori)).toBe(true);
  });
});
