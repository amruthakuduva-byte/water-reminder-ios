import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { LinearTransition, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddDrinkSheet } from '../add/AddDrinkSheet';
import { buzz, DrinkDot, Ionicons, RoundButton } from '../components/ui';
import { demo } from '../demo';
import { DRINKS, Sip } from '../drinks';
import { SettingsSheet } from '../settings/SettingsSheet';
import { useWater } from '../store';
import { theme, weight } from '../theme';
import { amount, big } from '../units';
import { WaterLevel } from './WaterLevel';

/** The home screen: a soft water level on top, then a white sheet with what's left and today's sips. */
export function Home() {
  const water = useWater();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [showSettings, setShowSettings] = useState(demo.sheet === 'settings');
  const [showAdd, setShowAdd] = useState(demo.sheet === 'add');

  const sheetTop = Math.max(height * 0.55, insets.top + 380);

  // A little celebration buzz when you hit your goal.
  const wasReached = useRef(water.reachedGoal);
  useEffect(() => {
    if (water.reachedGoal && !wasReached.current) buzz('success');
    wasReached.current = water.reachedGoal;
  }, [water.reachedGoal]);

  // The big number sits on the water once it rises past it, so it turns white there.
  const surfaceY = sheetTop - water.progress * (sheetTop - (insets.top + 140));
  const percentOnWater = surfaceY < insets.top + 165;
  const goalOnWater = surfaceY < insets.top + 205;

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <View style={styles.screen}>
      <WaterLevel
        width={width}
        height={sheetTop + 40}
        progress={water.progress}
        mix={water.todayMix}
        goalMl={water.goalMl}
        units={water.units}
        goalY={insets.top + 140}
        bottomY={sheetTop}
      />

      <View style={[styles.top, { paddingTop: insets.top + 8, height: sheetTop }]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Today</Text>
            <Text style={styles.date}>{today}</Text>
          </View>
          <RoundButton icon="options-outline" label="Settings" size={48} background="rgba(255,255,255,0.85)" onPress={() => setShowSettings(true)} />
        </View>
        <View style={{ marginTop: 48 }} accessible accessibilityLabel={`${Math.round(water.progress * 100)} percent of your goal`}>
          <Text style={[styles.percent, percentOnWater && { color: '#fff' }]}>{Math.round(water.progress * 100)}%</Text>
          <Text style={[styles.ofGoal, goalOnWater && { color: 'rgba(255,255,255,0.9)' }]}>
            {water.reachedGoal ? 'Goal reached. Nicely done' : `${big(water.units, water.todayMl)} of ${amount(water.units, water.goalMl)}`}
          </Text>
        </View>
      </View>

      {/* The white sheet. */}
      <View style={[styles.sheet, { top: sheetTop, paddingBottom: insets.bottom }]}>
        <View style={styles.stats}>
          <Stat title="To go">
            <Text style={styles.statValue}>{water.reachedGoal ? 'Done' : water.amount(water.goalMl - water.todayMl)}</Text>
            <Text style={styles.statNote}> of {water.amount(water.goalMl)}</Text>
          </Stat>
          <Stat title="Streak">
            <Text style={styles.statValue}>{water.streak === 1 ? '1 day' : `${water.streak} days`}</Text>
          </Stat>
        </View>

        <Text style={styles.sipsTitle}>Today's sips</Text>
        {water.todaySips.length === 0 ? (
          <Text style={styles.empty}>
            {water.todayMl > 0 ? `${water.amount(water.todayMl)} logged earlier today.` : 'Nothing yet. Tap + to log your first drink.'}
          </Text>
        ) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
            {water.todaySips.map((sip) => (
              <SipRow key={sip.id} sip={sip} rowWidth={width - 40} onDelete={() => water.remove(sip)} />
            ))}
          </ScrollView>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a drink"
        onPress={() => setShowAdd(true)}
        style={({ pressed }) => [styles.add, { top: sheetTop - 32, left: width / 2 - 32 }, pressed && { transform: [{ scale: 0.94 }] }]}
      >
        <Ionicons name="add" size={34} color="#fff" />
      </Pressable>

      <AddDrinkSheet visible={showAdd} onClose={() => setShowAdd(false)} />
      <SettingsSheet visible={showSettings} onClose={() => setShowSettings(false)} />
    </View>
  );
}

function Stat({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statTitle}>{title}</Text>
      <Text>{children}</Text>
    </View>
  );
}

/** One drink you had. Swipe left to delete it. */
function SipRow({ sip, rowWidth, onDelete }: { sip: Sip; rowWidth: number; onDelete: () => void }) {
  const water = useWater();
  const drink = DRINKS[sip.drink];
  const time = new Date(sip.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (
    <Animated.View layout={LinearTransition} exiting={FadeOut.duration(200)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToOffsets={[0, 88]} decelerationRate="fast" bounces={false}>
        <View style={[styles.row, { width: rowWidth }]}>
          <DrinkDot color={drink.color} soft={drink.soft} />
          <Text style={styles.rowTitle}>
            {water.amount(sip.ml)} {drink.name.toLowerCase()}
          </Text>
          <Text style={styles.rowTime}>{time}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Delete" onPress={onDelete} style={styles.delete}>
          <Ionicons name="trash-outline" size={20} color="#fff" />
        </Pressable>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 34, fontWeight: weight.heavy, color: theme.ink },
  date: { fontSize: 17, color: '#4A4A54', marginTop: 4 },
  percent: { fontSize: 76, fontWeight: weight.heavy, letterSpacing: -2, color: theme.ink, fontVariant: ['tabular-nums'] },
  ofGoal: { fontSize: 17, fontWeight: weight.medium, color: '#33333B', marginTop: 4 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.background,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 20,
    paddingTop: 52,
    // A hairline shadow, so the sheet still reads when the screen above it is plain white.
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: theme.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
  statTitle: { fontSize: 13, color: theme.grey, marginBottom: 2 },
  statValue: { fontSize: 20, fontWeight: weight.bold, color: theme.ink },
  statNote: { fontSize: 14, fontWeight: weight.medium, color: theme.grey },
  sipsTitle: { fontSize: 20, fontWeight: weight.bold, color: theme.ink, marginTop: 18, marginBottom: 8 },
  empty: { fontSize: 15, color: theme.grey },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  rowTitle: { flex: 1, fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  rowTime: { fontSize: 15, color: theme.grey },
  delete: { width: 80, marginLeft: 8, marginVertical: 6, borderRadius: 14, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' },
  add: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.ink,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
  },
});
