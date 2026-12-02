// The glasses you can pick in Settings. Each tap adds the size of your glass.
// Add your own here: a name and how many millilitres it holds.
export const GLASSES = [
  { name: 'Small glass', ml: 200 },
  { name: 'Standard glass', ml: 250 },
  { name: 'Mug', ml: 300 },
  { name: 'IKEA POKAL', ml: 350 },
  { name: 'Water bottle', ml: 500 },
];

// Suggested daily goals from drinks (about 80% of total water; the rest comes from food).
// Source: National Academies, 2.7 L (women) and 3.7 L (men) total water a day.
export const SUGGESTED_GOALS = [
  { label: 'Typical for women', ml: 2200 },
  { label: 'Typical for men', ml: 3000 },
];

/** 2200 -> "2.2 L", 250 -> "250 ml" */
export function formatAmount(ml: number) {
  return ml >= 1000 ? `${litres(ml)} L` : `${ml} ml`;
}

/** 2200 -> "2.2" */
export function litres(ml: number) {
  return (ml / 1000).toFixed(1);
}
