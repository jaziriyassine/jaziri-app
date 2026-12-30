import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChannelCard } from '@/components/ChannelCard';
import { MediaCard } from '@/components/MediaCard';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import type { Channel, Movie, Series } from '@/data/catalog';

type ResultRow =
  | { kind: 'channel'; item: Channel }
  | { kind: 'movie'; item: Movie }
  | { kind: 'series'; item: Series };

export default function SearchScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { channels, movies, series } = useApp();
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();

  const results: ResultRow[] = useMemo(() => {
    if (!normalizedQuery) return [];
    const matchedChannels = channels
      .filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(normalizedQuery))
      .map((item): ResultRow => ({ kind: 'channel', item }));
    const matchedMovies = movies
      .filter((item) => `${item.title} ${item.genre}`.toLowerCase().includes(normalizedQuery))
      .map((item): ResultRow => ({ kind: 'movie', item }));
    const matchedSeries = series
      .filter((item) => `${item.title} ${item.genre}`.toLowerCase().includes(normalizedQuery))
      .map((item): ResultRow => ({ kind: 'series', item }));
    // القنوات أولًا (أقرب لسلوك "زابر" سريع)، ثم الأفلام، ثم المسلسلات.
    return [...matchedChannels, ...matchedMovies, ...matchedSeries];
  }, [normalizedQuery, channels, movies, series]);

  const openResult = (row: ResultRow) => {
    if (row.kind === 'channel') {
      router.push({ pathname: '/player', params: { title: row.item.name, url: row.item.streamUrl, kind: 'live', channelId: row.item.id } });
      return;
    }
    if (row.kind === 'movie') {
      router.push({ pathname: '/movie/[id]', params: { id: row.item.id } });
      return;
    }
    router.push({ pathname: '/series/[id]', params: { id: row.item.id } });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.card }]}>
          <Feather name="arrow-right" size={21} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.title, { color: colors.foreground }]}>بحث شامل</Text>
      </View>

      <View style={[styles.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="search" size={17} color={colors.mutedForeground} />
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="ابحث في القنوات، الأفلام والمسلسلات..."
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.input, { color: colors.foreground }]}
        />
        {query ? (
          <Pressable accessibilityLabel="مسح البحث" onPress={() => setQuery('')} hitSlop={8}>
            <Feather name="x-circle" size={17} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {normalizedQuery ? (
        <Text style={[styles.resultCount, { color: colors.mutedForeground }]}>{results.length} نتيجة</Text>
      ) : null}

      <FlatList
        data={results}
        keyExtractor={(row) => `${row.kind}:${row.item.id}`}
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 25, gap: 10 }}
        renderItem={({ item: row }) => {
          if (row.kind === 'channel') {
            return <ChannelCard channel={row.item} onPress={() => openResult(row)} />;
          }
          return (
            <Pressable onPress={() => openResult(row)} style={styles.mediaRow}>
              <View style={styles.mediaRowInfo}>
                <Text style={[styles.mediaTitle, { color: colors.foreground }]}>{row.item.title}</Text>
                <Text style={[styles.mediaGenre, { color: colors.mutedForeground }]}>{row.item.genre} · {row.kind === 'movie' ? 'فيلم' : 'مسلسل'}</Text>
              </View>
              <Feather name="play-circle" size={20} color={colors.primary} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          normalizedQuery ? (
            <Text style={[styles.empty, { color: colors.mutedForeground }]}>لا توجد نتائج مطابقة.</Text>
          ) : (
            <Text style={[styles.empty, { color: colors.mutedForeground }]}>ابدأ بكتابة اسم قناة، فيلم أو مسلسل.</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Inter_700Bold', fontSize: 22, color: '#fff' },
  search: { marginHorizontal: 20, height: 47, borderRadius: 14, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  input: { flex: 1, textAlign: 'right', fontFamily: 'Inter_400Regular', fontSize: 13 },
  resultCount: { marginHorizontal: 22, marginTop: 10, fontFamily: 'Inter_500Medium', fontSize: 10, textAlign: 'right' },
  mediaRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, padding: 14, backgroundColor: '#151A3A', gap: 10 },
  mediaRowInfo: { flex: 1, alignItems: 'flex-end', gap: 3 },
  mediaTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14, textAlign: 'right' },
  mediaGenre: { fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'right' },
  empty: { textAlign: 'center', paddingTop: 80, fontFamily: 'Inter_400Regular' },
});
