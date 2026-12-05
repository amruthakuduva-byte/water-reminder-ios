// Web preview: no Skia here, so the home water falls back to the drawn ridges in WaterLevel.
import type { SharedValue } from 'react-native-reanimated';

export type ChromeProps = {
  width: number;
  height: number;
  surface: SharedValue<number>;
  stir: SharedValue<number>;
  colours: { shadow: string; silver: string; highlight: string; tint: string };
};

export const HAS_CHROME = false;

export function LiquidChrome(_props: ChromeProps) {
  return null;
}
