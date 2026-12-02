import { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FILLERS, type FillerName } from '../fillers';
import { formatAmount, GLASSES, litres, SUGGESTED_GOALS } from '../glasses';
import { disableReminders, enableReminders, scheduleReminders } from '../reminders';
import { useWater } from '../store';
import { theme } from '../theme';

/** Goal, look, reminders and the last 7 days, all on one sheet. */
export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const water = useWater();

  async function toggleReminders(on: boolean) {
    water.update({ remindersOn: on });
    if (on) {
      const allowed = await enableReminders(water.reminderHours);
      if (!allowed) water.update({ remindersOn: false });
    } else {
      await disableReminders();
    }
  }

  function setReminderHours(hours: number) {
    water.update({ reminderHours: hours });
    if (water.remindersOn) scheduleReminders(hours);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.topBar}>
          <Text style={styles.topTitle}>Settings</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Card title="Daily goal">
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{litres(water.goalMl)} L a day</Text>
              <Stepper
                onMinus={() => water.update({ goalMl: Math.max(500, water.goalMl - 100) })}
                onPlus={() => water.update({ goalMl: Math.min(6000, water.goalMl + 100) })}
              />
            </View>
            <View style={styles.chips}>
              {SUGGESTED_GOALS.map((goal) => {
                const selected = goal.ml === water.goalMl;
                return (
                  <Pressable
                    key={goal.ml}
                    onPress={() => water.update({ goalMl: goal.ml })}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipAmount, selected && styles.chipTextSelected]}>{formatAmount(goal.ml)}</Text>
                    <Text style={[styles.chipLabel, selected && styles.chipTextSelected]}>{goal.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.footnote}>
              From drinks. Food adds about 20% more. Drink more when it's hot or you exercise. A guide, not medical advice.
            </Text>
          </Card>

          <Card title="Your glass">
            {GLASSES.map((glass) => (
              <Pressable key={glass.name} onPress={() => water.update({ glassMl: glass.ml })} style={styles.row}>
                <Text style={styles.glassName}>{glass.name}</Text>
                <View style={styles.glassRight}>
                  <Text style={styles.glassSize}>{glass.ml} ml</Text>
                  <Text style={[styles.check, glass.ml !== water.glassMl && { opacity: 0 }]}>✓</Text>
                </View>
              </Pressable>
            ))}
            <View style={styles.row}>
              <Text style={styles.glassName}>Custom</Text>
              <View style={styles.glassRight}>
                <Text style={styles.glassSize}>{water.glassMl} ml</Text>
                <Stepper
                  onMinus={() => water.update({ glassMl: Math.max(50, water.glassMl - 25) })}
                  onPlus={() => water.update({ glassMl: Math.min(1500, water.glassMl + 25) })}
                />
              </View>
            </View>
            <Text style={styles.footnote}>
              {litres(water.goalMl)} L is about {Math.ceil(water.goalMl / water.glassMl)} of your {water.glassMl} ml glasses.
            </Text>
          </Card>

          <Card title="Look">
            <Segmented
              options={(Object.keys(FILLERS) as FillerName[]).map((name) => ({ value: name, label: FILLERS[name].title }))}
              value={water.filler}
              onChange={(filler) => water.update({ filler })}
            />
          </Card>

          <Card title="Reminders">
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Gentle nudges</Text>
              <Switch
                value={water.remindersOn}
                onValueChange={toggleReminders}
                trackColor={{ true: theme.accent, false: '#E3E3E8' }}
              />
            </View>
            {water.remindersOn && (
              <>
                <Segmented
                  options={[
                    { value: 1, label: 'Every hour' },
                    { value: 2, label: '2 hours' },
                    { value: 3, label: '3 hours' },
                  ]}
                  value={water.reminderHours}
                  onChange={setReminderHours}
                />
                <Text style={styles.footnote}>Between 9 AM and 9 PM.</Text>
              </>
            )}
          </Card>

          <Card title="Last 7 days">
            <HistoryChart />
          </Card>

          <Text style={[styles.footnote, { textAlign: 'center' }]}>Everything stays on this phone.</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function Stepper({ onMinus, onPlus }: { onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <StepButton label="−" onPress={onMinus} />
      <View style={styles.stepDivider} />
      <StepButton label="+" onPress={onPlus} />
    </View>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.stepButton} hitSlop={6}>
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Seven little bars. Full height (purple) means you hit your goal that day. */
function HistoryChart() {
  const water = useWater();
  const days = water.recentDays(7);
  const todayLabel = new Date().toDateString();

  return (
    <View style={styles.chart}>
      {days.map((day) => {
        const fraction = Math.min(day.ml / Math.max(water.goalMl, 1), 1);
        const isToday = day.date.toDateString() === todayLabel;
        return (
          <View key={day.date.toISOString()} style={styles.barColumn}>
            <Text style={styles.barCount}>{day.ml > 0 ? litres(day.ml) : '–'}</Text>
            <View style={styles.barTrack}>
              {day.ml > 0 && (
                <View
                  style={[
                    styles.barFill,
                    { height: Math.max(8, 90 * fraction), backgroundColor: fraction >= 1 ? theme.accent : theme.water },
                  ]}
                />
              )}
            </View>
            <Text style={[styles.barDay, isToday && { color: theme.ink }]}>
              {day.date.toLocaleDateString('en-US', { weekday: 'narrow' })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: theme.background },
  topBar: { height: 56, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '600', color: theme.ink },
  done: { position: 'absolute', right: 20 },
  doneText: { fontSize: 17, fontWeight: '700', color: theme.ink },
  content: { padding: 20, gap: 16 },
  card: { backgroundColor: theme.card, borderRadius: 20, padding: 16, gap: 12 },
  cardTitle: { fontSize: 12, fontWeight: '600', color: theme.grey, letterSpacing: 0.3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowLabel: { fontSize: 17, fontWeight: '600', color: theme.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E9E9EE', borderRadius: 10 },
  stepButton: { width: 46, height: 32, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, fontWeight: '500', color: theme.ink },
  stepDivider: { width: 1, height: 18, backgroundColor: '#C9C9CF' },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1.5, borderColor: '#FFFFFF' },
  chipSelected: { borderColor: theme.accent },
  chipAmount: { fontSize: 17, fontWeight: '700', color: theme.ink },
  chipLabel: { fontSize: 12, color: theme.grey, marginTop: 2 },
  chipTextSelected: { color: theme.accent },
  glassName: { fontSize: 16, fontWeight: '500', color: theme.ink, paddingVertical: 4 },
  glassRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  glassSize: { fontSize: 15, color: theme.grey, fontVariant: ['tabular-nums'] },
  check: { fontSize: 17, fontWeight: '700', color: theme.accent, width: 16 },
  segmented: { flexDirection: 'row', backgroundColor: '#E9E9EE', borderRadius: 10, padding: 2 },
  segment: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segmentSelected: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentText: { fontSize: 13, fontWeight: '500', color: theme.ink },
  segmentTextSelected: { fontWeight: '600' },
  footnote: { fontSize: 13, color: theme.grey },
  chart: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  barColumn: { flex: 1, alignItems: 'center', gap: 6 },
  barCount: { fontSize: 11, fontWeight: '600', color: theme.grey },
  barTrack: { width: '100%', height: 90, borderRadius: 999, backgroundColor: '#FFFFFF', justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 999 },
  barDay: { fontSize: 12, fontWeight: '600', color: theme.grey },
});
