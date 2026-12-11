import { investmentValueAt } from '@/src/domain/investments';
import type { Account, Balance, Price, Transaction } from '@/src/domain/types';

/** Date `YYYY-MM-DD` di oggi nel fuso locale. */
export function todayDateString(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Valore di un Conto di liquidità o passività: l'ultimo Saldo con data <= `atDate`.
 * `null` se non c'è alcun Saldo valido a quella data.
 * `balances` deve contenere solo i Saldi del Conto.
 */
export function accountValueAt(balances: Balance[], atDate: string): number | null {
  let latest: Balance | null = null;
  for (const item of balances) {
    if (item.date <= atDate && (latest === null || item.date > latest.date)) {
      latest = item;
    }
  }
  return latest ? latest.amountCents : null;
}

/** Movimenti e Quotazioni necessari a valutare i Conti di investimento. */
export type InvestmentData = { transactions: Transaction[]; prices: Price[] };

/**
 * Net worth a una data: liquidità più investimenti meno passività.
 * Un Conto di liquidità o passività senza Saldo vale zero. Un Conto di investimento
 * vale Σ quantità × ultima Quotazione nota (a costo se manca la Quotazione);
 * senza `investments` i Movimenti sono considerati assenti.
 */
export function netWorthAt(
  accounts: Account[],
  balances: Balance[],
  atDate: string,
  investments: InvestmentData = { transactions: [], prices: [] },
): number {
  let total = 0;
  for (const account of accounts) {
    if (account.kind === 'investment') {
      total += investmentValueAt(account.id, investments.transactions, investments.prices, atDate).valueCents;
      continue;
    }
    const own = balances.filter((item) => item.accountId === account.id);
    const value = accountValueAt(own, atDate) ?? 0;
    total += account.kind === 'liability' ? -value : value;
  }
  return total;
}
