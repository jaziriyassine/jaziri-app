import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { getPlayerSettings, setAutoRestartChannel, setPreferredEngine, type PlayerEngine } from '@/utils/playerSettings';

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { session, demoMode, signOut, refreshCatalog, loading } = useApp();
  const { language, setLanguage, t } = useLanguage();
  const [autoRestartChannel, setAutoRestartChannelState] = useState(true);
  const [engineChannels, setEngineChannels] = useState<PlayerEngine>('expo');
  const [engineMovies, setEngineMovies] = useState<PlayerEngine>('expo');

  useEffect(() => {
    void getPlayerSettings().then((settings) => {
      setAutoRestartChannelState(settings.autoRestartChannel);
      setEngineChannels(settings.preferredEngineChannels);
      setEngineMovies(settings.preferredEngineMovies);
    });
  }, []);

  const toggleAutoRestart = async () => {
    const next = !autoRestartChannel;
    setAutoRestartChannelState(next);
    await setAutoRestartChannel(next);
  };

  const chooseEngine = async (scope: 'channels' | 'movies', value: PlayerEngine) => {
    if (scope === 'channels') setEngineChannels(value); else setEngineMovies(value);
    await setPreferredEngine(scope, value);
  };
  return (
    <ScrollView style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30, paddingHorizontal: 20 }}>
      <View style={styles.top}><Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.card }]}><Feather name="arrow-right" size={21} color={colors.foreground} /></Pressable><View style={styles.titleWrap}><Text style={[styles.eyebrow, { color: colors.primary }]}>{t('settings_eyebrow')}</Text><Text style={[styles.title, { color: colors.foreground }]}>{t('settings')}</Text></View></View>
      <View style={[styles.statusCard, { backgroundColor: colors.card, borderColor: colors.border }]}><View style={[styles.statusIcon, { backgroundColor: demoMode ? colors.accent : colors.primary }]}><Feather name={demoMode ? 'tool' : 'check'} size={19} color="#FFFFFF" /></View><View style={styles.statusCopy}><Text style={[styles.statusTitle, { color: colors.foreground }]}>{demoMode ? t('preview_mode') : t('account_active')}</Text><Text style={[styles.statusSub, { color: colors.mutedForeground }]}>{session?.code ?? '—'}</Text></View><View style={[styles.pill, { backgroundColor: demoMode ? colors.muted : colors.primary }]}><Text style={[styles.pillText, { color: demoMode ? colors.mutedForeground : colors.primaryForeground }]}>{demoMode ? 'DEMO' : 'ACTIVE'}</Text></View></View>

      <Text style={[styles.section, { color: colors.foreground }]}>{t('language_section')}</Text>
      <View style={[styles.info, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.infoText, { color: colors.mutedForeground, textAlign: 'right' }]}>{t('language_hint')}</Text>
        <View style={styles.languageRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: language === 'ar' }}
            onPress={() => setLanguage('ar')}
            style={[styles.languageOption, { backgroundColor: language === 'ar' ? colors.primary : colors.muted, borderColor: language === 'ar' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: language === 'ar' ? colors.primaryForeground : colors.foreground }]}>{t('language_ar')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: language === 'en' }}
            onPress={() => setLanguage('en')}
            style={[styles.languageOption, { backgroundColor: language === 'en' ? colors.primary : colors.muted, borderColor: language === 'en' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: language === 'en' ? colors.primaryForeground : colors.foreground }]}>{t('language_en')}</Text>
          </Pressable>
        </View>
      </View>

      <Text style={[styles.section, { color: colors.foreground }]}>إعدادات المشغل</Text>
      <Pressable
        focusable
        accessibilityRole="switch"
        accessibilityState={{ checked: autoRestartChannel }}
        onPress={() => void toggleAutoRestart()}
        style={({ pressed }) => [styles.settingRow, { backgroundColor: colors.card, borderColor: autoRestartChannel ? colors.primary : colors.border }, pressed && styles.pressed]}
      >
        <View style={[styles.toggle, { backgroundColor: autoRestartChannel ? colors.primary : colors.muted, borderColor: autoRestartChannel ? colors.primary : colors.border }]}>
          <View style={[styles.toggleKnob, { backgroundColor: colors.primaryForeground, alignSelf: autoRestartChannel ? 'flex-end' : 'flex-start' }]} />
        </View>
        <View style={styles.settingCopy}>
          <Text style={[styles.settingTitle, { color: colors.foreground }]}>إعادة تشغيل القناة تلقائيًا</Text>
          <Text style={[styles.settingHint, { color: colors.mutedForeground }]}>مفعّل افتراضيًا للقنوات المباشرة ويعمل فقط عند انقطاع أو تعليق فعلي للبث.</Text>
        </View>
      </Pressable>

      <View style={[styles.info, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 12 }]}>
        <Text style={[styles.infoText, { color: colors.mutedForeground, textAlign: 'right' }]}>
          المشغل الأساسي (ExoPlayer) هو الافتراضي دائمًا وفيه كل الميزات. لو
          فشل بشكل متكرر مع رابط معيّن، التطبيق يبدّل تلقائيًا لـVLC ثم يرجع
          لـExoPlayer إن لزم — بغض النظر عن اختيارك هنا. اختيارك يحدد فقط
          أي مشغل يبدأ به التشغيل.
        </Text>
        <Text style={[styles.settingTitle, { color: colors.foreground, textAlign: 'right', marginTop: 14 }]}>القنوات المباشرة</Text>
        <View style={styles.languageRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: engineChannels === 'expo' }}
            onPress={() => void chooseEngine('channels', 'expo')}
            style={[styles.languageOption, { backgroundColor: engineChannels === 'expo' ? colors.primary : colors.muted, borderColor: engineChannels === 'expo' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: engineChannels === 'expo' ? colors.primaryForeground : colors.foreground }]}>ExoPlayer (افتراضي)</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: engineChannels === 'vlc' }}
            onPress={() => void chooseEngine('channels', 'vlc')}
            style={[styles.languageOption, { backgroundColor: engineChannels === 'vlc' ? colors.primary : colors.muted, borderColor: engineChannels === 'vlc' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: engineChannels === 'vlc' ? colors.primaryForeground : colors.foreground }]}>VLC</Text>
          </Pressable>
        </View>
        <Text style={[styles.settingTitle, { color: colors.foreground, textAlign: 'right', marginTop: 14 }]}>الأفلام والمسلسلات</Text>
        <View style={styles.languageRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: engineMovies === 'expo' }}
            onPress={() => void chooseEngine('movies', 'expo')}
            style={[styles.languageOption, { backgroundColor: engineMovies === 'expo' ? colors.primary : colors.muted, borderColor: engineMovies === 'expo' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: engineMovies === 'expo' ? colors.primaryForeground : colors.foreground }]}>ExoPlayer (افتراضي)</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: engineMovies === 'vlc' }}
            onPress={() => void chooseEngine('movies', 'vlc')}
            style={[styles.languageOption, { backgroundColor: engineMovies === 'vlc' ? colors.primary : colors.muted, borderColor: engineMovies === 'vlc' ? colors.primary : colors.border }]}
          >
            <Text style={[styles.languageText, { color: engineMovies === 'vlc' ? colors.primaryForeground : colors.foreground }]}>VLC</Text>
          </Pressable>
        </View>
      </View>

      {!demoMode ? (
        <>
          <Text style={[styles.section, { color: colors.foreground }]}>المكتبة المحلية</Text>
          <Pressable
            focusable
            disabled={loading}
            onPress={() => void refreshCatalog()}
            style={({ pressed }) => [styles.link, { backgroundColor: colors.muted }, pressed && styles.pressed, loading && styles.pressed]}
          >
            <Feather name="refresh-cw" size={17} color={colors.primary} />
            <Text style={[styles.linkText, { color: colors.foreground }]}>{loading ? 'جارٍ التحديث...' : 'تحديث المكتبة الآن'}</Text>
          </Pressable>
          <Text style={[styles.settingHint, { color: colors.mutedForeground, textAlign: 'right', marginTop: 6 }]}>
            المحتوى يُحمَّل مرة واحدة فقط ويُخزَّن على الجهاز، فلا يُعاد تنزيله في كل مرة تفتح فيها التطبيق. استعمل هذا الزر فقط عند إضافة محتوى جديد.
          </Text>
        </>
      ) : null}

      <Text style={[styles.section, { color: colors.foreground }]}>{t('usage_notes')}</Text>
      <View style={[styles.info, { backgroundColor: colors.card, borderColor: colors.border }]}>{[t('usage_note_1'), t('usage_note_2'), t('usage_note_3')].map((line) => <View key={line} style={styles.infoRow}><Feather name="check-circle" size={15} color={colors.primary} /><Text style={[styles.infoText, { color: colors.mutedForeground }]}>{line}</Text></View>)}</View>
      <Pressable onPress={signOut} style={({ pressed }) => [styles.logout, { borderColor: colors.destructive }, pressed && styles.pressed]}><Feather name="log-out" size={17} color={colors.destructive} /><Text style={[styles.logoutText, { color: colors.destructive }]}>{t('sign_out')}</Text></Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 28 },
  titleWrap: { alignItems: 'flex-end', gap: 4 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.7 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 26 },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statusCard: { borderRadius: 20, borderWidth: 1, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  statusIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  statusCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  statusTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  statusSub: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  pill: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 5 },
  pillText: { fontFamily: 'Inter_700Bold', fontSize: 9 },
  section: { fontFamily: 'Inter_700Bold', fontSize: 18, textAlign: 'right', marginTop: 28, marginBottom: 12 },
  info: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 13 },
  languageRow: { flexDirection: 'row-reverse', gap: 10 },
  languageOption: { flex: 1, borderWidth: 1, borderRadius: 13, paddingVertical: 12, alignItems: 'center' },
  languageText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  infoRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  infoText: { flex: 1, textAlign: 'right', fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 19 },
  link: { borderRadius: 15, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  linkText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  logout: { marginTop: 12, borderWidth: 1, borderRadius: 15, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  settingRow: { borderWidth: 1, borderRadius: 18, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  settingCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  settingTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14, textAlign: 'right' },
  settingHint: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 17, textAlign: 'right' },
  toggle: { width: 48, height: 28, borderRadius: 99, borderWidth: 1, padding: 3, justifyContent: 'center' },
  toggleKnob: { width: 20, height: 20, borderRadius: 10 },
  pressed: { opacity: 0.7 },
});
