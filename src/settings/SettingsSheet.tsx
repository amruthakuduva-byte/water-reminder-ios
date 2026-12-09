import { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../components/Text';
import { buzz, Ionicons, RoundButton } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { TimeField } from '../components/TimeField';
import { disableReminders, enableReminders, scheduleReminders } from '../reminders';
import { Saved, useWater } from '../store';
import { theme, weight } from '../theme';
import { big, GLASS_PRESETS, SUGGESTED_GOALS, Units } from '../units';

/** Goal, your glass, units, reminders and the last 7 days, all on one sheet. */
export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const water = useWater();

  // Change the reminder window and re-schedule if reminders are on.
  function updateReminders(changes: Partial<Saved>) {
    const next = { ...water, ...changes };
    water.update(changes);
    if (next.remindersOn) {
      scheduleReminders({ everyHours: next.reminderHours, wakeMinutes: next.wakeMinutes, sleepMinutes: next.sleepMinutes }).catch(() => {});
    }
  }

  async function toggleReminders(on: boolean) {
    water.update({ remindersOn: on });
    if (on) {
      const allowed = await enableReminders({ everyHours: water.reminderHours, wakeMinutes: water.wakeMinutes, sleepMinutes: water.sleepMinutes });
      if (!allowed) water.update({ remindersOn: false });
    } else {
      disableReminders().catch(() => {});
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.nav}>
        <View style={{ width: 60 }} />
        <Text style={styles.navTitle}>Settings</Text>
        <Pressable onPress={onClose} hitSlop={10} style={{ width: 60, alignItems: 'flex-end' }}>
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Section title="Daily goal">
          <View style={styles.stepperRow}>
            <Text style={styles.strong}>{water.amount(water.goalMl)} a day</Text>
            <Stepper
              onMinus={() => water.update({ goalMl: Math.max(500, water.goalMl - 100) })}
              onPlus={() => water.update({ goalMl: Math.min(6000, water.goalMl + 100) })}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {SUGGESTED_GOALS.map((g) => {
              const on = g.ml === water.goalMl;
              return (
                <Pressable key={g.ml} onPress={() => water.update({ goalMl: g.ml })} style={[styles.choice, { borderColor: on ? theme.accent : 'transparent' }]}>
                  <Text style={[styles.choiceTitle, on && { color: theme.accent }]}>{water.amount(g.ml)}</Text>
                  <Text style={[styles.small, on && { color: theme.accent }]}>{g.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.small}>From drinks. Food adds about 20% more. Drink more when it's hot or you exercise. A guide, not medical advice.</Text>
        </Section>

        <Section title="Your glass">
          {GLASS_PRESETS.map((g) => (
            <Pressable key={g.name} onPress={() => water.update({ glassMl: g.ml })} style={styles.listRow}>
              <Text style={[styles.body, { flex: 1 }]}>{g.name}</Text>
              <Text style={styles.value}>{water.amount(g.ml)}</Text>
              <Ionicons name="checkmark" size={20} color={theme.accent} style={{ opacity: g.ml === water.glassMl ? 1 : 0 }} />
            </Pressable>
          ))}
          <View style={styles.stepperRow}>
            <Text style={[styles.body, { flex: 1 }]}>Custom</Text>
            <Text style={[styles.value, { marginRight: 12 }]}>{water.amount(water.glassMl)}</Text>
            <Stepper
              onMinus={() => water.update({ glassMl: Math.max(50, water.glassMl - 25) })}
              onPlus={() => water.update({ glassMl: Math.min(1500, water.glassMl + 25) })}
            />
          </View>
          <Text style={styles.small}>
            {water.amount(water.goalMl)} is about {Math.ceil(water.goalMl / water.glassMl)} of your {water.amount(water.glassMl)} glasses.
          </Text>
        </Section>

        <Section title="Units">
          <Segmented
            options={[
              ['metric', 'ml and L'],
              ['imperial', 'oz'],
            ]}
            value={water.units}
            onChange={(u) => water.update({ units: u as Units })}
          />
        </Section>

        <Section title="Reminders">
          <View style={styles.stepperRow}>
            <Text style={[styles.strong, { flex: 1 }]}>Gentle nudges</Text>
            <Switch value={water.remindersOn} onValueChange={toggleReminders} trackColor={{ true: theme.accent, false: '#E3E3E8' }} />
          </View>
          {water.remindersOn && (
            <>
              <Segmented
                options={[
                  ['1', 'Every hour'],
                  ['2', '2 hours'],
                  ['3', '3 hours'],
                ]}
                value={String(water.reminderHours)}
                onChange={(h) => updateReminders({ reminderHours: Number(h) })}
              />
              <View style={styles.stepperRow}>
                <Text style={[styles.body, { flex: 1 }]}>Wake up</Text>
                <TimeField minutes={water.wakeMinutes} onChange={(m) => updateReminders({ wakeMinutes: m })} />
              </View>
              <View style={styles.stepperRow}>
                <Text style={[styles.body, { flex: 1 }]}>Sleep</Text>
                <TimeField minutes={water.sleepMinutes} onChange={(m) => updateReminders({ sleepMinutes: m })} />
              </View>
              <Text style={styles.small}>Only while you're awake, never at night.</Text>
            </>
          )}
        </Section>

        <Section title="Last 7 days">
          <History />
        </Section>

        <Text style={[styles.small, { textAlign: 'center', marginTop: 4 }]}>Everything stays on this iPhone.</Text>
        {/* Credits: the water glass is from BlenderKit (royalty free), credited as a courtesy. */}
        <Text style={[styles.small, { textAlign: 'center' }]}>
          Water glass:{' '}
          <Text style={styles.link} onPress={() => Linking.openURL('https://www.blenderkit.com/asset-gallery-detail/26e71b05-af35-405f-87b4-6597c5ae5274/')}>
            Glass of water
          </Text>{' '}
          by Nico and coffee cup shape and latte art:{' '}
          <Text style={styles.link} onPress={() => Linking.openURL('https://www.blenderkit.com/asset-gallery-detail/51c87c04-94ad-4978-b47d-a2b08fb01d96/')}>
            Cup of coffee
          </Text>{' '}
          on BlenderKit, and the tea bag from{' '}
          <Text style={styles.link} onPress={() => Linking.openURL('https://www.blenderkit.com/asset-gallery-detail/e004c8ad-146e-461a-a5b9-504c3ce2aac8/')}>
            Cup of tea-01
          </Text>{' '}
          by jhon maycon. 3D with three.js. Font: Open Runde (SIL Open Font License).
        </Text>
      </ScrollView>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function Stepper({ onMinus, onPlus }: { onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <RoundButton icon="remove" label="Less" size={36} background="#fff" onPress={() => { buzz('select'); onMinus(); }} />
      <RoundButton icon="add" label="More" size={36} background="#fff" onPress={() => { buzz('select'); onPlus(); }} />
    </View>
  );
}

function Segmented({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => { buzz('select'); onChange(v); }} style={[styles.segment, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, on && { fontWeight: weight.semibold }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Seven little bars. Full height means you hit your goal that day. */
function History() {
  const water = useWater();
  const days = water.recentDays(7);
  const todayKey = new Date().toDateString();
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
      {days.map((day) => {
        const fraction = Math.min(day.ml / Math.max(water.goalMl, 1), 1);
        return (
          <View key={day.date.toISOString()} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <Text style={styles.tiny}>{day.ml > 0 ? big(water.units, day.ml) : '–'}</Text>
            <View style={styles.barTrack}>
              <View
                style={{
                  height: day.ml === 0 ? 0 : Math.max(8, 90 * fraction),
                  borderRadius: 999,
                  backgroundColor: fraction >= 1 ? theme.accent : theme.water,
                }}
              />
            </View>
            <Text style={[styles.tiny, { color: day.date.toDateString() === todayKey ? theme.ink : theme.grey }]}>
              {day.date.toLocaleDateString('en-US', { weekday: 'narrow' })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
  navTitle: { fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  done: { fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  section: { backgroundColor: theme.card, borderRadius: 20, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 12, fontWeight: weight.semibold, color: theme.grey, letterSpacing: 0.3 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  strong: { fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  body: { fontSize: 17, color: theme.ink },
  value: { fontSize: 17, color: theme.grey, fontVariant: ['tabular-nums'] },
  small: { fontSize: 13, color: theme.grey, lineHeight: 18 },
  tiny: { fontSize: 11, fontWeight: weight.semibold, color: theme.grey },
  link: { color: theme.accent },
  choice: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1.5 },
  choiceTitle: { fontSize: 17, fontWeight: weight.semibold, color: theme.ink },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  segmented: { flexDirection: 'row', backgroundColor: '#E3E3E8', borderRadius: 10, padding: 2 },
  segment: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 8 },
  segmentOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segmentText: { fontSize: 14, color: theme.ink },
  barTrack: { height: 90, width: '100%', backgroundColor: '#fff', borderRadius: 999, justifyContent: 'flex-end', overflow: 'hidden' },
});
