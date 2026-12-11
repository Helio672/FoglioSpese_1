/** Una borsa su cui è quotato lo Strumento cercato per ISIN. */
export type SymbolCandidate = {
  symbol: string;
  name: string;
  exchange: string;
  currency?: string;
};

export type PricePoint = { date: string; priceCents: number };

/** Fonte prezzi automatica: il resto dell'app non sa quale servizio c'è dietro. */
export type PriceSource = {
  searchByIsin(isin: string): Promise<SymbolCandidate[]>;
  latest(symbol: string): Promise<PricePoint>;
  history(symbol: string, from: string): Promise<PricePoint[]>;
};

/** Errore di rete o di formato: va mostrato come avviso, mai bloccare l'app. */
export class PriceSourceError extends Error {
  constructor(
    message: string,
    /** True per un 429: continuare a chiedere peggiora le cose, meglio fermarsi. */
    readonly rateLimited = false,
  ) {
    super(message);
    this.name = 'PriceSourceError';
  }
}
