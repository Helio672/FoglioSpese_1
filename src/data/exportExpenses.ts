import { Directory, File, Paths } from 'expo-file-system';

import { listExpenses } from '@/src/data/expenseRepository';
import type { AppDatabase } from '@/src/db/types';
import { buildExpensesCsv, exportFileName } from '@/src/domain/csvExport';
import type { ExpenseListItem } from '@/src/domain/types';

export type ExportResult =
  | { status: 'saved'; count: number; fileName: string }
  | { status: 'empty' }
  | { status: 'needs-folder' }
  | { status: 'cancelled' };

/** Dove è ricordata la cartella scelta per l'export. */
function folderSetting(): File {
  return new File(Paths.document, 'export-folder.txt');
}

export function forgetExportFolder(): void {
  const setting = folderSetting();
  if (setting.exists) {
    setting.delete();
  }
}

async function writeCsv(directory: Directory, expenses: ExpenseListItem[]): Promise<ExportResult> {
  const file = directory.createFile(exportFileName(), 'text/csv');
  await file.write(buildExpensesCsv(expenses));
  return { status: 'saved', count: expenses.length, fileName: file.name };
}

/**
 * Salva tutte le Spese in un CSV nella cartella già scelta. Non apre mai il
 * selettore di sistema: se la cartella manca o non è più scrivibile risponde
 * `needs-folder`.
 */
export async function exportExpenses(db: AppDatabase): Promise<ExportResult> {
  const expenses = await listExpenses(db, { month: 'all' });
  if (expenses.length === 0) {
    return { status: 'empty' };
  }

  const setting = folderSetting();
  if (setting.exists) {
    try {
      const directory = new Directory(setting.textSync());
      if (directory.exists) {
        return await writeCsv(directory, expenses);
      }
    } catch {
      // Permesso revocato o cartella rimossa: va scelta di nuovo.
    }
    forgetExportFolder();
  }
  return { status: 'needs-folder' };
}

/** Fa scegliere la cartella, la ricorda e ci salva il CSV. */
export async function exportToNewFolder(db: AppDatabase): Promise<ExportResult> {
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

  const result = await writeCsv(directory, await listExpenses(db, { month: 'all' }));
  folderSetting().writeSync(directory.uri);
  return result;
}
