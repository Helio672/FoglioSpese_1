import { netWorthAt } from '@/src/domain/balances';
import {
  checkSale,
  computeHoldings,
  heldQuantity,
  investmentValueAt,
  isHistoryConsistent,
  isValidIsin,
  latestPriceAt,
  normalizeIsin,
} from '@/src/domain/investments';
import type { Account, Price, Transaction } from '@/src/domain/types';

let counter = 0;
function tx(partial: Partial<Transaction> & Pick<Transaction, 'kind' | 'date'>): Transaction {
  counter += 1;
  return {
    id: `t${counter}`,
    accountId: 'inv',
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
const buy = (date: string, quantity: number, unitPriceCents: number, feesCents = 0, rest = {}) =>
  tx({ kind: 'buy', date, quantity, unitPriceCents, feesCents, ...rest });
const sell = (date: string, quantity: number, unitPriceCents: number, rest = {}) =>
  tx({ kind: 'sell', date, quantity, unitPriceCents, ...rest });
const price = (instrumentId: string, date: string, priceCents: number): Price => ({
  instrumentId,
  date,
  priceCents,
  source: 'manual',
});

describe('isValidIsin', () => {
  it('accetta ISIN reali con cifra di controllo corretta', () => {
    expect(isValidIsin('IE00B4L5Y983')).toBe(true);
    expect(isValidIsin('US0378331005')).toBe(true);
    expect(isValidIsin('ie00b4l5y983')).toBe(true);
    expect(isValidIsin(' IE00 B4L5 Y983 ')).toBe(true);
  });

  it('rifiuta lunghezza, formato e cifra di controllo errati', () => {
    expect(isValidIsin('IE00B4L5Y984')).toBe(false);
    expect(isValidIsin('IE00B4L5Y98')).toBe(false);
    expect(isValidIsin('1E00B4L5Y983')).toBe(false);
    expect(isValidIsin('')).toBe(false);
  });

  it('normalizza spazi e maiuscole', () => {
    expect(normalizeIsin(' ie00 b4l5y983')).toBe('IE00B4L5Y983');
  });
});

describe('computeHoldings', () => {
  it('somma acquisti e sottrae vendite', () => {
    const list = [buy('2026-01-10', 10, 5000), buy('2026-02-10', 5, 6000), sell('2026-03-10', 4, 7000)];
    expect(computeHoldings(list, '2026-12-31')).toEqual([
      { accountId: 'inv', instrumentId: 'etf', quantity: 11, costCents: expect.any(Number) },
    ]);
  });

  it('ignora i Movimenti successivi alla data', () => {
    const list = [buy('2026-01-10', 10, 5000), buy('2026-06-10', 5, 6000)];
    expect(computeHoldings(list, '2026-03-01')[0].quantity).toBe(10);
    expect(computeHoldings(list, '2025-12-31')).toEqual([]);
  });

  it('il costo include le commissioni e segue il costo medio nelle vendite', () => {
    const list = [buy('2026-01-10', 10, 5000, 200), sell('2026-02-10', 5, 9000)];
    // costo 10 x 50,00 + 2,00 = 502,00; vendendo metà resta metà del costo
    expect(computeHoldings(list, '2026-12-31')[0].costCents).toBe(25100);
  });

  it('omette le Posizioni azzerate e tiene separati Conti e Strumenti', () => {
    const list = [
      buy('2026-01-10', 3, 100),
      sell('2026-01-11', 3, 100),
      buy('2026-01-10', 2, 100, 0, { instrumentId: 'altro' }),
      buy('2026-01-10', 1, 100, 0, { accountId: 'inv2' }),
    ];
    const holdings = computeHoldings(list, '2026-12-31');
    expect(holdings.map((h) => `${h.accountId}/${h.instrumentId}/${h.quantity}`).sort()).toEqual([
      'inv/altro/2',
      'inv2/etf/1',
    ]);
  });

  it('i Proventi non cambiano le quantità', () => {
    const list = [buy('2026-01-10', 3, 100), tx({ kind: 'income', date: '2026-02-01', amountCents: 500 })];
    expect(computeHoldings(list, '2026-12-31')[0].quantity).toBe(3);
  });

  it('gestisce quantità frazionarie senza residui da virgola mobile', () => {
    const list = [buy('2026-01-10', 0.1, 100), buy('2026-01-11', 0.2, 100), sell('2026-01-12', 0.3, 100)];
    expect(computeHoldings(list, '2026-12-31')).toEqual([]);
  });
});

describe('checkSale', () => {
  const base = { accountId: 'inv', instrumentId: 'etf' };

  it('accetta una vendita entro la quantità detenuta', () => {
    expect(checkSale([buy('2026-01-10', 10, 100)], { ...base, date: '2026-02-01', quantity: 10 }).ok).toBe(true);
  });

  it('rifiuta una vendita oltre la quantità detenuta', () => {
    const result = checkSale([buy('2026-01-10', 10, 100)], { ...base, date: '2026-02-01', quantity: 10.5 });
    expect(result.ok).toBe(false);
  });

  it('rifiuta una vendita anteriore al primo acquisto', () => {
    expect(checkSale([buy('2026-03-10', 10, 100)], { ...base, date: '2026-02-01', quantity: 1 }).ok).toBe(false);
  });

  it('rifiuta una vendita che renderebbe negativa una vendita successiva', () => {
    const existing = [buy('2026-01-10', 10, 100), sell('2026-03-01', 8, 100)];
    expect(checkSale(existing, { ...base, date: '2026-02-01', quantity: 5 }).ok).toBe(false);
  });

  it('considera solo lo stesso Conto e lo stesso Strumento', () => {
    const existing = [buy('2026-01-10', 10, 100, 0, { accountId: 'inv2' })];
    expect(checkSale(existing, { ...base, date: '2026-02-01', quantity: 1 }).ok).toBe(false);
  });

  it('in modifica esclude il Movimento stesso', () => {
    const purchase = buy('2026-01-10', 10, 100);
    const existing = [purchase, sell('2026-02-01', 10, 100)];
    const edited = existing[1];
    expect(checkSale(existing, { ...base, date: '2026-02-01', quantity: 10 }, edited.id).ok).toBe(true);
    expect(checkSale(existing, { ...base, date: '2026-02-01', quantity: 11 }, edited.id).ok).toBe(false);
  });

  it('nello stesso giorno l\'acquisto copre la vendita', () => {
    expect(checkSale([buy('2026-01-10', 2, 100)], { ...base, date: '2026-01-10', quantity: 2 }).ok).toBe(true);
  });
});

describe('heldQuantity', () => {
  it('restituisce zero se non c\'è Posizione', () => {
    expect(heldQuantity([], 'inv', 'etf', '2026-12-31')).toBe(0);
    expect(heldQuantity([buy('2026-01-10', 4, 100)], 'inv', 'etf', '2026-12-31')).toBe(4);
  });
});

describe('latestPriceAt', () => {
  const prices = [price('etf', '2026-01-01', 100), price('etf', '2026-03-01', 300), price('x', '2026-02-01', 999)];

  it('prende l\'ultima Quotazione dello Strumento con data <= quella richiesta', () => {
    expect(latestPriceAt(prices, 'etf', '2026-02-15')?.priceCents).toBe(100);
    expect(latestPriceAt(prices, 'etf', '2026-03-01')?.priceCents).toBe(300);
  });

  it('è null se non ne esiste alcuna', () => {
    expect(latestPriceAt(prices, 'etf', '2025-12-31')).toBeNull();
    expect(latestPriceAt(prices, 'nope', '2026-12-31')).toBeNull();
  });
});

describe('investmentValueAt', () => {
  it('vale quantità × ultima Quotazione', () => {
    const txs = [buy('2026-01-10', 10, 5000)];
    const prices = [price('etf', '2026-02-01', 5500), price('etf', '2026-03-01', 6000)];
    expect(investmentValueAt('inv', txs, prices, '2026-02-15')).toEqual({
      valueCents: 55000,
      unpricedInstrumentIds: [],
    });
    expect(investmentValueAt('inv', txs, prices, '2026-12-31').valueCents).toBe(60000);
  });

  it('senza Quotazione vale il costo e segnala "senza prezzo"', () => {
    const txs = [buy('2026-01-10', 10, 5000, 100)];
    expect(investmentValueAt('inv', txs, [], '2026-12-31')).toEqual({
      valueCents: 50100,
      unpricedInstrumentIds: ['etf'],
    });
  });

  it('una Quotazione successiva alla data non vale ancora', () => {
    const txs = [buy('2026-01-10', 10, 5000)];
    const result = investmentValueAt('inv', txs, [price('etf', '2026-06-01', 9000)], '2026-03-01');
    expect(result.valueCents).toBe(50000);
    expect(result.unpricedInstrumentIds).toEqual(['etf']);
  });

  it('la Quotazione di uno Strumento vale per tutti i Conti che lo detengono', () => {
    const txs = [
      buy('2026-01-10', 10, 5000),
      buy('2026-01-10', 4, 5000, 0, { accountId: 'inv2' }),
    ];
    const prices = [price('etf', '2026-02-01', 6000)];
    expect(investmentValueAt('inv', txs, prices, '2026-02-01').valueCents).toBe(60000);
    expect(investmentValueAt('inv2', txs, prices, '2026-02-01').valueCents).toBe(24000);
  });

  it('un Conto senza Movimenti vale zero', () => {
    expect(investmentValueAt('inv', [], [], '2026-02-01').valueCents).toBe(0);
  });

  it('somma più Strumenti, dopo vendite parziali', () => {
    const txs = [
      buy('2026-01-10', 10, 5000),
      sell('2026-01-20', 4, 5200),
      buy('2026-01-10', 2, 1000, 0, { instrumentId: 'bond' }),
    ];
    const prices = [price('etf', '2026-02-01', 6000), price('bond', '2026-02-01', 1100)];
    expect(investmentValueAt('inv', txs, prices, '2026-02-01').valueCents).toBe(6 * 6000 + 2 * 1100);
  });
});

describe('netWorthAt con investimenti', () => {
  function account(id: string, kind: Account['kind']): Account {
    return {
      id,
      name: id,
      kind,
      currency: 'EUR',
      sortOrder: 0,
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
  }
  const accounts = [account('cc', 'liquidity'), account('mutuo', 'liability'), account('inv', 'investment')];
  const balances = [
    { id: 'b1', accountId: 'cc', date: '2026-01-01', amountCents: 10000, note: null },
    { id: 'b2', accountId: 'mutuo', date: '2026-01-01', amountCents: 4000, note: null },
  ];

  it('include il Valore degli investimenti', () => {
    const data = { transactions: [buy('2026-01-10', 10, 500)], prices: [price('etf', '2026-02-01', 600)] };
    expect(netWorthAt(accounts, balances, '2026-02-01', data)).toBe(10000 - 4000 + 6000);
  });

  it('una nuova Quotazione aggiorna il Net worth', () => {
    const transactions = [buy('2026-01-10', 10, 500)];
    const before = netWorthAt(accounts, balances, '2026-03-01', {
      transactions,
      prices: [price('etf', '2026-02-01', 600)],
    });
    const after = netWorthAt(accounts, balances, '2026-03-01', {
      transactions,
      prices: [price('etf', '2026-02-01', 600), price('etf', '2026-03-01', 700)],
    });
    expect(after - before).toBe(10 * 100);
  });

  it('un acquisto precedente alla data non conta se è successivo', () => {
    const data = { transactions: [buy('2026-05-10', 10, 500)], prices: [] };
    expect(netWorthAt(accounts, balances, '2026-02-01', data)).toBe(6000);
  });
});

describe('isHistoryConsistent', () => {
  it('è coerente se la quantità non scende mai sotto zero', () => {
    expect(isHistoryConsistent([buy('2026-01-01', 5, 100), sell('2026-02-01', 5, 100)])).toBe(true);
    expect(isHistoryConsistent([])).toBe(true);
  });

  it('non lo è se una vendita precede gli acquisti o li supera', () => {
    expect(isHistoryConsistent([sell('2026-01-01', 1, 100), buy('2026-02-01', 5, 100)])).toBe(false);
    expect(isHistoryConsistent([buy('2026-01-01', 5, 100), sell('2026-02-01', 6, 100)])).toBe(false);
  });

  it('valuta separatamente ogni Conto e Strumento e ignora i Proventi', () => {
    const list = [
      buy('2026-01-01', 5, 100),
      sell('2026-02-01', 1, 100, { accountId: 'inv2' }),
      tx({ kind: 'income', date: '2026-01-01', amountCents: 5 }),
    ];
    expect(isHistoryConsistent(list)).toBe(false);
  });
});
