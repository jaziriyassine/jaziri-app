import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Constants from 'expo-constants';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppSidebar } from '@/components/AppSidebar';
import { BrandMark } from '@/components/BrandMark';
import { FocusPressable } from '@/components/FocusPressable';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { readItem } from '@/data/firebase';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type Icon = React.ComponentProps<typeof Feather>['name'];
type CategoryKey = 'tv' | 'calendar' | 'film' | 'layers' | 'star';
type Panel = 'favorites' | 'history' | null;

const ART: Record<CategoryKey, { bg: number; card: number; titleAr: string; titleEn: string; subtitleAr: string; subtitleEn: string; route: string }> = {
  tv: { bg: require('@/assets/images/home/live.jpg'), card: require('@/assets/images/home/live-card.jpg'), titleAr: 'القنوات التونسية', titleEn: 'Tunisian Channels', subtitleAr: 'اكتشف قنواتك المفضلة وشاهد البث المباشر', subtitleEn: 'Discover your favorite channels and watch live TV', route: '/channels' },
  calendar: { bg: require('@/assets/images/home/match.jpg'), card: require('@/assets/images/home/match-card.jpg'), titleAr: 'الرياضة والمباريات', titleEn: 'Sports & Matches', subtitleAr: 'تابع أهم الأحداث الرياضية', subtitleEn: 'Follow the biggest sporting moments', route: '/match-day' },
  film: { bg: require('@/assets/images/home/movies.jpg'), card: require('@/assets/images/home/movies-card.jpg'), titleAr: 'أفلام مختارة', titleEn: 'Movies', subtitleAr: 'عالم من الأفلام بانتظارك', subtitleEn: 'A world of movies is waiting for you', route: '/movies' },
  layers: { bg: require('@/assets/images/home/series.jpg'), card: require('@/assets/images/home/series-card.jpg'), titleAr: 'مسلسلات تستحق المتابعة', titleEn: 'Series to Discover', subtitleAr: 'اكتشف مسلسلاتك وحلقاتك المفضلة', subtitleEn: 'Discover your next favorite series', route: '/series' },
  star: { bg: require('@/assets/images/home/favorites.jpg'), card: require('@/assets/images/home/favorites-card.jpg'), titleAr: 'مكتبتك المفضلة', titleEn: 'Your Favorites', subtitleAr: 'كل ما تحبه في مكان واحد', subtitleEn: 'Everything you love in one place', route: '/home' },
};

const CATEGORIES: { key: CategoryKey; icon: Icon; en: string; ar: string }[] = [
  { key: 'tv', icon: 'tv', en: 'Tunisia', ar: 'تونس' },
  { key: 'calendar', icon: 'activity', en: 'Sports', ar: 'رياضة' },
  { key: 'film', icon: 'film', en: 'Movies', ar: 'أفلام' },
  { key: 'layers', icon: 'monitor', en: 'Series', ar: 'مسلسلات' },
  { key: 'star', icon: 'star', en: 'Favorites', ar: 'المفضلة' },
];

function HomeButton({ label, icon, onPress, selected = false, compact = false }: { label: string; icon: Icon; onPress: () => void; selected?: boolean; compact?: boolean }) {
  return (
    <FocusPressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.categoryButton, compact && styles.compactButton, selected && styles.categorySelected]}
    >
      <Feather name={icon} size={compact ? 16 : 19} color={selected ? '#FFFFFF' : '#C5D8F2'} />
      <Text numberOfLines={1} style={[styles.categoryText, selected && styles.categoryTextSelected]}>{label}</Text>
    </FocusPressable>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ panel?: string }>();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const row = ar ? 'row-reverse' : 'row';
  const { session, booting, channels, movies, series, loading, loadingMore, lastError, refreshCatalog } = useApp();
  const { continueWatching, favorites } = useLibrary();
  const [panel, setPanel] = useState<Panel>(params.panel === 'favorites' ? 'favorites' : null);
  const [active, setActive] = useState<CategoryKey>('tv');
  const [now, setNow] = useState(() => new Date());
  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);
  const tvLayout = Platform.isTV || width >= 900;
  const scale = Math.min(1.2, Math.max(0.72, Math.min(width / 1100, height / 650)));

  useGlobalRemoteShortcuts();

  useEffect(() => {
    if (params.panel === 'favorites') setPanel('favorites');
  }, [params.panel]);

  useEffect(() => {
    if (!session) return;
    const num = (v: string) => v.split('.').reduce((a, p) => a * 1000 + (Number(p) || 0), 0);
    void readItem<{ version?: string; url?: string }>('app_update')
      .then((data) => {
        const { version, url } = data ?? {};
        if (version && url?.startsWith('https://') && num(version) > num(Constants.expoConfig?.version ?? '0')) setUpdate({ version, url });
      })
      .catch(() => undefined);
  }, [session]);

  useEffect(() => {
    if (!booting && !session) router.replace('/');
  }, [booting, session]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const L = (arabic: string, english: string) => ar ? arabic : english;
  const locale = ar ? 'ar-TN' : language === 'fr' ? 'fr-FR' : 'en-US';
  const hero = ART[active];
  const expiry = session?.expiryDate ? new Date(session.expiryDate) : null;
  const days = expiry ? Math.max(0, Math.ceil((expiry.getTime() - now.getTime()) / 86400000)) : null;

  const openFavorite = (item: (typeof favorites)[number]) => {
    if (item.kind === 'movie') return router.push({ pathname: '/movie/[id]', params: { id: item.id } });
    if (item.kind === 'series') return router.push({ pathname: '/series/[id]', params: { id: item.id } });
    const channel = channels.find((c) => c.id === item.id);
    if (!channel) return router.push('/channels');
    router.push({ pathname: '/player', params: { title: channel.name, url: channel.streamUrl, kind: 'live', channelId: channel.id } });
  };

  const entries = panel === 'favorites'
    ? favorites.map((item) => ({ key: `${item.kind}:${item.id}`, title: item.title, go: () => openFavorite(item) }))
    : continueWatching.slice(0, 20).map((item) => ({
        key: item.key,
        title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title,
        go: () => router.push({ pathname: '/player', params: { title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title, url: item.videoUrl, kind: item.kind === 'episode' ? 'episode' : 'movie', resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))), continueKey: item.key } }),
      }));

  if (booting || (loading && !channels.length && !movies.length && !series.length)) {
    return <View style={styles.loading}><BrandMark large /><ActivityIndicator size="large" color="#168BFF" /></View>;
  }

  return (
    <View style={styles.root}>
      <Image source={hero.bg} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
      <View pointerEvents="none" style={styles.scrim} />
      <AppSidebar active={panel === 'favorites' ? 'favorites' : 'home'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: (tvLayout ? 92 : 16) + insets.top, paddingBottom: (tvLayout ? 28 : 94) + insets.bottom, paddingHorizontal: Math.max(18, width * 0.045) }]}
      >
        <View style={[styles.header, { flexDirection: row }]}>
          <View style={{ gap: 4 }}>
            <BrandMark large />
            <Text style={styles.tagline}>{L('عالمك التلفزيوني في مكان واحد', 'Your world of TV, in one place')}</Text>
          </View>
          <View style={[styles.headerActions, { flexDirection: row }]}>
            <View style={styles.statusPill}><View style={styles.statusDot} /><Text style={styles.statusText}>{L('متصل', 'READY')}</Text></View>
            <HomeButton compact label={L('البحث', 'Search')} icon="search" onPress={() => router.push('/search')} />
            <HomeButton compact label={L('الإعدادات', 'Settings')} icon="settings" onPress={() => router.push('/settings')} />
            <HomeButton compact label={L('خروج', 'Exit')} icon="power" onPress={() => BackHandler.exitApp()} />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.categoryRail, { flexDirection: row }]}>
          {CATEGORIES.map((category) => (
            <HomeButton key={category.key} label={L(category.ar, category.en)} icon={category.icon} selected={active === category.key} onPress={() => setActive(category.key)} />
          ))}
        </ScrollView>

        <View style={[styles.hero, { minHeight: Math.min(350, Math.max(235, height * 0.43)) }]}>
          <Image source={hero.bg} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          <View style={styles.heroShade} />
          <View style={[styles.heroCopy, { alignItems: ar ? 'flex-end' : 'flex-start' }]}>
            <Text style={styles.eyebrow}>JAZIRI IPTV  /  {active.toUpperCase()}</Text>
            <Text style={[styles.heroTitle, { textAlign: ar ? 'right' : 'left', fontSize: 34 * scale }]}>{L(hero.titleAr, hero.titleEn)}</Text>
            <Text style={[styles.heroSubtitle, { textAlign: ar ? 'right' : 'left' }]}>{L(hero.subtitleAr, hero.subtitleEn)}</Text>
            <FocusPressable focusable hasTVPreferredFocus onPress={() => active === 'star' ? setPanel('favorites') : router.push(hero.route as never)} style={styles.primaryAction}>
              <Feather name="play" size={17} color="#FFFFFF" />
              <Text style={styles.primaryActionText}>{L('ابدأ المشاهدة', 'Watch now')}</Text>
            </FocusPressable>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.stat}><Feather name="tv" color="#70B9FF" size={17} /><Text style={styles.statText}>{channels.length} {L('قناة', 'channels')}</Text></View>
            <View style={styles.stat}><Feather name="film" color="#70B9FF" size={17} /><Text style={styles.statText}>{movies.length} {L('فيلم', 'movies')}</Text></View>
            <View style={styles.stat}><Feather name="layers" color="#70B9FF" size={17} /><Text style={styles.statText}>{series.length} {L('مسلسل', 'series')}</Text></View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{L('استكشف JAZIRI', 'Explore JAZIRI')}</Text>
          <Text style={styles.sectionHint}>{L('اختر ما تريد مشاهدته', 'Choose what you want to watch')}</Text>
        </View>
        <View style={[styles.cards, { flexDirection: row }]}>
          {CATEGORIES.filter((item) => item.key !== 'star').map((item) => (
            <FocusPressable key={item.key} focusable onFocus={() => setActive(item.key)} onPress={() => router.push(ART[item.key].route as never)} style={styles.featureCard}>
              <Image source={ART[item.key].card} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
              <View style={styles.cardShade} />
              <View style={styles.cardCaption}><Feather name={item.icon} color="#FFFFFF" size={18} /><Text numberOfLines={1} style={styles.cardTitle}>{L(item.ar, item.en)}</Text></View>
            </FocusPressable>
          ))}
        </View>

        {continueWatching.length > 0 ? (
          <View style={styles.lowerSection}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{L('متابعة المشاهدة', 'Continue Watching')}</Text><HomeButton compact label={L('عرض الكل', 'View all')} icon="arrow-right" onPress={() => setPanel('history')} /></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.entryRail}>
              {continueWatching.slice(0, 12).map((item) => (
                <FocusPressable key={item.key} focusable onPress={() => router.push({ pathname: '/player', params: { title: item.title, url: item.videoUrl, kind: item.kind === 'episode' ? 'episode' : 'movie', resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))), continueKey: item.key } })} style={styles.resumeCard}>
                  <Feather name="play-circle" size={24} color="#70B9FF" /><Text numberOfLines={2} style={styles.resumeTitle}>{item.title}</Text>
                </FocusPressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {panel ? (
          <View style={styles.panel}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{panel === 'favorites' ? L('المفضلة', 'Favorites') : L('سجل المشاهدة', 'Watch history')}</Text><HomeButton compact label={L('إغلاق', 'Close')} icon="x" onPress={() => setPanel(null)} /></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.entryRail}>
              {entries.length ? entries.map((entry) => <FocusPressable key={entry.key} focusable onPress={entry.go} style={styles.resumeCard}><Text numberOfLines={2} style={styles.resumeTitle}>{entry.title}</Text></FocusPressable>) : <Text style={styles.emptyText}>{panel === 'favorites' ? L('لا توجد عناصر في المفضلة بعد.', 'No favorites yet.') : L('لا يوجد سجل مشاهدة بعد.', 'No watch history yet.')}</Text>}
            </ScrollView>
          </View>
        ) : null}

        {update ? <FocusPressable focusable onPress={() => void Linking.openURL(update.url)} style={styles.notice}><Feather name="download-cloud" color="#FFFFFF" size={17} /><Text style={styles.noticeText}>{L('يتوفر تحديث جديد', 'Update available')} {update.version}</Text></FocusPressable> : null}
        {lastError ? <FocusPressable focusable onPress={() => void refreshCatalog()} style={styles.notice}><Feather name="refresh-cw" color="#FFFFFF" size={17} /><Text style={styles.noticeText}>{lastError} — {L('اضغط لإعادة المحاولة', 'Press to retry')}</Text></FocusPressable> : null}

        <View style={[styles.footer, { flexDirection: row }]}>
          <Text style={styles.footerText}>{now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text style={styles.footerText}>{L('الاشتراك', 'Subscription')}: <Text style={styles.activeText}>{L('مفعل', 'Active')}</Text></Text>
          {expiry && Number.isFinite(days) ? <Text style={styles.footerText}>{L('ينتهي', 'Expires')}: {expiry.toLocaleDateString(locale)} ({days} {L('يوم', 'days')})</Text> : null}
          {loadingMore ? <ActivityIndicator size="small" color="#168BFF" /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050B1B' },
  content: { flexGrow: 1, gap: 20 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#050B1B' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(3,9,25,0.76)' },
  header: { minHeight: 56, alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  tagline: { color: '#9BB7DB', fontFamily: 'Inter_500Medium', fontSize: 10, letterSpacing: 0.4 },
  headerActions: { alignItems: 'center', gap: 7 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(10,49,91,0.75)', borderWidth: 1, borderColor: '#1C5A96' },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2DD68A' },
  statusText: { color: '#CDE5FF', fontFamily: 'Inter_700Bold', fontSize: 9 },
  categoryRail: { alignItems: 'center', gap: 9, paddingVertical: 3 },
  categoryButton: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 17, borderRadius: 15, borderWidth: 1, borderColor: '#28517E', backgroundColor: 'rgba(8,28,60,0.88)' },
  compactButton: { minHeight: 38, paddingHorizontal: 10, borderRadius: 12 },
  categorySelected: { backgroundColor: '#087BE6', borderColor: '#63B7FF' },
  categoryText: { color: '#C5D8F2', fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  categoryTextSelected: { color: '#FFFFFF' },
  hero: { borderRadius: 23, overflow: 'hidden', borderWidth: 1, borderColor: '#2866A5', justifyContent: 'flex-end', backgroundColor: '#0B1B3A' },
  heroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,10,28,0.42)' },
  heroCopy: { paddingHorizontal: 28, paddingTop: 25, paddingBottom: 55, maxWidth: 650, gap: 10 },
  eyebrow: { color: '#68B7FF', fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 2 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', lineHeight: 44 },
  heroSubtitle: { color: '#D1E3F8', fontFamily: 'Inter_500Medium', fontSize: 14, maxWidth: 480 },
  primaryAction: { minHeight: 44, paddingHorizontal: 19, borderRadius: 14, backgroundColor: '#087FEF', alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6 },
  primaryActionText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 13 },
  heroStats: { position: 'absolute', right: 16, bottom: 14, flexDirection: 'row', gap: 8 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(3,16,40,0.76)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  statText: { color: '#EAF4FF', fontFamily: 'Inter_600SemiBold', fontSize: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 19 },
  sectionHint: { color: '#91AACA', fontFamily: 'Inter_400Regular', fontSize: 11 },
  cards: { gap: 13 },
  featureCard: { flex: 1, minWidth: 120, height: 142, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: '#24578B', justifyContent: 'flex-end', backgroundColor: '#102B56' },
  cardShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,10,28,0.24)' },
  cardCaption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 11, backgroundColor: 'rgba(3,12,30,0.82)' },
  cardTitle: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 12, flexShrink: 1 },
  lowerSection: { gap: 12 },
  panel: { gap: 12, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: '#1E4C7B', backgroundColor: 'rgba(5,20,47,0.94)' },
  entryRail: { gap: 10, paddingVertical: 3 },
  resumeCard: { width: 180, minHeight: 66, padding: 13, borderRadius: 13, borderWidth: 1, borderColor: '#28517E', backgroundColor: 'rgba(13,43,83,0.95)', flexDirection: 'row', alignItems: 'center', gap: 9 },
  resumeTitle: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 11, flexShrink: 1 },
  emptyText: { color: '#A8BCD7', fontFamily: 'Inter_400Regular', fontSize: 12, padding: 8 },
  notice: { minHeight: 45, borderRadius: 13, paddingHorizontal: 14, backgroundColor: '#123F70', flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeText: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  footer: { alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: 'rgba(78,130,185,0.35)', paddingTop: 13 },
  footerText: { color: '#9BB1D0', fontFamily: 'Inter_500Medium', fontSize: 10 },
  activeText: { color: '#42D69A', fontFamily: 'Inter_700Bold' },
});
