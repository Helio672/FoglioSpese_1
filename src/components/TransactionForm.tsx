import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { Chips } from '@/src/components/Chips';
import { DateField } from '@/src/components/DateField';
import { SelectField } from '@/src/components/SelectField';
import type { TransactionInput } from '@/src/data/transactionRepository';
import { todayDateString } from '@/src/domain/balances';
import { checkSale, heldQuantity } from '@/src/domain/investments';
import { parseLocalDateTime } from '@/src/domain/datetime';
import { centsToInput, formatQuantity, parseEuroToCents, parseQuantity } from '@/src/domain/money';
import type { Instrument, Transaction, TransactionKind } from '@/src/domain/types';

type Props = {
  accountId: string;
  instruments: Instrument[];
  transactions: Transaction[];
  onSubmit: (input: TransactionInput) => Promise<void>;
  /** Movimento da modificare; senza, il form crea un nuovo Movimento. */
  initial?: Transaction | null;
};

const KINDS: { value: TransactionKind; label: string }[] = [
  { value: 'buy', label: 'Acquisto' },
  { value: 'sell', label: 'Vendita' },
  { value: 'income', label: 'Provento' },
];

export function TransactionForm({ accountId, instruments, transactions, onSubmit, initial }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const router = useRouter();
  const [kind, setKind] = useState<TransactionKind>(initial?.kind ?? 'buy');
  const [instrumentId, setInstrumentId] = useState(initial?.instrumentId ?? instruments[0]?.id ?? '');
  const [quantity, setQuantity] = useState(initial?.quantity != null ? String(initial.quantity).replace('.', ',') : '');
  const [unitPrice, setUnitPrice] = useState(initial?.unitPriceCents != null ? centsToInput(initial.unitPriceCents) : '');
  const [fees, setFees] = useState(initial && initial.feesCents > 0 ? centsToInput(initial.feesCents) : '');
  const [amount, setAmount] = useState(initial?.amountCents != null ? centsToInput(initial.amountCents) : '');
  const [date, setDate] = useState(() => (initial ? parseLocalDateTime(`${initial.date}T00:00:00`) : new Date()));
  const [note, setNote] = useState(initial?.note ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = useMemo(
    () => instruments.map((instrument) => ({ label: instrument.name, value: instrument.id })),
    [instruments],
  );
  const selectedId = instrumentId || instruments[0]?.id || '';
  const dateString = todayDateString(date);
  const held = selectedId ? heldQuantity(
        transactions.filter((t) => t.id !== initial?.id),
        accountId,
        selectedId,
        dateString,
      ) : 0;

  async function handleSave() {
    setFormError(null);
    if (!selectedId) {
      setFormError('Crea prima uno strumento.');
      return;
    }
    let input: TransactionInput;
    if (kind === 'income') {
      const cents = parseEuroToCents(amount);
      if (cents == null) {
        setFormError("Inserisci l'importo incassato in euro (es. 12,50).");
        return;
      }
      input = { accountId, instrumentId: selectedId, kind, date: dateString, amountCents: cents, note };
    } else {
      const qty = parseQuantity(quantity);
      if (qty == null) {
        setFormError('Inserisci una quantità maggiore di zero (es. 12,5).');
        return;
      }
      const priceCents = parseEuroToCents(unitPrice);
      if (priceCents == null) {
        setFormError('Inserisci il prezzo unitario in euro (es. 98,40).');
        return;
      }
      const feesCents = fees.trim() ? parseEuroToCents(fees, { allowZero: true }) : 0;
      if (feesCents == null) {
        setFormError('Le commissioni devono essere un importo in euro (es. 1,50).');
        return;
      }
      if (kind === 'sell') {
        const check = checkSale(
          transactions,
          { accountId, instrumentId: selectedId, date: dateString, quantity: qty },
          initial?.id,
        );
        if (!check.ok) {
          setFormError(check.message);
          return;
        }
      }
      input = {
        accountId,
        instrumentId: selectedId,
        kind,
        date: dateString,
        quantity: qty,
        unitPriceCents: priceCents,
        feesCents,
        note,
      };
    }
    setSaving(true);
    try {
      await onSubmit(input);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Salvataggio non riuscito.');
    } finally {
      setSaving(false);
    }
  }

  const inputStyle = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: colors.muted }]}>Operazione</Text>
        <Chips options={KINDS} value={kind} onChange={setKind} />

        {instruments.length === 0 ? (
          <Text style={{ color: colors.muted, marginTop: 8 }}>Non ci sono ancora strumenti.</Text>
        ) : (
          <SelectField label="Strumento" selectedValue={selectedId} onValueChange={setInstrumentId} options={options} />
        )}
        <Pressable
          onPress={() => router.push('/patrimonio/strumento/nuovo')}
          accessibilityRole="button"
          style={styles.link}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>+ Nuovo strumento</Text>
        </Pressable>

        {kind === 'income' ? (
          <>
            <Text style={[styles.label, { color: colors.muted }]}>Importo incassato (EUR)</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.muted}
              style={inputStyle}
            />
          </>
        ) : (
          <>
            <Text style={[styles.label, { color: colors.muted }]}>Quantità</Text>
            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={inputStyle}
            />
            {kind === 'sell' && selectedId ? (
              <Text style={[styles.hint, { color: colors.muted }]}>
                Detenuta in questo conto alla data: {formatQuantity(held)}
              </Text>
            ) : null}
            <Text style={[styles.label, { color: colors.muted }]}>Prezzo unitario (EUR)</Text>
            <TextInput
              value={unitPrice}
              onChangeText={setUnitPrice}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.muted}
              style={inputStyle}
            />
            <Text style={[styles.label, { color: colors.muted }]}>Commissioni (EUR, facoltative)</Text>
            <TextInput
              value={fees}
              onChangeText={setFees}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.muted}
              style={inputStyle}
            />
          </>
        )}

        <DateField label="Data" value={date} onChange={setDate} />

        <Text style={[styles.label, { color: colors.muted }]}>Nota (facoltativa)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholderTextColor={colors.muted}
          style={inputStyle}
        />

        {formError ? <Text style={{ color: colors.danger, fontSize: 13 }}>{formError}</Text> : null}

        <Pressable
          onPress={() => {
            void handleSave();
          }}
          disabled={saving}
          accessibilityRole="button"
          style={[styles.save, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}>
          <Text style={styles.saveText}>{saving ? 'Salvataggio…' : initial ? 'Salva modifiche' : 'Salva movimento'}</Text>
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
  link: { minHeight: 44, justifyContent: 'center' },
  save: { marginTop: 16, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
