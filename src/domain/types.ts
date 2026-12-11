export type ExpenseFilter = {
  month: 'current' | 'all';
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
