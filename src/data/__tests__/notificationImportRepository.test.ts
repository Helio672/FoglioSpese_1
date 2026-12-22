import { createCategory } from '@/src/data/categoryRepository';
import {
  listExpensesForNotifications,
  listNotificationImports,
  saveNotificationExpenses,
} from '@/src/data/notificationImportRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';

it('salva Spesa e impronte, usando la Sottocategoria "Altro"', async () => {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  const categoryId = await createCategory(testDb.db, 'Svago');

  await saveNotificationExpenses(testDb.db, [
    {
      amountCents: 120,
      occurredAt: '2026-12-22T10:30:00',
      categoryId,
      subcategoryId: '',
      note: 'Bar',
      impronte: ['a', 'b'],
    },
  ]);

  const [spesa] = await listExpensesForNotifications(testDb.db);
  expect(spesa).toMatchObject({ amountCents: 120, note: 'Bar', categoryId });
  expect(testDb.all('SELECT name FROM subcategories')).toEqual([{ name: 'Altro' }]);
  expect(await listNotificationImports(testDb.db)).toEqual([
    { impronta: 'a', expenseId: spesa.id },
    { impronta: 'b', expenseId: spesa.id },
  ]);
});
