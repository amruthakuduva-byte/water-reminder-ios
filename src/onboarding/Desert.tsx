import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { theme } from '../theme';

// A tiny desert used in onboarding: sky, two dunes, and optionally a wet patch and a sprout.

export type Sky = 'dusk' | 'fog' | 'softSun' | 'blazing' | 'day';

const SKIES: Record<Sky, [string, string]> = {
  dusk: ['#40307A', '#ED8F78'],
  fog: ['#BDC9D9', '#E8EDF2'],
  softSun: ['#94C9FF', '#E3F2FF'],
  blazing: ['#FF9447', '#FFDE8F'],
  day: ['#ADD9FF', '#EDF7FF'],
};

const SAND = '#F5D69E';
const BACK_SAND = '#EBC287';
const WET_SAND = '#BD9166';
const DUSK_SAND = '#D99978';
const DUSK_BACK_SAND = '#B3786E';

/** A soft dune: the rises are how high each side sits (0 bottom, 1 top), crest is where it peaks. */
function dune(w: number, h: number, top: number, leftRise: number, rightRise: number, crest: number) {
  const bottom = top + h;
  return `M0 ${bottom} L0 ${bottom - h * leftRise} Q${w * crest} ${top - h * 0.4} ${w} ${bottom - h * rightRise} L${w} ${bottom} Z`;
}

export function DesertScene({ sky = 'day', wet = false, sprout = false }: { sky?: Sky; wet?: boolean; sprout?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  // Cross-fade the sky when it changes.
  const [shown, setShown] = useState<{ now: Sky; before: Sky }>({ now: sky, before: sky });
  const fade = useSharedValue(1);
  useEffect(() => {
    if (sky === shown.now) return;
    setShown({ now: sky, before: shown.now });
    fade.value = 0;
    fade.value = withTiming(1, { duration: 700 });
  }, [sky]); // eslint-disable-line react-hooks/exhaustive-deps
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const wetness = useSharedValue(wet ? 1 : 0);
  useEffect(() => {
    wetness.value = withTiming(wet ? 1 : 0, { duration: 700 });
  }, [wet, wetness]);
  const wetStyle = useAnimatedStyle(() => ({ opacity: wetness.value, transform: [{ scaleX: 0.1 + 0.9 * wetness.value }] }));

  const growth = useSharedValue(sprout ? 1 : 0);
  useEffect(() => {
    growth.value = sprout ? withDelay(350, withSpring(1, { damping: 7, stiffness: 120 })) : 0;
  }, [sprout, growth]);
  const sproutStyle = useAnimatedStyle(() => ({
    opacity: Math.min(growth.value * 3, 1),
    transform: [{ translateY: 24 * (1 - growth.value) }, { scale: Math.max(growth.value, 0.05) }],
  }));

  const { w, h } = size;
  const dusk = shown.now === 'dusk';
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {w > 0 && (
        <>
          <SkyLayer sky={shown.before} w={w} h={h} />
          <Animated.View style={[StyleSheet.absoluteFill, fadeStyle]}>
            <SkyLayer sky={shown.now} w={w} h={h} />
          </Animated.View>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <Path d={dune(w, h * 0.42, h * 0.58, 0.55, 0.25, 0.65)} fill={dusk ? DUSK_BACK_SAND : BACK_SAND} />
            <Path d={dune(w, h * 0.28, h * 0.72, 0.2, 0.5, 0.3)} fill={dusk ? DUSK_SAND : SAND} />
          </Svg>
          {/* The damp patch where the first drop lands. */}
          <Animated.View style={[{ position: 'absolute', left: w * 0.29, top: h * 0.85, width: w * 0.42, height: h * 0.07 }, wetStyle]}>
            <Svg width="100%" height="100%">
              <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={WET_SAND} />
            </Svg>
          </Animated.View>
          {sprout && (
            <Animated.View style={[{ position: 'absolute', left: w / 2 - 22, top: h * 0.85 - 44, width: 44, height: 48 }, sproutStyle]}>
              <Sprout />
            </Animated.View>
          )}
        </>
      )}
    </View>
  );
}

function SkyLayer({ sky, w, h }: { sky: Sky; w: number; h: number }) {
  const [top, bottom] = SKIES[sky];
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`sky-${sky}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="1" stopColor={bottom} />
        </LinearGradient>
        <RadialGradient id={`glow-${sky}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0.45" stopColor={sky === 'blazing' ? '#FFD34D' : '#FFE066'} stopOpacity={0.55} />
          <Stop offset="1" stopColor="#FFD34D" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#sky-${sky})`} />
      {sky === 'fog' && (
        <>
          <Rect x={w * 0.05} y={h * 0.14} width={w * 0.7} height={h * 0.07} rx={h * 0.035} fill="#fff" opacity={0.55} />
          <Rect x={w * 0.37} y={h * 0.29} width={w * 0.55} height={h * 0.06} rx={h * 0.03} fill="#fff" opacity={0.45} />
        </>
      )}
      {sky === 'softSun' && (
        <>
          <Circle cx={w * 0.76} cy={h * 0.24} r={h * 0.2} fill={`url(#glow-${sky})`} />
          <Circle cx={w * 0.76} cy={h * 0.24} r={h * 0.12} fill="#FFED9E" />
        </>
      )}
      {sky === 'blazing' && (
        <>
          <Circle cx={w * 0.72} cy={h * 0.26} r={h * 0.32} fill={`url(#glow-${sky})`} />
          <Circle cx={w * 0.72} cy={h * 0.26} r={h * 0.17} fill="#FFF2B3" />
        </>
      )}
      {sky === 'dusk' && <Circle cx={w * 0.25} cy={h * 0.62} r={h * 0.1} fill="#FFC794" />}
    </Svg>
  );
}

/** A little two-leaf sprout. */
function Sprout() {
  return (
    <Svg width={44} height={48} viewBox="0 0 44 48">
      <Rect x={19.5} y={14} width={5} height={34} rx={2.5} fill={theme.stem} />
      <Path d="M22 20 C 28 8, 38 8, 42 12 C 36 20, 28 22, 22 20 Z" fill={theme.leaf} />
      <Path d="M22 26 C 16 14, 6 14, 2 18 C 8 26, 16 28, 22 26 Z" fill={theme.leaf} />
    </Svg>
  );
}

/** A single drop falling into the sand, over and over. */
export function FallingDrop({ distance = 150 }: { distance?: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.in(Easing.quad) }), -1, false);
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateY: -40 + (distance + 40) * t.value }],
  }));
  return (
    <Animated.View style={[{ alignSelf: 'center' }, style]}>
      <Ionicons name="water" size={24} color={theme.water} />
    </Animated.View>
  );
}
