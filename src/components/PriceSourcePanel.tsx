import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { createYahooSource } from '@/src/data/priceSource/yahoo';
import type { SymbolCandidate } from '@/src/data/priceSource/types';
import { saveFetchedPrices } from '@/src/data/priceRepository';
import { setPriceSymbol } from '@/src/data/instrumentRepository';
import { useAppDb } from '@/src/hooks/useAppDb';
import type { Instrument } from '@/src/domain/types';

const source = createYahooSource();

/** Simbolo dello Strumento + azioni "Cerca simbolo" e "Aggiorna prezzo" (Fonte Yahoo). */
export function PriceSourcePanel({ instrument }: { instrument: Instrument }) {
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const [symbol, setSymbol] = useState(instrument.priceSymbol ?? '');
  const [candidates, setCandidates] = useState<SymbolCandidate[] | null>(null);
  const [busy, setBusy] = useState<'search' | 'update' | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function run(kind: 'search' | 'update', action: () => Promise<string | void>) {
    setBusy(kind);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text, error: false });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Operazione non riuscita.', error: true });
    } finally {
      setBusy(null);
    }
  }

  const search = () =>
    run('search', async () => {
      if (!instrument.isin) throw new Error("Serve l'ISIN per cercare il simbolo.");
      const found = await source.searchByIsin(instrument.isin);
      setCandidates(found);
      if (found.length === 0) return 'Nessuna borsa trovata per questo ISIN. Puoi scrivere il simbolo a mano.';
    });

  const update = () =>
    run('update', async () => {
      const current = symbol.trim();
      if (!current) throw new Error('Scegli o scrivi prima un simbolo.');
      const latest = await source.latest(current);
      await saveFetchedPrices(db, instrument.id, [latest]);
      return `Prezzo aggiornato (${latest.date}).`;
    });

  async function choose(candidate: SymbolCandidate) {
    setSymbol(candidate.symbol);
    setCandidates(null);
    await setPriceSymbol(db, instrument.id, candidate.symbol);
  }

  const button = [styles.button, { borderColor: colors.accent }];
  return (
    <View style={styles.box}>
      <Text style={[styles.label, { color: colors.muted }]}>Simbolo (Yahoo Finance)</Text>
      <TextInput
        value={symbol}
        onChangeText={setSymbol}
        onEndEditing={() => {
          void setPriceSymbol(db, instrument.id, symbol).catch(() => undefined);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="es. SWDA.MI"
        placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
      />
      <View style={styles.actions}>
        <Pressable onPress={() => void search()} disabled={busy !== null} accessibilityRole="button" style={button}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>Cerca simbolo</Text>
        </Pressable>
        <Pressable onPress={() => void update()} disabled={busy !== null} accessibilityRole="button" style={button}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>Aggiorna prezzo</Text>
        </Pressable>
        {busy ? <ActivityIndicator color={colors.accent} /> : null}
      </View>
      {candidates?.map((candidate) => (
        <Pressable
          key={candidate.symbol}
          onPress={() => void choose(candidate)}
          accessibilityRole="button"
          style={[styles.candidate, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{candidate.symbol}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {candidate.exchange ? `${candidate.exchange} · ` : ''}
            {candidate.name}
          </Text>
        </Pressable>
      ))}
      {message ? (
        <Text style={{ color: message.error ? colors.danger : colors.muted, fontSize: 13 }}>
          {message.error ? `${message.text} Resta valida l'ultima quotazione nota.` : message.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: 8 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 48 },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  button: { borderWidth: 1, borderRadius: 10, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  candidate: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 2 },
});
