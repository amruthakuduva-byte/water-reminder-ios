import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { demo } from './demo';
import { DrinkId, DRINKS, Sip } from './drinks';
import { amount as formatAmount, Climate, DEFAULT_SLEEP, DEFAULT_WAKE, localDefaultUnits, Units } from './units';

// Everything is saved on this phone with AsyncStorage. Nothing leaves the device.
// Each day has its own entry in `history`, so "today" starts at zero after midnight.

export type Saved = {
  history: Record<string, number>; // "2026-12-02" -> millilitres drunk that day
  sips: Sip[]; // every drink you logged (the last 60 days), newest last
  usualMl: Partial<Record<DrinkId, number>>; // how much you usually have of each drink
  goalMl: number; // daily goal from drinks
  glassMl: number; // the size of your glass
  units: Units;
  onboarded: boolean;
  weightKg: number; // 0 = skipped
  climate: Climate;
  wakeMinutes: number;
  sleepMinutes: number;
  remindersOn: boolean;
  reminderHours: number;
};

const DEFAULTS: Saved = {
  history: {},
  sips: [],
  usualMl: {},
  goalMl: 2200,
  glassMl: 250,
  units: localDefaultUnits(),
  onboarded: false,
  weightKg: 0,
  climate: 'mild',
  wakeMinutes: DEFAULT_WAKE,
  sleepMinutes: DEFAULT_SLEEP,
  remindersOn: false,
  reminderHours: 2,
};
const STORAGE_KEY = 'sip-v3';
const DAY = 24 * 3600 * 1000;

export function dayKey(date: Date | number) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Water = Saved & {
  loaded: boolean;
  todayMl: number;
  progress: number; // 0...1
  reachedGoal: boolean;
  streak: number;
  todaySips: Sip[]; // newest first
  todayMix: { drink: DrinkId; share: number }[]; // biggest first
  amount: (ml: number) => string;
  usual: (drink: DrinkId) => number;
  add: (drink: DrinkId, ml: number) => void;
  remove: (sip: Sip) => void;
  update: (changes: Partial<Saved>) => void;
  recentDays: (days?: number) => { date: Date; ml: number }[];
};

const WaterContext = createContext<Water | null>(null);

export function WaterProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState(() => dayKey(new Date()));

  // Load once when the app starts.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((text) => setSaved(withDemo(text ? { ...DEFAULTS, ...JSON.parse(text) } : DEFAULTS)))
      .catch(() => setSaved(withDemo(DEFAULTS)))
      .finally(() => setLoaded(true));
  }, []);

  // Save whenever something changes. (Not in the screenshot preview.)
  useEffect(() => {
    if (loaded && !isDemo()) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(saved)).catch(() => {});
  }, [saved, loaded]);

  // A new day starts fresh when you come back to the app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(dayKey(new Date()));
    });
    return () => sub.remove();
  }, []);

  const add = useCallback((drink: DrinkId, ml: number) => {
    const now = Date.now();
    const key = dayKey(now);
    setToday(key);
    setSaved((s) => ({
      ...s,
      history: { ...s.history, [key]: (s.history[key] ?? 0) + ml },
      // Keep the drink list small: the daily totals in `history` are kept forever anyway.
      sips: [...s.sips.filter((x) => x.date > now - 60 * DAY), { id: `${now}-${Math.random()}`, date: now, drink, ml }],
      usualMl: { ...s.usualMl, [drink]: ml },
    }));
  }, []);

  const remove = useCallback((sip: Sip) => {
    const key = dayKey(sip.date);
    setSaved((s) => ({
      ...s,
      sips: s.sips.filter((x) => x.id !== sip.id),
      history: { ...s.history, [key]: Math.max(0, (s.history[key] ?? 0) - sip.ml) },
    }));
  }, []);

  const update = useCallback((changes: Partial<Saved>) => setSaved((s) => ({ ...s, ...changes })), []);

  const value = useMemo<Water>(() => {
    const todayMl = saved.history[today] ?? 0;
    const reachedGoal = todayMl >= saved.goalMl;
    const todaySips = saved.sips.filter((s) => dayKey(s.date) === today).reverse();

    // Today's drinks by type, to colour the water. Anything unexplained counts as water.
    const totals: Partial<Record<DrinkId, number>> = {};
    for (const sip of todaySips) totals[sip.drink] = (totals[sip.drink] ?? 0) + sip.ml;
    const logged = Object.values(totals).reduce((a, b) => a + (b ?? 0), 0);
    if (todayMl > logged) totals.water = (totals.water ?? 0) + todayMl - logged;
    const total = Math.max(Object.values(totals).reduce((a, b) => a + (b ?? 0), 0), 1);
    const todayMix = (Object.entries(totals) as [DrinkId, number][])
      .map(([drink, ml]) => ({ drink, share: ml / total }))
      .sort((a, b) => b.share - a.share);

    // Days in a row you reached your goal. Today counts once you reach it,
    // and a streak isn't broken just because today isn't done yet.
    let streak = 0;
    const day = new Date();
    day.setHours(12, 0, 0, 0);
    if (!reachedGoal) day.setDate(day.getDate() - 1);
    while ((saved.history[dayKey(day)] ?? 0) >= saved.goalMl && streak < 3650) {
      streak++;
      day.setDate(day.getDate() - 1);
    }

    return {
      ...saved,
      loaded,
      todayMl,
      progress: Math.min(todayMl / Math.max(saved.goalMl, 1), 1),
      reachedGoal,
      streak,
      todaySips,
      todayMix,
      amount: (ml) => formatAmount(saved.units, ml),
      usual: (drink) => saved.usualMl[drink] ?? (drink === 'water' ? saved.glassMl : DRINKS[drink].defaultMl),
      add,
      remove,
      update,
      recentDays: (days = 7) => {
        const out = [];
        for (let back = days - 1; back >= 0; back--) {
          const date = new Date();
          date.setHours(12, 0, 0, 0);
          date.setDate(date.getDate() - back);
          out.push({ date, ml: saved.history[dayKey(date)] ?? 0 });
        }
        return out;
      },
    };
  }, [saved, loaded, today, add, remove, update]);

  return <WaterContext.Provider value={value}>{children}</WaterContext.Provider>;
}

export function useWater() {
  const water = useContext(WaterContext);
  if (!water) throw new Error('useWater must be used inside WaterProvider');
  return water;
}

function isDemo() {
  return demo.count > 0 || demo.step !== null || demo.sheet !== null;
}

/** For the screenshot preview: a mix of drinks today, plus a 3-day streak before today. */
function withDemo(data: Saved): Saved {
  if (demo.units) data = { ...data, units: demo.units };
  if (demo.step !== null) return { ...data, onboarded: false };
  if (!isDemo()) return data;
  const mix: DrinkId[] = ['water', 'coffee', 'water', 'juice', 'water', 'tea', 'water', 'water', 'juice', 'water'];
  const now = Date.now();
  const sips: Sip[] = Array.from({ length: demo.count }, (_, i) => ({
    id: `demo-${i}`,
    date: now - (demo.count - i) * 3600 * 1000,
    drink: mix[i % mix.length],
    ml: data.glassMl,
  })).filter((s) => dayKey(s.date) === dayKey(now));
  const history: Record<string, number> = { [dayKey(now)]: sips.reduce((a, s) => a + s.ml, 0) };
  for (let back = 1; back <= 3; back++) history[dayKey(now - back * DAY)] = data.goalMl;
  return { ...data, onboarded: true, sips, history };
}
