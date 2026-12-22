import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import LetturaNotifiche from '@/modules/lettura-notifiche';
import { SelectField } from '@/src/components/SelectField';
import {
  listExpensesForNotifications,
  listNotificationImports,
  saveNotificationExpenses,
} from '@/src/data/notificationImportRepository';
import { formatDateIt, formatTimeHHmm } from '@/src/domain/datetime';
import { formatEuroFromCents } from '@/src/domain/money';
import {
  FONTI,
  rilevaMovimenti,
  statoMovimenti,
  type MovimentoRilevato,
  type NotificaNonRiconosciuta,
  type StatoMovimento,
} from '@/src/domain/notifiche';
import { useAppDb } from '@/src/hooks/useAppDb';
import { useCatalogoCategorie } from '@/src/hooks/useCategorie';

type Scelta = { categoryId: string; subcategoryId: string };

type Riga = {
  movimento: MovimentoRilevato;
  stato: StatoMovimento;
  selezionata: boolean;
  /** `null`: usa la categoria predefinita. */
  scelta: Scelta | null;
};

const SENZA_SCELTA: Scelta = { categoryId: '', subcategoryId: '' };

export default function NotificheScreen() {
  const router = useRouter();
  const db = useAppDb();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const { items: categories, subcategoriesByCategory } = useCatalogoCategorie();

  const [accesso, setAccesso] = useState(() => LetturaNotifiche?.haAccesso() ?? false);
  const [righe, setRighe] = useState<Riga[] | null>(null);
  const [nonRiconosciute, setNonRiconosciute] = useState<NotificaNonRiconosciuta[]>([]);
  const [predefinita, setPredefinita] = useState<Scelta>(SENZA_SCELTA);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reading = useRef(false);

  const leggi = useCallback(async () => {
    if (!LetturaNotifiche || reading.current) return;
    reading.current = true;
    setBusy(true);
    setError(null);
    try {
      const notifiche = await LetturaNotifiche.leggi(FONTI.map((f) => f.pacchetto));
      const risultato = rilevaMovimenti(notifiche);
      const [spese, importazioni] = await Promise.all([
        listExpensesForNotifications(db),
        listNotificationImports(db),
      ]);
      const stati = statoMovimenti(risultato.movimenti, spese, importazioni);
      setRighe(
        risultato.movimenti.map((movimento, index) => {
          const nome = movimento.esercente?.toLowerCase();
          // Stessa categoria dell'ultima Spesa con lo stesso nome.
          const precedente = nome
            ? spese.find((spesa) => spesa.note?.trim().toLowerCase() === nome)
            : undefined;
          return {
            movimento,
            stato: stati[index],
            selezionata: stati[index] === 'nuovo' && !movimento.prelievo,
            scelta: precedente
              ? { categoryId: precedente.categoryId, subcategoryId: precedente.subcategoryId }
              : null,
          };
        }),
      );
      setNonRiconosciute(risultato.nonRiconosciute);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile leggere le notifiche.');
    } finally {
      reading.current = false;
      setBusy(false);
    }
  }, [db]);

  // Aprire la schermata è il comando di lettura.
  useEffect(() => {
    if (accesso) void leggi();
  }, [accesso, leggi]);

  // Ricontrolla il permesso al ritorno dalle impostazioni di Android.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setAccesso(LetturaNotifiche?.haAccesso() ?? false);
    });
    return () => subscription.remove();
  }, []);

  function aggiorna(index: number, patch: Partial<Riga>) {
    setRighe((prev) => prev?.map((riga, i) => (i === index ? { ...riga, ...patch } : riga)) ?? null);
  }

  const selezionate = righe?.filter((riga) => riga.selezionata) ?? [];
  const senzaCategoria = selezionate.filter((r) => !(r.scelta ?? predefinita).categoryId).length;
  const disabled = busy || selezionate.length === 0 || senzaCategoria > 0;

  async function salva() {
    setBusy(true);
    try {
      const salvate = await saveNotificationExpenses(
        db,
        selezionate.map(({ movimento, scelta }) => ({
          ...(scelta ?? predefinita),
          amountCents: movimento.importoCents,
          occurredAt: movimento.occurredAt,
          note: movimento.esercente,
          impronte: movimento.impronte,
        })),
      );
      Alert.alert('Fatto', salvate === 1 ? '1 spesa inserita.' : `${salvate} spese inserite.`, [
        { text: 'OK', onPress: () => router.dismissTo('/') },
      ]);
    } catch (err) {
      Alert.alert('Errore', err instanceof Error ? err.message : 'Impossibile salvare le spese.');
    } finally {
      setBusy(false);
    }
  }

  function campiCategoria(scelta: Scelta, onChange: (scelta: Scelta) => void, titolo: string) {
    return (
      <>
        <SelectField
          label={titolo}
          selectedValue={scelta.categoryId}
          onValueChange={(categoryId) => onChange({ categoryId, subcategoryId: '' })}
          options={[
            { label: 'Scegli…', value: '' },
            ...categories.map((c) => ({ label: c.name, value: c.id })),
          ]}
        />
        {scelta.categoryId ? (
          <SelectField
            label="Sottocategoria"
            selectedValue={scelta.subcategoryId}
            onValueChange={(subcategoryId) => onChange({ ...scelta, subcategoryId })}
            options={[
              { label: 'Altro (automatica)', value: '' },
              ...subcategoriesByCategory(scelta.categoryId).map((s) => ({
                label: s.name,
                value: s.id,
              })),
            ]}
          />
        ) : null}
      </>
    );
  }

  const card = [styles.card, { backgroundColor: colors.card, borderColor: colors.border }];

  if (!LetturaNotifiche) {
    return (
      <View style={[styles.container, { flex: 1, backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>
          La lettura delle notifiche funziona solo su Android, con un APK che la include. Installa
          l&apos;ultima versione di FoglioSpese.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.container}>
      <Text style={{ color: colors.muted }}>
        Legge le notifiche ancora nella tendina di Google Wallet, PayPal, Intesa Sanpaolo e Fineco.
        Tutto resta sul telefono e il testo delle notifiche non viene salvato.
      </Text>

      {!accesso ? (
        <View style={card}>
          <Text style={{ color: colors.text }}>
            Serve l&apos;&quot;Accesso alle notifiche&quot; di Android. Se l&apos;interruttore è
            bloccato, apri le info dell&apos;app, tocca ⋮ in alto e scegli &quot;Consenti
            impostazioni con limitazioni&quot;.
          </Text>
          <Pressable
            onPress={() => LetturaNotifiche?.apriImpostazioni()}
            style={[styles.button, { backgroundColor: colors.accent }]}>
            <Text style={styles.buttonText}>Concedi l&apos;accesso</Text>
          </Pressable>
          <Pressable onPress={() => void Linking.openSettings()} style={styles.link}>
            <Text style={{ color: colors.accent, fontWeight: '600' }}>Apri le info dell&apos;app</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => void leggi()} disabled={busy} style={styles.link}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>Leggi di nuovo</Text>
        </Pressable>
      )}

      {busy ? <ActivityIndicator color={colors.accent} /> : null}
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      {righe && righe.length === 0 ? (
        <Text style={{ color: colors.muted }}>Nessun pagamento trovato nella tendina.</Text>
      ) : null}

      {righe && righe.length > 0 ? (
        <>
          {categories.length === 0 ? (
            <Text style={{ color: colors.danger }}>Crea prima una categoria.</Text>
          ) : (
            campiCategoria(predefinita, setPredefinita, 'Categoria per le spese senza suggerimento')
          )}

          {righe.map((riga, index) => {
            const { movimento, stato } = riga;
            const quando = new Date(movimento.ricevutaIl);
            return (
              <View key={movimento.impronte[0]} style={card}>
                <Pressable
                  onPress={() => aggiorna(index, { selezionata: !riga.selezionata })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: riga.selezionata }}
                  style={styles.row}>
                  <Text style={[styles.check, { color: colors.accent }]}>
                    {riga.selezionata ? '☑' : '☐'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>
                      {movimento.esercente ?? 'Esercente non indicato'}
                    </Text>
                    <Text style={{ color: colors.muted }}>
                      {formatDateIt(quando)} {formatTimeHHmm(quando)} · {movimento.fonti.join(' + ')}
                    </Text>
                  </View>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>
                    {formatEuroFromCents(movimento.importoCents)}
                  </Text>
                </Pressable>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{movimento.testo}</Text>
                {stato === 'importata' ? (
                  <Text style={{ color: colors.danger }}>Già inserita da una notifica.</Text>
                ) : null}
                {stato === 'simile' ? (
                  <Text style={{ color: colors.danger }}>
                    C&apos;è già una spesa di questo importo nello stesso giorno.
                  </Text>
                ) : null}
                {movimento.prelievo ? (
                  <Text style={{ color: colors.danger }}>Prelievo di contanti: spuntalo se vuoi contarlo.</Text>
                ) : null}
                {riga.selezionata
                  ? campiCategoria(
                      riga.scelta ?? predefinita,
                      (scelta) => aggiorna(index, { scelta }),
                      'Categoria',
                    )
                  : null}
              </View>
            );
          })}

          {senzaCategoria > 0 ? (
            <Text style={{ color: colors.muted }}>Scegli la categoria prima di inserire.</Text>
          ) : null}
          <Pressable
            onPress={salva}
            disabled={disabled}
            style={[styles.button, { backgroundColor: colors.accent, opacity: disabled ? 0.5 : 1 }]}>
            <Text style={styles.buttonText}>Inserisci nelle spese ({selezionate.length})</Text>
          </Pressable>
        </>
      ) : null}

      {nonRiconosciute.length > 0 ? (
        <>
          <Text style={[styles.heading, { color: colors.text }]}>Non riconosciute</Text>
          <Text style={{ color: colors.muted }}>
            Se una di queste è un pagamento, mandane il testo (senza dati personali) per aggiungerne
            il formato.
          </Text>
          {nonRiconosciute.map((n, index) => (
            <View key={index} style={card}>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{n.fonte}</Text>
              <Text selectable style={{ color: colors.text }}>
                {n.testo}
              </Text>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 48 },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  check: { fontSize: 22 },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  link: { minHeight: 44, justifyContent: 'center' },
});
