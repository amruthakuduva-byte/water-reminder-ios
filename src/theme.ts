// All the colours in one place. Change a value here and the whole app follows.
export const theme = {
  background: '#FFFFFF',
  ink: '#141419', // bold text and the main button
  navy: '#1F2147', // the home screen's big number and tag
  grey: '#8A8A8F', // subtitles
  greyDark: '#4A4A54',
  card: '#F5F5F7', // light grey rounded cards
  line: '#DCDDE3',

  water: '#6BADFF',
  waterDeep: '#387AF2',

  accent: '#8561FA', // the little purple touches

  leaf: '#5CBD78',
  stem: '#4D9E66',
};

/** Font weights used across the app (iOS system font). */
export const weight = {
  heavy: '800' as const,
  bold: '700' as const,
  semibold: '600' as const,
  medium: '500' as const,
};
