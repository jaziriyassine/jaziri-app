import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  ActivityIndicator,
  Alert,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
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
import { InputManager } from '@/utils/tv/InputManager';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

import {
  fetchDailyMatches,
  groupMatchesByLeague,
  isFinishedStatus,
  isLiveStatus,
  resolveChannelByName,
} from '@/utils/sports/externalMatches';

import type { ExternalMatch, LeagueGroup } from '@/utils/sports/types';

function MatchCard({
  match,
  channels,
  onOpen,
  t,
}: {
  match: ExternalMatch;
  channels: ReturnType<typeof useApp>['channels'];
  onOpen: (match: ExternalMatch) => void;
  t: (key: any) => string;
}) {
  const colors = useColors();

  const { focused, onFocus, onBlur } = useFocusHighlight();

  // البحث عن قناة IPTV المطابقة لقناة المباراة
  const resolved = useMemo(
    () => resolveChannelByName(match.channel, channels),
    [match.channel, channels],
  );

  const live = isLiveStatus(match.status);
  const finished = isFinishedStatus(match.status);

  const statusColor = live
    ? colors.primary
    : finished
      ? colors.mutedForeground
      : colors.accent;

  const statusBg = live
    ? colors.primary
    : finished
      ? colors.muted
      : colors.accent;

  return (
    <Pressable
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={() => onOpen(match)}
      accessibilityRole="button"
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: focused ? colors.primary : colors.border,
        },
        focused && {
          shadowColor: colors.primary,
        },
      ]}
    >
      <View style={styles.cardTop}>
        <View
          style={[
            styles.status,
            {
              backgroundColor:
                live || finished
                  ? statusBg
                  : `${statusColor}22`,
            },
          ]}
        >
          <Text
            style={[
              styles.statusText,
              {
                color: live
                  ? colors.primaryForeground
                  : finished
                    ? colors.foreground
                    : colors.accent,
              },
            ]}
            numberOfLines={1}
          >
            {match.status || t('match_unknown')}
          </Text>
        </View>

        <Text
          style={[
            styles.time,
            {
              color: colors.foreground,
            },
          ]}
        >
          {match.time}
        </Text>
      </View>

      <View style={styles.teams}>
        <Text
          style={[
            styles.teamName,
            {
              color: colors.foreground,
            },
          ]}
          numberOfLines={2}
        >
          {match.homeTeam}
        </Text>

        <Text
          style={[
            styles.vs,
            {
              color: colors.mutedForeground,
            },
          ]}
        >
          VS
        </Text>

        <Text
          style={[
            styles.teamName,
            {
              color: colors.foreground,
            },
          ]}
          numberOfLines={2}
        >
          {match.awayTeam}
        </Text>
      </View>

      <View
        style={[
          styles.infoRow,
          {
            borderTopColor: colors.border,
          },
        ]}
      >
        <View style={styles.infoItem}>
          <Feather
            name="tv"
            size={14}
            color={
              resolved
                ? colors.primary
                : colors.mutedForeground
            }
          />

          <Text
            style={[
              styles.infoText,
              {
                color: resolved
                  ? colors.primary
                  : colors.mutedForeground,
              },
            ]}
            numberOfLines={1}
          >
            {resolved ? resolved.name : (match.channel || t('match_no_channel'))}
          </Text>
        </View>

        <View style={styles.infoItem}>
          <Feather
            name="mic"
            size={14}
            color={colors.mutedForeground}
          />

          <Text
            style={[
              styles.infoText,
              {
                color: colors.mutedForeground,
              },
            ]}
            numberOfLines={1}
          >
            {match.commentator ||
              t('match_no_commentator')}
          </Text>
        </View>
      </View>

      {resolved ? (
        <View style={styles.watchRow}>
          <Feather name="play-circle" size={15} color={colors.primary} />
          <Text
            style={[
              styles.watchHint,
              {
                color: colors.primary,
              },
            ]}
          >
            {t('match_watch')} · {resolved.name}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function MatchDayScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useLanguage();

  const {
    channels,
    session,
    booting,
  } = useApp();

  const [groups, setGroups] = useState<LeagueGroup[]>([]);

  const [meta, setMeta] = useState<{
    lastUpdated: string;
    total: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // حماية الشاشة الحالية
  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  // زر الرجوع الخاص بالريموت
  useEffect(
    () =>
      InputManager.pushBackHandler(() => {
        router.back();
        return true;
      }),
    [],
  );

  // تحميل مباريات اليوم من GitHub API
  const load = useCallback(
    async (force = false) => {
      if (force) {
        setRefreshing(true);
      }

      setError('');

      try {
        const data = await fetchDailyMatches({
          force,
        });

        setGroups(
          groupMatchesByLeague(data.matches),
        );

        setMeta({
          lastUpdated: data.lastUpdated,
          total: data.totalMatches,
        });
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : t('match_error'),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t],
  );

  // تحميل تلقائي عند فتح الشاشة
  useEffect(() => {
    void load();
  }, [load]);

  // فتح المباراة على قناة IPTV المطابقة
  const openMatch = useCallback(
    (match: ExternalMatch) => {
      const resolved = resolveChannelByName(
        match.channel,
        channels,
      );

      if (resolved?.streamUrl) {
        router.push({
          pathname: '/player',
          params: {
            title: resolved.name,
            url: resolved.streamUrl,
            kind: 'live',
            channelId: resolved.id,
          },
        });
        return;
      }

      Alert.alert(
        t('match_channel'),
        match.channel ? `${t('match_no_channel')}: ${match.channel}` : t('match_no_channel'),
      );
    },
    [channels],
  );

  const sections = useMemo(
    () =>
      groups.map((group) => ({
        title: group.league,
        data: group.matches,
      })),
    [groups],
  );

  if (booting || !session) {
    return (
      <View
        style={[
          styles.center,
          {
            backgroundColor: colors.background,
          },
        ]}
      >
        <ActivityIndicator
          color={colors.primary}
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
          paddingTop: insets.top + ((Platform.isTV || width >= 900) ? 86 : 12),
          paddingLeft: 0,
          paddingBottom: 78,
        },
      ]}
    >
      <AppSidebar active="match-day" />
      <View style={styles.header}>
        <Pressable
          focusable
          onPress={() => router.back()}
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

        <View style={styles.headerText}>
          <Text
            style={[
              styles.eyebrow,
              {
                color: colors.primary,
              },
            ]}
          >
            {t('match_eyebrow')}
          </Text>

          <Text
            style={[
              styles.title,
              {
                color: colors.foreground,
              },
            ]}
          >
            {t('match_title')}
          </Text>
        </View>

        <Pressable
          focusable
          onPress={() => void load(true)}
          style={[
            styles.refresh,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Feather
            name="refresh-cw"
            size={17}
            color={colors.primary}
          />
        </Pressable>
      </View>

      {meta && !loading && !error ? (
        <View style={styles.metaRow}>
          <Text
            style={[
              styles.metaText,
              {
                color: colors.mutedForeground,
              },
            ]}
          >
            {t('match_total')}: {meta.total}
          </Text>

          {meta.lastUpdated ? (
            <Text
              style={[
                styles.metaText,
                {
                  color: colors.mutedForeground,
                },
              ]}
              numberOfLines={1}
            >
              {t('match_last_updated')}:{' '}
              {meta.lastUpdated}
            </Text>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            color={colors.primary}
          />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Feather
            name="wifi-off"
            size={30}
            color={colors.destructive}
          />

          <Text
            style={[
              styles.emptyText,
              {
                color: colors.destructive,
              },
            ]}
          >
            {error}
          </Text>

          <Pressable
            focusable
            onPress={() => void load(true)}
            style={[
              styles.retry,
              {
                backgroundColor: colors.primary,
              },
            ]}
          >
            <Text
              style={{
                color: colors.primaryForeground,
              }}
            >
              {t('retry')}
            </Text>
          </Pressable>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled
          contentContainerStyle={{
            padding: 20,
            paddingBottom: insets.bottom + 25,
            gap: 12,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          renderSectionHeader={({ section }) => (
            <View
              style={[
                styles.sectionHeader,
                {
                  backgroundColor:
                    colors.background,
                },
              ]}
            >
              <Text
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.foreground,
                  },
                ]}
                numberOfLines={1}
              >
                {section.title}
              </Text>

              <View
                style={[
                  styles.sectionCount,
                  {
                    backgroundColor: colors.muted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sectionCountText,
                    {
                      color:
                        colors.mutedForeground,
                    },
                  ]}
                >
                  {section.data.length}
                </Text>
              </View>
            </View>
          )}
          renderItem={({ item }) => (
            <MatchCard
              match={item}
              channels={channels}
              onOpen={openMatch}
              t={t}
            />
          )}
          ItemSeparatorComponent={() => (
            <View style={{ height: 10 }} />
          )}
          SectionSeparatorComponent={() => (
            <View style={{ height: 6 }} />
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Feather
                name="calendar"
                size={32}
                color={colors.primary}
              />

              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: colors.foreground,
                  },
                ]}
              >
                {t('match_empty')}
              </Text>

              <Text
                style={[
                  styles.emptyText,
                  {
                    color:
                      colors.mutedForeground,
                  },
                ]}
              >
                {t('match_empty_hint')}
              </Text>
            </View>
          }
          ListFooterComponent={
            sections.length ? (
              <Text
                style={[
                  styles.pullHint,
                  {
                    color:
                      colors.mutedForeground,
                  },
                ]}
              >
                {t('match_pull_hint')}
              </Text>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 12,
  },

  back: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  refresh: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerText: {
    flex: 1,
    alignItems: 'flex-end',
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

  metaRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 10,
    gap: 10,
  },

  metaText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    flexShrink: 1,
  },

  sectionHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 10,
  },

  sectionTitle: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },

  sectionCount: {
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    alignItems: 'center',
  },

  sectionCountText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },

  cardTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  status: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '65%',
  },

  statusText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  time: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },

  teams: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  teamName: {
    flex: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    textAlign: 'center',
  },

  vs: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    paddingHorizontal: 6,
  },

  infoRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },

  infoItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },

  infoText: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },

  watchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },

  watchHint: {
    textAlign: 'right',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  emptyTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    textAlign: 'center',
  },

  emptyText: {
    maxWidth: 520,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 19,
  },

  retry: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },

  pullHint: {
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    paddingTop: 6,
  },
});

