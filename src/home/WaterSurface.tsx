import { Accelerometer } from 'expo-sensors';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Text } from '../components/Text';
import { DRINKS, DrinkId, Sip } from '../drinks';
import { amount, ML_PER_OZ, Units } from '../units';

// The top of the home screen: a pale sky and one body of water with a moving surface.
// The water is a soft vertical gradient of what you drank: the first drink sits at the bottom, the newest
// on top, and each colour's height follows how much you had of it.

type Props = {
  width: number;
  height: number;
  progress: number; // 0...1
  todayMl: number;
  sips: Sip[]; // newest first
  goalMl: number;
  units: Units;
  goalY: number; // where a full goal reaches
  bottomY: number; // where "empty" sits (just above the white sheet)
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const TAU = Math.PI * 2;
const NAVY = '#1F2147';

/** Mixes a hex colour toward white (k = 0 keeps it, 1 is white). */
function lighten(hex: string, k: number) {
  const ch = (i: number) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - k) + 255 * k);
  return `#${[0, 1, 2].map((i) => ch(i).toString(16).padStart(2, '0')).join('')}`;
}

/** A drink's colour in the water: its pale colour with a little of the strong one. */
function waterTint(drink: DrinkId) {
  const { soft, color } = DRINKS[drink];
  const mix = (i: number) => Math.round(parseInt(soft.slice(1 + i * 2, 3 + i * 2), 16) * 0.75 + parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) * 0.25);
  return `#${[0, 1, 2].map((i) => mix(i).toString(16).padStart(2, '0')).join('')}`;
}

/** Colour stops for the water, from the surface down. */
export function waterStops(sips: Sip[], todayMl: number): { offset: number; color: string }[] {
  const totals = new Map<DrinkId, number>(); // insertion order = oldest drink first
  let logged = 0;
  for (const sip of [...sips].reverse()) {
    totals.set(sip.drink, (totals.get(sip.drink) ?? 0) + sip.ml);
    logged += sip.ml;
  }
  // Anything unexplained counts as water at the bottom.
  if (todayMl > logged) {
    const rest = new Map<DrinkId, number>([['water', (totals.get('water') ?? 0) + todayMl - logged]]);
    totals.forEach((ml, d) => d !== 'water' && rest.set(d, ml));
    totals.clear();
    rest.forEach((ml, d) => totals.set(d, ml));
  }
  const groups = [...totals.entries()].reverse(); // newest on top
  const sum = Math.max(groups.reduce((a, [, ml]) => a + ml, 0), 1);
  if (groups.length === 0) return [{ offset: 0, color: waterTint('water') }, { offset: 1, color: lighten(waterTint('water'), 0.5) }];
  const stops: { offset: number; color: string }[] = [];
  let cum = 0;
  groups.forEach(([drink, ml], i) => {
    const centre = (cum + ml / 2) / sum;
    cum += ml;
    const color = waterTint(drink);
    if (i === 0 && centre > 0.02) stops.push({ offset: 0, color });
    stops.push({ offset: Math.min(Math.max(centre, 0.001), 0.999), color });
  });
  const last = groups[groups.length - 1][0];
  stops.push({ offset: 1, color: lighten(waterTint(last), 0.5) });
  // A single drink: the colour fades lighter toward the bottom.
  if (groups.length === 1) return [stops[0], stops[stops.length - 1]].map((s, i) => ({ ...s, offset: i }));
  return stops;
}

/** The wavy top edge, then down the sides and along the bottom, as an SVG path. */
function wavePath(W: number, H: number, y: number, A: number, cycles: number, phase: number, slope: number) {
  'worklet';
  const n = 24;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W;
    const yy = y + A * Math.sin((i / n) * cycles * TAU + phase) + slope * (x - W / 2);
    d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + yy.toFixed(1) + ' ';
  }
  return d + 'L' + W + ' ' + H + ' L0 ' + H + ' Z';
}

export function WaterSurface({ width, height, progress, todayMl, sips, goalMl, units, goalY, bottomY }: Props) {
  const span = Math.max(bottomY - goalY, 1);
  const surface = useSharedValue(bottomY - progress * span);
  useEffect(() => {
    surface.value = withSpring(bottomY - progress * span, { damping: 18, stiffness: 90 });
  }, [progress, bottomY, span, surface]);

  // The surface keeps moving, and ripples harder for a moment when you add a drink.
  const t = useSharedValue(0);
  const amp = useSharedValue(1);
  useEffect(() => {
    t.value = withRepeat(withTiming(TAU, { duration: 6500, easing: Easing.linear }), -1, false);
  }, [t]);
  const lastMl = useRef(todayMl);
  useEffect(() => {
    if (todayMl !== lastMl.current) {
      amp.value = 2.6;
      amp.value = withTiming(1, { duration: 2600, easing: Easing.out(Easing.cubic) });
    }
    lastMl.current = todayMl;
  }, [todayMl, amp]);

  // Tipping the phone tips the water's surface.
  const slope = useSharedValue(0);
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let alive = true;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !alive) return;
        Accelerometer.setUpdateInterval(32);
        sub = Accelerometer.addListener(({ x }) => {
          slope.value = withSpring(-Math.max(-1, Math.min(1, x * 1.2)) * 0.12, { damping: 14, stiffness: 50, mass: 1.2 });
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [slope]);

  const back = useAnimatedProps(() => ({ d: wavePath(width, bottomY, surface.value + 4, 8 * amp.value, 1.3, t.value, slope.value) }));
  const front = useAnimatedProps(() => ({ d: wavePath(width, bottomY, surface.value - 4, 6 * amp.value, 1, -2 * t.value, slope.value) }));

  const stops = useMemo(() => waterStops(sips, todayMl), [sips, todayMl]);
  const floorColor = stops[stops.length - 1].color;

  // Marks on the left: 0.5 L, 1 L, ... (or every 16 oz). Just numbers, no lines.
  const step = units === 'metric' ? 500 : 16 * ML_PER_OZ;
  const markCount = Math.max(Math.floor((goalMl - step * 0.4) / step), 0);

  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#EDF6FF" />
            <Stop offset="1" stopColor="#DDEEFF" />
          </LinearGradient>
          <LinearGradient id="mix" x1="0" y1="0" x2="0" y2="1">
            {stops.map((s, i) => (
              <Stop key={i} offset={s.offset} stopColor={s.color} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#sky)" />
        {progress > 0 && (
          <>
            <AnimatedPath animatedProps={back} fill="url(#mix)" fillOpacity={0.6} />
            <AnimatedPath animatedProps={front} fill="url(#mix)" fillOpacity={0.85} />
            {/* Behind the sheet's rounded corners, the water carries on in its bottom colour. */}
            <Rect x={0} y={bottomY - 1} width={width} height={Math.max(height - bottomY + 1, 0)} fill={floorColor} fillOpacity={0.94} />
          </>
        )}
      </Svg>

      {Array.from({ length: markCount }, (_, i) => {
        const ml = (i + 1) * step;
        return (
          <Text key={i} style={[styles.mark, { top: bottomY - (ml / goalMl) * span - 9 }]}>
            {amount(units, Math.round(ml))}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', left: 24, height: 18, fontSize: 13, lineHeight: 18, fontWeight: '600', color: 'rgba(31,33,71,0.5)' },
});
