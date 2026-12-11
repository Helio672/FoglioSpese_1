import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { DateField } from '@/src/components/DateField';
import { todayDateString } from '@/src/domain/balances';
import { parseEuroToCents } from '@/src/domain/money';

type Props = { onSubmit: (input: { date: string; priceCents: number }) => Promise<void> };

/** Inserimento manuale di una Quotazione (prezzo unitario a una data). */
export function PriceEntry({ onSubmit }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [price, setPrice] = useState('');
  const [date, setDate] = useState(() => new Date());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setFormError(null);
    const cents = parseEuroToCents(price);
    if (cents == null) {
      setFormError('Inserisci un prezzo in euro maggiore di zero (es. 98,40).');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ date: todayDateString(date), priceCents: cents });
      setPrice('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Salvataggio non riuscito.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: colors.muted }]}>Nuova quotazione manuale</Text>
      <Text style={[styles.label, { color: colors.muted }]}>Prezzo unitario (EUR)</Text>
      <TextInput
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        placeholder="0,00"
        placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
      />
      <DateField label="Data" value={date} onChange={setDate} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        Una quotazione nello stesso giorno sostituisce quella già inserita.
      </Text>
      {formError ? <Text style={{ color: colors.danger, fontSize: 13 }}>{formError}</Text> : null}
      <Pressable
        onPress={() => {
          void handleSave();
        }}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel="Salva quotazione"
        style={[styles.save, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}>
        <Text style={styles.saveText}>{saving ? 'Salvataggio…' : 'Salva quotazione'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  title: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  save: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
