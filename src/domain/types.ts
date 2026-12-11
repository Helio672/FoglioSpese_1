export type ExpenseFilter = {
  /** 'current' = mese corrente, 'all' = tutte, oppure un mese specifico 'YYYY-MM'. */
  month: 'current' | 'all' | (string & {});
  categoryId?: string;
  subcategoryId?: string;
};

export type ExpenseListItem = {
  id: string;
  amountCents: number;
  currency: string;
  occurredAt: string;
  note: string | null;
  categoryId: string;
  subcategoryId: string;
  categoryName: string;
  subcategoryName: string;
};

export type ExpenseInput = {
  amountCents: number;
  occurredAt: string;
  categoryId: string;
  subcategoryId: string;
  note?: string | null;
};

export type Category = {
  id: string;
  name: string;
  sortOrder: number;
};

export type Subcategory = {
  id: string;
  categoryId: string;
  name: string;
  sortOrder: number;
};

export type AccountKind = 'liquidity' | 'investment' | 'liability';

export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  currency: string;
  sortOrder: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Balance = {
  id: string;
  accountId: string;
  date: string;
  amountCents: number;
  note: string | null;
};

export type InstrumentType = 'etf' | 'stock' | 'fund' | 'bond' | 'other';

export type Instrument = {
  id: string;
  name: string;
  isin: string | null;
  instrumentType: InstrumentType;
  priceSymbol: string | null;
  currency: string;
  createdAt: string;
};

export type TransactionKind = 'buy' | 'sell' | 'income';

/** Movimento su uno Strumento in un Conto di investimento. */
export type Transaction = {
  id: string;
  accountId: string;
  instrumentId: string;
  kind: TransactionKind;
  date: string;
  quantity: number | null;
  unitPriceCents: number | null;
  feesCents: number;
  amountCents: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PriceSource = 'manual' | 'yahoo';

/** Quotazione: prezzo unitario di uno Strumento a una data. */
export type Price = {
  instrumentId: string;
  date: string;
  priceCents: number;
  source: PriceSource;
};
