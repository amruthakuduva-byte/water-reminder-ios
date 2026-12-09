import { Picker } from '@react-native-picker/picker';
import { ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import Animated, { FadeIn, FadeOut, SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz, Card, Ionicons, OptionCard, PrimaryButton, QuietButton, RoundButton } from '../components/ui';
import { TimeField } from '../components/TimeField';
import { demo } from '../demo';
import { enableReminders } from '../reminders';
import { useWater } from '../store';
import { theme, weight } from '../theme';
import { big, bigUnit, Climate, CLIMATES, suggestGoal, timeLabel, Units, UNITS_INFO } from '../units';
import { DesertScene, FallingDrop, Sky } from './Desert';

// First-launch questions, one per screen:
// splash → units → weight → climate → wake and sleep → goal → reminders → first drop → home.

const STEPS = ['splash', 'units', 'weight', 'climate', 'schedule', 'goal', 'reminders', 'firstDrop'] as const;
type Step = (typeof STEPS)[number];

const SKY_FOR: Record<Climate, Sky> = { cool: 'fog', mild: 'softSun', hot: 'blazing' };

export function Onboarding() {
  const water = useWater();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(demo.step !== null ? STEPS[demo.step] : 'splash');
  const [back, setBack] = useState(false);
  const [weightKg, setWeightKg] = useState(65);
  const [weightLb, setWeightLb] = useState(145);
  const [goalMl, setGoalMl] = useState(2200);
  const [logged, setLogged] = useState(demo.firstDrop);

  useEffect(() => {
    if (demo.climate) water.update({ climate: demo.climate as Climate });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The splash waits a moment, then moves on by itself.
  useEffect(() => {
    if (step !== 'splash' || demo.step !== null) return;
    const timer = setTimeout(() => go('units'), 2200);
    return () => clearTimeout(timer);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(next: Step, goingBack = false) {
    setBack(goingBack);
    setStep(next);
  }

  const index = STEPS.indexOf(step);
  const enteredKg = water.weightKg > 0 ? water.weightKg : null;
  const suggested = suggestGoal(enteredKg, water.climate);
  const climateTitle = CLIMATES.find((c) => c.id === water.climate)!.title.toLowerCase();

  if (step === 'splash') {
    return (
      <Animated.View style={StyleSheet.absoluteFill} exiting={FadeOut.duration(300)}>
        <DesertScene sky="dusk" />
        <Animated.View entering={FadeIn.duration(800)} style={styles.splash}>
          <Text style={styles.splashTitle}>Sip</Text>
          <Text style={styles.splashSubtitle}>Drink a little, often.</Text>
          <View style={{ marginTop: 24, height: 40 }}>
            <FallingDrop />
          </View>
        </Animated.View>
      </Animated.View>
    );
  }

  function page(): ReactNode {
    switch (step) {
      case 'units':
        return (
          <Question title="How do you measure drinks?" subtitle="We'll use this everywhere in the app." primary={['Next', () => go('weight')]}>
            {(['metric', 'imperial'] as Units[]).map((u) => (
              <OptionCard
                key={u}
                icon={u === 'metric' ? 'water-outline' : 'water'}
                title={UNITS_INFO[u].title}
                note={UNITS_INFO[u].example}
                selected={water.units === u}
                onPress={() => water.update({ units: u })}
              />
            ))}
          </Question>
        );

      case 'weight': {
        const metric = water.units === 'metric';
        const values = metric ? range(30, 200) : range(66, 440);
        return (
          <Question
            title="What do you weigh?"
            subtitle="Bigger bodies need a bit more water. This stays on your phone."
            primary={[
              'Next',
              () => {
                water.update({ weightKg: metric ? weightKg : weightLb * 0.4536 });
                go('climate');
              },
            ]}
            secondary={[
              'Skip',
              () => {
                water.update({ weightKg: 0 });
                go('climate');
              },
            ]}
          >
            <Card style={{ overflow: 'hidden' }}>
              <Picker
                selectedValue={metric ? weightKg : weightLb}
                onValueChange={(v) => {
                  buzz('select');
                  if (metric) setWeightKg(Number(v));
                  else setWeightLb(Number(v));
                }}
                itemStyle={{ fontSize: 22, color: theme.ink }}
                style={Platform.OS === 'web' ? styles.webPicker : undefined}
              >
                {values.map((v) => (
                  <Picker.Item key={v} label={`${v} ${metric ? 'kg' : 'lb'}`} value={v} />
                ))}
              </Picker>
            </Card>
          </Question>
        );
      }

      case 'climate':
        return (
          <Question
            title="What's the weather like where you live?"
            subtitle="Warm days mean more sweat, so more water."
            primary={['Next', () => go('schedule')]}
          >
            <View style={styles.sceneSmall}>
              <DesertScene sky={SKY_FOR[water.climate]} />
            </View>
            {CLIMATES.map((c) => (
              <OptionCard
                key={c.id}
                icon={c.icon}
                title={c.title}
                note={c.note}
                selected={water.climate === c.id}
                onPress={() => water.update({ climate: c.id })}
              />
            ))}
          </Question>
        );

      case 'schedule':
        return (
          <Question
            title="When does your day start and end?"
            subtitle="Reminders only come while you're awake."
            primary={[
              'Next',
              () => {
                setGoalMl(suggested);
                go('goal');
              },
            ]}
          >
            <Card>
              <TimeRow icon="sunny-outline" title="Wake up" minutes={water.wakeMinutes} onChange={(m) => water.update({ wakeMinutes: m })} />
              <View style={styles.divider} />
              <TimeRow icon="moon-outline" title="Sleep" minutes={water.sleepMinutes} onChange={(m) => water.update({ sleepMinutes: m })} />
            </Card>
          </Question>
        );

      case 'goal': {
        const why = enteredKg
          ? `based on ${water.units === 'metric' ? `${Math.round(enteredKg)} kg` : `${Math.round(enteredKg / 0.4536)} lb`} and a ${climateTitle} climate.`
          : `for a ${climateTitle} climate.`;
        return (
          <Question title="Your daily goal" subtitle={`We suggest ${water.amount(suggested)} ${why}`} primary={['Sounds good', () => go('reminders')]}>
            <Card style={styles.goalCard}>
              <View style={styles.goalRow}>
                <Text style={styles.goalNumber}>{big(water.units, goalMl)}</Text>
                <Text style={styles.goalUnit}>{bigUnit(water.units)}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <RoundButton icon="remove" label="Less" size={56} background="#fff" onPress={() => { buzz('select'); setGoalMl((g) => Math.max(1000, g - 100)); }} />
                <RoundButton icon="add" label="More" size={56} background="#fff" onPress={() => { buzz('select'); setGoalMl((g) => Math.min(6000, g + 100)); }} />
              </View>
              <Text style={styles.footnote}>Water, tea, coffee and milk all count. You can change this anytime.</Text>
            </Card>
          </Question>
        );
      }

      case 'reminders':
        return (
          <Question
            title="Want a little rain cloud to nudge you?"
            subtitle={`It drifts by every 2 hours between ${timeLabel(water.wakeMinutes + 60)} and ${timeLabel(water.sleepMinutes - 60)}. Never at night.`}
            primary={[
              'Yes, send the cloud',
              async () => {
                const on = await enableReminders({ everyHours: water.reminderHours, wakeMinutes: water.wakeMinutes, sleepMinutes: water.sleepMinutes });
                water.update({ remindersOn: on });
                go('firstDrop');
              },
            ]}
            secondary={['Not now', () => go('firstDrop')]}
          >
            <Card style={styles.cloudCard}>
              <Ionicons name="rainy" size={56} color={theme.water} />
              {/* A preview of what a reminder looks like. */}
              <View style={styles.notification}>
                <View style={styles.notificationIcon}>
                  <Ionicons name="water" size={18} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.notificationTitle}>Sip</Text>
                  <Text style={styles.notificationBody}>A little rain cloud is passing by. Time for a sip?</Text>
                </View>
              </View>
            </Card>
          </Question>
        );

      case 'firstDrop': {
        const logFirst = () => {
          if (logged) return;
          water.update({ goalMl });
          water.add('water', water.glassMl);
          buzz('success');
          setLogged(true);
        };
        const finish = () => water.update({ goalMl, onboarded: true });
        return (
          <Question
            title={logged ? "Look, something's growing" : 'Plant your first drop'}
            subtitle={logged ? 'Every drink brings your desert a little more to life.' : 'Had something to drink today? Log it and watch the desert wake up.'}
            primary={logged ? ['Go to Sip', finish] : [`Log a drink · ${water.amount(water.glassMl)}`, logFirst]}
            secondary={logged ? undefined : ['Skip for now', finish]}
          >
            <Pressable onPress={logFirst} style={styles.sceneBig}>
              <DesertScene sky="day" wet={logged} sprout={logged} />
              {!logged && (
                <View style={{ marginTop: 60 }}>
                  <FallingDrop />
                </View>
              )}
            </Pressable>
          </Question>
        );
      }
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]}>
      {/* Back button and one little bar per question. */}
      <View style={styles.topBar}>
        <View style={{ opacity: step === 'units' ? 0 : 1 }} pointerEvents={step === 'units' ? 'none' : 'auto'}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => index > 1 && go(STEPS[index - 1], true)} />
        </View>
        <View style={styles.bars}>
          {STEPS.slice(1).map((s, i) => (
            <View key={s} style={[styles.bar, { backgroundColor: i + 1 <= index ? theme.accent : theme.card }]} />
          ))}
        </View>
      </View>
      <Animated.View
        key={step}
        style={{ flex: 1 }}
        entering={(back ? SlideInLeft : SlideInRight).springify().damping(22).stiffness(180)}
        exiting={(back ? SlideOutRight : SlideOutLeft).duration(220)}
      >
        {page()}
      </Animated.View>
    </View>
  );
}

/** One question: bold title, grey subtitle, the answer area, and buttons at the bottom. */
function Question({
  title,
  subtitle,
  primary,
  secondary,
  children,
}: {
  title: string;
  subtitle: string;
  primary: [string, () => void];
  secondary?: [string, () => void];
  children: ReactNode;
}) {
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <View style={{ gap: 12, marginTop: 28 }}>{children}</View>
      </ScrollView>
      <PrimaryButton title={primary[0]} onPress={primary[1]} />
      {secondary && <QuietButton title={secondary[0]} onPress={secondary[1]} />}
    </View>
  );
}

function TimeRow({ icon, title, minutes, onChange }: { icon: 'sunny-outline' | 'moon-outline'; title: string; minutes: number; onChange: (m: number) => void }) {
  return (
    <View style={styles.timeRow}>
      <Ionicons name={icon} size={20} color={theme.accent} style={{ width: 24 }} />
      <Text style={styles.timeTitle}>{title}</Text>
      <TimeField minutes={minutes} onChange={onChange} />
    </View>
  );
}

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background, paddingHorizontal: 24 },
  splash: { position: 'absolute', left: 0, right: 0, top: '30%', alignItems: 'center' },
  splashTitle: { fontSize: 48, fontWeight: weight.bold, color: '#fff' },
  splashSubtitle: { fontSize: 15, fontWeight: weight.medium, color: 'rgba(255,255,255,0.85)', marginTop: 10 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bars: { flex: 1, flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 6, borderRadius: 3 },
  title: { fontSize: 30, fontWeight: weight.bold, color: theme.ink, marginTop: 28, letterSpacing: -0.3 },
  subtitle: { fontSize: 15, color: theme.grey, marginTop: 8, lineHeight: 20 },
  webPicker: { height: 200, fontSize: 22, borderWidth: 0, backgroundColor: 'transparent', textAlign: 'center' } as object,
  sceneSmall: { height: 140, borderRadius: 20, overflow: 'hidden' },
  sceneBig: { height: 300, borderRadius: 24, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#D1D1D6', marginLeft: 56 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  timeTitle: { flex: 1, fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  goalCard: { alignItems: 'center', gap: 20, paddingVertical: 28, paddingHorizontal: 16 },
  goalRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  goalNumber: { fontSize: 72, fontWeight: weight.bold, color: theme.ink, fontVariant: ['tabular-nums'] },
  goalUnit: { fontSize: 28, fontWeight: weight.semibold, color: theme.grey },
  footnote: { fontSize: 13, color: theme.grey, textAlign: 'center' },
  cloudCard: { alignItems: 'center', gap: 18, padding: 20 },
  notification: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 16, backgroundColor: '#fff', alignSelf: 'stretch', alignItems: 'center' },
  notificationIcon: { width: 36, height: 36, borderRadius: 9, backgroundColor: theme.water, alignItems: 'center', justifyContent: 'center' },
  notificationTitle: { fontSize: 15, fontWeight: weight.semibold, color: theme.ink },
  notificationBody: { fontSize: 15, color: theme.grey },
});
