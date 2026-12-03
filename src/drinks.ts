// The drinks you can log. Every drink counts toward your goal.
// Each one has its own colour, which shows up in the water on the home screen and in the 3D glass.

export type DrinkId = 'milk' | 'coffee' | 'tea' | 'water' | 'juice' | 'sparkling' | 'smoothie';

export type Drink = {
  id: DrinkId;
  name: string;
  defaultMl: number; // a sensible first amount, before you've logged this drink yourself
  color: string; // the strong colour: dots and the drink in the glass
  soft: string; // the pale colour: the soft gradient on the home screen
};

export const DRINKS: Record<DrinkId, Drink> = {
  milk: { id: 'milk', name: 'Milk', defaultMl: 200, color: '#E6DED1', soft: '#F5F0E6' },
  coffee: { id: 'coffee', name: 'Coffee', defaultMl: 250, color: '#A87040', soft: '#DBB596' },
  tea: { id: 'tea', name: 'Tea', defaultMl: 300, color: '#D9994F', soft: '#F0CC94' },
  water: { id: 'water', name: 'Water', defaultMl: 250, color: '#4A8FF5', soft: '#8CBDF7' },
  juice: { id: 'juice', name: 'Juice', defaultMl: 250, color: '#F5992E', soft: '#FFC98C' },
  sparkling: { id: 'sparkling', name: 'Sparkling', defaultMl: 330, color: '#73C7E0', soft: '#B3E3F0' },
  smoothie: { id: 'smoothie', name: 'Smoothie', defaultMl: 300, color: '#E68CA8', soft: '#F5B3C9' },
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
