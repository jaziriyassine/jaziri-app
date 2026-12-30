
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { Poster } from '@/components/Poster';
import { useColors } from '@/hooks/useColors';
import { useLibrary } from '@/context/LibraryContext';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import type { Movie, Series } from '@/data/catalog';

type Props = {
  item: Movie | Series;
  onPress: () => void;
  compact?: boolean;
  posterSize?: 'medium' | 'large';
  kind?: 'movie' | 'series';
  showFavorite?: boolean;
  focusRef?: React.Ref<React.ComponentRef<typeof Pressable>>;
  focusProps?: Record<string, number>;
};

export function MediaCard({
  item,
  onPress,
  compact = false,
  posterSize = 'medium',
  kind,
  showFavorite = true,
  focusRef,
  focusProps,
}: Props) {
  const colors = useColors();
  const { isFavorite, toggleFavorite } = useLibrary();

  const resolvedKind: 'movie' | 'series' =
    kind ?? ('seasons' in item ? 'series' : 'movie');

  const favorite = isFavorite(resolvedKind, item.id);
  const { focused, onFocus, onBlur } = useFocusHighlight();

  const posterWidth = compact
    ? 94
    : posterSize === 'large'
      ? 188
      : 150;

  const posterHeight = compact
    ? 132
    : posterSize === 'large'
      ? 264
      : 212;

  const detail =
    resolvedKind === 'series' && 'seasons' in item
      ? item.genre + ' • ' + item.seasons.length + ' مواسم'
      : item.genre +
        ('duration' in item && item.duration
          ? ' • ' + item.duration + ' دقيقة'
          : '');

  return (
    <Pressable
      ref={focusRef}
      {...focusProps}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        (resolvedKind === 'series' ? 'فتح مسلسل ' : 'فتح فيلم ') +
        item.title
      }
      style={({ pressed }) => [
        styles.card,
        { width: posterWidth },
        focused && [
          styles.focused,
          {
            borderColor: colors.primary,
            shadowColor: colors.primary,
          },
        ],
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.posterWrap,
          {
            width: posterWidth,
            height: posterHeight,
            backgroundColor: colors.muted,
          },
        ]}
      >
        <Poster
          uri={item.posterUrl}
          size={compact ? 'small' : posterSize}
        />

        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(5,8,18,0.25)',
            'transparent',
            'rgba(5,8,18,0.68)',
          ]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.typeBadge}>
          <Text style={styles.typeText}>
            {resolvedKind === 'series' ? 'مسلسل' : 'فيلم'}
          </Text>
        </View>

        {showFavorite ? (
          <Pressable
            focusable
            hitSlop={8}
            accessibilityLabel={
              favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'
            }
            accessibilityRole="button"
            onPress={() =>
              void toggleFavorite({
                id: item.id,
                kind: resolvedKind,
                title: item.title,
                posterUrl: item.posterUrl,
              })
            }
            style={[
              styles.favoriteButton,
              favorite && styles.favoriteActive,
            ]}
          >
            <Feather
              name="star"
              size={14}
              color={favorite ? colors.accent : '#FFFFFF'}
            />
          </Pressable>
        ) : null}

        {focused ? (
          <View style={styles.focusPlay}>
            <Feather
              name="play-circle"
              size={38}
              color="#FFFFFF"
            />
          </View>
        ) : null}
      </View>

      <View style={styles.meta}>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            { color: colors.foreground },
          ]}
        >
          {item.title}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.genre,
            { color: colors.mutedForeground },
          ]}
        >
          {detail}
        </Text>

        <View style={styles.playHint}>
          <Feather
            name="play"
            size={11}
            color={colors.primary}
          />
          <Text
            style={[
              styles.hint,
              { color: colors.primary },
            ]}
          >
            شاهد الآن
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 12,
    paddingBottom: 5,
  },

  focused: {
    transform: [{ scale: 1.08 }],
    borderWidth: 3,
    borderColor: '#FF2D3D',
    shadowOpacity: 0.42,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 9,
  },

  posterWrap: {
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  typeBadge: { display: 'none',
    position: 'absolute',
    top: 9,
    right: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(8,11,22,0.82)',
  },

  typeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
  },

  favoriteButton: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(8,11,22,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  favoriteActive: {
    backgroundColor: 'rgba(8,11,22,0.95)',
  },

  focusPlay: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,11,22,0.58)',
  },

  meta: {
    paddingHorizontal: 3,
    gap: 4,
  },

  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'right',
  },

  genre: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },

  playHint: { display: 'none',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },

  hint: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },

  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
});
