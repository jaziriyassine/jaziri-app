import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, Linking, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { readItem } from '@/data/firebase';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type Icon = React.ComponentProps<typeof Feather>['name'];
type Panel = 'favorites' | 'history' | null;
const RED = '#FF2D3D';

function Focusable({ style, onPress, children, label, preferred }: {
  style: object | object[]; onPress: () => void; children: React.ReactNode; label: string; preferred?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      focusable
      hasTVPreferredFocus={preferred}
      accessibilityRole="button"
      accessibilityLabel={label}
      onFocus={() => setFocused(true)}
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

  const tiles: { label: string; icon: Icon; colors: [string, string]; tint: string; go: () => void }[] = [
    { label: L('البث المباشر', 'Live TV'), icon: 'tv', colors: ['#B0121F', '#4A070F'], tint: '#FFFFFF', go: () => router.push('/channels') },
    { label: L('الأفلام', 'Movies'), icon: 'film', colors: ['#47218A', '#20103F'], tint: '#D9A8FF', go: () => router.push('/movies') },
    { label: L('المسلسلات', 'Series'), icon: 'layers', colors: ['#103A80', '#0A1D42'], tint: '#8FD0FF', go: () => router.push('/series') },
    { label: L('مباريات اليوم', 'Match Day'), icon: 'calendar', colors: ['#87490B', '#3A1F05'], tint: '#FFB861', go: () => router.push('/match-day') },
    { label: L('المفضلة', 'Favorites'), icon: 'star', colors: ['#7A134A', '#350820'], tint: '#FF8CC6', go: () => toggle('favorites') },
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
    <LinearGradient colors={['#2A0F2B', '#0D1130', '#080B1C']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: 48 * s + insets.left, paddingTop: 28 * s + insets.top, paddingBottom: 20 * s + insets.bottom, gap: 22 * s }]}
      >
        <View style={[styles.between, { flexDirection: row }]}>
          <BrandMark />
          <View style={[styles.inline, { flexDirection: row }]}>
            <Text style={[styles.clock, { fontSize: 24 * s }]}>{now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</Text>
            <View style={styles.divider} />
            <Text style={[styles.dim, { fontSize: 15 * s }]}>{now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</Text>
          </View>
          <View style={[styles.inline, { flexDirection: row }]}>
            {([['search', L('بحث', 'Search'), '/search'], ['settings', L('الإعدادات', 'Settings'), '/settings']] as const).map(([icon, label, route]) => (
              <Focusable key={icon} label={label} onPress={() => router.push(route)} style={[styles.round, { width: 46 * s, height: 46 * s }]}>
                <Feather name={icon} size={20 * s} color="#FFF" />
              </Focusable>
            ))}
          </View>
        </View>

        <View style={[styles.grid, { flexDirection: row, gap: 16 * s }]}>
          {tiles.map((tile, index) => (
            <Focusable key={tile.icon} label={tile.label} preferred={index === 0} onPress={tile.go} style={[styles.tile, { height: 225 * s }]}>
              <LinearGradient colors={tile.colors} style={[styles.tileFill, { gap: 22 * s }]}>
                <Feather name={tile.icon} size={64 * s} color={tile.tint} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileText, { fontSize: 22 * s }]}>{tile.label}</Text>
                <View style={styles.wave} />
              </LinearGradient>
            </Focusable>
          ))}
        </View>

        <View style={[styles.grid, { flexDirection: row, gap: 14 * s }]}>
          {tools.map((tool) => (
            <Focusable key={tool.icon} label={tool.label} onPress={tool.go} style={[styles.tool, { height: 56 * s, flexDirection: row }]}>
              <Feather name={tool.icon} size={19 * s} color="#FFF" />
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.toolText, { fontSize: 14 * s }]}>{tool.label}</Text>
            </Focusable>
          ))}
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
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#080B1C' },
  between: { alignItems: 'center', justifyContent: 'space-between' },
  inline: { alignItems: 'center', gap: 12 },
  clock: { color: '#FFF', fontFamily: 'Inter_700Bold' },
  dim: { color: '#AEB4C8', fontFamily: 'Inter_400Regular', fontSize: 14 },
  divider: { width: 1, height: 24, backgroundColor: '#3A405C' },
  round: { borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C2142', borderWidth: 2, borderColor: 'transparent' },
  grid: { alignItems: 'stretch' },
  tile: { flex: 1, borderRadius: 18, borderWidth: 3, borderColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  tileFill: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tileText: { color: '#FFF', fontFamily: 'Inter_700Bold' },
  wave: { position: 'absolute', bottom: -38, left: -30, right: -30, height: 76, borderRadius: 120, borderTopWidth: 2, borderColor: 'rgba(255,255,255,0.18)', transform: [{ rotate: '-7deg' }] },
  tool: { flex: 1, borderRadius: 12, borderWidth: 2, borderColor: '#2A3052', backgroundColor: '#14193A', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 6 },
  toolText: { color: '#FFF', fontFamily: 'Inter_600SemiBold', fontSize: 13, flexShrink: 1 },
  entry: { minHeight: 52, maxWidth: 240, padding: 12, borderRadius: 12, borderWidth: 2, borderColor: '#2A3052', backgroundColor: '#14193A', justifyContent: 'center' },
  footer: { alignItems: 'center', gap: 18, borderTopWidth: 1, borderTopColor: '#2A3052', paddingTop: 14 },
  license: { alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: '#1F7A4A' },
  active: { color: '#2ED47A', fontFamily: 'Inter_700Bold' },
  focused: { borderColor: RED, transform: [{ scale: 1.04 }], shadowColor: RED, shadowOpacity: 0.9, shadowRadius: 14, elevation: 10 },
  pressed: { opacity: 0.82 },
});

