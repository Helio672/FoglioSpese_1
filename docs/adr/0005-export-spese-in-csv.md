# Export delle Spese in CSV

Dalla tab Spese si salvano tutte le Spese in un file CSV, in una cartella scelta con il selettore di sistema la prima volta e poi ricordata (`export-folder.txt` nella cartella documenti dell'app). Il selettore di Android non ha un tasto di chiusura e l'app non può aggiungerlo, quindi si apre il meno possibile. Abbiamo scartato `expo-sharing` (menu "Condividi"): è un modulo nativo che l'APK installato non contiene, mentre `expo-file-system` arriva già con `expo`, quindi l'export si distribuisce con un aggiornamento OTA.

## Consequences

- Colonne: Data, Nome, Categoria, Importo, Sottocategoria, Ora, separate da `;`. L'import rilegge le prime quattro: reimportando, le Spese finiscono nella Sottocategoria "Altro" alle 12:00.
- Non è un backup completo: il Patrimonio resta fuori.
- Android non permette di scegliere la cartella Download principale né la radice della memoria: serve un'altra cartella (es. Documenti) o una sottocartella.
