import { groupByDay } from '@/src/domain/groupByDay';
import type { ExpenseListItem } from '@/src/domain/types';

const spesa = (occurredAt: string, amountCents: number) =>
  ({ id: occurredAt, occurredAt, amountCents }) as ExpenseListItem;

const now = new Date(2026, 11, 23, 16, 0);

describe('groupByDay', () => {
  it('raggruppa per giorno con il totale, mantenendo l\'ordine', () => {
    const days = groupByDay(
      [spesa('2026-12-23T13:05:00', 340), spesa('2026-12-23T08:40:00', 220), spesa('2026-12-22T19:12:00', 4785)],
      now,
    );
    expect(days.map((d) => [d.title, d.totalCents, d.data.length])).toEqual([
      ['Oggi', 560, 2],
      ['Ieri', 4785, 1],
    ]);
  });

  it("nomina il giorno della settimana e aggiunge l'anno se è un altro", () => {
    const days = groupByDay([spesa('2026-12-21T20:45:00', 1), spesa('2025-12-21T20:45:00', 1)], now);
    expect(days.map((d) => d.title)).toEqual(['Lunedì 21 dicembre', 'Domenica 21 dicembre 2025']);
  });

  it('riconosce ieri a cavallo di mese', () => {
    expect(groupByDay([spesa('2026-11-30T10:00:00', 1)], new Date(2026, 11, 1))[0].title).toBe('Ieri');
  });
});
