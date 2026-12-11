import { formatChartDate, toChartData } from '@/src/domain/chart';

describe('toChartData', () => {
  it('restituisce null con meno di due punti', () => {
    expect(toChartData([])).toBeNull();
    expect(toChartData([{ date: '2026-01-01', valueCents: 100 }])).toBeNull();
  });

  it('trasla i valori sul minimo e li converte in euro', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: 100_050 },
      { date: '2026-01-02', valueCents: 101_000 },
    ]);
    expect(data).toEqual({
      values: [0.5, 10],
      dates: ['2026-01-01', '2026-01-02'],
      offset: 1000,
      max: 10,
    });
  });

  it('gestisce valori negativi e serie piatte', () => {
    const data = toChartData([
      { date: '2026-01-01', valueCents: -5000 },
      { date: '2026-01-02', valueCents: -5000 },
    ]);
    expect(data?.offset).toBe(-50);
    expect(data?.values).toEqual([0, 0]);
    expect(data?.max).toBe(1);
  });
});

describe('formatChartDate', () => {
  it('formatta in italiano', () => {
    expect(formatChartDate('2026-03-05')).toMatch(/5 mar\.? 2026/);
  });
});
