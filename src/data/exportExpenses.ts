import { Directory } from 'expo-file-system';

import { listExpenses } from '@/src/data/expenseRepository';
import type { AppDatabase } from '@/src/db/types';
import { buildExpensesCsv, exportFileName } from '@/src/domain/csvExport';

export type ExportResult =
  | { status: 'saved'; count: number; fileName: string }
  | { status: 'empty' }
  | { status: 'cancelled' };

/** Salva tutte le Spese in un CSV nella cartella scelta dall'utente. */
export async function exportExpenses(db: AppDatabase): Promise<ExportResult> {
  const expenses = await listExpenses(db, { month: 'all' });
  if (expenses.length === 0) {
    return { status: 'empty' };
  }

  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (err) {
    // Chiudere il selettore di sistema non è un errore.
    if (err instanceof Error && /cancel/i.test(err.message)) {
      return { status: 'cancelled' };
    }
    throw err;
  }

  const file = directory.createFile(exportFileName(), 'text/csv');
  file.write(buildExpensesCsv(expenses));
  return { status: 'saved', count: expenses.length, fileName: file.name };
}
