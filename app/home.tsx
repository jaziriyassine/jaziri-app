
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

function formatExpiryInfo(
  expiryDate: string
): {
  label: string;
  daysLeft: number;
  expired: boolean;
} | null {
  const date = new Date(expiryDate);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const label =
    `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`;

  const msPerDay = 24 * 60 * 60 * 1000;

  const daysLeft = Math.ceil(
    (date.getTime() - Date.now()) / msPerDay
  );

  return {
    label,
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

  // اختصارات الريموت العامة.
  useGlobalRemoteShortcuts();

  // Focus مستقل لكل قائمة أفقية.
  const continueRowFocus = useRowFocus();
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

  if (
    loading &&
    !channels.length &&
    !movies.length &&
    !series.length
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

  const favoriteChannels = channels.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'channel' &&
        fav.id === item.id
    )
  );

  const favoriteMovies = movies.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'movie' &&
        fav.id === item.id
    )
  );

  const favoriteSeries = series.filter((item) =>
    favorites.some(
      (fav) =>
        fav.kind === 'series' &&
        fav.id === item.id
    )
  );

  const favoriteMedia = [
    ...favoriteMovies,
    ...favoriteSeries,
  ];

  const resumeItem = (
    item: (typeof continueWatching)[number]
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
            Math.floor(item.positionSeconds)
          )
        ),

        continueKey: item.key,
      },
    });
  };

  const openChannel = (item: (typeof channels)[number]) => {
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

  const openMovie = (item: (typeof movies)[number]) => {
    router.push({
      pathname: '/movie/[id]',
      params: { id: item.id },
    });
  };

  const openSeries = (item: (typeof series)[number]) => {
    router.push({
      pathname: '/series/[id]',
      params: { id: item.id },
    });
  };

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
          paddingBottom: insets.bottom + 32,
        }}
      >
        {/* HEADER */}
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 10,
            },
          ]}
        >
          <BrandMark />

          <View style={styles.headerActions}>
            <Pressable
              accessibilityLabel="بحث"
              focusable
              onPress={() => router.push('/search')}
              style={({ pressed, focused }) => [
                styles.headerButton,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <Feather
                name="search"
                size={19}
                color={colors.foreground}
              />
            </Pressable>

            <Pressable
              accessibilityLabel={t('settings')}
              focusable
              onPress={() => router.push('/settings')}
              style={({ pressed, focused }) => [
                styles.headerButton,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <Feather
                name="settings"
                size={19}
                color={colors.foreground}
              />
            </Pressable>

            <Pressable
              accessibilityLabel={t('sign_out')}
              focusable
              onPress={signOut}
              style={({ pressed, focused }) => [
                styles.headerButton,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <Feather
                name="log-out"
                size={18}
                color={colors.mutedForeground}
              />
            </Pressable>
          </View>
        </View>

        {/* WELCOME */}
        <View style={styles.welcome}>
          <View style={styles.welcomeText}>
            <Text
              style={[
                styles.welcomeEyebrow,
                { color: colors.primary },
              ]}
            >
              {t('home_tagline')}
            </Text>

            <Text
              style={[
                styles.welcomeTitle,
                { color: colors.foreground },
              ]}
            >
              {t('home_welcome')}
            </Text>

            <Text
              style={[
                styles.welcomeDescription,
                { color: colors.mutedForeground },
              ]}
            >
              اكتشف عالم الترفيه في مكان واحد
            </Text>
          </View>

          <View
            style={[
              styles.liveIndicator,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.liveDot} />

            <Text
              style={[
                styles.liveIndicatorText,
                { color: colors.foreground },
              ]}
            >
              LIVE
            </Text>
          </View>
        </View>

        {/* HERO */}
        <View style={styles.heroContainer}>
          <Image
            source={require('../assets/images/hero.jpg')}
            style={styles.heroImage}
            contentFit="cover"
            transition={300}
          />

          <LinearGradient
            colors={[
              'rgba(5,8,18,0.05)',
              'rgba(5,8,18,0.45)',
              'rgba(5,8,18,0.96)',
            ]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.heroTop}>
            <View style={styles.heroTag}>
              <View style={styles.heroTagDot} />

              <Text style={styles.heroTagText}>
                JAZIRI IPTV
              </Text>
            </View>

            <Feather
              name="tv"
              size={24}
              color="#FFFFFF"
            />
          </View>

          <View style={styles.heroContent}>
            <Text style={styles.heroSubtitle}>
              عالم من الترفيه بين يديك
            </Text>

            <Text style={styles.heroTitle}>
              {t('home_hero_title')}
            </Text>

            <Text style={styles.heroDescription}>
              قنوات مباشرة، أفلام ومسلسلات
            </Text>

            <View style={styles.heroButtons}>
              <Pressable
                focusable
                onPress={() => {
                  if (channels.length > 0) {
                    openChannel(channels[0]);
                  } else {
                    router.push('/channels');
                  }
                }}
                style={({ pressed, focused }) => [
                  styles.heroPrimaryButton,
                  {
                    backgroundColor: colors.primary,
                    borderColor: focused
                      ? '#FFFFFF'
                      : colors.primary,
                  },
                  pressed && styles.pressed,
                  focused && styles.focused,
                ]}
              >
                <Feather
                  name="play"
                  size={17}
                  color={colors.primaryForeground}
                />

                <Text
                  style={[
                    styles.heroPrimaryText,
                    { color: colors.primaryForeground },
                  ]}
                >
                  {t('home_start_watching')}
                </Text>
              </Pressable>

              <Pressable
                focusable
                onPress={() => router.push('/search')}
                style={({ pressed, focused }) => [
                  styles.heroSecondaryButton,
                  focused && styles.focused,
                  pressed && styles.pressed,
                ]}
              >
                <Feather
                  name="search"
                  size={17}
                  color="#FFFFFF"
                />

                <Text style={styles.heroSecondaryText}>
                  اكتشف المحتوى
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* QUICK NAVIGATION */}
        <View style={styles.quickNavigation}>
          <View style={styles.quickNavigationHeader}>
            <Text
              style={[
                styles.quickNavigationTitle,
                { color: colors.foreground },
              ]}
            >
              تصفح JAZIRI
            </Text>

            <Text
              style={[
                styles.quickNavigationSubtitle,
                { color: colors.mutedForeground },
              ]}
            >
              ماذا تريد أن تشاهد؟
            </Text>
          </View>

          <View style={styles.quickGrid}>
            <Pressable
              focusable
              onPress={() => router.push('/channels')}
              style={({ pressed, focused }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <View
                style={[
                  styles.quickIcon,
                  { backgroundColor: 'rgba(34,197,94,0.13)' },
                ]}
              >
                <Feather
                  name="radio"
                  size={22}
                  color="#22C55E"
                />
              </View>

              <Text
                style={[
                  styles.quickTitle,
                  { color: colors.foreground },
                ]}
              >
                القنوات
              </Text>

              <Text
                style={[
                  styles.quickCount,
                  { color: colors.mutedForeground },
                ]}
              >
                {channels.length} قناة
              </Text>
            </Pressable>

            <Pressable
              focusable
              onPress={() => router.push('/movies')}
              style={({ pressed, focused }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <View
                style={[
                  styles.quickIcon,
                  { backgroundColor: 'rgba(59,130,246,0.13)' },
                ]}
              >
                <Feather
                  name="film"
                  size={22}
                  color="#3B82F6"
                />
              </View>

              <Text
                style={[
                  styles.quickTitle,
                  { color: colors.foreground },
                ]}
              >
                الأفلام
              </Text>

              <Text
                style={[
                  styles.quickCount,
                  { color: colors.mutedForeground },
                ]}
              >
                {movies.length} فيلم
              </Text>
            </Pressable>

            <Pressable
              focusable
              onPress={() => router.push('/series')}
              style={({ pressed, focused }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <View
                style={[
                  styles.quickIcon,
                  { backgroundColor: 'rgba(168,85,247,0.13)' },
                ]}
              >
                <Feather
                  name="layers"
                  size={22}
                  color="#A855F7"
                />
              </View>

              <Text
                style={[
                  styles.quickTitle,
                  { color: colors.foreground },
                ]}
              >
                المسلسلات
              </Text>

              <Text
                style={[
                  styles.quickCount,
                  { color: colors.mutedForeground },
                ]}
              >
                {series.length} مسلسل
              </Text>
            </Pressable>

            <Pressable
              focusable
              onPress={() => router.push('/match-day')}
              style={({ pressed, focused }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.border,
                },
                pressed && styles.pressed,
                focused && styles.focused,
              ]}
            >
              <View
                style={[
                  styles.quickIcon,
                  { backgroundColor: 'rgba(249,115,22,0.13)' },
                ]}
              >
                <Feather
                  name="calendar"
                  size={22}
                  color="#F97316"
                />
              </View>

              <Text
                style={[
                  styles.quickTitle,
                  { color: colors.foreground },
                ]}
              >
                مباريات اليوم
              </Text>

              <Text
                style={[
                  styles.quickCount,
                  { color: colors.mutedForeground },
                ]}
              >
                النتائج والمباريات
              </Text>
            </Pressable>
          </View>
        </View>

        {/* DEMO NOTICE */}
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
              name="cloud-off"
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
              pressed && styles.pressed,
              focused && styles.focused,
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
              {lastError} {t('home_retry_hint')}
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
                const progressRatio =
                  item.durationSeconds
                    ? Math.min(
                        1,
                        item.positionSeconds /
                          item.durationSeconds
                      )
                    : 0;

                return (
                  <Pressable
                    ref={continueRowFocus.setRef(index)}
                    {...continueRowFocus.focusProps(index)}
                    focusable
                    onPress={() => resumeItem(item)}
                    style={({ pressed, focused }) => [
                      styles.continueItem,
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
                          style={styles.continueImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Feather
                          name="film"
                          size={25}
                          color={colors.mutedForeground}
                        />
                      )}

                      <View
                        style={styles.continuePlay}
                      >
                        <Feather
                          name="play"
                          size={15}
                          color="#FFFFFF"
                        />
                      </View>

                      <View
                        style={styles.progressTrack}
                      >
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${progressRatio * 100}%`,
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
            title={t('home_live_channels')}
            count={`${channels.length} ${t('channel_unit')}`}
            onPress={() => {
              void loadAll('channels');
              router.push('/channels');
            }}
          />

          {channels.length > 0 ? (
            <FlatList
              data={channels.slice(0, 6)}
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
            title={t('home_featured_movies')}
            count={`${movies.length} ${t('movie_unit')}`}
            onPress={() => {
              void loadAll('movies');
              router.push('/movies');
            }}
          />

          {movies.length > 0 ? (
            <FlatList
              data={movies.slice(0, 8)}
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
            title={t('home_series_worth')}
            count={`${series.length} ${t('series_unit')}`}
            onPress={() => {
              void loadAll('series');
              router.push('/series');
            }}
          />

          {series.length > 0 ? (
            <FlatList
              data={series.slice(0, 8)}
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
                name="calendar"
                size={19}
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

/**
 * قسم فارغ عند عدم وجود محتوى.
 */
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
    width: 76,
    height: 76,
    borderRadius: 24,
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
    paddingHorizontal: 22,
    paddingBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerActions: {
    flexDirection: 'row',
    gap: 9,
  },

  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  welcome: {
    paddingHorizontal: 22,
    marginBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  welcomeText: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 5,
  },

  welcomeEyebrow: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  welcomeTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 27,
    textAlign: 'right',
  },

  welcomeDescription: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'right',
  },

  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginLeft: 10,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },

  liveIndicatorText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1,
  },

  heroContainer: {
    marginHorizontal: 20,
    height: 270,
    borderRadius: 25,
    overflow: 'hidden',
    backgroundColor: '#101827',
  },

  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  heroTop: {
    position: 'absolute',
    top: 17,
    left: 18,
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },

  heroTagDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },

  heroTagText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1,
  },

  heroContent: {
    position: 'absolute',
    left: 19,
    right: 19,
    bottom: 19,
    alignItems: 'flex-end',
    gap: 8,
  },

  heroSubtitle: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    textAlign: 'right',
  },

  heroTitle: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    textAlign: 'right',
  },

  heroDescription: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'right',
  },

  heroButtons: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 7,
  },

  heroPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },

  heroPrimaryText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  heroSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingHorizontal: 13,
    paddingVertical: 11,
  },

  heroSecondaryText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  quickNavigation: {
    marginTop: 27,
    paddingHorizontal: 20,
  },

  quickNavigationHeader: {
    alignItems: 'flex-end',
    gap: 4,
    marginBottom: 13,
  },

  quickNavigationTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },

  quickNavigationSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  quickGrid: {
    flexDirection: 'row-reverse',
    gap: 9,
  },

  quickCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 17,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quickTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    textAlign: 'center',
  },

  quickCount: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
    textAlign: 'center',
  },

  notice: {
    marginHorizontal: 20,
    marginTop: 17,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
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
    marginHorizontal: 20,
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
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
    marginTop: 28,
  },

  channelList: {
    paddingHorizontal: 20,
    gap: 11,
  },

  channelItem: {
    width: 250,
  },

  mediaList: {
    paddingHorizontal: 20,
    gap: 14,
  },

  mediaItem: {
    width: 126,
  },

  continueItem: {
    width: 154,
    gap: 8,
    borderRadius: 14,
  },

  continuePoster: {
    width: 154,
    height: 91,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  continueImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  continuePlay: {
    width: 34,
    height: 34,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },

  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },

  progressFill: {
    height: 4,
  },

  continueTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    textAlign: 'right',
  },

  emptySection: {
    marginHorizontal: 20,
    minHeight: 85,
    borderWidth: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  expiryCard: {
    marginHorizontal: 20,
    marginTop: 28,
    borderRadius: 17,
    borderWidth: 1,
    padding: 13,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 11,
  },

  expiryIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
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
    minWidth: 48,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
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
    marginTop: 28,
    gap: 5,
  },

  footerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 2,
  },

  footerSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },

  pressed: {
    opacity: 0.75,
  },

  focused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.025 }],
  },
});
