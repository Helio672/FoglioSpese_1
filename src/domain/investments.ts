import type { Instrument, InstrumentType, Price, Transaction } from '@/src/domain/types';

export const INSTRUMENT_TYPES: { type: InstrumentType; label: string }[] = [
  { type: 'etf', label: 'ETF' },
  { type: 'stock', label: 'Azione' },
  { type: 'fund', label: 'Fondo' },
  { type: 'bond', label: 'Obbligazione' },
  { type: 'other', label: 'Altro (non quotato)' },
];

export function instrumentTypeLabel(type: InstrumentType): string {
  return INSTRUMENT_TYPES.find((item) => item.type === type)?.label ?? type;
}

/** Gli Strumenti di tipo "altro" non sono quotati: per loro l'ISIN è facoltativo. */
export function isinRequired(type: InstrumentType): boolean {
  return type !== 'other';
}

/** Tolleranza per le quantità frazionarie (REAL): sotto questa soglia vale zero. */
const QUANTITY_EPSILON = 1e-9;

export function normalizeIsin(input: string): string {
  return input.replace(/\s/g, '').toUpperCase();
}

/** ISIN valido: 2 lettere, 9 caratteri alfanumerici e cifra di controllo (Luhn). */
export function isValidIsin(input: string): boolean {
  const isin = normalizeIsin(input);
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) {
    return false;
  }
  const digits = [...isin]
    .map((char) => (/\d/.test(char) ? char : String(char.charCodeAt(0) - 55)))
    .join('');
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

export type Holding = {
  accountId: string;
  instrumentId: string;
  quantity: number;
  /** Costo d'acquisto residuo (costo medio, commissioni incluse), in centesimi. */
  costCents: number;
};

function byDateThenCreated(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) {
    return a.date < b.date ? -1 : 1;
  }
  // Nello stesso giorno gli acquisti precedono le vendite: l'ora non è registrata.
  const rank = (t: Transaction) => (t.kind === 'sell' ? 1 : 0);
  if (rank(a) !== rank(b)) {
    return rank(a) - rank(b);
  }
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

/**
 * Posizioni (quantità per Conto e Strumento) a una data, ricavate dai Movimenti.
 * Il costo residuo usa il costo medio. Le Posizioni a quantità zero sono omesse.
 */
export function computeHoldings(transactions: Transaction[], atDate: string): Holding[] {
  const state = new Map<string, Holding>();
  const ordered = transactions.filter((t) => t.date <= atDate && t.kind !== 'income').sort(byDateThenCreated);
  for (const t of ordered) {
    const key = `${t.accountId}|${t.instrumentId}`;
    const holding = state.get(key) ?? {
      accountId: t.accountId,
      instrumentId: t.instrumentId,
      quantity: 0,
      costCents: 0,
    };
    const quantity = t.quantity ?? 0;
    if (t.kind === 'buy') {
      holding.quantity += quantity;
      holding.costCents += Math.round(quantity * (t.unitPriceCents ?? 0)) + t.feesCents;
    } else {
      const sold = Math.min(quantity, holding.quantity);
      const averageCost = holding.quantity > 0 ? holding.costCents / holding.quantity : 0;
      holding.quantity -= sold;
      holding.costCents = Math.max(0, Math.round(holding.costCents - averageCost * sold));
    }
    if (holding.quantity < QUANTITY_EPSILON) {
      holding.quantity = 0;
      holding.costCents = 0;
    }
    state.set(key, holding);
  }
  return [...state.values()].filter((holding) => holding.quantity > 0);
}

export type SaleCheck = { ok: true } | { ok: false; message: string };

/**
 * Verifica che una vendita non porti mai sotto zero la quantità detenuta:
 * né alla sua data, né in nessuna data successiva (vendite già registrate).
 * `existing` sono i Movimenti già salvati; `excludeId` esclude quello in modifica.
 */
export function checkSale(
  existing: Transaction[],
  sale: { accountId: string; instrumentId: string; date: string; quantity: number },
  excludeId?: string,
): SaleCheck {
  const relevant = existing.filter(
    (t) =>
      t.id !== excludeId &&
      t.accountId === sale.accountId &&
      t.instrumentId === sale.instrumentId &&
      t.kind !== 'income',
  );
  const candidate = { kind: 'sell', quantity: sale.quantity, date: sale.date } as const;
  const timeline = [
    ...relevant.map((t) => ({ kind: t.kind, quantity: t.quantity ?? 0, date: t.date })),
    candidate,
  ].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    return (a.kind === 'sell' ? 1 : 0) - (b.kind === 'sell' ? 1 : 0);
  });
  let held = 0;
  for (const step of timeline) {
    held += step.kind === 'buy' ? step.quantity : -step.quantity;
    if (held < -QUANTITY_EPSILON) {
      return {
        ok: false,
        message: 'La quantità venduta supera quella detenuta in questo Conto a quella data.',
      };
    }
  }
  return { ok: true };
}

/**
 * La storia dei Movimenti è coerente se, per ogni Conto e Strumento, la quantità
 * detenuta non scende mai sotto zero in nessuna data.
 */
export function isHistoryConsistent(transactions: Transaction[]): boolean {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.kind === 'income') {
      continue;
    }
    const key = `${t.accountId}|${t.instrumentId}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  for (const group of groups.values()) {
    let held = 0;
    for (const t of [...group].sort(byDateThenCreated)) {
      held += t.kind === 'buy' ? (t.quantity ?? 0) : -(t.quantity ?? 0);
      if (held < -QUANTITY_EPSILON) {
        return false;
      }
    }
  }
  return true;
}

/** Quantità detenuta di uno Strumento in un Conto a una data. */
export function heldQuantity(
  transactions: Transaction[],
  accountId: string,
  instrumentId: string,
  atDate: string,
): number {
  const holding = computeHoldings(
    transactions.filter((t) => t.accountId === accountId && t.instrumentId === instrumentId),
    atDate,
  )[0];
  return holding?.quantity ?? 0;
}

/** Ultima Quotazione con data <= `atDate`, indipendentemente dal Conto. */
export function latestPriceAt(prices: Price[], instrumentId: string, atDate: string): Price | null {
  let latest: Price | null = null;
  for (const price of prices) {
    if (price.instrumentId === instrumentId && price.date <= atDate) {
      if (latest === null || price.date > latest.date) {
        latest = price;
      }
    }
  }
  return latest;
}

export type PositionValue = Holding & {
  /** Ultima Quotazione nota; `null` se lo Strumento non ne ha: si valuta a costo. */
  price: Price | null;
  valueCents: number;
};

export function positionValues(
  holdings: Holding[],
  prices: Price[],
  atDate: string,
): PositionValue[] {
  return holdings.map((holding) => {
    const price = latestPriceAt(prices, holding.instrumentId, atDate);
    const valueCents = price ? Math.round(holding.quantity * price.priceCents) : holding.costCents;
    return { ...holding, price, valueCents };
  });
}

export type InvestmentValue = {
  valueCents: number;
  /** Strumenti detenuti ma senza alcuna Quotazione (valutati a costo). */
  unpricedInstrumentIds: string[];
};

/**
 * Valore di un Conto di investimento: Σ quantità × ultima Quotazione nota.
 * Per uno Strumento senza Quotazione si usa il costo d'acquisto, segnalato.
 */
export function investmentValueAt(
  accountId: string,
  transactions: Transaction[],
  prices: Price[],
  atDate: string,
): InvestmentValue {
  const own = transactions.filter((t) => t.accountId === accountId);
  const positions = positionValues(computeHoldings(own, atDate), prices, atDate);
  return {
    valueCents: positions.reduce((sum, position) => sum + position.valueCents, 0),
    unpricedInstrumentIds: positions.filter((p) => p.price === null).map((p) => p.instrumentId),
  };
}

export function instrumentName(instruments: Instrument[], id: string): string {
  return instruments.find((instrument) => instrument.id === id)?.name ?? 'Strumento sconosciuto';
}
