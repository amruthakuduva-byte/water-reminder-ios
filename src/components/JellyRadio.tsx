import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { weight } from '../theme';

export type JellyItem = { value: string; label: string; disabled?: boolean };

type Props = {
  items: JellyItem[];
  value: string;
  onChange: (value: string) => void;
  chipColor?: string; // the moving blob
  activeColor?: string; // (kept for parity with React Bits) colour of the resting pills
  textColor?: string;
  activeTextColor?: string;
  itemWidth?: number;
  height?: number;
  gap?: number;
  /** How much the blob stretches sideways while it travels (0 = none). */
  swell?: number;
  /** How wobbly the blob settles (0 = no wobble, 1 = very wobbly). */
  jelly?: number;
  stiffness?: number;
};

/**
 * React Bits "JellyRadio", ported to React Native + reanimated (the web version uses `motion` and CSS).
 * A blob slides to the picked pill, stretching while it moves and wobbling when it lands; the labels
 * change colour as the blob passes underneath them.
 */
export function JellyRadio({
  items,
  value,
  onChange,
  chipColor = '#111111',
  activeColor = '#F4F4F5',
  textColor = '#111111',
  activeTextColor = '#FFFFFF',
  itemWidth = 108,
  height = 40,
  gap = 8,
  swell = 0.12,
  jelly = 0.1,
  stiffness = 220,
}: Props) {
  const stride = itemWidth + gap;
  const index = Math.max(
    0,
    items.findIndex((i) => i.value === value),
  );
  const x = useSharedValue(index * stride);
  const target = useSharedValue(index * stride);

  useEffect(() => {
    target.value = index * stride;
    x.value = withSpring(index * stride, { stiffness, damping: 2 * Math.sqrt(stiffness) * (1 - 0.35 * jelly), mass: 1 });
  }, [index, stride, stiffness, jelly, x, target]);

  const blob = useAnimatedStyle(() => {
    // The further the blob is from where it is going, the longer and thinner it gets.
    const away = Math.min(Math.abs(target.value - x.value) / (stride * 2), 1);
    const sx = 1 + swell * away;
    const sy = 1 - 0.5 * swell * away;
    return { transform: [{ translateX: x.value }, { scaleX: sx }, { scaleY: sy }] };
  });

  return (
    <View style={{ width: items.length * stride - gap, height }}>
      {/* resting pills */}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', gap }]}>
        {items.map((item) => (
          <Pressable
            key={item.value}
            disabled={item.disabled}
            onPress={() => onChange(item.value)}
            accessibilityRole="radio"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.value === value, disabled: item.disabled }}
            style={{ width: itemWidth, height, borderRadius: height / 2, backgroundColor: activeColor, opacity: item.disabled ? 0.4 : 1 }}
          />
        ))}
      </View>
      {/* the moving blob */}
      <Animated.View pointerEvents="none" style={[styles.blob, { width: itemWidth, height, borderRadius: height / 2, backgroundColor: chipColor }, blob]} />
      {/* labels sit on top and recolour as the blob goes by */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row', gap }]}>
        {items.map((item, i) => (
          <Label key={item.value} text={item.label} at={i * stride} x={x} stride={stride} width={itemWidth} from={textColor} to={activeTextColor} />
        ))}
      </View>
    </View>
  );
}

function Label({ text, at, x, stride, width, from, to }: { text: string; at: number; x: { value: number }; stride: number; width: number; from: string; to: string }) {
  const near = useDerivedValue(() => Math.max(0, 1 - Math.abs(x.value - at) / (stride * 0.6)));
  const style = useAnimatedStyle(() => ({ color: interpolateColor(near.value, [0, 1], [from, to]) }));
  return (
    <View style={{ width, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.Text numberOfLines={1} style={[styles.label, style]}>
        {text}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', left: 0, top: 0 },
  label: { fontSize: 14, fontWeight: weight.semibold },
});
