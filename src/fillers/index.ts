import type { ComponentType } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { GlassFiller } from './GlassFiller';
import { PlantFiller } from './PlantFiller';

/**
 * A "filler" is the thing in the middle of the screen that fills up as you drink.
 *
 * It gets:
 *   - progress: an animated number from 0 (nothing yet) to 1 (goal reached).
 *     It already springs smoothly, so just draw from it.
 *   - taps: goes up by one every time a glass is added (handy for a splash or a wiggle).
 *
 * To make your own:
 *   1. Copy PlantFiller.tsx (the simpler one) to e.g. CatFiller.tsx.
 *   2. Draw anything you like from `progress`.
 *   3. Add it to FILLERS below. It then shows up in Settings → Look.
 */
export type FillerProps = {
  progress: SharedValue<number>;
  taps: number;
};

export const FILLERS = {
  glass: { title: 'Glass', Component: GlassFiller },
  plant: { title: 'Plant', Component: PlantFiller },
} satisfies Record<string, { title: string; Component: ComponentType<FillerProps> }>;

export type FillerName = keyof typeof FILLERS;
