
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
          borderColor: focused ? colors.primary : colors.border,
        },
        focused && [
          styles.focused,
          { shadowColor: colors.primary },
        ],
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.logo,
          isGrid ? styles.gridLogo : styles.listLogo,
          { backgroundColor: colors.muted },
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

      <View style={[styles.info, isGrid ? styles.gridInfo : styles.listInfo]}>
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            isGrid && styles.gridName,
            { color: colors.foreground },
          ]}
        >
          {channel.name}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.category,
            { color: colors.mutedForeground },
          ]}
        >
          {channel.category}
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
              id: channel.id,
              kind: 'channel',
              title: channel.name,
              posterUrl: channel.logoUrl,
            })
          }
          style={[
            styles.favoriteButton,
            isGrid && styles.gridFavorite,
            {
              backgroundColor: isGrid
                ? colors.background
                : 'transparent',
            },
          ]}
        >
          <Feather
            name={favorite ? 'star' : 'star'}
            size={isGrid ? 15 : 16}
            color={favorite ? colors.accent : colors.mutedForeground}
          />
        </Pressable>
      ) : null}

      <View
        style={[
          styles.live,
          isGrid && styles.gridLive,
          { backgroundColor: colors.accent },
        ]}
      >
        <View style={styles.liveDot} />
        <Text style={styles.liveText}>مباشر</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },

  listCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 13,
    borderRadius: 17,
    paddingVertical: 11,
    paddingHorizontal: 13,
    minHeight: 76,
  },

  gridCard: {
    width: '100%',
    minHeight: 164,
    borderRadius: 19,
    paddingTop: 17,
    paddingBottom: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  focused: {
    borderWidth: 2,
    transform: [{ scale: 1.025 }],
    shadowOpacity: 0.4,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },

  logo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  listLogo: {
    width: 51,
    height: 51,
    borderRadius: 14,
  },

  gridLogo: {
    width: 72,
    height: 72,
    borderRadius: 18,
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
  },

  gridName: {
    width: '100%',
    fontSize: 13,
    textAlign: 'center',
  },

  category: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'center',
  },

  favoriteButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },

  gridFavorite: {
    position: 'absolute',
    top: 8,
    left: 8,
  },

  live: {
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
  },

  gridLive: {
    paddingHorizontal: 9,
    paddingVertical: 4,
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
    opacity: 0.78,
  },
});
