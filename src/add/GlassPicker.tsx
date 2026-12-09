import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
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
          if (snapped !== latest.current.amount) {
            buzz('select');
            latest.current.onChange(snapped);
          }
        },
        onPanResponderRelease: () => {
          control.spin.drag = null;
          drag.current.turning = null;
        },
        onPanResponderTerminate: () => {
          control.spin.drag = null;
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
      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.pill} pointerEvents="none">
          <Text style={styles.pillText}>{formatAmount(units, amount)}</Text>
        </View>
        <AmountRuler amount={amount} onChange={onChange} units={units} />
      </View>
    </View>
  );
}

const PPM = 1.4; // points per ml on the ruler
const RULER_H = 52;

/** A ruler you slide under a centre marker: a tick every 25 ml, a label every 100. */
function AmountRuler({ amount, onChange, units }: { amount: number; onChange: (ml: number) => void; units: Units }) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(-amount * PPM)).current;
  const latest = useRef({ amount, onChange });
  latest.current = { amount, onChange };
  const start = useRef(amount);

  useEffect(() => {
    Animated.spring(x, { toValue: -amount * PPM, useNativeDriver: true, damping: 22, stiffness: 260, mass: 0.6 }).start();
  }, [amount, x]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          start.current = latest.current.amount;
        },
        onPanResponderMove: (_, g) => {
          // Slide the ruler: dragging left reads a bigger amount.
          const raw = start.current - g.dx / PPM;
          const snapped = Math.min(Math.max(Math.round(raw / STEP) * STEP, STEP), CAPACITY);
          if (snapped !== latest.current.amount) {
            buzz('select');
            latest.current.onChange(snapped);
          }
        },
      }),
    [],
  );

  const ticks: number[] = [];
  for (let ml = 0; ml <= CAPACITY; ml += STEP) ticks.push(ml);
  const label = (ml: number) => (units !== 'metric' ? String(Math.round(ml / 29.5735)) : String(ml));

  return (
    <View style={styles.ruler} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...responder.panHandlers}>
      {w > 0 && (
        <Animated.View style={[styles.track, { left: w / 2, transform: [{ translateX: x }] }]}>
          {ticks.map((ml) => {
            const major = ml % 100 === 0;
            return (
              <View key={ml} style={[styles.tickBox, { left: ml * PPM - 12 }]}>
                <View style={[styles.tick, major ? styles.tickMajor : null]} />
                {major && <Text style={styles.tickLabel}>{label(ml)}</Text>}
              </View>
            );
          })}
        </Animated.View>
      )}
      <View style={styles.marker} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  ruler: { alignSelf: 'stretch', height: RULER_H, marginHorizontal: 16, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.45)' },
  track: { position: 'absolute', top: 0, bottom: 0, width: 0 },
  tickBox: { position: 'absolute', top: 8, width: 24, alignItems: 'center' },
  tick: { width: 2, height: 10, borderRadius: 1, backgroundColor: 'rgba(20,20,25,0.28)' },
  tickMajor: { height: 18, backgroundColor: 'rgba(20,20,25,0.6)' },
  tickLabel: { marginTop: 8, fontSize: 11, fontWeight: weight.medium, color: theme.grey },
  marker: { position: 'absolute', left: '50%', marginLeft: -1.5, top: 4, width: 3, height: 26, borderRadius: 2, backgroundColor: '#FF8A1F' },
  card: { flex: 1, minHeight: 320, borderRadius: 28, overflow: 'hidden' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center', gap: 8 },
  pill: { backgroundColor: theme.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  pillText: { color: '#fff', fontSize: 17, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  problem: { position: 'absolute', left: 20, right: 20, top: 24, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.85)' },
  problemTitle: { fontSize: 15, fontWeight: weight.semibold, color: theme.ink },
  problemText: { fontSize: 12, color: theme.grey, marginTop: 4 },
});
