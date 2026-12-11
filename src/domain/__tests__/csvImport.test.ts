import {
  buildImportPlan,
  guessMapping,
  parseCsv,
  parseSheetAmount,
  parseSheetDate,
} from '@/src/domain/csvImport';

describe('parseCsv', () => {
  it('legge campi tra virgolette con virgole interne, BOM e CRLF', () => {
    const csv = '﻿Nome,Categoria,Importo,Data\r\nCaffè,Alimentari,"12,50",11/12/26\r\n\r\n"Con ""virgolette""",Casa,"1.234,00",01/01/26\r\n';
    expect(parseCsv(csv)).toEqual({
      headers: ['Nome', 'Categoria', 'Importo', 'Data'],
      rows: [
        ['Caffè', 'Alimentari', '12,50', '11/12/26'],
        ['Con "virgolette"', 'Casa', '1.234,00', '01/01/26'],
      ],
    });
  });

  it('riconosce il punto e virgola', () => {
    expect(parseCsv('a;b\n1,5;2').rows).toEqual([['1,5', '2']]);
  });
});

describe('parseSheetDate', () => {
  it('accetta anno a due o quattro cifre e ISO', () => {
    expect(parseSheetDate('11/12/26')).toBe('2026-12-11');
    expect(parseSheetDate('1/2/2025')).toBe('2025-02-01');
    expect(parseSheetDate('2024-03-05')).toBe('2024-03-05');
  });
  it('rifiuta date inesistenti o illeggibili', () => {
    expect(parseSheetDate('31/02/26')).toBeNull();
    expect(parseSheetDate('ieri')).toBeNull();
    expect(parseSheetDate('')).toBeNull();
  });
});

describe('parseSheetAmount', () => {
  it('converte in centesimi', () => {
    expect(parseSheetAmount('12,50')).toBe(1250);
    expect(parseSheetAmount('1.234,5')).toBe(123450);
    expect(parseSheetAmount('€ 7')).toBe(700);
    expect(parseSheetAmount('0,99')).toBe(99);
  });
  it('rifiuta zero, negativi e formati ambigui', () => {
    expect(parseSheetAmount('0')).toBeNull();
    expect(parseSheetAmount('-5,00')).toBeNull();
    expect(parseSheetAmount('12,505')).toBeNull();
    expect(parseSheetAmount('abc')).toBeNull();
  });
});

describe('guessMapping', () => {
  it('abbina le intestazioni del foglio', () => {
    expect(guessMapping(['Nome', 'Categoria', 'Importo', 'Data'])).toEqual({
      note: 0,
      category: 1,
      amount: 2,
      date: 3,
    });
  });
});

describe('buildImportPlan', () => {
  const mapping = { note: 0, category: 1, amount: 2, date: 3 };
  const categories = [{ id: 'cat-1', name: 'Alimentari', subcategories: [] }];

  it('segnala errori, nuove categorie e righe valide', () => {
    const plan = buildImportPlan(
      [
        ['Pizza', 'alimentari', '10,00', '11/12/26'],
        ['Cinema', 'Svago', '8,00', '12/12/26'],
        ['Boh', 'Svago', 'x', '12/12/26'],
        ['Boh', '', '1,00', '12/12/26'],
      ],
      mapping,
      categories,
      [],
    );
    expect(plan.counts).toEqual({ new: 2, duplicate: 0, error: 2 });
    expect(plan.newCategories).toEqual(['Svago']);
    expect(plan.rows[0].categoryName).toBe('Alimentari');
    expect(plan.rows[2]).toMatchObject({ line: 4, status: 'error', error: 'Importo non valido' });
  });

  it('riconosce i duplicati già presenti, contando le righe identiche', () => {
    const row = ['Caffè', 'Alimentari', '1,20', '11/12/26'];
    const plan = buildImportPlan([row, row, row], mapping, categories, [
      { occurredAt: '2026-12-11T09:30:00', amountCents: 120, categoryId: 'cat-1', note: 'caffè' },
      { occurredAt: '2026-12-11T12:00:00', amountCents: 120, categoryId: 'cat-1', note: 'Caffè' },
    ]);
    expect(plan.rows.map((r) => r.status)).toEqual(['duplicate', 'duplicate', 'new']);
  });
});
