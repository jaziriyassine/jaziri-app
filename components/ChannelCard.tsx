import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLibrary } from '@/context/LibraryContext';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import type { Channel } from '@/data/catalog';

export function ChannelCard({ channel, onPress, showFavorite = true, focusRef, focusProps }: { channel: Channel; onPress: () => void; showFavorite?: boolean; focusRef?: React.Ref<React.ComponentRef<typeof Pressable>>; focusProps?: Record<string, number> }) {
  const colors = useColors();
  const { isFavorite, toggleFavorite } = useLibrary();
  const favorite = isFavorite('channel', channel.id);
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
        { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border },
        focused && [styles.focused, { shadowColor: colors.primary }],
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.logo, { backgroundColor: colors.muted }]}>
        {channel.logoUrl ? <Image source={{ uri: channel.logoUrl }} style={styles.image} contentFit="contain" cachePolicy="memory-disk" /> : <Feather name="tv" size={25} color={colors.primary} />}
      </View>
      <View style={styles.info}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.foreground }]}>{channel.name}</Text>
        <Text style={[styles.category, { color: colors.mutedForeground }]}>{channel.category}</Text>
      </View>
      {showFavorite ? (
        <Pressable
          focusable
          hitSlop={8}
          accessibilityLabel={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
          accessibilityRole="button"
          onPress={() => void toggleFavorite({ id: channel.id, kind: 'channel', title: channel.name, posterUrl: channel.logoUrl })}
          style={styles.favoriteButton}
        >
          <Feather name="star" size={16} color={favorite ? colors.accent : colors.mutedForeground} />
        </Pressable>
      ) : null}
      <View style={[styles.live, { backgroundColor: colors.accent }]}>
        <View style={styles.liveDot} />
        <Text style={styles.liveText}>مباشر</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 12, minHeight: 78 },
  focused: { borderWidth: 2, transform: [{ scale: 1.02 }], shadowOpacity: 0.5, shadowRadius: 9, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  logo: { width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  info: { flex: 1, alignItems: 'flex-end', gap: 5 },
  name: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  category: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  favoriteButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  live: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 5, flexDirection: 'row-reverse', alignItems: 'center', gap: 4 },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
  liveText: { color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 9 },
  pressed: { opacity: 0.72 },
});
