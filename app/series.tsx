import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, ScrollView, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaCard } from '@/components/MediaCard';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

export default function SeriesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session, booting, series, loading, loadMore, loadingMore, hasMore } = useApp();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('الكل');
  // اختصار الريموت: SEARCH يفتح شاشة البحث الشامل (منفصل عن مربع البحث المحلي بهذه الشاشة).
  useGlobalRemoteShortcuts();
  useEffect(() => {
    if (!booting && !session) router.replace('/');
  }, [booting, session]);
  const normalizedQuery = query.trim().toLowerCase();
  const genres = useMemo(() => ['الكل', ...Array.from(new Set(series.map((item) => item.genre).filter(Boolean)))], [series]);
  const filtered = useMemo(
    () => series.filter((item) => {
      const matchesQuery = `${item.title} ${item.genre} ${item.description ?? ''}`.toLowerCase().includes(normalizedQuery);
      const matchesGenre = genre === 'الكل' || item.genre === genre;
      return matchesQuery && matchesGenre;
    }),
    [genre, normalizedQuery, series],
  );
  if (booting || !session) {
    return <View style={[styles.root, styles.loadingEmpty, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} size="large" /></View>;
  }
  const columnCount = width >= 1700 ? 8 : width >= 1400 ? 7 : width >= 1100 ? 6 : width >= 760 ? 4 : width >= 540 ? 3 : 2;
  const isWide = width >= 760;
  const columnGap = isWide ? 18 : 14;
  const lastAutoLoadLength = useRef(0);
  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (loading || loadingMore || normalizedQuery || !hasMore.series || series.length === 0 || lastAutoLoadLength.current === series.length) return;
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distanceFromEnd = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (distanceFromEnd < 520) {
      lastAutoLoadLength.current = series.length;
      void loadMore('series');
    }
  }, [hasMore.series, loadMore, loading, loadingMore, normalizedQuery, series.length]);
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}><Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.card }]}><Feather name="arrow-right" size={21} color={colors.foreground} /></Pressable><View style={styles.titleWrap}><Text style={[styles.eyebrow, { color: colors.primary }]}>{t('series_eyebrow')}</Text><Text style={[styles.title, { color: colors.foreground }]}>{t('series_title')}</Text></View></View>
      <View style={[styles.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="search" size={17} color={colors.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('series_search_placeholder')}
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={t('series_search_placeholder')}
          style={[styles.input, { color: colors.foreground }]}
        />
        {query ? (
          <Pressable accessibilityLabel={t('clear_search')} accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
            <Feather name="x-circle" size={17} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genreList}>
        {genres.map((item) => (
          <Pressable key={item} focusable onPress={() => setGenre(item)} style={[styles.genrePill, { backgroundColor: genre === item ? colors.primary : colors.card, borderColor: genre === item ? colors.primary : colors.border }]}><Text style={[styles.genreText, { color: genre === item ? colors.primaryForeground : colors.mutedForeground }]}>{item}</Text></Pressable>
        ))}
      </ScrollView>
      <View style={styles.resultRow}>
        <Text style={[styles.resultCount, { color: colors.mutedForeground }]}>
          {normalizedQuery ? `${filtered.length} ${t('result_count')}` : `${series.length} ${t('series_unit')}`}
        </Text>
        {normalizedQuery ? <Text style={[styles.resultHint, { color: colors.mutedForeground }]}>{t('loaded_items_hint')}</Text> : null}
      </View>
      <FlatList
        key={`series-grid-${columnCount}`}
        data={filtered}
        numColumns={columnCount}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={Keyboard.dismiss}
        onScroll={handleScroll}
        onMomentumScrollEnd={handleScroll}
        scrollEventThrottle={200}
        onEndReachedThreshold={0.6}
        onEndReached={() => { if (!loading && !normalizedQuery) void loadMore('series'); }}
        removeClippedSubviews
        windowSize={7}
        maxToRenderPerBatch={12}
        updateCellsBatchingPeriod={50}
        initialNumToRender={12}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: insets.bottom + 25, gap: 24 }}
        columnWrapperStyle={[styles.columns, { gap: columnGap }]}
        ListFooterComponent={loading || !hasMore.series ? null : <Pressable onPress={() => loadMore('series')} style={[styles.more, { backgroundColor: colors.card, borderColor: colors.border }]}><Text style={[styles.moreText, { color: colors.primary }]}>{loadingMore === 'series' ? t('loading_more') : normalizedQuery ? t('load_more_search') : t('load_more_firebase')}</Text></Pressable>}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            posterSize={isWide ? 'large' : 'medium'}
            onPress={() => router.push({ pathname: '/series/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={loading ? (
          <View style={styles.loadingEmpty}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.empty, { color: colors.mutedForeground }]}>{t('series_loading')}</Text>
          </View>
        ) : (
          <Text style={[styles.empty, { color: colors.mutedForeground }]}>{normalizedQuery ? t('no_matching_results') : t('series_empty')}</Text>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleWrap: { alignItems: 'flex-end', gap: 4 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.6 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 25 },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  search: { marginHorizontal: 20, height: 47, borderRadius: 14, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  input: { flex: 1, textAlign: 'right', fontFamily: 'Inter_400Regular', fontSize: 13 },
  genreList: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 2, gap: 8, flexDirection: 'row-reverse' },
  genrePill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 8 },
  genreText: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  resultRow: { marginHorizontal: 22, marginTop: 8, minHeight: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resultCount: { fontFamily: 'Inter_500Medium', fontSize: 10 },
  resultHint: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  columns: { justifyContent: 'center' },
  loadingEmpty: { alignItems: 'center', gap: 12, paddingTop: 80 },
  empty: { textAlign: 'center', paddingTop: 80, fontFamily: 'Inter_400Regular' },
  more: { width: '100%', borderWidth: 1, borderRadius: 14, alignItems: 'center', paddingVertical: 13, marginTop: 4 },
  moreText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
});
