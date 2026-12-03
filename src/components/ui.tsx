import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { ComponentProps, ReactNode } from 'react';
import { Platform, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { theme, weight } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export { Ionicons };

/** A little tap on the phone. Does nothing in the browser. */
export function buzz(kind: 'tap' | 'select' | 'success' = 'tap') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** The big black pill button. */
export function PrimaryButton({ title, onPress, style }: { title: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}
    >
      <Text style={styles.primaryText}>{title}</Text>
    </Pressable>
  );
}

/** A quiet text button under the main one ("Skip", "Not now"). */
export function QuietButton({ title, onPress, color = theme.accent }: { title: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.5 }]}>
      <Text style={[styles.quietText, { color }]}>{title}</Text>
    </Pressable>
  );
}

/** A round grey button with one icon. */
export function RoundButton({
  icon,
  onPress,
  label,
  size = 44,
  background = theme.card,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  size?: number;
  background?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: background, alignItems: 'center', justifyContent: 'center' },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Ionicons name={icon} size={size * 0.42} color={theme.ink} />
    </Pressable>
  );
}

/** Light grey rounded card. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A tappable answer card with an icon, a title, a note and a tick. */
export function OptionCard({
  icon,
  title,
  note,
  selected,
  onPress,
}: {
  icon: IconName;
  title: string;
  note: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        buzz('select');
        onPress();
      }}
      style={[styles.option, { borderColor: selected ? theme.accent : 'transparent' }]}
    >
      <Ionicons name={icon} size={22} color={selected ? theme.accent : theme.ink} style={{ width: 28 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionNote}>{note}</Text>
      </View>
      <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected ? theme.accent : '#C7C7CC'} />
    </Pressable>
  );
}

/** A small coloured ball for a drink. */
export function DrinkDot({ color, soft, size = 36 }: { color: string; soft: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        borderWidth: size * 0.08,
        borderColor: 'rgba(255,255,255,0.55)',
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          position: 'absolute',
          width: size * 0.6,
          height: size * 0.6,
          borderRadius: size,
          left: size * 0.1,
          top: size * 0.08,
          backgroundColor: soft,
          opacity: 0.8,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  primary: {
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: weight.semibold },
  quiet: { height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  quietText: { fontSize: 17, fontWeight: weight.semibold },
  card: { backgroundColor: theme.card, borderRadius: 20 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1.5,
  },
  optionTitle: { fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  optionNote: { fontSize: 13, color: theme.grey, marginTop: 2 },
});
