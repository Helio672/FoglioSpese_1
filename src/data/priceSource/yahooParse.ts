import { PriceSourceError, type PricePoint, type SymbolCandidate } from './types';

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null;
}

/** Risposta di `/v1/finance/search`: tiene solo i titoli con un Simbolo. */
export function parseSearchResponse(json: unknown): SymbolCandidate[] {
  if (!isObject(json) || !Array.isArray(json.quotes)) {
    throw new PriceSourceError('Risposta di ricerca non riconosciuta.');
  }
  const result: SymbolCandidate[] = [];
  for (const quote of json.quotes) {
    if (!isObject(quote) || typeof quote.symbol !== 'string' || !quote.symbol) continue;
    const name = quote.longname ?? quote.shortname ?? quote.symbol;
    const exchange = quote.exchDisp ?? quote.exchange ?? '';
    result.push({
      symbol: quote.symbol,
      name: typeof name === 'string' ? name : quote.symbol,
      exchange: typeof exchange === 'string' ? exchange : '',
    });
  }
  return result;
}

function localDate(timestampSeconds: number, gmtOffsetSeconds: number): string {
  return new Date((timestampSeconds + gmtOffsetSeconds) * 1000).toISOString().slice(0, 10);
}

/**
 * Risposta di `/v8/finance/chart`: serie giornaliera di chiusure in centesimi.
 * I giorni senza chiusura (null) si saltano. Se più punti cadono nello stesso
 * giorno resta l'ultimo. Valute diverse dall'euro sono rifiutate (v1: solo EUR).
 */
export function parseChartResponse(json: unknown): PricePoint[] {
  const chart = isObject(json) ? json.chart : undefined;
  if (!isObject(chart)) throw new PriceSourceError('Risposta del prezzo non riconosciuta.');
  if (isObject(chart.error)) {
    const description = chart.error.description;
    throw new PriceSourceError(typeof description === 'string' ? description : 'Simbolo non trovato.');
  }
  const first = Array.isArray(chart.result) ? chart.result[0] : undefined;
  if (!isObject(first)) throw new PriceSourceError('Nessun dato di prezzo per questo simbolo.');

  const meta = isObject(first.meta) ? first.meta : {};
  if (meta.currency !== 'EUR') {
    throw new PriceSourceError(`Valuta non supportata: ${String(meta.currency ?? 'sconosciuta')} (solo EUR).`);
  }
  const offset = typeof meta.gmtoffset === 'number' ? meta.gmtoffset : 0;

  const timestamps = first.timestamp;
  const indicators = isObject(first.indicators) ? first.indicators : {};
  const quote = Array.isArray(indicators.quote) ? indicators.quote[0] : undefined;
  const closes = isObject(quote) ? quote.close : undefined;
  if (!Array.isArray(timestamps) || !Array.isArray(closes) || timestamps.length !== closes.length) {
    throw new PriceSourceError('Formato dei prezzi non riconosciuto.');
  }

  const byDate = new Map<string, number>();
  timestamps.forEach((ts: unknown, i: number) => {
    const close = closes[i];
    if (typeof ts !== 'number' || typeof close !== 'number' || !Number.isFinite(close) || close <= 0) return;
    byDate.set(localDate(ts, offset), Math.round(close * 100));
  });
  return [...byDate.entries()]
    .map(([date, priceCents]) => ({ date, priceCents }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
