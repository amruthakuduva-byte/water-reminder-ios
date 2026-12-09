import { Accelerometer } from 'expo-sensors';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import Animated, { SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { DRINKS, DrinkId, Sip } from '../drinks';
import { theme, weight } from '../theme';
import { amount, Units } from '../units';

// The top of the home screen: every kind of drink you had today is a soft gradient bubble, as big as the total you had.
// The bubbles are little physical objects: they drop in, bump into each other, pile up, and roll when you tilt the phone.

type Props = {
  width: number;
  height: number;
  sips: Sip[]; // today's drinks, newest first
  units: Units;
  zoneTop: number; // where the bubbles' space starts
  bottomY: number; // where the white sheet starts
};

// One place for each kind of drink, so a bubble keeps its slot.
const SLOTS: DrinkId[] = ['water', 'coffee', 'tea', 'juice', 'milk', 'sparkling', 'smoothie'];
const N = SLOTS.length;
const STRIDE = 5; // per bubble: x, y, vx, vy, radius
const MAX_R = 110; // the biggest a bubble is ever drawn
const GRAVITY = 1500; // pixels per second per second
const HIT = 0.86; // bubbles are soft at the edges, so they touch a little inside their glow

export function WaterBubbles({ width, height, sips, units, zoneTop, bottomY }: Props) {
  // The box the bubbles live in: above the white sheet and the + button.
  const zoneH = Math.max(bottomY - 30 - zoneTop, 60);
  // The bubbles gather in a cluster a bit narrower than the screen, so they stack up instead of lining up in a row.
  const clusterW = width * 0.76;
  const offsetX = (width - clusterW) / 2;

  const bodies = useSharedValue<number[]>(new Array(N * STRIDE).fill(0));
  const targets = useSharedValue<number[]>(new Array(N).fill(0)); // the radius each bubble is growing toward
  const boxW = useSharedValue(width);
  const boxH = useSharedValue(zoneH);
  // Which way "down" is, from the phone's tilt (screen coordinates: x to the right, y down).
  const gx = useSharedValue(0);
  const gy = useSharedValue(1);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let alive = true;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !alive) return;
        Accelerometer.setUpdateInterval(32);
        sub = Accelerometer.addListener(({ x, y }) => {
          // The reading is the pull of gravity in the phone's own directions: x to the right, y up the screen.
          gx.value = Math.max(-1.2, Math.min(1.2, x * 1.3));
          // A small constant pull down, so they still settle when the phone is lying flat.
          gy.value = Math.max(-1.2, Math.min(1.2, -y * 1.3)) + 0.25;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [gx, gy]);

  // One bubble per kind of drink. Sizes: together they fill about 60% of the box, bigger drinks bigger.
  const totals = new Map<DrinkId, number>();
  for (const sip of sips) totals.set(sip.drink, (totals.get(sip.drink) ?? 0) + sip.ml);
  const present = SLOTS.filter((d) => totals.has(d));
  const key = present.map((d) => `${d}${Math.round(totals.get(d)! / 5)}`).join('|');
  useEffect(() => {
    boxW.value = clusterW;
    boxH.value = zoneH;
    const mls = SLOTS.map((d) => totals.get(d) ?? 0);
    const sumSqrt = mls.reduce((a, ml) => a + Math.sqrt(ml), 0);
    const maxR = Math.min(MAX_R, zoneH / 2 - 4);
    // r = k * sqrt(ml) gives area proportional to the amount. k is chosen so the bubbles fill ~60% of the box.
    const fill = 0.6 * clusterW * zoneH;
    const k = sumSqrt > 0 ? Math.sqrt(fill / Math.PI) / Math.sqrt(mls.reduce((a, ml) => a + ml, 0)) : 0;
    targets.value = mls.map((ml) => (ml > 0 ? Math.max(Math.min(k * Math.sqrt(ml), maxR), Math.min(36, maxR)) : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, clusterW, zoneH]);

  // The physics, once per frame: gravity, walls, and bubbles pushing each other apart.
  useFrameCallback((frame) => {
    'worklet';
    const W = boxW.value;
    const H = boxH.value;
    const tg = targets.value;
    const b = bodies.value.slice();
    const dt = Math.min((frame.timeSincePreviousFrame ?? 16) / 1000, 1 / 30);
    const steps = 3;
    const h = dt / steps;

    // Grow or shrink toward the target size; a brand new bubble starts at the top.
    for (let i = 0; i < N; i++) {
      const o = i * STRIDE;
      if (tg[i] > 0 && b[o + 4] < 0.5) {
        b[o] = W * (0.35 + 0.3 * Math.random());
        b[o + 1] = 10 + i * 12;
        b[o + 2] = 0;
        b[o + 3] = 0;
        b[o + 4] = 1;
      }
      b[o + 4] += (tg[i] - b[o + 4]) * 0.12;
      if (tg[i] === 0 && b[o + 4] < 0.5) b[o + 4] = 0;
    }

    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) {
        const o = i * STRIDE;
        const r = b[o + 4];
        if (r <= 0) continue;
        const cr = r * HIT;
        // A gentle pull toward the middle, so they gather into one cluster.
        b[o + 2] += (gx.value * GRAVITY + ((W / 2 - b[o]) / W) * GRAVITY * 0.5) * h;
        b[o + 3] += gy.value * GRAVITY * h;
        b[o + 2] *= 0.996;
        b[o + 3] *= 0.996;
        b[o] += b[o + 2] * h;
        b[o + 1] += b[o + 3] * h;
        if (b[o] < cr) {
          b[o] = cr;
          b[o + 2] = Math.abs(b[o + 2]) * 0.3;
        } else if (b[o] > W - cr) {
          b[o] = W - cr;
          b[o + 2] = -Math.abs(b[o + 2]) * 0.3;
        }
        if (b[o + 1] < cr) {
          b[o + 1] = cr;
          b[o + 3] = Math.abs(b[o + 3]) * 0.3;
        } else if (b[o + 1] > H - cr) {
          b[o + 1] = H - cr;
          b[o + 3] = -Math.abs(b[o + 3]) * 0.3;
        }
      }
      // Bubbles bump into each other. Heavier (bigger) ones move less.
      for (let i = 0; i < N; i++) {
        const oi = i * STRIDE;
        if (b[oi + 4] <= 0) continue;
        for (let j = i + 1; j < N; j++) {
          const oj = j * STRIDE;
          if (b[oj + 4] <= 0) continue;
          let dx = b[oj] - b[oi];
          let dy = b[oj + 1] - b[oi + 1];
          let d = Math.sqrt(dx * dx + dy * dy);
          const min = (b[oi + 4] + b[oj + 4]) * HIT;
          if (d >= min) continue;
          if (d < 0.001) {
            dx = 1;
            dy = 0;
            d = 1;
          }
          let nx = dx / d;
          let ny = dy / d;
          // Two bubbles side by side on the floor would only ever squeeze each other sideways. A small, steady
          // tilt of the push (different for each pair) lets one climb on top of the other, like real bubbles.
          if (Math.abs(ny) < 0.35) {
            const a = (((i * 31 + j * 17) % 7) - 3) * 0.12;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const rx = nx * ca - ny * sa;
            ny = nx * sa + ny * ca;
            nx = rx;
          }
          const mi = b[oi + 4] * b[oi + 4];
          const mj = b[oj + 4] * b[oj + 4];
          const over = min - d;
          b[oi] -= nx * over * (mj / (mi + mj));
          b[oi + 1] -= ny * over * (mj / (mi + mj));
          b[oj] += nx * over * (mi / (mi + mj));
          b[oj + 1] += ny * over * (mi / (mi + mj));
          const vn = (b[oj + 2] - b[oi + 2]) * nx + (b[oj + 3] - b[oi + 3]) * ny;
          if (vn < 0) {
            const imp = (-(1 + 0.25) * vn) / (1 / mi + 1 / mj);
            b[oi + 2] -= (imp / mi) * nx;
            b[oi + 3] -= (imp / mi) * ny;
            b[oj + 2] += (imp / mj) * nx;
            b[oj + 3] += (imp / mj) * ny;
          }
        }
      }
    }
    bodies.value = b;
  });

  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      {/* The calm background. */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="calm" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#EEECEF" />
            <Stop offset="1" stopColor="#EDEBEE" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#calm)" />
      </Svg>

      {present.map((d) => (
        <Bubble key={d} drink={d} ml={totals.get(d)!} slot={SLOTS.indexOf(d)} units={units} bodies={bodies} top={zoneTop} left={offsetX} />
      ))}
    </View>
  );
}

type BubbleProps = {
  drink: DrinkId;
  ml: number; // total for today
  slot: number;
  units: Units;
  bodies: SharedValue<number[]>;
  top: number; // where the box starts on the screen
  left: number;
};

/** One kind of drink: a soft round gradient with its name and amount. Its place and size come from the physics. */
function Bubble({ drink: drinkId, ml, slot, units, bodies, top, left }: BubbleProps) {
  const drink = DRINKS[drinkId];
  const place = useAnimatedStyle(() => {
    const o = slot * STRIDE;
    return { transform: [{ translateX: left + bodies.value[o] }, { translateY: top + bodies.value[o + 1] }] };
  });
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(bodies.value[slot * STRIDE + 4], 0.01) / MAX_R }] }));
  const label = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (bodies.value[slot * STRIDE + 4] - 20) / 14)) }));

  const id = `bubble-${drinkId}`;
  return (
    <Animated.View style={[styles.anchor, place]}>
      <Animated.View style={[styles.disc, disc]}>
        <Svg width={MAX_R * 2} height={MAX_R * 2}>
          <Defs>
            <RadialGradient id={id} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={drink.color} stopOpacity={0.92} />
              <Stop offset="0.55" stopColor={drink.color} stopOpacity={0.78} />
              <Stop offset="1" stopColor={drink.color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={MAX_R} cy={MAX_R} r={MAX_R} fill={`url(#${id})`} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.label, label]}>
        <Text style={styles.name} numberOfLines={1}>
          {drink.name}
        </Text>
        <Text style={styles.amount}>{amount(units, ml)}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The anchor sits at the middle of the bubble.
  anchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  disc: { position: 'absolute', left: -MAX_R, top: -MAX_R, width: MAX_R * 2, height: MAX_R * 2 },
  label: { position: 'absolute', left: -60, top: -20, width: 120, height: 40, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: weight.heavy, color: theme.ink },
  amount: { fontSize: 11, fontWeight: weight.medium, color: 'rgba(20,20,25,0.65)', marginTop: 1 },
});
