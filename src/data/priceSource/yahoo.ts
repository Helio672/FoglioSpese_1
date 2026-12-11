import { parseChartResponse, parseSearchResponse } from './yahooParse';
import { PriceSourceError, type PricePoint, type PriceSource } from './types';

const SEARCH_URL = 'https://query2.finance.yahoo.com/v1/finance/search';
const CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
// Yahoo rifiuta le richieste senza User-Agent.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; FoglioSpese)', Accept: 'application/json' };
const MIN_INTERVAL_MS = 400; // cortesia: niente raffiche di richieste (limiti di frequenza)

type Fetch = typeof fetch;

export function createYahooSource(fetchImpl: Fetch = fetch): PriceSource {
  let lastCall = 0;

  async function getJson(url: string): Promise<unknown> {
    const wait = lastCall + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCall = Date.now();
    let response: Response;
    try {
      response = await fetchImpl(url, { headers: HEADERS });
    } catch {
      throw new PriceSourceError('Rete non raggiungibile.');
    }
    if (response.status === 429) {
      throw new PriceSourceError('Troppe richieste a Yahoo: riprova tra qualche minuto.', true);
    }
    if (!response.ok && response.status !== 404) {
      throw new PriceSourceError(`Yahoo ha risposto con errore ${response.status}.`);
    }
    try {
      return await response.json();
    } catch {
      throw new PriceSourceError('Risposta di Yahoo non leggibile.');
    }
  }

  function chart(symbol: string, query: string): Promise<PricePoint[]> {
    return getJson(`${CHART_URL}/${encodeURIComponent(symbol)}?interval=1d&${query}`).then(parseChartResponse);
  }

  return {
    async searchByIsin(isin) {
      const json = await getJson(`${SEARCH_URL}?q=${encodeURIComponent(isin)}&quotesCount=10&newsCount=0`);
      return parseSearchResponse(json);
    },
    async latest(symbol) {
      const points = await chart(symbol, 'range=5d');
      const last = points[points.length - 1];
      if (!last) throw new PriceSourceError('Nessun prezzo recente disponibile.');
      return last;
    },
    async history(symbol, from) {
      const period1 = Math.floor(new Date(`${from}T00:00:00Z`).getTime() / 1000);
      const period2 = Math.floor(Date.now() / 1000);
      return chart(symbol, `period1=${period1}&period2=${period2}`);
    },
  };
}
