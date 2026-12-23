import { Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { SelectField } from '@/src/components/SelectField';
import { currentMonthPrefix, formatMonthIt } from '@/src/domain/datetime';
import { periodPhrase } from '@/src/domain/filterPhrase';
import { formatEuroFromCents } from '@/src/domain/money';
import type { Category, ExpenseFilter, Subcategory } from '@/src/domain/types';

type Props = {
  totalCents: number;
  month: ExpenseFilter['month'];
  onMonthChange: (month: ExpenseFilter['month']) => void;
  monthsWithExpenses: string[];
  categoryId: string;
  onCategoryChange: (id: string) => void;
  categories: Category[];
  subcategoryId: string;
  onSubcategoryChange: (id: string) => void;
  subcategories: Subcategory[];
};

/**
 * Totale e filtri in un solo riquadro che si legge come una frase:
 * ogni parola sottolineata apre la scelta corrispondente.
 */
export function FilterSummary({
  totalCents,
  month,
  onMonthChange,
  monthsWithExpenses,
  categoryId,
  onCategoryChange,
  categories,
  subcategoryId,
  onSubcategoryChange,
  subcategories,
}: Props) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  // Nel tema scuro l'accento è chiaro: il testo sopra dev'essere scuro.
  const onAccent = scheme === 'dark' ? colors.background : '#fff';
  const currentMonth = currentMonthPrefix();
  const category = categories.find((c) => c.id === categoryId);
  const subcategory = subcategories.find((s) => s.id === subcategoryId);

  function word(text: string) {
    return function renderWord(open: () => void, accessibilityLabel: string) {
      return (
        <Pressable
          onPress={open}
          accessibilityRole="combobox"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [styles.word, { opacity: pressed ? 0.7 : 1 }]}>
          {/* La riga sta sotto il testo; l'area toccabile resta alta 44. */}
          <View style={[styles.underline, { borderBottomColor: onAccent }]}>
            <Text numberOfLines={1} style={[styles.wordText, { color: onAccent }]}>
              {text}
            </Text>
          </View>
        </Pressable>
      );
    };
  }
  const plain = [styles.text, { color: onAccent }];

  return (
    <View style={[styles.card, { backgroundColor: colors.accent }]}>
      <Text style={[styles.total, { color: onAccent }]}>{formatEuroFromCents(totalCents)}</Text>
      <View style={styles.phrase}>
        <Text style={plain}>spesi</Text>
        <SelectField
          label="Periodo"
          selectedValue={month}
          onValueChange={(value) => onMonthChange(value as ExpenseFilter['month'])}
          options={[
            { label: 'Mese corrente', value: 'current' },
            { label: 'Tutte', value: 'all' },
            ...monthsWithExpenses
              .filter((m) => m !== currentMonth)
              .map((m) => ({ label: formatMonthIt(m), value: m })),
          ]}
          renderTrigger={word(periodPhrase(month, currentMonth))}
        />
        {/* "in" va a capo insieme alla categoria. */}
        <View style={styles.categoryGroup}>
          <Text style={plain}>in</Text>
          <SelectField
            label="Categoria"
            selectedValue={categoryId}
            onValueChange={onCategoryChange}
            options={[{ label: 'Tutte', value: '' }, ...categories.map((c) => ({ label: c.name, value: c.id }))]}
            renderTrigger={word(category?.name ?? 'tutte le categorie')}
          />
          {category ? <Text style={[plain, styles.comma]}>,</Text> : null}
        </View>
        {category ? (
          <SelectField
            label="Sottocategoria"
            selectedValue={subcategoryId}
            onValueChange={onSubcategoryChange}
            options={[{ label: 'Tutte', value: '' }, ...subcategories.map((s) => ({ label: s.name, value: s.id }))]}
            renderTrigger={word(subcategory?.name ?? 'tutto')}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 },
  total: { fontSize: 36, fontWeight: '700' },
  phrase: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  text: { fontSize: 17 },
  categoryGroup: { flexDirection: 'row', alignItems: 'center', columnGap: 6, maxWidth: '100%' },
  comma: { marginLeft: -6 },
  word: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  underline: { borderBottomWidth: 2, paddingBottom: 1 },
  wordText: { fontSize: 17, fontWeight: '700' },
});
