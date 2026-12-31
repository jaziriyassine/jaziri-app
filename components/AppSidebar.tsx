import React from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';

type Props = { active: string };
const ITEMS = [
  { key: 'home', label: 'Home', icon: 'home' as const, route: '/home' },
  { key: 'channels', label: 'Live TV', icon: 'tv' as const, route: '/channels' },
  { key: 'movies', label: 'Movies', icon: 'film' as const, route: '/movies' },
  { key: 'series', label: 'TV Series', icon: 'monitor' as const, route: '/series' },
  { key: 'match-day', label: 'Sports', icon: 'activity' as const, route: '/match-day' },
  { key: 'guide', label: 'TV Guide', icon: 'calendar' as const, route: '/guide' },
];

function SidebarItem({ item, selected }: { item: typeof ITEMS[number]; selected: boolean }) {
  const colors = useColors();
  const { t } = useLanguage();
  return (
    <Pressable
      key={item.key}
      focusable
      onPress={() => router.push(item.route as never)}
      style={[styles.item, selected && styles.selected]}
    >
      <Feather name={item.icon} size={18} color={selected ? colors.primary : colors.mutedForeground} />
      <Text style={[styles.navText, selected && styles.selectedText]}>{item.key === 'channels' ? t('nav_live') : item.key === 'movies' ? t('nav_movies') : item.key === 'series' ? t('nav_series') : item.key === 'match-day' ? t('nav_match') : item.label}</Text>
    </Pressable>
  );
}

export function AppSidebar({ active }: Props) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const { t } = useLanguage();
  if (!(Platform.isTV || width >= 900)) return null;

  return (
    <View style={[styles.rail, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.brand}>
        <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
          <Feather name="play" size={21} color={colors.primaryForeground} />
        </View>
        <Text style={styles.brandText}>JAZIRI</Text>
        <Text style={styles.brandSub}>IPTV</Text>
      </View>
      <Pressable focusable onPress={() => router.push('/search')} style={styles.search}>
        <Feather name="search" size={17} color="#9AA5B8" />
        <Text style={styles.navText}>{t('nav_search')}</Text>
      </Pressable>
      <View style={styles.items}>
        {ITEMS.map(item => (
          <SidebarItem
            key={item.key}
            item={item}
            selected={active === item.key || (item.key === 'channels' && active === 'guide')}
          />
        ))}
      </View>
      <View style={styles.bottom}>
        <Pressable focusable onPress={() => router.push('/settings')} style={[styles.item, active === 'settings' && styles.selected]}>
          <Feather name="settings" size={18} color={active === 'settings' ? colors.primary : colors.mutedForeground} />
          <Text style={[styles.navText, active === 'settings' && styles.selectedText]}>{t('nav_settings')}</Text>
        </Pressable>
        <View style={styles.profile}>
          <View style={styles.avatar}><Feather name="user" size={16} color="#E8F4FA" /></View>
          <Text style={styles.profileText}>JAZIRI USER</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { position: 'absolute', zIndex: 50, left: 20, top: 20, bottom: 20, width: 164, borderRadius: 18, borderWidth: 1, padding: 12, overflow: 'hidden' },
  brand: { height: 104, alignItems: 'center', justifyContent: 'center', gap: 3 },
  brandMark: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  brandText: { color: '#ECEAE4', fontFamily: 'Inter_700Bold', fontSize: 14, letterSpacing: 2 },
  brandSub: { color: '#9AA5B8', fontFamily: 'Inter_500Medium', fontSize: 9, letterSpacing: 3 },
  search: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, marginBottom: 12 },
  items: { gap: 7 },
  item: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10 },
  selected: { backgroundColor: '#172238', borderLeftColor: '#D4AF37', borderLeftWidth: 3 },
  navText: { color: '#9AA5B8', fontFamily: 'Inter_500Medium', fontSize: 12 },
  selectedText: { color: '#ECEAE4', fontFamily: 'Inter_700Bold' },
  bottom: { marginTop: 'auto', gap: 12 },
  profile: { borderTopWidth: 1, borderTopColor: '#222D43', paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#121B2E', alignItems: 'center', justifyContent: 'center' },
  profileText: { color: '#9AA5B8', fontFamily: 'Inter_600SemiBold', fontSize: 9, letterSpacing: .5 },
});
