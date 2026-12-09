// The drinks you can log. Every drink counts toward your goal.
// Each one has its own colour, which shows up in the water on the home screen and in the 3D glass.

export type DrinkId = 'milk' | 'coffee' | 'tea' | 'water' | 'juice' | 'sparkling' | 'smoothie';

export type Drink = {
  id: DrinkId;
  name: string;
  emoji: string; // the little picture next to it in lists
  defaultMl: number; // a sensible first amount, before you've logged this drink yourself
  color: string; // the strong colour: dots and the drink in the glass
  soft: string; // the pale colour (used by the older bubble home)
  tint: string; // the colour of this drink in the water on the home screen: each one clearly different
  liquid: LiquidLook; // how it looks in the 3D glass
};

/** How a drink looks in the 3D glass. */
export type LiquidLook = {
  deep: string; // colour at the bottom, where you look through the most drink
  shallow: string; // colour near the top
  surface: string; // colour of the top surface
  clarity: number; // 0 = you can't see through it (milk), 1 = clear as water
  art?: boolean; // show the latte art picture on the top (coffee)
};

export const DRINKS: Record<DrinkId, Drink> = {
  milk: { id: 'milk', emoji: '🥛', name: 'Milk', defaultMl: 200, color: '#E6DED1', soft: '#F5F0E6', tint: '#EFE6D6', liquid: { deep: '#F2E4C8', shallow: '#F8EEDA', surface: '#FFF9EC', clarity: 0.03 } },
  tea: { id: 'tea', emoji: '🫖', name: 'Tea', defaultMl: 300, color: '#D9994F', soft: '#F0CC94', tint: '#F2A66A', liquid: { deep: '#D06A06', shallow: '#F09A22', surface: '#F9BC4A', clarity: 0.1 } },
  coffee: { id: 'coffee', emoji: '☕', name: 'Coffee', defaultMl: 250, color: '#A67B5B', soft: '#D3BDAD', tint: '#C99B7A', liquid: { deep: '#FFF7EA', shallow: '#E6A05C', surface: '#EDB878', clarity: 0.12, art: true } },
  water: { id: 'water', emoji: '💧', name: 'Water', defaultMl: 250, color: '#4A8FF5', soft: '#8CBDF7', tint: '#9CC3F0', liquid: { deep: '#7BABD8', shallow: '#B3D2EA', surface: '#E3F0FA', clarity: 0.9 } },
  juice: { id: 'juice', emoji: '🥤', name: 'Juice', defaultMl: 250, color: '#F5992E', soft: '#FFC98C', tint: '#EC6A5E', liquid: { deep: '#FF8A00', shallow: '#FFB020', surface: '#FFD24D', clarity: 0.05 } },
  sparkling: { id: 'sparkling', emoji: '🫧', name: 'Sparkling', defaultMl: 330, color: '#73C7E0', soft: '#B3E3F0', tint: '#BFDCE6', liquid: { deep: '#5DB3D6', shallow: '#B4E1F2', surface: '#EAF7FF', clarity: 0.75 } },
  smoothie: { id: 'smoothie', emoji: '🍓', name: 'Smoothie', defaultMl: 300, color: '#E68CA8', soft: '#F5B3C9', tint: '#E9A3BC', liquid: { deep: '#C25A80', shallow: '#EB97B4', surface: '#F7C2D4', clarity: 0.04 } },
};

/** The drinks shown at the bottom of the add sheet. Add or reorder them here. */
export const DRINK_CHOICES: DrinkId[] = ['water', 'tea', 'coffee', 'juice', 'milk'];

/** One drink you logged. */
export type Sip = {
  id: string;
  date: number; // ms since 1970
  drink: DrinkId;
  ml: number;
};
