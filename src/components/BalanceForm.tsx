import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { todayDateString } from '@/src/domain/balances';
import { formatDateIt } from '@/src/domain/datetime';
import { parseEuroToCents } from '@/src/domain/money';

type Props = {
  isLiability: boolean;
  onSubmit: (input: { date: string; amountCents: number; note: string }) => Promise<void>;
};

function toDateString(date: Date): string {
  return todayDateString(date);
}

export function BalanceForm({ isLiability, onSubmit }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date());
  const [showCalendar, setShowCalendar] = useState(false);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function onDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setShowCalendar(false);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    setDate(selected);
  }

  async function handleSave() {
    setFormError(null);
    const cents = parseEuroToCents(amount, { allowZero: true });
    if (cents == null) {
      setFormError('Inserisci un importo in euro (es. 1250,00). Zero è ammesso.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ date: toDateString(date), amountCents: cents, note });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Salvataggio non riuscito.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: colors.muted }]}>
          {isLiability ? 'Debito residuo (EUR)' : 'Saldo (EUR)'}
        </Text>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0,00"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
        />

        <Text style={[styles.label, { color: colors.muted }]}>Data</Text>
        <Pressable
          onPress={() => setShowCalendar(true)}
          style={[styles.input, { borderColor: colors.border, backgroundColor: colors.card, justifyContent: 'center' }]}>
          <Text style={{ color: colors.text, fontSize: 16 }}>{formatDateIt(date)}</Text>
        </Pressable>
        {showCalendar ? (
          <DateTimePicker value={date} mode="date" display="calendar" onChange={onDateChange} />
        ) : null}
        <Text style={[styles.hint, { color: colors.muted }]}>
          Un nuovo saldo nello stesso giorno sostituisce quello già inserito.
        </Text>

        <Text style={[styles.label, { color: colors.muted }]}>Nota (facoltativa)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="es. dopo lo stipendio"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
        />

        {formError ? <Text style={[styles.error, { color: colors.danger }]}>{formError}</Text> : null}

        <Pressable
          onPress={() => {
            void handleSave();
          }}
          disabled={saving}
          style={[styles.save, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}>
          <Text style={styles.saveText}>{saving ? 'Salvataggio…' : 'Salva saldo'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: 40 },
  label: { marginTop: 8, fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  hint: { fontSize: 12 },
  error: { fontSize: 13 },
  save: { marginTop: 16, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
