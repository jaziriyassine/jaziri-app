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

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';

import { useRowFocus } from '@/utils/tv/FocusManager';
import { useGlobalRemoteShortcuts } from '@/utils/tv/useGlobalRemoteShortcuts';

type NavItem = {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  route: string;
  color: string;
};

const NAV_ITEMS: NavItem[] = [
  {
    label: 'الرئيسية',
    icon: 'home',
    route: '/home',
    color: '#20C9D2',
  },
  {
    label: 'القنوات المباشرة',
    icon: 'tv',
    route: '/channels',
    color: '#F05A68',
  },
  {
    label: 'الأفلام',
    icon: 'film',
    route: '/movies',
    color: '#A78BFA',
  },
  {
    label: 'المسلسلات',
    icon: 'layers',
    route: '/series',
    color: '#38BDF8',
  },
  {
    label: 'مباريات اليوم',
    icon: 'calendar',
    route: '/match-day',
    color: '#34D399',
  },
];

const QUICK_ITEMS = [
  {
    label: 'القنوات المباشرة',
    subtitle: 'شاهد قنواتك المفضلة',
    icon: 'tv' as const,
    color: '#F05A68',
    route: '/channels',
  },
  {
    label: 'الأفلام',
    subtitle: 'اكتشف عالم الأفلام',
    icon: 'film' as const,
    color: '#A78BFA',
    route: '/movies',
  },
  {
    label: 'المسلسلات',
    subtitle: 'تابع حلقاتك',
    icon: 'layers' as const,
    color: '#38BDF8',
    route: '/series',
  },
  {
    label: 'مباريات اليوم',
    subtitle: 'تابع المباريات',
    icon: 'calendar' as const,
    color: '#34D399',
    route: '/match-day',
  },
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
    loading,
    lastError,
    refreshCatalog,
    loadAll,
    signOut,
  } = useApp();

  const { t } = useLanguage();
  const { continueWatching } = useLibrary();

  useGlobalRemoteShortcuts();

  const continueFocus = useRowFocus();
  const channelFocus = useRowFocus();

  useEffect(() => {
    if (!booting && !session) {
      router.replace('/');
    }
  }, [booting, session]);

  const openNavigation = (route: string) => {
    router.push(route as never);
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

  const openFirstChannel = () => {
    if (channels.length > 0) {
      openChannel(channels[0]);
    } else {
      router.push('/channels');
    }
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
        kind: item.kind === 'episode' ? 'episode' : 'movie',
        resumeSeconds: String(
          Math.max(0, Math.floor(item.positionSeconds)),
        ),
        continueKey: item.key,
      },
    });
  };

  if (
    booting ||
    (loading &&
      channels.length === 0)
  ) {
    return (
      <View
        style={[
          styles.loadingScreen,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text
          style={[
            styles.loadingText,
            { color: colors.foreground },
          ]}
        >
          {t('home_preparing')}
        </Text>

        <Text
          style={[
            styles.loadingBrand,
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
      {/* TV SIDEBAR */}
      {isTVLayout ? (
        <View
          style={[
            styles.sidebar,
            { paddingTop: insets.top + 20 },
          ]}
        >
          <BrandMark large />

          <View style={styles.sidebarDivider} />

          <View style={styles.sidebarNavigation}>
            {NAV_ITEMS.map((item, index) => (
              <SidebarButton
                key={item.route}
                item={item}
                active={index === 0}
                onPress={() => openNavigation(item.route)}
              />
            ))}
          </View>

          <View style={styles.sidebarBottom}>
            <SidebarButton
              item={{
                label: 'الإعدادات',
                icon: 'settings',
                route: '/settings',
                color: colors.primary,
              }}
              onPress={() => router.push('/settings')}
            />

            <SidebarButton
              item={{
                label: 'تسجيل الخروج',
                icon: 'log-out',
                route: '/',
                color: colors.destructive,
              }}
              onPress={() => void signOut()}
            />
          </View>
        </View>
      ) : null}

      {/* MAIN */}
      <View style={styles.main}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: isTVLayout ? 12 : insets.top + 8,
              paddingBottom: insets.bottom + 24,
            },
          ]}
        >
          {/* HEADER */}
          <View style={styles.header}>
            {!isTVLayout ? (
              <BrandMark />
            ) : (
              <View style={styles.welcome}>
                <Text
                  style={[
                    styles.welcomeTitle,
                    { color: colors.foreground },
                  ]}
                >
                  أهلاً بك في JAZIRI IPTV
                </Text>

                <Text
                  style={[
                    styles.welcomeSubtitle,
                    { color: colors.mutedForeground },
                  ]}
                >
                  عالم الترفيه بين يديك
                </Text>
              </View>
            )}

            <View style={styles.headerActions}>
              <HeaderButton
                icon="search"
                label="بحث"
                onPress={() => router.push('/search')}
              />

              {!isTVLayout ? (
                <HeaderButton
                  icon="settings"
                  label="الإعدادات"
                  onPress={() => router.push('/settings')}
                />
              ) : null}
            </View>
          </View>

          {/* HERO */}
          <View
            style={[
              styles.hero,
              isTVLayout && styles.heroTV,
            ]}
          >
            <Image
              source={require('../assets/images/hero.jpg')}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={300}
            />

            <LinearGradient
              colors={[
                'rgba(5,9,20,0.12)',
                'rgba(5,9,20,0.65)',
                'rgba(5,9,20,0.96)',
              ]}
              locations={[0, 0.48, 1]}
              style={StyleSheet.absoluteFill}
            />

            <LinearGradient
              colors={[
                'rgba(5,9,20,0.80)',
                'transparent',
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />

            <View style={styles.heroContent}>
              <View style={styles.heroBadge}>
                <View style={styles.heroDot} />
                <Text style={styles.heroBadgeText}>
                  JAZIRI IPTV
                </Text>
              </View>

              <Text
                style={[
                  styles.heroTitle,
                  isTVLayout && styles.heroTitleTV,
                ]}
              >
                {t('home_hero_title')}
              </Text>

              <Text style={styles.heroDescription}>
                قنوات مباشرة، أفلام ومسلسلات
                {'\n'}
                في تجربة واحدة.
              </Text>

              <View style={styles.heroActions}>
                <ActionButton
                  label={t('home_start_watching')}
                  icon="play"
                  primary
                  onPress={openFirstChannel}
                />

                <ActionButton
                  label="استكشف المحتوى"
                  icon="compass"
                  onPress={() => router.push('/search')}
                />
              </View>
            </View>
          </View>

          {/* MOBILE NAVIGATION */}
          {!isTVLayout ? (
            <View style={styles.quickGrid}>
              {QUICK_ITEMS.map((item) => (
                <QuickCard
                  key={item.route}
                  item={item}
                  onPress={() => openNavigation(item.route)}
                />
              ))}
            </View>
          ) : (
            <View style={styles.quickRow}>
              {QUICK_ITEMS.map((item) => (
                <QuickCard
                  key={item.route}
                  item={item}
                  onPress={() => openNavigation(item.route)}
                />
              ))}
            </View>
          )}

          {/* ERROR */}
          {lastError ? (
            <Pressable
              focusable
              onPress={() => void refreshCatalog()}
              style={({ focused, pressed }) => [
                styles.errorBox,
                {
                  backgroundColor: colors.card,
                  borderColor: focused
                    ? colors.primary
                    : colors.destructive,
                },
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
              <SectionHeader
                title="متابعة المشاهدة"
                subtitle="أكمل من حيث توقفت"
                onPress={() => router.push('/movies')}
              />

              <FlatList
                data={continueWatching.slice(0, 8)}
                horizontal
                inverted
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.key}
                contentContainerStyle={styles.continueList}
                renderItem={({ item, index }) => {
                  const progress =
                    item.durationSeconds &&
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
                      style={({ focused, pressed }) => [
                        styles.continueCard,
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
                      <View style={styles.continuePoster}>
                        {item.posterUrl ? (
                          <Image
                            source={{ uri: item.posterUrl }}
                            style={StyleSheet.absoluteFill}
                            contentFit="cover"
                          />
                        ) : (
                          <View
                            style={[
                              styles.posterPlaceholder,
                              { backgroundColor: colors.muted },
                            ]}
                          >
                            <Feather
                              name="film"
                              size={24}
                              color={colors.mutedForeground}
                            />
                          </View>
                        )}

                        <View style={styles.posterPlay}>
                          <Feather
                            name="play"
                            size={15}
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

                      <View style={styles.continueInfo}>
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
                      </View>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}

          {/* TOP CHANNELS */}
          <View style={styles.section}>
            <SectionHeader
              title="القنوات المباشرة"
              subtitle="شاهد قنواتك الآن"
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
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.channelList}
                renderItem={({ item, index }) => (
                  <View style={styles.channelItem}>
                    <ChannelCard
                      channel={item}
                      onPress={() => openChannel(item)}
                      focusRef={channelFocus.setRef(index)}
                      focusProps={channelFocus.focusProps(index)}
                    />
                  </View>
                )}
              />
            ) : (
              <View
                style={[
                  styles.emptyBox,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Feather
                  name="tv"
                  size={22}
                  color={colors.mutedForeground}
                />

                <Text
                  style={[
                    styles.emptyText,
                    { color: colors.mutedForeground },
                  ]}
                >
                  لا توجد قنوات متاحة حالياً
                </Text>
              </View>
            )}
          </View>

          {/* FOOTER */}
          <View style={styles.footer}>
            <Text
              style={[
                styles.footerText,
                { color: colors.mutedForeground },
              ]}
            >
              JAZIRI IPTV
            </Text>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/* SIDEBAR */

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
        {
          backgroundColor: active
            ? `${item.color}20`
            : 'transparent',
          borderColor: focused
            ? colors.primary
            : 'transparent',
        },
        focused && styles.focused,
        pressed && styles.pressed,
      ]}
    >
      <Feather
        name={item.icon}
        size={19}
        color={active ? item.color : colors.mutedForeground}
      />

      <Text
        numberOfLines={1}
        style={[
          styles.sidebarLabel,
          {
            color: active
              ? colors.foreground
              : colors.mutedForeground,
          },
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

/* HEADER BUTTON */

function HeaderButton({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ focused, pressed }) => [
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
        size={17}
        color={colors.foreground}
      />

      <Text
        style={[
          styles.headerButtonText,
          { color: colors.foreground },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/* HERO BUTTON */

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
      style={({ focused, pressed }) => [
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
        size={15}
        color="#FFFFFF"
      />

      <Text style={styles.actionText}>
        {label}
      </Text>
    </Pressable>
  );
}

/* QUICK NAVIGATION */

function QuickCard({
  item,
  onPress,
}: {
  item: (typeof QUICK_ITEMS)[number];
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      focusable
      onPress={onPress}
      style={({ focused, pressed }) => [
        styles.quickCard,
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
          styles.quickIcon,
          { backgroundColor: `${item.color}20` },
        ]}
      >
        <Feather
          name={item.icon}
          size={22}
          color={item.color}
        />
      </View>

      <View style={styles.quickText}>
        <Text
          numberOfLines={1}
          style={[
            styles.quickTitle,
            { color: colors.foreground },
          ]}
        >
          {item.label}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.quickSubtitle,
            { color: colors.mutedForeground },
          ]}
        >
          {item.subtitle}
        </Text>
      </View>

      <Feather
        name="chevron-left"
        size={17}
        color={colors.mutedForeground}
      />
    </Pressable>
  );
}

/* SECTION HEADER */

function SectionHeader({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeading}>
        <Text
          style={[
            styles.sectionTitle,
            { color: colors.foreground },
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.sectionSubtitle,
            { color: colors.mutedForeground },
          ]}
        >
          {subtitle}
        </Text>
      </View>

      <Pressable
        focusable
        onPress={onPress}
        style={({ focused, pressed }) => [
          styles.seeAll,
          focused && {
            borderColor: colors.primary,
          },
          pressed && styles.pressed,
        ]}
      >
        <Text
          style={[
            styles.seeAllText,
            { color: colors.primary },
          ]}
        >
          عرض الكل
        </Text>

        <Feather
          name="arrow-left"
          size={13}
          color={colors.primary}
        />
      </Pressable>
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

  scrollContent: {
    paddingHorizontal: 20,
    gap: 22,
  },

  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 13,
  },

  loadingText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },

  loadingBrand: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    letterSpacing: 2,
  },

  /* SIDEBAR */

  sidebar: {
    width: 190,
    paddingHorizontal: 13,
    paddingBottom: 18,
    alignItems: 'stretch',
    backgroundColor: '#101827',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.07)',
  },

  sidebarDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
    marginVertical: 25,
  },

  sidebarNavigation: {
    gap: 9,
  },

  sidebarBottom: {
    marginTop: 'auto',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    paddingTop: 13,
  },

  sidebarButton: {
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  sidebarLabel: {
    flex: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    textAlign: 'left',
  },

  /* HEADER */

  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  welcome: {
    gap: 4,
  },

  welcomeTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 19,
  },

  welcomeSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  headerActions: {
    flexDirection: 'row',
    gap: 9,
  },

  headerButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  headerButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },

  /* HERO */

  hero: {
    height: 245,
    borderRadius: 21,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: '#111827',
  },

  heroTV: {
    height: 275,
    borderRadius: 23,
  },

  heroContent: {
    padding: 23,
    alignItems: 'flex-start',
    gap: 10,
  },

  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },

  heroDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#22D3EE',
  },

  heroBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
    letterSpacing: 1.3,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    textAlign: 'left',
  },

  heroTitleTV: {
    fontSize: 35,
  },

  heroDescription: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'left',
  },

  heroActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 5,
  },

  actionButton: {
    minHeight: 41,
    paddingHorizontal: 14,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },

  actionPrimary: {
    backgroundColor: '#16BFD0',
    borderColor: '#16BFD0',
  },

  actionSecondary: {
    backgroundColor: 'rgba(15,23,42,0.72)',
  },

  actionFocused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
    transform: [{ scale: 1.04 }],
  },

  actionText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  /* QUICK CARDS */

  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },

  quickRow: {
    flexDirection: 'row',
    gap: 12,
  },

  quickCard: {
    flex: 1,
    minWidth: 130,
    minHeight: 73,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  quickIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quickText: {
    flex: 1,
    gap: 4,
  },

  quickTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  quickSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  /* SECTIONS */

  section: {
    gap: 13,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  sectionHeading: {
    gap: 4,
  },

  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },

  sectionSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },

  seeAll: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  seeAllText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
  },

  /* CONTINUE */

  continueList: {
    gap: 10,
    paddingVertical: 4,
  },

  continueCard: {
    width: 230,
    minHeight: 82,
    borderRadius: 14,
    borderWidth: 1,
    padding: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  continuePoster: {
    width: 92,
    height: 65,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#1E293B',
  },

  posterPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  posterPlay: {
    position: 'absolute',
    left: '38%',
    top: '35%',
    width: 25,
    height: 25,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  progressTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },

  progressFill: {
    height: '100%',
  },

  continueInfo: {
    flex: 1,
    gap: 6,
  },

  continueTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
  },

  continueSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 9,
  },

  /* CHANNELS */

  channelList: {
    gap: 10,
    paddingVertical: 5,
  },

  channelItem: {
    width: 155,
  },

  emptyBox: {
    minHeight: 75,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },

  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  /* ERROR & FOOTER */

  errorBox: {
    minHeight: 45,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  errorText: {
    flex: 1,
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },

  footer: {
    alignItems: 'center',
    paddingTop: 8,
  },

  footerText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    letterSpacing: 2,
  },

  focused: {
    borderWidth: 2,
    transform: [{ scale: 1.035 }],
  },

  pressed: {
    opacity: 0.78,
  },
});
