
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { ChannelCard } from '@/components/ChannelCard';
import { SectionTitle } from '@/components/SectionTitle';

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';

import { useRowFocus } from '@/utils/tv/FocusManager';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type IconName = React.ComponentProps<typeof Feather>['name'];

const SECTIONS: { label: string; icon: IconName; route: string }[] = [
  { label: 'القنوات المباشرة', icon: 'tv', route: '/channels' },
  { label: 'الأفلام', icon: 'film', route: '/movies' },
  { label: 'المسلسلات', icon: 'layers', route: '/series' },
  { label: 'مباريات اليوم', icon: 'calendar', route: '/match-day' },
];

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const isTVLayout = Platform.isTV || width >= 900;

  const {
    session,
    booting,
    channels,
    movies,
    series,
    loading,
    lastError,
    refreshCatalog,
    loadAll,
    signOut,
  } = useApp();

  const { t } = useLanguage();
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

  const gutter = isTVLayout ? 40 : 16;
  const pad = { paddingHorizontal: gutter };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + 32, gap: 22 }}
    >
      <View style={{ height: isTVLayout ? 330 : 270 + insets.top }}>
        <Image source={require('../assets/images/hero.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        <LinearGradient
          colors={['rgba(5,12,24,0.78)', 'rgba(5,12,24,0.28)', colors.background]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[s.bar, pad, { paddingTop: insets.top + 12 }]}>
          <BrandMark />
          <View style={s.actions}>
            <Tap icon="search" label="بحث" onPress={() => router.push('/search')} />
            <Tap icon="settings" label="الإعدادات" onPress={() => router.push('/settings')} />
            <Tap icon="log-out" label="تسجيل الخروج" onPress={() => void signOut()} />
          </View>
        </View>
        <View style={[s.heroText, pad]}>
          <Text style={[s.title, { color: colors.foreground, fontSize: isTVLayout ? 36 : 26 }]}>
            {t('home_hero_title')}
          </Text>
          <Tap icon="play" label={t('home_start_watching')} text primary preferred onPress={openFirstChannel} />
        </View>
      </View>

      <View style={[s.tiles, pad]}>
        {SECTIONS.map((item) => (
          <Pressable
            key={item.route}
            focusable
            accessibilityRole="button"
            onPress={() => openNavigation(item.route)}
            style={({ focused, pressed }: any) => [
              s.tile,
              { width: isTVLayout ? '23.5%' : '48%', backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border },
              (focused || pressed) && s.lift,
            ]}
          >
            <Feather name={item.icon} size={25} color={colors.primary} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[s.tileText, { color: colors.foreground }]}>{item.label}</Text>
              <Text style={[s.tileCount, { color: colors.mutedForeground }]}>
                {item.route === '/channels'
                  ? `${channels.length.toLocaleString()} قناة`
                  : item.route === '/movies'
                    ? `${movies.length.toLocaleString()} فيلم`
                    : item.route === '/series'
                      ? `${series.length.toLocaleString()} مسلسل`
                      : 'تابع المباريات اليوم'}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {lastError ? (
        <View style={pad}>
          <Tap icon="refresh-cw" label={`${lastError} · إعادة المحاولة`} text onPress={() => void refreshCatalog()} />
        </View>
      ) : null}

      {continueWatching.length > 0 ? (
        <View style={pad}>
          <SectionTitle title="متابعة المشاهدة" />
          <FlatList
            data={continueWatching.slice(0, 8)}
            horizontal
            inverted
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.key}
            contentContainerStyle={s.rail}
            renderItem={({ item, index }) => {
              const progress = item.durationSeconds && item.durationSeconds > 0
                ? Math.min(1, item.positionSeconds / item.durationSeconds)
                : 0;
              return (
                <Pressable
                  ref={continueFocus.setRef(index)}
                  {...continueFocus.focusProps(index)}
                  focusable
                  onPress={() => resumeItem(item)}
                  style={({ focused }: any) => [s.resume, { backgroundColor: colors.card, borderColor: focused ? colors.primary : 'transparent' }]}
                >
                  <View style={[s.poster, { backgroundColor: colors.muted }]}>
                    {item.posterUrl ? (
                      <Image source={{ uri: item.posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : null}
                    <Feather name="play" size={26} color="#FFFFFF" />
                  </View>
                  <View style={{ height: 3, backgroundColor: colors.border }}>
                    <View style={{ height: 3, width: `${progress * 100}%`, backgroundColor: colors.primary }} />
                  </View>
                  <Text numberOfLines={1} style={[s.resumeText, { color: colors.foreground }]}>{item.title}</Text>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}

      {channels.length > 0 ? (
        <View style={pad}>
          <SectionTitle
            title="القنوات المباشرة"
            onPress={() => {
              void loadAll('channels');
              router.push('/channels');
            }}
          />
          <FlatList
            data={channels.slice(0, 12)}
            horizontal
            inverted
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            contentContainerStyle={s.rail}
            renderItem={({ item, index }) => (
              <View style={{ width: 160 }}>
                <ChannelCard
                  channel={item}
                  onPress={() => openChannel(item)}
                  focusRef={channelFocus.setRef(index)}
                  focusProps={channelFocus.focusProps(index)}
                />
              </View>
            )}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Tap({ icon, label, onPress, text, primary, preferred }: {
  icon: IconName; label: string; onPress: () => void;
  text?: boolean; primary?: boolean; preferred?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      focusable
      hasTVPreferredFocus={preferred}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ focused, pressed }: any) => [
        s.tap,
        { backgroundColor: primary ? colors.primary : 'rgba(21,20,22,0.75)', borderColor: focused ? colors.foreground : 'transparent' },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Feather name={icon} size={18} color={primary ? colors.primaryForeground : colors.foreground} />
      {text ? <Text style={[s.tapText, { color: primary ? colors.primaryForeground : colors.foreground }]}>{label}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  muted: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  bar: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row-reverse', gap: 8 },
  heroText: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', gap: 14, paddingBottom: 8 },
  title: { fontFamily: 'Inter_700Bold', textAlign: 'right', maxWidth: 520 },
  tap: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 42, minWidth: 42, paddingHorizontal: 12, borderRadius: 22, borderWidth: 2 },
  tapText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, flexShrink: 1 },
  tiles: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  tile: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, padding: 18, borderRadius: 16, borderWidth: 1 },
  tileText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, flexShrink: 1, textAlign: 'right' },
  tileCount: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  lift: { transform: [{ scale: 1.03 }] },
  rail: { gap: 12, paddingVertical: 6 },
  resume: { width: 210, borderRadius: 12, borderWidth: 2, overflow: 'hidden' },
  poster: { height: 116, alignItems: 'center', justifyContent: 'center' },
  resumeText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, textAlign: 'right', padding: 10 },
});
