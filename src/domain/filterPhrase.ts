import { formatMonthIt } from '@/src/domain/datetime';
import type { ExpenseFilter } from '@/src/domain/types';

/**
 * Il periodo come si legge nella frase sotto il totale: "a dicembre",
 * "ad aprile 2025", "da sempre". L'anno compare solo se non è quello in corso.
 */
export function periodPhrase(month: ExpenseFilter['month'], currentMonth: string): string {
  if (month === 'all') return 'da sempre';
  const prefix = month === 'current' ? currentMonth : month;
  const [name, year] = formatMonthIt(prefix).split(' ');
  const preposition = name.startsWith('a') ? 'ad' : 'a';
  return prefix.slice(0, 4) === currentMonth.slice(0, 4) ? `${preposition} ${name}` : `${preposition} ${name} ${year}`;
}
