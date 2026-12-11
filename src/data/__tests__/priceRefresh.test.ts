import { createAccount } from '@/src/data/accountRepository';
import { createInstrument, setPriceSymbol } from '@/src/data/instrumentRepository';
import { historyStart, refreshAndRecord, refreshIfNewDay, shouldAutoRefresh } from '@/src/data/priceRefresh';
import { listPrices, saveManualPrice } from '@/src/data/priceRepository';
import { PriceSourceError, type PriceSource } from '@/src/data/priceSource/types';
import { addTransaction } from '@/src/data/transactionRepository';
import { migrate } from '@/src/db/migrate';
import { createTestDatabase } from '@/src/db/testing/testDatabase';

async function setup() {
  const testDb = createTestDatabase();
  await migrate(testDb.sqlite);
  const db = testDb.db;
  const accountId = await createAccount(db, { name: 'Titoli', kind: 'investment' });
  const a = await createInstrument(db, { name: 'A', instrumentType: 'etf', isin: 'IE00B4L5Y983' });
  const b = await createInstrument(db, { name: 'B', instrumentType: 'stock', isin: 'US0378331005' });
  await setPriceSymbol(db, a, 'AAA.MI');
  await setPriceSymbol(db, b, 'BBB.MI');
  await addTransaction(db, {
    accountId,
    instrumentId: a,
    kind: 'buy',
    date: '2025-01-10',
    quantity: 1,
    unitPriceCents: 1000,
  });
  return { db, a, b };
}

function fakeSource(overrides: Partial<PriceSource> = {}): PriceSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    searchByIsin: async () => [],
    latest: async (symbol) => {
      calls.push(`latest ${symbol}`);
      return { date: '2025-03-01', priceCents: 500 };
    },
    history: async (symbol, from) => {
      calls.push(`history ${symbol} ${from}`);
      return [
        { date: '2025-01-10', priceCents: 1000 },
        { date: '2025-03-01', priceCents: 1100 },
      ];
    },
    ...overrides,
  };
}

function memoryStore(initial: string | null = null) {
  let value = initial;
  return {
    getLastRefreshDate: () => value,
    setLastRefreshDate: (date: string) => {
      value = date;
    },
  };
}

describe('historyStart', () => {
  it('parte dal primo Movimento se mancano Quotazioni', () => {
    expect(historyStart('2025-01-10', null, null)).toBe('2025-01-10');
    expect(historyStart('2025-01-10', '2025-02-01', '2025-02-05')).toBe('2025-01-10');
  });
  it('altrimenti riparte dall’ultima Quotazione nota', () => {
    expect(historyStart('2025-01-10', '2025-01-10', '2025-02-05')).toBe('2025-02-05');
  });
  it('senza Movimenti né Quotazioni non serve lo storico', () => {
    expect(historyStart(null, null, null)).toBeNull();
  });
});

describe('shouldAutoRefresh', () => {
  it('parte solo se l’ultimo aggiornamento è di un altro giorno', () => {
    expect(shouldAutoRefresh(null, '2025-03-01')).toBe(true);
    expect(shouldAutoRefresh('2025-02-28T23:59:00', '2025-03-01')).toBe(true);
    expect(shouldAutoRefresh('2025-03-01T09:30:00', '2025-03-01')).toBe(false);
    expect(shouldAutoRefresh('2025-03-01', '2025-03-01')).toBe(false);
  });
});

describe('refreshIfNewDay', () => {
  it('scarica lo storico dal primo Movimento e il solo ultimo prezzo senza Movimenti', async () => {
    const { db, a } = await setup();
    const source = fakeSource();
    const store = memoryStore();
    const result = await refreshIfNewDay(db, source, store, '2025-03-01T09:30:00');
    expect(result).toMatchObject({ updated: 2, failed: 0 });
    expect(source.calls).toEqual(['history AAA.MI 2025-01-10', 'latest BBB.MI']);
    expect(await listPrices(db, a)).toHaveLength(2);
    expect(store.getLastRefreshDate()).toBe('2025-03-01T09:30:00');
  });

  it('lo stesso giorno non fa altre richieste', async () => {
    const { db } = await setup();
    const source = fakeSource();
    const result = await refreshIfNewDay(db, source, memoryStore('2025-03-01T09:30:00'), '2025-03-01T09:30:00');
    expect(result).toBeNull();
    expect(source.calls).toEqual([]);
  });

  it('non sovrascrive le Quotazioni manuali', async () => {
    const { db, a } = await setup();
    await saveManualPrice(db, { instrumentId: a, date: '2025-01-10', priceCents: 777 });
    await refreshIfNewDay(db, fakeSource(), memoryStore(), '2025-03-01T09:30:00');
    const manual = (await listPrices(db, a)).find((p) => p.date === '2025-01-10');
    expect(manual).toMatchObject({ priceCents: 777, source: 'manual' });
  });

  it('un errore su uno Strumento non blocca gli altri', async () => {
    const { db, b } = await setup();
    const source = fakeSource({
      history: async () => {
        throw new PriceSourceError('Rete non raggiungibile.');
      },
    });
    const store = memoryStore();
    const result = await refreshIfNewDay(db, source, store, '2025-03-01T09:30:00');
    expect(result).toMatchObject({ updated: 1, failed: 1, warnings: ['Rete non raggiungibile.'] });
    expect(await listPrices(db, b)).toHaveLength(1);
  });

  it('un 429 ferma il giro e avvisa', async () => {
    const { db } = await setup();
    const source = fakeSource({
      history: async () => {
        throw new PriceSourceError('Troppe richieste a Yahoo.', true);
      },
    });
    const result = await refreshIfNewDay(db, source, memoryStore(), '2025-03-01T09:30:00');
    expect(result).toMatchObject({ updated: 0, failed: 2, warnings: ['Troppe richieste a Yahoo.'] });
    expect(source.calls).toEqual([]);
  });

  it('senza nessun successo non registra il giorno, così si riprova', async () => {
    const { db } = await setup();
    const failing = fakeSource({
      history: async () => {
        throw new PriceSourceError('Rete non raggiungibile.');
      },
      latest: async () => {
        throw new PriceSourceError('Rete non raggiungibile.');
      },
    });
    const store = memoryStore();
    await refreshIfNewDay(db, failing, store, '2025-03-01T09:30:00');
    expect(store.getLastRefreshDate()).toBeNull();
  });
});

describe('refreshAndRecord', () => {
  it('con il pull-to-refresh aggiorna anche lo stesso giorno', async () => {
    const { db } = await setup();
    const source = fakeSource();
    await refreshAndRecord(db, source, memoryStore('2025-03-01T09:30:00'), '2025-03-01T09:30:00');
    expect(source.calls).toHaveLength(2);
  });
});
