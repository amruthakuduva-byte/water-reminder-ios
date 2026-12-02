import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { theme } from '../theme';

/** The little "+1" that floats up and fades out after each tap. */
export function PlusOne() {
  const flight = useSharedValue(0);

  useEffect(() => {
    flight.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [flight]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - flight.value,
    transform: [
      { translateX: 18 * flight.value },
      { translateY: -40 - 110 * flight.value },
      { scale: 0.7 + 0.5 * flight.value },
    ],
  }));

  return (
    <Animated.Text style={[styles.text, style]} pointerEvents="none">
      +1
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  text: { position: 'absolute', fontSize: 26, fontWeight: '900', color: theme.accent },
});
