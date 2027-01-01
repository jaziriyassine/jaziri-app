
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Platform,
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
  ViewToken,
  useWindowDimensions,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { AppSidebar } from '@/components/AppSidebar';

import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';

import { getXtreamConfig } from '@/data/firebase';

import {
  fetchShortEpg,
  isEpgProgramLive,
  formatEpgTimeRange,
  type EpgProgram,
} from '@/utils/epg';

import { InputManager } from '@/utils/tv/InputManager';
import { useRowFocus } from '@/utils/tv/FocusManager';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

import type { Channel } from '@/data/catalog';

const PIXELS_PER_MINUTE = 3.6;
const MIN_BLOCK_WIDTH = 130;
const EPG_FETCH_LIMIT = 8;

type EpgState = 'loading' | 'empty' | EpgProgram[];

function blockWidth(program: EpgProgram): number {
  const minutes = Math.max(
    1,
    (program.end.getTime() - program.start.getTime()) / 60000
  );

  return Math.max(
    MIN_BLOCK_WIDTH,
    Math.round(minutes * PIXELS_PER_MINUTE)
  );
}

function ProgramBlock({
  program,
  live,
  focusRef,
  focusProps,
  onPress,
}: {
  program: EpgProgram;
  live: boolean;
  focusRef: (node: unknown) => void;
  focusProps: Record<string, number>;
  onPress: () => void;
}) {
  const colors = useColors();

  const {
    focused,
    onFocus,
    onBlur,
  } = useFocusHighlight();

  const now = Date.now();

  const progressPct = live
    ? Math.min(
        100,
        Math.max(
          0,
          (
            (now - program.start.getTime()) /
            (program.end.getTime() - program.start.getTime())
          ) * 100
        )
      )
    : 0;

  return (
    <Pressable
      ref={focusRef as never}
      {...focusProps}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={program.title}
      style={[
        styles.block,
        {
          width: blockWidth(program),
          backgroundColor: live
            ? colors.primary
            : colors.card,
          borderColor: focused
            ? colors.primary
            : colors.border,
        },
        focused && [
          styles.blockFocused,
          { shadowColor: colors.primary },
        ],
      ]}
    >
      {live && (
        <View style={styles.liveLabel}>
          <View style={styles.liveDot} />

          <Text
            style={[
              styles.liveLabelText,
              { color: colors.primaryForeground },
            ]}
          >
            مباشر الآن
          </Text>
        </View>
      )}

      <Text
        numberOfLines={1}
        style={[
          styles.blockTitle,
          {
            color: live
              ? colors.primaryForeground
              : colors.foreground,
          },
        ]}
      >
        {program.title}
      </Text>

      <Text
        style={[
          styles.blockTime,
          {
            color: live
              ? colors.primaryForeground
              : colors.mutedForeground,
          },
        ]}
      >
        {formatEpgTimeRange(program)}
      </Text>

      {live && (
        <View
          style={[
            styles.progressTrack,
            { backgroundColor: 'rgba(0,0,0,0.22)' },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${progressPct}%`,
                backgroundColor: colors.primaryForeground,
              },
            ]}
          />
        </View>
      )}
    </Pressable>
  );
}

function GuideChannelRow({
  channel,
  state,
  onOpenChannel,
}: {
  channel: Channel;
  state: EpgState | undefined;
  onOpenChannel: (channel: Channel) => void;
}) {
  const colors = useColors();
  const { t } = useLanguage();

  const row = useRowFocus();
  const channelFocus = useFocusHighlight();

  return (
    <View
      style={[
        styles.row,
        { borderBottomColor: colors.border },
      ]}
    >
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={`فتح قناة ${channel.name}`}
        onFocus={channelFocus.onFocus}
        onBlur={channelFocus.onBlur}
        onPress={() => onOpenChannel(channel)}
        style={[
          styles.channelChip,
          {
            backgroundColor: colors.card,
            borderColor: channelFocus.focused
              ? colors.primary
              : colors.border,
          },
          channelFocus.focused && [
            styles.channelFocused,
            { shadowColor: colors.primary },
          ],
        ]}
      >
        <View
          style={[
            styles.channelIcon,
            { backgroundColor: colors.background },
          ]}
        >
          <Feather
            name="tv"
            size={17}
            color={colors.primary}
          />
        </View>

        <Text
          numberOfLines={2}
          style={[
            styles.channelName,
            { color: colors.foreground },
          ]}
        >
          {channel.name}
        </Text>

        {!!channel.category && (
          <Text
            numberOfLines={1}
            style={[
              styles.channelCategory,
              { color: colors.mutedForeground },
            ]}
          >
            {channel.category}
          </Text>
        )}

        <View
          style={[
            styles.channelOpen,
            { backgroundColor: colors.background },
          ]}
        >
          <Feather
            name="play"
            size={11}
            color={colors.primary}
          />

          <Text
            style={[
              styles.channelOpenText,
              { color: colors.primary },
            ]}
          >
            تشغيل
          </Text>
        </View>
      </Pressable>

      <View style={styles.timelineWrap}>
        {state === 'loading' || state === undefined ? (
          <View style={styles.timelineLoading}>
            <ActivityIndicator
              size="small"
              color={colors.primary}
            />

            <Text
              style={[
                styles.loadingText,
                { color: colors.mutedForeground },
              ]}
            >
              تحميل البرامج
            </Text>
          </View>
        ) : state === 'empty' ? (
          <View
            style={[
              styles.noDataContainer,
              { backgroundColor: colors.card },
            ]}
          >
            <Feather
              name="calendar"
              size={17}
              color={colors.mutedForeground}
            />

            <Text
              style={[
                styles.noData,
                { color: colors.mutedForeground },
              ]}
            >
              {t('guide_no_data')}
            </Text>
          </View>
        ) : (
          <FlatList
            data={state}
            horizontal
            inverted
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timelineContent}
            renderItem={({ item, index }) => (
              <ProgramBlock
                program={item}
                live={isEpgProgramLive(item)}
                focusRef={row.setRef(index)}
                focusProps={row.focusProps(index)}
                onPress={() => onOpenChannel(channel)}
              />
            )}
          />
        )}
      </View>
    </View>
  );
}

export default function GuideScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const { t } = useLanguage();
  const { channels } = useApp();

  const [epgByChannel, setEpgByChannel] = useState<
    Record<string, EpgState>
  >({});

  const inFlightRef = useRef<Set<string>>(new Set());

  useEffect(
    () =>
      InputManager.pushBackHandler(() => {
        router.back();
        return true;
      }),
    []
  );

  const loadEpgFor = useCallback(
    (channelId: string) => {
      if (
        inFlightRef.current.has(channelId) ||
        epgByChannel[channelId]
      ) {
        return;
      }

      inFlightRef.current.add(channelId);

      setEpgByChannel((current) => ({
        ...current,
        [channelId]: 'loading',
      }));

      void fetchShortEpg(
        getXtreamConfig(),
        channelId,
        EPG_FETCH_LIMIT
      ).then((programs) => {
        inFlightRef.current.delete(channelId);

        setEpgByChannel((current) => ({
          ...current,
          [channelId]: programs.length
            ? programs
            : 'empty',
        }));
      });
    },
    [epgByChannel]
  );

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      viewableItems.forEach((viewable) => {
        const channel = viewable.item as Channel;

        if (channel?.id) {
          loadEpgFor(channel.id);
        }
      });
    }
  ).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 20,
  }).current;

  const openChannel = useCallback((channel: Channel) => {
    router.push({
      pathname: '/player',
      params: {
        title: channel.name,
        url: channel.streamUrl,
        kind: 'live',
        channelId: channel.id,
      },
    });
  }, []);

  const closeFocus = useFocusHighlight();

  const loadedCount = useMemo(
    () =>
      Object.values(epgByChannel).filter(
        (state) => Array.isArray(state) && state.length > 0
      ).length,
    [epgByChannel]
  );

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + ((Platform.isTV || width >= 900) ? 86 : 12),
          paddingLeft: 0,
          paddingBottom: 78,
        },
      ]}
    >
      <AppSidebar active="guide" />
      {/* Header */}
      <View style={styles.top}>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          onFocus={closeFocus.onFocus}
          onBlur={closeFocus.onBlur}
          onPress={() => router.back()}
          style={[
            styles.back,
            {
              backgroundColor: colors.card,
              borderColor: closeFocus.focused
                ? colors.primary
                : colors.border,
            },
            closeFocus.focused && styles.backFocused,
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
            {t('guide_eyebrow')}
          </Text>

          <Text
            style={[
              styles.title,
              { color: colors.foreground },
            ]}
          >
            {t('guide_title')}
          </Text>

          <Text
            style={[
              styles.subtitle,
              { color: colors.mutedForeground },
            ]}
          >
            دليل البرامج التلفزيونية
          </Text>
        </View>

        <View
          style={[
            styles.headerIcon,
            { backgroundColor: colors.card },
          ]}
        >
          <Feather
            name="calendar"
            size={21}
            color={colors.primary}
          />
        </View>
      </View>

      {/* Summary */}
      <View
        style={[
          styles.summary,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.summaryItem}>
          <Feather
            name="tv"
            size={16}
            color={colors.primary}
          />

          <Text
            style={[
              styles.summaryText,
              { color: colors.foreground },
            ]}
          >
            {channels.length} قناة
          </Text>
        </View>

        <View
          style={[
            styles.summaryDivider,
            { backgroundColor: colors.border },
          ]}
        />

        <View style={styles.summaryItem}>
          <View
            style={[
              styles.summaryDot,
              { backgroundColor: colors.primary },
            ]}
          />

          <Text
            style={[
              styles.summaryText,
              { color: colors.mutedForeground },
            ]}
          >
            {loadedCount} دليل محمّل
          </Text>
        </View>
      </View>

      {/* Timeline heading */}
      <View style={styles.timelineHeading}>
        <View style={styles.timelineHeadingRight}>
          <View
            style={[
              styles.sectionMark,
              { backgroundColor: colors.primary },
            ]}
          />

          <Text
            style={[
              styles.timelineHeadingText,
              { color: colors.foreground },
            ]}
          >
            البرامج حسب القناة
          </Text>
        </View>

        <Text
          style={[
            styles.timelineHint,
            { color: colors.mutedForeground },
          ]}
        >
          اختر برنامجاً لفتح القناة
        </Text>
      </View>

      {/* Guide list */}
      <FlatList
        data={channels}
        keyExtractor={(item) => item.id}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        contentContainerStyle={{
          paddingBottom: insets.bottom + 24,
          flexGrow: 1,
        }}
        renderItem={({ item }) => (
          <GuideChannelRow
            channel={item}
            state={epgByChannel[item.id]}
            onOpenChannel={openChannel}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: colors.card },
              ]}
            >
              <Feather
                name="calendar"
                size={28}
                color={colors.mutedForeground}
              />
            </View>

            <Text
              style={[
                styles.noData,
                {
                  color: colors.mutedForeground,
                  textAlign: 'center',
                },
              ]}
            >
              {t('guide_loading')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  top: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },

  back: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
  },

  titleWrap: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 3,
  },

  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
    letterSpacing: 1.5,
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 23,
  },

  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },

  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  summary: {
    marginHorizontal: 20,
    marginBottom: 16,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
  },

  summaryItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 7,
  },

  summaryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  summaryDivider: {
    width: 1,
    height: 19,
  },

  summaryDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },

  timelineHeading: {
    paddingHorizontal: 20,
    paddingBottom: 10,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  timelineHeadingRight: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },

  sectionMark: {
    width: 3,
    height: 16,
    borderRadius: 3,
  },

  timelineHeadingText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  timelineHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  row: {
    flexDirection: 'row-reverse',
    alignItems: 'stretch',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 10,
    minHeight: 100,
  },

  channelChip: {
    width: 116,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },

  channelFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.025 }],
    shadowOpacity: 0.3,
    shadowRadius: 7,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    elevation: 6,
    zIndex: 2,
  },

  channelIcon: {
    width: 29,
    height: 29,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  channelName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },

  channelCategory: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
    textAlign: 'center',
  },

  channelOpen: {
    marginTop: 2,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  channelOpenText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
  },

  timelineWrap: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },

  timelineLoading: {
    height: 65,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  loadingText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  timelineContent: {
    gap: 9,
    paddingHorizontal: 3,
    paddingVertical: 5,
  },

  noDataContainer: {
    minHeight: 58,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  noData: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  block: {
    minHeight: 66,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    justifyContent: 'center',
    gap: 4,
    overflow: 'hidden',
  },

  blockFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.035 }],
    shadowOpacity: 0.4,
    shadowRadius: 9,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    elevation: 8,
    zIndex: 2,
  },

  liveLabel: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },

  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },

  liveLabelText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
  },

  blockTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    textAlign: 'right',
  },

  blockTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },

  progressTrack: {
    height: 4,
    borderRadius: 3,
    marginTop: 3,
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    borderRadius: 3,
  },

  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingTop: 60,
  },

  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
