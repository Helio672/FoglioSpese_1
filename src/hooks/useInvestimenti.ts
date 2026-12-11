import { getInstrument, listInstruments } from '@/src/data/instrumentRepository';
import { listAllPrices, listPrices } from '@/src/data/priceRepository';
import { listAllTransactions, listTransactions } from '@/src/data/transactionRepository';
import type { Instrument, Price, Transaction } from '@/src/domain/types';
import { useDbQuery } from '@/src/hooks/useDbQuery';

const NO_ITEMS: never[] = [];

export function useStrumenti() {
  return useDbQuery<Instrument[]>(listInstruments, NO_ITEMS, 'Impossibile caricare gli strumenti.');
}

export function useStrumento(id: string | undefined) {
  return useDbQuery<Instrument | null>(
    async (db) => (id ? getInstrument(db, id) : null),
    null,
    'Impossibile caricare lo strumento.',
    id,
  );
}

export function useMovimentiConto(accountId: string | undefined) {
  return useDbQuery<Transaction[]>(
    async (db) => (accountId ? listTransactions(db, accountId) : []),
    NO_ITEMS,
    'Impossibile caricare i movimenti.',
    accountId,
  );
}

/** Movimenti di tutti i Conti, per il Net worth. */
export function useTuttiIMovimenti() {
  return useDbQuery<Transaction[]>(listAllTransactions, NO_ITEMS, 'Impossibile caricare i movimenti.');
}

export function useQuotazioniStrumento(instrumentId: string | undefined) {
  return useDbQuery<Price[]>(
    async (db) => (instrumentId ? listPrices(db, instrumentId) : []),
    NO_ITEMS,
    'Impossibile caricare le quotazioni.',
    instrumentId,
  );
}

export function useTutteLeQuotazioni() {
  return useDbQuery<Price[]>(listAllPrices, NO_ITEMS, 'Impossibile caricare le quotazioni.');
}
