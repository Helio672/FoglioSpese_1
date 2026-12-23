import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

/**
 * Menu in basso a destra nella tab Spese: un tocco mostra i modi per
 * aggiungere spese. Si chiude toccando fuori o con "indietro".
 */
export function AddMenu() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const [open, setOpen] = useState(false);

  // Cambiando schermata il menu si richiude.
  useFocusEffect(useCallback(() => () => setOpen(false), []));

  useEffect(() => {
    if (!open) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [open]);

  const actions = [
    { label: 'Leggi pagamenti dalle notifiche', href: '/spese/notifiche' },
    { label: 'Nuova spesa', href: '/spese/nuova' },
  ] as const;

  return (
    <>
      {open ? (
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityLabel="Chiudi il menu"
          style={styles.backdrop}
        />
      ) : null}
      <View style={styles.menu} pointerEvents="box-none">
        {open
          ? actions.map((action) => (
              <Pressable
                key={action.href}
                onPress={() => {
                  setOpen(false);
                  router.push(action.href);
                }}
                accessibilityRole="button"
                style={[styles.action, { backgroundColor: colors.card, borderColor: colors.accent }]}>
                <Text style={[styles.text, { color: colors.accent }]}>{action.label}</Text>
              </Pressable>
            ))
          : null}
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={[styles.button, { backgroundColor: colors.accent }]}>
          <Text style={[styles.text, styles.buttonText]}>{open ? 'Chiudi' : '+ Aggiungi'}</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  menu: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    alignItems: 'flex-end',
    gap: 10,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontWeight: '700', fontSize: 16 },
  buttonText: { color: '#fff' },
});
