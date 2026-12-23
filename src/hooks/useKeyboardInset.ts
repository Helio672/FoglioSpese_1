import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, type ViewInstance } from 'react-native';

/**
 * Quanto la tastiera di Android copre la vista a cui si assegna `ref`, da usare
 * come `paddingBottom`. Con l'edge-to-edge la finestra non si ridimensiona da
 * sola. Si misura la sovrapposizione reale: se il sistema ridimensiona già la
 * finestra il risultato è 0. Su iOS ci pensa `KeyboardAvoidingView`.
 */
export function useKeyboardInset() {
  const ref = useRef<ViewInstance>(null);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      ref.current?.measureInWindow((_x, y, _width, height) => {
        setInset(Math.max(y + height - event.endCoordinates.screenY, 0));
      });
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return { ref, inset };
}
