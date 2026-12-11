import type { Period, SeriesPoint } from '@/src/domain/networth';

export type ChartData = {
  /** Valori in euro, traslati di `offset` perché l'asse parta da un valore tondo. */
  values: number[];
  dates: string[];
  /** Valore in euro dell'origine dell'asse (tondo); da sommare ai `values` per il valore reale. */
  offset: number;
  /** Altezza dell'asse in euro (`values` sta in [0, max]). */
  max: number;
  /** Numero di tacche dell'asse delle ordinate. */
  sections: number;
};

const TARGET_SECTIONS = 4;
const STEP_MULTIPLIERS = [1, 2, 2.5, 5, 10];

/** Scala con estremi e passo "tondi" (1, 2, 2.5, 5 × 10ⁿ, minimo 1 €) che contiene [min, max]. */
export function niceScale(min: number, max: number): { min: number; max: number; step: number; sections: number } {
  const range = max - min > 0 ? max - min : Math.max(1, Math.abs(max) * 0.1);
  const rawStep = range / TARGET_SECTIONS;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const multiplier = STEP_MULTIPLIERS.find((m) => m * magnitude >= rawStep) ?? 10;
  const step = Math.max(1, multiplier * magnitude);
  const niceMin = Math.floor(min / step) * step || 0;
  let niceMax = Math.ceil(max / step) * step;
  if (niceMax === niceMin) {
    niceMax = niceMin + step;
  }
  return { min: niceMin, max: niceMax, step, sections: Math.round((niceMax - niceMin) / step) };
}

/** Serie del Net worth → dati per il grafico; `null` se non c'è nulla da disegnare (meno di 2 punti). */
export function toChartData(series: SeriesPoint[]): ChartData | null {
  if (series.length < 2) {
    return null;
  }
  const euros = series.map((point) => point.valueCents / 100);
  const scale = niceScale(Math.min(...euros), Math.max(...euros));
  return {
    values: euros.map((value) => value - scale.min),
    dates: series.map((point) => point.date),
    offset: scale.min,
    max: scale.max - scale.min,
    sections: scale.sections,
  };
}

const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

function labelFor(date: string, period: Period, spansYears: boolean): string {
  const [year, month, day] = date.split('-').map(Number);
  const mon = MONTHS[month - 1];
  switch (period) {
    case '1M':
    case '3M':
      return `${day} ${mon}`;
    case '6M':
    case 'YTD':
      return `${day} ${mon}`;
    case '1Y':
      return `${mon} ${String(year).slice(2)}`;
    case 'ALL':
      return spansYears ? `${mon} ${String(year).slice(2)}` : `${day} ${mon}`;
  }
}

/**
 * Etichette dell'asse delle ascisse: una cella per punto, vuota tranne in `count` posizioni
 * equidistanti (primo e ultimo punto compresi). Il formato dipende dal periodo selezionato.
 */
export function xAxisLabels(dates: string[], period: Period, count = 4): string[] {
  const labels = dates.map(() => '');
  if (dates.length === 0) {
    return labels;
  }
  const spansYears = dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  const slots = Math.min(count, dates.length);
  for (let i = 0; i < slots; i++) {
    const index = slots === 1 ? 0 : Math.round((i * (dates.length - 1)) / (slots - 1));
    labels[index] = labelFor(dates[index], period, spansYears);
  }
  return labels;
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
