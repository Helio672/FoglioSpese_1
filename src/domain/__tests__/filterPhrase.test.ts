import { periodPhrase } from '@/src/domain/filterPhrase';

describe('periodPhrase', () => {
  it('nomina il mese corrente senza anno', () => {
    expect(periodPhrase('current', '2026-12')).toBe('a dicembre');
  });

  it("usa 'ad' davanti ad aprile e agosto", () => {
    expect(periodPhrase('2026-04', '2026-12')).toBe('ad aprile');
    expect(periodPhrase('2026-08', '2026-12')).toBe('ad agosto');
  });

  it("aggiunge l'anno per i mesi di altri anni", () => {
    expect(periodPhrase('2025-12', '2026-01')).toBe('a dicembre 2025');
  });

  it('copre tutte le spese', () => {
    expect(periodPhrase('all', '2026-12')).toBe('da sempre');
  });
});
