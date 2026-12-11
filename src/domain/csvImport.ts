/**
 * Import delle Spese da un CSV esportato da Google Sheets.
 * Tutto qui è logica pura (nessun database): l'app legge il file, mostra
 * l'anteprima prodotta da `buildImportPlan` e poi salva le righe valide.
 */

export const IMPORT_FIELDS = ['note', 'category', 'amount', 'date'] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Indice di colonna del CSV per ciascun campo, oppure `null` se non mappato. */
export type ColumnMapping = Record<ImportField, number | null>;

export const DEFAULT_SUBCATEGORY_NAME = 'Altro';
/** Ora assegnata alle Spese importate: il foglio ha solo la data. */
export const IMPORT_TIME = '12:00:00';

export type ParsedCsv = { headers: string[]; rows: string[][] };

/** Legge un CSV (virgola, punto e virgola o tab; campi tra virgolette; BOM). */
export function parseCsv(text: string): ParsedCsv {
  const source = text.replace(/^﻿/, '');
  const delimiter = detectDelimiter(source);
  const table: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      field = '';
      table.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    table.push(row);
  }

  const nonEmpty = table.filter((cells) => cells.some((cell) => cell.trim() !== ''));
  const [headers = [], ...rows] = nonEmpty;
  return { headers: headers.map((header) => header.trim()), rows };
}

function detectDelimiter(source: string): string {
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = firstLine.split(candidate).length - 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

const HEADER_ALIASES: Record<ImportField, string[]> = {
  note: ['nome', 'descrizione', 'note', 'nota', 'causale'],
  category: ['categoria'],
  amount: ['importo', 'costo', 'spesa', 'totale'],
  date: ['data'],
};

/** Propone la mappatura confrontando le intestazioni con i nomi attesi. */
export function guessMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((header) => header.trim().toLowerCase());
  const used = new Set<number>();
  const mapping: ColumnMapping = { note: null, category: null, amount: null, date: null };
  for (const field of ['date', 'amount', 'category', 'note'] as const) {
    const index = normalized.findIndex(
      (header, i) => !used.has(i) && HEADER_ALIASES[field].includes(header),
    );
    if (index >= 0) {
      mapping[field] = index;
      used.add(index);
    }
  }
  return mapping;
}

/** Data `g/m/aa` o `g/m/aaaa` (anche con `-` o `.`) oppure `aaaa-mm-gg`; restituisce `aaaa-mm-gg`. */
export function parseSheetDate(input: string): string | null {
  const value = input.trim();
  let year: number;
  let month: number;
  let day: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(value);
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (it) {
    day = Number(it[1]);
    month = Number(it[2]);
    year = it[3].length === 2 ? 2000 + Number(it[3]) : Number(it[3]);
  } else {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Importo in formato italiano ("12,50", "1.234,50", "€ 12,50") in centesimi.
 * Non accetta zero, negativi o più di due decimali.
 */
export function parseSheetAmount(input: string): number | null {
  const cleaned = input.replace(/[€\s ]/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const cents = Math.round(Number(cleaned.replace(/\./g, '').replace(',', '.')) * 100);
  return cents > 0 ? cents : null;
}

export type ExistingCategory = {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
};

export type ExistingExpense = {
  occurredAt: string;
  amountCents: number;
  categoryId: string;
  note: string | null;
};

export type ImportRowStatus = 'new' | 'duplicate' | 'error';

export type ImportRow = {
  /** Numero di riga nel foglio (la prima riga dati è la 2). */
  line: number;
  status: ImportRowStatus;
  error?: string;
  date?: string;
  amountCents?: number;
  categoryName?: string;
  note?: string | null;
};

export type ImportPlan = {
  rows: ImportRow[];
  /** Categorie del foglio non ancora presenti nell'app (nome come scritto la prima volta). */
  newCategories: string[];
  counts: Record<ImportRowStatus, number>;
};

function key(value: string): string {
  return value.trim().toLowerCase();
}

function duplicateKey(date: string, amountCents: number, categoryKey: string, note: string | null): string {
  return `${date}|${amountCents}|${categoryKey}|${key(note ?? '')}`;
}

/**
 * Valida le righe e riconosce i duplicati rispetto alle Spese già presenti.
 * Righe identiche nel foglio sono legittime (due caffè lo stesso giorno): la
 * n-esima è duplicata solo se nell'app ce ne sono già almeno n uguali.
 */
export function buildImportPlan(
  rows: string[][],
  mapping: ColumnMapping,
  categories: ExistingCategory[],
  existing: ExistingExpense[],
): ImportPlan {
  const categoryByName = new Map(categories.map((category) => [key(category.name), category]));
  const available = new Map<string, number>();
  const categoryKeyById = new Map(categories.map((category) => [category.id, key(category.name)]));
  for (const expense of existing) {
    const categoryKey = categoryKeyById.get(expense.categoryId);
    if (categoryKey === undefined) {
      continue;
    }
    const k = duplicateKey(expense.occurredAt.slice(0, 10), expense.amountCents, categoryKey, expense.note);
    available.set(k, (available.get(k) ?? 0) + 1);
  }

  const newCategories = new Map<string, string>();
  const result: ImportRow[] = [];
  const cell = (row: string[], field: ImportField) => {
    const index = mapping[field];
    return index === null ? '' : (row[index] ?? '').trim();
  };

  rows.forEach((row, i) => {
    const line = i + 2;
    const date = parseSheetDate(cell(row, 'date'));
    const amountCents = parseSheetAmount(cell(row, 'amount'));
    const categoryName = cell(row, 'category');
    const note = cell(row, 'note') || null;

    const error = !date
      ? 'Data non valida'
      : amountCents === null
        ? 'Importo non valido'
        : !categoryName
          ? 'Categoria mancante'
          : undefined;
    if (error || !date || amountCents === null) {
      result.push({ line, status: 'error', error });
      return;
    }

    const existingCategory = categoryByName.get(key(categoryName));
    if (!existingCategory && !newCategories.has(key(categoryName))) {
      newCategories.set(key(categoryName), categoryName);
    }
    const k = duplicateKey(date, amountCents, key(categoryName), note);
    const left = available.get(k) ?? 0;
    if (left > 0) {
      available.set(k, left - 1);
    }
    result.push({
      line,
      status: left > 0 ? 'duplicate' : 'new',
      date,
      amountCents,
      categoryName: existingCategory?.name ?? categoryName,
      note,
    });
  });

  const counts: Record<ImportRowStatus, number> = { new: 0, duplicate: 0, error: 0 };
  result.forEach((row) => counts[row.status]++);
  return { rows: result, newCategories: [...newCategories.values()], counts };
}
