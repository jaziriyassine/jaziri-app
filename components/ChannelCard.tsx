
import { Image } from 'expo-image';
import React from 'react';

import {
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';

import { Feather } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLibrary } from '@/context/LibraryContext';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

import type { Channel } from '@/data/catalog';

type Props = {
  channel: Channel;
  onPress: () => void;
  showFavorite?: boolean;
  variant?: 'list' | 'grid';
  focusRef?: React.Ref<React.ComponentRef<typeof Pressable>>;
  focusProps?: Record<string, number>;
};

export function ChannelCard({
  channel,
  onPress,
  showFavorite = true,
  variant = 'list',
  focusRef,
  focusProps,
}: Props) {
  const colors = useColors();

  const { isFavorite, toggleFavorite } = useLibrary();

  const favorite = isFavorite('channel', channel.id);

  const { focused, onFocus, onBlur } = useFocusHighlight();

  const isGrid = variant === 'grid';

  const handleFavorite = () => {
    void toggleFavorite({
      id: channel.id,
      kind: 'channel',
      title: channel.name,
      posterUrl: channel.logoUrl,
    });
  };

  return (
    <Pressable
      ref={focusRef}
      {...focusProps}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={'تشغيل قناة ' + channel.name}
      style={({ pressed }) => [
        styles.card,
        isGrid ? styles.gridCard : styles.listCard,
        {
          backgroundColor: colors.card,
          borderColor: focused
            ? colors.primary
            : colors.border,
        },
        focused && styles.focused,
        pressed && styles.pressed,
      ]}
    >
      {/* Channel logo */}
      <View
        style={[
          styles.logoContainer,
          isGrid ? styles.gridLogo : styles.listLogo,
          {
            backgroundColor: colors.background,
            borderColor: colors.border,
          },
        ]}
      >
        {channel.logoUrl ? (
          <Image
            source={{ uri: channel.logoUrl }}
            style={styles.image}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : (
          <Feather
            name="tv"
            size={isGrid ? 32 : 25}
            color={colors.primary}
          />
        )}
      </View>

      {/* Channel information */}
      <View
        style={[
          styles.info,
          isGrid ? styles.gridInfo : styles.listInfo,
        ]}
      >
        <Text
          numberOfLines={2}
          style={[
            styles.name,
            isGrid && styles.gridName,
            { color: colors.foreground },
          ]}
        >
          {channel.name}
        </Text>

        {!!channel.category && (
          <Text
            numberOfLines={1}
            style={[
              styles.category,
              { color: colors.mutedForeground },
            ]}
          >
            {channel.category}
          </Text>
        )}
      </View>

      {/* Favorite */}
      {showFavorite && (
        <Pressable
          focusable
          hitSlop={8}
          accessibilityLabel={
            favorite
              ? 'إزالة من المفضلة'
              : 'إضافة إلى المفضلة'
          }
          accessibilityRole="button"
          onPress={handleFavorite}
          style={[
            styles.favoriteButton,
            isGrid && styles.gridFavorite,
            {
              backgroundColor: isGrid
                ? colors.background
                : 'transparent',
              borderColor: colors.border,
            },
          ]}
        >
          <Feather
            name="star"
            size={isGrid ? 15 : 17}
            color={
              favorite
                ? colors.accent
                : colors.mutedForeground
            }
          />

          {favorite && (
            <View
              style={[
                styles.favoriteDot,
                { backgroundColor: colors.accent },
              ]}
            />
          )}
        </Pressable>
      )}

      {/* Live status */}
      <View
        style={[
          styles.live,
          isGrid && styles.gridLive,
          { borderColor: colors.border },
        ]}
      >
        <View style={[styles.liveDot, { backgroundColor: colors.live }]} />

        <Text style={[styles.liveText, { color: colors.mutedForeground }]}>
          مباشر
        </Text>
      </View>

    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },

  listCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
    minHeight: 78,
  },

  gridCard: {
    width: '100%',
    minHeight: 160,
    borderRadius: 15,
    paddingTop: 10,
    paddingBottom: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  focused: { transform: [{ scale: 1.03 }], zIndex: 2 },

  logoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
  },

  listLogo: {
    width: 52,
    height: 52,
    borderRadius: 8,
  },

  gridLogo: { width: '100%', aspectRatio: 16 / 9, borderRadius: 6, padding: 8 },

  image: {
    width: '100%',
    height: '100%',
  },

  info: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },

  listInfo: {
    alignItems: 'flex-end',
  },

  gridInfo: {
    width: '100%',
    alignItems: 'center',
    gap: 5,
  },

  name: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    textAlign: 'right',
    lineHeight: 19,
  },

  gridName: {
    width: '100%',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },

  category: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'center',
  },

  favoriteButton: {
    width: 33,
    height: 33,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 1,
  },

  gridFavorite: {
    position: 'absolute',
    top: 9,
    left: 9,
  },

  favoriteDot: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    top: 5,
    right: 5,
  },

  live: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
  },

  gridLive: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },

  liveText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },

  pressed: {
    opacity: 0.8,
  },
});
