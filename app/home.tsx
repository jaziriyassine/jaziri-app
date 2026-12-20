
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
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
  'يناير', 'فبراير', 'مارس', 'أبريل',
  'مايو', 'يونيو', 'يوليو', 'أغسطس',
  'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

function formatExpiryInfo(expiryDate: string) {
  const date = new Date(expiryDate);

  if (Number.isNaN(date.getTime())) return null;

  const daysLeft = Math.ceil(
    (date.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
  );

  return {
    label: `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`,
    daysLeft,
    expired: daysLeft < 0,
  };
}

type NavItem = {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  route: string;
  color: string;
};

const NAV_ITEMS: NavItem[] = [
  { label: 'الرئيسية', icon: 'home', route: '/home', color: '#E50914' },
  { label: 'القنوات', icon: 'tv', route: '/channels', color: '#22C55E' },
  { label: 'الأفلام', icon: 'film', route: '/movies', color: '#3B82F6' },
  { label: 'المسلسلات', icon: 'layers', route: '/series', color: '#A855F7' },
  { label: 'مباريات اليوم', icon: 'calendar', route: '/match-day', color: '#F97316' },
];

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const isTVLayout = Platform.isTV || width >= 900;

  const {
    session,
    booting,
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
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  const favoriteChannels = channels.filter((item) =>
    favorites.some(
      (fav) => fav.kind === 'channel' && fav.id === item.id,
    ),
  );

  const favoriteMovies = movies.filter((item) =>
    favorites.some(
      (fav) => fav.kind === 'movie' && fav.id === item.id,
    ),
  );

  const favoriteSeries = series.filter((item) =>
    favorites.some(
      (fav) => fav.kind === 'series' && fav.id === item.id,
    ),
  );

  const favoriteMedia = [...favoriteMovies, ...favoriteSeries];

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

  const resumeItem = (item: (typeof continueWatching)[number]) => {
    router.push({
      pathname: '/player',
      params: {
        title: item.kind === 'episode'
          ? `${item.seriesTitle ?? ''} - ${item.title}`
          : item.title,
        url: item.videoUrl,
        kind: item.kind === 'episode' ? 'episode' : 'movie',
        resumeSeconds: String(Math.max(0, Math.floor(item.positionSeconds))),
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

  const openNavigation = (item: NavItem) => {
    router.push(item.route as never);
  };

  if (
    booting ||
    (loading &&
      channels.length === 0 &&
      movies.length === 0 &&
      series.length === 0)
  ) {
    return (
      <View style={[styles.loadingScreen, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingIcon, { backgroundColor: colors.card }]}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
        <Text style={[styles.loadingTitle, { color: colors.foreground }]}>
          {t('home_preparing')}
        </Text>
        <Text style={[styles.loadingSubtitle, { color: colors.mutedForeground }]}>
          JAZIRI IPTV
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {isTVLayout ? (
        <View style={[styles.sidebar, { paddingTop: insets.top + 18 }]}>
          <BrandMark large />

          <View style={styles.sidebarDivider} />

          <View style={styles.sidebarNav}>
            {NAV_ITEMS.map((item, index) => (
              <SidebarButton
                key={item.route}
                item={item}
                active={index === 0}
                onPress={() => openNavigation(item)}
              />
            ))}
          </View>

          <View style={styles.sidebarBottom}>
            <SidebarButton
              item={{
                label: t('settings'),
                icon: 'settings',
                route: '/settings',
                color: colors.primary,
              }}
              onPress={() => router.push('/settings')}
            />
            <SidebarButton
              item={{
                label: t('sign_out'),
                icon: 'log-out',
                route: '/',
                color: colors.destructive,
              }}
              onPress={signOut}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.main}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 32 },
          ]}
        >
          {/* HEADER */}
          <View
            style={[
              styles.header,
              { paddingTop: isTVLayout ? 14 : insets.top + 8 },
            ]}
          >
            {!isTVLayout ? <BrandMark /> : (
              <View style={styles.welcomeBlock}>
                <Text style={[styles.welcomeTitle, { color: colors.foreground }]}>
                  أهلاً بك في JAZIRI IPTV
                </Text>
                <Text style={[styles.welcomeSubtitle, { color: colors.mutedForeground }]}>
                  عالم الترفيه بين يديك
                </Text>
              </View>
            )}

            <View style={styles.headerActions}>
              <HeaderButton
                icon="search"
                label="بحث"
                colors={colors}
                onPress={() => router.push('/search')}
              />
              {!isTVLayout ? (
                <>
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
                </>
              ) : null}
            </View>
          </View>

          {/* HERO */}
          <View style={[styles.heroWrapper, isTVLayout && styles.heroWrapperTV]}>
            <View style={[styles.hero, isTVLayout && styles.heroTV]}>
              <Image
                source={require('../assets/images/hero.jpg')}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={250}
              />

              <LinearGradient
                colors={[
                  'rgba(5,8,18,0.05)',
                  'rgba(5,8,18,0.48)',
                  'rgba(5,8,18,0.96)',
                ]}
                locations={[0, 0.43, 1]}
                style={StyleSheet.absoluteFill}
              />

              <LinearGradient
                colors={['rgba(5,8,18,0.68)', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.heroSideShade}
              />

              <View style={styles.heroTop}>
                <View style={styles.heroBrandBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.heroBrandText}>JAZIRI IPTV</Text>
                </View>
                <Feather name="monitor" size={24} color="#FFFFFF" />
              </View>

              <View style={styles.heroContent}>
                <Text style={styles.heroEyebrow}>استمتع بتجربة مشاهدة مختلفة</Text>
                <Text style={[styles.heroTitle, isTVLayout && styles.heroTitleTV]}>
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

              <View style={styles.heroDecoration}>
                <View style={styles.heroDecorationLine} />
                <Text style={styles.heroDecorationText}>YOUR ENTERTAINMENT WORLD</Text>
              </View>
            </View>
          </View>

          {/* MOBILE NAVIGATION */}
          {!isTVLayout ? (
            <View style={styles.mobileNavigation}>
              {NAV_ITEMS.map((item) => (
                <NavigationCard
                  key={item.route}
                  item={item}
                  colors={colors}
                  onPress={() => openNavigation(item)}
                />
              ))}
            </View>
          ) : null}

          {/* DEMO MODE */}
          {demoMode ? (
            <View
              style={[
                styles.notice,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Feather name="info" size={17} color={colors.primary} />
              <Text style={[styles.noticeText, { color: colors.mutedForeground }]}>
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
                  borderColor: focused ? colors.primary : colors.destructive,
                },
                focused && styles.focused,
                pressed && styles.pressed,
              ]}
            >
              <Feather name="refresh-cw" size={17} color={colors.destructive} />
              <Text style={[styles.errorText, { color: colors.destructive }]}>
                {lastError} · اضغط لإعادة المحاولة
              </Text>
            </Pressable>
          ) : null}

          {/* QUICK STATS */}
          <View style={styles.statsRow}>
            <StatCard
              icon="tv"
              label="قنوات مباشرة"
              value={channels.length.toLocaleString()}
              color="#22C55E"
              colors={colors}
            />
            <StatCard
              icon="film"
              label="أفلام"
              value={movies.length.toLocaleString()}
              color="#3B82F6"
              colors={colors}
            />
            <StatCard
              icon="layers"
              label="مسلسلات"
              value={series.length.toLocaleString()}
              color="#A855F7"
              colors={colors}
            />
          </View>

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
                  const progress = item.durationSeconds && item.durationSeconds > 0
                    ? Math.min(1, item.positionSeconds / item.durationSeconds)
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
                          backgroundColor: colors.card,
                          borderColor: focused ? colors.primary : colors.border,
                        },
                        focused && styles.focused,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.continuePoster}>
                        {item.posterUrl ? (
                          <Image
                            source={{ uri: item.posterUrl }}
                            style={StyleSheet.absoluteFill}
                            contentFit="cover"
                          />
                        ) : (
                          <View style={styles.continuePlaceholder}>
                            <Feather name="film" size={28} color={colors.mutedForeground} />
                          </View>
                        )}

                        <View style={styles.continuePlay}>
                          <Feather name="play" size={17} color="#FFFFFF" />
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
                        style={[styles.continueTitle, { color: colors.foreground }]}
                      >
                        {item.title}
                      </Text>
                      <Text style={[styles.continueSubtitle, { color: colors.mutedForeground }]}>
                        متابعة التشغيل
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}

          {/* FAVORITES */}
          {favoriteChannels.length > 0 || favoriteMedia.length > 0 ? (
            <View style={styles.section}>
              <SectionTitle
                title="المفضلة"
                count={`${favoriteChannels.length + favoriteMedia.length}`}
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
                  keyExtractor={(item) => `${'seasons' in item ? 'series' : 'movie'}:${item.id}`}
                  contentContainerStyle={styles.mediaList}
                  showsHorizontalScrollIndicator={false}
                  renderItem={({ item, index }) => (
                    <View style={styles.mediaItem}>
                      <MediaCard
                        item={item}
                        onPress={() => {
                          if ('seasons' in item) {
                            openSeries(item);
                          } else {
                            openMovie(item);
                          }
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
                data={channels.slice(0, 10)}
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
              <EmptySection text="لا توجد قنوات متاحة حالياً" colors={colors} />
            )}
          </View>

          {/* MOVIES */}
          <View style={styles.section}>
            <SectionTitle
              title="أفلام مقترحة"
              count={`${movies.length} فيلم`}
              onPress={() => {
                void loadAll('movies');
                router.push('/movies');
              }}
            />

            {movies.length > 0 ? (
              <FlatList
                data={movies.slice(0, 12)}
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
              <EmptySection text="لا توجد أفلام متاحة حالياً" colors={colors} />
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
                data={series.slice(0, 12)}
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
              <EmptySection text="لا توجد مسلسلات متاحة حالياً" colors={colors} />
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
                      ? `${colors.destructive}20`
                      : `${colors.primary}20`,
                  },
                ]}
              >
                <Feather
                  name="calendar"
                  size={20}
                  color={expiryInfo.expired ? colors.destructive : colors.primary}
                />
              </View>

              <View style={styles.expiryContent}>
                <Text style={[styles.expiryTitle, { color: colors.foreground }]}>
                  حالة الاشتراك
                </Text>
                <Text style={[styles.expiryText, { color: colors.mutedForeground }]}>
                  {expiryInfo.expired
                    ? `انتهى الاشتراك في ${expiryInfo.label}`
                    : `ينتهي الاشتراك في ${expiryInfo.label}`}
                </Text>
              </View>

              <View
                style={[
                  styles.daysBadge,
                  {
                    backgroundColor: expiryInfo.expired
                      ? `${colors.destructive}20`
                      : `${colors.primary}20`,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.daysNumber,
                    {
                      color: expiryInfo.expired
                        ? colors.destructive
                        : colors.primary,
                    },
                  ]}
                >
                  {Math.abs(expiryInfo.daysLeft)}
                </Text>
                <Text style={[styles.daysLabel, { color: colors.mutedForeground }]}>
                  {expiryInfo.expired ? 'منذ يوم' : 'يوم متبقٍ'}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.footer}>
            <BrandMark />
            <Text style={[styles.footerSubtitle, { color: colors.mutedForeground }]}>
              تجربة ترفيهية تجمع كل ما تحب
            </Text>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function SidebarButton({
  item,
  active = false,
  onPress,
}: {
  item: NavItem;
  active?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ focused, pressed }) => [
        styles.sidebarButton,
        active && { backgroundColor: `${item.color}20` },
        focused && {
          backgroundColor: colors.card,
          borderColor: colors.primary,
          transform: [{ scale: 1.04 }],
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.sidebarIcon,
          { backgroundColor: active ? item.color : colors.card },
        ]}
      >
        <Feather
          name={item.icon}
          size={19}
          color={active ? '#FFFFFF' : colors.mutedForeground}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.sidebarLabel,
          { color: active ? colors.foreground : colors.mutedForeground },
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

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
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.headerButton,
        {
          backgroundColor: colors.card,
          borderColor: focused ? colors.primary : colors.border,
        },
        focused && styles.focused,
        pressed && styles.pressed,
      ]}
    >
      <Feather name={icon} size={17} color={colors.foreground} />
      <Text style={[styles.headerButtonText, { color: colors.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  icon,
  primary = false,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.actionButton,
        primary ? styles.actionPrimary : styles.actionSecondary,
        focused && styles.actionFocused,
        pressed && styles.pressed,
      ]}
    >
      <Feather name={icon} size={15} color="#FFFFFF" />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function NavigationCard({
  item,
  colors,
  onPress,
}: {
  item: NavItem;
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
          borderColor: focused ? colors.primary : colors.border,
        },
        focused && styles.focused,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.navigationIcon, { backgroundColor: `${item.color}20` }]}>
        <Feather name={item.icon} size={20} color={item.color} />
      </View>
      <Text numberOfLines={1} style={[styles.navigationTitle, { color: colors.foreground }]}>
        {item.label}
      </Text>
      <Feather name="chevron-left" size={15} color={colors.mutedForeground} />
    </Pressable>
  );
}

function StatCard({
  icon,
  label,
  value,
  color,
  colors,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  value: string;
  color: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.statIcon, { backgroundColor: `${color}20` }]}>
        <Feather name={icon} size={17} color={color} />
      </View>
      <View style={styles.statInfo}>
        <Text style={[styles.statValue, { color: colors.foreground }]}>{value}</Text>
        <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
      </View>
    </View>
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
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Feather name="inbox" size={21} color={colors.mutedForeground} />
      <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },

  main: {
    flex: 1,
    minWidth: 0,
  },

  sidebar: {
    width: 104,
    paddingHorizontal: 10,
    paddingBottom: 18,
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.07)',
    backgroundColor: '#090D18',
  },

  sidebarDivider: {
    width: '70%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
    marginVertical: 23,
  },

  sidebarNav: {
    width: '100%',
    alignItems: 'center',
    gap: 9,
  },

  sidebarBottom: {
    marginTop: 'auto',
    width: '100%',
    alignItems: 'center',
    gap: 8,
  },

  sidebarButton: {
    width: '100%',
    minHeight: 68,
    paddingVertical: 7,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },

  sidebarIcon: {
    width: 35,
    height: 35,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sidebarLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
    textAlign: 'center',
  },

  scrollContent: {
    paddingBottom: 28,
  },

  header: {
    minHeight: 65,
    paddingHorizontal: 24,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  welcomeBlock: {
    gap: 5,
  },

  welcomeTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 19,
    textAlign: 'left',
  },

  welcomeSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'left',
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  headerButton: {
    minHeight: 39,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  headerButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },

  heroWrapper: {
    paddingHorizontal: 18,
    marginTop: 5,
  },

  heroWrapperTV: {
    paddingHorizontal: 24,
  },

  hero: {
    height: 270,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },

  heroTV: {
    height: 340,
    borderRadius: 25,
  },

  heroSideShade: {
    ...StyleSheet.absoluteFillObject,
  },

  heroTop: {
    position: 'absolute',
    top: 17,
    left: 19,
    right: 19,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  heroBrandBadge: {
    backgroundColor: 'rgba(8,11,22,0.68)',
    borderRadius: 30,
    paddingHorizontal: 11,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },

  heroBrandText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
    letterSpacing: 1,
  },

  heroContent: {
    position: 'absolute',
    left: 22,
    right: 22,
    bottom: 22,
    alignItems: 'flex-end',
    gap: 8,
  },

  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    textAlign: 'right',
  },

  heroTitle: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    textAlign: 'right',
  },

  heroTitleTV: {
    fontSize: 35,
  },

  heroDescription: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'right',
  },

  heroActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 7,
  },

  heroDecoration: {
    position: 'absolute',
    top: '50%',
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    opacity: 0.65,
  },

  heroDecorationLine: {
    width: 28,
    height: 2,
    backgroundColor: '#FFFFFF',
  },

  heroDecorationText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 8,
    letterSpacing: 1.4,
  },

  actionButton: {
    minHeight: 40,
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
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderColor: 'rgba(255,255,255,0.42)',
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

  mobileNavigation: {
    paddingHorizontal: 18,
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  navigationCard: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 61,
    paddingHorizontal: 10,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 7,
  },

  navigationIcon: {
    width: 35,
    height: 35,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  navigationTitle: {
    flex: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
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

  statsRow: {
    paddingHorizontal: 22,
    marginTop: 17,
    flexDirection: 'row',
    gap: 9,
  },

  statCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 65,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statInfo: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    gap: 3,
  },

  statValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },

  statLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
    textAlign: 'right',
  },

  section: {
    marginTop: 25,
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
    width: 158,
    padding: 5,
    borderWidth: 1,
    borderRadius: 14,
    gap: 7,
  },

  continuePoster: {
    height: 90,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#151B2A',
  },

  continuePlaceholder: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  continuePlay: {
    width: 35,
    height: 35,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.68)',
  },

  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(0,0,0,0.72)',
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
    minHeight: 86,
    borderWidth: 1,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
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
    minWidth: 48,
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
    marginTop: 28,
    gap: 7,
  },

  footerSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },

  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
  },

  loadingIcon: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },

  loadingSubtitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    letterSpacing: 2,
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
