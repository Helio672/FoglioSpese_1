import { createAccount } from '@/src/data/accountRepository';
import { deleteBalance, listAllBalances, listBalances, saveBalance } from '@/src/data/balanceRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  return testDb.db;
}

describe('balanceRepository', () => {
  it('registra i Saldi e li elenca dal più recente', async () => {
    const db = await setup();
    const id = await createAccount(db, { name: 'Conto', kind: 'liquidity' });

    await saveBalance(db, { accountId: id, date: '2026-03-01', amountCents: 1000 });
    await saveBalance(db, { accountId: id, date: '2026-05-01', amountCents: 3000, note: '  stipendio ' });

    const list = await listBalances(db, id);
    expect(list.map(({ date, amountCents, note }) => ({ date, amountCents, note }))).toEqual([
      { date: '2026-05-01', amountCents: 3000, note: 'stipendio' },
      { date: '2026-03-01', amountCents: 1000, note: null },
    ]);
  });

  it('un secondo Saldo nello stesso giorno sostituisce il primo', async () => {
    const db = await setup();
    const id = await createAccount(db, { name: 'Conto', kind: 'liability' });

    await saveBalance(db, { accountId: id, date: '2026-05-01', amountCents: 1000 });
    await saveBalance(db, { accountId: id, date: '2026-05-01', amountCents: 0 });

    const list = await listBalances(db, id);
    expect(list).toHaveLength(1);
    expect(list[0].amountCents).toBe(0);
  });

  it('rifiuta importi negativi, date non valide e Conti di investimento', async () => {
    const db = await setup();
    const cash = await createAccount(db, { name: 'Conto', kind: 'liquidity' });
    const invest = await createAccount(db, { name: 'Titoli', kind: 'investment' });

    await expect(saveBalance(db, { accountId: cash, date: '2026-05-01', amountCents: -1 })).rejects.toThrow(
      'negativo',
    );
    await expect(saveBalance(db, { accountId: cash, date: '01/05/2026', amountCents: 1 })).rejects.toThrow(
      'data',
    );
    await expect(saveBalance(db, { accountId: invest, date: '2026-05-01', amountCents: 1 })).rejects.toThrow(
      'investimento',
    );
    await expect(saveBalance(db, { accountId: 'nope', date: '2026-05-01', amountCents: 1 })).rejects.toThrow(
      'non trovato',
    );
  });

  it('elimina un Saldo solo del Conto indicato', async () => {
    const db = await setup();
    const a = await createAccount(db, { name: 'A', kind: 'liquidity' });
    const b = await createAccount(db, { name: 'B', kind: 'liquidity' });
    await saveBalance(db, { accountId: a, date: '2026-05-01', amountCents: 100 });
    const [saved] = await listBalances(db, a);

    await deleteBalance(db, b, saved.id);
    expect(await listAllBalances(db)).toHaveLength(1);

    await deleteBalance(db, a, saved.id);
    expect(await listAllBalances(db)).toHaveLength(0);
  });
});
