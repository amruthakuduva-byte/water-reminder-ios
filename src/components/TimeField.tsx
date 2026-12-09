import DateTimePicker from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { theme, weight } from '../theme';
import { timeLabel } from '../units';

/** A time of day, stored as minutes after midnight. Uses the iOS time picker on the phone. */
export function TimeField({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  if (Platform.OS === 'web') {
    // The browser preview has no native time picker, so use half-hour steps.
    return (
      <View style={styles.web}>
        <Pressable onPress={() => onChange((minutes + 1410) % 1440)} hitSlop={8}>
          <Text style={styles.step}>−</Text>
        </Pressable>
        <Text style={styles.label}>{timeLabel(minutes)}</Text>
        <Pressable onPress={() => onChange((minutes + 30) % 1440)} hitSlop={8}>
          <Text style={styles.step}>+</Text>
        </Pressable>
      </View>
    );
  }
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return (
    <DateTimePicker
      value={date}
      mode="time"
      display="compact"
      onChange={(_, picked) => {
        if (picked) onChange(picked.getHours() * 60 + picked.getMinutes());
      }}
    />
  );
}

const styles = StyleSheet.create({
  web: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#E9E9EE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  label: { fontSize: 17, color: theme.ink, minWidth: 74, textAlign: 'center' },
  step: { fontSize: 18, color: theme.ink, fontWeight: weight.semibold },
});
