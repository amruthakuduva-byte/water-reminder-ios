import type { TextStyle } from 'react-native';

/**
 * The app's font. Urbanist (SIL Open Font License) is in use; Open Runde (SIL OFL, assets/fonts/LICENSE-OpenRunde.txt)
 * is kept so it is a one-line switch back: set FONT to 'runde'. Loaded in App.tsx.
 */
const FONT: 'urbanist' | 'runde' = 'urbanist';

const RUNDE = {
  'OpenRunde-Regular': require('../assets/fonts/OpenRunde-Regular.otf'),
  'OpenRunde-Medium': require('../assets/fonts/OpenRunde-Medium.otf'),
  'OpenRunde-Semibold': require('../assets/fonts/OpenRunde-Semibold.otf'),
  'OpenRunde-Bold': require('../assets/fonts/OpenRunde-Bold.otf'),
};
const URBANIST = {
  'Urbanist-Regular': require('../assets/fonts/Urbanist_400Regular.ttf'),
  'Urbanist-Medium': require('../assets/fonts/Urbanist_500Medium.ttf'),
  'Urbanist-Semibold': require('../assets/fonts/Urbanist_600SemiBold.ttf'),
  'Urbanist-Bold': require('../assets/fonts/Urbanist_700Bold.ttf'),
};
export const FONT_FILES = FONT === 'urbanist' ? URBANIST : RUNDE;
const FAMILY = FONT === 'urbanist' ? 'Urbanist' : 'OpenRunde';

/** Custom fonts have one family name per weight, so map the usual fontWeight values to the right file. */
export function fontFamilyFor(fontWeight?: TextStyle['fontWeight']): string {
  switch (String(fontWeight ?? '400')) {
    case '500':
      return `${FAMILY}-Medium`;
    case '600':
      return `${FAMILY}-Semibold`;
    case '700':
    case '800':
    case '900':
    case 'bold':
      return `${FAMILY}-Bold`;
    default:
      return `${FAMILY}-Regular`;
  }
}
