import { createYahooSource } from '@/src/data/priceSource/yahoo';

/** Un'unica istanza: condivide il limite di frequenza tra ricerca, "Aggiorna prezzo" e aggiornamento automatico. */
export const priceSource = createYahooSource();
