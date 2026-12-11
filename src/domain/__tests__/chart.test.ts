import { formatChartDate, niceScale, toChartData, xAxisLabels } from '@/src/domain/chart';

describe('toChartData', () => {
  it('restituisce null con meno di due punti', () => {
    expect(toChartData([])).toBeNull();
    expect(toChartData([{ date: '2026-01-01', valueCents: 100 }])).toBeNull();
  });

  it('mantiene i valori reali: è il grafico a sottrarre l’origine dell’asse', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: 505_700 },
      { date: '2026-01-02', valueCents: 612_000 },
    ]);
    expect(data?.offset).toBe(5000);
    expect(data?.max).toBe(1500);
    expect(data?.sections).toBe(3);
    expect(data?.values[0]).toBeCloseTo(5057);
    expect(data?.values[1]).toBeCloseTo(6120);
  });

  it('gestisce valori negativi e serie piatte', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: -5000 },
      { date: '2026-01-02', valueCents: -5000 },
    ]);
    expect(data).not.toBeNull();
    expect(data!.offset).toBeLessThanOrEqual(-50);
    expect(data!.max).toBeGreaterThan(0);
    expect(data!.values.every((v) => v - data!.offset >= 0 && v - data!.offset <= data!.max)).toBe(true);
  });
});

describe('toChartData con la libreria', () => {
  it('un valore di 1600 € resta a 1600 € sull’asse (offset sottratto una sola volta)', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: 100_000 },
      { date: '2026-01-02', valueCents: 160_000 },
    ])!;
    // gifted-charts disegna a `value - yAxisOffset` su un asse alto `max`.
    const drawn = data.values[1] - data.offset;
    expect(data.offset + drawn).toBe(1600);
    expect(drawn).toBeLessThanOrEqual(data.max);
  });
});

describe('niceScale', () => {
  it('usa passi tondi e contiene i dati', () => {
    for (const [min, max] of [[5057, 5390], [0, 123456], [-300, 20], [999, 1001], [0, 0]]) {
      const scale = niceScale(min, max);
      expect(scale.min).toBeLessThanOrEqual(min);
      expect(scale.max).toBeGreaterThanOrEqual(max);
      expect(Math.abs(scale.min % scale.step)).toBe(0);
      expect(Math.abs(scale.max % scale.step)).toBe(0);
      expect(scale.sections).toBeGreaterThanOrEqual(1);
    }
    expect(niceScale(5057, 5390)).toMatchObject({ min: 5000, max: 5400, step: 100 });
  });
});

describe('xAxisLabels', () => {
  const dates = Array.from({ length: 31 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`);

  it('mette poche etichette equidistanti, primo e ultimo punto inclusi', () => {
    const labels = xAxisLabels(dates, '1M');
    expect(labels.filter(Boolean)).toEqual(['1 mar', '11 mar', '21 mar', '31 mar']);
    expect(labels).toHaveLength(31);
  });

  it('usa mese e anno per 1A e per Tutto su più anni', () => {
    expect(xAxisLabels(['2025-06-01', '2026-06-01'], '1Y').filter(Boolean)).toEqual(['giu 25', 'giu 26']);
    expect(xAxisLabels(['2024-01-01', '2026-06-01'], 'ALL').filter(Boolean)).toEqual(['gen 24', 'giu 26']);
  });
});

describe('formatChartDate', () => {
  it('formatta in italiano', () => {
    expect(formatChartDate('2026-03-05')).toMatch(/5 mar\.? 2026/);
  });
});
