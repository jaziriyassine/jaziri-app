import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, ViewToken } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { getXtreamConfig } from '@/data/firebase';
import { fetchShortEpg, isEpgProgramLive, formatEpgTimeRange, type EpgProgram } from '@/utils/epg';
import { InputManager } from '@/utils/tv/InputManager';
import { useRowFocus } from '@/utils/tv/FocusManager';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import type { Channel } from '@/data/catalog';

// كل خانة برنامج تُرسم بعرض يتناسب مع مدتها (دقيقة لكل بكسل)، بحد أدنى للعرض
// حتى تبقى العناوين القصيرة قابلة للقراءة على شاشات التلفزيون البعيدة.
const PIXELS_PER_MINUTE = 3.6;
const MIN_BLOCK_WIDTH = 130;
// عدد برامج نطلبها لكل قناة (يغطي غالبًا ما تبقى من اليوم الحالي عبر get_short_epg).
const EPG_FETCH_LIMIT = 8;

type EpgState = 'loading' | 'empty' | EpgProgram[];

function blockWidth(program: EpgProgram): number {
  const minutes = Math.max(1, (program.end.getTime() - program.start.getTime()) / 60000);
  return Math.max(MIN_BLOCK_WIDTH, Math.round(minutes * PIXELS_PER_MINUTE));
}

function ProgramBlock({
  program, live, focusRef, focusProps, onPress,
}: {
  program: EpgProgram;
  live: boolean;
  focusRef: (node: unknown) => void;
  focusProps: Record<string, number>;
  onPress: () => void;
}) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();
  const now = Date.now();
  const progressPct = live
    ? Math.min(100, Math.max(0, ((now - program.start.getTime()) / (program.end.getTime() - program.start.getTime())) * 100))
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
        { width: blockWidth(program), backgroundColor: live ? colors.primary : colors.card, borderColor: focused ? colors.primary : colors.border },
        focused && styles.blockFocused,
      ]}
    >
      <Text numberOfLines={1} style={[styles.blockTitle, { color: live ? colors.primaryForeground : colors.foreground }]}>
        {program.title}
      </Text>
      <Text style={[styles.blockTime, { color: live ? colors.primaryForeground : colors.mutedForeground }]}>
        {formatEpgTimeRange(program)}
      </Text>
      {live ? (
        <View style={[styles.progressTrack, { backgroundColor: 'rgba(0,0,0,0.22)' }]}>
          <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: colors.primaryForeground }]} />
        </View>
      ) : null}
    </Pressable>
  );
}

function GuideChannelRow({
  channel, state, onOpenChannel,
}: {
  channel: Channel;
  state: EpgState | undefined;
  onOpenChannel: (channel: Channel) => void;
}) {
  const colors = useColors();
  const { t } = useLanguage();
  const row = useRowFocus();

  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Pressable onPress={() => onOpenChannel(channel)} style={[styles.channelChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text numberOfLines={1} style={[styles.channelName, { color: colors.foreground }]}>{channel.name}</Text>
        <Text numberOfLines={1} style={[styles.channelCategory, { color: colors.mutedForeground }]}>{channel.category}</Text>
      </Pressable>
      <View style={styles.timelineWrap}>
        {state === 'loading' || state === undefined ? (
          <View style={styles.timelineLoading}><ActivityIndicator size="small" color={colors.primary} /></View>
        ) : state === 'empty' ? (
          <Text style={[styles.noData, { color: colors.mutedForeground }]}>{t('guide_no_data')}</Text>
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
  const { t } = useLanguage();
  const { channels } = useApp();
  const [epgByChannel, setEpgByChannel] = useState<Record<string, EpgState>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => InputManager.pushBackHandler(() => {
    router.back();
    return true;
  }), []);

  const loadEpgFor = useCallback((channelId: string) => {
    if (inFlightRef.current.has(channelId) || epgByChannel[channelId]) return;
    inFlightRef.current.add(channelId);
    setEpgByChannel((current) => ({ ...current, [channelId]: 'loading' }));
    void fetchShortEpg(getXtreamConfig(), channelId, EPG_FETCH_LIMIT).then((programs) => {
      inFlightRef.current.delete(channelId);
      setEpgByChannel((current) => ({ ...current, [channelId]: programs.length ? programs : 'empty' }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epgByChannel]);

  // نجلب دليل البرامج فقط للقنوات الظاهرة فعليًا على الشاشة (وهامش بسيط حولها)
  // بدل تحميل كل القنوات دفعة واحدة، حتى لا نُجمّد الواجهة أو نُثقل السيرفر.
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    viewableItems.forEach((viewable) => {
      const channel = viewable.item as Channel;
      if (channel?.id) loadEpgFor(channel.id);
    });
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;

  const openChannel = useCallback((channel: Channel) => {
    router.push({ pathname: '/player', params: { title: channel.name, url: channel.streamUrl, kind: 'live', channelId: channel.id } });
  }, []);

  const closeFocus = useFocusHighlight();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable
          focusable
          onFocus={closeFocus.onFocus}
          onBlur={closeFocus.onBlur}
          onPress={() => router.back()}
          style={[styles.back, { backgroundColor: colors.card, borderColor: closeFocus.focused ? colors.primary : 'transparent' }]}
        >
          <Feather name="arrow-right" size={21} color={colors.foreground} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>{t('guide_eyebrow')}</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>{t('guide_title')}</Text>
        </View>
      </View>
      <FlatList
        data={channels}
        keyExtractor={(item) => item.id}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => (
          <GuideChannelRow channel={item} state={epgByChannel[item.id]} onOpenChannel={openChannel} />
        )}
        ListEmptyComponent={<Text style={[styles.noData, { color: colors.mutedForeground, textAlign: 'center', marginTop: 40 }]}>{t('guide_loading')}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 40, height: 40, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  titleWrap: { flex: 1, alignItems: 'flex-end' },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.6 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 19 },
  row: { flexDirection: 'row-reverse', alignItems: 'stretch', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, gap: 10, minHeight: 74 },
  channelChip: { width: 110, borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center', gap: 3 },
  channelName: { fontFamily: 'Inter_600SemiBold', fontSize: 12, textAlign: 'right' },
  channelCategory: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  timelineWrap: { flex: 1, justifyContent: 'center' },
  timelineLoading: { height: 58, alignItems: 'center', justifyContent: 'center' },
  timelineContent: { gap: 8, paddingHorizontal: 2 },
  noData: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  block: { minHeight: 58, borderRadius: 12, borderWidth: 2, paddingHorizontal: 10, paddingVertical: 7, justifyContent: 'center', gap: 3, overflow: 'hidden' },
  blockFocused: { transform: [{ scale: 1.03 }], shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 7 },
  blockTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 12, textAlign: 'right' },
  blockTime: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  progressTrack: { height: 3, borderRadius: 2, marginTop: 2, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2 },
});
