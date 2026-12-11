import { accountValueAt, netWorthAt } from '@/src/domain/balances';
import type { Account, Balance } from '@/src/domain/types';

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

function balance(accountId: string, date: string, amountCents: number): Balance {
  return { id: `${accountId}-${date}`, accountId, date, amountCents, note: null };
}

describe('accountValueAt', () => {
  it('senza Saldi il Valore non è noto', () => {
    expect(accountValueAt([], '2026-06-01')).toBeNull();
  });

  it('ignora i Saldi futuri', () => {
    const balances = [balance('a', '2026-07-01', 5000)];
    expect(accountValueAt(balances, '2026-06-01')).toBeNull();
  });

  it('con più Saldi vale il più recente con data <= quella richiesta', () => {
    const balances = [
      balance('a', '2026-03-01', 1000),
      balance('a', '2026-05-01', 3000),
      balance('a', '2026-09-01', 9000),
    ];
    expect(accountValueAt(balances, '2026-06-01')).toBe(3000);
    expect(accountValueAt(balances, '2026-05-01')).toBe(3000);
    expect(accountValueAt(balances, '2026-12-31')).toBe(9000);
  });

  it('non dipende dall\'ordine dei Saldi', () => {
    const balances = [balance('a', '2026-05-01', 3000), balance('a', '2026-03-01', 1000)];
    expect(accountValueAt(balances, '2026-06-01')).toBe(3000);
  });

  it('un Saldo a zero è un Valore valido', () => {
    expect(accountValueAt([balance('a', '2026-05-01', 0)], '2026-06-01')).toBe(0);
  });
});

describe('netWorthAt', () => {
  const accounts = [account('cc', 'liquidity'), account('mutuo', 'liability'), account('titoli', 'investment')];

  it('somma le liquidità e sottrae le passività', () => {
    const balances = [balance('cc', '2026-05-01', 10000), balance('mutuo', '2026-05-01', 4000)];
    expect(netWorthAt(accounts, balances, '2026-06-01')).toBe(6000);
  });

  it('usa per ogni Conto il Saldo più recente', () => {
    const balances = [
      balance('cc', '2026-01-01', 1000),
      balance('cc', '2026-05-01', 10000),
      balance('mutuo', '2026-05-01', 4000),
    ];
    expect(netWorthAt(accounts, balances, '2026-06-01')).toBe(6000);
  });

  it('un Conto senza Saldo vale zero', () => {
    expect(netWorthAt(accounts, [balance('cc', '2026-05-01', 700)], '2026-06-01')).toBe(700);
    expect(netWorthAt(accounts, [], '2026-06-01')).toBe(0);
  });

  it('senza Movimenti un Conto di investimento vale zero (i Saldi non lo riguardano)', () => {
    const balances = [balance('titoli', '2026-05-01', 99999)];
    expect(netWorthAt(accounts, balances, '2026-06-01')).toBe(0);
  });

  it('può essere negativo', () => {
    const balances = [balance('mutuo', '2026-05-01', 4000)];
    expect(netWorthAt(accounts, balances, '2026-06-01')).toBe(-4000);
  });
});
