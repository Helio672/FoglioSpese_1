import { toLocalDateTimeString } from '@/src/domain/datetime';

export type NotificaLetta = {
  pacchetto: string;
  titolo?: string | null;
  testo?: string | null;
  testoEsteso?: string | null;
  righe?: string[] | null;
  /** Millisecondi dall'epoca. */
  ricevutaIl: number;
};

/** In ordine di preferenza: a parità di pagamento, vince la Fonte che dice meglio l'esercente. */
export const FONTI = [
  { nome: 'Google Wallet', pacchetto: 'com.google.android.apps.walletnfcrel' },
  { nome: 'PayPal', pacchetto: 'com.paypal.android.p2pmobile' },
  { nome: 'Intesa Sanpaolo', pacchetto: 'com.latuabancaperandroid' },
  { nome: 'Fineco', pacchetto: 'com.fineco.it' },
] as const;

const WALLET = FONTI[0].pacchetto;

export type Pagamento = {
  importoCents: number;
  esercente: string | null;
  prelievo: boolean;
};

export type MovimentoRilevato = Pagamento & {
  /** 'YYYY-MM-DDTHH:mm:00' locale, dall'ora di arrivo della notifica. */
  occurredAt: string;
  ricevutaIl: number;
  fonti: string[];
  testo: string;
  /** Una per ogni notifica che descrive questo pagamento. */
  impronte: string[];
};

export type NotificaNonRiconosciuta = { fonte: string; testo: string };

const NUMERO = String.raw`(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const VALUTA = String.raw`(?:€|EUR\b|euro\b)`;
const IMPORTO_RE = new RegExp(`${VALUTA}\\s*${NUMERO}|${NUMERO}\\s*${VALUTA}`, 'gi');

/** Messaggi che contengono un importo ma non sono un'uscita già avvenuta. */
const NON_USCITA_RE =
  /rifiutat|negat[oa]|non (?:è )?(?:andat|autorizzat|riuscit|eseguit|completat)|annullat|storn|rimbors|accredit|hai ricevuto|ricevuto (?:un|il) (?:pagamento|bonifico)|ti (?:ha|hanno) (?:inviato|pagato)|in entrata|a tuo favore|codice|\botp\b|\bautorizza\b|da autorizzare|\bconferma (?:il|la|l['’])|richiesta di (?:pagamento|denaro)|offerta|sconto|cashback|promo/i;

const USCITA_RE =
  /pagament|pagat|addebit|acquisto|spes[ao]|prelie|prelevat|bonifico|hai inviato|transazione|\bPOS\b/i;

const CARTA_RE = /carta|visa|mastercard|maestro|bancomat|••|\*{2,}/i;

/** Parole che, subito prima di un importo, dicono che non è quello pagato. */
const SALDO_RE = /(?:saldo|disponibilit[àa]|disponibile|residuo|plafond)[^\d€]{0,25}$/i;

function inCentesimi(numero: string): number | null {
  let pulito = numero.replace(/\s/g, '');
  if (pulito.includes(',')) {
    pulito = pulito.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(pulito)) {
    pulito = pulito.replace(/\./g, '');
  }
  const cents = Math.round(Number(pulito) * 100);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

function trovaImporto(testo: string): number | null {
  for (const match of testo.matchAll(IMPORTO_RE)) {
    if (SALDO_RE.test(testo.slice(0, match.index))) continue;
    const cents = inCentesimi(match[1] ?? match[2]);
    if (cents !== null) return cents;
  }
  return null;
}

const FINE_NOME = String.raw`(?=\s+(?:con|il|in data|alle|ore|tramite|per|del giorno|mediante)\b|\s*[;,(\n]|\.(?:\s|$)|\s+-\s|$)`;
const ESERCENTE_RE = [
  new RegExp(String.raw`(?:\bpresso|\ba favore di|\bin favore di|\bc\/o)\s+(.+?)${FINE_NOME}`, 'i'),
  new RegExp(String.raw`(?:€|EUR|euro|\d)\s+(?:a|da)\s+(.+?)${FINE_NOME}`, 'i'),
];

function trovaEsercente(notifica: NotificaLetta, testo: string): string | null {
  // Google Wallet mette l'esercente nel titolo e l'importo nel testo.
  const titolo = notifica.titolo?.trim();
  if (
    notifica.pacchetto === WALLET &&
    titolo &&
    trovaImporto(titolo) === null &&
    !/wallet|google|pagamento/i.test(titolo)
  ) {
    return titolo;
  }
  for (const re of ESERCENTE_RE) {
    const nome = re.exec(testo)?.[1]?.trim();
    if (nome) return nome.slice(0, 80);
  }
  return null;
}

/** Testi da analizzare: le notifiche raggruppate hanno un pagamento per riga. */
function testiDi(notifica: NotificaLetta): string[] {
  if (notifica.righe?.length) return notifica.righe;
  const corpo = notifica.testoEsteso || notifica.testo;
  return [[notifica.titolo, corpo].filter(Boolean).join('\n')];
}

/** `'ignorata'`: ha un importo ma non è un'uscita. `null`: formato non riconosciuto. */
export function leggiPagamento(
  notifica: NotificaLetta,
  testo: string,
): Pagamento | 'ignorata' | null {
  if (NON_USCITA_RE.test(testo)) return 'ignorata';
  const importoCents = trovaImporto(testo);
  const uscita =
    USCITA_RE.test(testo) || (notifica.pacchetto === WALLET && CARTA_RE.test(testo));
  if (importoCents === null || !uscita) return null;
  return {
    importoCents,
    esercente: trovaEsercente(notifica, testo),
    prelievo: /prelie|prelevat/i.test(testo),
  };
}

/** Entro questo intervallo, stesso importo da Fonti diverse è lo stesso pagamento. */
export const FINESTRA_DOPPIONI_MS = 15 * 60 * 1000;

export function rilevaMovimenti(notifiche: NotificaLetta[]): {
  movimenti: MovimentoRilevato[];
  nonRiconosciute: NotificaNonRiconosciuta[];
} {
  const priorita = (pacchetto: string) => FONTI.findIndex((f) => f.pacchetto === pacchetto);
  const ordinate = notifiche
    .filter((n) => priorita(n.pacchetto) >= 0)
    .sort((a, b) => priorita(a.pacchetto) - priorita(b.pacchetto) || a.ricevutaIl - b.ricevutaIl);

  const movimenti: MovimentoRilevato[] = [];
  const nonRiconosciute: NotificaNonRiconosciuta[] = [];

  for (const notifica of ordinate) {
    const fonte = FONTI[priorita(notifica.pacchetto)].nome;
    testiDi(notifica).forEach((testo, riga) => {
      const pagamento = leggiPagamento(notifica, testo);
      if (pagamento === 'ignorata') return;
      if (pagamento === null) {
        if (testo) nonRiconosciute.push({ fonte, testo });
        return;
      }
      const impronta = `${notifica.pacchetto}|${notifica.ricevutaIl}|${riga}|${pagamento.importoCents}`;
      const gemello = movimenti.find(
        (m) =>
          m.importoCents === pagamento.importoCents &&
          !m.fonti.includes(fonte) &&
          Math.abs(m.ricevutaIl - notifica.ricevutaIl) <= FINESTRA_DOPPIONI_MS,
      );
      if (gemello) {
        gemello.fonti.push(fonte);
        gemello.impronte.push(impronta);
        gemello.esercente ??= pagamento.esercente;
        gemello.prelievo ||= pagamento.prelievo;
        return;
      }
      movimenti.push({
        ...pagamento,
        occurredAt: toLocalDateTimeString(new Date(notifica.ricevutaIl)),
        ricevutaIl: notifica.ricevutaIl,
        fonti: [fonte],
        testo,
        impronte: [impronta],
      });
    });
  }

  movimenti.sort((a, b) => b.ricevutaIl - a.ricevutaIl);
  return { movimenti, nonRiconosciute };
}

export type SpesaEsistente = { id: string; occurredAt: string; amountCents: number };
export type ImportPrecedente = { impronta: string; expenseId: string };

/** `importata`: già salvata da qui. `simile`: c'è una Spesa a mano uguale nello stesso giorno. */
export type StatoMovimento = 'nuovo' | 'importata' | 'simile';

export function statoMovimenti(
  movimenti: MovimentoRilevato[],
  spese: SpesaEsistente[],
  importazioni: ImportPrecedente[],
): StatoMovimento[] {
  const impronteNote = new Set(importazioni.map((i) => i.impronta));
  const fontiPerSpesa = new Map<string, string[]>();
  for (const { impronta, expenseId } of importazioni) {
    const pacchetto = impronta.split('|')[0];
    const nome = FONTI.find((f) => f.pacchetto === pacchetto)?.nome ?? pacchetto;
    fontiPerSpesa.set(expenseId, [...(fontiPerSpesa.get(expenseId) ?? []), nome]);
  }
  const usate = new Set<string>();

  return movimenti.map((movimento) => {
    if (movimento.impronte.some((impronta) => impronteNote.has(impronta))) return 'importata';

    // La seconda notifica di un pagamento (es. la banca dopo Wallet) può arrivare a import fatto.
    const stessoPagamento = spese.find((spesa) => {
      const fonti = fontiPerSpesa.get(spesa.id);
      return (
        fonti !== undefined &&
        !usate.has(spesa.id) &&
        spesa.amountCents === movimento.importoCents &&
        !movimento.fonti.some((fonte) => fonti.includes(fonte)) &&
        Math.abs(new Date(spesa.occurredAt).getTime() - movimento.ricevutaIl) <= FINESTRA_DOPPIONI_MS
      );
    });
    if (stessoPagamento) {
      usate.add(stessoPagamento.id);
      return 'importata';
    }

    const aMano = spese.find(
      (spesa) =>
        !fontiPerSpesa.has(spesa.id) &&
        !usate.has(spesa.id) &&
        spesa.amountCents === movimento.importoCents &&
        spesa.occurredAt.slice(0, 10) === movimento.occurredAt.slice(0, 10),
    );
    if (aMano) {
      usate.add(aMano.id);
      return 'simile';
    }
    return 'nuovo';
  });
}
