import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { FillerName } from './fillers';

// Everything is saved on this phone with AsyncStorage. Nothing leaves the device.
// Each day has its own entry in `history`, so "today" starts at zero after midnight.

type Saved = {
  history: Record<string, number>; // "2026-12-02" -> millilitres drunk that day
  goalMl: number; // daily goal from drinks
  glassMl: number; // size of your glass: each tap adds this much
  filler: FillerName;
  remindersOn: boolean;
  reminderHours: number;
};

const DEFAULTS: Saved = { history: {}, goalMl: 2200, glassMl: 250, filler: 'glass', remindersOn: false, reminderHours: 2 };
const STORAGE_KEY = 'sip-v2';

export function dayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

type Water = Saved & {
  loaded: boolean;
  todayMl: number;
  progress: number; // 0...1
  reachedGoal: boolean;
  addGlass: () => void;
  removeGlass: () => void;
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
      .then((text) => {
        const data: Saved = text ? { ...DEFAULTS, ...JSON.parse(text) } : DEFAULTS;
        setSaved(withDemo(data));
      })
      .catch(() => setSaved(withDemo(DEFAULTS)))
      .finally(() => setLoaded(true));
  }, []);

  // Save whenever something changes.
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(saved)).catch(() => {});
  }, [saved, loaded]);

  // A new day starts fresh when you come back to the app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(dayKey(new Date()));
    });
    return () => sub.remove();
  }, []);

  const todayMl = saved.history[today] ?? 0;

  const setCount = useCallback(
    (change: (n: number) => number) => {
      const key = dayKey(new Date());
      setToday(key);
      setSaved((s) => ({ ...s, history: { ...s.history, [key]: Math.max(0, change(s.history[key] ?? 0)) } }));
    },
    [],
  );

  const value = useMemo<Water>(
    () => ({
      ...saved,
      loaded,
      todayMl,
      progress: Math.min(todayMl / Math.max(saved.goalMl, 1), 1),
      reachedGoal: todayMl >= saved.goalMl,
      addGlass: () => setCount((ml) => ml + saved.glassMl),
      removeGlass: () => setCount((ml) => ml - saved.glassMl),
      update: (changes) => setSaved((s) => ({ ...s, ...changes })),
      recentDays: (days = 7) => {
        const result = [];
        for (let offset = days - 1; offset >= 0; offset--) {
          const date = new Date();
          date.setHours(12, 0, 0, 0);
          date.setDate(date.getDate() - offset);
          result.push({ date, ml: saved.history[dayKey(date)] ?? 0 });
        }
        return result;
      },
    }),
    [saved, loaded, todayMl, setCount],
  );

  return <WaterContext.Provider value={value}>{children}</WaterContext.Provider>;
}

export function useWater() {
  const water = useContext(WaterContext);
  if (!water) throw new Error('useWater must be used inside <WaterProvider>');
  return water;
}

// For screenshots in a web browser only: ?demo=4&filler=plant pretends 4 glasses today.
function withDemo(data: Saved): Saved {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return data;
  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  const filler = params.get('filler');
  if (demo === null && filler === null) return data;
  return {
    ...data,
    filler: filler === 'plant' || filler === 'glass' ? filler : data.filler,
    history: demo === null ? data.history : { [dayKey(new Date())]: Number(demo) * data.glassMl },
  };
}
