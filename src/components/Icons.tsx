import Svg, { Path } from 'react-native-svg';
import { theme } from '../theme';

// Small icons drawn with shapes, so they look the same on every phone (emoji can show up as "?").

export function DropIcon({ size = 16, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2.5 C12 2.5 5 10.2 5 14.8 A7 7 0 0 0 19 14.8 C19 10.2 12 2.5 12 2.5 Z" fill={color} />
    </Svg>
  );
}

export function SparkleIcon({ size = 14, color = theme.accent }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z" fill={color} />
    </Svg>
  );
}
