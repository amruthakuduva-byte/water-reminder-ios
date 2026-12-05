import { Accelerometer } from 'expo-sensors';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { DRINKS, DrinkId, Sip } from '../drinks';
import { theme, weight } from '../theme';
import { amount, ML_PER_OZ, Units } from '../units';

// The top of the home screen: every drink you had today is a soft, glowing blob floating in the water area.
// The more you drink, the higher the water area reaches toward your goal. Tilt the phone and the blobs drift.

type Props = {
  width: number;
  height: number;
  progress: number; // 0...1
  sips: Sip[]; // today's drinks, newest first
  goalMl: number;
  units: Units;
  goalY: number; // where the goal line sits
  bottomY: number; // where "empty" sits (just above the white sheet)
};

const TAU = Math.PI * 2;
// Each drink keeps its own place on the screen.
const SLOTS: DrinkId[] = ['water', 'coffee', 'tea', 'juice', 'milk', 'sparkling', 'smoothie'];
// Where each one floats: [across, down], each 0 to 1. Spread out so the names don't land on each other.
const SPOT: [number, number][] = [
  [0.0, 0.35], // water
  [1.0, 0.62], // coffee
  [0.05, 1.0], // tea
  [1.0, 0.0], // juice
  [0.5, 0.55], // milk
  [0.45, 0.0], // sparkling
  [0.55, 1.0], // smoothie
];

export function WaterLevel({ width, height, progress, sips, goalMl, units, goalY, bottomY }: Props) {
  const span = Math.max(bottomY - goalY, 1);

  // Slow drifting keeps the blobs gently moving.
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(TAU, { duration: 18000, easing: Easing.linear }), -1, false);
  }, [t]);

  // Tilt of the phone, about -1 to 1 each way: the blobs slide the way you tip it.
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let alive = true;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !alive) return;
        Accelerometer.setUpdateInterval(32);
        sub = Accelerometer.addListener(({ x, y }) => {
          const spring = { damping: 16, stiffness: 60, mass: 1.2 };
          tiltX.value = withSpring(Math.max(-1, Math.min(1, x * 1.6)), spring);
          // Held upright, y is about -1; tipping it toward you or away changes it.
          tiltY.value = withSpring(Math.max(-1, Math.min(1, (y + 0.7) * 1.6)), spring);
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [tiltX, tiltY]);

  // Marks on the right: 0.5 L, 1 L, ... (or every 16 oz).
  const step = units === 'metric' ? 500 : 16 * ML_PER_OZ;
  const markCount = Math.max(Math.floor((goalMl - step * 0.4) / step), 0);

  // One blob per kind of drink, as big as the total you had of it today.
  const totals = new Map<DrinkId, number>();
  for (const sip of sips) totals.set(sip.drink, (totals.get(sip.drink) ?? 0) + sip.ml);
  const blobs = SLOTS.filter((d) => totals.has(d)).map((d) => ({ drink: d, ml: totals.get(d)!, slot: SLOTS.indexOf(d) }));

  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      {/* The calm background above the water. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="calm" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#E3E8F5" />
            <Stop offset="1" stopColor="#E8E3F5" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#calm)" />
      </Svg>

      {blobs.map((b) => (
        <SipBlob key={b.drink} drink={b.drink} ml={b.ml} slot={b.slot} units={units} width={width} goalY={goalY} bottomY={bottomY} t={t} tiltX={tiltX} tiltY={tiltY} />
      ))}

      {Array.from({ length: markCount }, (_, i) => {
        const ml = (i + 1) * step;
        const y = bottomY - (ml / goalMl) * span;
        return (
          <View key={i} style={[styles.mark, { top: y - 9, right: 16 }]}>
            <Text style={styles.markText}>{amount(units, Math.round(ml))}</Text>
            <View style={styles.markLine} />
          </View>
        );
      })}

      <View style={[styles.mark, { top: goalY - 9, right: 16 }]}>
        <Text style={styles.goalText}>Goal {amount(units, goalMl)}</Text>
        <View style={styles.goalLine}>
          {Array.from({ length: 8 }, (_, i) => (
            <View key={i} style={styles.dash} />
          ))}
        </View>
      </View>
    </View>
  );
}


type BlobProps = {
  drink: DrinkId;
  ml: number; // total for today
  slot: number; // which place in the pattern this blob takes
  units: Units;
  width: number;
  goalY: number;
  bottomY: number;
  t: SharedValue<number>;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
};


/** One kind of drink: a soft round blob with its name and amount. It grows in when it appears and drifts slowly. */
function SipBlob({ drink: drinkId, ml, slot, units, width, goalY, bottomY, t, tiltX, tiltY }: BlobProps) {
  const drink = DRINKS[drinkId];
  // Bigger drinks make bigger blobs.
  const r = 40 + 62 * Math.sqrt(Math.min(ml, 700) / 700);
  const size = r * 2;
  const [xFrac, yFrac] = SPOT[slot];
  const ph = slot * 1.7;
  const k = 0.6 + 0.3 * (slot % 3);

  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withSpring(1, { damping: 12, stiffness: 70 });
  }, [grow]);

  const style = useAnimatedStyle(() => {
    // Blobs float in the open space between the numbers and the white sheet.
    const top = goalY + 100;
    const room = Math.max(bottomY - size * 0.45 - top, 0);
    const x = (width - size) * xFrac + Math.cos(t.value + ph) * 10 + tiltX.value * 42 * k;
    const y = top + yFrac * room + Math.sin(t.value + ph * 1.3) * 8 + tiltY.value * 18 * k;
    return {
      transform: [
        { translateX: Math.max(-size * 0.25, Math.min(width - size - 40, x)) },
        { translateY: y },
        { scale: 0.15 + 0.85 * grow.value },
      ],
      opacity: Math.min(grow.value * 1.5, 1),
    };
  });

  const id = `blob-${drinkId}`;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={drink.color} stopOpacity={0.8} />
            <Stop offset="0.4" stopColor={drink.color} stopOpacity={0.62} />
            <Stop offset="1" stopColor={drink.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill={`url(#${id})`} />
      </Svg>
      <Text style={styles.blobName} numberOfLines={1}>
        {drink.name}
      </Text>
      <Text style={styles.blobLabel}>{amount(units, ml)}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  blobName: { fontSize: 15, fontWeight: weight.heavy, color: theme.ink },
  blobLabel: { fontSize: 11, fontWeight: weight.medium, color: 'rgba(20,20,25,0.65)', marginTop: 1 },
  mark: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, height: 18 },
  markText: { fontSize: 12, fontWeight: weight.medium, color: '#404554' },
  markLine: { width: 18, height: 1.5, backgroundColor: 'rgba(89,99,120,0.5)' },
  goalText: { fontSize: 12, fontWeight: weight.bold, color: theme.accent },
  goalLine: { flexDirection: 'row', gap: 4, width: 60 },
  dash: { width: 4, height: 2, backgroundColor: theme.accent, opacity: 0.7 },
});
