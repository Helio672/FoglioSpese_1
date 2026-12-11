import {
  earliestDataDate,
  investmentReturn,
  netWorthSeries,
  periodChange,
  periodRange,
  seriesDates,
} from '@/src/domain/networth';
import type { Account, Balance, Price, Transaction } from '@/src/domain/types';

const account = (id: string, kind: Account['kind']): Account => ({
  id,
  name: id,
  kind,
  currency: 'EUR',
  sortOrder: 0,
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});
const bank = account('bank', 'liquidity');
const broker = account('broker', 'investment');
const mortgage = account('mortgage', 'liability');

const balance = (accountId: string, date: string, amountCents: number): Balance => ({
  id: `${accountId}-${date}`,
  accountId,
  date,
  amountCents,
  note: null,
});
const price = (date: string, priceCents: number): Price => ({
  instrumentId: 'etf',
  date,
  priceCents,
  source: 'manual',
});
let counter = 0;
function tx(partial: Partial<Transaction> & Pick<Transaction, 'kind' | 'date'>): Transaction {
  counter += 1;
  return {
    id: `t${counter}`,
    accountId: 'broker',
    instrumentId: 'etf',
    quantity: null,
    unitPriceCents: null,
    feesCents: 0,
    amountCents: null,
    note: null,
    createdAt: `2026-01-01T00:00:${String(counter).padStart(2, '0')}.000Z`,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}
const buy = (date: string, quantity: number, unitPriceCents: number, feesCents = 0) =>
  tx({ kind: 'buy', date, quantity, unitPriceCents, feesCents });
const sell = (date: string, quantity: number, unitPriceCents: number, feesCents = 0) =>
  tx({ kind: 'sell', date, quantity, unitPriceCents, feesCents });
const income = (date: string, amountCents: number) => tx({ kind: 'income', date, amountCents });

describe('periodRange', () => {
  it('calcola 1M, 3M, 6M e 1A all indietro dalla data odierna', () => {
    expect(periodRange('1M', '2026-12-11', null)).toEqual({ from: '2026-11-11', to: '2026-12-11' });
    expect(periodRange('3M', '2026-12-11', null).from).toBe('2026-09-11');
    expect(periodRange('6M', '2026-12-11', null).from).toBe('2026-06-11');
    expect(periodRange('1Y', '2026-12-11', null).from).toBe('2025-12-11');
  });

  it('non sfora a fine mese', () => {
    expect(periodRange('1M', '2026-03-31', null).from).toBe('2026-02-28');
  });

  it('YTD parte dal 1 gennaio; Tutto dal primo dato', () => {
    expect(periodRange('YTD', '2026-12-11', null).from).toBe('2026-01-01');
    expect(periodRange('ALL', '2026-12-11', '2024-05-03').from).toBe('2024-05-03');
  });

  it('Tutto senza dati è il solo giorno odierno', () => {
    expect(periodRange('ALL', '2026-12-11', null)).toEqual({ from: '2026-12-11', to: '2026-12-11' });
  });
});

describe('seriesDates', () => {
  it('un punto al giorno', () => {
    expect(seriesDates({ from: '2026-02-27', to: '2026-03-02' }, 'day')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });

  it('un punto a settimana, sempre con la data finale', () => {
    expect(seriesDates({ from: '2026-01-01', to: '2026-01-20' }, 'week')).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
      '2026-01-20',
    ]);
  });

  it('intervallo di un solo giorno', () => {
    expect(seriesDates({ from: '2026-01-01', to: '2026-01-01' }, 'week')).toEqual(['2026-01-01']);
  });
});

describe('netWorthSeries', () => {
  const none = { transactions: [], prices: [] };

  it('periodo senza dati: serie a zero e Variazione nulla', () => {
    const series = netWorthSeries({ from: '2026-01-01', to: '2026-01-03' }, 'day', [bank], [], none);
    expect(series.map((p) => p.valueCents)).toEqual([0, 0, 0]);
    expect(periodChange(series)).toEqual({ deltaCents: 0, percent: null });
  });

  it('riporta avanti l ultimo valore noto', () => {
    const series = netWorthSeries(
      { from: '2026-01-01', to: '2026-01-05' },
      'day',
      [bank, mortgage],
      [balance('bank', '2025-12-20', 100_000), balance('bank', '2026-01-03', 150_000), balance('mortgage', '2025-12-01', 20_000)],
      none,
    );
    expect(series.map((p) => p.valueCents)).toEqual([80_000, 80_000, 130_000, 130_000, 130_000]);
  });

  it('primo Movimento a metà periodo: il valore parte da zero', () => {
    const series = netWorthSeries(
      { from: '2026-01-01', to: '2026-01-15' },
      'week',
      [broker],
      [],
      { transactions: [buy('2026-01-05', 10, 1000)], prices: [] },
    );
    // 2026-01-01: nulla; 01-08: 10 quote a costo (nessuna Quotazione); 01-15: idem.
    expect(series.map((p) => p.valueCents)).toEqual([0, 10_000, 10_000]);
    expect(periodChange(series).percent).toBeNull();
  });

  it('segue le Quotazioni degli investimenti', () => {
    const series = netWorthSeries(
      { from: '2026-01-01', to: '2026-01-15' },
      'week',
      [broker],
      [],
      { transactions: [buy('2025-12-01', 10, 1000)], prices: [price('2025-12-01', 1000), price('2026-01-10', 1200)] },
    );
    expect(series.map((p) => p.valueCents)).toEqual([10_000, 10_000, 12_000]);
  });

  it('un bonifico su un Conto di liquidità muove la Variazione ma non il Rendimento', () => {
    const transactions = [buy('2025-12-01', 10, 1000)];
    const prices = [price('2025-12-01', 1000)];
    const before = investmentReturn([bank, broker], transactions, prices, '2026-01-10');
    const series = netWorthSeries(
      { from: '2026-01-01', to: '2026-01-10' },
      'day',
      [bank, broker],
      [balance('bank', '2026-01-05', 50_000)],
      { transactions, prices },
    );
    expect(periodChange(series).deltaCents).toBe(50_000);
    expect(investmentReturn([bank, broker], transactions, prices, '2026-01-10')).toEqual(before);
    expect(before.returnCents).toBe(0);
  });
});

describe('periodChange', () => {
  it('Variazione in euro e percentuale', () => {
    const change = periodChange([
      { date: 'a', valueCents: 100_000 },
      { date: 'b', valueCents: 110_000 },
      { date: 'c', valueCents: 125_000 },
    ]);
    expect(change.deltaCents).toBe(25_000);
    expect(change.percent).toBeCloseTo(25);
  });

  it('senza percentuale se il valore iniziale è 0', () => {
    expect(
      periodChange([
        { date: 'a', valueCents: 0 },
        { date: 'b', valueCents: 5_000 },
      ]),
    ).toEqual({ deltaCents: 5_000, percent: null });
  });

  it('serie vuota', () => {
    expect(periodChange([])).toEqual({ deltaCents: 0, percent: null });
  });
});

describe('investmentReturn', () => {
  it('senza Movimenti: tutto a zero e nessuna percentuale', () => {
    expect(investmentReturn([broker], [], [], '2026-01-10')).toEqual({
      contributedCents: 0,
      incomeCents: 0,
      valueCents: 0,
      returnCents: 0,
      percent: null,
    });
  });

  it('acquisto con commissioni e plusvalenza', () => {
    const result = investmentReturn(
      [broker],
      [buy('2026-01-02', 10, 1000, 100)],
      [price('2026-01-09', 1200)],
      '2026-01-10',
    );
    expect(result.contributedCents).toBe(10_100);
    expect(result.valueCents).toBe(12_000);
    expect(result.returnCents).toBe(1_900);
    expect(result.percent).toBeCloseTo((1_900 / 10_100) * 100);
  });

  it('vendita parziale: il Versato scende dell incasso', () => {
    const result = investmentReturn(
      [broker],
      [buy('2026-01-02', 10, 1000), sell('2026-01-05', 4, 1500, 50)],
      [price('2026-01-05', 1500)],
      '2026-01-10',
    );
    // Versato: 10.000 − (6.000 − 50) = 4.050; valore: 6 × 1.500 = 9.000.
    expect(result.contributedCents).toBe(4_050);
    expect(result.valueCents).toBe(9_000);
    expect(result.returnCents).toBe(4_950);
  });

  it('i Proventi entrano nel Rendimento ma non nel Versato', () => {
    const result = investmentReturn(
      [broker],
      [buy('2026-01-02', 10, 1000), income('2026-01-06', 500)],
      [price('2026-01-02', 1000)],
      '2026-01-10',
    );
    expect(result.contributedCents).toBe(10_000);
    expect(result.incomeCents).toBe(500);
    expect(result.returnCents).toBe(500);
    expect(result.percent).toBeCloseTo(5);
  });

  it('ignora i Movimenti successivi alla data', () => {
    const result = investmentReturn([broker], [buy('2026-02-01', 1, 1000)], [], '2026-01-10');
    expect(result.contributedCents).toBe(0);
  });
});

describe('earliestDataDate', () => {
  it('prende la data più antica tra Saldi, Movimenti e Quotazioni', () => {
    expect(
      earliestDataDate([balance('bank', '2026-03-01', 1)], [buy('2026-02-01', 1, 1)], [price('2026-04-01', 1)]),
    ).toBe('2026-02-01');
    expect(earliestDataDate([], [], [])).toBeNull();
  });
});
