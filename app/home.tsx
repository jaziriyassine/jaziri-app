
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';

import { useRowFocus } from '@/utils/tv/FocusManager';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type IconName = React.ComponentProps<typeof Feather>['name'];

const MENU = [
  { key: 'nav_live', icon: 'tv', route: '/channels' },
  { key: 'nav_movies', icon: 'film', route: '/movies' },
  { key: 'nav_series', icon: 'layers', route: '/series' },
  { key: 'nav_match', icon: 'calendar', route: '/match-day' },
  { key: 'nav_search', icon: 'search', route: '/search' },
  { key: 'nav_settings', icon: 'settings', route: '/settings' },
] as const;

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const isTVLayout = Platform.isTV || width >= 900;

  const {
    session,
    booting,
    channels,
    loading,
    lastError,
    refreshCatalog,
    loadAll,
    signOut,
    loadingMore,
  } = useApp();

  const { t, language } = useLanguage();
  const { continueWatching } = useLibrary();

  useGlobalRemoteShortcuts();

  const continueFocus = useRowFocus();
  const channelFocus = useRowFocus();

  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  const openNavigation = (route: string) => {
    router.push(route as never);
  };

  const openChannel = (item: (typeof channels)[number]) => {
    router.push({
      pathname: '/player',
      params: {
        title: item.name,
        url: item.streamUrl,
        kind: 'live',
        channelId: item.id,
      },
    });
  };

  const openFirstChannel = () => {
    if (channels.length > 0) {
      openChannel(channels[0]);
    } else {
      router.push('/channels');
    }
  };

  const resumeItem = (
    item: (typeof continueWatching)[number],
  ) => {
    router.push({
      pathname: '/player',
      params: {
        title:
          item.kind === 'episode'
            ? `${item.seriesTitle ?? ''} - ${item.title}`
            : item.title,
        url: item.videoUrl,
        kind: item.kind === 'episode' ? 'episode' : 'movie',
        resumeSeconds: String(
          Math.max(0, Math.floor(item.positionSeconds)),
        ),
        continueKey: item.key,
      },
    });
  };

  if (booting || (loading && channels.length === 0)) {
    return (
      <View style={[s.center, { backgroundColor: colors.background }]}>
        <BrandMark large />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[s.muted, { color: colors.mutedForeground }]}>{t('home_preparing')}</Text>
      </View>
    );
  }

  const gutter = isTVLayout ? 48 : 16;
  const rtl = language === 'ar';
  const row = rtl ? 'row-reverse' : 'row';
  const align = rtl ? 'right' : 'left';
  const tileStyle = ({ focused, pressed }: any) => [
    s.tile,
    { backgroundColor: focused ? colors.primary : colors.card },
    focused && s.lift,
    pressed && { opacity: 0.8 },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: gutter, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32, gap: 20 }}
    >
      <BrandMark />

      {loadingMore ? (
        <Text style={[s.muted, { color: colors.mutedForeground, textAlign: align }]}>
          {t('home_syncing')}: {t(loadingMore === 'channels' ? 'nav_live' : loadingMore === 'movies' ? 'nav_movies' : 'nav_series')}…
        </Text>
      ) : null}

      <View style={[s.grid, { flexDirection: row }]}>
        {MENU.map((item, index) => (
          <Pressable
            key={item.route}
            focusable
            hasTVPreferredFocus={index === 0}
            accessibilityRole="button"
            onPress={() => (item.route === '/search' ? router.push(item.route) : openNavigation(item.route))}
            style={(state) => [...tileStyle(state), { width: isTVLayout ? '31.5%' : '48%', height: isTVLayout ? 140 : 104 }]}
          >
            {({ focused }: any) => (
              <>
                <Feather name={item.icon} size={isTVLayout ? 40 : 28} color={focused ? colors.primaryForeground : colors.primary} />
                <Text style={[s.label, { fontSize: isTVLayout ? 20 : 14, color: focused ? colors.primaryForeground : colors.foreground }]}>
                  {t(item.key)}
                </Text>
              </>
            )}
          </Pressable>
        ))}
      </View>

      {lastError ? (
        <Pressable focusable onPress={() => void refreshCatalog()} style={tileStyle}>
          {({ focused }: any) => (
            <Text style={[s.label, { color: focused ? colors.primaryForeground : colors.foreground }]}>
              {lastError} {t('home_retry_hint')}
            </Text>
          )}
        </Pressable>
      ) : null}

      {continueWatching.length > 0 ? (
        <>
          <Text style={[s.heading, { color: colors.foreground, textAlign: align }]}>{t('home_continue')}</Text>
          <View style={[s.grid, { flexDirection: row, justifyContent: 'flex-start' }]}>
            {continueWatching.slice(0, isTVLayout ? 4 : 2).map((item) => (
              <Pressable
                key={item.key}
                focusable
                onPress={() => resumeItem(item)}
                style={(state) => [...tileStyle(state), { width: isTVLayout ? '23%' : '48%' }]}
              >
                {({ focused }: any) => (
                  <Text numberOfLines={2} style={[s.label, { color: focused ? colors.primaryForeground : colors.foreground }]}>
                    ▶ {item.title}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  muted: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', gap: 14 },
  tile: { minHeight: 72, padding: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 10 },
  lift: { transform: [{ scale: 1.05 }] },
  label: { fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 18 },
});
