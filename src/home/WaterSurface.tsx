import { Accelerometer } from 'expo-sensors';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, runOnJS, SharedValue, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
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
  clear?: boolean; // no sky behind the water: it sits in a card of its own
  bare?: boolean; // just the card's fixed gradient and the scale, no water
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const TAU = Math.PI * 2;
const NAVY = '#1F2147';

// Colour mixing in OKLab, so two colours blend evenly with no hard edge or muddy dip.
type Lab = [number, number, number];
const toLinear = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const fromLinear = (c: number) => Math.round(Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)) * 255);
function hexToLab(hex: string): Lab {
  const [r, g, b] = [0, 1, 2].map((i) => toLinear(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function labToHex([L, a, b]: Lab) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((c) => fromLinear(c).toString(16).padStart(2, '0')).join('')}`;
}
const smoother = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/**
 * Colour stops for the water, from the surface down: the oldest drink at the bottom, the newest on top, each
 * as tall as how much you had. Neighbours blend over a soft stretch (many small steps), so there are no lines.
 * `f` is how much of the water shape is actually in view above the sheet (the shape runs on behind it).
 */
type Stop_ = { offset: number; color: string; o?: number };

export function waterStops(sips: Sip[], todayMl: number, f: number): Stop_[] {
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
  const labs = groups.map(([d]) => hexToLab(DRINKS[d].tint));
  if (groups.length === 0) labs.push(hexToLab(DRINKS.water.tint));

  const N = 28;
  const stops: Stop_[] = [];
  const single = labs.length === 1;
  const light: Lab = [labs[0][0] + (1 - labs[0][0]) * 0.3, labs[0][1] * 0.7, labs[0][2] * 0.7];
  const fracs = groups.map(([, ml]) => ml / sum);
  const bounds: { at: number; w: number }[] = [];
  let cum = 0;
  for (let k = 1; k < groups.length; k++) {
    cum += fracs[k - 1];
    bounds.push({ at: cum, w: Math.min(0.4, 0.325 * (fracs[k - 1] + fracs[k])) }); // each colour melts into the next, centre to centre, like a sunset
  }
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const lab: Lab = [...labs[0]] as Lab;
    if (single) {
      for (let c = 0; c < 3; c++) lab[c] += smoother(u) * (light[c] - labs[0][c]);
    }
    bounds.forEach((bd, k) => {
      const w = Math.max(bd.w, 0.005);
      const t = smoother((u - (bd.at - w)) / (2 * w));
      for (let c = 0; c < 3; c++) lab[c] += t * (labs[k + 1][c] - labs[k][c]);
    });
    // The top of the water fades in from the sky, so there is no hard edge.
    stops.push({ offset: u * f, color: labToHex(lab), o: smoother(Math.min(u / 0.3, 1)) });
  }
  // The shape runs on behind the sheet in the bottom drink's colour, so the sheet's corners never show a seam.
  stops.push({ offset: 1, color: stops[stops.length - 1].color });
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

type Stops = Stop_[];

/** One body of water: two soft wave layers filled with the colour stops. */
function WaterBody({ id, stops, width, height, surface, t, amp, slope }: { id: string; stops: Stops; width: number; height: number; surface: SharedValue<number>; t: SharedValue<number>; amp: SharedValue<number>; slope: SharedValue<number> }) {
  // The motion is small and slow: a gentle swell, like real water in a glass.
  const back = useAnimatedProps(() => ({ d: wavePath(width, height, surface.value + 2, 3.2 * amp.value, 1.2, t.value, slope.value) }));
  const front = useAnimatedProps(() => ({ d: wavePath(width, height, surface.value - 2, 2.4 * amp.value, 0.9, -2 * t.value + 1.7, slope.value) }));
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {stops.map((st, i) => (
            <Stop key={i} offset={st.offset} stopColor={st.color} stopOpacity={st.o ?? 1} />
          ))}
        </LinearGradient>
      </Defs>
      <AnimatedPath animatedProps={back} fill={`url(#${id})`} fillOpacity={0.7} />
      <AnimatedPath animatedProps={front} fill={`url(#${id})`} fillOpacity={0.88} />
    </Svg>
  );
}

export function WaterSurface({ width, height, progress, todayMl, sips, goalMl, units, goalY, bottomY, clear, bare }: Props) {
  const span = Math.max(bottomY - goalY, 1);
  const surface = useSharedValue(bottomY - progress * span);
  useEffect(() => {
    surface.value = withSpring(bottomY - progress * span, { damping: 18, stiffness: 90 });
  }, [progress, bottomY, span, surface]);

  // The surface keeps moving slowly, and ripples a little more for a moment when you add a drink.
  const t = useSharedValue(0);
  const amp = useSharedValue(1);
  useEffect(() => {
    t.value = withRepeat(withTiming(TAU, { duration: 11000, easing: Easing.linear }), -1, false);
  }, [t]);
  const lastMl = useRef(todayMl);
  useEffect(() => {
    if (todayMl !== lastMl.current) {
      amp.value = 1.8;
      amp.value = withTiming(1, { duration: 2800, easing: Easing.out(Easing.cubic) });
    }
    lastMl.current = todayMl;
  }, [todayMl, amp]);

  // Tipping the phone tips the water's surface, just slightly.
  const slope = useSharedValue(0);
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let alive = true;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !alive) return;
        Accelerometer.setUpdateInterval(32);
        sub = Accelerometer.addListener(({ x }) => {
          slope.value = withSpring(-Math.max(-1, Math.min(1, x * 1.2)) * 0.06, { damping: 16, stiffness: 40, mass: 1.4 });
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [slope]);

  // How much of the water shape is above the sheet (it runs on to the bottom of the screen behind it).
  const top = bottomY - progress * span;
  const f = Math.min(Math.max((bottomY - top) / Math.max(height - top, 1), 0.05), 1);
  const stops = useMemo(() => waterStops(sips, todayMl, f), [sips, todayMl, f]);

  // When the colours change (a new drink), the new water fades in over the old, so nothing jumps.
  const [layers, setLayers] = useState<{ id: number; stops: Stops }[]>([{ id: 0, stops }]);
  const next = useRef(1);
  const fade = useSharedValue(1);
  const dropOld = useCallback(() => setLayers((l) => l.slice(-1)), []);
  const key = JSON.stringify(stops);
  const lastKey = useRef(key);
  useEffect(() => {
    if (key === lastKey.current) return;
    lastKey.current = key;
    const id = next.current++;
    setLayers((l) => [l[l.length - 1], { id, stops }]);
    fade.value = 0;
    fade.value = withTiming(1, { duration: 800, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (done) runOnJS(dropOld)();
    });
  }, [key, stops, fade, dropOld]);
  const topLayer = useAnimatedStyle(() => ({ opacity: fade.value }));

  // Marks on the left: 0.5 L, 1 L, ... (or every 16 oz). Just numbers, no lines.
  const step = units === 'metric' ? 500 : 16 * ML_PER_OZ;
  const markCount = Math.max(Math.floor((goalMl - step * 0.4) / step), 0);

  return (
    <View style={{ width, height, overflow: 'hidden' }} pointerEvents="none">
      {!clear && <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#EDF6FF" />
            <Stop offset="1" stopColor="#DDEEFF" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#sky)" />
      </Svg>}

      {bare && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            {/* The gradient from the Figma design, top to bottom. */}
            <LinearGradient id="card" x1="0" y1="0" x2="0.05" y2="1">
              <Stop offset="0.019" stopColor="#EB5C52" stopOpacity={0.92} />
              <Stop offset="0.431" stopColor="#F29E66" stopOpacity={0.85} />
              <Stop offset="0.785" stopColor="#C7D6E0" stopOpacity={0.65} />
              <Stop offset="1" stopColor="#E0E8ED" stopOpacity={0.55} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#card)" />
        </Svg>
      )}

      {!bare && progress > 0 &&
        layers.map((layer, i) => (
          <Animated.View key={layer.id} style={[StyleSheet.absoluteFill, i === layers.length - 1 && layers.length > 1 ? topLayer : null]}>
            <WaterBody id={`mix${layer.id}`} stops={layer.stops} width={width} height={height} surface={surface} t={t} amp={amp} slope={slope} />
          </Animated.View>
        ))}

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
