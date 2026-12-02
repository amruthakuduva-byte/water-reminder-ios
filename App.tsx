import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DropIcon, SparkleIcon } from './src/components/Icons';
import { PlusOne } from './src/components/PlusOne';
import { SettingsSheet } from './src/components/SettingsSheet';
import { FILLERS } from './src/fillers';
import { formatAmount, litres } from './src/glasses';
import { useWater, WaterProvider } from './src/store';
import { theme } from './src/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <WaterProvider>
        <StatusBar style="dark" />
        <MainScreen />
      </WaterProvider>
    </SafeAreaProvider>
  );
}

/** The one and only screen. */
function MainScreen() {
  const water = useWater();
  const [showSettings, setShowSettings] = useState(() => startWithSettings());
  const [taps, setTaps] = useState(0);
  const [pops, setPops] = useState<number[]>([]); // the floating "+1"s
  const nextPop = useRef(0);

  // The fill level springs towards the real progress. Lower damping = more bounce.
  const progress = useSharedValue(0);
  useEffect(() => {
    if (!water.loaded) return;
    progress.value = withSpring(water.progress, { stiffness: 120, damping: 11 });
  }, [water.progress, water.loaded, progress]);

  // A quick squish of the filler on each tap.
  const squish = useSharedValue(1);
  const squishStyle = useAnimatedStyle(() => ({ transform: [{ scale: squish.value }] }));

  // A little celebration buzz when you hit your goal.
  const wasReached = useRef(water.reachedGoal);
  useEffect(() => {
    if (water.loaded && water.reachedGoal && !wasReached.current) buzz('success');
    wasReached.current = water.reachedGoal;
  }, [water.reachedGoal, water.loaded]);

  function addGlass() {
    water.addGlass();
    setTaps((n) => n + 1);
    buzz('tap');
    squish.value = withSequence(withSpring(0.95, { duration: 120 }), withSpring(1, { stiffness: 300, damping: 9 }));
    const id = nextPop.current++;
    setPops((p) => [...p, id]);
    setTimeout(() => setPops((p) => p.filter((x) => x !== id)), 1000);
  }

  const Filler = FILLERS[water.filler].Component;
  const glassesLeft = Math.ceil((water.goalMl - water.todayMl) / water.glassMl);
  const subtitle =
    water.todayMl === 0
      ? 'Water, tea, coffee: every drink counts'
      : water.reachedGoal
        ? 'Goal reached. Nicely done'
        : `About ${glassesLeft} more ${glassesLeft === 1 ? 'glass' : 'glasses'} to go`;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Water</Text>
          <View style={styles.subtitleRow}>
            <Text style={styles.subtitle}>{subtitle}</Text>
            {water.reachedGoal && <SparkleIcon />}
          </View>
        </View>
        <Pressable
          onPress={() => setShowSettings(true)}
          style={styles.roundButton}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <SlidersIcon />
        </Pressable>
      </View>

      {/* The filler. Tap it to add a glass. */}
      <Pressable onPress={addGlass} style={styles.fillerArea} accessibilityRole="button" accessibilityLabel="Add a drink">
        <Animated.View style={[styles.filler, squishStyle]}>
          <Filler progress={progress} taps={taps} />
          {pops.map((id) => (
            <PlusOne key={id} label={`+${formatAmount(water.glassMl)}`} />
          ))}
        </Animated.View>
      </Pressable>

      <View style={styles.counter}>
        <Text style={styles.count}>{litres(water.todayMl)}</Text>
        <Text style={styles.goal}> / {litres(water.goalMl)} L</Text>
      </View>

      <View style={styles.buttons}>
        <Pressable
          onPress={water.removeGlass}
          disabled={water.todayMl === 0}
          style={[styles.roundButton, styles.minus, water.todayMl === 0 && { opacity: 0.4 }]}
          accessibilityRole="button"
          accessibilityLabel="Undo last drink"
        >
          <Text style={styles.minusText}>−</Text>
        </Pressable>
        <Pressable onPress={addGlass} style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.85 }]}>
          <View style={styles.addRow}>
            <DropIcon />
            <Text style={styles.addText}>Add a drink · {formatAmount(water.glassMl)}</Text>
          </View>
        </Pressable>
      </View>

      <SettingsSheet visible={showSettings} onClose={() => setShowSettings(false)} />
    </SafeAreaView>
  );
}

function SlidersIcon() {
  // Three little lines with dots, drawn with plain views.
  return (
    <View style={{ gap: 4 }}>
      {[6, 12, 4].map((dot, i) => (
        <View key={i} style={{ width: 18, height: 2, borderRadius: 1, backgroundColor: theme.ink }}>
          <View style={[styles.sliderDot, { left: dot - 3 }]} />
        </View>
      ))}
    </View>
  );
}

function buzz(kind: 'tap' | 'success') {
  if (Platform.OS === 'web') return;
  if (kind === 'tap') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

// For screenshots in a web browser only: ?settings=1 opens the settings sheet.
function startWithSettings() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('settings=1');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background, paddingHorizontal: 24 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: 12 },
  title: { fontSize: 34, fontWeight: '800', color: theme.ink, letterSpacing: -0.5 },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  subtitle: { fontSize: 15, color: theme.grey },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderDot: {
    position: 'absolute',
    top: -2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.card,
    borderWidth: 1.5,
    borderColor: theme.ink,
  },
  fillerArea: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  filler: { width: '100%', maxWidth: 280, maxHeight: 380, aspectRatio: 0.74, alignItems: 'center', justifyContent: 'center' },
  counter: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', marginBottom: 24 },
  count: { fontSize: 56, fontWeight: '800', color: theme.ink, fontVariant: ['tabular-nums'] },
  goal: { fontSize: 22, fontWeight: '600', color: theme.grey },
  buttons: { flexDirection: 'row', gap: 12, paddingBottom: 12 },
  minus: { width: 56, height: 56, borderRadius: 28 },
  minusText: { fontSize: 26, fontWeight: '700', color: theme.ink, marginTop: -2 },
  addButton: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
