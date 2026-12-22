import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

type Props = { active: string };
const ITEMS = [
  { key: 'home', label: 'Home', icon: 'home' as const, route: '/home' },
  { key: 'channels', label: 'Live TV', icon: 'tv' as const, route: '/channels' },
  { key: 'movies', label: 'Movies', icon: 'film' as const, route: '/movies' },
  { key: 'series', label: 'TV Series', icon: 'monitor' as const, route: '/series' },
  { key: 'match-day', label: 'Sports', icon: 'activity' as const, route: '/match-day' },
];

function SidebarItem({ item, selected }: { item: typeof ITEMS[number]; selected: boolean }) {
  const { focused, onFocus, onBlur } = useFocusHighlight();
  return (
    <Pressable
      key={item.key}
      focusable
      onFocus={onFocus}
      onBlur={onBlur}
      onPress={() => router.push(item.route as never)}
      style={[styles.item, selected && styles.selected, focused && styles.focused]}
    >
      <Feather name={item.icon} size={18} color={selected ? '#55E5F4' : '#A8B4C3'} />
      <Text style={[styles.navText, selected && styles.selectedText]}>{item.label}</Text>
    </Pressable>
  );
}

export function AppSidebar({ active }: Props) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  if (!(Platform.isTV || width >= 900)) return null;

  return (
    <View style={[styles.rail, { backgroundColor: '#151F2D', borderColor: '#344253' }]}>
      <View style={styles.brand}>
        <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
          <Feather name="play" size={21} color="#07111D" />
        </View>
        <Text style={styles.brandText}>JAZIRI</Text>
        <Text style={styles.brandSub}>IPTV</Text>
      </View>
      <Pressable focusable onPress={() => router.push('/search')} style={styles.search}>
        <Feather name="search" size={17} color="#A8B4C3" />
        <Text style={styles.navText}>Search</Text>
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
          <Feather name="settings" size={18} color={active === 'settings' ? '#55E5F4' : '#A8B4C3'} />
          <Text style={[styles.navText, active === 'settings' && styles.selectedText]}>Settings</Text>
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
  rail: { position: 'absolute', zIndex: 50, left: 20, top: 24, bottom: 24, width: 164, borderRadius: 18, borderWidth: 1, padding: 12, overflow: 'hidden' },
  brand: { height: 104, alignItems: 'center', justifyContent: 'center', gap: 3 },
  brandMark: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  brandText: { color: '#F5F8FC', fontFamily: 'Inter_700Bold', fontSize: 14, letterSpacing: 2 },
  brandSub: { color: '#8FA0B2', fontFamily: 'Inter_500Medium', fontSize: 9, letterSpacing: 3 },
  search: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, marginBottom: 12 },
  items: { gap: 7 },
  item: { minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10 },
  selected: { backgroundColor: '#263747', borderColor: '#3A5668', borderLeftColor: '#55E5F4', borderLeftWidth: 3 },
  focused: { borderColor: '#55E5F4', backgroundColor: '#263747' },
  navText: { color: '#AAB7C6', fontFamily: 'Inter_500Medium', fontSize: 12 },
  selectedText: { color: '#F4FBFF', fontFamily: 'Inter_700Bold' },
  bottom: { marginTop: 'auto', gap: 12 },
  profile: { borderTopWidth: 1, borderTopColor: '#344253', paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#486477', alignItems: 'center', justifyContent: 'center' },
  profileText: { color: '#AAB7C6', fontFamily: 'Inter_600SemiBold', fontSize: 9, letterSpacing: .5 },
});
