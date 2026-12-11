import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { TransactionForm } from '@/src/components/TransactionForm';
import { updateTransaction } from '@/src/data/transactionRepository';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useStrumenti, useTuttiIMovimenti } from '@/src/hooks/useInvestimenti';

export default function ModificaMovimentoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const strumenti = useStrumenti();
  const movimenti = useTuttiIMovimenti();

  if (strumenti.loading || movimenti.loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  const item = movimenti.data.find((t) => t.id === id);
  const error = strumenti.error ?? movimenti.error;
  if (error || !item) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{error ?? 'Movimento non trovato.'}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TransactionForm
        key={`${item.id}-${strumenti.data.length}`}
        initial={item}
        accountId={item.accountId}
        instruments={strumenti.data}
        transactions={movimenti.data.filter((t) => t.accountId === item.accountId)}
        onSubmit={async (input) => {
          await updateTransaction(db, item.id, input);
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
