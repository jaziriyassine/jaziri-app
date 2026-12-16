import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { VideoView, type VideoPlayer } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/hooks/useColors';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';
import type { RefreshMode } from './PlayerScreen';

type Props = {
  source: string;
  player: VideoPlayer;
  videoViewRef: React.RefObject<React.ComponentRef<typeof VideoView> | null>;
  isFullscreen: boolean;
  onFullscreenEnter: () => void;
  onFullscreenExit: () => void;
  onToggleFullscreen: () => void;
  isLoading: boolean;
  refreshMode: RefreshMode;
  isLive: boolean;
  onRefresh: () => void;
  refreshDisabled: boolean;
  pendingDigits: string;
  /** إخفاء كل عناصر الـOverlay أثناء تحديث/إعادة اتصال البث. */
  hideOverlayControls: boolean;
};

/**
 * PlayerOverlay (إعادة بناء)
 * -----------------------------
 * منطقة الفيديو (VideoView) بلا أي عنصر جانبي دائم فوقها الآن — أُزيل الزابر
 * الجانبي لتبديل القنوات بالكامل بناءً على الطلب (تبديل القنوات لسا شغّال
 * عن طريق أزرار CH+/CH- الفعلية على الريموت وإدخال رقم القناة، وعن طريق
 * دليل البرامج الكامل /guide، بس بدون أي widget ظاهر فوق الفيديو أثناء
 * المشاهدة العادية). زر التحديث صار زرًا عائمًا صغيرًا (بدون أي شريط/نص
 * حالة) بنفس أسلوب زرّي ملء الشاشة وGUIDE. مؤشر التحميل يظهر فقط أثناء
 * تحديث يدوي فعلي (الاستعادة التلقائية صامتة بالكامل، بدون أي مؤشر).
 */
export function PlayerOverlay({
  source, player, videoViewRef, isFullscreen, onFullscreenEnter, onFullscreenExit, onToggleFullscreen,
  isLoading, refreshMode, isLive, onRefresh, refreshDisabled, pendingDigits, hideOverlayControls,
}: Props) {
  const colors = useColors();
  const fullscreenFocus = useFocusHighlight();
  const guideFocus = useFocusHighlight();
  const refreshFocus = useFocusHighlight();

  return (
    <View style={[styles.videoWrap, { backgroundColor: colors.background }]}>
      {source ? (
        <VideoView
          ref={videoViewRef}
          player={player}
          style={styles.video}
          // لا نستخدم عناصر التحكم الأصلية؛ التطبيق يدير واجهته بنفسه،
          // وبذلك لا يظهر شريط الوقت أو أزرار التشغيل/التقدم أثناء التحديث.
          nativeControls={false}
          fullscreenOptions={{ enable: true, orientation: 'landscape' }}
          contentFit="contain"
          onFullscreenEnter={onFullscreenEnter}
          onFullscreenExit={onFullscreenExit}
        />
      ) : (
        <View style={styles.noSource}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.muted }]}>
            <Feather name="video-off" size={28} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.message, { color: colors.foreground }]}>لا يوجد رابط تشغيل لهذا المحتوى.</Text>
          <Text style={[styles.subMessage, { color: colors.mutedForeground }]}>ارجع إلى المكتبة واختر محتوى آخر.</Text>
        </View>
      )}
      {!hideOverlayControls ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(8,11,22,0.34)', 'transparent', 'rgba(8,11,22,0.52)']}
            locations={[0, 0.32, 1]}
            style={StyleSheet.absoluteFill}
          />
          {source ? (
            <Pressable
          focusable
          onFocus={fullscreenFocus.onFocus}
          onBlur={fullscreenFocus.onBlur}
          accessibilityLabel={isFullscreen ? 'تصغير الشاشة' : 'تكبير الشاشة'}
          accessibilityRole="button"
          onPress={onToggleFullscreen}
          style={({ pressed }) => [
            styles.fullscreenSideButton,
            fullscreenFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
            pressed && styles.pressed,
          ]}
        >
          <Feather name={isFullscreen ? 'minimize' : 'maximize'} size={18} color="#FFFFFF" />
        </Pressable>
      ) : null}
      <View style={styles.topRightButtons}>
        {isLive ? (
          <Pressable
            focusable
            onFocus={guideFocus.onFocus}
            onBlur={guideFocus.onBlur}
            accessibilityLabel="دليل البرامج"
            accessibilityRole="button"
            onPress={() => router.push('/guide')}
            style={({ pressed }) => [
              styles.smallButton,
              guideFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
              pressed && styles.pressed,
            ]}
          >
            <Feather name="list" size={16} color="#FFFFFF" />
          </Pressable>
        ) : null}
        {source ? (
          <Pressable
            focusable
            onFocus={refreshFocus.onFocus}
            onBlur={refreshFocus.onBlur}
            accessibilityLabel="تحديث البث"
            accessibilityRole="button"
            disabled={refreshDisabled}
            onPress={onRefresh}
            style={({ pressed }) => [
              styles.smallButton,
              refreshFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
              pressed && styles.pressed,
              refreshDisabled && styles.disabled,
            ]}
          >
            <Feather name="refresh-cw" size={15} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
          {isLive && pendingDigits ? (
            <View pointerEvents="none" style={[styles.numberInputBadge, { backgroundColor: colors.card, borderColor: colors.primary }]}>
              <Text style={[styles.numberInputText, { color: colors.foreground }]}>{pendingDigits}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export default PlayerOverlay;

const styles = StyleSheet.create({
  videoWrap: { flex: 1, minHeight: 260, justifyContent: 'center', overflow: 'hidden' },
  video: { width: '100%', height: '100%' },
  loadingOverlay: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 16,
  },
  loadingText: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  noSource: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 30 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  message: { fontFamily: 'Inter_600SemiBold', fontSize: 14, textAlign: 'center' },
  subMessage: { fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'center' },
  fullscreenSideButton: {
    position: 'absolute',
    right: 14,
    top: '50%',
    marginTop: -21,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(8,11,22,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  topRightButtons: {
    position: 'absolute',
    left: 14,
    top: 14,
    flexDirection: 'row',
    gap: 8,
    zIndex: 6,
  },
  smallButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(8,11,22,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  numberInputBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    minWidth: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    zIndex: 6,
  },
  numberInputText: { fontFamily: 'Inter_700Bold', fontSize: 20, letterSpacing: 2 },
  focusedControl: { transform: [{ scale: 1.08 }], shadowOpacity: 0.55, shadowRadius: 9, shadowOffset: { width: 0, height: 0 }, elevation: 9 },
  pressed: { opacity: 0.72 },
});
