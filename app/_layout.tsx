
import React, { useEffect } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';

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

import { Stack, useSegments } from 'expo-router';
import { AppSidebar } from '@/components/AppSidebar';
import * as SplashScreen from 'expo-splash-screen';
import * as ScreenOrientation from 'expo-screen-orientation';

import { AppProvider } from '@/context/AppContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { LibraryProvider } from '@/context/LibraryContext';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  const segments = useSegments();
  const { width } = useWindowDimensions();
  const route = String(segments[0] ?? 'home');
  const sidebarRoutes = ['home', 'channels', 'guide', 'movies', 'series', 'settings'];
  const showSidebar = (Platform.isTV || width >= 900) && sidebarRoutes.includes(route);
  return (
    <View style={{ flex: 1, backgroundColor: '#0A101C' }}>
      <View style={{ flex: 1, marginLeft: showSidebar ? 196 : 0 }}>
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

      {/* صفحة فهرسة المسلسلات للمدير */}
      <Stack.Screen
        name="admin/series-indexer"
        options={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />
    </Stack>
      </View>
      {showSidebar ? <AppSidebar active={route} /> : null}
    </View>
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
    void ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE,
    ).catch(() => undefined);
  }, []);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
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
