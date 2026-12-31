
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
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

  const [movie, setMovie] = useState<
    Awaited<ReturnType<typeof getMovie>>
  >();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [buttonFocused, setButtonFocused] = useState(false);
  const [backFocused, setBackFocused] = useState(false);

  const loadMovie = useCallback(async () => {
    setLoading(true);
    setError(false);
    setMovie(undefined);

    try {
      const result = await getMovie(String(id));

      if (!result) {
        setError(true);
        return;
      }

      setMovie(result);
    } catch (err) {
      console.warn('Movie loading failed:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [getMovie, id]);

  useEffect(() => {
    void loadMovie();
  }, [loadMovie]);

  const isYoutube = Boolean(
    movie && !movie.videoUrl && movie.youtubeId
  );

  const playMovie = async () => {
    if (!movie) return;

    if (isYoutube) {
      try {
        await Linking.openURL(
          `https://www.youtube.com/watch?v=${movie.youtubeId}`
        );
      } catch (err) {
        console.warn('Unable to open YouTube:', err);
      }

      return;
    }

    const progress = getContinueWatching(movie.id);

    router.push({
      pathname: '/player',
      params: {
        title: movie.title,
        url: movie.videoUrl ?? '',
        kind: 'movie',
        movieId: movie.id,
        continueKey: movie.id,
        posterUrl: movie.posterUrl,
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
          جاري تحميل الفيلم...
        </Text>
      </View>
    );
  }

  if (error || !movie) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background },
        ]}
      >
        <Feather
          name="alert-circle"
          size={40}
          color={colors.destructive}
        />

        <Text
          style={[
            styles.errorTitle,
            { color: colors.foreground },
          ]}
        >
          تعذر تحميل بيانات الفيلم
        </Text>

        <Pressable
          focusable
          onPress={() => void loadMovie()}
          style={[
            styles.retryButton,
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
          style={styles.errorBack}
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
          paddingBottom: insets.bottom + 35,
        }}
      >
        {/* Hero image */}
        <View style={styles.art}>
          <Image
            source={
              movie.posterUrl &&
              movie.posterUrl !== 'local://poster'
                ? { uri: movie.posterUrl }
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
            onFocus={() => setBackFocused(true)}
            onBlur={() => setBackFocused(false)}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            style={[
              styles.back,
              {
                top: insets.top + 12,
                backgroundColor: 'rgba(8,11,22,0.8)',
                borderColor: backFocused
                  ? colors.primary
                  : 'transparent',
              },
              backFocused && styles.focused,
            ]}
          >
            <Feather
              name="arrow-right"
              size={21}
              color="#070B14"
            />
          </Pressable>

          <View style={styles.heroBadge}>
            <Feather
              name="film"
              size={13}
              color="#070B14"
            />
            <Text style={styles.heroBadgeText}>
              فيلم
            </Text>
          </View>
        </View>

        {/* Movie information */}
        <View style={styles.content}>
          <View style={styles.topline}>
            <Poster
              uri={movie.posterUrl}
              size="large"
            />

            <View style={styles.meta}>
              <Text
                style={[
                  styles.kicker,
                  { color: colors.primary },
                ]}
              >
                MOVIE
              </Text>

              <Text
                style={[
                  styles.title,
                  { color: colors.foreground },
                ]}
              >
                {movie.title}
              </Text>

              <Text
                style={[
                  styles.genre,
                  { color: colors.mutedForeground },
                ]}
              >
                {movie.genre}
              </Text>

              <View style={styles.duration}>
                <Feather
                  name="clock"
                  size={12}
                  color={colors.mutedForeground}
                />

                <Text
                  style={[
                    styles.durationText,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {movie.duration ?? '--'} دقيقة
                </Text>
              </View>
            </View>
          </View>

          {/* Description */}
          {movie.description ? (
            <View style={styles.descriptionSection}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.foreground },
                ]}
              >
                القصة
              </Text>

              <Text
                style={[
                  styles.description,
                  { color: colors.mutedForeground },
                ]}
              >
                {movie.description}
              </Text>
            </View>
          ) : null}

          {/* Play button */}
          <Pressable
            focusable
            onFocus={() => setButtonFocused(true)}
            onBlur={() => setButtonFocused(false)}
            onPress={() => void playMovie()}
            accessibilityRole="button"
            accessibilityLabel={
              isYoutube
                ? 'فتح الفيلم على YouTube'
                : 'تشغيل الفيلم'
            }
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: colors.primary,
                borderColor: buttonFocused
                  ? colors.primaryForeground
                  : colors.primary,
              },
              buttonFocused && styles.buttonFocused,
              pressed && styles.pressed,
            ]}
          >
            <Feather
              name={isYoutube ? 'external-link' : 'play'}
              size={19}
              color={colors.primaryForeground}
              fill={isYoutube ? undefined : colors.primaryForeground}
            />

            <Text
              style={[
                styles.buttonText,
                { color: colors.primaryForeground },
              ]}
            >
              {isYoutube
                ? 'فتح على YouTube'
                : 'تشغيل الفيلم'}
            </Text>
          </Pressable>

          <View style={styles.playHint}>
            <Feather
              name="info"
              size={13}
              color={colors.mutedForeground}
            />

            <Text
              style={[
                styles.playHintText,
                { color: colors.mutedForeground },
              ]}
            >
              اضغط OK من جهاز التحكم لبدء التشغيل
            </Text>
          </View>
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

  errorTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    textAlign: 'center',
  },

  retryButton: {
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

  errorBack: {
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
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroBadge: {
    position: 'absolute',
    bottom: 38,
    right: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(8,11,22,0.8)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },

  heroBadgeText: {
    color: '#070B14',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  content: {
    paddingHorizontal: 20,
    marginTop: -45,
    gap: 22,
  },

  topline: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-end',
    gap: 16,
  },

  meta: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 8,
    paddingBottom: 8,
    minWidth: 0,
  },

  kicker: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 2,
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    textAlign: 'right',
  },

  genre: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'right',
  },

  duration: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },

  durationText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  descriptionSection: {
    gap: 10,
  },

  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
    textAlign: 'right',
  },

  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 24,
    textAlign: 'right',
  },

  button: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  buttonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },

  buttonFocused: {
    transform: [{ scale: 1.025 }],
    elevation: 8,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },

  focused: {
    borderWidth: 2,
    transform: [{ scale: 1.05 }],
  },

  playHint: {
    flexDirection: 'row-reverse',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: -10,
  },

  playHintText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },

  pressed: {
    opacity: 0.75,
  },
});
