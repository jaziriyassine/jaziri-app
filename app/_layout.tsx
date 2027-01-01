
import React, { useEffect } from 'react';
import { Platform } from 'react-native';

import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';

import {
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

import {
  KeyboardProvider,
} from 'react-native-keyboard-controller';

import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';

import { ErrorBoundary } from '@/components/ErrorBoundary';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useKeepAwake } from 'expo-keep-awake';

import { AppProvider } from '@/context/AppContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { LibraryProvider } from '@/context/LibraryContext';
import { recordAppError } from '@/utils/errorLog';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  // Keep the device awake while JAZIRI is in the foreground.
  useKeepAwake('jaziri-app-foreground');

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="home" />
      <Stack.Screen name="channels" />
      <Stack.Screen name="movies" />
      <Stack.Screen name="series" />

      <Stack.Screen name="movie/[id]" />
      <Stack.Screen name="series/[id]" />

      <Stack.Screen
        name="player"
        options={{
          animation: 'slide_from_bottom',
        }}
      />

      <Stack.Screen name="search" />
      <Stack.Screen name="match-day" />
      <Stack.Screen name="settings" />

      {/* JAZIRI Control Center - protected by Firebase admin custom claims */}
      <Stack.Screen
        name="admin/index"
        options={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />

      <Stack.Screen
        name="admin/users"
        options={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />

      {/* صفحة فهرسة المسلسلات للمدير */}
      <Stack.Screen
        name="admin/series-indexer"
        options={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Keep TV in landscape; let phones and tablets follow device rotation.
    const orientation = Platform.isTV
      ? ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE)
      : ScreenOrientation.unlockAsync();
    void orientation.catch(() => undefined);
  }, []);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary onError={(error, componentStack) => {
        void recordAppError(error, componentStack);
      }}>
        <QueryClientProvider client={queryClient}>
          <LanguageProvider>
            <AppProvider>
              <LibraryProvider>
                <GestureHandlerRootView
                  style={{ flex: 1 }}
                >
                  <KeyboardProvider>
                    <RootLayoutNav />
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </LibraryProvider>
            </AppProvider>
          </LanguageProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
