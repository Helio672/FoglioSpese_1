import { createCategory, createSubcategory } from '@/src/data/categoryRepository';
import {
  importExpenses,
  listCategoriesWithSubs,
  listExpensesForDuplicateCheck,
} from '@/src/data/importRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';
import { buildImportPlan } from '@/src/domain/csvImport';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  return testDb.db;
}

const mapping = { note: 0, category: 1, amount: 2, date: 3 };
const csvRows = [
  ['Pizza', 'Alimentari', '10,00', '11/12/26'],
  ['Cinema', 'Svago', '8,50', '12/12/26'],
];

async function plan(db: Awaited<ReturnType<typeof setup>>) {
  return buildImportPlan(
    csvRows,
    mapping,
    await listCategoriesWithSubs(db),
    await listExpensesForDuplicateCheck(db),
  );
}

describe('importExpenses', () => {
  it('crea categorie e sottocategoria "Altro" mancanti e salva le spese', async () => {
    const db = await setup();
    const catId = await createCategory(db, 'Alimentari');
    await createSubcategory(db, catId, 'altro');

    const saved = await importExpenses(db, (await plan(db)).rows);
    expect(saved).toBe(2);

    const cats = await listCategoriesWithSubs(db);
    expect(cats.map((c) => c.name)).toContain('Svago');
    const alimentari = cats.find((c) => c.name === 'Alimentari');
    expect(alimentari?.subcategories).toHaveLength(1); // riusa "altro"
    expect(cats.find((c) => c.name === 'Svago')?.subcategories.map((s) => s.name)).toEqual(['Altro']);

    const stored = await listExpensesForDuplicateCheck(db);
    expect(stored.map((e) => [e.occurredAt, e.amountCents]).sort()).toEqual([
      ['2026-12-11T12:00:00', 1000],
      ['2026-12-12T12:00:00', 850],
    ]);
  });

  it('ripetere l\'import non crea doppioni', async () => {
    const db = await setup();
    await importExpenses(db, (await plan(db)).rows);
    const again = await plan(db);
    expect(again.counts).toEqual({ new: 0, duplicate: 2, error: 0 });
    expect(await importExpenses(db, again.rows)).toBe(0);
  });
});
