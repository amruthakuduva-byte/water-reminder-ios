import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { weight } from '../theme';

export type JellyItem = { value: string; label: string; disabled?: boolean };

type Props = {
  items: JellyItem[];
  value: string;
  onChange: (value: string) => void;
  chipColor?: string; // the dark chip on the picked pill
  activeColor?: string; // colour of the resting pills
  textColor?: string;
  activeTextColor?: string;
  itemWidth?: number;
  height?: number;
  gap?: number;
  /** How much the new chip swells past its size while it lands (0 = none). */
  swell?: number;
  /** How far (px) the new chip pushes in from the side of the old one. */
  barge?: number;
  /** How much the old chip shrinks while it lets go (0..1). */
  shrink?: number;
  /** Wobble when the chip settles (0 = none, 1 = lots). */
  bounce?: number;
  /** Delay (ms) before the new chip swells, after the old one lets go. */
  stagger?: number;
  stiffness?: number;
};

/**
 * React Bits "JellyRadio" ported to React Native + reanimated (the web version needs `motion` and CSS).
 * The dark chip does not travel: the old pill's chip lets go and the new pill's chip swells up in
 * place, nudged in from the side the old one was on, with a soft settle.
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
  swell = 0,
  barge = 4,
  shrink = 0,
  bounce = 0,
  stagger = 0,
  stiffness = 300,
}: Props) {
  const index = Math.max(
    0,
    items.findIndex((i) => i.value === value),
  );
  const prev = useRef(index);
  const side = Math.sign(prev.current - index); // which side the previous pick was on
  useEffect(() => {
    prev.current = index;
  }, [index]);

  return (
    <View style={{ width: items.length * (itemWidth + gap) - gap, height, flexDirection: 'row', gap }}>
      {items.map((item, i) => (
        <Pill
          key={item.value}
          item={item}
          selected={i === index}
          side={i === index ? side : 0}
          onPress={() => onChange(item.value)}
          {...{ chipColor, activeColor, textColor, activeTextColor, itemWidth, height, swell, barge, shrink, bounce, stagger, stiffness }}
        />
      ))}
    </View>
  );
}

function Pill({
  item,
  selected,
  side,
  onPress,
  chipColor,
  activeColor,
  textColor,
  activeTextColor,
  itemWidth,
  height,
  swell,
  barge,
  shrink,
  bounce,
  stagger,
  stiffness,
}: {
  item: JellyItem;
  selected: boolean;
  side: number;
  onPress: () => void;
  chipColor: string;
  activeColor: string;
  textColor: string;
  activeTextColor: string;
  itemWidth: number;
  height: number;
  swell: number;
  barge: number;
  shrink: number;
  bounce: number;
  stagger: number;
  stiffness: number;
}) {
  // 0 = no chip, 1 = chip fully on. It may pass 1 a little, which is the soft jelly settle.
  const p = useSharedValue(selected ? 1 : 0);
  const nudge = useSharedValue(0);

  useEffect(() => {
    const damping = 2 * Math.sqrt(stiffness) * (1 - 0.45 * bounce);
    if (selected) {
      nudge.value = side * barge;
      nudge.value = withDelay(stagger, withSpring(0, { stiffness, damping }));
      p.value = withDelay(stagger, withSpring(1, { stiffness, damping }));
    } else {
      p.value = withSpring(0, { stiffness, damping: 2 * Math.sqrt(stiffness) });
    }
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const chip = useAnimatedStyle(() => {
    const grow = interpolate(Math.min(Math.max(p.value, 0), 1), [0, 1], [0.86 - shrink, 1]);
    const pop = 1 + swell * Math.min(Math.max(p.value, 0), 1); // optional gentle swell, never bigger than the pill unless asked
    return {
      opacity: Math.min(Math.max(p.value, 0), 1),
      transform: [{ translateX: nudge.value }, { scaleX: grow * pop }, { scaleY: grow * (1 + (pop - 1) * 0.5) }],
    };
  });
  const label = useAnimatedStyle(() => ({ color: interpolateColor(Math.min(Math.max(p.value, 0), 1), [0, 0.5, 1], [textColor, textColor, activeTextColor]) }));

  return (
    <Pressable
      disabled={item.disabled}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={item.label}
      accessibilityState={{ selected, disabled: item.disabled }}
      style={{ width: itemWidth, height, borderRadius: height / 2, backgroundColor: activeColor, opacity: item.disabled ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: height / 2, backgroundColor: chipColor }, chip]} />
      <Animated.Text numberOfLines={1} style={[styles.label, label]}>
        {item.label}
      </Animated.Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: weight.semibold },
});
