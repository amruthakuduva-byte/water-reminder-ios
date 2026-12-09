import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { fontFamilyFor } from '../fonts';

/** The app's Text: same as React Native's, but in Open Runde in whatever weight the style asks for. */
export function Text({ style, ...rest }: TextProps) {
  const { fontWeight, ...flat } = StyleSheet.flatten(style) ?? {};
  return <RNText {...rest} style={[flat, { fontFamily: fontFamilyFor(fontWeight) }]} />;
}
