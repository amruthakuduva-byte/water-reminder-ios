import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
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
                <Stop offset="0" stopColor={main.soft} stopOpacity={0.55} />
                <Stop offset="1" stopColor={main.soft} stopOpacity={0.85} />
              </LinearGradient>
              {mix.slice(0, 4).map((m, i) => (
                <RadialGradient key={m.drink} id={`blob${i}`} cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={DRINKS[m.drink].soft} stopOpacity={0.95} />
                  <Stop offset="0.55" stopColor={DRINKS[m.drink].soft} stopOpacity={0.6} />
                  <Stop offset="1" stopColor={DRINKS[m.drink].soft} stopOpacity={0} />
                </RadialGradient>
              ))}
            </Defs>
            <Rect x={0} y={0} width={width} height={waterHeight} fill="url(#base)" mask="url(#fadeMask)" />
            {mix.slice(0, 4).map((m, i) => {
              // Spots are placed in the part of the water you can see.
              const visible = bottomY - (bottomY - progress * span) + 60;
              const r = width * (0.55 + 0.6 * m.share) * 0.75;
              return (
                <Circle
                  key={m.drink}
                  cx={SPOTS[i][0] * width}
                  cy={SPOTS[i][1] * visible}
                  r={r}
                  fill={`url(#blob${i})`}
                  mask="url(#fadeMask)"
                />
              );
            })}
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

const styles = StyleSheet.create({
  mark: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, height: 18 },
  markText: { fontSize: 12, fontWeight: weight.medium, color: '#404554' },
  markLine: { width: 18, height: 1.5, backgroundColor: 'rgba(89,99,120,0.5)' },
  goalText: { fontSize: 12, fontWeight: weight.bold, color: theme.accent },
  goalLine: { flexDirection: 'row', gap: 4, width: 60 },
  dash: { width: 4, height: 2, backgroundColor: theme.accent, opacity: 0.7 },
});
