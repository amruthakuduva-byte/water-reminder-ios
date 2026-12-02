import { useEffect } from 'react';
import Animated, {
  useAnimatedProps,
  useFrameCallback,
  useSharedValue,
  withTiming,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { ClipPath, Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { theme } from '../theme';
import type { FillerProps } from './index';

// The default filler: a tumbler with wobbly water, rising bubbles and a little
// slosh every time a glass is added.

// Things worth playing with 👇
const WAVE_HEIGHT = 7; // how wavy the surface is
const WAVE_SPEED = 1.8; // how fast the waves move
const SLOSH_BOOST = 2.5; // extra waviness right after a tap
const BUBBLE_COUNT = 9;

// The drawing is 200 wide and 270 tall. The glass sits inside it.
const W = 200;
const H = 270;
const TOP = 6;
const BOTTOM = 264;
const GLASS_OUTLINE = 'M6 6 L29.2 245.1 Q31 264 50 264 L150 264 Q169 264 170.8 245.1 L194 6';
const GLASS_SHAPE = GLASS_OUTLINE + ' Z';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function waterSurface(progress: number) {
  'worklet';
  const level = Math.max(progress, 0) * 0.9; // leave a little room at the top
  return BOTTOM - (BOTTOM - TOP) * level;
}

function wavePath(progress: number, phase: number, amplitude: number) {
  'worklet';
  const level = Math.max(progress, 0) * 0.9;
  if (level <= 0.001) return 'M0 0';
  const amp = amplitude * Math.min(1, level * 6); // calm waves when almost empty
  const surface = waterSurface(progress);
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 5) {
    const y = surface + Math.sin((x / W) * Math.PI * 2.4 + phase) * amp;
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d + ` L${W} ${H} Z`;
}

export function GlassFiller({ progress, taps }: FillerProps) {
  const time = useSharedValue(0);
  const slosh = useSharedValue(0);

  useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame / 1000;
  });

  // Every tap: slosh!
  useEffect(() => {
    if (taps === 0) return;
    slosh.value = 1;
    slosh.value = withTiming(0, { duration: 1400, easing: Easing.out(Easing.quad) });
  }, [taps, slosh]);

  const backWave = useAnimatedProps(() => ({
    d: wavePath(progress.value, time.value * WAVE_SPEED + 1.4, WAVE_HEIGHT * 1.2 * (1 + SLOSH_BOOST * slosh.value)),
  }));
  const frontWave = useAnimatedProps(() => ({
    d: wavePath(progress.value, time.value * WAVE_SPEED * 1.3, WAVE_HEIGHT * (1 + SLOSH_BOOST * slosh.value)),
  }));

  return (
    <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
      <Defs>
        <ClipPath id="glass">
          <Path d={GLASS_SHAPE} />
        </ClipPath>
        <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={theme.water} />
          <Stop offset="1" stopColor={theme.waterDeep} />
        </LinearGradient>
      </Defs>

      {/* Water and bubbles, clipped to the glass */}
      <G clipPath="url(#glass)">
        <AnimatedPath animatedProps={backWave} fill={theme.water} fillOpacity={0.35} />
        <AnimatedPath animatedProps={frontWave} fill="url(#water)" />
        {Array.from({ length: BUBBLE_COUNT }, (_, i) => (
          <Bubble key={i} index={i} time={time} progress={progress} />
        ))}
      </G>

      {/* Shine on the left wall */}
      <Line x1={23} y1={26} x2={39} y2={205} stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={7} strokeLinecap="round" />

      {/* Outline, open at the top */}
      <Path d={GLASS_OUTLINE} fill="none" stroke={theme.line} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function Bubble({ index, time, progress }: { index: number; time: SharedValue<number>; progress: SharedValue<number> }) {
  const seed = index * 0.6180339; // spreads bubbles out evenly
  const x = 0.22 + (seed % 1) * 0.56;
  const speed = 0.1 + (index % 3) * 0.05;
  const r = 3 + (index % 3) * 2;

  const animatedProps = useAnimatedProps(() => {
    const t = time.value;
    const rise = (t * speed + seed) % 1;
    const cy = BOTTOM - rise * (BOTTOM - TOP);
    const underwater = cy > waterSurface(progress.value) + r + 4;
    return {
      cx: W * x + Math.sin(t * 2 + seed * 10) * 4,
      cy,
      opacity: underwater ? 0.35 : 0,
    };
  });

  return <AnimatedCircle animatedProps={animatedProps} r={r} fill="#FFFFFF" />;
}
