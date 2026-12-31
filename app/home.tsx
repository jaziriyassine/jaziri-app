import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, Text, View, Linking, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { readItem } from '@/data/firebase';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type Icon = React.ComponentProps<typeof Feather>['name'];
type Panel = 'favorites' | 'history' | null;

// استبدل الملفات في assets/images/home بصورك (نفس الأسماء) لتغيير البطاقات والخلفية.
const ART = {
  tv: { bg: require('@/assets/images/home/live.jpg'), color: require('@/assets/images/home/live-card.jpg'), gray: require('@/assets/images/home/live-gray.jpg') },
  film: { bg: require('@/assets/images/home/movies.jpg'), color: require('@/assets/images/home/movies-card.jpg'), gray: require('@/assets/images/home/movies-gray.jpg') },
  layers: { bg: require('@/assets/images/home/series.jpg'), color: require('@/assets/images/home/series-card.jpg'), gray: require('@/assets/images/home/series-gray.jpg') },
  calendar: { bg: require('@/assets/images/home/match.jpg'), color: require('@/assets/images/home/match-card.jpg'), gray: require('@/assets/images/home/match-gray.jpg') },
  star: { bg: require('@/assets/images/home/favorites.jpg'), color: require('@/assets/images/home/favorites-card.jpg'), gray: require('@/assets/images/home/favorites-gray.jpg') },
};
const RED = '#D4AF37';

function Focusable({ style, onPress, children, label, preferred, onActive }: {
  style: object | object[]; onPress: () => void; children: React.ReactNode; label: string; preferred?: boolean; onActive?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      focusable
      hasTVPreferredFocus={preferred}
      accessibilityRole="button"
      accessibilityLabel={label}
      onFocus={() => { setFocused(true); onActive?.(); }}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [style, focused && styles.focused, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const row = ar ? 'row-reverse' : 'row';
  const { session, booting, channels, movies, series, loading, loadingMore, lastError, refreshCatalog } = useApp();
  const { continueWatching, favorites } = useLibrary();
  const [panel, setPanel] = useState<Panel>(null);
  const [active, setActive] = useState<keyof typeof ART>('tv');
  const [now, setNow] = useState(() => new Date());

  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);

  useGlobalRemoteShortcuts();

  useEffect(() => {
    if (!session) return;
    const num = (v: string) => v.split('.').reduce((a, p) => a * 1000 + (Number(p) || 0), 0);
    void readItem<{ version?: string; url?: string }>('app_update')
      .then((data) => {
        const { version, url } = data ?? {};
        if (version && url?.startsWith('https://') && num(version) > num(Constants.expoConfig?.version ?? '0')) {
          setUpdate({ version, url });
        }
      })
      .catch(() => undefined);
  }, [session]);

  useEffect(() => {
    if (!booting && !session) router.replace('/');
  }, [booting, session]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  if (booting || (loading && !channels.length && !movies.length && !series.length)) {
    return (
      <View style={styles.loading}>
        <BrandMark large />
        <ActivityIndicator size="large" color={RED} />
      </View>
    );
  }

  const L = (a: string, e: string) => (ar ? a : e);
  const locale = ar ? 'ar-TN' : 'en-US';
  const s = Math.min(1.25, Math.max(0.6, Math.min(width / 960, height / 540)));
  const toggle = (p: Panel) => setPanel((current) => (current === p ? null : p));
  const expiry = session?.expiryDate ? new Date(session.expiryDate) : null;
  const days = expiry ? Math.max(0, Math.ceil((expiry.getTime() - now.getTime()) / 86400000)) : null;

  const tiles: { label: string; icon: Icon; go: () => void }[] = [
    { label: L('البث المباشر', 'Live TV'), icon: 'tv', go: () => router.push('/channels') },
    { label: L('الأفلام', 'Movies'), icon: 'film', go: () => router.push('/movies') },
    { label: L('المسلسلات', 'Series'), icon: 'layers', go: () => router.push('/series') },
    { label: L('مباريات اليوم', 'Match Day'), icon: 'calendar', go: () => router.push('/match-day') },
    { label: L('المفضلة', 'Favorites'), icon: 'star', go: () => toggle('favorites') },
  ];

  const tools: { label: string; icon: Icon; go: () => void }[] = [
    { label: L('تحديث القائمة', 'Reload Playlist'), icon: 'refresh-cw', go: () => void refreshCatalog() },
    { label: L('دليل البرامج', 'EPG'), icon: 'calendar', go: () => router.push('/guide') },
    { label: L('سجل المشاهدة', 'History'), icon: 'clock', go: () => toggle('history') },
    { label: L('البحث', 'Search'), icon: 'search', go: () => router.push('/search') },
    { label: L('الإعدادات', 'Settings'), icon: 'sliders', go: () => router.push('/settings') },
  ];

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
        go: () => router.push({
          pathname: '/player',
          params: {
            title: item.kind === 'episode' ? `${item.seriesTitle ?? ''} - ${item.title}` : item.title,
            url: item.videoUrl,
            kind: item.kind === 'episode' ? 'episode' : 'movie',
            resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))),
            continueKey: item.key,
          },
        }),
      }));

  return (
    <View style={styles.root}>
      <Image source={ART[active].bg} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={6} transition={250} />
      <View pointerEvents="none" style={styles.shade} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: 48 * s + insets.left, paddingTop: 28 * s + insets.top, paddingBottom: 20 * s + insets.bottom, gap: 22 * s }]}
      >
        <View style={[styles.between, { flexDirection: row }]}>
          <BrandMark large />
          <View style={[styles.inline, { flexDirection: row }]}>
            {([...tools, { label: L('خروج', 'Exit'), icon: 'power' as Icon, go: () => BackHandler.exitApp() }]).map((tool) => (
              <Focusable key={tool.icon} label={tool.label} onPress={tool.go} style={[styles.round, { width: 46 * s, height: 46 * s }]}>
                <Feather name={tool.icon} size={22 * s} color="#ECEAE4" />
              </Focusable>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: row, gap: 18 * s, marginTop: 'auto', paddingVertical: 14 * s }}>
          {tiles.map((tile, index) => {
            const key = tile.icon as keyof typeof ART;
            return (
              <Focusable key={key} label={tile.label} preferred={index === 0} onActive={() => setActive(key)} onPress={tile.go}
                style={[styles.tile, { height: 270 * s }]}>
                <Image source={ART[key][active === key ? 'color' : 'gray']} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={styles.caption}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileText, { fontSize: 18 * s }]}>{tile.label}</Text>
                </View>
              </Focusable>
            );
          })}
        </View>

        {panel ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.inline, { flexDirection: row }]}>
            {entries.length ? entries.map((entry) => (
              <Focusable key={entry.key} label={entry.title} onPress={entry.go} style={styles.entry}>
                <Text numberOfLines={2} style={styles.toolText}>{entry.title}</Text>
              </Focusable>
            )) : <Text style={styles.dim}>{panel === 'favorites' ? L('لا توجد عناصر في المفضلة بعد.', 'No favorites yet.') : L('لا يوجد سجل مشاهدة بعد.', 'No history yet.')}</Text>}
          </ScrollView>
        ) : null}

        {update ? (
          <Focusable label={L('تحديث جديد', 'New update')} onPress={() => void Linking.openURL(update.url)} style={styles.entry}>
            <Text style={styles.toolText}>{L('يتوفر تحديث جديد', 'Update available')} {update.version}</Text>
          </Focusable>
        ) : null}

        {lastError ? (
          <Focusable label={lastError} onPress={() => void refreshCatalog()} style={styles.entry}>
            <Text style={styles.toolText}>{lastError} — {L('اضغط لإعادة المحاولة', 'Press to retry')}</Text>
          </Focusable>
        ) : null}

        <View style={[styles.footer, { flexDirection: row }]}>
          <Text style={[styles.clock, { fontSize: 16 * s }]}>{now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</Text>
          <View style={[styles.license, { flexDirection: row }]}>
            <Feather name="check-circle" size={16} color="#2ED47A" />
            <Text style={styles.dim}>{L('الاشتراك:', 'License:')} <Text style={styles.active}>{L('مفعل', 'Active')}</Text></Text>
          </View>
          {expiry && Number.isFinite(days) ? (
            <Text style={styles.dim}>{L('ينتهي:', 'Expires:')} <Text style={styles.toolText}>{expiry.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })} ({days} {L('يوم', 'days')})</Text></Text>
          ) : null}
          {loadingMore ? <ActivityIndicator size="small" color={RED} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070B14' },
  content: { flexGrow: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#070B14' },
  between: { alignItems: 'center', justifyContent: 'space-between' },
  inline: { alignItems: 'center', gap: 12 },
  clock: { color: '#ECEAE4', fontFamily: 'Inter_700Bold', fontVariant: ['tabular-nums'] },
  dim: { color: '#9AA5B8', fontFamily: 'Inter_400Regular', fontSize: 14 },
  divider: { width: 1, height: 24, backgroundColor: '#222D43' },
  round: { borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: '#121B2E', borderWidth: 2, borderColor: 'transparent' },
  grid: { alignItems: 'stretch' },
  tile: { flex: 1, justifyContent: 'flex-end', borderRadius: 18, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden', backgroundColor: '#0C1322' },
  caption: { backgroundColor: 'rgba(7,11,20,0.7)', paddingVertical: 12, alignItems: 'center' },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(7,11,20,0.55)' },
  tileText: { color: '#FFF', fontFamily: 'Inter_700Bold' },
  tool: { flex: 1, borderRadius: 8, borderWidth: 2, borderColor: '#222D43', backgroundColor: '#0C1322', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 6 },
  toolText: { color: '#FFF', fontFamily: 'Inter_600SemiBold', fontSize: 13, flexShrink: 1 },
  entry: { minHeight: 52, maxWidth: 240, padding: 12, borderRadius: 8, borderWidth: 2, borderColor: '#222D43', backgroundColor: '#0C1322', justifyContent: 'center' },
  footer: { alignItems: 'center', gap: 18, borderTopWidth: 1, borderTopColor: '#222D43', paddingTop: 14 },
  license: { alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: '#1F7A4A' },
  active: { color: '#2ED47A', fontFamily: 'Inter_700Bold' },
  focused: { borderColor: RED, borderWidth: 3, transform: [{ scale: 1.08 }], zIndex: 2 },
  pressed: { opacity: 0.82 },
});

