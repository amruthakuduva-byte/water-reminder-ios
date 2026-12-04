// Units, climate, the goal suggestion and wake/sleep times.

/** How amounts are shown. Everything is stored in millilitres underneath. */
export type Units = 'metric' | 'imperial';
export const ML_PER_OZ = 29.5735;

export const UNITS_INFO: Record<Units, { title: string; example: string }> = {
  metric: { title: 'Litres and millilitres', example: '2.2 L a day, 250 ml a glass' },
  imperial: { title: 'Ounces', example: '74 oz a day, 8 oz a glass' },
};

/** US phones start in ounces, everyone else in litres. */
export function localDefaultUnits(): Units {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    return /-(US|LR|MM)\b/.test(locale) ? 'imperial' : 'metric';
  } catch {
    return 'metric';
  }
}

/** The big number on screen: "2.2" or "74" */
export function big(units: Units, ml: number) {
  return units === 'metric' ? (ml / 1000).toFixed(1) : String(Math.round(ml / ML_PER_OZ));
}

/** "L" or "oz" */
export function bigUnit(units: Units) {
  return units === 'metric' ? 'L' : 'oz';
}

/** "250 ml", "2.2 L" or "8 oz" */
export function amount(units: Units, ml: number) {
  if (units === 'imperial') return `${big(units, ml)} oz`;
  return ml >= 1000 ? `${big(units, ml)} L` : `${ml} ml`;
}

export type Climate = 'cool' | 'mild' | 'hot';
export const CLIMATES: { id: Climate; title: string; note: string; icon: 'snow-outline' | 'partly-sunny-outline' | 'sunny-outline' }[] = [
  { id: 'cool', title: 'Cool', note: 'Chilly most of the year', icon: 'snow-outline' },
  { id: 'mild', title: 'Mild', note: 'Not too hot, not too cold', icon: 'partly-sunny-outline' },
  { id: 'hot', title: 'Hot or humid', note: 'Warm days, lots of sweating', icon: 'sunny-outline' },
];

/**
 * A simple starting point for the daily goal (from drinks). People can always change it.
 * Rule of thumb: about 33 ml per kg of body weight, then adjusted for climate.
 * Without a weight we start from 2.2 L, the typical drinks goal for adults.
 */
export function suggestGoal(weightKg: number | null, climate: Climate) {
  let ml = weightKg ? weightKg * 33 : 2200;
  if (climate === 'cool') ml -= 200;
  if (climate === 'hot') ml += 500;
  const clamped = Math.min(Math.max(ml, 1500), 4500);
  return Math.round(clamped / 100) * 100; // round to 0.1 L
}

/** Wake and sleep times are minutes after midnight (7 AM = 420). */
export const DEFAULT_WAKE = 7 * 60;
export const DEFAULT_SLEEP = 23 * 60;

/** 420 -> "7 AM", 450 -> "7:30 AM" */
export function timeLabel(minutes: number) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const min = m % 60;
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return min === 0 ? `${h12} ${suffix}` : `${h12}:${String(min).padStart(2, '0')} ${suffix}`;
}

/** Glasses you can pick in Settings. Each tap adds the size of your glass. */
export const GLASS_PRESETS = [
  { name: 'Small glass', ml: 200 },
  { name: 'Standard glass', ml: 250 },
  { name: 'Mug', ml: 300 },
  { name: 'IKEA POKAL', ml: 350 },
  { name: 'Water bottle', ml: 500 },
];

/**
 * Suggested daily goals from drinks (about 80% of total water; the rest comes from food).
 * Source: National Academies, 2.7 L (women) and 3.7 L (men) total water a day.
 */
export const SUGGESTED_GOALS = [
  { label: 'Typical for women', ml: 2200 },
  { label: 'Typical for men', ml: 3000 },
];
