import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../components/Text';
import Animated, { LinearTransition, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddDrinkSheet } from '../add/AddDrinkSheet';
import { buzz, DrinkEmoji, Ionicons, RoundButton } from '../components/ui';
import { demo } from '../demo';
import { DRINKS, Sip } from '../drinks';
import { SettingsSheet } from '../settings/SettingsSheet';
import { useWater } from '../store';
import { theme, weight } from '../theme';
import { amount, big } from '../units';
import { WaterSurface } from './WaterSurface';

/** The home screen: a soft water level on top, then a white sheet with what's left and today's sips. */
export function Home() {
  const water = useWater();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [showSettings, setShowSettings] = useState(demo.sheet === 'settings');
  const [showAdd, setShowAdd] = useState(demo.sheet === 'add');

  const sheetTop = Math.max(height * 0.6, insets.top + 400);
  // The white sheet can be pulled down to the bottom, so the blobs get the whole screen.
  const collapsedTop = height - insets.bottom - 44;
  const travel = collapsedTop - sheetTop;
  const [collapsed, setCollapsed] = useState(false);
  const pull = useSharedValue(0); // 0 = sheet up, 1 = sheet pulled down
  const pullStart = useRef(0);
  const settle = (toCollapsed: boolean) => {
    setCollapsed(toCollapsed);
    pull.value = withSpring(toCollapsed ? 1 : 0, { damping: 20, stiffness: 160 });
    buzz('tap');
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          pullStart.current = pull.value;
        },
        onPanResponderMove: (_, g) => {
          pull.value = Math.max(0, Math.min(1, pullStart.current + g.dy / Math.max(travel, 1)));
        },
        onPanResponderRelease: (_, g) => {
          const moved = Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6;
          const toCollapsed = moved ? pullStart.current < 0.5 : g.vy > 0.4 ? true : g.vy < -0.4 ? false : pull.value > 0.5;
          settleRef.current(toCollapsed);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [travel],
  );
  const sheetMove = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value * travel }] }));

  // A little celebration buzz when you hit your goal.
  const wasReached = useRef(water.reachedGoal);
  useEffect(() => {
    if (water.reachedGoal && !wasReached.current) buzz('success');
    wasReached.current = water.reachedGoal;
  }, [water.reachedGoal]);

  const cardTop = insets.top + 140;
  const cardH = Math.max((collapsed ? collapsedTop : sheetTop) - 50 - cardTop, 120);

  // "Friday, Dec 4" fits on one line; longer weekday names (Wednesday...) use the short form so nothing gets cut off.
  const now = new Date();
  const longDay = now.toLocaleDateString('en-US', { weekday: 'long' });
  const today = now.toLocaleDateString('en-US', { weekday: longDay.length > 6 ? 'short' : 'long', month: 'short', day: 'numeric' });

  return (
    <View style={styles.screen}>
      {/* The water lives in a rounded card, like the Figma design. */}
      <View style={[styles.card, { top: cardTop, height: cardH }]}>
        <WaterSurface
          width={width - 40}
          height={cardH}
          progress={water.progress}
          todayMl={water.todayMl}
          sips={water.todaySips}
          goalMl={water.goalMl}
          units={water.units}
          goalY={0}
          bottomY={cardH}
          clear
          figma
        />
      </View>

      <View style={[styles.top, { paddingTop: insets.top + 8, height: sheetTop }]} pointerEvents="box-none">
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Hydration for <Text style={styles.titleDate}>{today}</Text>
          </Text>
          <RoundButton icon="options-outline" label="Settings" size={43} background="#fff" onPress={() => setShowSettings(true)} />
        </View>
        <View style={styles.percentRow} accessible accessibilityLabel={`${Math.round(water.progress * 100)} percent of your goal`}>
          <Text style={styles.percent}>{Math.round(water.progress * 100)}%</Text>
          <View style={styles.pill}>
            <Text style={styles.pillText}>
              {water.reachedGoal ? 'Goal reached' : `${big(water.units, water.todayMl)} of ${amount(water.units, water.goalMl)}`}
            </Text>
          </View>
        </View>
      </View>

      {/* The white sheet. */}
      <Animated.View style={[styles.sheet, { top: sheetTop, paddingBottom: insets.bottom }, sheetMove]}>
        {/* Grab here and pull the sheet up or down. */}
        <View style={styles.grab} {...pan.panHandlers}>
          <View style={styles.grabber} />
        </View>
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
      </Animated.View>

      <Animated.View style={[{ position: 'absolute', top: sheetTop - 32, left: width / 2 - 32, width: 64, height: 64 }, sheetMove]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a drink"
          onPress={() => setShowAdd(true)}
          style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.94 }] }]}
        >
          <Ionicons name="add" size={34} color="#fff" />
        </Pressable>
      </Animated.View>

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
          <DrinkEmoji emoji={drink.emoji} />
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
  screen: { flex: 1, backgroundColor: '#F4F5F6' },
  card: { position: 'absolute', left: 20, right: 20, borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.6)' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontSize: 20, fontWeight: weight.semibold, color: '#000', paddingRight: 12 },
  titleDate: { color: '#858585', fontWeight: weight.medium, textDecorationLine: 'underline' },
  percentRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 4 },
  percent: { fontSize: 38, lineHeight: 46, fontWeight: weight.semibold, letterSpacing: -0.5, color: '#000', fontVariant: ['tabular-nums'] },
  pill: { backgroundColor: '#FDFDFD', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  pillText: { fontSize: 16, fontWeight: weight.semibold, color: '#0D9488' },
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
  stat: { flex: 1, height: 63, overflow: 'hidden', backgroundColor: '#F3F3F5', borderRadius: 18, paddingLeft: 15, paddingRight: 10, paddingTop: 12 },
  statTitle: { fontSize: 12, color: '#888892', marginBottom: 2 },
  statValue: { fontSize: 19, fontWeight: weight.bold, color: '#18181C' },
  statNote: { fontSize: 13, color: '#888892' },
  sipsTitle: { fontSize: 20, fontWeight: weight.bold, color: theme.ink, marginTop: 18, marginBottom: 8 },
  empty: { fontSize: 15, color: theme.grey },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  rowTitle: { flex: 1, fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  rowTime: { fontSize: 15, color: theme.grey },
  delete: { width: 80, marginLeft: 8, marginVertical: 6, borderRadius: 14, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' },
  grab: { position: 'absolute', top: 0, left: 0, right: 0, height: 60, alignItems: 'center', paddingTop: 8 },
  grabber: { width: 36, height: 5, borderRadius: 3, backgroundColor: '#D4D4DA' },
  add: {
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
