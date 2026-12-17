
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { ChannelCard } from '@/components/ChannelCard';
import { MediaCard } from '@/components/MediaCard';
import { SectionTitle } from '@/components/SectionTitle';

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';

import { useRowFocus } from '@/utils/tv/FocusManager';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function formatExpiryInfo(expiryDate: string) {
  const date = new Date(expiryDate);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const daysLeft = Math.ceil(
    (date.getTime() - Date.now()) /
      (24 * 60 * 60 * 1000),
  );

  return {
    label: `${date.getDate()} ${
      ARABIC_MONTHS[date.getMonth()]
    } ${date.getFullYear()}`,
    daysLeft,
    expired: daysLeft < 0,
  };
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const {
    session,
    channels,
    movies,
    series,
    loading,
    lastError,
    refreshCatalog,
    loadAll,
    signOut,
    demoMode,
  } = useApp();

  const { t } = useLanguage();
  const { continueWatching, favorites } = useLibrary();

  useGlobalRemoteShortcuts();

  const continueFocus = useRowFocus();
  const favoriteChannelsFocus = useRowFocus();
  const favoriteMediaFocus = useRowFocus();
  const channelsFocus = useRowFocus();
  const moviesFocus = useRowFocus();
  const seriesFocus = useRowFocus();

  const expiryInfo = session?.expiryDate
    ? formatExpiryInfo(session.expiryDate)
    : null;

  useEffect(() => {
    if (!session) {
      router.replace('/');
    }
  }, [session]);

  const favoriteChannels = channels.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'channel' &&
        fav.id === item.id,
    ),
  );

  const favoriteMovies = movies.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'movie' &&
        fav.id === item.id,
    ),
  );

  const favoriteSeries = series.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'series' &&
        fav.id === item.id,
    ),
  );

  const favoriteMedia = [
    ...favoriteMovies,
    ...favoriteSeries,
  ];

  const openChannel = (
    item: (typeof channels)[number],
  ) => {
    router.push({
      pathname: '/player',
      params: {
        title: item.name,
        url: item.streamUrl,
        kind: 'live',
        channelId: item.id,
      },
    });
  };

  const openMovie = (
    item: (typeof movies)[number],
  ) => {
    router.push({
      pathname: '/movie/[id]',
      params: { id: item.id },
    });
  };

  const openSeries = (
    item: (typeof series)[number],
  ) => {
    router.push({
      pathname: '/series/[id]',
      params: { id: item.id },
    });
  };

  const resumeItem = (
    item: (typeof continueWatching)[number],
  ) => {
    router.push({
      pathname: '/player',
      params: {
        title:
          item.kind === 'episode'
            ? `${item.seriesTitle ?? ''} - ${item.title}`
            : item.title,
        url: item.videoUrl,
        kind:
          item.kind === 'episode'
            ? 'episode'
            : 'movie',
        resumeSeconds: String(
          Math.max(
            0,
            Math.floor(item.positionSeconds),
          ),
        ),
        continueKey: item.key,
      },
    });
  };

  const openFirstChannel = () => {
    if (channels.length > 0) {
      openChannel(channels[0]);
    } else {
      router.push('/channels');
    }
  };

  if (
    loading &&
    channels.length === 0 &&
    movies.length === 0 &&
    series.length === 0
  ) {
    return (
      <View
        style={[
          styles.loadingScreen,
          { backgroundColor: colors.background },
        ]}
      >
        <View
          style={[
            styles.loadingIcon,
            { backgroundColor: colors.card },
          ]}
        >
          <ActivityIndicator
            color={colors.primary}
            size="large"
          />
        </View>

        <Text
          style={[
            styles.loadingTitle,
            { color: colors.foreground },
          ]}
        >
          {t('home_preparing')}
        </Text>

        <Text
          style={[
            styles.loadingSubtitle,
            { color: colors.mutedForeground },
          ]}
        >
          JAZIRI IPTV
        </Text>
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
          paddingBottom: insets.bottom + 28,
        }}
      >
        {/* HEADER */}
        <View
          style={[
            styles.header,
            { paddingTop: insets.top + 8 },
          ]}
        >
          <BrandMark />

          <View style={styles.headerActions}>
            <HeaderButton
              icon="search"
              label="بحث"
              colors={colors}
              onPress={() => router.push('/search')}
            />

            <HeaderButton
              icon="settings"
              label={t('settings')}
              colors={colors}
              onPress={() => router.push('/settings')}
            />

            <HeaderButton
              icon="log-out"
              label={t('sign_out')}
              colors={colors}
              onPress={signOut}
            />
          </View>
        </View>

        {/* MAIN HERO */}
        <View style={styles.heroWrapper}>
          <View style={styles.hero}>
            <Image
              source={require('../assets/images/hero.jpg')}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={250}
            />

            <LinearGradient
              colors={[
                'rgba(5,8,18,0.08)',
                'rgba(5,8,18,0.40)',
                'rgba(5,8,18,0.96)',
              ]}
              locations={[0, 0.45, 1]}
              style={StyleSheet.absoluteFill}
            />

            <View style={styles.heroTop}>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveBadgeText}>
                  JAZIRI IPTV
                </Text>
              </View>

              <Feather
                name="tv"
                size={23}
                color="#FFFFFF"
              />
            </View>

            <View style={styles.heroContent}>
              <Text style={styles.heroEyebrow}>
                عالم الترفيه بين يديك
              </Text>

              <Text style={styles.heroTitle}>
                {t('home_hero_title')}
              </Text>

              <Text style={styles.heroDescription}>
                قنوات مباشرة، أفلام ومسلسلات في مكان واحد
              </Text>

              <View style={styles.heroActions}>
                <ActionButton
                  label={t('home_start_watching')}
                  icon="play"
                  primary
                  onPress={openFirstChannel}
                />

                <ActionButton
                  label="اكتشف المحتوى"
                  icon="compass"
                  onPress={() => router.push('/search')}
                />
              </View>
            </View>
          </View>
        </View>

        {/* MAIN NAVIGATION */}
        <View style={styles.navigation}>
          <NavigationCard
            icon="radio"
            title="القنوات"
            subtitle={`${channels.length} قناة`}
            color="#22C55E"
            colors={colors}
            onPress={() => router.push('/channels')}
          />

          <NavigationCard
            icon="film"
            title="الأفلام"
            subtitle={`${movies.length} فيلم`}
            color="#3B82F6"
            colors={colors}
            onPress={() => router.push('/movies')}
          />

          <NavigationCard
            icon="layers"
            title="المسلسلات"
            subtitle={`${series.length} مسلسل`}
            color="#A855F7"
            colors={colors}
            onPress={() => router.push('/series')}
          />

          <NavigationCard
            icon="calendar"
            title="مباريات اليوم"
            subtitle="النتائج والمواعيد"
            color="#F97316"
            colors={colors}
            onPress={() => router.push('/match-day')}
          />
        </View>

        {/* DEMO MODE */}
        {demoMode ? (
          <View
            style={[
              styles.notice,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Feather
              name="info"
              size={17}
              color={colors.primary}
            />

            <Text
              style={[
                styles.noticeText,
                { color: colors.mutedForeground },
              ]}
            >
              {t('home_demo_notice')}
            </Text>
          </View>
        ) : null}

        {/* ERROR */}
        {lastError ? (
          <Pressable
            focusable
            onPress={refreshCatalog}
            style={({ pressed, focused }) => [
              styles.errorBox,
              {
                backgroundColor: colors.card,
                borderColor: colors.destructive,
              },
              focused && styles.focused,
              pressed && styles.pressed,
            ]}
          >
            <Feather
              name="refresh-cw"
              size={17}
              color={colors.destructive}
            />

            <Text
              style={[
                styles.errorText,
                { color: colors.destructive },
              ]}
            >
              {lastError} · اضغط لإعادة المحاولة
            </Text>
          </Pressable>
        ) : null}

        {/* CONTINUE WATCHING */}
        {continueWatching.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle
              title="متابعة المشاهدة"
              count={`${continueWatching.length}`}
            />

            <FlatList
              data={continueWatching}
              horizontal
              inverted
              keyExtractor={(item) => item.key}
              contentContainerStyle={styles.mediaList}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item, index }) => {
                const progress =
                  item.durationSeconds > 0
                    ? Math.min(
                        1,
                        item.positionSeconds /
                          item.durationSeconds,
                      )
                    : 0;

                return (
                  <Pressable
                    ref={continueFocus.setRef(index)}
                    {...continueFocus.focusProps(index)}
                    focusable
                    onPress={() => resumeItem(item)}
                    style={({ pressed, focused }) => [
                      styles.continueItem,
                      {
                        borderColor: focused
                          ? colors.primary
                          : 'transparent',
                      },
                      focused && styles.focused,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.continuePoster,
                        { backgroundColor: colors.card },
                      ]}
                    >
                      {item.posterUrl ? (
                        <Image
                          source={{ uri: item.posterUrl }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                        />
                      ) : (
                        <Feather
                          name="film"
                          size={26}
                          color={colors.mutedForeground}
                        />
                      )}

                      <View style={styles.playCircle}>
                        <Feather
                          name="play"
                          size={16}
                          color="#FFFFFF"
                        />
                      </View>

                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${progress * 100}%`,
                              backgroundColor: colors.primary,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.continueTitle,
                        { color: colors.foreground },
                      ]}
                    >
                      {item.title}
                    </Text>

                    <Text
                      style={[
                        styles.continueSubtitle,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      متابعة التشغيل
                    </Text>
                  </Pressable>
                );
              }}
            />
          </View>
        ) : null}

        {/* FAVORITES */}
        {favoriteChannels.length > 0 ||
        favoriteMedia.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle
              title="المفضلة"
              count={`${
                favoriteChannels.length +
                favoriteMedia.length
              }`}
            />

            {favoriteChannels.length > 0 ? (
              <FlatList
                data={favoriteChannels}
                horizontal
                inverted
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.channelList}
                showsHorizontalScrollIndicator={false}
                renderItem={({ item, index }) => (
                  <View style={styles.channelItem}>
                    <ChannelCard
                      channel={item}
                      onPress={() => openChannel(item)}
                      focusRef={favoriteChannelsFocus.setRef(index)}
                      focusProps={favoriteChannelsFocus.focusProps(index)}
                    />
                  </View>
                )}
              />
            ) : null}

            {favoriteMedia.length > 0 ? (
              <FlatList
                data={favoriteMedia}
                horizontal
                inverted
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.mediaList}
                showsHorizontalScrollIndicator={false}
                renderItem={({ item, index }) => (
                  <View style={styles.mediaItem}>
                    <MediaCard
                      item={item}
                      onPress={() => {
                        router.push({
                          pathname:
                            'seasons' in item
                              ? '/series/[id]'
                              : '/movie/[id]',
                          params: { id: item.id },
                        });
                      }}
                      focusRef={favoriteMediaFocus.setRef(index)}
                      focusProps={favoriteMediaFocus.focusProps(index)}
                    />
                  </View>
                )}
              />
            ) : null}
          </View>
        ) : null}

        {/* LIVE CHANNELS */}
        <View style={styles.section}>
          <SectionTitle
            title="القنوات المباشرة"
            count={`${channels.length} قناة`}
            onPress={() => {
              void loadAll('channels');
              router.push('/channels');
            }}
          />

          {channels.length > 0 ? (
            <FlatList
              data={channels.slice(0, 8)}
              horizontal
              inverted
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.channelList}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item, index }) => (
                <View style={styles.channelItem}>
                  <ChannelCard
                    channel={item}
                    onPress={() => openChannel(item)}
                    focusRef={channelsFocus.setRef(index)}
                    focusProps={channelsFocus.focusProps(index)}
                  />
                </View>
              )}
            />
          ) : (
            <EmptySection
              text="لا توجد قنوات متاحة حالياً"
              colors={colors}
            />
          )}
        </View>

        {/* MOVIES */}
        <View style={styles.section}>
          <SectionTitle
            title="أحدث الأفلام"
            count={`${movies.length} فيلم`}
            onPress={() => {
              void loadAll('movies');
              router.push('/movies');
            }}
          />

          {movies.length > 0 ? (
            <FlatList
              data={movies.slice(0, 10)}
              horizontal
              inverted
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.mediaList}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item, index }) => (
                <View style={styles.mediaItem}>
                  <MediaCard
                    item={item}
                    onPress={() => openMovie(item)}
                    focusRef={moviesFocus.setRef(index)}
                    focusProps={moviesFocus.focusProps(index)}
                  />
                </View>
              )}
            />
          ) : (
            <EmptySection
              text="لا توجد أفلام متاحة حالياً"
              colors={colors}
            />
          )}
        </View>

        {/* SERIES */}
        <View style={styles.section}>
          <SectionTitle
            title="المسلسلات"
            count={`${series.length} مسلسل`}
            onPress={() => {
              void loadAll('series');
              router.push('/series');
            }}
          />

          {series.length > 0 ? (
            <FlatList
              data={series.slice(0, 10)}
              horizontal
              inverted
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.mediaList}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item, index }) => (
                <View style={styles.mediaItem}>
                  <MediaCard
                    item={item}
                    onPress={() => openSeries(item)}
                    focusRef={seriesFocus.setRef(index)}
                    focusProps={seriesFocus.focusProps(index)}
                  />
                </View>
              )}
            />
          ) : (
            <EmptySection
              text="لا توجد مسلسلات متاحة حالياً"
              colors={colors}
            />
          )}
        </View>

        {/* SUBSCRIPTION */}
        {expiryInfo ? (
          <View
            style={[
              styles.expiryCard,
              {
                backgroundColor: colors.card,
                borderColor: expiryInfo.expired
                  ? colors.destructive
                  : colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.expiryIcon,
                {
                  backgroundColor: expiryInfo.expired
                    ? 'rgba(239,68,68,0.12)'
                    : 'rgba(34,197,94,0.12)',
                },
              ]}
            >
              <Feather
                name="shield"
                size={20}
                color={
                  expiryInfo.expired
                    ? colors.destructive
                    : '#22C55E'
                }
              />
            </View>

            <View style={styles.expiryContent}>
              <Text
                style={[
                  styles.expiryTitle,
                  { color: colors.foreground },
                ]}
              >
                حالة الاشتراك
              </Text>

              <Text
                style={[
                  styles.expiryText,
                  {
                    color: expiryInfo.expired
                      ? colors.destructive
                      : colors.mutedForeground,
                  },
                ]}
              >
                {expiryInfo.expired
                  ? `انتهى اشتراكك بتاريخ ${expiryInfo.label}`
                  : `ينتهي اشتراكك في ${expiryInfo.label}`}
              </Text>
            </View>

            {!expiryInfo.expired ? (
              <View
                style={[
                  styles.daysBadge,
                  { backgroundColor: colors.background },
                ]}
              >
                <Text
                  style={[
                    styles.daysNumber,
                    { color: colors.primary },
                  ]}
                >
                  {expiryInfo.daysLeft}
                </Text>

                <Text
                  style={[
                    styles.daysLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  يوم
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text
            style={[
              styles.footerTitle,
              { color: colors.mutedForeground },
            ]}
          >
            JAZIRI IPTV
          </Text>

          <Text
            style={[
              styles.footerSubtitle,
              { color: colors.mutedForeground },
            ]}
          >
            تجربة مشاهدة أفضل
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* ---------------------------------------
   Reusable UI components
--------------------------------------- */

function HeaderButton({
  icon,
  label,
  colors,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  colors: ReturnType<typeof useColors>;
  onPress: () => void;
}) {
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.headerButton,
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
      <Feather
        name={icon}
        size={18}
        color={colors.foreground}
      />
    </Pressable>
  );
}

function ActionButton({
  label,
  icon,
  onPress,
  primary = false,
}: {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.actionButton,
        primary
          ? styles.actionPrimary
          : styles.actionSecondary,
        focused && styles.actionFocused,
        pressed && styles.pressed,
      ]}
    >
      <Feather
        name={icon}
        size={16}
        color="#FFFFFF"
      />

      <Text style={styles.actionText}>
        {label}
      </Text>
    </Pressable>
  );
}

function NavigationCard({
  icon,
  title,
  subtitle,
  color,
  colors,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  subtitle: string;
  color: string;
  colors: ReturnType<typeof useColors>;
  onPress: () => void;
}) {
  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.navigationCard,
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
      <View
        style={[
          styles.navigationIcon,
          { backgroundColor: `${color}20` },
        ]}
      >
        <Feather
          name={icon}
          size={22}
          color={color}
        />
      </View>

      <View style={styles.navigationText}>
        <Text
          style={[
            styles.navigationTitle,
            { color: colors.foreground },
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.navigationSubtitle,
            { color: colors.mutedForeground },
          ]}
        >
          {subtitle}
        </Text>
      </View>

      <Feather
        name="chevron-left"
        size={16}
        color={colors.mutedForeground}
      />
    </Pressable>
  );
}

function EmptySection({
  text,
  colors,
}: {
  text: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.emptySection,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
      ]}
    >
      <Feather
        name="inbox"
        size={22}
        color={colors.mutedForeground}
      />

      <Text
        style={[
          styles.emptyText,
          { color: colors.mutedForeground },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

/* ---------------------------------------
   Styles
--------------------------------------- */

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
  },

  loadingIcon: {
    width: 70,
    height: 70,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },

  loadingSubtitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    letterSpacing: 2,
  },

  header: {
    paddingHorizontal: 24,
    paddingBottom: 13,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroWrapper: {
    paddingHorizontal: 22,
  },

  hero: {
    height: 225,
    borderRadius: 23,
    overflow: 'hidden',
    backgroundColor: '#101827',
  },

  heroTop: {
    position: 'absolute',
    top: 15,
    left: 17,
    right: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },

  liveBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1,
  },

  heroContent: {
    position: 'absolute',
    left: 22,
    right: 22,
    bottom: 18,
    alignItems: 'flex-end',
    gap: 7,
  },

  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 25,
    textAlign: 'right',
  },

  heroDescription: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'right',
  },

  heroActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 5,
  },

  actionButton: {
    minHeight: 39,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  actionPrimary: {
    backgroundColor: '#E50914',
    borderColor: '#E50914',
  },

  actionSecondary: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.45)',
  },

  actionFocused: {
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.06 }],
  },

  actionText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  navigation: {
    paddingHorizontal: 22,
    marginTop: 17,
    flexDirection: 'row',
    gap: 10,
  },

  navigationCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 70,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  navigationIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  navigationText: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    gap: 4,
  },

  navigationTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    textAlign: 'right',
  },

  navigationSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
    textAlign: 'right',
  },

  notice: {
    marginHorizontal: 22,
    marginTop: 15,
    padding: 11,
    borderWidth: 1,
    borderRadius: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 9,
  },

  noticeText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'right',
  },

  errorBox: {
    marginHorizontal: 22,
    marginTop: 13,
    padding: 12,
    borderWidth: 1,
    borderRadius: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 9,
  },

  errorText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    textAlign: 'right',
  },

  section: {
    marginTop: 24,
  },

  channelList: {
    paddingHorizontal: 22,
    gap: 12,
  },

  channelItem: {
    width: 235,
  },

  mediaList: {
    paddingHorizontal: 22,
    gap: 14,
  },

  mediaItem: {
    width: 126,
  },

  continueItem: {
    width: 150,
    padding: 3,
    borderWidth: 2,
    borderRadius: 14,
    gap: 6,
  },

  continuePoster: {
    width: 140,
    height: 84,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  playCircle: {
    width: 34,
    height: 34,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },

  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },

  progressFill: {
    height: 4,
  },

  continueTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    textAlign: 'right',
  },

  continueSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
    textAlign: 'right',
  },

  emptySection: {
    marginHorizontal: 22,
    minHeight: 80,
    borderWidth: 1,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  expiryCard: {
    marginHorizontal: 22,
    marginTop: 25,
    borderRadius: 15,
    borderWidth: 1,
    padding: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 11,
  },

  expiryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  expiryContent: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 5,
  },

  expiryTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },

  expiryText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    textAlign: 'right',
  },

  daysBadge: {
    minWidth: 46,
    borderRadius: 11,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
  },

  daysNumber: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },

  daysLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  footer: {
    alignItems: 'center',
    marginTop: 25,
    gap: 5,
  },

  footerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 2,
  },

  footerSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  pressed: {
    opacity: 0.78,
  },

  focused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.035 }],
  },
});
