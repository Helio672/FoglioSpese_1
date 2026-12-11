import { formatChartDate, niceScale, toChartData, xAxisLabels } from '@/src/domain/chart';

describe('toChartData', () => {
  it('restituisce null con meno di due punti', () => {
    expect(toChartData([])).toBeNull();
    expect(toChartData([{ date: '2026-01-01', valueCents: 100 }])).toBeNull();
  });

  it('trasla i valori su un asse con estremi tondi', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: 505_700 },
      { date: '2026-01-02', valueCents: 612_000 },
    ]);
    expect(data?.offset).toBe(5000);
    expect(data?.max).toBe(1500);
    expect(data?.sections).toBe(3);
    expect(data?.values[0]).toBeCloseTo(57);
    expect(data?.values[1]).toBeCloseTo(1120);
  });

  it('gestisce valori negativi e serie piatte', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: -5000 },
      { date: '2026-01-02', valueCents: -5000 },
    ]);
    expect(data).not.toBeNull();
    expect(data!.offset).toBeLessThanOrEqual(-50);
    expect(data!.max).toBeGreaterThan(0);
    expect(data!.values.every((v) => v >= 0 && v <= data!.max)).toBe(true);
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
