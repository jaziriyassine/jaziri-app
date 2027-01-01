import { router } from 'expo-router';
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChannelCard } from '@/components/ChannelCard';
import { AppSidebar } from '@/components/AppSidebar';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { MediaCard } from '@/components/MediaCard';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type Kind = 'channels' | 'movies' | 'series';
const TITLES = { channels: 'nav_live', movies: 'nav_movies', series: 'nav_series' } as const;

/** تخطيط موحّد: التصنيفات على الجانب والمحتوى في شبكة. */
export function TVBrowse({ kind }: { kind: Kind }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const app = useApp();
  const { t, language } = useLanguage();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const items: any[] = app[kind];

  useGlobalRemoteShortcuts(kind === 'channels' ? { guide: true } : undefined);

  useEffect(() => {
    if (!app.booting && !app.session) router.replace('/');
  }, [app.booting, app.session]);

  const groupOf = (item: any): string => String((kind === 'channels' ? item.category : item.genre) ?? '');

  const categories = useMemo(() => {
    const imported = kind === 'channels' ? Object.values(app.categoryNames).map((n) => String(n ?? '').trim()) : [];
    const names = imported.some(Boolean) ? imported : items.map(groupOf);
    return ['', ...Array.from(new Set(names.filter(Boolean)))];
  }, [kind, items, app.categoryNames]);

  const filtered = useMemo(
    () => items.filter((item) =>
      (!category || groupOf(item) === category) &&
      (!search || `${item.name ?? item.title} ${groupOf(item)}`.toLocaleLowerCase().includes(search))),
    [items, category, search],
  );

  const wide = width >= 700;
  const tvLayout = Platform.isTV || width >= 900;
  const side = wide ? Math.min(240, width * 0.22) : 0;
  // Live TV opens as a focused channel list; VOD keeps the poster grid.
  const columns = kind === 'channels' ? 1 : Math.max(2, Math.floor((width - side - 32) / (width >= 900 ? 204 : 166)));
  const rtl = language === 'ar';

  // نحفظ «المطلوب عرضه»، فلا يضيع الطلب إن وصل المستخدم للنهاية أثناء تحميل آخر.
  const page = columns * 6;
  const [wanted, setWanted] = useState(page);
  const lastCount = useRef(-1);
  const stalls = useRef(0);
  const needMore = filtered.length < wanted && app.hasMore[kind] && !app.loading &&
    !app.loadingMore && items.length > 0 && search.length !== 1;

  useEffect(() => {
    setWanted(page);
    stalls.current = 0;
    lastCount.current = -1;
  }, [category, search, page]);

  useEffect(() => {
    if (!needMore) return undefined;
    // لم يصل شيء جديد: نعيد المحاولة بمهلة متزايدة، ثلاث مرات على الأكثر.
    const stalled = lastCount.current === items.length;
    if (stalled && stalls.current >= 3) return undefined;
    const timer = setTimeout(() => {
      stalls.current = stalled ? stalls.current + 1 : 0;
      lastCount.current = items.length;
      void app.loadMore(kind);
    }, stalled ? 1500 * (stalls.current + 1) : 0);
    return () => clearTimeout(timer);
  }, [needMore, items.length]);

  const retry = () => {
    stalls.current = 0;
    void (items.length > 0 && app.hasMore[kind] ? app.loadMore(kind) : app.refreshCatalog());
  };
  const skeletons = (count: number) => (
    <Skeletons count={count} columns={columns} color={colors.card} ratio={kind === 'channels' ? 1.1 : 2 / 3} />
  );

  const button = (label: string, onPress: () => void, active = false) => (
    <Pressable
      focusable
      hasTVPreferredFocus={active && !query}
      accessibilityRole="button"
      onPress={onPress}
      style={[s.button, { backgroundColor: active ? colors.secondary : 'transparent', borderColor: active ? colors.accent : colors.border, borderWidth: 1 }]}
    >
      <Text numberOfLines={1} style={[s.text, { color: active ? colors.primary : colors.foreground }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[s.root, { backgroundColor: colors.background, paddingTop: insets.top + (tvLayout ? 88 : 14), paddingLeft: 16, paddingBottom: tvLayout ? 12 : 78 }]}>
      <AppSidebar active={kind === 'channels' ? 'channels' : kind} />
      <View style={[s.header, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <View style={[s.headingCopy, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
          <Text style={[s.eyebrow, { color: colors.primary }]}>JAZIRI IPTV / {kind.toUpperCase()}</Text>
          <Text style={[s.title, { color: colors.foreground }]}>{t(TITLES[kind])}</Text>
          <Text style={[s.count, { color: colors.mutedForeground }]}>{filtered.length} {rtl ? 'عنصر' : 'items'}{app.hasMore[kind] ? '+' : ''}</Text>
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('nav_search')}
          placeholderTextColor={colors.mutedForeground}
          style={[s.input, { color: colors.foreground, backgroundColor: colors.card, textAlign: rtl ? 'right' : 'left' }]}
        />
        {kind === 'channels' ? button('EPG', () => router.push('/guide')) : null}
      </View>

      <View style={{ flex: 1, flexDirection: wide ? (rtl ? 'row-reverse' : 'row') : 'column' }}>
        <View style={wide ? { width: side } : undefined}>
          <FlatList
            data={categories}
            horizontal={!wide}
            keyExtractor={(name) => name || 'all'}
            contentContainerStyle={s.list}
            renderItem={({ item }) => button(item || t('channels_all'), () => setCategory(item), item === category)}
          />
        </View>

        <FlatList
          key={columns}
          style={{ flex: 1 }}
          data={filtered}
          numColumns={columns}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[s.list, { paddingBottom: insets.bottom + (tvLayout ? 24 : 92) }]}
          initialNumToRender={columns * 3}
          maxToRenderPerBatch={columns * 2}
          windowSize={5}
          onEndReached={() => setWanted(filtered.length + page)}
          onEndReachedThreshold={2}
          renderItem={({ item }) => (
            <View style={{ width: `${100 / columns}%`, padding: 6, alignItems: 'center' }}>
              {kind === 'channels' ? (
                <View style={{ alignSelf: 'stretch' }}>
                  <ChannelCard
                    channel={item}
                    variant="list"
                    onPress={() => router.push({ pathname: '/player', params: { title: item.name, url: item.streamUrl, kind: 'live', channelId: item.id } })}
                  />
                </View>
              ) : (
                <MediaCard
                  item={item}
                  posterSize={width >= 900 ? 'large' : 'medium'}
                  onPress={() => router.push({ pathname: kind === 'movies' ? '/movie/[id]' : '/series/[id]', params: { id: item.id } })}
                />
              )}
            </View>
          )}
          ListEmptyComponent={app.loading || app.loadingMore || needMore ? skeletons(columns * 3) : (
            <Text style={[s.text, { color: colors.mutedForeground }]}>
              {app.lastError ?? t(search ? 'no_matching_results' : 'channels_empty')}
            </Text>
          )}
          ListFooterComponent={app.loadingMore === kind && filtered.length > 0
            ? skeletons(columns)
            : app.lastError ? button(t('retry'), retry) : null}
        />
      </View>
    </View>
  );
}

/** بطاقات مؤقتة نابضة تظهر أثناء التحميل. */
function Skeletons({ count, columns, color, ratio }: { count: number; columns: number; color: string; ratio: number }) {
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const step = (toValue: number) => Animated.timing(pulse, { toValue, duration: 700, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0.4)]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={{ flexDirection: 'row', flexWrap: 'wrap', opacity: pulse }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: `${100 / columns}%`, padding: 6 }}>
          <View style={{ aspectRatio: ratio, borderRadius: 12, backgroundColor: color }} />
        </View>
      ))}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, paddingRight: 20 },
  header: { alignItems: 'center', gap: 14, marginBottom: 18, paddingHorizontal: 4 },
  headingCopy: { gap: 3, minWidth: 120 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1.5 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 23 },
  count: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  input: { flex: 1, minHeight: 48, borderRadius: 13, paddingHorizontal: 16, borderWidth: 1, borderColor: '#26344D' },
  list: { gap: 9, padding: 6 },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  text: { fontFamily: 'Inter_600SemiBold', fontSize: 15, textAlign: 'center' },
});
