import { parseChartResponse, parseSearchResponse } from '../yahooParse';
import { createYahooSource } from '../yahoo';

// Fixture nel formato degli endpoint Yahoo (da riverificare col prototipo su dispositivo).
const searchFixture = {
  quotes: [
    { symbol: 'SWDA.MI', shortname: 'ISHARES CORE MSCI WORLD', longname: 'iShares Core MSCI World UCITS ETF', exchDisp: 'Milan', quoteType: 'ETF' },
    { symbol: 'EUNL.DE', shortname: 'ISHARES CORE MSCI WRLD', exchDisp: 'XETRA', exchange: 'GER' },
    { shortname: 'senza simbolo' },
  ],
  news: [],
};

const chartFixture = {
  chart: {
    result: [
      {
        meta: { currency: 'EUR', symbol: 'SWDA.MI', gmtoffset: 3600, exchangeTimezoneName: 'Europe/Rome' },
        timestamp: [1765267200, 1765353600, 1765440000, 1765526400],
        indicators: { quote: [{ close: [95.123, null, 96.5, 97.005] }] },
      },
    ],
    error: null,
  },
};

describe('parseSearchResponse', () => {
  it('elenca le borse con simbolo, nome e mercato', () => {
    expect(parseSearchResponse(searchFixture)).toEqual([
      { symbol: 'SWDA.MI', name: 'iShares Core MSCI World UCITS ETF', exchange: 'Milan' },
      { symbol: 'EUNL.DE', name: 'ISHARES CORE MSCI WRLD', exchange: 'XETRA' },
    ]);
  });

  it('rifiuta un formato inatteso', () => {
    expect(() => parseSearchResponse({ foo: 1 })).toThrow('non riconosciuta');
    expect(() => parseSearchResponse(null)).toThrow('non riconosciuta');
  });
});

describe('parseChartResponse', () => {
  it('converte le chiusure in centesimi e salta i giorni senza prezzo', () => {
    expect(parseChartResponse(chartFixture)).toEqual([
      { date: '2025-12-09', priceCents: 9512 },
      { date: '2025-12-11', priceCents: 9650 },
      { date: '2025-12-12', priceCents: 9701 },
    ]);
  });

  it('rifiuta valute diverse da EUR', () => {
    const gbp = { chart: { result: [{ ...chartFixture.chart.result[0], meta: { currency: 'GBp' } }] } };
    expect(() => parseChartResponse(gbp)).toThrow('Valuta non supportata');
  });

  it('segnala il simbolo inesistente', () => {
    const err = { chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } };
    expect(() => parseChartResponse(err)).toThrow('No data found');
  });

  it('rifiuta serie con lunghezze diverse', () => {
    const bad = { chart: { result: [{ meta: { currency: 'EUR' }, timestamp: [1], indicators: { quote: [{ close: [] }] } }] } };
    expect(() => parseChartResponse(bad)).toThrow('Formato dei prezzi');
  });
});

describe('createYahooSource', () => {
  const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

  it('latest restituisce l’ultimo prezzo', async () => {
    const source = createYahooSource(() => ok(chartFixture));
    await expect(source.latest('SWDA.MI')).resolves.toEqual({ date: '2025-12-12', priceCents: 9701 });
  });

  it('traduce errori di rete e 429 in PriceSourceError', async () => {
    await expect(createYahooSource(() => Promise.reject(new Error('x'))).latest('A')).rejects.toThrow('Rete non raggiungibile');
    const limited = () => Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) } as Response);
    await expect(createYahooSource(limited).searchByIsin('IE00BK5BQT80')).rejects.toThrow('Troppe richieste');
  });
});
