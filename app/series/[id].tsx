import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import type { Episode, Series } from '@/data/catalog';

export default function SeriesDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getSeries } = useApp();
  const { getContinueWatching } = useLibrary();
  const [series, setSeries] = useState<Series>();
  const [season, setSeason] = useState(0);
  useEffect(() => { void getSeries(String(id)).then((value) => { setSeries(value); setSeason(value?.seasons[0]?.number ?? 0); }); }, [id]);
  if (!series) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  const selected = series.seasons.find((item) => item.number === season) ?? series.seasons[0];

  const playEpisode = (episode: Episode) => {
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
        resumeSeconds: progress ? String(Math.floor(progress.positionSeconds)) : undefined,
      },
    });
  };
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 25 }} showsVerticalScrollIndicator={false}>
        <View style={styles.art}><Image source={series.posterUrl && series.posterUrl !== 'local://poster' ? { uri: series.posterUrl } : require('../../assets/images/poster.jpg')} style={styles.artImage} contentFit="cover" /><LinearGradient colors={['rgba(8,11,22,0.1)', colors.background]} style={StyleSheet.absoluteFill} /><Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: 'rgba(8,11,22,0.75)' }]}><Feather name="arrow-right" size={21} color={colors.foreground} /></Pressable></View>
        <View style={styles.content}><Text style={[styles.kicker, { color: colors.primary }]}>SERIES</Text><Text style={[styles.title, { color: colors.foreground }]}>{series.title}</Text><Text style={[styles.genre, { color: colors.mutedForeground }]}>{series.genre}  •  {series.seasons.length} مواسم</Text><Text style={[styles.description, { color: colors.mutedForeground }]}>{series.description}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seasons}>{series.seasons.map((item) => <Pressable key={item.number} onPress={() => setSeason(item.number)} style={[styles.season, { backgroundColor: item.number === season ? colors.primary : colors.card, borderColor: item.number === season ? colors.primary : colors.border }]}><Text style={[styles.seasonText, { color: item.number === season ? colors.primaryForeground : colors.mutedForeground }]}>الموسم {item.number}</Text></Pressable>)}</ScrollView>
          <Text style={[styles.episodesTitle, { color: colors.foreground }]}>الحلقات</Text>
          <View style={styles.episodes}>{selected?.episodes.map((episode) => <Pressable key={episode.id} onPress={() => playEpisode(episode)} style={({ pressed }) => [styles.episode, { backgroundColor: colors.card, borderColor: colors.border }, pressed && styles.pressed]}><View style={[styles.episodePlay, { backgroundColor: colors.primary }]}><Feather name="play" size={15} color={colors.primaryForeground} fill={colors.primaryForeground} /></View><View style={styles.episodeMeta}><Text style={[styles.episodeName, { color: colors.foreground }]}>{episode.title}</Text><Text style={[styles.episodeSub, { color: colors.mutedForeground }]}>الحلقة {episode.number}  •  {episode.duration ?? '--'} دقيقة</Text></View><Feather name="chevron-left" size={17} color={colors.mutedForeground} /></Pressable>)}</View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  art: { height: 300, overflow: 'hidden' },
  artImage: { ...StyleSheet.absoluteFillObject },
  back: { position: 'absolute', top: 52, right: 20, width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, marginTop: -27, gap: 12 },
  kicker: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 2, textAlign: 'right' },
  title: { fontFamily: 'Inter_700Bold', fontSize: 31, textAlign: 'right' },
  genre: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'right' },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 24, textAlign: 'right', marginTop: 7 },
  seasons: { gap: 8, paddingVertical: 9 },
  season: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 15, paddingVertical: 9 },
  seasonText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  episodesTitle: { fontFamily: 'Inter_700Bold', fontSize: 19, textAlign: 'right', marginTop: 9 },
  episodes: { gap: 9 },
  episode: { minHeight: 72, borderWidth: 1, borderRadius: 17, padding: 11, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  episodePlay: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  episodeMeta: { flex: 1, alignItems: 'flex-end', gap: 5 },
  episodeName: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  episodeSub: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  pressed: { opacity: 0.7 },
});
