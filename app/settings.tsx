
import React, { useEffect, useState } from 'react';
import {
  Platform,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { AppSidebar } from '@/components/AppSidebar';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';

import {
  DEFAULT_PLAYER_SETTINGS,
  getPlayerSettings,
  setAutoReplay,
  setAutoRestartChannel,
  setPreferredEngine,
  type PlayerEngine,
} from '@/utils/playerSettings';

type AppColors = ReturnType<typeof useColors>;

type SwitchRowProps = {
  title: string;
  description: string;
  value: boolean;
  isRTL: boolean;
  colors: AppColors;
  onPress: () => void;
};

function SwitchRow({
  title,
  description,
  value,
  isRTL,
  colors,
  onPress,
}: SwitchRowProps) {
  return (
    <Pressable
      focusable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.settingRow,
        {
          backgroundColor: colors.card,
          borderColor: focused
            ? colors.accent
            : value
              ? colors.primary
              : colors.border,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.settingCopy,
          { alignItems: isRTL ? 'flex-end' : 'flex-start' },
        ]}
      >
        <Text
          style={[
            styles.settingTitle,
            {
              color: colors.foreground,
              textAlign: isRTL ? 'right' : 'left',
            },
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.settingHint,
            {
              color: colors.mutedForeground,
              textAlign: isRTL ? 'right' : 'left',
            },
          ]}
        >
          {description}
        </Text>
      </View>

      <View
        style={[
          styles.toggle,
          {
            backgroundColor: value ? colors.primary : colors.muted,
            borderColor: value ? colors.primary : colors.border,
          },
        ]}
      >
        <View
          style={[
            styles.toggleKnob,
            {
              backgroundColor: colors.primaryForeground,
              alignSelf: value
                ? isRTL
                  ? 'flex-start'
                  : 'flex-end'
                : isRTL
                  ? 'flex-end'
                  : 'flex-start',
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

type OptionProps = {
  label: string;
  selected: boolean;
  colors: AppColors;
  onPress: () => void;
};

function OptionButton({
  label,
  selected,
  colors,
  onPress,
}: OptionProps) {
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.option,
        {
          backgroundColor: selected ? colors.primary : colors.muted,
          borderColor: focused
            ? colors.accent
            : selected
              ? colors.primary
              : colors.border,
        },
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.optionText,
          {
            color: selected
              ? colors.primaryForeground
              : colors.foreground,
          },
        ]}
      >
        {label}
      </Text>

      {selected ? (
        <Feather
          name="check"
          size={15}
          color={colors.primaryForeground}
        />
      ) : null}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const {
    session,
    demoMode,
    signOut,
    refreshCatalog,
    loading,
  } = useApp();

  const { language, setLanguage, t, isRTL } = useLanguage();

  const [autoRestartChannel, setAutoRestartChannelState] = useState(
    DEFAULT_PLAYER_SETTINGS.autoRestartChannel,
  );

  const [autoReplay, setAutoReplayState] = useState(
    DEFAULT_PLAYER_SETTINGS.autoReplay,
  );

  const [engineChannels, setEngineChannels] = useState<PlayerEngine>(
    DEFAULT_PLAYER_SETTINGS.preferredEngineChannels,
  );

  const [engineMovies, setEngineMovies] = useState<PlayerEngine>(
    DEFAULT_PLAYER_SETTINGS.preferredEngineMovies,
  );

  useEffect(() => {
    let active = true;

    void getPlayerSettings().then((settings) => {
      if (!active) return;

      setAutoRestartChannelState(settings.autoRestartChannel);
      setAutoReplayState(settings.autoReplay);
      setEngineChannels(settings.preferredEngineChannels);
      setEngineMovies(settings.preferredEngineMovies);
    });

    return () => {
      active = false;
    };
  }, []);

  const showSaveError = () => {
    Alert.alert(t('settings'), t('settings_save_error'));
  };

  const toggleAutoRestart = async () => {
    const previous = autoRestartChannel;
    const next = !previous;

    setAutoRestartChannelState(next);

    try {
      await setAutoRestartChannel(next);
    } catch {
      setAutoRestartChannelState(previous);
      showSaveError();
    }
  };

  const toggleAutoReplay = async () => {
    const previous = autoReplay;
    const next = !previous;

    setAutoReplayState(next);

    try {
      await setAutoReplay(next);
    } catch {
      setAutoReplayState(previous);
      showSaveError();
    }
  };

  const chooseEngine = async (
    scope: 'channels' | 'movies',
    value: PlayerEngine,
  ) => {
    const previous =
      scope === 'channels' ? engineChannels : engineMovies;

    if (scope === 'channels') {
      setEngineChannels(value);
    } else {
      setEngineMovies(value);
    }

    try {
      await setPreferredEngine(scope, value);
    } catch {
      if (scope === 'channels') {
        setEngineChannels(previous);
      } else {
        setEngineMovies(previous);
      }

      showSaveError();
    }
  };

  const confirmSignOut = () => {
    Alert.alert(
      t('sign_out_confirm_title'),
      t('sign_out_confirm_message'),
      [
        {
          text: t('cancel'),
          style: 'cancel',
        },
        {
          text: t('sign_out'),
          style: 'destructive',
          onPress: () => {
            void signOut();
          },
        },
      ],
    );
  };

  const textAlign = isRTL ? 'right' : 'left';
  const rowDirection = isRTL ? 'row-reverse' : 'row';
  const sideAlignment = isRTL ? 'flex-end' : 'flex-start';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppSidebar active="settings" />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 30,
          paddingHorizontal: 20,
          paddingLeft: (Platform.isTV || width >= 900) ? 210 : 20,
        }}
      >
      {/* Header */}
      <View
        style={[
          styles.top,
          { flexDirection: rowDirection },
        ]}
      >
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel={t('settings')}
          onPress={() => router.back()}
          style={({ pressed, focused }) => [
            styles.back,
            {
              backgroundColor: colors.card,
              borderWidth: focused ? 2 : 0,
              borderColor: colors.accent,
            },
            pressed && styles.pressed,
          ]}
        >
          <Feather
            name={isRTL ? 'arrow-right' : 'arrow-left'}
            size={21}
            color={colors.foreground}
          />
        </Pressable>

        <View
          style={[
            styles.titleWrap,
            { alignItems: sideAlignment },
          ]}
        >
          <Text
            style={[
              styles.eyebrow,
              { color: colors.primary },
            ]}
          >
            {t('settings_eyebrow')}
          </Text>

          <Text
            style={[
              styles.title,
              { color: colors.foreground },
            ]}
          >
            {t('settings')}
          </Text>
        </View>
      </View>

      {/* Account */}
      <Text
        style={[
          styles.section,
          {
            color: colors.foreground,
            textAlign,
          },
        ]}
      >
        {t('account_section')}
      </Text>

      <View
        style={[
          styles.statusCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            flexDirection: rowDirection,
          },
        ]}
      >
        <View
          style={[
            styles.statusIcon,
            {
              backgroundColor: demoMode
                ? colors.accent
                : colors.primary,
            },
          ]}
        >
          <Feather
            name={demoMode ? 'tool' : 'check'}
            size={19}
            color="#070B14"
          />
        </View>

        <View
          style={[
            styles.statusCopy,
            { alignItems: sideAlignment },
          ]}
        >
          <Text
            style={[
              styles.statusTitle,
              { color: colors.foreground },
            ]}
          >
            {demoMode
              ? t('preview_mode')
              : t('account_active')}
          </Text>

          <Text
            style={[
              styles.statusSub,
              { color: colors.mutedForeground },
            ]}
          >
            {session?.code ?? '—'}
          </Text>
        </View>

        <View
          style={[
            styles.pill,
            {
              backgroundColor: demoMode
                ? colors.muted
                : colors.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.pillText,
              {
                color: demoMode
                  ? colors.mutedForeground
                  : colors.primaryForeground,
              },
            ]}
          >
            {demoMode
              ? t('demo_badge')
              : t('active_badge')}
          </Text>
        </View>
      </View>

      {/* Language */}
      <Text
        style={[
          styles.section,
          {
            color: colors.foreground,
            textAlign,
          },
        ]}
      >
        {t('language_section')}
      </Text>

      <View
        style={[
          styles.info,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <Text
          style={[
            styles.infoText,
            {
              color: colors.mutedForeground,
              textAlign,
            },
          ]}
        >
          {t('language_hint')}
        </Text>

        <View
          style={[
            styles.languageRow,
            { flexDirection: rowDirection },
          ]}
        >
<OptionButton
  label={t('language_ar')}
  selected={language === 'ar'}
  colors={colors}
  onPress={() => setLanguage('ar')}
/>

<OptionButton
  label={t('language_fr')}
  selected={language === 'fr'}
  colors={colors}
  onPress={() => setLanguage('fr')}
/>

<OptionButton
  label={t('language_en')}
  selected={language === 'en'}
  colors={colors}
  onPress={() => setLanguage('en')}
/>
        </View>
      </View>

      {/* Player settings */}
      <Text
        style={[
          styles.section,
          {
            color: colors.foreground,
            textAlign,
          },
        ]}
      >
        {t('player_section')}
      </Text>

      <View style={styles.settingGroup}>
        <SwitchRow
          title={t('auto_restart_title')}
          description={t('auto_restart_hint')}
          value={autoRestartChannel}
          isRTL={isRTL}
          colors={colors}
          onPress={() => void toggleAutoRestart()}
        />

        <SwitchRow
          title={t('auto_replay_title')}
          description={t('auto_replay_hint')}
          value={autoReplay}
          isRTL={isRTL}
          colors={colors}
          onPress={() => void toggleAutoReplay()}
        />
      </View>

      {/* Preferred engines */}
      <Text
        style={[
          styles.section,
          {
            color: colors.foreground,
            textAlign,
          },
        ]}
      >
        {t('engine_section')}
      </Text>

      <View
        style={[
          styles.info,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <Text
          style={[
            styles.infoText,
            { color: colors.mutedForeground, textAlign },
          ]}
        >
          {t('engine_hint')}
        </Text>

        <Text
          style={[
            styles.settingTitle,
            {
              color: colors.foreground,
              textAlign,
              marginTop: 5,
            },
          ]}
        >
          {t('engine_channels_title')}
        </Text>

        <View
          style={[
            styles.languageRow,
            { flexDirection: rowDirection },
          ]}
        >
          <OptionButton
            label={t('engine_vlc')}
            selected={engineChannels === 'vlc'}
            colors={colors}
            onPress={() => void chooseEngine('channels', 'vlc')}
          />

          <OptionButton
            label={t('engine_expo')}
            selected={engineChannels === 'expo'}
            colors={colors}
            onPress={() => void chooseEngine('channels', 'expo')}
          />
        </View>

        <Text
          style={[
            styles.settingTitle,
            {
              color: colors.foreground,
              textAlign,
              marginTop: 14,
            },
          ]}
        >
          {t('engine_vod_title')}
        </Text>

        <View
          style={[
            styles.languageRow,
            { flexDirection: rowDirection },
          ]}
        >
          <OptionButton
            label={t('engine_vlc')}
            selected={engineMovies === 'vlc'}
            colors={colors}
            onPress={() => void chooseEngine('movies', 'vlc')}
          />

          <OptionButton
            label={t('engine_expo')}
            selected={engineMovies === 'expo'}
            colors={colors}
            onPress={() => void chooseEngine('movies', 'expo')}
          />
        </View>
      </View>

      {/* Library */}
      {!demoMode ? (
        <>
          <Text
            style={[
              styles.section,
              {
                color: colors.foreground,
                textAlign,
              },
            ]}
          >
            {t('library_section')}
          </Text>

          <Pressable
            focusable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => void refreshCatalog()}
            style={({ pressed, focused }) => [
              styles.link,
              {
                backgroundColor: colors.muted,
                borderColor: focused
                  ? colors.accent
                  : colors.border,
                flexDirection: rowDirection,
              },
              pressed && styles.pressed,
              loading && styles.disabled,
            ]}
          >
            <Feather
              name="refresh-cw"
              size={17}
              color={colors.primary}
            />

            <Text
              style={[
                styles.linkText,
                { color: colors.foreground },
              ]}
            >
              {loading
                ? t('refreshing_library')
                : t('refresh_library')}
            </Text>
          </Pressable>

          <Text
            style={[
              styles.settingHint,
              {
                color: colors.mutedForeground,
                textAlign,
                marginTop: 8,
              },
            ]}
          >
            {t('refresh_library_hint')}
          </Text>
        </>
      ) : null}

      {/* Usage notes */}
      <Text
        style={[
          styles.section,
          {
            color: colors.foreground,
            textAlign,
          },
        ]}
      >
        {t('usage_notes')}
      </Text>

      <View
        style={[
          styles.info,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        {[t('usage_note_1'), t('usage_note_2'), t('usage_note_3')].map(
          (line, index) => (
            <View
              key={index}
              style={[
                styles.infoRow,
                { flexDirection: rowDirection },
              ]}
            >
              <Feather
                name="check-circle"
                size={15}
                color={colors.primary}
              />

              <Text
                style={[
                  styles.infoText,
                  {
                    color: colors.mutedForeground,
                    textAlign,
                  },
                ]}
              >
                {line}
              </Text>
            </View>
          ),
        )}
      </View>

      {/* Admin Control Center */}
      <Text
        style={[styles.section, { color: colors.foreground, textAlign }]}
      >
        JAZIRI CONTROL CENTER
      </Text>
      <Pressable
        focusable
        accessibilityRole="button"
        onPress={() => router.push('/admin')}
        style={({ pressed, focused }) => [
          styles.link,
          { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border, flexDirection: rowDirection },
          pressed && styles.pressed,
        ]}
      >
        <Feather name="shield" size={18} color={colors.primary} />
        <View style={{ flex: 1, alignItems: sideAlignment, gap: 3 }}>
          <Text style={[styles.linkText, { color: colors.foreground }]}>لوحة تحكم الإدارة</Text>
          <Text style={[styles.settingHint, { color: colors.mutedForeground, textAlign }]}>تتطلب حساب مدير موثّقاً عبر Firebase</Text>
        </View>
        <Feather name={isRTL ? 'chevron-left' : 'chevron-right'} size={17} color={colors.primary} />
      </Pressable>

      {/* Sign out */}
      <Pressable
        focusable
        accessibilityRole="button"
        onPress={confirmSignOut}
        style={({ pressed, focused }) => [
          styles.logout,
          {
            borderColor: focused
              ? colors.accent
              : colors.destructive,
            flexDirection: rowDirection,
          },
          pressed && styles.pressed,
        ]}
      >
        <Feather
          name="log-out"
          size={17}
          color={colors.destructive}
        />

        <Text
          style={[
            styles.logoutText,
            { color: colors.destructive },
          ]}
        >
          {t('sign_out')}
        </Text>
      </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  top: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 20,
    minHeight: 58,
  },

  titleWrap: {
    gap: 4,
  },

  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.5,
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
  },

  back: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  section: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
    marginTop: 25,
    marginBottom: 11,
  },

  statusCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    alignItems: 'center',
    gap: 12,
  },

  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statusCopy: {
    flex: 1,
    gap: 4,
  },

  statusTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },

  statusSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  pill: {
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },

  pillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
  },

  info: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    gap: 13,
  },

  languageRow: {
    gap: 10,
  },

  option: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
  },

  optionText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'center',
  },

  infoRow: {
    alignItems: 'center',
    gap: 9,
  },

  infoText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 20,
  },

  settingGroup: {
    gap: 10,
  },

  settingRow: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    alignItems: 'center',
    gap: 12,
  },

  settingCopy: {
    flex: 1,
    gap: 5,
  },

  settingTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },

  settingHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 18,
  },

  toggle: {
    width: 48,
    height: 28,
    borderRadius: 99,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },

  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },

  link: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  linkText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },

  logout: {
    marginTop: 18,
    borderWidth: 1,
    borderRadius: 15,
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  logoutText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },

  pressed: {
    opacity: 0.7,
  },

  disabled: {
    opacity: 0.5,
  },
});
