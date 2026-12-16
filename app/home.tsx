import React, { useEffect } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { ChannelCard } from '@/components/ChannelCard';
import { MediaCard } from '@/components/MediaCard';
import { SectionTitle } from '@/components/SectionTitle';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import { useRowFocus } from '@/utils/tv/FocusManager';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

const ARABIC_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// ننسّق تاريخ انتهاء الاشتراك يدويًا (بدل toLocaleDateString) لأن محرك Hermes
// على أندرويد غالبًا لا يشحن بيانات ICU الكاملة، فالتنسيق العربي عبر Intl قد
// يفشل بصمت أو يرجع بالإنجليزية على بعض الأجهزة.
function formatExpiryInfo(expiryDate: string): { label: string; daysLeft: number; expired: boolean } | null {
  const date = new Date(expiryDate);
  if (Number.isNaN(date.getTime())) return null;
  const label = `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((date.getTime() - Date.now()) / msPerDay);
  return { label, daysLeft, expired: daysLeft < 0 };
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { session, channels, movies, series, loading, lastError, refreshCatalog, loadAll, signOut, demoMode } = useApp();
  const { t } = useLanguage();
  const { continueWatching, favorites } = useLibrary();
  // اختصارات الريموت العامة: SEARCH يفتح البحث الشامل، MENU يفتح الإعدادات.
  useGlobalRemoteShortcuts();
  // كل قائمة أفقية تحتاج نسخة مستقلة من useRowFocus (فهارس منفصلة لكل قائمة).
  const continueRowFocus = useRowFocus();
  const favChannelsRowFocus = useRowFocus();
  const favMediaRowFocus = useRowFocus();
  const channelsRowFocus = useRowFocus();
  const moviesRowFocus = useRowFocus();
  const seriesRowFocus = useRowFocus();
  const expiryInfo = session?.expiryDate ? formatExpiryInfo(session.expiryDate) : null;

  useEffect(() => { if (!session) router.replace('/'); }, [session]);

  if (loading && !channels.length && !movies.length && !series.length) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} size="large" /><Text style={[styles.loadingText, { color: colors.mutedForeground }]}>{t('home_preparing')}</Text></View>;

  const favoriteChannels = channels.filter((item) => favorites.some((fav) => fav.kind === 'channel' && fav.id === item.id));
  const favoriteMovies = movies.filter((item) => favorites.some((fav) => fav.kind === 'movie' && fav.id === item.id));
  const favoriteSeries = series.filter((item) => favorites.some((fav) => fav.kind === 'series' && fav.id === item.id));
  const favoriteMedia = [...favoriteMovies, ...favoriteSeries];

  const resumeItem = (item: (typeof continueWatching)[number]) => {
    router.push({
      pathname: '/player',
      params: {
        title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title,
        url: item.videoUrl,
        kind: item.kind === 'episode' ? 'episode' : 'movie',
        resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))),
        continueKey: item.key,
      },
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false} refreshControl={undefined}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <BrandMark />
          <View style={styles.headerActions}>
            <Pressable accessibilityLabel="بحث" onPress={() => router.push('/search')} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card }, pressed && styles.pressed]}><Feather name="search" size={18} color={colors.foreground} /></Pressable>
            <Pressable accessibilityLabel={t('home_match_day')} focusable onPress={() => router.push('/match-day')} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card }, pressed && styles.pressed]}><Feather name="calendar" size={18} color={colors.primary} /></Pressable>
            <Pressable accessibilityLabel={t('settings')} onPress={() => router.push('/settings')} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card }, pressed && styles.pressed]}><Feather name="settings" size={18} color={colors.foreground} /></Pressable>
            <Pressable accessibilityLabel={t('sign_out')} onPress={signOut} style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card }, pressed && styles.pressed]}><Feather name="log-out" size={18} color={colors.mutedForeground} /></Pressable>
          </View>
        </View>
        <View style={styles.greeting}>
          <Text style={[styles.date, { color: colors.primary }]}>{t('home_tagline')}</Text>
          <Text style={[styles.heading, { color: colors.foreground }]}>{t('home_welcome')}</Text>
        </View>
        <View style={styles.heroWrap}>
          <Image source={require('../assets/images/hero.jpg')} style={styles.heroImage} contentFit="cover" />
          <LinearGradient colors={['transparent', 'rgba(8,11,22,0.9)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroCopy}>
            <View style={[styles.badge, { backgroundColor: colors.accent }]}><View style={styles.badgeDot} /><Text style={styles.badgeText}>{t('home_featured')}</Text></View>
            <Text style={[styles.heroTitle, { color: colors.foreground }]}>{t('home_hero_title')}</Text>
            <Pressable onPress={() => movies[0] && router.push({ pathname: '/movie/[id]', params: { id: movies[0].id } })} style={({ pressed }) => [styles.heroButton, { backgroundColor: colors.primary }, pressed && styles.pressed]}><Feather name="play" size={15} color={colors.primaryForeground} fill={colors.primaryForeground} /><Text style={[styles.heroButtonText, { color: colors.primaryForeground }]}>{t('home_start_watching')}</Text></Pressable>
          </View>
        </View>
        {demoMode ? <View style={[styles.notice, { backgroundColor: colors.muted, borderColor: colors.border }]}><Feather name="cloud-off" size={15} color={colors.primary} /><Text style={[styles.noticeText, { color: colors.mutedForeground }]}>{t('home_demo_notice')}</Text></View> : null}
        {lastError ? <Pressable onPress={refreshCatalog} style={[styles.errorBox, { backgroundColor: colors.muted, borderColor: colors.destructive }]}><Feather name="refresh-cw" size={15} color={colors.destructive} /><Text style={[styles.noticeText, { color: colors.destructive }]}>{lastError} {t('home_retry_hint')}</Text></Pressable> : null}

        {continueWatching.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="متابعة المشاهدة" count={`${continueWatching.length}`} />
            <FlatList
              data={continueWatching}
              horizontal
              inverted
              keyExtractor={(item) => item.key}
              contentContainerStyle={styles.mediaList}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item, index }) => {
                const progressRatio = item.durationSeconds ? Math.min(1, item.positionSeconds / item.durationSeconds) : 0;
                return (
                  <Pressable ref={continueRowFocus.setRef(index)} {...continueRowFocus.focusProps(index)} onPress={() => resumeItem(item)} style={styles.continueItem} focusable>
                    <View style={[styles.continuePoster, { backgroundColor: colors.card }]}>
                      {item.posterUrl ? <Image source={{ uri: item.posterUrl }} style={styles.continueImage} contentFit="cover" /> : <Feather name="film" size={22} color={colors.mutedForeground} />}
                      <View style={styles.continueProgressTrack}>
                        <View style={[styles.continueProgressFill, { width: `${progressRatio * 100}%`, backgroundColor: colors.primary }]} />
                      </View>
                    </View>
                    <Text numberOfLines={1} style={[styles.continueTitle, { color: colors.foreground }]}>{item.title}</Text>
                  </Pressable>
                );
              }}
            />
          </View>
        ) : null}

        {favoriteChannels.length > 0 || favoriteMedia.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="المفضلة" count={`${favoriteChannels.length + favoriteMedia.length}`} />
            {favoriteChannels.length > 0 ? (
              <FlatList data={favoriteChannels} horizontal inverted keyExtractor={(item) => item.id} contentContainerStyle={styles.channelList} showsHorizontalScrollIndicator={false} renderItem={({ item, index }) => <View style={styles.channelItem}><ChannelCard channel={item} onPress={() => router.push({ pathname: '/player', params: { title: item.name, url: item.streamUrl, kind: 'live', channelId: item.id } })} focusRef={favChannelsRowFocus.setRef(index)} focusProps={favChannelsRowFocus.focusProps(index)} /></View>} />
            ) : null}
            {favoriteMedia.length > 0 ? (
              <FlatList data={favoriteMedia} horizontal inverted keyExtractor={(item) => item.id} contentContainerStyle={styles.mediaList} showsHorizontalScrollIndicator={false} renderItem={({ item, index }) => <View style={styles.mediaItem}><MediaCard item={item} onPress={() => router.push({ pathname: 'seasons' in item ? '/series/[id]' : '/movie/[id]', params: { id: item.id } })} focusRef={favMediaRowFocus.setRef(index)} focusProps={favMediaRowFocus.focusProps(index)} /></View>} />
            ) : null}
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionTitle title={t('home_live_channels')} count={`${channels.length} ${t('channel_unit')}`} onPress={() => { void loadAll('channels'); router.push('/channels'); }} />
          <FlatList data={channels.slice(0, 4)} horizontal inverted keyExtractor={(item) => item.id} contentContainerStyle={styles.channelList} showsHorizontalScrollIndicator={false} renderItem={({ item, index }) => <View style={styles.channelItem}><ChannelCard channel={item} onPress={() => router.push({ pathname: '/player', params: { title: item.name, url: item.streamUrl, kind: 'live', channelId: item.id } })} focusRef={channelsRowFocus.setRef(index)} focusProps={channelsRowFocus.focusProps(index)} /></View>} scrollEnabled={channels.length > 0} />
        </View>
        <View style={styles.section}>
          <SectionTitle title={t('home_featured_movies')} count={`${movies.length} ${t('movie_unit')}`} onPress={() => { void loadAll('movies'); router.push('/movies'); }} />
          <FlatList data={movies.slice(0, 6)} horizontal inverted keyExtractor={(item) => item.id} contentContainerStyle={styles.mediaList} showsHorizontalScrollIndicator={false} renderItem={({ item, index }) => <View style={styles.mediaItem}><MediaCard item={item} onPress={() => router.push({ pathname: '/movie/[id]', params: { id: item.id } })} focusRef={moviesRowFocus.setRef(index)} focusProps={moviesRowFocus.focusProps(index)} /></View>} scrollEnabled={movies.length > 0} />
        </View>
        <View style={styles.section}>
          <SectionTitle title={t('home_series_worth')} count={`${series.length} ${t('series_unit')}`} onPress={() => { void loadAll('series'); router.push('/series'); }} />
          <FlatList data={series.slice(0, 6)} horizontal inverted keyExtractor={(item) => item.id} contentContainerStyle={styles.mediaList} showsHorizontalScrollIndicator={false} renderItem={({ item, index }) => <View style={styles.mediaItem}><MediaCard item={item} onPress={() => router.push({ pathname: '/series/[id]', params: { id: item.id } })} focusRef={seriesRowFocus.setRef(index)} focusProps={seriesRowFocus.focusProps(index)} /></View>} scrollEnabled={series.length > 0} />
        </View>

        {expiryInfo ? (
          <View style={[styles.expiryFooter, { backgroundColor: colors.card, borderColor: expiryInfo.expired ? colors.destructive : colors.border }]}>
            <Feather name="calendar" size={14} color={expiryInfo.expired ? colors.destructive : colors.mutedForeground} />
            <Text style={[styles.expiryText, { color: expiryInfo.expired ? colors.destructive : colors.mutedForeground }]}>
              {expiryInfo.expired
                ? `انتهى اشتراكك بتاريخ ${expiryInfo.label}`
                : `ينتهي اشتراكك في ${expiryInfo.label} (متبقٍ ${expiryInfo.daysLeft} ${expiryInfo.daysLeft === 1 ? 'يوم' : 'أيام'})`}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  header: { paddingHorizontal: 20, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconButton: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  greeting: { paddingHorizontal: 20, alignItems: 'flex-end', gap: 5, marginBottom: 17 },
  date: { fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 0.8 },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 28, textAlign: 'right' },
  heroWrap: { marginHorizontal: 20, height: 214, borderRadius: 24, overflow: 'hidden' },
  heroImage: { ...StyleSheet.absoluteFillObject },
  heroCopy: { position: 'absolute', left: 18, right: 18, bottom: 17, alignItems: 'flex-end', gap: 10 },
  badge: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5, flexDirection: 'row-reverse', alignItems: 'center', gap: 5 },
  badgeDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
  badgeText: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 9 },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 25, lineHeight: 31, textAlign: 'right' },
  heroButton: { flexDirection: 'row-reverse', alignItems: 'center', borderRadius: 12, gap: 6, paddingVertical: 9, paddingHorizontal: 12 },
  heroButtonText: { fontFamily: 'Inter_700Bold', fontSize: 11 },
  notice: { marginHorizontal: 20, marginTop: 14, borderRadius: 13, borderWidth: 1, padding: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  errorBox: { marginHorizontal: 20, marginTop: 14, borderRadius: 13, borderWidth: 1, padding: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  noticeText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  section: { marginTop: 25 },
  channelList: { paddingHorizontal: 20, gap: 10 },
  channelItem: { width: 250 },
  mediaList: { paddingHorizontal: 20, gap: 13 },
  mediaItem: { width: 126 },
  continueItem: { width: 150, gap: 6 },
  continuePoster: { width: 150, height: 84, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  continueImage: { ...StyleSheet.absoluteFillObject },
  continueProgressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.4)' },
  continueProgressFill: { height: 4 },
  continueTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 12, textAlign: 'right' },
  expiryFooter: { marginHorizontal: 20, marginTop: 25, borderRadius: 13, borderWidth: 1, padding: 12, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  expiryText: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 11, textAlign: 'right' },
  pressed: { opacity: 0.7 },
});
