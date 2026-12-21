
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChannelCard } from '@/components/ChannelCard';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';

import { useFocusGrid, type FocusGrid } from '@/utils/tv/FocusManager';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type CategoryFilterPillProps = {
  grid: FocusGrid;
  index: number;
  item: string;
  active: boolean;
  onPress: () => void;
};

function CategoryFilterPill({
  grid,
  index,
  item,
  active,
  onPress,
}: CategoryFilterPillProps) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();

  return (
    <Pressable
      ref={grid.setRef(-1, index)}
      {...grid.focusProps(-1, index)}
      focusable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      style={[
        styles.filter,
        {
          backgroundColor: active
            ? colors.primary
            : colors.card,
          borderColor: active
            ? colors.primary
            : colors.border,
        },
        focused && [
          styles.filterFocused,
          {
            borderColor: colors.primary,
            shadowColor: colors.primary,
          },
        ],
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.filterText,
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

export default function ChannelsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const {
    session,
    booting,
    channels,
    categoryNames,
    loading,
    loadMore,
    loadingMore,
    hasMore,
    lastError,
    refreshCatalog,
  } = useApp();

  const { t } = useLanguage();

  const allCategory = t('channels_all');

  const [category, setCategory] = useState(allCategory);
  const [query, setQuery] = useState('');

  const grid = useFocusGrid('channels-list');
  const lastLoadLength = useRef(0);

  useGlobalRemoteShortcuts({ guide: true });

  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  useEffect(() => {
    setCategory((current) => {
      if (
        current === 'الكل' ||
        current === 'All' ||
        current === 'Tous'
      ) {
        return allCategory;
      }

      return current;
    });
  }, [allCategory]);

  const categories = useMemo(() => {
    const importedNames = Object.values(categoryNames)
      .map((name) => String(name ?? '').trim())
      .filter(Boolean);

    const channelNames = channels
      .map((item) => String(item.category ?? '').trim())
      .filter(Boolean);

    const available =
      importedNames.length > 0
        ? importedNames
        : channelNames;

    return [
      allCategory,
      ...Array.from(new Set(available)),
    ];
  }, [allCategory, categoryNames, channels]);

  useEffect(() => {
    if (!categories.includes(category)) {
      setCategory(allCategory);
    }
  }, [categories, category, allCategory]);

  const normalizedQuery = query.trim().toLocaleLowerCase();

  const filtered = useMemo(() => {
    return channels.filter((item) => {
      const name = String(item.name ?? '').toLocaleLowerCase();
      const itemCategory = String(item.category ?? '').toLocaleLowerCase();

      const matchesQuery =
        !normalizedQuery ||
        name.includes(normalizedQuery) ||
        itemCategory.includes(normalizedQuery);

      const matchesCategory =
        category === allCategory ||
        item.category === category;

      return matchesQuery && matchesCategory;
    });
  }, [channels, category, allCategory, normalizedQuery]);

  const columnCount =
    width >= 1600 ? 6 :
    width >= 1200 ? 5 :
    width >= 850 ? 4 :
    width >= 540 ? 3 : 2;

  const requestMore = useCallback(
    (force = false) => {
      if (
        loading ||
        loadingMore === 'channels' ||
        !hasMore.channels ||
        channels.length === 0 ||
        normalizedQuery
      ) {
        return;
      }

      if (
        !force &&
        lastLoadLength.current === channels.length
      ) {
        return;
      }

      lastLoadLength.current = channels.length;
      void loadMore('channels');
    },
    [
      channels.length,
      hasMore.channels,
      loadMore,
      loading,
      loadingMore,
      normalizedQuery,
    ]
  );

  const handleRefresh = useCallback(() => {
    lastLoadLength.current = 0;
    void refreshCatalog();
  }, [refreshCatalog]);

  if (booting || !session) {
    return (
      <View
        style={[
          styles.root,
          styles.center,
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

  const emptyState = loading ? (
    <View style={styles.emptyState}>
      <ActivityIndicator
        color={colors.primary}
        size="large"
      />

      <Text
        style={[
          styles.empty,
          { color: colors.mutedForeground },
        ]}
      >
        {t('channels_loading')}
      </Text>
    </View>
  ) : lastError ? (
    <View style={styles.emptyState}>
      <View
        style={[
          styles.emptyIcon,
          { backgroundColor: colors.card },
        ]}
      >
        <Feather
          name="alert-circle"
          size={28}
          color={colors.destructive}
        />
      </View>

      <Text
        style={[
          styles.empty,
          { color: colors.destructive },
        ]}
      >
        {lastError}
      </Text>

      <Pressable
        focusable
        accessibilityRole="button"
        onPress={handleRefresh}
        style={({ pressed }) => [
          styles.retry,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
      >
        <Feather
          name="refresh-cw"
          size={15}
          color={colors.primaryForeground}
        />

        <Text
          style={[
            styles.moreText,
            { color: colors.primaryForeground },
          ]}
        >
          {t('retry')}
        </Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.emptyState}>
      <View
        style={[
          styles.emptyIcon,
          { backgroundColor: colors.card },
        ]}
      >
        <Feather
          name="tv"
          size={29}
          color={colors.mutedForeground}
        />
      </View>

      <Text
        style={[
          styles.empty,
          { color: colors.mutedForeground },
        ]}
      >
        {normalizedQuery
          ? t('no_matching_results')
          : t('channels_empty')}
      </Text>
    </View>
  );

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
      {/* Header */}
      <View style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          focusable
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          style={({ pressed }) => [
            styles.back,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
            pressed && styles.pressed,
          ]}
        >
          <Feather
            name="arrow-right"
            size={20}
            color={colors.foreground}
          />
        </Pressable>

        <View style={styles.titleWrap}>
          <View
            style={[
              styles.titleIcon,
              { backgroundColor: colors.card },
            ]}
          >
            <Feather
              name="tv"
              size={17}
              color={colors.primary}
            />
          </View>

          <View style={styles.titleTextWrap}>
            <Text
              style={[
                styles.eyebrow,
                { color: colors.primary },
              ]}
            >
              {t('channels_eyebrow')}
            </Text>

            <Text
              style={[
                styles.title,
                { color: colors.foreground },
              ]}
            >
              {t('channels_title')}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/guide')}
          accessibilityRole="button"
          accessibilityLabel={t('guide_open')}
          focusable
          style={({ pressed }) => [
            styles.guideButton,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
            pressed && styles.pressed,
          ]}
        >
          <Feather
            name="list"
            size={17}
            color={colors.primary}
          />

          <Text
            style={[
              styles.guideButtonText,
              { color: colors.foreground },
            ]}
          >
            {t('guide_open')}
          </Text>
        </Pressable>
      </View>

      {/* Search */}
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
          size={19}
          color={colors.primary}
        />

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('channels_search_placeholder')}
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel={t('channels_search_placeholder')}
          style={[
            styles.input,
            { color: colors.foreground },
          ]}
        />

        {query.length > 0 && (
          <Pressable
            accessibilityLabel={t('clear_search')}
            accessibilityRole="button"
            focusable
            onPress={() => setQuery('')}
            hitSlop={8}
            style={styles.clearButton}
          >
            <Feather
              name="x-circle"
              size={19}
              color={colors.mutedForeground}
            />
          </Pressable>
        )}
      </View>

      {/* Result information */}
      <View style={styles.resultRow}>
        <View
          style={[
            styles.resultBadge,
            { backgroundColor: colors.card },
          ]}
        >
          <Feather
            name="tv"
            size={14}
            color={colors.primary}
          />

          <Text
            style={[
              styles.resultCount,
              { color: colors.foreground },
            ]}
          >
            {filtered.length} {t('channel_unit')}
          </Text>
        </View>

        <View style={styles.resultRight}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: colors.primary },
            ]}
          />

          <Text
            style={[
              styles.resultHint,
              { color: colors.mutedForeground },
            ]}
          >
            {normalizedQuery
              ? t('loaded_items_hint')
              : category}
          </Text>
        </View>
      </View>

      {/* Channel list */}
      <FlatList
        data={filtered}
        key={`channels-grid-${columnCount}`}
        numColumns={columnCount}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={Keyboard.dismiss}
        onEndReached={() => requestMore(false)}
        onEndReachedThreshold={0.5}
        removeClippedSubviews
        windowSize={7}
        maxToRenderPerBatch={16}
        updateCellsBatchingPeriod={45}
        initialNumToRender={16}
        contentContainerStyle={{
          paddingHorizontal: width >= 850 ? 22 : 14,
          paddingTop: 12,
          paddingBottom: insets.bottom + 28,
          gap: 14,
          flexGrow: 1,
        }}
        columnWrapperStyle={styles.channelColumns}
        ListHeaderComponent={
          !normalizedQuery ? (
            <View style={styles.filtersWrapper}>
              <View style={styles.filtersHeader}>
                <View style={styles.filtersTitleWrap}>
                  <View
                    style={[
                      styles.sectionMark,
                      { backgroundColor: colors.primary },
                    ]}
                  />

                  <Text
                    style={[
                      styles.filtersTitle,
                      { color: colors.foreground },
                    ]}
                  >
                    التصنيفات
                  </Text>
                </View>

                <Text
                  style={[
                    styles.filtersCount,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {categories.length - 1}
                </Text>
              </View>

              <FlatList
                data={categories}
                horizontal
                inverted
                keyExtractor={(item) => item}
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.filters}
                renderItem={({ item, index }) => (
                  <CategoryFilterPill
                    grid={grid}
                    index={index}
                    item={item}
                    active={category === item}
                    onPress={() => {
                      Keyboard.dismiss();
                      setCategory(item);
                    }}
                  />
                )}
              />
            </View>
          ) : null
        }
        ListFooterComponent={
          hasMore.channels &&
          !loading &&
          !lastError &&
          !normalizedQuery ? (
            <Pressable
              onPress={() => requestMore(true)}
              focusable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.more,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
                pressed && styles.pressed,
              ]}
            >
              {loadingMore === 'channels' ? (
                <ActivityIndicator
                  size="small"
                  color={colors.primary}
                />
              ) : (
                <>
                  <Feather
                    name="plus-circle"
                    size={17}
                    color={colors.primary}
                  />

                  <Text
                    style={[
                      styles.moreText,
                      { color: colors.primary },
                    ]}
                  >
                    {t('load_more')}
                  </Text>
                </>
              )}
            </Pressable>
          ) : null
        }
        renderItem={({ item, index }) => {
          const row = Math.floor(index / columnCount);
          const col = index % columnCount;

          return (
            <View style={styles.channelCell}>
              <ChannelCard
                channel={item}
                variant="grid"
                onPress={() => {
                  router.push({
                    pathname: '/player',
                    params: {
                      title: item.name,
                      url: item.streamUrl,
                      kind: 'live',
                      channelId: item.id,
                    },
                  });
                }}
                focusRef={grid.setRef(row, col)}
                focusProps={grid.focusProps(row, col)}
              />
            </View>
          );
        }}
        ListEmptyComponent={emptyState}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  top: {
    paddingHorizontal: 20,
    paddingTop: 13,
    paddingBottom: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 11,
  },

  titleIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  titleTextWrap: {
    alignItems: 'flex-end',
    gap: 3,
  },

  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
    letterSpacing: 1.4,
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
  },

  back: {
    width: 43,
    height: 43,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  guideButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 43,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },

  guideButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  search: {
    marginHorizontal: 20,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 15,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 11,
  },

  input: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingVertical: 0,
  },

  clearButton: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },

  resultRow: {
    marginHorizontal: 22,
    marginTop: 15,
    marginBottom: 4,
    minHeight: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  resultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },

  resultCount: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  resultRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  resultHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },

  filtersWrapper: {
    paddingBottom: 4,
  },

  filtersHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 3,
  },

  filtersTitleWrap: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },

  sectionMark: {
    width: 3,
    height: 15,
    borderRadius: 3,
  },

  filtersTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  filtersCount: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },

  filters: {
    gap: 9,
    paddingBottom: 16,
    paddingTop: 3,
    paddingHorizontal: 3,
  },

  filter: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 39,
    justifyContent: 'center',
  },

  filterFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    elevation: 8,
  },

  filterText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  channelColumns: {
    gap: 12,
  },

  channelCell: {
    flex: 1,
    minWidth: 0,
  },

  empty: {
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    paddingHorizontal: 20,
    lineHeight: 21,
  },

  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingTop: 65,
  },

  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  more: {
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 9,
    minHeight: 49,
    paddingVertical: 12,
    marginTop: 10,
  },

  retry: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  moreText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
});
