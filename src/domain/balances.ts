import type { Account, Balance } from '@/src/domain/types';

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

/**
 * Net worth a una data con le sole liquidità e passività: liquidità meno passività.
 * Un Conto senza Saldo vale zero. I Conti di investimento sono esclusi finché
 * non esistono i Movimenti (Patrimonio 4/8).
 */
export function netWorthAt(accounts: Account[], balances: Balance[], atDate: string): number {
  let total = 0;
  for (const account of accounts) {
    if (account.kind === 'investment') {
      continue;
    }
    const own = balances.filter((item) => item.accountId === account.id);
    const value = accountValueAt(own, atDate) ?? 0;
    total += account.kind === 'liability' ? -value : value;
  }
  return total;
}
