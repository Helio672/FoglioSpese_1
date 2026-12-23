import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { ExpenseRow } from '@/src/components/ExpenseRow';
import { SelectField } from '@/src/components/SelectField';
import { deleteExpenses } from '@/src/data/expenseRepository';
import { currentMonthPrefix, formatMonthIt } from '@/src/domain/datetime';
import { formatEuroFromCents } from '@/src/domain/money';
import type { ExpenseFilter } from '@/src/domain/types';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useCatalogoCategorie } from '@/src/hooks/useCategorie';
import { useMesiConSpese, useSpese } from '@/src/hooks/useSpese';

export default function SpeseScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const [month, setMonth] = useState<ExpenseFilter['month']>('current');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const catalog = useCatalogoCategorie();
  const monthsWithExpenses = useMesiConSpese();
  const currentMonth = currentMonthPrefix();
  const specificMonths = monthsWithExpenses.filter((m) => m !== currentMonth);

  const filter = useMemo<ExpenseFilter>(
    () => ({
      month,
      categoryId: categoryId || undefined,
      subcategoryId: subcategoryId || undefined,
    }),
    [month, categoryId, subcategoryId],
  );

  const { items, totalCents, loading, error } = useSpese(filter);
  const db = useAppDb();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const selecting = selectedIds.size > 0;

  // Tiene selezionate solo le spese ancora visibili (cambio filtri, eliminazioni altrove).
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(items.map((item) => item.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  function toggle(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  function confirmDeleteSelected() {
    const count = selectedIds.size;
    Alert.alert(
      count === 1 ? 'Elimina spesa' : 'Elimina spese',
      count === 1
        ? 'Vuoi eliminare la spesa selezionata?'
        : `Vuoi eliminare le ${count} spese selezionate? L'operazione non si può annullare.`,
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Elimina',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteExpenses(db, [...selectedIds]);
              setSelectedIds(new Set());
            } catch (err) {
              Alert.alert('Errore', err instanceof Error ? err.message : 'Impossibile eliminare le spese.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }
  const subs = categoryId ? catalog.subcategoriesByCategory(categoryId) : [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.totalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.totalLabel, { color: colors.muted }]}>Totale filtro</Text>
        <Text style={[styles.totalValue, { color: colors.text }]}>{formatEuroFromCents(totalCents)}</Text>
      </View>

      {selecting ? (
        <View style={[styles.selectionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.selectionCount, { color: colors.text }]}>
            {selectedIds.size} {selectedIds.size === 1 ? 'selezionata' : 'selezionate'}
          </Text>
          <Pressable
            onPress={() => setSelectedIds(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
            style={styles.selectionBtn}
          >
            <Text style={{ color: colors.accent, fontWeight: '600' }}>
              {allSelected ? 'Deseleziona tutto' : 'Seleziona tutto'}
            </Text>
          </Pressable>
          <Pressable onPress={() => setSelectedIds(new Set())} style={styles.selectionBtn}>
            <Text style={{ color: colors.muted, fontWeight: '600' }}>Annulla</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        onPress={() => router.push('/spese/notifiche')}
        accessibilityRole="button"
        style={[styles.notificationsBtn, { borderColor: colors.accent }]}
      >
        <Text style={{ color: colors.accent, fontWeight: '700' }}>Leggi pagamenti dalle notifiche</Text>
      </Pressable>

      <SelectField
        label="Periodo"
        selectedValue={month}
        onValueChange={(value) => setMonth(value as ExpenseFilter['month'])}
        options={[
          { label: 'Mese corrente', value: 'current' },
          { label: 'Tutte', value: 'all' },
          ...specificMonths.map((m) => ({ label: formatMonthIt(m), value: m })),
        ]}
      />
      <SelectField
        label="Categoria"
        selectedValue={categoryId}
        onValueChange={(value) => {
          setCategoryId(value);
          setSubcategoryId('');
        }}
        options={[
          { label: 'Tutte', value: '' },
          ...catalog.items.map((category) => ({
            label: category.name,
            value: category.id,
          })),
        ]}
      />
      <SelectField
        label="Sottocategoria"
        selectedValue={subcategoryId}
        onValueChange={setSubcategoryId}
        enabled={Boolean(categoryId)}
        options={[
          {
            label: categoryId ? 'Tutte' : 'Scegli prima una categoria',
            value: '',
          },
          ...subs.map((sub) => ({ label: sub.name, value: sub.id })),
        ]}
      />

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.accent} /> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          loading ? undefined : (
            <Text
              style={{
                color: colors.muted,
                textAlign: 'center',
                marginTop: 24,
              }}
            >
              Nessuna spesa con questi filtri.
            </Text>
          )
        }
        extraData={selectedIds}
        renderItem={({ item }) => (
          <ExpenseRow
            item={item}
            selected={selecting ? selectedIds.has(item.id) : undefined}
            onPress={() => (selecting ? toggle(item.id) : router.push(`/spese/${item.id}`))}
            onLongPress={() => toggle(item.id)}
          />
        )}
      />

      {selecting ? (
        <Pressable
          onPress={confirmDeleteSelected}
          disabled={deleting}
          style={[styles.fab, { backgroundColor: colors.danger, opacity: deleting ? 0.6 : 1 }]}
        >
          <Text style={styles.fabText}>Elimina ({selectedIds.size})</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => router.push('/spese/nuova')}
          style={[styles.fab, { backgroundColor: colors.accent }]}
        >
          <Text style={styles.fabText}>+ Nuova spesa</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  totalCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  totalValue: {
    fontSize: 28,
    fontWeight: '700',
    marginTop: 4,
  },
  notificationsBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    gap: 8,
    minHeight: 48,
  },
  selectionCount: {
    flex: 1,
    fontWeight: '700',
  },
  selectionBtn: {
    minHeight: 48,
    justifyContent: 'center',
  },
  list: {
    gap: 8,
    paddingBottom: 96,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
