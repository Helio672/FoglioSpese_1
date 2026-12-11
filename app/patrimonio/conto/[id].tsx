import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { AccountForm } from '@/src/components/AccountForm';
import { archiveAccount, renameAccount } from '@/src/data/accountRepository';
import { deleteBalance } from '@/src/data/balanceRepository';
import { deleteTransaction } from '@/src/data/transactionRepository';
import { accountValueAt, todayDateString } from '@/src/domain/balances';
import { formatDateIt } from '@/src/domain/datetime';
import {
  computeHoldings,
  instrumentName,
  investmentValueAt,
  positionValues,
} from '@/src/domain/investments';
import { formatEuroFromCents, formatQuantity } from '@/src/domain/money';
import type { Transaction } from '@/src/domain/types';
import { useSaldiConto } from '@/src/hooks/useBalances';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useConto } from '@/src/hooks/useConti';
import {
  useMovimentiConto,
  useStrumenti,
  useTutteLeQuotazioni,
} from '@/src/hooks/useInvestimenti';

const KIND_LABEL = { buy: 'Acquisto', sell: 'Vendita', income: 'Provento' } as const;

function transactionAmountCents(t: Transaction): number {
  if (t.kind === 'income') {
    return t.amountCents ?? 0;
  }
  return Math.round((t.quantity ?? 0) * (t.unitPriceCents ?? 0));
}

export default function ModificaContoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const { item, loading, error } = useConto(id);
  const saldi = useSaldiConto(id);
  const movimenti = useMovimentiConto(id);
  const strumenti = useStrumenti();
  const quotazioni = useTutteLeQuotazioni();

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (error || !item) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{error ?? 'Conto non trovato.'}</Text>
      </View>
    );
  }

  const hasBalances = item.kind !== 'investment';
  const isLiability = item.kind === 'liability';
  const current = accountValueAt(saldi.items, todayDateString());

  function confirmDeleteBalance(balanceId: string, date: string) {
    Alert.alert('Elimina saldo', `Vuoi eliminare il saldo del ${formatDateIt(`${date}T00:00:00`)}?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: () => {
          void deleteBalance(db, item!.id, balanceId).catch((err: unknown) => {
            Alert.alert('Eliminazione non riuscita', err instanceof Error ? err.message : 'Riprova.');
          });
        },
      },
    ]);
  }

  const today = todayDateString();
  const investment = investmentValueAt(item.id, movimenti.data, quotazioni.data, today);
  const positions = positionValues(computeHoldings(movimenti.data, today), quotazioni.data, today);
  const investmentError = movimenti.error ?? strumenti.error ?? quotazioni.error;

  function confirmDeleteTransaction(transactionId: string) {
    Alert.alert('Elimina movimento', 'Vuoi eliminare questo movimento?', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: () => {
          void deleteTransaction(db, item!.id, transactionId).catch((err: unknown) => {
            Alert.alert('Eliminazione non riuscita', err instanceof Error ? err.message : 'Riprova.');
          });
        },
      },
    ]);
  }

  const investmentHeader =
    item.kind === 'investment' ? (
      <View style={styles.balances}>
        <Text style={[styles.sectionLabel, { color: colors.muted }]}>Valore attuale</Text>
        <Text style={[styles.current, { color: colors.text }]}>{formatEuroFromCents(investment.valueCents)}</Text>
        {investment.unpricedInstrumentIds.length > 0 ? (
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Alcune posizioni sono senza prezzo e valgono quanto il costo d&apos;acquisto.
          </Text>
        ) : null}
        <Pressable
          onPress={() => router.push(`/patrimonio/movimento/${item.id}`)}
          accessibilityRole="button"
          accessibilityLabel="Aggiungi movimento"
          style={[styles.updateBtn, { backgroundColor: colors.accent }]}>
          <Text style={styles.updateText}>Aggiungi movimento</Text>
        </Pressable>
        {investmentError ? <Text style={{ color: colors.danger }}>{investmentError}</Text> : null}

        {positions.length > 0 ? (
          <Text style={[styles.sectionLabel, { color: colors.muted }]}>Posizioni</Text>
        ) : null}
        {positions.map((position) => (
          <Pressable
            key={position.instrumentId}
            onPress={() => router.push(`/patrimonio/strumento/${position.instrumentId}`)}
            accessibilityRole="button"
            accessibilityHint="Apre lo strumento e le sue quotazioni"
            style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flex: 1, paddingVertical: 8 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>
                {instrumentName(strumenti.data, position.instrumentId)}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {formatQuantity(position.quantity)} quote ·{' '}
                {position.price
                  ? `${formatEuroFromCents(position.price.priceCents)} al ${formatDateIt(`${position.price.date}T00:00:00`)}`
                  : 'senza prezzo'}
              </Text>
            </View>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
              {formatEuroFromCents(position.valueCents)}
            </Text>
          </Pressable>
        ))}

        {movimenti.data.length > 0 ? (
          <Text style={[styles.sectionLabel, { color: colors.muted }]}>Movimenti</Text>
        ) : null}
        {movimenti.data.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => router.push(`/patrimonio/movimento/modifica/${t.id}`)}
            onLongPress={() => confirmDeleteTransaction(t.id)}
            accessibilityHint="Tocca per modificare, tieni premuto per eliminare"
            style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flex: 1, paddingVertical: 8 }}>
              <Text style={{ color: colors.text, fontSize: 15 }}>
                {KIND_LABEL[t.kind]} · {instrumentName(strumenti.data, t.instrumentId)}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {formatDateIt(`${t.date}T00:00:00`)}
                {t.kind !== 'income'
                  ? ` · ${formatQuantity(t.quantity ?? 0)} × ${formatEuroFromCents(t.unitPriceCents ?? 0)}`
                  : ''}
                {t.feesCents > 0 ? ` · comm. ${formatEuroFromCents(t.feesCents)}` : ''}
                {t.note ? ` · ${t.note}` : ''}
              </Text>
            </View>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
              {t.kind === 'buy' ? '−' : '+'}
              {formatEuroFromCents(transactionAmountCents(t))}
            </Text>
          </Pressable>
        ))}
        {movimenti.data.length > 0 ? (
          <Text style={{ color: colors.muted, fontSize: 12 }}>Tocca un movimento per modificarlo, tieni premuto per eliminarlo.</Text>
        ) : null}
      </View>
    ) : null;

  const header = investmentHeader ?? (hasBalances ? (
    <View style={styles.balances}>
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {isLiability ? 'Debito residuo attuale' : 'Valore attuale'}
      </Text>
      <Text style={[styles.current, { color: colors.text }]}>
        {current == null ? 'Nessun saldo' : formatEuroFromCents(current)}
      </Text>
      <Pressable
        onPress={() => router.push(`/patrimonio/saldo/${item.id}`)}
        accessibilityRole="button"
        accessibilityLabel="Aggiorna saldo"
        style={[styles.updateBtn, { backgroundColor: colors.accent }]}>
        <Text style={styles.updateText}>Aggiorna saldo</Text>
      </Pressable>
      {saldi.error ? <Text style={{ color: colors.danger }}>{saldi.error}</Text> : null}
      {saldi.items.length > 0 ? (
        <Text style={[styles.sectionLabel, { color: colors.muted }]}>Storico saldi</Text>
      ) : null}
      {saldi.items.map((balance) => (
        <Pressable
          key={balance.id}
          onLongPress={() => confirmDeleteBalance(balance.id, balance.date)}
          accessibilityHint="Tieni premuto per eliminare"
          style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 15 }}>{formatDateIt(`${balance.date}T00:00:00`)}</Text>
            {balance.note ? <Text style={{ color: colors.muted, fontSize: 12 }}>{balance.note}</Text> : null}
          </View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
            {formatEuroFromCents(balance.amountCents)}
          </Text>
        </Pressable>
      ))}
      {saldi.items.length > 0 ? (
        <Text style={{ color: colors.muted, fontSize: 12 }}>Tieni premuto un saldo per eliminarlo.</Text>
      ) : null}
    </View>
  ) : null);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AccountForm
        header={header}
        initial={item}
        submitLabel="Salva"
        onSubmit={async (input) => {
          await renameAccount(db, item.id, input.name);
          router.back();
        }}
        onArchive={async () => {
          await archiveAccount(db, item.id);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  balances: { gap: 8, marginBottom: 12 },
  sectionLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  current: { fontSize: 28, fontWeight: '700' },
  updateBtn: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  updateText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 52,
  },
});
