import { createAccount } from '@/src/data/accountRepository';
import { createInstrument, getInstrument, listInstruments, setPriceSymbol, updateInstrument } from '@/src/data/instrumentRepository';
import { listAllPrices, listPrices, saveManualPrice, saveFetchedPrices, deletePrice } from '@/src/data/priceRepository';
import {
  addTransaction,
  deleteTransaction,
  listAllTransactions,
  listTransactions,
  updateTransaction,
} from '@/src/data/transactionRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';
import { investmentValueAt } from '@/src/domain/investments';

const ISIN_A = 'IE00B4L5Y983';
const ISIN_B = 'US0378331005';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  return testDb.db;
}

describe('instrumentRepository', () => {
  it('crea uno Strumento quotato con ISIN normalizzato', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: ' MSCI World ', instrumentType: 'etf', isin: ' ie00b4l5y983 ' });
    expect(await getInstrument(db, id)).toMatchObject({ name: 'MSCI World', isin: ISIN_A, instrumentType: 'etf' });
  });

  it("richiede l'ISIN per gli strumenti quotati ma non per 'altro'", async () => {
    const db = await setup();
    await expect(createInstrument(db, { name: 'X', instrumentType: 'stock' })).rejects.toThrow('obbligatorio');
    const id = await createInstrument(db, { name: 'Quote società', instrumentType: 'other' });
    expect((await getInstrument(db, id))?.isin).toBeNull();
  });

  it('rifiuta ISIN malformati e duplicati', async () => {
    const db = await setup();
    await expect(createInstrument(db, { name: 'X', instrumentType: 'etf', isin: 'IE00B4L5Y984' })).rejects.toThrow(
      'non valido',
    );
    await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await expect(createInstrument(db, { name: 'B', instrumentType: 'etf', isin: ISIN_A })).rejects.toThrow('già');
  });

  it('più strumenti non quotati senza ISIN coesistono; il nome è obbligatorio', async () => {
    const db = await setup();
    await createInstrument(db, { name: 'A', instrumentType: 'other' });
    await createInstrument(db, { name: 'B', instrumentType: 'other' });
    await expect(createInstrument(db, { name: '  ', instrumentType: 'other' })).rejects.toThrow('nome');
    expect(await listInstruments(db)).toHaveLength(2);
  });

  it('modifica uno Strumento mantenendo il proprio ISIN', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await updateInstrument(db, id, { name: 'A2', instrumentType: 'etf', isin: ISIN_A });
    expect((await getInstrument(db, id))?.name).toBe('A2');
    const other = await createInstrument(db, { name: 'B', instrumentType: 'stock', isin: ISIN_B });
    await expect(updateInstrument(db, other, { name: 'B', instrumentType: 'stock', isin: ISIN_A })).rejects.toThrow(
      'già',
    );
  });
});

describe('priceRepository', () => {
  it('registra Quotazioni manuali e le elenca dalla più recente', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await saveManualPrice(db, { instrumentId: id, date: '2026-01-01', priceCents: 1000 });
    await saveManualPrice(db, { instrumentId: id, date: '2026-02-01', priceCents: 1100 });
    const list = await listPrices(db, id);
    expect(list.map((p) => [p.date, p.priceCents, p.source])).toEqual([
      ['2026-02-01', 1100, 'manual'],
      ['2026-01-01', 1000, 'manual'],
    ]);
  });

  it('una seconda Quotazione nello stesso giorno sostituisce la prima', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await saveManualPrice(db, { instrumentId: id, date: '2026-01-01', priceCents: 1000 });
    await saveManualPrice(db, { instrumentId: id, date: '2026-01-01', priceCents: 1234 });
    expect(await listAllPrices(db)).toHaveLength(1);
    expect((await listPrices(db, id))[0].priceCents).toBe(1234);
  });

  it('rifiuta prezzi non positivi, date non valide e Strumenti inesistenti', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await expect(saveManualPrice(db, { instrumentId: id, date: '2026-01-01', priceCents: 0 })).rejects.toThrow('prezzo');
    await expect(saveManualPrice(db, { instrumentId: id, date: '1/1/2026', priceCents: 5 })).rejects.toThrow('data');
    await expect(saveManualPrice(db, { instrumentId: 'x', date: '2026-01-01', priceCents: 5 })).rejects.toThrow(
      'non trovato',
    );
  });

  it('elimina una Quotazione', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    await saveManualPrice(db, { instrumentId: id, date: '2026-01-01', priceCents: 1000 });
    await deletePrice(db, id, '2026-01-01');
    expect(await listPrices(db, id)).toHaveLength(0);
  });
});

describe('transactionRepository', () => {
  async function withInvestment() {
    const db = await setup();
    const account = await createAccount(db, { name: 'Titoli', kind: 'investment' });
    const instrument = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    return { db, account, instrument };
  }

  it('registra acquisto, vendita e provento', async () => {
    const { db, account, instrument } = await withInvestment();
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-10',
      quantity: 10, unitPriceCents: 5000, feesCents: 150,
    });
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'sell', date: '2026-02-10',
      quantity: 4, unitPriceCents: 5500,
    });
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'income', date: '2026-03-10', amountCents: 800, note: ' dividendo ',
    });
    const list = await listTransactions(db, account);
    expect(list.map((t) => t.kind)).toEqual(['income', 'sell', 'buy']);
    expect(list[0]).toMatchObject({ amountCents: 800, quantity: null, unitPriceCents: null, note: 'dividendo' });
    expect(list[2]).toMatchObject({ quantity: 10, unitPriceCents: 5000, feesCents: 150, amountCents: null });
  });

  it('rifiuta una vendita oltre la quantità detenuta', async () => {
    const { db, account, instrument } = await withInvestment();
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-10', quantity: 3, unitPriceCents: 100,
    });
    await expect(
      addTransaction(db, {
        accountId: account, instrumentId: instrument, kind: 'sell', date: '2026-02-10', quantity: 3.5, unitPriceCents: 100,
      }),
    ).rejects.toThrow('supera');
    expect(await listAllTransactions(db)).toHaveLength(1);
  });

  it('rifiuta Conti non di investimento, valori non validi e Strumenti inesistenti', async () => {
    const { db, account, instrument } = await withInvestment();
    const cash = await createAccount(db, { name: 'Cc', kind: 'liquidity' });
    const buy = { instrumentId: instrument, kind: 'buy' as const, date: '2026-01-10', quantity: 1, unitPriceCents: 100 };
    await expect(addTransaction(db, { ...buy, accountId: cash })).rejects.toThrow('investimento');
    await expect(addTransaction(db, { ...buy, accountId: account, quantity: 0 })).rejects.toThrow('quantità');
    await expect(addTransaction(db, { ...buy, accountId: account, unitPriceCents: 0 })).rejects.toThrow('prezzo');
    await expect(addTransaction(db, { ...buy, accountId: account, feesCents: -1 })).rejects.toThrow('commissioni');
    await expect(addTransaction(db, { ...buy, accountId: account, date: 'x' })).rejects.toThrow('data');
    await expect(addTransaction(db, { ...buy, accountId: account, instrumentId: 'nope' })).rejects.toThrow('non trovato');
    await expect(
      addTransaction(db, { accountId: account, instrumentId: instrument, kind: 'income', date: '2026-01-10', amountCents: 0 }),
    ).rejects.toThrow('provento');
  });

  it('non elimina un acquisto che lascerebbe scoperta una vendita', async () => {
    const { db, account, instrument } = await withInvestment();
    const purchase = await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-10', quantity: 5, unitPriceCents: 100,
    });
    const extra = await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-11', quantity: 5, unitPriceCents: 100,
    });
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'sell', date: '2026-02-10', quantity: 8, unitPriceCents: 100,
    });
    await expect(deleteTransaction(db, account, purchase)).rejects.toThrow('vendite');
    expect(await listTransactions(db, account)).toHaveLength(3);
    // eliminando la vendita si possono poi eliminare gli acquisti
    const [sale] = (await listTransactions(db, account)).filter((t) => t.kind === 'sell');
    await deleteTransaction(db, account, sale.id);
    await deleteTransaction(db, account, purchase);
    await deleteTransaction(db, account, extra);
    expect(await listTransactions(db, account)).toHaveLength(0);
  });

  it('lo stesso Strumento in due Conti usa la stessa Quotazione', async () => {
    const { db, account, instrument } = await withInvestment();
    const second = await createAccount(db, { name: 'Altro deposito', kind: 'investment' });
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-10', quantity: 10, unitPriceCents: 100,
    });
    await addTransaction(db, {
      accountId: second, instrumentId: instrument, kind: 'buy', date: '2026-01-10', quantity: 2, unitPriceCents: 100,
    });
    await saveManualPrice(db, { instrumentId: instrument, date: '2026-02-01', priceCents: 150 });
    const all = await listAllTransactions(db);
    const prices = await listAllPrices(db);
    expect(investmentValueAt(account, all, prices, '2026-02-01').valueCents).toBe(1500);
    expect(investmentValueAt(second, all, prices, '2026-02-01').valueCents).toBe(300);
  });
});

describe('updateTransaction', () => {
  async function seed() {
    const db = await setup();
    const account = await createAccount(db, { name: 'Titoli', kind: 'investment' });
    const instrument = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: ISIN_A });
    const other = await createInstrument(db, { name: 'B', instrumentType: 'stock', isin: ISIN_B });
    const buyId = await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-10', quantity: 10, unitPriceCents: 100,
    });
    return { db, account, instrument, other, buyId };
  }

  it('modifica quantità, prezzo, commissioni, data e nota', async () => {
    const { db, account, instrument, buyId } = await seed();
    await updateTransaction(db, buyId, {
      accountId: account, instrumentId: instrument, kind: 'buy', date: '2026-01-12',
      quantity: 12, unitPriceCents: 150, feesCents: 99, note: ' corretto ',
    });
    const [t] = await listTransactions(db, account);
    expect(t).toMatchObject({
      id: buyId, date: '2026-01-12', quantity: 12, unitPriceCents: 150, feesCents: 99, note: 'corretto',
    });
  });

  it('può cambiare tipo, da acquisto a provento', async () => {
    const { db, account, instrument, buyId } = await seed();
    await updateTransaction(db, buyId, {
      accountId: account, instrumentId: instrument, kind: 'income', date: '2026-01-10', amountCents: 700,
    });
    const [t] = await listTransactions(db, account);
    expect(t).toMatchObject({ kind: 'income', quantity: null, unitPriceCents: null, amountCents: 700 });
  });

  it('rifiuta una modifica che lascia scoperta una vendita', async () => {
    const { db, account, instrument, other, buyId } = await seed();
    await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'sell', date: '2026-02-01', quantity: 8, unitPriceCents: 100,
    });
    const buy = { accountId: account, kind: 'buy' as const, date: '2026-01-10', quantity: 10, unitPriceCents: 100 };
    await expect(updateTransaction(db, buyId, { ...buy, instrumentId: instrument, quantity: 5 })).rejects.toThrow('vendite');
    await expect(updateTransaction(db, buyId, { ...buy, instrumentId: other })).rejects.toThrow('vendite');
    await expect(updateTransaction(db, buyId, { ...buy, instrumentId: instrument, date: '2026-03-01' })).rejects.toThrow('vendite');
    expect((await listTransactions(db, account)).find((t) => t.id === buyId)?.quantity).toBe(10);
    await updateTransaction(db, buyId, { ...buy, instrumentId: instrument, quantity: 8 });
  });

  it('una vendita si può modificare entro la quantità detenuta, non oltre', async () => {
    const { db, account, instrument } = await seed();
    const sellId = await addTransaction(db, {
      accountId: account, instrumentId: instrument, kind: 'sell', date: '2026-02-01', quantity: 4, unitPriceCents: 100,
    });
    const sale = { accountId: account, instrumentId: instrument, kind: 'sell' as const, date: '2026-02-01', unitPriceCents: 100 };
    await updateTransaction(db, sellId, { ...sale, quantity: 10 });
    await expect(updateTransaction(db, sellId, { ...sale, quantity: 10.5 })).rejects.toThrow('vendite');
  });

  it('segnala un Movimento inesistente', async () => {
    const { db, account, instrument } = await seed();
    await expect(
      updateTransaction(db, 'nope', {
        accountId: account, instrumentId: instrument, kind: 'income', date: '2026-01-10', amountCents: 1,
      }),
    ).rejects.toThrow('non trovato');
  });
});

describe('Quotazioni automatiche', () => {
  it('non sovrascrive una manuale, aggiorna una automatica', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'MSCI World', instrumentType: 'etf', isin: ISIN_A });
    await saveManualPrice(db, { instrumentId: id, date: '2025-12-10', priceCents: 1000 });
    await saveFetchedPrices(db, id, [
      { date: '2025-12-10', priceCents: 2000 },
      { date: '2025-12-11', priceCents: 3000 },
    ]);
    await saveFetchedPrices(db, id, [{ date: '2025-12-11', priceCents: 3100 }]);
    const rows = await listPrices(db, id);
    expect(rows.map((r) => [r.date, r.priceCents, r.source])).toEqual([
      ['2025-12-11', 3100, 'yahoo'],
      ['2025-12-10', 1000, 'manual'],
    ]);
  });

  it('salva e cancella il Simbolo', async () => {
    const db = await setup();
    const id = await createInstrument(db, { name: 'MSCI World', instrumentType: 'etf', isin: ISIN_A });
    await setPriceSymbol(db, id, ' swda.mi ');
    expect((await getInstrument(db, id))?.priceSymbol).toBe('SWDA.MI');
    await setPriceSymbol(db, id, '  ');
    expect((await getInstrument(db, id))?.priceSymbol).toBeNull();
  });
});
