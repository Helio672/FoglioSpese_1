import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { exportExpenses } from '@/src/data/exportExpenses';
import { useAppDb } from '@/src/hooks/useAppDb';

/** Pulsante nell'intestazione della tab Spese. */
export function ExportButton() {
  const db = useAppDb();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const result = await exportExpenses(db);
      if (result.status === 'empty') {
        Alert.alert('Niente da esportare', 'Non ci sono ancora spese.');
      } else if (result.status === 'saved') {
        Alert.alert(
          'Export completato',
          `${result.count} ${result.count === 1 ? 'spesa salvata' : 'spese salvate'} in ${result.fileName}, nella cartella che hai scelto.`,
        );
      }
    } catch (err) {
      Alert.alert('Export non riuscito', err instanceof Error ? err.message : 'Errore sconosciuto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      onPress={run}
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
