import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef } from 'react';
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
import Svg, { Circle, Defs, LinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';
import { DRINKS, DrinkId } from '../drinks';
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
const TAU = Math.PI * 2;

/** A deeper shade of a drink colour: the colour pulled toward black. */
function deeper(hex: string, k: number) {
  const ch = (i: number) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - k));
  return `#${[0, 1, 2].map((i) => ch(i).toString(16).padStart(2, '0')).join('')}`;
}

// Fixed spots for up to four colours, so the blend looks the same every time.
const SPOTS = [
  [0.2, 0.55],
  [0.85, 0.7],
  [0.5, 0.95],
  [0.1, 1.05],
];

export function WaterLevel({ width, height, progress, mix, goalMl, units, goalY, bottomY }: Props) {
  const span = Math.max(bottomY - goalY, 1);
  const surface = useSharedValue(bottomY - progress * span);
  useEffect(() => {
    surface.value = withSpring(bottomY - progress * span, { damping: 18, stiffness: 90 });
  }, [progress, bottomY, span, surface]);
  // Slow drifting keeps the colours moving, and every new drink stirs them a couple of times round.
  const t = useSharedValue(0);
  const swirl = useSharedValue(0);
  // Tilt of the phone, about -1 to 1 each way: the colours slide the way you tip it, like liquid.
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

  const main = DRINKS[mix[0]?.drink ?? 'water'];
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

      {progress > 0 && (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: waterHeight }, waterStyle]}>
          <Svg width={width} height={waterHeight}>
            <Defs>
              {/* Fades the water in softly at the top. */}
              <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset={String(Math.min(160 / waterHeight, 0.5))} stopColor="#fff" stopOpacity={1} />
                <Stop offset="1" stopColor="#fff" stopOpacity={1} />
              </LinearGradient>
              <Mask id="fadeMask" x="0" y="0" width={width} height={waterHeight} maskUnits="userSpaceOnUse">
                <Rect x={0} y={0} width={width} height={waterHeight} fill="url(#fade)" />
              </Mask>
              <LinearGradient id="base" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={deeper(main.color, 0.35)} stopOpacity={0.6} />
                <Stop offset="1" stopColor={deeper(main.color, 0.35)} stopOpacity={0.95} />
              </LinearGradient>
              {mix.slice(0, 4).map((m, i) => (
                <RadialGradient key={m.drink} id={`blob${i}`} cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={deeper(DRINKS[m.drink].color, 0.3)} stopOpacity={0.95} />
                  <Stop offset="0.55" stopColor={deeper(DRINKS[m.drink].color, 0.3)} stopOpacity={0.7} />
                  <Stop offset="1" stopColor={deeper(DRINKS[m.drink].color, 0.3)} stopOpacity={0} />
                </RadialGradient>
              ))}
            </Defs>
            <Rect x={0} y={0} width={width} height={waterHeight} fill="url(#base)" mask="url(#fadeMask)" />
            {mix.slice(0, 4).map((m, i) => (
              <Blob key={m.drink} index={i} drink={m.drink} share={m.share} width={width} bottomY={bottomY} surface={surface} t={t} swirl={swirl} tiltX={tiltX} tiltY={tiltY} />
            ))}
          </Svg>
        </Animated.View>
      )}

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
  index: number;
  drink: DrinkId;
  share: number;
  width: number;
  bottomY: number;
  surface: SharedValue<number>;
  t: SharedValue<number>;
  swirl: SharedValue<number>;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
};

/** One drink's colour: a soft spot that drifts, gets swept round when you stir, and grows in when it first appears. */
function Blob({ index, drink, share, width, bottomY, surface, t, swirl, tiltX, tiltY }: BlobProps) {
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) });
  }, [grow]);
  const radius = width * (0.55 + 0.6 * share) * 0.75;
  const animatedProps = useAnimatedProps(() => {
    // Spots are placed in the part of the water you can see.
    const visible = Math.max(bottomY - surface.value + 60, 1);
    const ph = index * 1.9;
    // Each colour slides a different amount, so they pull apart and blend as you tip the phone.
    const k = 0.6 + 0.35 * index;
    const x = SPOTS[index][0] * width + Math.cos(t.value + ph) * width * 0.16 + tiltX.value * width * 0.45 * k;
    const y = SPOTS[index][1] * visible + (Math.sin(t.value + ph * 1.3) * 0.06 + Math.sin(2 * t.value + ph) * 0.03 + tiltY.value * 0.18 * k) * visible;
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
  return <AnimatedCircle animatedProps={animatedProps} fill={`url(#blob${index})`} mask="url(#fadeMask)" />;
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, height: 18 },
  markText: { fontSize: 12, fontWeight: weight.medium, color: '#404554' },
  markLine: { width: 18, height: 1.5, backgroundColor: 'rgba(89,99,120,0.5)' },
  goalText: { fontSize: 12, fontWeight: weight.bold, color: theme.accent },
  goalLine: { flexDirection: 'row', gap: 4, width: 60 },
  dash: { width: 4, height: 2, backgroundColor: theme.accent, opacity: 0.7 },
});
