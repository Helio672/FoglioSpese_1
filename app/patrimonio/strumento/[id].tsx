import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { InstrumentForm } from '@/src/components/InstrumentForm';
import { PriceEntry } from '@/src/components/PriceEntry';
import { PriceSourcePanel } from '@/src/components/PriceSourcePanel';
import { updateInstrument } from '@/src/data/instrumentRepository';
import { deletePrice, saveManualPrice } from '@/src/data/priceRepository';
import { formatDateIt } from '@/src/domain/datetime';
import { formatEuroFromCents } from '@/src/domain/money';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useQuotazioniStrumento, useStrumento } from '@/src/hooks/useInvestimenti';

export default function StrumentoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const strumento = useStrumento(id);
  const quotazioni = useQuotazioniStrumento(id);

  if (strumento.loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  const item = strumento.data;
  if (strumento.error || !item) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{strumento.error ?? 'Strumento non trovato.'}</Text>
      </View>
    );
  }

  function confirmDelete(date: string) {
    Alert.alert('Elimina quotazione', `Vuoi eliminare la quotazione del ${formatDateIt(`${date}T00:00:00`)}?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: () => {
          void deletePrice(db, item!.id, date).catch((err: unknown) => {
            Alert.alert('Eliminazione non riuscita', err instanceof Error ? err.message : 'Riprova.');
          });
        },
      },
    ]);
  }

  const latest = quotazioni.data[0];
  const header = (
    <View style={styles.header}>
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>Ultima quotazione</Text>
      <Text style={[styles.current, { color: colors.text }]}>
        {latest ? formatEuroFromCents(latest.priceCents) : 'Nessuna quotazione'}
      </Text>
      {latest ? (
        <Text style={{ color: colors.muted }}>del {formatDateIt(`${latest.date}T00:00:00`)}</Text>
      ) : null}
      <PriceSourcePanel instrument={item} />
      <PriceEntry
        onSubmit={async ({ date, priceCents }) => {
          await saveManualPrice(db, { instrumentId: item.id, date, priceCents });
        }}
      />
      {quotazioni.error ? <Text style={{ color: colors.danger }}>{quotazioni.error}</Text> : null}
      {quotazioni.data.length > 0 ? (
        <Text style={[styles.sectionLabel, { color: colors.muted }]}>Storico quotazioni</Text>
      ) : null}
      {quotazioni.data.map((price) => (
        <Pressable
          key={price.date}
          onLongPress={() => confirmDelete(price.date)}
          accessibilityHint="Tieni premuto per eliminare"
          style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 15 }}>{formatDateIt(`${price.date}T00:00:00`)}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {price.source === 'manual' ? 'Manuale' : 'Yahoo Finance'}
            </Text>
          </View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
            {formatEuroFromCents(price.priceCents)}
          </Text>
        </Pressable>
      ))}
      {quotazioni.data.length > 0 ? (
        <Text style={{ color: colors.muted, fontSize: 12 }}>Tieni premuta una quotazione per eliminarla.</Text>
      ) : null}
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>Anagrafica</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <InstrumentForm
        header={header}
        initial={item}
        submitLabel="Salva"
        onSubmit={async (input) => {
          await updateInstrument(db, item.id, input);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { gap: 8, marginBottom: 4 },
  sectionLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: 8 },
  current: { fontSize: 28, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 52,
  },
});
