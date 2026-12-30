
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

  const {
    focused,
    onFocus,
    onBlur,
  } = useFocusHighlight();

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
        focused && [
          styles.focused,
          {
            shadowColor: colors.primary,
          },
        ],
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
          { backgroundColor: colors.accent },
        ]}
      >
        <View style={styles.liveDot} />

        <Text style={styles.liveText}>
          مباشر
        </Text>
      </View>

      {/* Focus indicator */}
      {focused && (
        <View
          pointerEvents="none"
          style={[
            styles.focusIndicator,
            { backgroundColor: colors.primary },
          ]}
        />
      )}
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
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    minHeight: 78,
  },

  gridCard: {
    width: '100%',
    minHeight: 160,
    borderRadius: 12,
    paddingTop: 18,
    paddingBottom: 13,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  focused: {
    borderWidth: 2,
    transform: [{ scale: 1.035 }],
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    elevation: 9,
    zIndex: 2,
  },

  focusIndicator: {
    position: 'absolute',
    right: 0,
    top: 14,
    bottom: 14,
    width: 3,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },

  logoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
  },

  listLogo: {
    width: 52,
    height: 52,
    borderRadius: 15,
  },

  gridLogo: {
    width: 76,
    height: 76,
    borderRadius: 20,
    padding: 5,
  },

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
    borderRadius: 99,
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
    backgroundColor: '#FFFFFF',
  },

  liveText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
  },

  pressed: {
    opacity: 0.8,
  },
});
