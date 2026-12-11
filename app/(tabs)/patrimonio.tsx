import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { netWorthAt, todayDateString } from '@/src/domain/balances';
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
import { refreshAndRecord, refreshIfNewDay, type RefreshResult } from '@/src/data/priceRefresh';
import { priceSource } from '@/src/data/priceSource/instance';
import { kvRefreshStore } from '@/src/data/refreshStore';
import { formatDateIt, toLocalDateTimeString } from '@/src/domain/datetime';
import { useAppDb } from '@/src/hooks/useAppDb';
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
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const { items, loading, error } = useConti();
  const saldi = useTuttiISaldi();
  const movimenti = useTuttiIMovimenti();
  const quotazioni = useTutteLeQuotazioni();

  const today = todayDateString();

  const [refreshing, setRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lastRefresh, setLastRefresh] = useState<string | null>(() => kvRefreshStore.getLastRefreshDate());
  const running = useRef(false);

  const runRefresh = useCallback(
    async (force: boolean) => {
      if (running.current) return;
      running.current = true;
      setRefreshing(true);
      try {
        const now = toLocalDateTimeString(new Date());
        const result: RefreshResult | null = force
          ? await refreshAndRecord(db, priceSource, kvRefreshStore, now)
          : await refreshIfNewDay(db, priceSource, kvRefreshStore, now);
        if (result) setWarnings(result.warnings);
        setLastRefresh(kvRefreshStore.getLastRefreshDate());
      } catch {
        setWarnings(['Aggiornamento delle quotazioni non riuscito.']);
      } finally {
        running.current = false;
        setRefreshing(false);
      }
    },
    [db],
  );

  // All'apertura della tab: parte solo se l'ultimo aggiornamento è di un altro giorno.
  useFocusEffect(
    useCallback(() => {
      void runRefresh(false);
    }, [runRefresh]),
  );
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

  function signColor(cents: number): string {
    return cents < 0 ? colors.danger : colors.text;
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void runRefresh(true)}
          tintColor={colors.accent}
        />
      }
      contentContainerStyle={styles.container}>
      {[error, saldi.error, movimenti.error, quotazioni.error].map((message) =>
        message ? (
          <Text key={message} style={[styles.errorText, { color: colors.danger }]}>
            {message}
          </Text>
        ) : null,
      )}
      {warnings.map((message) => (
        <Text key={message} style={[styles.errorText, { color: colors.danger }]}>
          {message} Restano valide le ultime quotazioni note.
        </Text>
      ))}
      <View style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.summaryLabel, { color: colors.muted }]}>Net worth</Text>
        <Text style={[styles.summaryValue, { color: colors.text }]}>{formatEuroFromCents(netWorth)}</Text>
        <Text style={[styles.metric, { color: signColor(change.deltaCents) }]}>
          {formatSignedEuro(change.deltaCents)}
          {change.percent != null ? `  (${formatSignedPercent(change.percent)})` : ''}
        </Text>
        <Text style={[styles.detail, { color: colors.muted }]}>Variazione del periodo</Text>
      </View>
      <Chips options={PERIODS} value={period} onChange={setPeriod} />
      <NetWorthChart series={series} period={period} />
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
      <Text style={[styles.detail, { color: colors.muted }]}>
        {lastRefresh
          ? `Quotazioni aggiornate il ${formatDateIt(lastRefresh)}${lastRefresh.includes('T') ? ` alle ${lastRefresh.slice(11, 16)}` : ''}`
          : 'Quotazioni non ancora aggiornate automaticamente'}
      </Text>
      {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}

      <Pressable
        onPress={() => router.push('/patrimonio/conti')}
        accessibilityRole="button"
        accessibilityLabel="Apri l'elenco dei conti"
        style={[styles.summary, styles.contiRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.contiTitle, { color: colors.text }]}>Conti</Text>
          <Text style={[styles.detail, { color: colors.muted }]}>
            {items.length === 0
              ? 'Nessun conto: creane uno'
              : items.length === 1
                ? '1 conto'
                : `${items.length} conti`}
          </Text>
        </View>
        <Text style={[styles.contiTitle, { color: colors.muted }]}>›</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 8 },
  loader: { marginVertical: 12 },
  errorText: { fontSize: 14, marginBottom: 8 },
  summary: { borderRadius: 12, borderWidth: 1, padding: 16 },
  summaryLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  metric: { fontSize: 22, fontWeight: '700' },
  detail: { fontSize: 13, marginTop: 2 },
  summaryValue: { fontSize: 32, fontWeight: '700' },
  contiRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  contiTitle: { fontSize: 17, fontWeight: '600' },
});
