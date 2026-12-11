import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { SelectField } from '@/src/components/SelectField';
import {
  importExpenses,
  listCategoriesWithSubs,
  listExpensesForDuplicateCheck,
} from '@/src/data/importRepository';
import {
  buildImportPlan,
  guessMapping,
  parseCsv,
  type ColumnMapping,
  type ExistingCategory,
  type ExistingExpense,
  type ImportField,
  type ParsedCsv,
} from '@/src/domain/csvImport';
import { formatDateIt } from '@/src/domain/datetime';
import { formatEuroFromCents } from '@/src/domain/money';
import { useAppDb } from '@/src/hooks/useAppDb';

const FIELD_LABELS: Record<ImportField, string> = {
  date: 'Data',
  amount: 'Importo',
  category: 'Categoria',
  note: 'Nome (diventa la nota)',
};
const PREVIEW_ROWS = 50;

export default function ImportaSpeseScreen() {
  const router = useRouter();
  const db = useAppDb();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];

  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [categories, setCategories] = useState<ExistingCategory[]>([]);
  const [existing, setExisting] = useState<ExistingExpense[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickFile() {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) {
        return;
      }
      setBusy(true);
      const asset = result.assets[0];
      const text = await (await fetch(asset.uri)).text();
      const parsed = parseCsv(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setError('Il file è vuoto o non è un CSV valido.');
        return;
      }
      const [cats, expenses] = await Promise.all([
        listCategoriesWithSubs(db),
        listExpensesForDuplicateCheck(db),
      ]);
      setCategories(cats);
      setExisting(expenses);
      setCsv(parsed);
      setMapping(guessMapping(parsed.headers));
      setFileName(asset.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile leggere il file.');
    } finally {
      setBusy(false);
    }
  }

  const mappingComplete = mapping !== null && mapping.date !== null && mapping.amount !== null && mapping.category !== null;
  const plan = useMemo(
    () =>
      csv && mapping && mappingComplete ? buildImportPlan(csv.rows, mapping, categories, existing) : null,
    [csv, mapping, mappingComplete, categories, existing],
  );

  async function runImport() {
    if (!plan) {
      return;
    }
    setBusy(true);
    try {
      const saved = await importExpenses(db, plan.rows);
      Alert.alert('Import completato', `${saved} spese importate.`, [
        { text: 'OK', onPress: () => router.dismissTo('/') },
      ]);
    } catch (err) {
      Alert.alert('Import non riuscito', `${err instanceof Error ? err.message : 'Errore sconosciuto.'}\nNon è stata salvata nessuna spesa.`);
    } finally {
      setBusy(false);
    }
  }

  const headerOptions = [
    { label: '— nessuna —', value: '' },
    ...(csv?.headers.map((header, index) => ({ label: header || `Colonna ${index + 1}`, value: String(index) })) ?? []),
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.container}>
      <Text style={{ color: colors.muted }}>
        In Google Sheets apri la scheda con le spese e scegli File → Scarica → Valori separati da virgola
        (.csv), poi selezionalo qui.
      </Text>

      <Pressable onPress={pickFile} disabled={busy} style={[styles.button, { backgroundColor: colors.accent }]}>
        <Text style={styles.buttonText}>{csv ? 'Scegli un altro file' : 'Scegli file CSV'}</Text>
      </Pressable>
      {busy ? <ActivityIndicator color={colors.accent} /> : null}
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      {csv && mapping ? (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>
            {fileName} · {csv.rows.length} righe
          </Text>
          {(Object.keys(FIELD_LABELS) as ImportField[]).map((field) => (
            <SelectField
              key={field}
              label={FIELD_LABELS[field]}
              selectedValue={mapping[field] === null ? '' : String(mapping[field])}
              onValueChange={(value) =>
                setMapping({ ...mapping, [field]: value === '' ? null : Number(value) })
              }
              options={headerOptions}
            />
          ))}
          {!mappingComplete ? (
            <Text style={{ color: colors.muted }}>Scegli le colonne di data, importo e categoria.</Text>
          ) : null}
        </>
      ) : null}

      {plan ? (
        <>
          <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.text }}>Da importare: {plan.counts.new}</Text>
            <Text style={{ color: colors.text }}>Già presenti (saltate): {plan.counts.duplicate}</Text>
            <Text style={{ color: plan.counts.error ? colors.danger : colors.text }}>
              Con errori (saltate): {plan.counts.error}
            </Text>
            {plan.newCategories.length > 0 ? (
              <Text style={{ color: colors.text }}>
                Nuove categorie da creare: {plan.newCategories.join(', ')}
              </Text>
            ) : null}
            <Text style={{ color: colors.muted }}>
              Ogni spesa va nella sottocategoria &quot;Altro&quot;, alle 12:00 del giorno indicato.
            </Text>
          </View>

          <Text style={[styles.heading, { color: colors.text }]}>
            Anteprima{plan.rows.length > PREVIEW_ROWS ? ` (prime ${PREVIEW_ROWS} righe)` : ''}
          </Text>
          {plan.rows.slice(0, PREVIEW_ROWS).map((row) => (
            <View
              key={row.line}
              style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, opacity: row.status === 'new' ? 1 : 0.6 }]}>
              {row.status === 'error' ? (
                <Text style={{ color: colors.danger }}>
                  Riga {row.line}: {row.error}
                </Text>
              ) : (
                <>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{row.categoryName}</Text>
                    <Text style={{ color: colors.muted }}>
                      {formatDateIt(row.date as string)}
                      {row.note ? ` · ${row.note}` : ''}
                      {row.status === 'duplicate' ? ' · già presente' : ''}
                    </Text>
                  </View>
                  <Text style={{ color: colors.text }}>{formatEuroFromCents(row.amountCents as number)}</Text>
                </>
              )}
            </View>
          ))}

          <Pressable
            onPress={runImport}
            disabled={busy || plan.counts.new === 0}
            style={[styles.button, { backgroundColor: colors.accent, opacity: busy || plan.counts.new === 0 ? 0.5 : 1 }]}>
            <Text style={styles.buttonText}>Importa {plan.counts.new} spese</Text>
          </Pressable>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 48 },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  summary: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 4 },
  row: { borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
