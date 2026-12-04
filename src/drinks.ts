// The drinks you can log. Every drink counts toward your goal.
// Each one has its own colour, which shows up in the water on the home screen and in the 3D glass.

export type DrinkId = 'milk' | 'coffee' | 'tea' | 'water' | 'juice' | 'sparkling' | 'smoothie';

export type Drink = {
  id: DrinkId;
  name: string;
  defaultMl: number; // a sensible first amount, before you've logged this drink yourself
  color: string; // the strong colour: dots and the drink in the glass
  soft: string; // the pale colour: the soft gradient on the home screen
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
  milk: { id: 'milk', name: 'Milk', defaultMl: 200, color: '#E6DED1', soft: '#F5F0E6', liquid: { deep: '#E4DED3', shallow: '#F6F2EA', surface: '#FFFFFF', clarity: 0.03 } },
  coffee: { id: 'coffee', name: 'Coffee', defaultMl: 250, color: '#A87040', soft: '#DBB596', liquid: { deep: '#7A4A2A', shallow: '#B07C54', surface: '#C89A6B', clarity: 0.06, art: true } },
  tea: { id: 'tea', name: 'Tea', defaultMl: 300, color: '#D9994F', soft: '#F0CC94', liquid: { deep: '#9A4600', shallow: '#D27A0C', surface: '#E8981A', clarity: 0.1 } },
  water: { id: 'water', name: 'Water', defaultMl: 250, color: '#4A8FF5', soft: '#8CBDF7', liquid: { deep: '#7BABD8', shallow: '#B3D2EA', surface: '#E3F0FA', clarity: 0.9 } },
  juice: { id: 'juice', name: 'Juice', defaultMl: 250, color: '#F5992E', soft: '#FFC98C', liquid: { deep: '#E06A0E', shallow: '#FFA030', surface: '#FFC56A', clarity: 0.12 } },
  sparkling: { id: 'sparkling', name: 'Sparkling', defaultMl: 330, color: '#73C7E0', soft: '#B3E3F0', liquid: { deep: '#5DB3D6', shallow: '#B4E1F2', surface: '#EAF7FF', clarity: 0.75 } },
  smoothie: { id: 'smoothie', name: 'Smoothie', defaultMl: 300, color: '#E68CA8', soft: '#F5B3C9', liquid: { deep: '#C25A80', shallow: '#EB97B4', surface: '#F7C2D4', clarity: 0.04 } },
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
