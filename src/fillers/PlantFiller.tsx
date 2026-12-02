import Animated, { useAnimatedProps, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { theme } from '../theme';
import type { FillerProps } from './index';

// The second filler: a little plant that grows a leaf at a time and flowers at your goal.
// It's deliberately simple, so it's a good one to copy when making your own.

// Where along the stem each leaf sits (0 = bottom, 1 = top). Add more for a bushier plant.
const LEAF_SPOTS = [0.14, 0.3, 0.46, 0.62, 0.78, 0.9];
const LEAF_LENGTH = 44;
const LEAF_WIDTH = 22;
const SWAY_DEGREES = 2;

// The drawing is 200 wide and 250 tall.
const BASE_X = 100;
const BASE_Y = 182;
const STEM_LENGTH = 155;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function clamp01(n: number) {
  'worklet';
  return Math.min(Math.max(n, 0), 1);
}

/** Where the stem is at a fraction of its full height, swayed by `sway` radians around the base. */
function stemPoint(fraction: number, sway: number) {
  'worklet';
  const x = Math.sin(fraction * Math.PI * 1.5) * 8;
  const y = -STEM_LENGTH * fraction;
  return {
    x: BASE_X + x * Math.cos(sway) - y * Math.sin(sway),
    y: BASE_Y + x * Math.sin(sway) + y * Math.cos(sway),
  };
}

function swayAngle(t: number) {
  'worklet';
  return ((Math.sin(t * 1.3) * SWAY_DEGREES) * Math.PI) / 180;
}

export function PlantFiller({ progress }: FillerProps) {
  const time = useSharedValue(0);
  useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame / 1000;
  });

  const stem = useAnimatedProps(() => {
    const growth = clamp01(progress.value);
    if (growth <= 0.001) return { d: 'M0 0' };
    const sway = swayAngle(time.value);
    let d = `M${BASE_X} ${BASE_Y}`;
    for (let step = 1; step <= 40; step++) {
      const p = stemPoint((growth * step) / 40, sway);
      d += ` L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    return { d };
  });

  return (
    <Svg viewBox="0 0 200 250" width="100%" height="100%">
      <AnimatedPath animatedProps={stem} stroke={theme.stem} strokeWidth={6} strokeLinecap="round" fill="none" />
      {LEAF_SPOTS.map((spot, i) => (
        <Leaf key={i} spot={spot} onRight={i % 2 === 0} progress={progress} time={time} />
      ))}
      <Flower progress={progress} time={time} />

      {/* The pot */}
      <Path d="M57 190 L143 190 L131 244 L69 244 Z" fill={theme.pot} />
      <Rect x={50} y={176} width={100} height={15} rx={6} fill={theme.potRim} />
    </Svg>
  );
}

type PartProps = { progress: SharedValue<number>; time: SharedValue<number> };

function Leaf({ spot, onRight, progress, time }: PartProps & { spot: number; onRight: boolean }) {
  const animatedProps = useAnimatedProps(() => {
    // Each leaf pops in once the stem has grown past it.
    const grown = clamp01((progress.value - spot) / 0.1);
    if (grown <= 0.01) return { d: 'M0 0' };
    const sway = swayAngle(time.value);
    const o = stemPoint(spot, sway);
    const angle = (onRight ? -28 : 180 + 28) * (Math.PI / 180) + sway;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const len = LEAF_LENGTH * grown;
    const w = LEAF_WIDTH * grown * 0.8;
    const tip = { x: o.x + dx * len, y: o.y + dy * len };
    const mid = { x: o.x + (dx * len) / 2, y: o.y + (dy * len) / 2 };
    // perpendicular to the leaf direction
    const px = -dy * w;
    const py = dx * w;
    return {
      d:
        `M${o.x} ${o.y} Q${mid.x + px} ${mid.y + py} ${tip.x} ${tip.y} ` +
        `Q${mid.x - px} ${mid.y - py} ${o.x} ${o.y} Z`,
    };
  });
  return <AnimatedPath animatedProps={animatedProps} fill={theme.leaf} />;
}

function Flower({ progress, time }: PartProps) {
  const petals = useAnimatedProps(() => {
    const bloom = clamp01((progress.value - 0.9) / 0.1);
    if (bloom <= 0.01) return { d: 'M0 0' };
    const c = stemPoint(1, swayAngle(time.value));
    const rx = 11 * bloom;
    const ry = 15 * bloom;
    let d = '';
    for (let i = 0; i < 5; i++) {
      const a = ((i * 72 - 90) * Math.PI) / 180; // direction of this petal
      const cx = c.x + Math.cos(a) * 16 * bloom;
      const cy = c.y + Math.sin(a) * 16 * bloom;
      // ellipse whose long side points along `a`
      const sx = cx + Math.cos(a + Math.PI / 2) * rx;
      const sy = cy + Math.sin(a + Math.PI / 2) * rx;
      const ex = cx - Math.cos(a + Math.PI / 2) * rx;
      const ey = cy - Math.sin(a + Math.PI / 2) * rx;
      const rot = (a * 180) / Math.PI + 90;
      d += `M${sx} ${sy} A${rx} ${ry} ${rot} 1 0 ${ex} ${ey} A${rx} ${ry} ${rot} 1 0 ${sx} ${sy} Z `;
    }
    return { d };
  });

  const center = useAnimatedProps(() => {
    const bloom = clamp01((progress.value - 0.9) / 0.1);
    const c = stemPoint(1, swayAngle(time.value));
    return { cx: c.x, cy: c.y, r: 10 * bloom };
  });

  return (
    <>
      <AnimatedPath animatedProps={petals} fill={theme.accent} fillOpacity={0.85} />
      <AnimatedCircle animatedProps={center} fill={theme.flowerCenter} />
    </>
  );
}
