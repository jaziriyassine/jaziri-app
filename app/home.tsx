import React, { useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { AppSidebar } from '@/components/AppSidebar';
import { BrandMark } from '@/components/BrandMark';
import { MediaCard } from '@/components/MediaCard';
import { SectionTitle } from '@/components/SectionTitle';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';
import type { Channel, Movie, Series } from '@/data/catalog';

function remoteImage(uri?: string) {
  return uri && /^https?:\/\//i.test(uri) ? { uri } : undefined;
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTV = Platform.isTV || width >= 900;
  const { t, language } = useLanguage();
  const rtl = language === 'ar';
  const { session, booting, channels, movies, series, loading, lastError, refreshCatalog } = useApp();
  const { continueWatching } = useLibrary();

  useGlobalRemoteShortcuts();

  useEffect(() => {
    if (!booting && !session) router.replace('/');
  }, [booting, session]);

  const featured = useMemo(() => movies[0] ?? series[0], [movies, series]);
  const featuredIsSeries = !!featured && 'seasons' in featured;
  const gutter = isTV ? 42 : 18;
  const contentLeft = isTV ? 196 : 0;

  const openChannel = (item: Channel) => router.push({
    pathname: '/player',
    params: { title: item.name, url: item.streamUrl, kind: 'live', channelId: item.id },
  });

  const openMovie = (item: Movie) => router.push({ pathname: '/movie/[id]', params: { id: item.id } });
  const openSeries = (item: Series) => router.push({ pathname: '/series/[id]', params: { id: item.id } });
  const openContinue = (item: (typeof continueWatching)[number]) => router.push({
    pathname: '/player',
    params: {
      title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title,
      url: item.videoUrl,
      kind: item.kind === 'episode' ? 'episode' : 'movie',
      resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))),
      continueKey: item.key,
    },
  });

  if (booting) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <BrandMark large />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.mutedForeground }}>{t('home_preparing')}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppSidebar active="home" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + (isTV ? 24 : 12),
          paddingBottom: insets.bottom + 36,
          paddingHorizontal: gutter,
          paddingLeft: gutter + contentLeft,
          gap: isTV ? 30 : 24,
        }}
      >
        <View style={[styles.header, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={styles.brandBlock}>
            <BrandMark />
            <Text style={[styles.tagline, { color: colors.mutedForeground, textAlign: rtl ? 'right' : 'left' }]}>{t('home_tagline')}</Text>
          </View>
          <View style={[styles.headerActions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Pressable focusable accessibilityRole="button" accessibilityLabel={t('nav_search')} onPress={() => router.push('/search')} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }, pressed && styles.pressed]}>
              <Feather name="search" size={19} color={colors.foreground} />
            </Pressable>
            <Pressable focusable accessibilityRole="button" accessibilityLabel={t('nav_settings')} onPress={() => router.push('/settings')} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }, pressed && styles.pressed]}>
              <Feather name="settings" size={19} color={colors.foreground} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.hero, { minHeight: isTV ? 310 : 238, borderColor: colors.border }]}>
          {featured?.posterUrl && remoteImage(featured.posterUrl) ? (
            <Image source={remoteImage(featured.posterUrl)} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          ) : null}
          <LinearGradient
            colors={['rgba(5,10,20,0.20)', 'rgba(5,10,20,0.76)', 'rgba(5,10,20,0.96)']}
            locations={[0, 0.48, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.heroContent, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
            <View style={styles.featuredBadge}>
              <Feather name="zap" size={12} color="#08121E" />
              <Text style={styles.featuredBadgeText}>{t('home_featured')}</Text>
            </View>
            <Text style={[styles.heroEyebrow, { textAlign: rtl ? 'right' : 'left' }]}>{t('home_welcome')}</Text>
            <Text numberOfLines={2} style={[styles.heroTitle, { textAlign: rtl ? 'right' : 'left', fontSize: isTV ? 34 : 26 }]}>
              {featured?.title ?? t('home_hero_title')}
            </Text>
            <Text numberOfLines={2} style={[styles.heroDescription, { textAlign: rtl ? 'right' : 'left' }]}>
              {featured?.description || t('home_tagline')}
            </Text>
            <View style={[styles.heroActions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Pressable
                focusable
                accessibilityRole="button"
                onPress={() => {
                  if (!featured) router.push('/movies');
                  else if (featuredIsSeries) openSeries(featured as Series);
                  else openMovie(featured as Movie);
                }}
                style={({ pressed }) => [styles.primaryAction, { backgroundColor: colors.primary }, pressed && styles.pressed]}
              >
                <Feather name="play" size={17} color={colors.primaryForeground} />
                <Text style={[styles.primaryActionText, { color: colors.primaryForeground }]}>{t('home_start_watching')}</Text>
              </Pressable>
              <Pressable focusable accessibilityRole="button" onPress={() => router.push(featuredIsSeries ? '/series' : '/movies')} style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}>
                <Text style={styles.secondaryActionText}>{featuredIsSeries ? t('nav_series') : t('nav_movies')}</Text>
                <Feather name={rtl ? 'arrow-left' : 'arrow-right'} size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>

        {lastError ? (
          <Pressable focusable onPress={() => void refreshCatalog()} style={[styles.errorNotice, { borderColor: colors.destructive, backgroundColor: colors.card }]}>
            <Feather name="alert-circle" size={17} color={colors.destructive} />
            <Text numberOfLines={2} style={[styles.errorText, { color: colors.foreground }]}>{lastError} · {t('home_retry_hint')}</Text>
            <Feather name="refresh-cw" size={16} color={colors.primary} />
          </Pressable>
        ) : null}

        {continueWatching.length > 0 ? (
          <View>
            <SectionTitle title={t('home_continue')} count={String(continueWatching.length)} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.continueRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {continueWatching.slice(0, isTV ? 8 : 6).map((item) => (
                <Pressable key={item.key} focusable onPress={() => openContinue(item)} style={({ focused, pressed }) => [styles.continueCard, { width: isTV ? 230 : 190, backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border }, focused && styles.focused, pressed && styles.pressed]}>
                  <View style={[styles.continueIcon, { backgroundColor: colors.muted }]}><Feather name="play-circle" size={25} color={colors.primary} /></View>
                  <View style={styles.continueCopy}>
                    <Text numberOfLines={1} style={[styles.continueTitle, { color: colors.foreground }]}>{item.title}</Text>
                    <Text numberOfLines={1} style={[styles.continueSubtitle, { color: colors.mutedForeground }]}>{item.seriesTitle ?? item.kind}</Text>
                    <View style={[styles.progressTrack, { backgroundColor: colors.muted }]}><View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${Math.max(4, Math.min(100, item.durationSeconds && item.durationSeconds > 0 ? item.positionSeconds / item.durationSeconds * 100 : 8))}%` }]} /></View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View>
          <SectionTitle title={t('home_live_channels')} count={channels.length ? String(channels.length) : undefined} onPress={() => router.push('/channels')} />
          {channels.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.channelRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {channels.slice(0, isTV ? 12 : 8).map((channel) => (
                <Pressable key={channel.id} focusable onPress={() => openChannel(channel)} style={({ focused, pressed }) => [styles.channelCard, { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border }, focused && styles.focused, pressed && styles.pressed]}>
                  <View style={[styles.channelLogo, { backgroundColor: colors.muted }]}>
                    {remoteImage(channel.logoUrl) ? <Image source={remoteImage(channel.logoUrl)} style={styles.channelImage} contentFit="contain" /> : <Feather name="tv" size={24} color={colors.primary} />}
                  </View>
                  <View style={styles.liveDot} />
                  <Text numberOfLines={2} style={[styles.channelName, { color: colors.foreground }]}>{channel.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>{loading ? t('channels_loading') : t('channels_empty')}</Text>}
        </View>

        {movies.length > 0 ? (
          <View>
            <SectionTitle title={t('home_featured_movies')} count={String(movies.length)} onPress={() => router.push('/movies')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.mediaRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {movies.slice(0, isTV ? 12 : 8).map((movie) => <MediaCard key={movie.id} item={movie} kind="movie" onPress={() => openMovie(movie)} posterSize={isTV ? 'large' : 'medium'} />)}
            </ScrollView>
          </View>
        ) : null}

        {series.length > 0 ? (
          <View>
            <SectionTitle title={t('home_series_worth')} count={String(series.length)} onPress={() => router.push('/series')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.mediaRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {series.slice(0, isTV ? 12 : 8).map((item) => <MediaCard key={item.id} item={item} kind="series" onPress={() => openSeries(item)} posterSize={isTV ? 'large' : 'medium'} />)}
            </ScrollView>
          </View>
        ) : null}

        <Pressable focusable onPress={() => router.push('/match-day')} style={({ focused, pressed }) => [styles.matchBanner, { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border }, focused && styles.focused, pressed && styles.pressed, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={[styles.matchIcon, { backgroundColor: colors.muted }]}><Feather name="calendar" size={22} color={colors.primary} /></View>
          <View style={styles.matchCopy}>
            <Text style={[styles.matchTitle, { color: colors.foreground }]}>{t('home_match_day')}</Text>
            <Text style={[styles.matchHint, { color: colors.mutedForeground }]}>{t('match_details')}</Text>
          </View>
          <Feather name={rtl ? 'chevron-left' : 'chevron-right'} size={20} color={colors.primary} />
        </Pressable>

        <View style={[styles.footer, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>JAZIRI IPTV</Text>
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>{t('home_tagline')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  header: { alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  brandBlock: { gap: 5 },
  tagline: { fontFamily: 'Inter_400Regular', fontSize: 11, marginLeft: 4 },
  headerActions: { gap: 9 },
  iconButton: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { overflow: 'hidden', borderRadius: 24, borderWidth: 1, backgroundColor: '#101D2B', justifyContent: 'flex-end' },
  heroContent: { padding: 22, gap: 10 },
  featuredBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#55E5F4', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  featuredBadgeText: { color: '#08121E', fontFamily: 'Inter_700Bold', fontSize: 10 },
  heroEyebrow: { color: '#B8C8D8', fontFamily: 'Inter_500Medium', fontSize: 12 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', maxWidth: 620 },
  heroDescription: { color: '#D1DBE6', fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 19, maxWidth: 560 },
  heroActions: { alignItems: 'center', gap: 10, marginTop: 6 },
  primaryAction: { minHeight: 42, paddingHorizontal: 16, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryActionText: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  secondaryAction: { minHeight: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.13)', flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryActionText: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  errorNotice: { borderWidth: 1, borderRadius: 13, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11 },
  continueRow: { gap: 10, paddingVertical: 2 },
  continueCard: { minHeight: 76, borderRadius: 14, borderWidth: 1, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  continueIcon: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  continueCopy: { flex: 1, gap: 4 },
  continueTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  continueSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 9 },
  progressTrack: { height: 3, borderRadius: 4, overflow: 'hidden', marginTop: 3 },
  progressFill: { height: 3, borderRadius: 4 },
  channelRow: { gap: 10, paddingVertical: 2 },
  channelCard: { width: 108, minHeight: 112, borderWidth: 1, borderRadius: 15, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 8 },
  channelLogo: { width: 56, height: 56, borderRadius: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  channelImage: { width: 46, height: 46 },
  liveDot: { position: 'absolute', top: 9, right: 9, width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444' },
  channelName: { fontFamily: 'Inter_600SemiBold', fontSize: 10, textAlign: 'center' },
  mediaRow: { gap: 14, paddingHorizontal: 2, paddingBottom: 4 },
  emptyText: { fontFamily: 'Inter_400Regular', fontSize: 12, paddingVertical: 8 },
  matchBanner: { minHeight: 72, borderRadius: 16, borderWidth: 1, padding: 13, alignItems: 'center', gap: 12 },
  matchIcon: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  matchCopy: { flex: 1, gap: 3 },
  matchTitle: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  matchHint: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  footer: { borderTopWidth: 1, paddingTop: 16, justifyContent: 'space-between', gap: 10 },
  footerText: { fontFamily: 'Inter_500Medium', fontSize: 9 },
  focused: { borderWidth: 2, transform: [{ scale: 1.025 }] },
  pressed: { opacity: 0.78 },
});
