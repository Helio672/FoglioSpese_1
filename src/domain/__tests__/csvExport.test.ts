import { buildExpensesCsv, exportFileName } from '@/src/domain/csvExport';
import { buildImportPlan, guessMapping, parseCsv } from '@/src/domain/csvImport';
import type { ExpenseListItem } from '@/src/domain/types';

function expense(overrides: Partial<ExpenseListItem>): ExpenseListItem {
  return {
    id: 'e1',
    amountCents: 1250,
    currency: 'EUR',
    occurredAt: '2026-12-11T09:30:00',
    note: 'Pizza',
    categoryId: 'c1',
    subcategoryId: 's1',
    categoryName: 'Alimentari',
    subcategoryName: 'Ristorante',
    ...overrides,
  };
}

const sample = [
  expense({ id: 'e2', occurredAt: '2026-12-12T20:05:00', amountCents: 123450, note: 'Cena; "da Mario"\nin due' }),
  expense({}),
  expense({ id: 'e3', occurredAt: '2026-12-13T08:00:00', note: null }),
];

describe('buildExpensesCsv', () => {
  it('scrive le spese in ordine di data con i campi protetti', () => {
    const { headers, rows } = parseCsv(buildExpensesCsv(sample));
    expect(headers).toEqual(['Data', 'Nome', 'Categoria', 'Importo', 'Sottocategoria', 'Ora']);
    expect(rows).toEqual([
      ['11/12/2026', 'Pizza', 'Alimentari', '12,50', 'Ristorante', '09:30'],
      ['12/12/2026', 'Cena; "da Mario"\nin due', 'Alimentari', '1234,50', 'Ristorante', '20:05'],
      ['13/12/2026', '', 'Alimentari', '12,50', 'Ristorante', '08:00'],
    ]);
  });

  it('il file si reimporta e le spese già presenti risultano duplicate', () => {
    const { headers, rows } = parseCsv(buildExpensesCsv(sample));
    const categories = [{ id: 'c1', name: 'Alimentari', subcategories: [] }];
    const mapping = guessMapping(headers);

    expect(buildImportPlan(rows, mapping, categories, []).counts).toEqual({ new: 3, duplicate: 0, error: 0 });
    expect(buildImportPlan(rows, mapping, categories, sample).counts).toEqual({ new: 0, duplicate: 3, error: 0 });
  });
});

describe('exportFileName', () => {
  it('contiene la data del giorno', () => {
    expect(exportFileName(new Date(2026, 11, 3))).toBe('spese-2026-12-03.csv');
  });
});
