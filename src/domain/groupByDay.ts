import { formatMonthIt, parseLocalDateTime, toLocalDateTimeString } from '@/src/domain/datetime';
import type { ExpenseListItem } from '@/src/domain/types';

export type ExpenseDay = {
  /** 'YYYY-MM-DD' */
  key: string;
  title: string;
  totalCents: number;
  data: ExpenseListItem[];
};

const WEEKDAYS_IT = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];

const dayKey = (date: Date) => toLocalDateTimeString(date).slice(0, 10);

/** "Oggi", "Ieri" o "Lunedì 21 dicembre"; l'anno compare solo se non è quello in corso. */
function dayTitle(key: string, now: Date): string {
  if (key === dayKey(now)) return 'Oggi';
  if (key === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Ieri';
  const date = parseLocalDateTime(key);
  const [month, year] = formatMonthIt(key.slice(0, 7)).split(' ');
  const title = `${WEEKDAYS_IT[date.getDay()]} ${date.getDate()} ${month}`;
  return date.getFullYear() === now.getFullYear() ? title : `${title} ${year}`;
}

/** Raggruppa per giorno Spese già ordinate per data, mantenendo l'ordine. */
export function groupByDay(items: ExpenseListItem[], now = new Date()): ExpenseDay[] {
  const days: ExpenseDay[] = [];
  for (const item of items) {
    const key = item.occurredAt.slice(0, 10);
    let day = days[days.length - 1];
    if (day?.key !== key) {
      day = { key, title: dayTitle(key, now), totalCents: 0, data: [] };
      days.push(day);
    }
    day.totalCents += item.amountCents;
    day.data.push(item);
  }
  return days;
}
