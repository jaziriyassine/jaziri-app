
import React, { useEffect, useMemo, useState } from 'react';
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

function CategoryFilterPill({
  grid,
  index,
  item,
  active,
  onPress,
}: {
  grid: FocusGrid;
  index: number;
  item: string;
  active: boolean;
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
        styles.filter,
        {
          backgroundColor: active ? colors.primary : colors.card,
          borderColor: active ? colors.primary : colors.border,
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

  const [category, setCategory] = useState('الكل');
  const [query, setQuery] = useState('');

  const grid = useFocusGrid('channels-list');

  useGlobalRemoteShortcuts({ guide: true });

  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  const categories = useMemo(() => {
    const importedNames = Object.values(categoryNames)
      .map((name) => String(name).trim())
      .filter(Boolean);

    const channelNames = channels
      .map((item) => item.category.trim())
      .filter(Boolean);

    const available =
      importedNames.length > 0
        ? importedNames
        : channelNames;

    return ['الكل', ...Array.from(new Set(available))];
  }, [categoryNames, channels]);

  useEffect(() => {
    if (!categories.includes(category)) {
      setCategory('الكل');
    }
  }, [categories, category]);

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (normalizedQuery) {
      return channels.filter((item) =>
        `${item.name} ${item.category}`
          .toLowerCase()
          .includes(normalizedQuery)
      );
    }

    return category === 'الكل'
      ? channels
      : channels.filter(
          (item) => item.category === category
        );
  }, [category, channels, normalizedQuery]);

  const columnCount =
    width >= 1600 ? 6 :
    width >= 1200 ? 5 :
    width >= 850 ? 4 :
    width >= 540 ? 3 : 2;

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
      <ActivityIndicator color={colors.primary} />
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
      <Text
        style={[
          styles.empty,
          { color: colors.destructive },
        ]}
      >
        {lastError}
      </Text>

      <Pressable
        onPress={() => void refreshCatalog()}
        style={[
          styles.retry,
          { backgroundColor: colors.primary },
        ]}
      >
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
      <View style={styles.top}>
        <Pressable
          onPress={() => router.back()}
          style={[
            styles.back,
            { backgroundColor: colors.card },
          ]}
          focusable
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

        <Pressable
          onPress={() => router.push('/guide')}
          accessibilityLabel={t('guide_open')}
          focusable
          style={[
            styles.guideButton,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Feather
            name="list"
            size={16}
            color={colors.primary}
          />
          <Text
            style={[
              styles.guideButtonText,
              { color: colors.primary },
            ]}
          >
            {t('guide_open')}
          </Text>
        </Pressable>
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
          placeholder={t('channels_search_placeholder')}
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={t('channels_search_placeholder')}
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

      <View style={styles.resultRow}>
        <Text
          style={[
            styles.resultCount,
            { color: colors.foreground },
          ]}
        >
          {normalizedQuery
            ? `${filtered.length} ${t('result_count')}`
            : `${filtered.length} ${t('channel_unit')}`}
        </Text>

        <Text
          style={[
            styles.resultHint,
            { color: colors.mutedForeground },
          ]}
        >
          تصفّح حسب الفئة
        </Text>
      </View>

      <FlatList
        data={filtered}
        key={`channels-grid-${columnCount}`}
        numColumns={columnCount}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={Keyboard.dismiss}
        removeClippedSubviews
        windowSize={7}
        maxToRenderPerBatch={16}
        updateCellsBatchingPeriod={45}
        initialNumToRender={16}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: insets.bottom + 28,
          gap: 14,
          flexGrow: 1,
        }}
        columnWrapperStyle={styles.channelColumns}
        ListHeaderComponent={
          normalizedQuery ? null : (
            <FlatList
              data={categories}
              horizontal
              inverted
              keyExtractor={(item) => item}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filters}
              renderItem={({ item, index }) => (
                <CategoryFilterPill
                  grid={grid}
                  index={index}
                  item={item}
                  active={category === item}
                  onPress={() => setCategory(item)}
                />
              )}
            />
          )
        }
        ListFooterComponent={
          hasMore.channels &&
          !loading &&
          !lastError &&
          !normalizedQuery ? (
            <Pressable
              onPress={() => loadMore('channels')}
              focusable
              style={[
                styles.more,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              {loadingMore === 'channels' ? (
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
            <View style={styles.channelCell}>
              <ChannelCard
                channel={item}
                variant="grid"
                onPress={() =>
                  router.push({
                    pathname: '/player',
                    params: {
                      title: item.name,
                      url: item.streamUrl,
                      kind: 'live',
                      channelId: item.id,
                    },
                  })
                }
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
  root: { flex: 1 },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  guideButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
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
  resultRow: {
    marginHorizontal: 22,
    marginTop: 13,
    marginBottom: 2,
    minHeight: 19,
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
  filters: {
    gap: 8,
    paddingBottom: 17,
    paddingTop: 2,
  },
  filter: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  filterFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  filterText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  channelColumns: { gap: 10 },
  channelCell: {
    flex: 1,
    minWidth: 0,
  },
  empty: {
    textAlign: 'center',
    paddingTop: 70,
    fontFamily: 'Inter_400Regular',
  },
  emptyState: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 65,
  },
  more: {
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    paddingVertical: 12,
    marginTop: 8,
  },
  retry: {
    borderRadius: 11,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  moreText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
});
