import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import {
  exportExpenses,
  exportToNewFolder,
  forgetExportFolder,
  type ExportResult,
} from '@/src/data/exportExpenses';
import { useAppDb } from '@/src/hooks/useAppDb';

/** Pulsante nell'intestazione della tab Spese. */
export function ExportButton() {
  const db = useAppDb();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const [busy, setBusy] = useState(false);

  function report(result: ExportResult) {
    if (result.status === 'empty') {
      Alert.alert('Niente da esportare', 'Non ci sono ancora spese.');
    } else if (result.status === 'needs-folder') {
      // Il selettore di Android non ha un tasto per chiuderlo: si avvisa prima di aprirlo.
      Alert.alert(
        'Scegli la cartella',
        'Si apre il selettore di Android: entra in una cartella (es. Documenti) e conferma. La scegli solo questa volta.',
        [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Scegli', onPress: () => void run(exportToNewFolder) },
        ],
      );
    } else if (result.status === 'saved') {
      Alert.alert(
        'Export completato',
        `${result.count} ${result.count === 1 ? 'spesa salvata' : 'spese salvate'} in ${result.fileName}, nella cartella che hai scelto.`,
        [
          // La nuova cartella si sceglie al prossimo export.
          { text: 'Cambia cartella', onPress: forgetExportFolder },
          { text: 'OK' },
        ],
      );
    }
  }

  async function run(action: typeof exportExpenses) {
    setBusy(true);
    try {
      report(await action(db));
    } catch (err) {
      Alert.alert('Export non riuscito', err instanceof Error ? err.message : 'Errore sconosciuto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      onPress={() => void run(exportExpenses)}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Esporta tutte le spese in CSV"
      style={[styles.button, { opacity: busy ? 0.5 : 1 }]}>
      <Text style={[styles.text, { color: colors.accent }]}>Esporta CSV</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  text: { fontWeight: '700' },
});
