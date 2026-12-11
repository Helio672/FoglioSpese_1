import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { TransactionForm } from '@/src/components/TransactionForm';
import { addTransaction } from '@/src/data/transactionRepository';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useConto } from '@/src/hooks/useConti';
import { useMovimentiConto, useStrumenti } from '@/src/hooks/useInvestimenti';

export default function NuovoMovimentoScreen() {
  const { contoId } = useLocalSearchParams<{ contoId: string }>();
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const conto = useConto(contoId);
  const strumenti = useStrumenti();
  const movimenti = useMovimentiConto(contoId);

  if (conto.loading || strumenti.loading || movimenti.loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  const error = conto.error ?? strumenti.error ?? movimenti.error;
  if (error || !conto.item || conto.item.kind !== 'investment') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{error ?? 'Conto di investimento non trovato.'}</Text>
      </View>
    );
  }

  const account = conto.item;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TransactionForm
        key={strumenti.data.length}
        accountId={account.id}
        instruments={strumenti.data}
        transactions={movimenti.data}
        onSubmit={async (input) => {
          await addTransaction(db, input);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
