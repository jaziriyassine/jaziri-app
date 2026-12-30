import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BrandMark } from '@/components/BrandMark';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';

export default function EntryScreen() {
  const colors = useColors();
  const [introFinished, setIntroFinished] = useState(false);
  const introPlayer = useVideoPlayer(
    require('../assets/videos/JAZIRI_IPTV_intro.mp4'),
    (player) => {
      player.loop = false;
      player.muted = true;
      player.play();
    },
  );

  useEffect(() => {
    const endSubscription = introPlayer.addListener('playToEnd', () => {
      setIntroFinished(true);
    });
    const statusSubscription = introPlayer.addListener('statusChange', ({ status }) => {
      if (status === 'error') setIntroFinished(true);
    });
    return () => {
      endSubscription.remove();
      statusSubscription.remove();
    };
  }, [introPlayer]);

  const skipIntro = () => {
    introPlayer.pause();
    setIntroFinished(true);
  };
  const insets = useSafeAreaInsets();
  const { session, booting, activating, activate, demoMode } = useApp();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (introFinished && !booting && session) router.replace('/home');
  }, [introFinished, booting, session]);

  const submit = async () => {
    Keyboard.dismiss();
    setError('');
    const result = await activate(code);
    if (result.ok) router.replace('/home');
    else setError(result.message ?? 'تعذر تفعيل الاشتراك.');
  };


  if (!introFinished) {
    return (
      <View style={styles.introRoot}>
        <VideoView
          player={introPlayer}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsFullscreen={false}
          allowsPictureInPicture={false}
        />
        <View style={styles.introControls}>
          <Pressable
            onPress={skipIntro}
            focusable
            accessibilityRole="button"
            accessibilityLabel="تخطي المقدمة"
            style={({ pressed }) => [styles.skipButton, pressed && styles.pressed]}
          >
            <Text style={styles.skipText}>تخطي  »</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (booting) return <View style={[styles.loading, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} size="large" /></View>;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <Image source={require('../assets/images/hero.jpg')} style={styles.backdrop} contentFit="cover" />
      <LinearGradient colors={['rgba(8,11,22,0.15)', colors.background, colors.background]} locations={[0, 0.62, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.content}>
        <BrandMark large />
        <View style={styles.copy}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>YOUR SCREEN. YOUR WORLD.</Text>
          <Text style={[styles.heading, { color: colors.foreground }]}>كل ما تحب،<Text style={{ color: colors.accent }}> في مكان واحد.</Text></Text>
          <Text style={[styles.subheading, { color: colors.mutedForeground }]}>قنوات مباشرة، أفلام، ومسلسلات بجودة عالية على هاتفك أو شاشة التلفزيون.</Text>
        </View>
        <View style={[styles.form, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.formTitle}>
            <Text style={[styles.label, { color: colors.foreground }]}>أدخل كود التفعيل</Text>
            <Text style={[styles.small, { color: colors.mutedForeground }]}>فعّل جهازك للوصول إلى مكتبتك</Text>
          </View>
          <View style={[styles.inputWrap, { backgroundColor: colors.muted, borderColor: error ? colors.destructive : colors.input }]}>
            <Feather name="key" size={18} color={colors.mutedForeground} />
            <TextInput
              testID="activation-code-input"
              value={code}
              onChangeText={setCode}
              placeholder="مثال: SBX-2026-XXXX"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, { color: colors.foreground }]}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </View>
          {error ? <Text style={[styles.error, { color: colors.destructive }]}>{error}</Text> : null}
          <Pressable testID="activate-button" onPress={submit} disabled={activating} style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, borderColor: colors.primary }, pressed && styles.pressed, activating && styles.disabled]}>
            {activating ? <ActivityIndicator color={colors.primaryForeground} /> : <><Text style={[styles.buttonText, { color: colors.primaryForeground }]}>دخول إلى Jaziri IPTV</Text><Feather name="arrow-left" size={19} color={colors.primaryForeground} /></>}
          </Pressable>
          <View style={styles.secure}>
            <Feather name="shield" size={13} color={colors.mutedForeground} />
            <Text style={[styles.secureText, { color: colors.mutedForeground }]}>يتم حفظ جلسة الدخول محليًا على هذا الجهاز</Text>
          </View>
        </View>
        {demoMode ? <View style={[styles.demoBanner, { backgroundColor: colors.muted, borderColor: colors.border }]}><Feather name="info" size={15} color={colors.primary} /><Text style={[styles.demoText, { color: colors.mutedForeground }]}>وضع المعاينة: استخدم DEMO-2026 حتى تضيف إعدادات Firebase.</Text></View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  introRoot: { flex: 1, backgroundColor: '#020817' },
  introControls: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', alignItems: 'flex-end', padding: 24 },
  skipButton: { minWidth: 104, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 24, borderWidth: 1.5, borderColor: '#28B8FF', backgroundColor: 'rgba(2, 12, 32, 0.78)', alignItems: 'center' },
  skipText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 14 },
  root: { flex: 1, overflow: 'hidden' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, opacity: 0.72 },
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 22, justifyContent: 'flex-end', gap: 22 },
  copy: { alignItems: 'flex-end', gap: 9 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 2 },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 36, lineHeight: 43, textAlign: 'right' },
  subheading: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 23, textAlign: 'right', maxWidth: 340 },
  form: { borderWidth: 1, borderRadius: 24, padding: 18, gap: 13 },
  formTitle: { alignItems: 'flex-end', gap: 4 },
  label: { fontFamily: 'Inter_700Bold', fontSize: 17 },
  small: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  inputWrap: { flexDirection: 'row-reverse', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, height: 52, gap: 10 },
  input: { flex: 1, textAlign: 'right', fontFamily: 'Inter_500Medium', fontSize: 14, minWidth: 0 },
  error: { fontFamily: 'Inter_500Medium', fontSize: 12, textAlign: 'right' },
  button: { height: 53, borderRadius: 15, borderWidth: 2, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 9 },
  buttonText: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  secure: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secureText: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  demoBanner: { borderWidth: 1, borderRadius: 13, padding: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 7 },
  demoText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.65 },
});