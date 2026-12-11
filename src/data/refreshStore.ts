import Storage from 'expo-sqlite/kv-store';

import type { RefreshStore } from '@/src/data/priceRefresh';

const KEY = 'prices.lastRefreshDate';

/** Ultimo aggiornamento automatico, salvato nella memoria chiave-valore di expo-sqlite. */
export const kvRefreshStore: RefreshStore = {
  getLastRefreshDate: () => Storage.getItemSync(KEY),
  setLastRefreshDate: (date) => Storage.setItemSync(KEY, date),
};
