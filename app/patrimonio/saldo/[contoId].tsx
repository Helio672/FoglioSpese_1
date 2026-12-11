import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { BalanceForm } from '@/src/components/BalanceForm';
import { saveBalance } from '@/src/data/balanceRepository';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useConto } from '@/src/hooks/useConti';

export default function AggiornaSaldoScreen() {
  const { contoId } = useLocalSearchParams<{ contoId: string }>();
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];
  const { item, loading, error } = useConto(contoId);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (error || !item || item.kind === 'investment') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{error ?? 'Conto non trovato.'}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <BalanceForm
        isLiability={item.kind === 'liability'}
        onSubmit={async ({ date, amountCents, note }) => {
          await saveBalance(db, { accountId: item.id, date, amountCents, note });
          router.back();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
