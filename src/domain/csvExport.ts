/**
 * Export delle Spese in CSV. Le colonne Data, Nome, Categoria e Importo sono
 * quelle che l'import (`csvImport`) sa rileggere; Sottocategoria e Ora servono
 * a non perdere informazioni nel file.
 */
import { formatDateIt, formatTimeHHmm, parseLocalDateTime, pad2 } from '@/src/domain/datetime';
import { centsToInput } from '@/src/domain/money';
import type { ExpenseListItem } from '@/src/domain/types';

const HEADERS = ['Data', 'Nome', 'Categoria', 'Importo', 'Sottocategoria', 'Ora'];
/** Punto e virgola: l'importo usa la virgola decimale. */
const DELIMITER = ';';

function escapeField(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Testo del CSV, dalla Spesa più vecchia alla più recente, con BOM per Excel. */
export function buildExpensesCsv(expenses: ExpenseListItem[]): string {
  const rows = [...expenses]
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((expense) => [
      formatDateIt(expense.occurredAt),
      expense.note ?? '',
      expense.categoryName,
      centsToInput(expense.amountCents),
      expense.subcategoryName,
      formatTimeHHmm(parseLocalDateTime(expense.occurredAt)),
    ]);
  const lines = [HEADERS, ...rows].map((row) => row.map(escapeField).join(DELIMITER));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function exportFileName(now = new Date()): string {
  return `spese-${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}.csv`;
}
