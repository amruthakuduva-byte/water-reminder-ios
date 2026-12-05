import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { DRINKS, DrinkId } from '../drinks';
import { HAS_CHROME, LiquidChrome } from './LiquidChrome';
import { theme, weight } from '../theme';
import { amount, ML_PER_OZ, Units } from '../units';

// The top of the home screen: a soft gradient "water" that rises toward your goal.
// Its colours come from what you drank today: mostly water looks blue, juice adds peach, coffee adds tan.

type Props = {
  width: number;
  height: number;
  progress: number; // 0...1
  mix: { drink: DrinkId; share: number }[]; // biggest first
  goalMl: number;
  units: Units;
  goalY: number; // where the goal line sits
  bottomY: number; // where "empty" sits (just above the white sheet)
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Blend two #rrggbb colours: 0 gives a, 1 gives b. */
function blend(a: string, b: string, k: number) {
  const ch = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
const WELL = '#0A0A0E';

/** The three ridges take the colours of what you drank: the biggest drink on top, the next one deeper, the third darker still. */
function ridgeColours(mix: Props['mix']) {
  const d0 = DRINKS[mix[0]?.drink ?? 'water'];
  const d1 = mix[1] ? DRINKS[mix[1].drink] : d0;
  const d2 = mix[2] ? DRINKS[mix[2].drink] : d1;
  return {
    top: [d0.soft, d0.color],
    mid: [blend(d1.color, WELL, 0.2), blend(d1.color, WELL, 0.65)],
    low: [blend(d2.color, WELL, 0.88), WELL],
    glow: [blend(d0.soft, '#ffffff', 0.55), d0.soft, d1.color],
  };
}

// Each ridge: how far below the surface it starts, how tall its waves are, how many fit across, how fast they move.
type RidgeSpec = { top: number; amp: number; freq: number; speed: number; phase: number };
const RIDGES: RidgeSpec[] = [
  { top: 60, amp: 11, freq: 1.7, speed: 1, phase: 0 },
  { top: 125, amp: 15, freq: 1.3, speed: -1, phase: 2 },
  { top: 200, amp: 19, freq: 1.0, speed: 1, phase: 4 },
];

/** A wavy band of colour that slowly rolls sideways. The glow is a light line along its top edge. */
function Ridge({ t, width, height, spec, fill, glow }: { t: SharedValue<number>; width: number; height: number; spec: RidgeSpec; fill: string; glow?: string }) {
  const edge = (time: number) => {
    'worklet';
    let d = '';
    for (let x = 0; x <= width + 10; x += 10) {
      const k = (x / width) * TAU * spec.freq;
      const y = spec.top + spec.amp * Math.sin(k + time * spec.speed + spec.phase) + spec.amp * 0.45 * Math.sin(k * 1.9 - time * 2 * spec.speed + spec.phase * 2);
      d += `${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(1)} `;
    }
    return d;
  };
  const body = useAnimatedProps(() => ({ d: `${edge(t.value)}L${width + 10} ${height} L0 ${height} Z` }));
  const line = useAnimatedProps(() => ({ d: edge(t.value) }));
  return (
    <>
      <AnimatedPath animatedProps={body} fill={fill} />
      {glow ? <AnimatedPath animatedProps={line} fill="none" stroke={glow} strokeWidth={2.5} strokeOpacity={0.55} /> : null}
    </>
  );
}
const TAU = Math.PI * 2;

// Fixed spots for up to four colours, so the blend looks the same every time.
const SPOTS = [
  [0.2, 0.55],
  [0.85, 0.7],
  [0.5, 0.95],
  [0.1, 1.05],
];

export function WaterLevel({ width, height, progress, mix, goalMl, units, goalY, bottomY }: Props) {
  const pal = useMemo(() => ridgeColours(mix), [mix]);
  const span = Math.max(bottomY - goalY, 1);
  const surface = useSharedValue(bottomY - progress * span);
  useEffect(() => {
    surface.value = withSpring(bottomY - progress * span, { damping: 18, stiffness: 90 });
  }, [progress, bottomY, span, surface]);
  // Slow drifting keeps the colours moving, and every new drink stirs them a couple of times round.
  const t = useSharedValue(0);
  const swirl = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(TAU, { duration: 18000, easing: Easing.linear }), -1, false);
  }, [t]);
  const mixKey = mix.map((m) => `${m.drink}${Math.round(m.share * 20)}`).join('|');
  const lastKey = useRef(mixKey);
  useEffect(() => {
    if (lastKey.current === mixKey) return;
    lastKey.current = mixKey;
    // Two whole turns, so the colours come back to where they were headed, only blended.
    swirl.value = withTiming(swirl.value + 2 * TAU, { duration: 3200, easing: Easing.out(Easing.cubic) });
  }, [mixKey, swirl]);

  // The water is drawn tall enough for a full glass, and slides up and down.
  const waterHeight = height - goalY + 60;
  const waterStyle = useAnimatedStyle(() => ({ transform: [{ translateY: surface.value - 60 }] }));

  // The nine colours of the water: the biggest drink gives the bright and light ones, the others the deeper ones.
  const chromeColours = useMemo(() => {
    const d0 = DRINKS[mix[0]?.drink ?? 'water'];
    const d1 = mix[1] ? DRINKS[mix[1].drink] : d0;
    const d2 = mix[2] ? DRINKS[mix[2].drink] : d1;
    return [
      d0.color,
      d0.soft,
      blend(d1.color, WELL, 0.78),
      blend(d1.color, WELL, 0.45),
      blend(d2.color, WELL, 0.82),
      blend(d0.color, d0.soft, 0.4),
      blend(d2.color, WELL, 0.8),
      blend(d1.color, d1.soft, 0.3),
      blend(d0.soft, d1.soft, 0.5),
    ];
  }, [mix]);

  // A little film grain over the water.
  const grain = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: 220 }, () => [rnd() * width, rnd() * waterHeight, 0.6 + rnd() * 0.7, rnd() > 0.5] as const);
  }, [width, waterHeight]);
  // Marks that sit under the water are drawn light so you can still read them.
  const surfaceNow = bottomY - progress * span;
  // Marks on the right: 0.5 L, 1 L, ... (or every 16 oz).
  const step = units === 'metric' ? 500 : 16 * ML_PER_OZ;
  const markCount = Math.max(Math.floor((goalMl - step * 0.4) / step), 0);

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

      {progress > 0 && HAS_CHROME && <LiquidChrome width={width} height={height} surface={surface} stir={swirl} colours={chromeColours} />}
      {progress > 0 && !HAS_CHROME && (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: waterHeight }, waterStyle]}>
          <Svg width={width} height={waterHeight}>
            <Defs>
              {/* Three ridges, light violet on top, deep indigo, then near black. */}
              <LinearGradient id="ridge1" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={pal.top[0]} />
                <Stop offset="1" stopColor={pal.top[1]} />
              </LinearGradient>
              <LinearGradient id="ridge2" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={pal.mid[0]} />
                <Stop offset="1" stopColor={pal.mid[1]} />
              </LinearGradient>
              <LinearGradient id="ridge3" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={pal.low[0]} />
                <Stop offset="1" stopColor={pal.low[1]} />
              </LinearGradient>
              {mix.slice(0, 4).map((m, i) => (
                <RadialGradient key={m.drink} id={`blob${i}`} cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={DRINKS[m.drink].color} stopOpacity={0.75} />
                  <Stop offset="0.55" stopColor={DRINKS[m.drink].color} stopOpacity={0.35} />
                  <Stop offset="1" stopColor={DRINKS[m.drink].color} stopOpacity={0} />
                </RadialGradient>
              ))}
              {/* The drink colours only show inside the water. */}
              <Mask id="body" x="0" y="0" width={width} height={waterHeight} maskUnits="userSpaceOnUse">
                <Ridge t={t} width={width} height={waterHeight} spec={RIDGES[0]} fill="#fff" />
              </Mask>
            </Defs>
            <Ridge t={t} width={width} height={waterHeight} spec={RIDGES[0]} fill="url(#ridge1)" glow={pal.glow[0]} />
            <G mask="url(#body)">
              {mix.slice(0, 4).map((m, i) => (
                <Blob key={m.drink} index={i} drink={m.drink} share={m.share} width={width} bottomY={bottomY} surface={surface} t={t} swirl={swirl} />
              ))}
            </G>
            <Ridge t={t} width={width} height={waterHeight} spec={RIDGES[1]} fill="url(#ridge2)" glow={pal.glow[1]} />
            <Ridge t={t} width={width} height={waterHeight} spec={RIDGES[2]} fill="url(#ridge3)" glow={pal.glow[2]} />
            {grain.map((g, i) => (
              <Circle key={i} cx={g[0]} cy={g[1]} r={g[2]} fill={g[3] ? '#fff' : '#000'} opacity={g[3] ? 0.07 : 0.1} />
            ))}
          </Svg>
        </Animated.View>
      )}

      {Array.from({ length: markCount }, (_, i) => {
        const ml = (i + 1) * step;
        const y = bottomY - (ml / goalMl) * span;
        return (
          <View key={i} style={[styles.mark, { top: y - 9, right: 16 }]}>
            <Text style={[styles.markText, y > surfaceNow + 4 && styles.markTextLight]}>{amount(units, Math.round(ml))}</Text>
            <View style={[styles.markLine, y > surfaceNow + 4 && styles.markLineLight]} />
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
  index: number;
  drink: DrinkId;
  share: number;
  width: number;
  bottomY: number;
  surface: SharedValue<number>;
  t: SharedValue<number>;
  swirl: SharedValue<number>;
};

/** One drink's colour: a soft spot that drifts, gets swept round when you stir, and grows in when it first appears. */
function Blob({ index, drink, share, width, bottomY, surface, t, swirl }: BlobProps) {
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) });
  }, [grow]);
  const radius = width * (0.55 + 0.6 * share) * 0.75;
  const animatedProps = useAnimatedProps(() => {
    // Spots are placed in the part of the water you can see.
    const visible = Math.max(bottomY - surface.value + 60, 1);
    const ph = index * 1.9;
    const x = SPOTS[index][0] * width + Math.cos(t.value + ph) * width * 0.16;
    const y = SPOTS[index][1] * visible + (Math.sin(t.value + ph * 1.3) * 0.06 + Math.sin(2 * t.value + ph) * 0.03) * visible;
    // Sweep the spot round the middle of the water while it is being stirred.
    const mx = width / 2;
    const my = visible * 0.6;
    const a = swirl.value;
    const dx = x - mx;
    const dy = y - my;
    return {
      cx: mx + dx * Math.cos(a) - dy * Math.sin(a),
      cy: my + dx * Math.sin(a) + dy * Math.cos(a),
      r: radius * (0.2 + 0.8 * grow.value),
    };
  });
  return <AnimatedCircle animatedProps={animatedProps} fill={`url(#blob${index})`} />;
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, height: 18 },
  markText: { fontSize: 12, fontWeight: weight.medium, color: '#404554' },
  markTextLight: { color: 'rgba(255,255,255,0.85)' },
  markLineLight: { backgroundColor: 'rgba(255,255,255,0.45)' },
  markLine: { width: 18, height: 1.5, backgroundColor: 'rgba(89,99,120,0.5)' },
  goalText: { fontSize: 12, fontWeight: weight.bold, color: theme.accent },
  goalLine: { flexDirection: 'row', gap: 4, width: 60 },
  dash: { width: 4, height: 2, backgroundColor: theme.accent, opacity: 0.7 },
});
