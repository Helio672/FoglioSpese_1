import type { SeriesPoint } from '@/src/domain/networth';

export type ChartData = {
  /** Valori in euro, già traslati di `offset` perché il grafico parta dal minimo della serie. */
  values: number[];
  dates: string[];
  /** Valore in euro da sommare ai `values` per ottenere il valore reale. */
  offset: number;
  /** Massimo dei `values` (euro), almeno 1 per evitare un asse piatto. */
  max: number;
};

/** Serie del Net worth → dati per il grafico; `null` se non c'è nulla da disegnare (meno di 2 punti). */
export function toChartData(series: SeriesPoint[]): ChartData | null {
  if (series.length < 2) {
    return null;
  }
  const euros = series.map((point) => point.valueCents / 100);
  const min = Math.floor(Math.min(...euros));
  const values = euros.map((value) => value - min);
  return {
    values,
    dates: series.map((point) => point.date),
    offset: min,
    max: Math.max(1, ...values),
  };
}

/** `2026-03-05` → `5 mar 2026`. */
export function formatChartDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
