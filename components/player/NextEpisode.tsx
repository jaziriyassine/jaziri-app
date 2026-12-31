import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppContext';
import type { Series } from '@/data/catalog';
import { markWatched } from '@/utils/watched';

type Props = { seriesId: string; episodeId: string; currentTime: number; duration: number };

export function NextEpisode({ seriesId, episodeId, currentTime, duration }: Props) {
  const { getSeries } = useApp();
  const [series, setSeries] = useState<Series>();
  const [count, setCount] = useState<number | null>(null);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    getSeries(seriesId).then(setSeries).catch(() => undefined);
  }, [seriesId]);

  const episodes = [...(series?.seasons ?? [])]
    .sort((a, b) => a.number - b.number)
    .flatMap((s) => [...s.episodes].sort((a, b) => a.number - b.number));
  const index = episodes.findIndex((e) => e.id === episodeId);
  const next = index >= 0 ? episodes[index + 1] : undefined;
  const known = duration > 60;

  useEffect(() => {
    if (known && currentTime / duration >= 0.9) void markWatched(`${seriesId}:${episodeId}`);
    if (known && duration - currentTime <= 12 && next) setCount((c) => c ?? 10);
  }, [currentTime, duration, next?.id]);

  const play = () => {
    if (!series || !next) return;
    router.replace({
      pathname: '/player',
      params: {
        title: `${series.title} — ${next.title}`,
        url: next.videoUrl,
        kind: 'episode',
        seriesId,
        seriesTitle: series.title,
        episodeId: next.id,
        continueKey: `${seriesId}:${next.id}`,
      },
    });
  };

  useEffect(() => {
    if (count === null || cancelled) return undefined;
    if (count <= 0) {
      play();
      return undefined;
    }
    const timer = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(timer);
  }, [count, cancelled]);

  if (count === null || cancelled || !next) return null;

  const button = (label: string, onPress: () => void, preferred = false) => (
    <Pressable focusable hasTVPreferredFocus={preferred} onPress={onPress}
      style={{ backgroundColor: preferred ? '#E50914' : '#333', padding: 12, borderRadius: 8 }}>
      <Text style={{ color: '#fff' }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ position: 'absolute', right: 30, bottom: 130, flexDirection: 'row', gap: 10 }}>
      {button(`الحلقة التالية (${count})`, play, true)}
      {button('إلغاء', () => setCancelled(true))}
    </View>
  );
}
