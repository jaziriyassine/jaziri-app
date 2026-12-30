import React, { useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { ChannelCard } from '@/components/ChannelCard';
import { MediaCard } from '@/components/MediaCard';
import { useApp } from '@/context/AppContext';
import { useLanguage, type TranslationKey } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';
import type { Movie, Series } from '@/data/catalog';

type MenuItem = {
  key: TranslationKey;
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  route: string;
};

const MENU: MenuItem[] = [
  { key: 'nav_live', label: 'البث المباشر', icon: 'tv', route: '/channels' },
  { key: 'nav_movies', label: 'الأفلام', icon: 'film', route: '/movies' },
  { key: 'nav_series', label: 'المسلسلات', icon: 'layers', route: '/series' },
  { key: 'nav_match', label: 'مباريات اليوم', icon: 'calendar', route: '/match-day' },
  { key: 'nav_search', label: 'بحث', icon: 'search', route: '/search' },
];

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTV = width >= 900;
  const { t, language } = useLanguage();
  const rtl = language === 'ar';
  const {
    session,
    booting,
    channels,
    movies,
    series,
    loading,
    loadingMore,
    lastError,
    refreshCatalog,
  } = useApp();
  const { continueWatching } = useLibrary();

  useGlobalRemoteShortcuts();

  useEffect(() => {
    if (!booting && !session) router.replace('/');
  }, [booting, session]);

  const featured = useMemo(() => movies[0] ?? series[0], [movies, series]);
  const horizontalPadding = isTV ? 54 : 18;

  const openMovie = (item: Movie) => router.push({ pathname: '/movie/[id]', params: { id: item.id } });
  const openSeries = (item: Series) => router.push({ pathname: '/series/[id]', params: { id: item.id } });
  const openChannel = (item: (typeof channels)[number]) => router.push({
    pathname: '/player',
    params: { title: item.name, url: item.streamUrl, kind: 'live', channelId: item.id },
  });
  const resumeItem = (item: (typeof continueWatching)[number]) => router.push({
    pathname: '/player',
    params: {
      title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title,
      url: item.videoUrl,
      kind: item.kind === 'episode' ? 'episode' : 'movie',
      resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))),
      continueKey: item.key,
    },
  });

  if (booting || (loading && channels.length === 0 && movies.length === 0 && series.length === 0)) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <BrandMark large />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>{t('home_preparing')}</Text>
      </View>
    );
  }

  const sectionTitle = (title: string, action?: () => void, actionLabel = 'عرض الكل') => (
    <View style={[styles.sectionHeader, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: rtl ? 'right' : 'left' }]}>{title}</Text>
      {action ? (
        <Pressable focusable onPress={action} style={styles.seeAll}>
          <Text style={[styles.seeAllText, { color: colors.primary }]}>{actionLabel}</Text>
          <Feather name={rtl ? 'chevron-left' : 'chevron-right'} size={16} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 36 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.topBar, { paddingHorizontal: horizontalPadding, paddingTop: insets.top + 16, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <BrandMark />
        <View style={[styles.topActions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable focusable accessibilityRole="button" accessibilityLabel="بحث" onPress={() => router.push('/search')} style={[styles.roundAction, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="search" size={18} color={colors.foreground} />
          </Pressable>
          <Pressable focusable accessibilityRole="button" accessibilityLabel="الإعدادات" onPress={() => router.push('/settings')} style={[styles.roundAction, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="settings" size={18} color={colors.foreground} />
          </Pressable>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.navStrip, { paddingHorizontal: horizontalPadding, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {MENU.map((item, index) => (
          <Pressable key={item.route} focusable hasTVPreferredFocus={index === 0} onPress={() => router.push(item.route as never)} style={({ focused, pressed }: any) => [styles.navItem, { backgroundColor: focused ? colors.primary : colors.card, borderColor: focused ? colors.primary : colors.border }, pressed && styles.pressed]}>
            {({ focused }: any) => <>
              <Feather name={item.icon} size={17} color={focused ? colors.primaryForeground : colors.primary} />
              <Text style={[styles.navText, { color: focused ? colors.primaryForeground : colors.foreground }]}>{t(item.key) || item.label}</Text>
            </>}
          </Pressable>
        ))}
      </ScrollView>

      <View style={[styles.hero, { marginHorizontal: horizontalPadding, height: isTV ? 340 : 250 }]}>
        <Image source={require('../assets/images/hero.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        <LinearGradient colors={['rgba(3,9,20,0.08)', 'rgba(3,9,20,0.55)', 'rgba(3,9,20,0.96)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        <View style={[styles.heroContent, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
          <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.livePillText}>JAZIRI ORIGINAL EXPERIENCE</Text></View>
          <Text style={[styles.heroTitle, { fontSize: isTV ? 34 : 26, textAlign: rtl ? 'right' : 'left' }]}>عالمك الترفيهي،{ '\n' }في مكان واحد</Text>
          <Text style={[styles.heroSubtitle, { textAlign: rtl ? 'right' : 'left' }]}>قنوات مباشرة وأفلام ومسلسلات — تجربة مشاهدة أسهل وأسرع.</Text>
          <View style={[styles.heroButtons, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Pressable focusable onPress={() => router.push('/channels')} style={({ focused, pressed }: any) => [styles.primaryButton, { backgroundColor: focused ? '#FFFFFF' : colors.primary }, pressed && styles.pressed]}>
              {({ focused }: any) => <><Feather name="play" size={17} color={focused ? '#06131C' : colors.primaryForeground} /><Text style={[styles.primaryButtonText, { color: focused ? '#06131C' : colors.primaryForeground }]}>ابدأ المشاهدة</Text></>}
            </Pressable>
            <Pressable focusable onPress={() => router.push('/movies')} style={({ focused, pressed }: any) => [styles.secondaryButton, { borderColor: focused ? colors.primary : 'rgba(255,255,255,0.5)' }, pressed && styles.pressed]}>
              <Text style={styles.secondaryButtonText}>استكشف المكتبة</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {lastError ? (
        <Pressable focusable onPress={() => void refreshCatalog()} style={[styles.errorBar, { marginHorizontal: horizontalPadding, borderColor: colors.destructive, backgroundColor: colors.card }]}>
          <Feather name="refresh-cw" size={16} color={colors.destructive} />
          <Text style={[styles.errorText, { color: colors.foreground }]}>{lastError} — اضغط لإعادة المحاولة</Text>
        </Pressable>
      ) : null}

      {continueWatching.length > 0 ? (
        <View style={styles.section}>
          {sectionTitle('واصل المشاهدة')}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.mediaRow, { paddingHorizontal: horizontalPadding, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {continueWatching.slice(0, 12).map((item) => (
              <Pressable key={item.key} focusable onPress={() => resumeItem(item)} style={[styles.continueCard, { width: isTV ? 300 : 235, backgroundColor: colors.card, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.continueThumb, { backgroundColor: colors.secondary }]}><Feather name="play-circle" size={30} color={colors.primary} /></View>
                <View style={styles.continueMeta}><Text numberOfLines={2} style={[styles.continueTitle, { color: colors.foreground }]}>{item.title}</Text><Text style={[styles.continueSub, { color: colors.mutedForeground }]}>متابعة المشاهدة</Text></View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {channels.length > 0 ? (
        <View style={styles.section}>
          {sectionTitle('القنوات المباشرة', () => router.push('/channels'))}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.channelRow, { paddingHorizontal: horizontalPadding, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {channels.slice(0, isTV ? 12 : 8).map((channel) => <ChannelCard key={channel.id} channel={channel} variant="grid" onPress={() => openChannel(channel)} />)}
          </ScrollView>
        </View>
      ) : null}

      {movies.length > 0 ? (
        <View style={styles.section}>
          {sectionTitle('أحدث الأفلام', () => router.push('/movies'))}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.mediaRow, { paddingHorizontal: horizontalPadding, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {movies.slice(0, isTV ? 14 : 10).map((item) => <MediaCard key={item.id} item={item} kind="movie" onPress={() => openMovie(item)} />)}
          </ScrollView>
        </View>
      ) : null}

      {series.length > 0 ? (
        <View style={styles.section}>
          {sectionTitle('مسلسلات تستحق المشاهدة', () => router.push('/series'))}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.mediaRow, { paddingHorizontal: horizontalPadding, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {series.slice(0, isTV ? 14 : 10).map((item) => <MediaCard key={item.id} item={item} kind="series" onPress={() => openSeries(item)} />)}
          </ScrollView>
        </View>
      ) : null}

      {loadingMore ? <View style={[styles.syncRow, { paddingHorizontal: horizontalPadding }]}><ActivityIndicator size="small" color={colors.primary} /><Text style={[styles.muted, { color: colors.mutedForeground }]}>جارٍ تحديث {loadingMore === 'channels' ? 'القنوات' : loadingMore === 'movies' ? 'الأفلام' : 'المسلسلات'}…</Text></View> : null}

      {!featured && !channels.length ? (
        <View style={[styles.emptyState, { marginHorizontal: horizontalPadding, backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="tv" size={28} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>مرحباً بك في JAZIRI IPTV</Text>
          <Text style={[styles.muted, { color: colors.mutedForeground }]}>سيظهر المحتوى هنا بعد تحميل المكتبة.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  muted: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  topBar: { minHeight: 54, alignItems: 'center', justifyContent: 'space-between' },
  topActions: { gap: 9 },
  roundAction: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  navStrip: { gap: 9, paddingTop: 16, paddingBottom: 18 },
  navItem: { minHeight: 42, paddingHorizontal: 15, borderRadius: 13, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  navText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  hero: { overflow: 'hidden', borderRadius: 23, backgroundColor: '#071522' },
  heroContent: { flex: 1, justifyContent: 'flex-end', padding: 22, gap: 10 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(3,13,27,0.72)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#36E0A0' },
  livePillText: { color: '#D9F4FF', fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1.1 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', lineHeight: 1.25 },
  heroSubtitle: { maxWidth: 470, color: 'rgba(255,255,255,0.78)', fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 19 },
  heroButtons: { gap: 9, marginTop: 5 },
  primaryButton: { minHeight: 43, paddingHorizontal: 16, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryButtonText: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  secondaryButton: { minHeight: 43, paddingHorizontal: 15, borderRadius: 12, borderWidth: 1, backgroundColor: 'rgba(5,13,25,0.45)', alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  section: { marginTop: 26, gap: 14 },
  sectionHeader: { paddingHorizontal: 18, alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  mediaRow: { gap: 15, paddingVertical: 5 },
  channelRow: { gap: 12, paddingVertical: 5 },
  continueCard: { minHeight: 82, borderWidth: 1, borderRadius: 15, padding: 9, alignItems: 'center', gap: 11 },
  continueThumb: { width: 62, height: 62, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  continueMeta: { flex: 1, gap: 5 },
  continueTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  continueSub: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  errorBar: { marginTop: 16, borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9 },
  errorText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11 },
  syncRow: { marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 9 },
  emptyState: { marginTop: 22, borderWidth: 1, borderRadius: 18, padding: 24, alignItems: 'center', gap: 10 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
});
