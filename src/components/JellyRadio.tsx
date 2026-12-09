import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { fontFamilyFor } from '../fonts';

/**
 * Port of React Bits "JellyRadio" (https://reactbits.dev/micro/jelly-radio) to React Native + reanimated.
 * Same maths as the original: every pill stays put, the picked pill swells and changes colour, the
 * others shrink a little and get pushed aside, and x / scaleX / scaleY each run their own spring so the
 * pills wobble like jelly. The web version needs `motion` and a CSS file, which don't exist in Expo Go.
 */

export type JellyItem = string | { value: string; label: string; icon?: ReactNode; disabled?: boolean };

type Props = {
  items: JellyItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  chipColor?: string; // pills that are not picked
  activeColor?: string; // the picked pill
  textColor?: string;
  activeTextColor?: string;
  itemWidth?: number; // equal-width pills (the web version sizes to the text)
  height?: number;
  fontSize?: number;
  gap?: number;
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stagger?: number;
  stiffness?: number;
  disabled?: boolean;
  ariaLabel?: string;
};

/** Room the swelling/pushed pills need around the row, same formula as the original. */
export function jellyPad(itemWidth: number, height: number, swell = 0.2, barge = 6) {
  return { x: Math.ceil((itemWidth * swell * 1.3) / 2 + barge) + 2, y: Math.ceil((height * swell) / 2) + 2 };
}

const spring = (k: number, m: number, bounce: number) => ({ stiffness: k, damping: 2 * Math.sqrt(k * m) * (1 - bounce), mass: m });

export function JellyRadio({
  items,
  value,
  defaultValue,
  onChange,
  chipColor = '#F4F4F5',
  activeColor = '#111111',
  textColor = '#111111',
  activeTextColor = '#FFFFFF',
  itemWidth = 108,
  height = 40,
  fontSize = 14,
  gap = 8,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  disabled = false,
  ariaLabel = 'Options',
}: Props) {
  const list = items.map((it) => (typeof it === 'string' ? { value: it, label: it, icon: undefined, disabled: false } : { icon: undefined, disabled: false, ...it }));
  const [inner, setInner] = useState(() => defaultValue ?? list[0]?.value);
  const current = value ?? inner;
  const at = Math.max(
    0,
    list.findIndex((it) => it.value === current),
  );
  const pad = jellyPad(itemWidth, height, swell, barge);

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={ariaLabel} style={{ flexDirection: 'row', alignItems: 'center', gap, paddingHorizontal: pad.x, paddingVertical: pad.y, opacity: disabled ? 0.5 : 1 }}>
      {list.map((it, i) => (
        <Chip
          key={it.value}
          index={i}
          sel={at}
          label={it.label}
          icon={it.icon}
          off={disabled || !!it.disabled}
          onPress={() => {
            if (disabled || it.disabled || i === at) return;
            if (value === undefined) setInner(it.value);
            onChange?.(it.value, i);
          }}
          {...{ chipColor, activeColor, textColor, activeTextColor, itemWidth, height, fontSize, radius: height / 2, swell, barge, shrink, jelly, bounce, stagger, stiffness }}
        />
      ))}
    </View>
  );
}

function Chip({
  index,
  sel,
  label,
  icon,
  off,
  onPress,
  chipColor,
  activeColor,
  textColor,
  activeTextColor,
  itemWidth,
  height,
  fontSize,
  radius,
  swell,
  barge,
  shrink,
  jelly,
  bounce,
  stagger,
  stiffness,
}: {
  index: number;
  sel: number;
  label: string;
  icon?: ReactNode;
  off: boolean;
  onPress: () => void;
  chipColor: string;
  activeColor: string;
  textColor: string;
  activeTextColor: string;
  itemWidth: number;
  height: number;
  fontSize: number;
  radius: number;
  swell: number;
  barge: number;
  shrink: number;
  jelly: number;
  bounce: number;
  stagger: number;
  stiffness: number;
}) {
  // Where this pill should be for a given pick (same formulas as the web `apply`).
  const target = (s: number) => {
    const push = (itemWidth * swell) / 2 + barge;
    return { x: Math.sign(index - s) * push, s: index === s ? 1 + swell : 1 - shrink };
  };
  const start = target(sel);
  const x = useSharedValue(start.x);
  const sx = useSharedValue(start.s);
  const sy = useSharedValue(start.s);
  const on = useSharedValue(index === sel ? 1 : 0);
  const pressed = useSharedValue(0);
  const lastAnim = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = target(sel);
    const far = Math.abs(index - sel);
    const k = stiffness * (1 - 0.12 * Math.min(far, 3));
    const inFlight = Date.now() - lastAnim.current < 450;
    lastAnim.current = Date.now();
    const delay = inFlight ? 0 : far * stagger;
    x.value = withDelay(delay, withSpring(t.x, spring(k, 0.9, bounce)));
    sx.value = withDelay(delay, withSpring(t.s, spring(k * (1 + 0.24 * jelly), 0.9 - 0.1 * jelly, Math.min(0.85, bounce + 0.3 * jelly))));
    sy.value = withDelay(delay + 50 * jelly, withSpring(t.s, spring(k * (1 - 0.14 * jelly), 0.9 + 0.05 * jelly, bounce)));
    on.value = withTiming(index === sel ? 1 : 0, { duration: 200 });
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const outer = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scaleX: sx.value }, { scaleY: sy.value }] }));
  const skin = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [chipColor, activeColor]),
    transform: [{ scale: 1 - 0.03 * pressed.value }],
  }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [textColor, activeTextColor]) }));

  return (
    <Animated.View style={[{ width: itemWidth, height, opacity: off && index !== sel ? 0.4 : 1 }, outer]}>
      <Pressable
        disabled={off}
        onPress={onPress}
        onPressIn={() => (pressed.value = withTiming(1, { duration: 160 }))}
        onPressOut={() => (pressed.value = withTiming(0, { duration: 160 }))}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: index === sel, disabled: off }}
        style={{ flex: 1 }}
      >
        <Animated.View style={[styles.skin, { borderRadius: radius }, skin]}>
          {icon ? <View style={{ marginRight: 6 }}>{icon}</View> : null}
          <Animated.Text numberOfLines={1} style={[styles.label, { fontSize }, text]}>
            {label}
          </Animated.Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  skin: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, overflow: 'hidden' },
  label: { fontFamily: fontFamilyFor('600') },
});
