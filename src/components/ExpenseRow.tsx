import { Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { formatTimeHHmm, parseLocalDateTime } from '@/src/domain/datetime';
import { formatEuroFromCents } from '@/src/domain/money';
import type { ExpenseListItem } from '@/src/domain/types';

type Props = {
  item: ExpenseListItem;
  onPress: () => void;
  onLongPress?: () => void;
  /** undefined = modalità normale; true/false = modalità selezione. */
  selected?: boolean;
  /** Prima e ultima riga del giorno: chiudono il riquadro che le raggruppa. */
  first: boolean;
  last: boolean;
};

export function ExpenseRow({ item, onPress, onLongPress, selected, first, last }: Props) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  // La data è già nell'intestazione del giorno: qui basta l'ora. La nota va per ultima, così se è lunga non la nasconde.
  const detail = [item.categoryName, formatTimeHHmm(parseLocalDateTime(item.occurredAt)), item.note]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      style={[
        styles.row,
        { backgroundColor: colors.card, borderColor: colors.border },
        first && styles.first,
        last && styles.last,
      ]}
    >
      {selected !== undefined ? (
        <View
          style={[
            styles.check,
            {
              borderColor: colors.accent,
              backgroundColor: selected ? colors.accent : 'transparent',
            },
          ]}
        >
          {selected ? <Text style={[styles.checkMark, { color: colors.card }]}>✓</Text> : null}
        </View>
      ) : null}
      <View style={styles.main}>
        <Text style={[styles.title, { color: colors.text }]}>{item.subcategoryName}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>
          {detail}
        </Text>
      </View>
      <Text style={[styles.amount, { color: colors.text }]}>{formatEuroFromCents(item.amountCents)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  first: {
    borderTopWidth: 1,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  last: {
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 14,
    fontWeight: '700',
  },
  main: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    fontSize: 12,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
  },
});
