import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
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

export function MediaCard({ item, onPress, compact = false, posterSize = 'medium', kind, showFavorite = true, focusRef, focusProps }: Props) {
  const colors = useColors();
  const { isFavorite, toggleFavorite } = useLibrary();
  // نحاول استنتاج النوع من شكل العنصر إذا لم يُمرَّر صراحة (Series تحتوي seasons).
  const resolvedKind: 'movie' | 'series' = kind ?? ('seasons' in item ? 'series' : 'movie');
  const favorite = isFavorite(resolvedKind, item.id);
  const { focused, onFocus, onBlur } = useFocusHighlight();
  return (
    <Pressable
      ref={focusRef}
      {...focusProps}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        compact && styles.compact,
        posterSize === 'large' && styles.large,
        focused && [styles.focused, { borderColor: colors.primary, shadowColor: colors.primary }],
        pressed && styles.pressed,
      ]}
    >
      <View>
        <Poster uri={item.posterUrl} size={compact ? 'small' : posterSize} />
        {showFavorite ? (
          <Pressable
            focusable
            hitSlop={8}
            accessibilityLabel={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            accessibilityRole="button"
            onPress={() => void toggleFavorite({ id: item.id, kind: resolvedKind, title: item.title, posterUrl: item.posterUrl })}
            style={[styles.favoriteButton, { backgroundColor: 'rgba(8,11,22,0.65)' }]}
          >
            <Feather name="star" size={14} color={favorite ? colors.accent : '#FFFFFF'} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>{item.title}</Text>
        <Text numberOfLines={1} style={[styles.genre, { color: colors.mutedForeground }]}>{item.genre}</Text>
        <View style={styles.playHint}>
          <Feather name="play-circle" size={13} color={colors.primary} />
          <Text style={[styles.hint, { color: colors.primary }]}>شاهد الآن</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 126, gap: 9, borderWidth: 2, borderColor: 'transparent', borderRadius: 17, paddingBottom: 3 },
  compact: { width: 94 },
  large: { width: 168 },
  focused: { transform: [{ scale: 1.06 }], shadowOpacity: 0.55, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  favoriteButton: { position: 'absolute', top: 6, left: 6, width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  meta: { paddingHorizontal: 2, gap: 3 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 13, textAlign: 'right' },
  genre: { fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'right' },
  playHint: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, marginTop: 2 },
  hint: { fontFamily: 'Inter_500Medium', fontSize: 10 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
