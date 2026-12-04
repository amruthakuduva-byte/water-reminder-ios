import { Platform } from 'react-native';

// Screenshot helpers. Only used in the web preview, with options in the address, e.g.
//   ?demo=5            pretend 5 drinks today (and a 3-day streak)
//   ?step=3            open onboarding on step 3 (0 = splash)
//   ?sheet=add|settings  open a sheet on launch
//   ?drink=coffee      start the add sheet on another drink
//   ?turn=60           show the glass turned sideways
// On the phone none of this does anything.

function params(): URLSearchParams | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search);
}

export const demo = {
  count: Number(params()?.get('demo') ?? 0),
  step: params()?.has('step') ? Number(params()!.get('step')) : null,
  sheet: (params()?.get('sheet') ?? null) as 'add' | 'settings' | null,
  drink: params()?.get('drink') ?? null,
  turn: Number(params()?.get('turn') ?? 0),
  units: (params()?.get('units') ?? null) as 'metric' | 'imperial' | null,
  climate: params()?.get('climate') ?? null,
  firstDrop: params()?.has('logged') ?? false,
};
