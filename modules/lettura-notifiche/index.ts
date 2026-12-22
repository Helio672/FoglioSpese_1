import { requireOptionalNativeModule } from 'expo';

import type { NotificaLetta } from '@/src/domain/notifiche';

type ModuloLetturaNotifiche = {
  haAccesso(): boolean;
  apriImpostazioni(): void;
  /** Notifiche presenti ora nella tendina, solo dei pacchetti richiesti. */
  leggi(pacchetti: string[]): Promise<NotificaLetta[]>;
};

/** `null` su iOS, web, Expo Go e nelle build precedenti all'aggiunta del modulo. */
export default requireOptionalNativeModule<ModuloLetturaNotifiche>('LetturaNotifiche');
