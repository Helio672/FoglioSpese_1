import { netWorthAt, type InvestmentData } from '@/src/domain/balances';
import { investmentValueAt } from '@/src/domain/investments';
import type { Account, Balance, Price, Transaction } from '@/src/domain/types';

export type Period = '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL';
export type SeriesStep = 'day' | 'week';
export type DateRange = { from: string; to: string };
export type SeriesPoint = { date: string; valueCents: number };

export const PERIODS: { value: Period; label: string }[] = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: 'YTD', label: 'YTD' },
  { value: '1Y', label: '1A' },
  { value: 'ALL', label: 'Tutto' },
];

/** Un punto al giorno per 1M, 3M e 6M; uno a settimana per YTD, 1A e Tutto. */
export function stepForPeriod(period: Period): SeriesStep {
  return period === '1M' || period === '3M' || period === '6M' ? 'day' : 'week';
}

function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(value: string, days: number): string {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDate(date);
}

function subtractMonths(value: string, months: number): string {
  const date = parseDate(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return formatDate(date);
}

/** Data del primo dato registrato (Saldo, Movimento o Quotazione), `null` se non c'è nulla. */
export function earliestDataDate(
  balances: Balance[],
  transactions: Transaction[],
  prices: Price[] = [],
): string | null {
  let earliest: string | null = null;
  for (const date of [
    ...balances.map((item) => item.date),
    ...transactions.map((item) => item.date),
    ...prices.map((item) => item.date),
  ]) {
    if (earliest === null || date < earliest) {
      earliest = date;
    }
  }
  return earliest;
}

/**
 * Intervallo del periodo che termina a `today`. Per "Tutto" parte dal primo dato
 * (`firstDate`); senza dati l'intervallo è il solo giorno `today`.
 */
export function periodRange(period: Period, today: string, firstDate: string | null): DateRange {
  switch (period) {
    case '1M':
      return { from: subtractMonths(today, 1), to: today };
    case '3M':
      return { from: subtractMonths(today, 3), to: today };
    case '6M':
      return { from: subtractMonths(today, 6), to: today };
    case '1Y':
      return { from: subtractMonths(today, 12), to: today };
    case 'YTD':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'ALL':
      return { from: firstDate && firstDate < today ? firstDate : today, to: today };
  }
}

/** Date dei punti: da `from` a `to` con il passo dato; `to` è sempre l'ultimo punto. */
export function seriesDates(range: DateRange, step: SeriesStep): string[] {
  if (range.from > range.to) {
    return [];
  }
  const increment = step === 'day' ? 1 : 7;
  const dates: string[] = [];
  for (let date = range.from; date < range.to; date = addDays(date, increment)) {
    dates.push(date);
  }
  dates.push(range.to);
  return dates;
}

/**
 * Serie del Net worth: un punto per ogni data dell'intervallo. Nei giorni senza dati vale
 * l'ultimo valore noto (Saldo o Quotazione precedente). Il calcolo è tutto in memoria.
 */
export function netWorthSeries(
  range: DateRange,
  step: SeriesStep,
  accounts: Account[],
  balances: Balance[],
  investments: InvestmentData,
): SeriesPoint[] {
  const dates = seriesDates(range, step);
  const lastDate = dates[dates.length - 1];
  // Dati oltre la fine dell'intervallo non servono: si scartano una volta sola.
  const data: InvestmentData = {
    transactions: investments.transactions.filter((item) => item.date <= lastDate),
    prices: investments.prices.filter((item) => item.date <= lastDate),
  };
  const validBalances = balances.filter((item) => item.date <= lastDate);
  return dates.map((date) => ({
    date,
    valueCents: netWorthAt(accounts, validBalances, date, data),
  }));
}

export type PeriodChange = {
  /** Variazione in centesimi (fine meno inizio). */
  deltaCents: number;
  /** Variazione in percentuale sul valore iniziale; `null` se l'iniziale è 0. */
  percent: number | null;
};

/** Variazione di Net worth tra il primo e l'ultimo punto della serie. */
export function periodChange(series: SeriesPoint[]): PeriodChange {
  if (series.length === 0) {
    return { deltaCents: 0, percent: null };
  }
  const start = series[0].valueCents;
  const end = series[series.length - 1].valueCents;
  const deltaCents = end - start;
  return { deltaCents, percent: start === 0 ? null : (deltaCents / Math.abs(start)) * 100 };
}

export type InvestmentReturn = {
  /** Acquisti più commissioni, meno incassi da vendite (al netto delle commissioni). */
  contributedCents: number;
  /** Dividendi e cedole incassati. */
  incomeCents: number;
  /** Valore attuale degli investimenti. */
  valueCents: number;
  /** Valore più Proventi meno Versato. */
  returnCents: number;
  /** Rendimento in percentuale sul Versato; `null` se il Versato non è positivo. */
  percent: number | null;
};

/** Versato, Proventi e Rendimento dei Conti di investimento a una data. */
export function investmentReturn(
  accounts: Account[],
  transactions: Transaction[],
  prices: Price[],
  atDate: string,
): InvestmentReturn {
  const investmentIds = new Set(accounts.filter((a) => a.kind === 'investment').map((a) => a.id));
  const own = transactions.filter((t) => investmentIds.has(t.accountId) && t.date <= atDate);

  let contributedCents = 0;
  let incomeCents = 0;
  for (const t of own) {
    if (t.kind === 'buy') {
      contributedCents += Math.round((t.quantity ?? 0) * (t.unitPriceCents ?? 0)) + t.feesCents;
    } else if (t.kind === 'sell') {
      contributedCents -= Math.round((t.quantity ?? 0) * (t.unitPriceCents ?? 0)) - t.feesCents;
    } else {
      incomeCents += t.amountCents ?? 0;
    }
  }

  let valueCents = 0;
  for (const id of investmentIds) {
    valueCents += investmentValueAt(id, own, prices, atDate).valueCents;
  }

  const returnCents = valueCents + incomeCents - contributedCents;
  return {
    contributedCents,
    incomeCents,
    valueCents,
    returnCents,
    percent: contributedCents > 0 ? (returnCents / contributedCents) * 100 : null,
  };
}
