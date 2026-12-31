
import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { readWatched } from '@/utils/watched';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/context/AppContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

import type { Episode, Series } from '@/data/catalog';

function SeasonButton({
  number,
  active,
  onPress,
}: {
  number: number;
  active: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();

  return (
    <Pressable
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.season,
        {
          backgroundColor: active ? colors.primary : colors.card,
          borderColor: active ? colors.primary : colors.border,
        },
        focused && [
          styles.focused,
          {
            borderColor: colors.primary,
            shadowColor: colors.primary,
          },
        ],
      ]}
    >
      <Text
        style={[
          styles.seasonText,
          {
            color: active
              ? colors.primaryForeground
              : colors.foreground,
          },
        ]}
      >
        الموسم {number}
      </Text>
    </Pressable>
  );
}

function EpisodeCard({
  episode,
  onPress,
}: {
  episode: Episode;
  onPress: () => void;
}) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();

  return (
    <Pressable
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`تشغيل ${episode.title}`}
      style={({ pressed }) => [
        styles.episode,
        {
          backgroundColor: colors.card,
          borderColor: focused ? colors.primary : colors.border,
        },
        focused && [
          styles.episodeFocused,
          { shadowColor: colors.primary },
        ],
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.episodePlay,
          { backgroundColor: colors.primary },
        ]}
      >
        <Feather
          name="play"
          size={17}
          color={colors.primaryForeground}
        />
      </View>

      <View style={styles.episodeMeta}>
        <Text
          numberOfLines={1}
          style={[
            styles.episodeName,
            { color: colors.foreground },
          ]}
        >
          {episode.title}
        </Text>

        <Text
          style={[
            styles.episodeSub,
            { color: colors.mutedForeground },
          ]}
        >
          الحلقة {episode.number}
          {'  •  '}
          {episode.duration ?? '--'} دقيقة
        </Text>
      </View>

      <Feather
        name="chevron-left"
        size={19}
        color={colors.mutedForeground}
      />
    </Pressable>
  );
}

export default function SeriesDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const { id } = useLocalSearchParams<{ id: string }>();

  const { getSeries } = useApp();
  const { getContinueWatching } = useLibrary();

  const [series, setSeries] = useState<Series>();
  const [season, setSeason] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [watched, setWatched] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      void readWatched().then(setWatched);
    }, [])
  );

  const loadSeries = useCallback(async () => {
    setLoading(true);
    setError(false);
    setSeries(undefined);

    try {
      const value = await getSeries(String(id));

      if (!value) {
        setError(true);
        return;
      }

      setSeries(value);
      setSeason(value.seasons[0]?.number ?? 0);
    } catch (err) {
      console.warn('Series loading failed:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [getSeries, id]);

  useEffect(() => {
    void loadSeries();
  }, [loadSeries]);

  const selected = series?.seasons.find(
    (item) => item.number === season
  ) ?? series?.seasons[0];

  const playEpisode = (episode: Episode) => {
    if (!series) return;

    const continueKey = `${series.id}:${episode.id}`;
    const progress = getContinueWatching(continueKey);

    router.push({
      pathname: '/player',
      params: {
        title: `${series.title} — ${episode.title}`,
        url: episode.videoUrl,
        kind: 'episode',
        seriesId: series.id,
        seriesTitle: series.title,
        episodeId: episode.id,
        continueKey,
        resumeSeconds: progress
          ? String(Math.floor(progress.positionSeconds))
          : undefined,
      },
    });
  };

  if (loading) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator
          color={colors.primary}
          size="large"
        />
        <Text
          style={[
            styles.loadingText,
            { color: colors.mutedForeground },
          ]}
        >
          جاري تحميل المسلسل...
        </Text>
      </View>
    );
  }

  if (error || !series) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background },
        ]}
      >
        <Feather
          name="alert-circle"
          size={38}
          color={colors.destructive}
        />

        <Text
          style={[
            styles.errorText,
            { color: colors.foreground },
          ]}
        >
          تعذر تحميل بيانات المسلسل
        </Text>

        <Pressable
          focusable
          onPress={() => void loadSeries()}
          style={[
            styles.retry,
            { backgroundColor: colors.primary },
          ]}
        >
          <Feather
            name="refresh-cw"
            size={16}
            color={colors.primaryForeground}
          />
          <Text
            style={[
              styles.retryText,
              { color: colors.primaryForeground },
            ]}
          >
            إعادة المحاولة
          </Text>
        </Pressable>

        <Pressable
          focusable
          onPress={() => router.back()}
          style={styles.backError}
        >
          <Text style={{ color: colors.mutedForeground }}>
            رجوع
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.background },
      ]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + 30,
        }}
      >
        {/* Poster */}
        <View style={styles.art}>
          <Image
            source={
              series.posterUrl &&
              series.posterUrl !== 'local://poster'
                ? { uri: series.posterUrl }
                : require('../../assets/images/poster.jpg')
            }
            style={styles.artImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={200}
          />

          <LinearGradient
            colors={[
              'rgba(8,11,22,0.05)',
              'rgba(8,11,22,0.25)',
              colors.background,
            ]}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />

          <Pressable
            focusable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            style={[
              styles.back,
              {
                top: insets.top + 12,
                backgroundColor: 'rgba(8,11,22,0.78)',
              },
            ]}
          >
            <Feather
              name="arrow-right"
              size={21}
              color="#FFFFFF"
            />
          </Pressable>

          <View style={styles.artLabel}>
            <View style={styles.seriesBadge}>
              <Feather
                name="tv"
                size={12}
                color="#FFFFFF"
              />
              <Text style={styles.seriesBadgeText}>
                مسلسل
              </Text>
            </View>
          </View>
        </View>

        {/* Information */}
        <View style={styles.content}>
          <Text
            style={[
              styles.kicker,
              { color: colors.primary },
            ]}
          >
            SERIES
          </Text>

          <Text
            style={[
              styles.title,
              { color: colors.foreground },
            ]}
          >
            {series.title}
          </Text>

          <View style={styles.metaRow}>
            <Text
              style={[
                styles.genre,
                { color: colors.mutedForeground },
              ]}
            >
              {series.genre}
            </Text>

            <View
              style={[
                styles.metaDot,
                { backgroundColor: colors.primary },
              ]}
            />

            <Text
              style={[
                styles.genre,
                { color: colors.mutedForeground },
              ]}
            >
              {series.seasons.length} مواسم
            </Text>
          </View>

          {series.description ? (
            <Text
              style={[
                styles.description,
                { color: colors.mutedForeground },
              ]}
            >
              {series.description}
            </Text>
          ) : null}

          {/* Seasons */}
          <View style={styles.sectionHeader}>
            <Text
              style={[
                styles.sectionHint,
                { color: colors.mutedForeground },
              ]}
            >
              اختر الموسم
            </Text>

            <Text
              style={[
                styles.sectionTitle,
                { color: colors.foreground },
              ]}
            >
              المواسم
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.seasons, { flexDirection: 'row-reverse' }]}
          >
            {series.seasons.map((item) => (
              <SeasonButton
                key={item.number}
                number={item.number}
                active={item.number === season}
                onPress={() => setSeason(item.number)}
              />
            ))}
          </ScrollView>

          {/* Episodes */}
          <View style={styles.episodesHeader}>
            <View style={styles.episodeCount}>
              <Text
                style={[
                  styles.episodeCountText,
                  { color: colors.primary },
                ]}
              >
                {selected?.episodes.length ?? 0}
              </Text>
            </View>

            <View style={styles.episodesTitleWrap}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.foreground },
                ]}
              >
                الحلقات
              </Text>

              <Text
                style={[
                  styles.sectionHint,
                  { color: colors.mutedForeground },
                ]}
              >
                الموسم {selected?.number ?? season}
              </Text>
            </View>
          </View>

          {selected?.episodes.length ? (
            <View style={styles.episodes}>
              {selected.episodes.map((episode) => (
                <View key={episode.id}>
                  <EpisodeCard
                    episode={episode}
                    onPress={() => playEpisode(episode)}
                  />
                  {(() => {
                    const key = `${series?.id}:${episode.id}`;
                    if (watched.includes(key)) {
                      return <Text style={{ color: colors.primary }}>✓ تمت المشاهدة</Text>;
                    }
                    const item = getContinueWatching(key);
                    if (!item?.durationSeconds) return null;
                    const percent = Math.min(100, (item.positionSeconds / item.durationSeconds) * 100);
                    return (
                      <View style={{ height: 3, backgroundColor: colors.border }}>
                        <View style={{ height: 3, width: `${percent}%`, backgroundColor: colors.primary }} />
                      </View>
                    );
                  })()}
                </View>
              ))}
            </View>
          ) : (
            <View
              style={[
                styles.emptyEpisodes,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <Feather
                name="film"
                size={28}
                color={colors.mutedForeground}
              />

              <Text
                style={[
                  styles.emptyText,
                  { color: colors.mutedForeground },
                ]}
              >
                لا توجد حلقات لهذا الموسم
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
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
    gap: 15,
    padding: 25,
  },

  loadingText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },

  errorText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    textAlign: 'center',
  },

  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 13,
  },

  retryText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  backError: {
    padding: 12,
  },

  art: {
    height: 330,
    overflow: 'hidden',
  },

  artImage: {
    ...StyleSheet.absoluteFillObject,
  },

  back: {
    position: 'absolute',
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  artLabel: {
    position: 'absolute',
    bottom: 38,
    right: 22,
  },

  seriesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(8,11,22,0.78)',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },

  seriesBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  content: {
    paddingHorizontal: 20,
    marginTop: -22,
    gap: 13,
  },

  kicker: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 2,
    textAlign: 'right',
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 29,
    textAlign: 'right',
  },

  metaRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 9,
  },

  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },

  genre: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },

  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 23,
    textAlign: 'right',
    marginTop: 3,
  },

  sectionHeader: {
    marginTop: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    textAlign: 'right',
  },

  sectionHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'right',
  },

  seasons: {
    gap: 9,
    paddingVertical: 10,
    paddingHorizontal: 3,
  },

  season: {
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 17,
    paddingVertical: 11,
    minHeight: 42,
    justifyContent: 'center',
  },

  seasonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  focused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 7,
  },

  episodesHeader: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  episodesTitleWrap: {
    alignItems: 'flex-end',
    gap: 4,
  },

  episodeCount: {
    minWidth: 35,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(0,180,160,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  episodeCountText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  episodes: {
    gap: 10,
    marginTop: 2,
  },

  episode: {
    minHeight: 76,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },

  episodeFocused: {
    borderWidth: 2,
    transform: [{ scale: 1.015 }],
    shadowOpacity: 0.35,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },

  episodePlay: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  episodeMeta: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 6,
    minWidth: 0,
  },

  episodeName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'right',
  },

  episodeSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },

  emptyEpisodes: {
    minHeight: 125,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
  },

  pressed: {
    opacity: 0.78,
  },
});
