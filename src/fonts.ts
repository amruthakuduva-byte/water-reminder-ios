import type { TextStyle } from 'react-native';

/** Open Runde (SIL Open Font License, see assets/fonts/LICENSE-OpenRunde.txt). Loaded in App.tsx. */
export const FONT_FILES = {
  'OpenRunde-Regular': require('../assets/fonts/OpenRunde-Regular.otf'),
  'OpenRunde-Medium': require('../assets/fonts/OpenRunde-Medium.otf'),
  'OpenRunde-Semibold': require('../assets/fonts/OpenRunde-Semibold.otf'),
  'OpenRunde-Bold': require('../assets/fonts/OpenRunde-Bold.otf'),
};

/** Custom fonts have one family name per weight, so map the usual fontWeight values to the right file. */
export function fontFamilyFor(fontWeight?: TextStyle['fontWeight']): string {
  switch (String(fontWeight ?? '400')) {
    case '500':
      return 'OpenRunde-Medium';
    case '600':
      return 'OpenRunde-Semibold';
    case '700':
    case '800':
    case '900':
    case 'bold':
      return 'OpenRunde-Bold';
    default:
      return 'OpenRunde-Regular';
  }
}
