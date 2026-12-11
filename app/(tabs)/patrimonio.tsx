import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { groupAccountsByKind } from '@/src/domain/accounts';
import { accountValueAt, netWorthAt, todayDateString } from '@/src/domain/balances';
import { investmentValueAt } from '@/src/domain/investments';
import { formatEuroFromCents } from '@/src/domain/money';
import {
  PERIODS,
  earliestDataDate,
  investmentReturn,
  netWorthSeries,
  periodChange,
  periodRange,
  stepForPeriod,
  type Period,
} from '@/src/domain/networth';
import { Chips } from '@/src/components/Chips';
import { NetWorthChart } from '@/src/components/NetWorthChart';
import { useTuttiISaldi } from '@/src/hooks/useBalances';
import { useConti } from '@/src/hooks/useConti';
import { useTuttiIMovimenti, useTutteLeQuotazioni } from '@/src/hooks/useInvestimenti';

function formatSignedEuro(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatEuroFromCents(cents)}`;
}

function formatSignedPercent(percent: number): string {
  const text = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(percent);
  return `${percent > 0 ? '+' : ''}${text}%`;
}

export default function PatrimonioScreen() {
  const router = useRouter();
  const colors = Colors[useColorScheme() ?? 'light'];
  const { items, loading, error } = useConti();
  const saldi = useTuttiISaldi();
  const movimenti = useTuttiIMovimenti();
  const quotazioni = useTutteLeQuotazioni();

  const today = todayDateString();
  const investments = { transactions: movimenti.data, prices: quotazioni.data };
  const netWorth = netWorthAt(items, saldi.items, today, investments);

  const [period, setPeriod] = useState<Period>('1M');
  const { series, change } = (() => {
    const range = periodRange(
      period,
      today,
      earliestDataDate(saldi.items, movimenti.data, quotazioni.data),
    );
    const points = netWorthSeries(range, stepForPeriod(period), items, saldi.items, {
      transactions: movimenti.data,
      prices: quotazioni.data,
    });
    return { series: points, change: periodChange(points) };
  })();
  const returns = investmentReturn(items, movimenti.data, quotazioni.data, today);
  const hasInvestments = items.some((account) => account.kind === 'investment');

  const sections = groupAccountsByKind(items).map((group) => ({
    title: group.title,
    data: group.accounts,
  }));

  function signColor(cents: number): string {
    return cents < 0 ? colors.danger : colors.text;
  }

  function valueLabel(kind: string, accountId: string): string {
    if (kind === 'investment') {
      return formatEuroFromCents(
        investmentValueAt(accountId, movimenti.data, quotazioni.data, today).valueCents,
      );
    }
    const own = saldi.items.filter((balance) => balance.accountId === accountId);
    const value = accountValueAt(own, today);
    if (value == null) {
      return 'Nessun saldo';
    }
    return formatEuroFromCents(kind === 'liability' ? -value : value);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {error ? <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text> : null}
      {saldi.error ? <Text style={[styles.errorText, { color: colors.danger }]}>{saldi.error}</Text> : null}
      {movimenti.error ? <Text style={[styles.errorText, { color: colors.danger }]}>{movimenti.error}</Text> : null}
      {quotazioni.error ? <Text style={[styles.errorText, { color: colors.danger }]}>{quotazioni.error}</Text> : null}
      <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.summaryLabel, { color: colors.muted }]}>Net worth</Text>
        <Text style={[styles.summaryValue, { color: colors.text }]}>{formatEuroFromCents(netWorth)}</Text>
      </View>
      <Chips options={PERIODS} value={period} onChange={setPeriod} />
      <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.summaryLabel, { color: colors.muted }]}>Variazione del periodo</Text>
        <Text style={[styles.metric, { color: signColor(change.deltaCents) }]}>
          {formatSignedEuro(change.deltaCents)}
          {change.percent != null ? `  (${formatSignedPercent(change.percent)})` : ''}
        </Text>
      </View>
      <NetWorthChart series={series} />
      {hasInvestments ? (
        <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.summaryLabel, { color: colors.muted }]}>Rendimento investimenti</Text>
          <Text style={[styles.metric, { color: signColor(returns.returnCents) }]}>
            {formatSignedEuro(returns.returnCents)}
            {returns.percent != null ? `  (${formatSignedPercent(returns.percent)})` : ''}
          </Text>
          <Text style={[styles.detail, { color: colors.muted }]}>
            Versato {formatEuroFromCents(returns.contributedCents)} · Proventi{' '}
            {formatEuroFromCents(returns.incomeCents)}
          </Text>
        </View>
      ) : null}
      {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              Nessun conto presente. Creane uno con il pulsante in basso.
            </Text>
          )
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionTitle, { color: colors.muted }]}>{section.title}</Text>
        )}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/patrimonio/conto/${item.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Conto ${item.name}. Tocca per modificarlo.`}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
            <Text style={[styles.value, { color: colors.muted }]}>
              {valueLabel(item.kind, item.id)}
            </Text>
          </Pressable>
        )}
      />

      <Pressable
        onPress={() => router.push('/patrimonio/conto/nuovo')}
        style={[styles.fab, { backgroundColor: colors.accent }]}
        accessibilityRole="button"
        accessibilityLabel="Aggiungi nuovo conto">
        <Text style={styles.fabText}>+ Nuovo conto</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  loader: { marginVertical: 12 },
  errorText: { fontSize: 14, marginBottom: 8 },
  summary: { borderRadius: 12, borderWidth: 1, padding: 16, marginVertical: 4 },
  summaryLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  metric: { fontSize: 22, fontWeight: '700' },
  detail: { fontSize: 13, marginTop: 2 },
  summaryValue: { fontSize: 32, fontWeight: '700' },
  list: { gap: 10, paddingBottom: 96 },
  emptyText: { textAlign: 'center', marginTop: 32, fontSize: 15 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 2,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: 56,
  },
  name: { fontSize: 17, fontWeight: '600', flex: 1 },
  value: { fontSize: 17, marginLeft: 12 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
