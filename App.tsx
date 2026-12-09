import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Home } from './src/home/Home';
import { Onboarding } from './src/onboarding/Onboarding';
import { useWater, WaterProvider } from './src/store';
import { FONT_FILES } from './src/fonts';
import { theme } from './src/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <WaterProvider>
        <StatusBar style="dark" />
        <Root />
      </WaterProvider>
    </SafeAreaProvider>
  );
}

/** Shows onboarding the first time, then the home screen. */
function Root() {
  const water = useWater();
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  if (!water.loaded || (!fontsLoaded && !fontError)) return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  return (
    <Animated.View key={water.onboarded ? 'home' : 'onboarding'} entering={FadeIn.duration(400)} style={{ flex: 1, backgroundColor: theme.background }}>
      {water.onboarded ? <Home /> : <Onboarding />}
    </Animated.View>
  );
}
