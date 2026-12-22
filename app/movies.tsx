
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MediaCard } from '@/components/MediaCard';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { useFocusGrid } from '@/utils/tv/FocusManager';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

function GenrePill({
  item,
  active,
  index,
  grid,
  onPress,
}: {
  item: string;
  active: boolean;
  index: number;
  grid: ReturnType<typeof useFocusGrid>;
  onPress: () => void;
}) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();

  return (
    <Pressable
      ref={grid.setRef(-1, index)}
      {...grid.focusProps(-1, index)}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      style={[
        styles.genrePill,
        {
          backgroundColor: active ? colors.primary : colors.card,
          borderColor: active ? colors.primary : colors.border,
        },
        focused && [
          styles.genreFocused,
          {
            borderColor: colors.primary,
            shadowColor: colors.primary,
          },
        ],
      ]}
    >
      <Text
        style={[
          styles.genreText,
          {
            color: active
              ? colors.primaryForeground
              : colors.mutedForeground,
          },
        ]}
      >
        {item}
      </Text>
    </Pressable>
  );
}

export default function MoviesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const {
    session,
    booting,
    movies,
    loading,
    loadMore,
    loadingMore,
    hasMore,
    lastError,
  } = useApp();

  const { t } = useLanguage();

  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('الكل');

  const grid = useFocusGrid('movies-grid');

  useGlobalRemoteShortcuts();

  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  const normalizedQuery = query.trim().toLowerCase();

  const genres = useMemo(
    () => [
      'الكل',
      ...Array.from(
        new Set(
          movies
            .map((item) => item.genre)
            .filter(Boolean)
        )
      ),
    ],
    [movies]
  );

  const filtered = useMemo(
    () =>
      movies.filter((item) => {
        const matchesQuery =
          `${item.title} ${item.genre} ${item.description ?? ''}`
            .toLowerCase()
            .includes(normalizedQuery);

        const matchesGenre =
          genre === 'الكل' || item.genre === genre;

        return matchesQuery && matchesGenre;
      }),
    [genre, normalizedQuery, movies]
  );

  const columnCount =
    width >= 1700 ? 7 :
    width >= 1300 ? 6 :
    width >= 1050 ? 5 :
    width >= 850 ? 4 :
    width >= 560 ? 3 : 2;

  const posterSize = width >= 900 ? 'large' : 'medium';

  const requestMore = useCallback(
    () => {
      if (
        loading ||
        loadingMore ||
        normalizedQuery ||
        !hasMore.movies
      ) {
        return;
      }

      // AppContext يمنع الطلبات المتزامنة ويعيد محاولة أخطاء الشبكة.
      // لا نعتمد على طول القائمة، حتى تبقى إعادة المحاولة ممكنة بعد الفشل.
      void loadMore('movies');
    },
    [
      hasMore.movies,
      loadMore,
      loading,
      loadingMore,
      normalizedQuery,
    ]
  );

  if (booting || !session) {
    return (
      <View
        style={[
          styles.root,
          styles.loadingEmpty,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator
          color={colors.primary}
          size="large"
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
        },
      ]}
    >
      <View style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          focusable
          style={[
            styles.back,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Feather
            name="arrow-right"
            size={21}
            color={colors.foreground}
          />
        </Pressable>

        <View style={styles.titleWrap}>
          <Text
            style={[
              styles.eyebrow,
              { color: colors.primary },
            ]}
          >
            {t('movies_eyebrow')}
          </Text>

          <Text
            style={[
              styles.title,
              { color: colors.foreground },
            ]}
          >
            {t('movies_title')}
          </Text>
        </View>

        <View
          style={[
            styles.libraryBadge,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Feather
            name="film"
            size={14}
            color={colors.primary}
          />
          <Text
            style={[
              styles.libraryBadgeText,
              { color: colors.primary },
            ]}
          >
            {movies.length}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.search,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <Feather
          name="search"
          size={17}
          color={colors.mutedForeground}
        />

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('movies_search_placeholder')}
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={t('movies_search_placeholder')}
          style={[
            styles.input,
            { color: colors.foreground },
          ]}
        />

        {query ? (
          <Pressable
            accessibilityLabel={t('clear_search')}
            accessibilityRole="button"
            onPress={() => setQuery('')}
            hitSlop={8}
          >
            <Feather
              name="x-circle"
              size={17}
              color={colors.mutedForeground}
            />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.genreList}
      >
        {genres.map((item, index) => (
          <GenrePill
            key={item}
            item={item}
            index={index}
            grid={grid}
            active={genre === item}
            onPress={() => setGenre(item)}
          />
        ))}
      </ScrollView>

      <View
        style={[
          styles.resultRow,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <Text
          style={[
            styles.resultCount,
            { color: colors.foreground },
          ]}
        >
          {normalizedQuery || genre !== 'الكل'
            ? filtered.length
            : movies.length}{' '}
          {t('movie_unit')}
        </Text>

        <Text
          style={[
            styles.resultHint,
            { color: colors.mutedForeground },
          ]}
        >
          {normalizedQuery
            ? t('loaded_items_hint')
            : 'اختر عنواناً لعرض التفاصيل'}
        </Text>
      </View>

      <FlatList
        key={`movies-grid-${columnCount}`}
        data={filtered}
        numColumns={columnCount}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={Keyboard.dismiss}
        onEndReached={requestMore}
        onEndReachedThreshold={0.65}
        onContentSizeChange={requestMore}
        removeClippedSubviews
        windowSize={7}
        maxToRenderPerBatch={14}
        updateCellsBatchingPeriod={45}
        initialNumToRender={14}
        contentContainerStyle={{
          paddingHorizontal: 10,
          paddingTop: 18,
          paddingBottom: insets.bottom + 28,
          gap: 24,
          flexGrow: 1,
        }}
        columnWrapperStyle={styles.columns}
        ListFooterComponent={
          hasMore.movies &&
          !loading &&
          !normalizedQuery ? (
            <Pressable
              onPress={requestMore}
              focusable
              style={[
                styles.more,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              {loadingMore === 'movies' ? (
                <ActivityIndicator
                  size="small"
                  color={colors.primary}
                />
              ) : (
                <Text
                  style={[
                    styles.moreText,
                    { color: colors.primary },
                  ]}
                >
                  {t('load_more')}
                </Text>
              )}
            </Pressable>
          ) : null
        }
        renderItem={({ item, index }) => {
          const row = Math.floor(index / columnCount);
          const col = index % columnCount;

          return (
            <View style={styles.mediaCell}>
              <MediaCard
                item={item}
                posterSize={posterSize}
                onPress={() =>
                  router.push({
                    pathname: '/movie/[id]',
                    params: { id: item.id },
                  })
                }
                focusRef={grid.setRef(row, col)}
                focusProps={grid.focusProps(row, col)}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingEmpty}>
              <ActivityIndicator color={colors.primary} />
              <Text
                style={[
                  styles.empty,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('movies_loading')}
              </Text>
            </View>
          ) : lastError && !normalizedQuery ? (
            <View style={styles.loadingEmpty}>
              <Text
                style={[
                  styles.empty,
                  { color: colors.mutedForeground },
                ]}
              >
                {lastError}
              </Text>
              <Pressable
                onPress={requestMore}
                style={[
                  styles.more,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.moreText, { color: colors.primary }]}>
                  إعادة المحاولة
                </Text>
              </Pressable>
            </View>
          ) : (
            <Text
              style={[
                styles.empty,
                { color: colors.mutedForeground },
              ]}
            >
              {normalizedQuery
                ? t('no_matching_results')
                : t('movies_empty')}
            </Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  titleWrap: {
    alignItems: 'flex-end',
    gap: 4,
    flex: 1,
  },
  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.6,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 25,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  libraryBadge: {
    minWidth: 45,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  libraryBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  search: {
    marginHorizontal: 20,
    height: 47,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  genreList: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 3,
    gap: 8,
    flexDirection: 'row-reverse',
  },
  genrePill: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  genreFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
    shadowOpacity: 0.48,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 7,
  },
  genreText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  resultRow: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 2,
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultCount: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  resultHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },
  columns: {
    justifyContent: 'space-around',
    gap: 12,
  },
  mediaCell: {
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  loadingEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  empty: {
    textAlign: 'center',
    paddingTop: 70,
    fontFamily: 'Inter_400Regular',
  },
  more: {
    width: '100%',
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  moreText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
});
