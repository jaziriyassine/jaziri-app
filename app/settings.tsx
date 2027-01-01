import React, { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusPressable } from '@/components/FocusPressable';
import { AppSidebar } from '@/components/AppSidebar';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import {
  DEFAULT_PLAYER_SETTINGS,
  getPlayerSettings,
  setAutoReplay,
  setAutoRestartChannel,
  setPreferredEngine,
  type PlayerSettings,
} from '@/utils/playerSettings';

type Tab = 'account' | 'player' | 'language' | 'general';
type Icon = React.ComponentProps<typeof Feather>['name'];

const DAY_MS = 86_400_000;
const EXPIRY_WARNING_DAYS = 7;

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session, demoMode, signOut, refreshCatalog, loading } = useApp();
  const { language, languagePreference, setLanguage, t, isRTL } = useLanguage();

  const [tab, setTab] = useState<Tab>('account');
  const [settings, setSettings] = useState<PlayerSettings>(DEFAULT_PLAYER_SETTINGS);

  useEffect(() => {
    let active = true;
    void getPlayerSettings().then((value) => {
      if (active) setSettings(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const L = (ar: string, fr: string, en: string) =>
    language === 'ar' ? ar : language === 'fr' ? fr : en;

  const wide = Platform.isTV || width >= 900;
  const row = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';

  // نحدّث الواجهة فورًا ونتراجع إذا فشل الحفظ.
  const update = async (patch: Partial<PlayerSettings>, save: () => Promise<void>) => {
    const previous = settings;
    setSettings({ ...previous, ...patch });
    try {
      await save();
    } catch {
      setSettings(previous);
      Alert.alert(t('settings'), t('settings_save_error'));
    }
  };

  const confirmSignOut = () =>
    Alert.alert(t('sign_out_confirm_title'), t('sign_out_confirm_message'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('sign_out'), style: 'destructive', onPress: () => void signOut() },
    ]);

  const expiry = session?.expiryDate ? new Date(session.expiryDate) : null;
  const daysLeft = expiry ? Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / DAY_MS)) : null;
  const expiringSoon = daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS;

  // دالة تُستدعى مباشرة (لا مكوّن) حتى لا يضيع تركيز الريموت عند إعادة الرسم.
  const renderRow = ({ icon, title, hint, value, onPress, disabled, danger, first }: {
    icon: Icon; title: string; hint?: string; value?: string; onPress?: () => void;
    disabled?: boolean; danger?: boolean; first?: boolean;
  }) => {
    const tint = danger ? colors.destructive : colors.primary;
    return (
      <FocusPressable
        focusable={Boolean(onPress)}
        hasTVPreferredFocus={first}
        disabled={disabled || !onPress}
        onPress={onPress}
        style={({ focused }) => [
          styles.row,
          { flexDirection: row, backgroundColor: colors.card, borderColor: focused ? colors.accent : colors.border },
          disabled && styles.disabled,
        ]}
      >
        <Feather name={icon} size={19} color={tint} />
        <View style={styles.flex}>
          <Text style={[styles.title, { textAlign, color: danger ? tint : colors.foreground }]}>{title}</Text>
          {hint ? <Text style={[styles.hint, { textAlign, color: colors.mutedForeground }]}>{hint}</Text> : null}
        </View>
        {value ? <Text style={[styles.value, { color: tint }]}>{value}</Text> : null}
      </FocusPressable>
    );
  };

  const tabs: [Tab, Icon, string][] = [
    ['account', 'user', L('حسابي', 'Mon compte', 'My account')],
    ['player', 'play-circle', t('player_section')],
    ['language', 'globe', t('language_section')],
    ['general', 'sliders', L('عام', 'Général', 'General')],
  ];

  const onOff = (on: boolean) => (on ? L('مفعّل', 'Activé', 'On') : L('متوقف', 'Désactivé', 'Off'));
  const engineName = (engine: PlayerSettings['preferredEngineChannels']) =>
    engine === 'vlc' ? t('engine_vlc') : t('engine_expo');

  const engineRow = (scope: 'channels' | 'movies') => {
    const key = scope === 'channels' ? 'preferredEngineChannels' : 'preferredEngineMovies';
    const next = settings[key] === 'vlc' ? 'expo' : 'vlc';
    return renderRow({
      icon: scope === 'channels' ? 'tv' : 'film',
      title: t(scope === 'channels' ? 'engine_channels_title' : 'engine_vod_title'),
      hint: t('engine_hint'),
      value: engineName(settings[key]),
      onPress: () => void update({ [key]: next }, () => setPreferredEngine(scope, next)),
    });
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <AppSidebar active="settings" />
      <View
        style={[styles.flex, {
          paddingTop: insets.top + (wide ? 86 : 14),
          paddingLeft: 16,
          paddingRight: 16,
        }]}
      >
        <View style={[styles.header, { flexDirection: row }]}>
          <FocusPressable
            focusable
            accessibilityLabel={L('رجوع', 'Retour', 'Back')}
            onPress={() => router.back()}
            style={({ focused }) => [styles.back, { backgroundColor: colors.card, borderColor: focused ? colors.accent : colors.border }]}
          >
            <Feather name={isRTL ? 'arrow-right' : 'arrow-left'} size={20} color={colors.foreground} />
          </FocusPressable>
          <Text style={[styles.heading, { color: colors.foreground }]}>{t('settings')}</Text>
        </View>

        <View style={[styles.flex, { flexDirection: wide ? row : 'column', gap: 16 }]}>
          <View style={wide ? styles.menu : [styles.menuCompact, { flexDirection: row }]}>
            {tabs.map(([id, icon, label], index) => (
              <FocusPressable
                key={id}
                focusable
                hasTVPreferredFocus={index === 0}
                accessibilityState={{ selected: tab === id }}
                onPress={() => setTab(id)}
                style={({ focused }) => [
                  styles.tab,
                  {
                    flexDirection: wide ? row : 'column',
                    backgroundColor: tab === id ? colors.primary : colors.card,
                    borderColor: focused ? colors.accent : colors.border,
                  },
                  !wide && styles.flex,
                ]}
              >
                <Feather name={icon} size={18} color={tab === id ? colors.primaryForeground : colors.primary} />
                <Text style={[styles.title, { color: tab === id ? colors.primaryForeground : colors.foreground }]}>{label}</Text>
              </FocusPressable>
            ))}
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={{ gap: 10, paddingBottom: insets.bottom + 96 }}
          >
            {tab === 'account' && (
              <>
                {renderRow({
                  icon: demoMode ? 'tool' : 'check-circle',
                  title: demoMode ? t('preview_mode') : t('account_active'),
                  hint: session?.code,
                  value: demoMode ? t('demo_badge') : t('active_badge'),
                })}
                {expiry && daysLeft !== null
                  ? renderRow({
                      icon: expiringSoon ? 'alert-triangle' : 'calendar',
                      danger: expiringSoon,
                      title: L('ينتهي الاشتراك', 'Expiration', 'Expires on'),
                      hint: expiry.toISOString().slice(0, 10),
                      value: L(`الأيام المتبقية: ${daysLeft}`, `Jours restants : ${daysLeft}`, `Days left: ${daysLeft}`),
                    })
                  : null}
                {renderRow({ icon: 'log-out', title: t('sign_out'), danger: true, onPress: confirmSignOut })}
              </>
            )}

            {tab === 'player' && (
              <>
                {renderRow({
                  icon: 'refresh-cw',
                  title: t('auto_restart_title'),
                  hint: t('auto_restart_hint'),
                  value: onOff(settings.autoRestartChannel),
                  onPress: () => void update(
                    { autoRestartChannel: !settings.autoRestartChannel },
                    () => setAutoRestartChannel(!settings.autoRestartChannel),
                  ),
                })}
                {renderRow({
                  icon: 'repeat',
                  title: t('auto_replay_title'),
                  hint: t('auto_replay_hint'),
                  value: onOff(settings.autoReplay),
                  onPress: () => void update(
                    { autoReplay: !settings.autoReplay },
                    () => setAutoReplay(!settings.autoReplay),
                  ),
                })}
                {engineRow('channels')}
                {engineRow('movies')}
              </>
            )}

            {tab === 'language' &&
              (['auto', 'ar', 'fr', 'en'] as const).map((code) => (
                <React.Fragment key={code}>
                  {renderRow({
                    icon: languagePreference === code ? 'check-circle' : 'circle',
                    title: t(`language_${code}`),
                    onPress: () => setLanguage(code),
                  })}
                </React.Fragment>
              ))}

            {tab === 'general' && (
              <>
                {!demoMode && renderRow({
                  icon: 'download-cloud',
                  title: loading ? t('refreshing_library') : t('refresh_library'),
                  hint: t('refresh_library_hint'),
                  disabled: loading,
                  onPress: () => void refreshCatalog(),
                })}
                {renderRow({
                  icon: 'shield',
                  title: L('لوحة تحكم الإدارة', 'Administration', 'Admin panel'),
                  onPress: () => router.push('/admin'),
                })}
                {renderRow({
                  icon: 'info',
                  title: L('إصدار التطبيق', 'Version', 'App version'),
                  value: Constants.expoConfig?.version ?? '—',
                })}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { alignItems: 'center', gap: 12, marginBottom: 16 },
  back: { width: 44, height: 44, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 24 },
  menu: { width: 190, gap: 8 },
  menuCompact: { gap: 8 },
  tab: { minHeight: 50, borderWidth: 2, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center', gap: 8 },
  row: { minHeight: 66, borderWidth: 2, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', gap: 14 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  hint: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 18, marginTop: 3 },
  value: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  disabled: { opacity: 0.5 },
});
