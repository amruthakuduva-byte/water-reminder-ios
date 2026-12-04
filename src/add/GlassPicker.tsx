import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { buzz } from '../components/ui';
import { demo } from '../demo';
import { DrinkId } from '../drinks';
import { Glass3D, useGlassControl } from '../three/Glass3D';
import { theme, weight } from '../theme';
import { amount as formatAmount, Units } from '../units';

export const CAPACITY = 500; // ml when the glass is full
export const STEP = 25; // the amount snaps to this
const POUR_DISTANCE = 300; // points of drag that cover the whole glass

/**
 * The glass for the picked drink. Drag up or down on it to pour more or less,
 * drag sideways to turn it in your hand (it springs back when you let go).
 */
export function GlassPicker({
  amount,
  onChange,
  drink,
  units,
}: {
  amount: number;
  onChange: (ml: number) => void;
  drink: DrinkId;
  units: Units;
}) {
  const control = useGlassControl(amount / CAPACITY);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [problem, setProblem] = useState<string | null>(null);

  // Keep the latest values for the gesture, which is made once.
  const latest = useRef({ amount, onChange });
  latest.current = { amount, onChange };
  const drag = useRef<{ start: number; turning: boolean | null }>({ start: amount, turning: null });

  if (demo.turn && !control.spin.drag) control.spin.drag = { x: demo.turn, y: 30 };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          drag.current = { start: latest.current.amount, turning: null };
        },
        onPanResponderMove: (_, g) => {
          if (Math.hypot(g.dx, g.dy) < 6 && drag.current.turning === null) return;
          // Mostly sideways at the start: turn the glass. Mostly up/down: pour.
          const turning = drag.current.turning ?? Math.abs(g.dx) > Math.abs(g.dy);
          drag.current.turning = turning;
          if (turning) {
            control.spin.drag = { x: g.dx, y: g.dy };
            return;
          }
          const raw = drag.current.start - (g.dy * CAPACITY) / POUR_DISTANCE;
          const snapped = Math.min(Math.max(Math.round(raw / STEP) * STEP, STEP), CAPACITY);
          // Keep dragging up past a full glass and the water runs over the rim (the amount stays full).
          control.over = Math.min(Math.max((raw - CAPACITY) / (CAPACITY * 0.12), 0), 1);
          if (snapped !== latest.current.amount) {
            buzz('select');
            latest.current.onChange(snapped);
          }
        },
        onPanResponderRelease: () => {
          control.spin.drag = null;
          control.over = 0;
          drag.current.turning = null;
        },
        onPanResponderTerminate: () => {
          control.spin.drag = null;
          control.over = 0;
          drag.current.turning = null;
        },
      }),
    [control],
  );

  return (
    <View
      style={styles.card}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      {...responder.panHandlers}
      accessible
      accessibilityLabel="Amount"
      accessibilityValue={{ text: formatAmount(units, amount) }}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') onChange(Math.min(amount + STEP, CAPACITY));
        if (e.nativeEvent.actionName === 'decrement') onChange(Math.max(amount - STEP, STEP));
      }}
    >
      {size.w > 0 && (
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="cardBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#B9BDC8" />
              <Stop offset="1" stopColor="#D3D6DE" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={size.w} height={size.h} fill="url(#cardBg)" />
        </Svg>
      )}
      <View style={[StyleSheet.absoluteFill, { top: 12, bottom: 12 }]} pointerEvents="none">
        <Glass3D drink={drink} control={control} onProblem={setProblem} />
      </View>
      {problem && (
        // If the 3D glass can't start, say why (so it can be fixed) instead of showing an empty card.
        <View style={styles.problem} pointerEvents="none">
          <Text style={styles.problemTitle}>The 3D glass couldn't load</Text>
          <Text style={styles.problemText}>{problem}</Text>
        </View>
      )}

      {/* The amount and a hint, tucked into the bottom of the card. */}
      <View style={styles.bottom} pointerEvents="none">
        <View style={styles.pill}>
          <Text style={styles.pillText}>{formatAmount(units, amount)}</Text>
        </View>
        <Text style={styles.hint}>Drag up to pour, sideways to spin</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minHeight: 320, borderRadius: 28, overflow: 'hidden' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center', gap: 6 },
  pill: { backgroundColor: theme.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  pillText: { color: '#fff', fontSize: 17, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  problem: { position: 'absolute', left: 20, right: 20, top: 24, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.85)' },
  problemTitle: { fontSize: 15, fontWeight: weight.semibold, color: theme.ink },
  problemText: { fontSize: 12, color: theme.grey, marginTop: 4 },
  hint: { fontSize: 12, fontWeight: weight.medium, color: theme.grey },
});
