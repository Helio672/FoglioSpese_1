# Import delle Spese storiche da un CSV esportato da Google Sheets

Le Spese già registrate in un foglio Google si importano scegliendo nell'app un file CSV (File → Scarica → .csv), con mappatura delle colonne, anteprima e controllo dei duplicati. Abbiamo scartato la lettura diretta dell'API di Google Sheets: richiederebbe OAuth o una chiave, e l'app non ha backend né un posto sicuro dove tenere le credenziali.

## Consequences

- Il foglio atteso ha le colonne Nome, Categoria, Importo, Data (`11/12/26`, importi `12,50`), ma la mappatura è scelta dall'utente. Il Nome diventa la nota della Spesa.
- Il foglio non ha Sottocategorie: ogni Spesa va nella Sottocategoria "Altro" della sua Categoria. Le Categorie mancanti e "Altro" vengono create.
- Il foglio non ha l'ora: le Spese importate sono alle 12:00.
- Un duplicato è una Spesa con stessa data, importo, Categoria e nota già presente. Righe identiche nel foglio restano valide se nell'app ce ne sono meno (due caffè uguali nello stesso giorno), quindi ripetere l'import è sicuro.
- Il salvataggio è un'unica transazione: o entrano tutte le righe valide o nessuna. Righe con data o importo illeggibili si saltano e si mostrano in anteprima.
- Aggiunge la dipendenza `expo-document-picker` (modulo nativo: serve una development build, Expo Go lo include).
