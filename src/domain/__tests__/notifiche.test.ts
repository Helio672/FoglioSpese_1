import { FONTI, rilevaMovimenti, statoMovimenti, type NotificaLetta } from '@/src/domain/notifiche';

const [WALLET, PAYPAL, INTESA, FINECO] = FONTI.map((f) => f.pacchetto);
const T = new Date(2026, 11, 22, 10, 30).getTime();
const MINUTO = 60_000;

// Testi inventati: non ci sono ancora esempi reali delle quattro app.
function notifica(pacchetto: string, titolo: string, testo: string, ricevutaIl = T): NotificaLetta {
  return { pacchetto, titolo, testo, ricevutaIl };
}

describe('rilevaMovimenti', () => {
  it.each([
    [WALLET, 'Esselunga', '12,40 € con Visa ••1234', 1240, 'Esselunga'],
    [PAYPAL, 'PayPal', 'Hai pagato 9,99 € a Netflix.', 999, 'Netflix'],
    [INTESA, 'Intesa Sanpaolo', 'Pagamento di EUR 1.234,50 presso IKEA CARUGATE con carta *1234.', 123450, 'IKEA CARUGATE'],
    [FINECO, 'Fineco', 'Addebito di €35.00 presso Q8, il 22/12', 3500, 'Q8'],
  ])('riconosce un pagamento da %s', (pacchetto, titolo, testo, cents, esercente) => {
    const [movimento] = rilevaMovimenti([notifica(pacchetto, titolo, testo)]).movimenti;
    expect(movimento).toMatchObject({
      importoCents: cents,
      esercente,
      occurredAt: '2026-12-22T10:30:00',
    });
  });

  it.each([
    'Hai ricevuto un pagamento di 20,00 € da Mario',
    'Rimborso di 20,00 € per il tuo acquisto',
    'Accredito di 1.500,00 € sul conto',
    'Pagamento di 20,00 € rifiutato',
    'Autorizza il pagamento di 20,00 €',
    'Codice di sicurezza 123456 per il pagamento di 20,00 €',
  ])('ignora "%s"', (testo) => {
    const risultato = rilevaMovimenti([notifica(INTESA, 'Banca', testo)]);
    expect(risultato).toEqual({ movimenti: [], nonRiconosciute: [] });
  });

  it('non scambia il saldo per l’importo pagato', () => {
    const [movimento] = rilevaMovimenti([
      notifica(FINECO, 'Fineco', 'Pagamento carta. Saldo disponibile 900,00 €. Importo 12,00 €'),
    ]).movimenti;
    expect(movimento.importoCents).toBe(1200);
  });

  it('unisce lo stesso pagamento notificato da due Fonti', () => {
    const { movimenti } = rilevaMovimenti([
      notifica(INTESA, 'Banca', 'Pagamento di 12,40 € presso ESSELUNGA SPA', T + 2 * MINUTO),
      notifica(WALLET, 'Esselunga', '12,40 € con Visa ••1234'),
    ]);
    expect(movimenti).toHaveLength(1);
    expect(movimenti[0]).toMatchObject({
      esercente: 'Esselunga',
      fonti: ['Google Wallet', 'Intesa Sanpaolo'],
    });
  });

  it('tiene separati due pagamenti uguali della stessa Fonte', () => {
    const { movimenti } = rilevaMovimenti([
      notifica(WALLET, 'Bar', '1,20 € con Visa ••1234'),
      notifica(WALLET, 'Bar', '1,20 € con Visa ••1234', T + 3 * MINUTO),
    ]);
    expect(movimenti).toHaveLength(2);
  });

  it('scarta le altre app e segnala i formati sconosciuti delle Fonti', () => {
    const risultato = rilevaMovimenti([
      notifica('com.whatsapp', 'Anna', 'Ti devo 5 € per il pagamento'),
      notifica(PAYPAL, 'PayPal', 'Novità nel tuo conto'),
    ]);
    expect(risultato.movimenti).toEqual([]);
    expect(risultato.nonRiconosciute).toEqual([{ fonte: 'PayPal', testo: 'PayPal\nNovità nel tuo conto' }]);
  });
});

describe('statoMovimenti', () => {
  const { movimenti } = rilevaMovimenti([notifica(WALLET, 'Bar', '1,20 € con Visa ••1234')]);
  const spesa = { id: 'e1', occurredAt: '2026-12-22T10:30:00', amountCents: 120 };

  it('riconosce ciò che è nuovo, già importato o simile a una Spesa a mano', () => {
    expect(statoMovimenti(movimenti, [], [])).toEqual(['nuovo']);
    expect(statoMovimenti(movimenti, [spesa], [])).toEqual(['simile']);
    expect(
      statoMovimenti(movimenti, [spesa], [{ impronta: movimenti[0].impronte[0], expenseId: 'e1' }]),
    ).toEqual(['importata']);
  });

  it('riconosce la notifica della banca arrivata dopo l’import da Wallet', () => {
    const banca = rilevaMovimenti([
      notifica(INTESA, 'Banca', 'Pagamento di 1,20 € presso BAR', T + 5 * MINUTO),
    ]).movimenti;
    const imports = [{ impronta: movimenti[0].impronte[0], expenseId: 'e1' }];
    expect(statoMovimenti(banca, [spesa], imports)).toEqual(['importata']);
  });
});
