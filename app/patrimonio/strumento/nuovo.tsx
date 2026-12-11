import { useRouter } from 'expo-router';
import { View } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { InstrumentForm } from '@/src/components/InstrumentForm';
import { createInstrument } from '@/src/data/instrumentRepository';
import { useAppDb } from '@/src/hooks/useAppDb';

export default function NuovoStrumentoScreen() {
  const router = useRouter();
  const db = useAppDb();
  const colors = Colors[useColorScheme() ?? 'light'];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <InstrumentForm
        submitLabel="Crea strumento"
        onSubmit={async (input) => {
          await createInstrument(db, input);
          router.back();
        }}
      />
    </View>
  );
}
