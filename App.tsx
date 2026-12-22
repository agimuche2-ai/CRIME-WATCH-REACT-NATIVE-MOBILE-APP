import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { CrimeWatchProvider } from './src/context/CrimeWatchContext';
import { AppShell } from './src/navigation/AppShell';
import { Colors } from './src/theme';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter: require('./assets/fonts/Inter.ttf'),
    SpaceGrotesk: require('./assets/fonts/SpaceGrotesk.ttf'),
    JetBrainsMono: require('./assets/fonts/JetBrainsMono.ttf'),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return <View style={styles.splashBg} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <CrimeWatchProvider>
        <AppShell />
      </CrimeWatchProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashBg: {
    flex: 1,
    backgroundColor: Colors.midnightNavy,
  },
});
