import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { Chips } from '@/src/components/Chips';
import { INSTRUMENT_TYPES, isinRequired } from '@/src/domain/investments';
import type { Instrument, InstrumentType } from '@/src/domain/types';

type Props = {
  initial?: Instrument | null;
  submitLabel: string;
  /** Contenuto mostrato sopra i campi (es. le Quotazioni dello Strumento). */
  header?: ReactNode;
  onSubmit: (input: { name: string; instrumentType: InstrumentType; isin: string }) => Promise<void>;
};

export function InstrumentForm({ initial, submitLabel, header, onSubmit }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [name, setName] = useState(initial?.name ?? '');
  const [type, setType] = useState<InstrumentType>(initial?.instrumentType ?? 'etf');
  const [isin, setIsin] = useState(initial?.isin ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setFormError(null);
    setSaving(true);
    try {
      await onSubmit({ name, instrumentType: type, isin });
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
        {header}
        <Text style={[styles.label, { color: colors.muted }]}>Nome</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="es. iShares Core MSCI World"
          placeholderTextColor={colors.muted}
          style={inputStyle}
        />

        <Text style={[styles.label, { color: colors.muted }]}>Tipo</Text>
        <Chips
          options={INSTRUMENT_TYPES.map((item) => ({ value: item.type, label: item.label }))}
          value={type}
          onChange={setType}
        />

        <Text style={[styles.label, { color: colors.muted }]}>
          {isinRequired(type) ? 'ISIN' : 'ISIN (facoltativo)'}
        </Text>
        <TextInput
          value={isin}
          onChangeText={setIsin}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={14}
          placeholder="IE00B4L5Y983"
          placeholderTextColor={colors.muted}
          style={inputStyle}
        />
        <Text style={[styles.hint, { color: colors.muted }]}>
          12 caratteri con cifra di controllo. È univoco: lo stesso Strumento si usa in più Conti.
        </Text>

        {formError ? <Text style={{ color: colors.danger, fontSize: 13 }}>{formError}</Text> : null}

        <Pressable
          onPress={() => {
            void handleSave();
          }}
          disabled={saving}
          accessibilityRole="button"
          style={[styles.save, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}>
          <Text style={styles.saveText}>{saving ? 'Salvataggio…' : submitLabel}</Text>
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
  save: { marginTop: 16, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
