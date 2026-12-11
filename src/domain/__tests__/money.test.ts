import { centsToInput, parseEuroToCents, parseQuantity } from '@/src/domain/money';

describe('parseEuroToCents', () => {
  it('converte euro con virgola in centesimi', () => {
    expect(parseEuroToCents('12,34')).toBe(1234);
  });

  it('accetta il punto e gli importi interi', () => {
    expect(parseEuroToCents('7.5')).toBe(750);
    expect(parseEuroToCents('10')).toBe(1000);
  });

  it('ignora gli spazi', () => {
    expect(parseEuroToCents(' 1 234,50 ')).toBe(123450);
  });

  it('rifiuta zero, negativi, più di due decimali e testo', () => {
    expect(parseEuroToCents('0')).toBeNull();
    expect(parseEuroToCents('-5')).toBeNull();
    expect(parseEuroToCents('1,234')).toBeNull();
    expect(parseEuroToCents('abc')).toBeNull();
    expect(parseEuroToCents('')).toBeNull();
  });

  it('è l\'inverso di centsToInput', () => {
    expect(parseEuroToCents(centsToInput(1999))).toBe(1999);
  });
});

describe('parseEuroToCents con allowZero', () => {
  it('rifiuta lo zero di default e lo accetta se richiesto', () => {
    expect(parseEuroToCents('0')).toBeNull();
    expect(parseEuroToCents('0,00', { allowZero: true })).toBe(0);
    expect(parseEuroToCents('12,50', { allowZero: true })).toBe(1250);
    expect(parseEuroToCents('-1', { allowZero: true })).toBeNull();
  });
});

describe('parseQuantity', () => {
  it('accetta interi e decimali con virgola o punto', () => {
    expect(parseQuantity('12')).toBe(12);
    expect(parseQuantity('12,5')).toBe(12.5);
    expect(parseQuantity(' 0.25 ')).toBe(0.25);
  });

  it('rifiuta zero, negativi, testo e troppi decimali', () => {
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('-1')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('1,123456789')).toBeNull();
  });
});
