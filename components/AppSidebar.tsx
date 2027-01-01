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
  { key: 'series', label: 'Series', icon: 'monitor' as const, route: '/series' },
  { key: 'favorites', label: 'Favorites', icon: 'star' as const, route: '/home?panel=favorites' },
];

export function AppSidebar({ active }: Props) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const { t, isRTL } = useLanguage();
  const tvLayout = Platform.isTV || width >= 900;

  const labelFor = (key: string, fallback: string) => {
    if (key === 'channels') return t('nav_live');
    if (key === 'movies') return t('nav_movies');
    if (key === 'series') return t('nav_series');
    if (key === 'favorites') return isRTL ? 'المفضلة' : 'Favorites';
    return fallback;
  };

  return (
    <View pointerEvents="box-none" style={[styles.position, tvLayout ? styles.topPosition : styles.bottomPosition]}>
      <View style={[styles.bar, tvLayout ? styles.tvBar : styles.mobileBar, { backgroundColor: 'rgba(5,13,34,0.96)', borderColor: colors.border }]}>
        {tvLayout ? (
          <View style={styles.brand}>
            <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
              <Feather name="play" size={17} color="#FFFFFF" />
            </View>
            <Text style={styles.brandText}>JAZIRI</Text>
            <Text style={styles.brandSub}>IPTV</Text>
          </View>
        ) : null}
        <View style={[styles.items, tvLayout ? styles.tvItems : styles.mobileItems]}>
          {ITEMS.map((item) => {
            const selected = active === item.key || (item.key === 'channels' && active === 'guide');
            return (
              <Pressable
                key={item.key}
                focusable
                accessibilityRole="button"
                accessibilityLabel={labelFor(item.key, item.label)}
                onPress={() => item.key === 'favorites' ? router.push('/home?panel=favorites' as never) : router.push(item.route as never)}
                style={[styles.item, selected && { backgroundColor: 'rgba(22,139,255,0.18)', borderColor: colors.primary }, !tvLayout && styles.mobileItem]}
              >
                <Feather name={item.icon} size={tvLayout ? 18 : 20} color={selected ? '#FFFFFF' : '#9BB1D0'} />
                {tvLayout ? <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>{labelFor(item.key, item.label)}</Text> : null}
              </Pressable>
            );
          })}
        </View>
        <Pressable focusable accessibilityRole="button" accessibilityLabel={t('nav_search')} onPress={() => router.push('/search')} style={[styles.utility, !tvLayout && styles.mobileUtility]}>
          <Feather name="search" size={19} color="#D9E9FF" />
          {tvLayout ? <Text style={styles.label}>{t('nav_search')}</Text> : null}
        </Pressable>
        <Pressable focusable accessibilityRole="button" accessibilityLabel={t('nav_settings')} onPress={() => router.push('/settings')} style={[styles.utility, !tvLayout && styles.mobileUtility]}>
          <Feather name="settings" size={19} color="#D9E9FF" />
          {tvLayout ? <Text style={styles.label}>{t('nav_settings')}</Text> : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 12, right: 12, zIndex: 100, alignItems: 'center' },
  topPosition: { top: 10 },
  bottomPosition: { bottom: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, padding: 7, gap: 8 },
  tvBar: { width: '100%', maxWidth: 1180, minHeight: 62, paddingHorizontal: 14 },
  mobileBar: { width: '100%', justifyContent: 'space-around', minHeight: 62, paddingHorizontal: 5 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingRight: 12, borderRightWidth: 1, borderRightColor: '#25446F' },
  brandMark: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#F4F8FF', fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 1.2 },
  brandSub: { color: '#62B3FF', fontFamily: 'Inter_700Bold', fontSize: 8, letterSpacing: 1 },
  items: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  tvItems: { justifyContent: 'space-evenly', gap: 5 },
  mobileItems: { justifyContent: 'space-around' },
  item: { minHeight: 42, minWidth: 42, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mobileItem: { flex: 1, paddingHorizontal: 2, minWidth: 38, minHeight: 46 },
  label: { color: '#B8CBE5', fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  selectedLabel: { color: '#FFFFFF' },
  utility: { minHeight: 42, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  mobileUtility: { width: 38, paddingHorizontal: 0 },
});
