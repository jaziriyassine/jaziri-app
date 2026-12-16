import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '@/components/Poster';
import { useApp } from '@/context/AppContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';

export default function MovieDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getMovie } = useApp();
  const { getContinueWatching } = useLibrary();
  const [movie, setMovie] = useState<Awaited<ReturnType<typeof getMovie>>>();
  useEffect(() => { void getMovie(String(id)).then(setMovie); }, [id]);
  if (!movie) return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  const isYoutube = Boolean(!movie.videoUrl && movie.youtubeId);
  const playMovie = () => {
    if (isYoutube) {
      void Linking.openURL(`https://www.youtube.com/watch?v=${movie.youtubeId}`);
      return;
    }
    const progress = getContinueWatching(movie.id);
    router.push({
      pathname: '/player',
      params: {
        title: movie.title,
        url: movie.videoUrl ?? '',
        kind: 'movie',
        continueKey: movie.id,
        posterUrl: movie.posterUrl,
        resumeSeconds: progress ? String(Math.floor(progress.positionSeconds)) : undefined,
      },
    });
  };
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} showsVerticalScrollIndicator={false}>
        <View style={styles.art}><Image source={movie.posterUrl && movie.posterUrl !== 'local://poster' ? { uri: movie.posterUrl } : require('../../assets/images/poster.jpg')} style={styles.artImage} contentFit="cover" /><LinearGradient colors={['rgba(8,11,22,0.15)', colors.background]} locations={[0.1, 1]} style={StyleSheet.absoluteFill} /><Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: 'rgba(8,11,22,0.75)' }]}><Feather name="arrow-right" size={21} color={colors.foreground} /></Pressable></View>
        <View style={styles.content}><View style={styles.topline}><Poster uri={movie.posterUrl} size="large" /><View style={styles.meta}><Text style={[styles.kicker, { color: colors.primary }]}>MOVIE</Text><Text style={[styles.title, { color: colors.foreground }]}>{movie.title}</Text><Text style={[styles.genre, { color: colors.mutedForeground }]}>{movie.genre}  •  {movie.duration ?? '--'} دقيقة</Text></View></View><Text style={[styles.description, { color: colors.mutedForeground }]}>{movie.description}</Text><Pressable onPress={playMovie} style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, borderColor: colors.primary }, pressed && styles.pressed]}><Feather name={isYoutube ? 'external-link' : 'play'} size={17} color={colors.primaryForeground} fill={isYoutube ? undefined : colors.primaryForeground} /><Text style={[styles.buttonText, { color: colors.primaryForeground }]}>{isYoutube ? 'فتح على YouTube' : 'تشغيل الفيلم'}</Text></Pressable></View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  art: { height: 330, overflow: 'hidden' },
  artImage: { ...StyleSheet.absoluteFillObject },
  back: { position: 'absolute', top: 52, right: 20, width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, marginTop: -48, gap: 20 },
  topline: { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 15 },
  meta: { flex: 1, alignItems: 'flex-end', gap: 6, paddingBottom: 8 },
  kicker: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 2 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 28, textAlign: 'right' },
  genre: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'right' },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 24, textAlign: 'right' },
  button: { height: 54, borderRadius: 16, borderWidth: 2, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  pressed: { opacity: 0.75 },
});
