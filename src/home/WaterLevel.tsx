import { Accelerometer } from 'expo-sensors';
import { useEffect, useMemo } from 'react';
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
import { amount, Units } from '../units';

// The top of the home screen: every drink you had today is a soft, glowing blob floating in the water area.
// The more you drink, the higher the water area reaches toward your goal. Tilt the phone and the blobs drift.

type Props = {
  width: number;
  height: number;
  sips: Sip[]; // today's drinks, newest first
  units: Units;
  goalY: number; // where the goal line sits
  bottomY: number; // where "empty" sits (just above the white sheet)
};

const TAU = Math.PI * 2;
// Each drink keeps its own place on the screen.
const SLOTS: DrinkId[] = ['water', 'coffee', 'tea', 'juice', 'milk', 'sparkling', 'smoothie'];
// Roughly where each one likes to float to start with: [across, down], each 0 to 1.
const SPOT: [number, number][] = [
  [0.0, 0.35], // water
  [1.0, 0.7], // coffee
  [0.05, 1.0], // tea
  [1.0, 0.0], // juice
  [0.5, 0.55], // milk
  [0.45, 0.0], // sparkling
  [0.55, 1.0], // smoothie
];

type Placed = { drink: DrinkId; ml: number; slot: number; r: number; x: number; y: number };

/**
 * Lay the blobs out so none of them sit on top of another and all of them fit in the box:
 * start from each one's favourite spot, push overlapping pairs apart, and shrink them all a little if it still doesn't fit.
 */
function layOut(items: { drink: DrinkId; ml: number; slot: number }[], boxW: number, boxH: number): Placed[] {
  const maxR = Math.max(Math.min(78, boxH / 2 - 2), 24);
  const want = items.map((it) => Math.min(30 + 46 * Math.sqrt(Math.min(it.ml, 700) / 700), maxR));
  let scale = 1;
  let out: Placed[] = [];
  for (let attempt = 0; attempt < 14; attempt++) {
    const r = want.map((w) => Math.max(w * scale, 22));
    const pos = items.map((it, i) => ({
      x: r[i] + (boxW - 2 * r[i]) * SPOT[it.slot][0],
      y: r[i] + (boxH - 2 * r[i]) * SPOT[it.slot][1],
    }));
    for (let iter = 0; iter < 240; iter++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          let dx = pos[j].x - pos[i].x;
          let dy = pos[j].y - pos[i].y;
          let d = Math.hypot(dx, dy);
          const min = (r[i] + r[j]) * 0.92 + 4;
          if (d < min) {
            if (d < 0.01) {
              dx = 1;
              dy = 0.3 * (j - i);
              d = Math.hypot(dx, dy);
            }
            const push = (min - d) / 2;
            pos[i].x -= (dx / d) * push;
            pos[i].y -= (dy / d) * push;
            pos[j].x += (dx / d) * push;
            pos[j].y += (dy / d) * push;
          }
        }
      }
      for (let i = 0; i < items.length; i++) {
        pos[i].x = Math.max(r[i], Math.min(boxW - r[i], pos[i].x));
        pos[i].y = Math.max(r[i], Math.min(boxH - r[i], pos[i].y));
      }
    }
    let worst = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const min = (r[i] + r[j]) * 0.92 + 4;
        worst = Math.max(worst, min - Math.hypot(pos[j].x - pos[i].x, pos[j].y - pos[i].y));
      }
    }
    out = items.map((it, i) => ({ ...it, r: r[i], x: pos[i].x, y: pos[i].y }));
    if (worst < 2) break;
    scale *= 0.92;
  }
  return out;
}

export function WaterLevel({ width, height, sips, units, goalY, bottomY }: Props) {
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

  // One blob per kind of drink, as big as the total you had of it today.
  const totals = new Map<DrinkId, number>();
  for (const sip of sips) totals.set(sip.drink, (totals.get(sip.drink) ?? 0) + sip.ml);
  const items = SLOTS.filter((d) => totals.has(d)).map((d) => ({ drink: d, ml: totals.get(d)!, slot: SLOTS.indexOf(d) }));
  // The box for the blobs: below the numbers, above the white sheet and the + button.
  const zoneTop = goalY + 95;
  const zoneH = Math.max(bottomY - 34 - zoneTop, 60);
  const key = items.map((it) => `${it.drink}${Math.round(it.ml / 5)}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blobs = useMemo(() => layOut(items, width, zoneH), [key, width, zoneH]);

  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      {/* The calm background above the water. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="calm" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#EEECEF" />
            <Stop offset="1" stopColor="#EDEBEE" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#calm)" />
      </Svg>

      {blobs.map((b) => (
        <SipBlob key={b.drink} drink={b.drink} ml={b.ml} slot={b.slot} r={b.r} cx={b.x} cy={zoneTop + b.y} units={units} t={t} tiltX={tiltX} tiltY={tiltY} />
      ))}
    </View>
  );
}


type BlobProps = {
  drink: DrinkId;
  ml: number; // total for today
  slot: number;
  r: number; // radius
  cx: number; // where its middle goes
  cy: number;
  units: Units;
  t: SharedValue<number>;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
};

/** One kind of drink: a soft round blob with its name and amount. It grows in when it appears and drifts a little. */
function SipBlob({ drink: drinkId, ml, slot, r, cx, cy, units, t, tiltX, tiltY }: BlobProps) {
  const drink = DRINKS[drinkId];
  const size = r * 2;
  const ph = slot * 1.7;
  const k = 0.6 + 0.3 * (slot % 3);

  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withSpring(1, { damping: 12, stiffness: 70 });
  }, [grow]);

  // When the layout changes (a new drink, or the sheet is pulled down), the blob glides to its new place.
  const px = useSharedValue(cx);
  const py = useSharedValue(cy);
  useEffect(() => {
    px.value = withSpring(cx, { damping: 18, stiffness: 90 });
    py.value = withSpring(cy, { damping: 18, stiffness: 90 });
  }, [cx, cy, px, py]);

  const style = useAnimatedStyle(() => {
    // Only a small drift, so the blobs never run into each other.
    const x = px.value - r + Math.cos(t.value + ph) * 4 + tiltX.value * 12 * k;
    const y = py.value - r + Math.sin(t.value + ph * 1.3) * 4 + tiltY.value * 7 * k;
    return {
      transform: [{ translateX: x }, { translateY: y }, { scale: 0.15 + 0.85 * grow.value }],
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
});
