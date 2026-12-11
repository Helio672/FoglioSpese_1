import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { formatDateIt } from '@/src/domain/datetime';

type Props = { label: string; value: Date; onChange: (date: Date) => void };

export function DateField({ label, value, onChange }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [show, setShow] = useState(false);

  function handleChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    onChange(selected);
  }

  return (
    <>
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
      <Pressable
        onPress={() => setShow(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDateIt(value)}`}
        style={[styles.input, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={{ color: colors.text, fontSize: 16 }}>{formatDateIt(value)}</Text>
      </Pressable>
      {show ? <DateTimePicker value={value} mode="date" display="calendar" onChange={handleChange} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: 8, fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
});
