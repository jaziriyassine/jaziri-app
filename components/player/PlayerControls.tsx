import React from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

const SEEK_STEP_SECONDS = 10;

type Props = {
  insetsTop: number;
  /** إخفاء الشريط العلوي والسفلي بالكامل أثناء أي محاولة إعادة اتصال (صامتة أو
   * يدوية) — مشاهدة نظيفة بدون أي واجهة تظهر فوق الفيديو أثناء الاستعادة. */
  hideControls: boolean;
  isLive: boolean;
  isHls: boolean;
  error: string;
  title?: string;
  onRetry: () => void;
  isPlaying: boolean;
  autoReplay: boolean;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onSeekBy: (deltaSeconds: number) => void;
  onToggleAutoReplay: () => void;
  onExit?: () => void;
};

/**
 * PlayerControls (إعادة بناء)
 * -----------------------------
 * شريط العنوان العلوي (إغلاق + عنوان + شارة LIVE/HLS) فقط، بالإضافة لأزرار
 * الـVOD (تقديم/إيقاف مؤقت/إعادة تشغيل تلقائي) وصندوق الخطأ الحقيقي (غير
 * الصامت) عند الحاجة — بدون أي لوحة/شريط خلفية كبيرة، وبدون نص حالة أو زر
 * تحديث (انتقل زر التحديث كزر عائم فوق الفيديو داخل PlayerOverlay، بجانب
 * أزرار ملء الشاشة وGUIDE، بنفس الأسلوب). تختفي كل هذه العناصر بالكامل أثناء
 * أي محاولة إعادة اتصال عبر `hideControls`، ليملأ الفيديو الشاشة بمفرده.
 */
export function PlayerControls({
  insetsTop, hideControls, isLive, isHls, error, title, onRetry,
  isPlaying, autoReplay, onTogglePlayPause, onStop, onSeekBy, onToggleAutoReplay, onExit,
}: Props) {
  const colors = useColors();
  const closeFocus = useFocusHighlight();
  const retryFocus = useFocusHighlight();
  const playPauseFocus = useFocusHighlight();
  const seekBackFocus = useFocusHighlight();
  const seekForwardFocus = useFocusHighlight();
  const stopFocus = useFocusHighlight();
  const autoReplayFocus = useFocusHighlight();

  if (hideControls) return null;

  return (
    <>
      <View style={[styles.top, { paddingTop: Math.max(insetsTop, 10) + 6 }]}>
        <Pressable
          focusable
          onFocus={closeFocus.onFocus}
          onBlur={closeFocus.onBlur}
          accessibilityLabel="إغلاق المشغل"
          accessibilityRole="button"
          onPress={() => { onExit?.(); router.back(); }}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: colors.card, borderColor: closeFocus.focused ? colors.primary : colors.border },
            closeFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
            pressed && styles.pressed,
          ]}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <View style={styles.titleWrap}>
          <View style={styles.metaRow}>
            <View style={[styles.statusDot, { backgroundColor: error ? colors.destructive : colors.primary }]} />
            <Text style={[styles.kicker, { color: colors.primary }]}>{isLive ? 'LIVE' : 'NOW PLAYING'}</Text>
            {isHls ? (
              <View style={[styles.formatBadge, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                <Text style={[styles.formatText, { color: colors.mutedForeground }]}>HLS</Text>
              </View>
            ) : null}
          </View>
          <Text numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>
            {title ?? 'Jaziri IPTV Player'}
          </Text>
        </View>
      </View>

      <View style={styles.bottom}>
        {!isLive ? (
          <View style={styles.controlsRow}>
            <Pressable
              focusable
              onFocus={seekBackFocus.onFocus}
              onBlur={seekBackFocus.onBlur}
              accessibilityLabel="رجوع 10 ثوانٍ"
              accessibilityRole="button"
              onPress={() => onSeekBy(-SEEK_STEP_SECONDS)}
              style={({ pressed }) => [
                styles.controlButton,
                { backgroundColor: 'rgba(8,11,22,0.55)', borderColor: seekBackFocus.focused ? colors.primary : 'transparent' },
                seekBackFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name="rotate-ccw" size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable
              focusable
              onFocus={playPauseFocus.onFocus}
              onBlur={playPauseFocus.onBlur}
              accessibilityLabel={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              accessibilityRole="button"
              onPress={onTogglePlayPause}
              style={({ pressed }) => [
                styles.controlButton,
                styles.controlButtonPrimary,
                { backgroundColor: colors.primary, borderColor: playPauseFocus.focused ? colors.foreground : colors.primary },
                playPauseFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name={isPlaying ? 'pause' : 'play'} size={18} color={colors.primaryForeground} />
            </Pressable>
            <Pressable
              focusable
              onFocus={stopFocus.onFocus}
              onBlur={stopFocus.onBlur}
              accessibilityLabel="إيقاف الفيديو"
              accessibilityRole="button"
              onPress={onStop}
              style={({ pressed }) => [
                styles.controlButton,
                { backgroundColor: 'rgba(8,11,22,0.55)', borderColor: stopFocus.focused ? colors.primary : 'transparent' },
                stopFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name="square" size={15} color="#FFFFFF" />
            </Pressable>
            <Pressable
              focusable
              onFocus={seekForwardFocus.onFocus}
              onBlur={seekForwardFocus.onBlur}
              accessibilityLabel="تقديم 10 ثوانٍ"
              accessibilityRole="button"
              onPress={() => onSeekBy(SEEK_STEP_SECONDS)}
              style={({ pressed }) => [
                styles.controlButton,
                { backgroundColor: 'rgba(8,11,22,0.55)', borderColor: seekForwardFocus.focused ? colors.primary : 'transparent' },
                seekForwardFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name="rotate-cw" size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable
              focusable
              onFocus={autoReplayFocus.onFocus}
              onBlur={autoReplayFocus.onBlur}
              accessibilityLabel={autoReplay ? 'إيقاف إعادة التشغيل التلقائي' : 'تفعيل إعادة التشغيل التلقائي بدون حد'}
              accessibilityRole="button"
              onPress={onToggleAutoReplay}
              style={({ pressed }) => [
                styles.autoReplayButton,
                { backgroundColor: autoReplay ? colors.primary : 'rgba(8,11,22,0.55)', borderColor: autoReplayFocus.focused ? colors.primary : 'transparent' },
                autoReplayFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name="repeat" size={15} color={autoReplay ? colors.primaryForeground : colors.foreground} />
              <Text style={[styles.autoReplayText, autoReplay && { color: colors.primaryForeground }]}>AUTO REPLAY</Text>
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.card, borderColor: colors.destructive }]}>
            <View style={styles.errorCopy}>
              <Feather name="alert-triangle" size={17} color={colors.destructive} />
              <Text style={[styles.errorText, { color: colors.destructive }]} numberOfLines={2}>
                {error}
              </Text>
            </View>
            <Pressable
              focusable
              onFocus={retryFocus.onFocus}
              onBlur={retryFocus.onBlur}
              accessibilityLabel="إعادة محاولة تشغيل البث"
              accessibilityRole="button"
              onPress={onRetry}
              style={({ pressed }) => [
                styles.retryButton,
                { backgroundColor: colors.primary, borderColor: retryFocus.focused ? colors.foreground : colors.primary },
                retryFocus.focused && [styles.focusedControl, { shadowColor: colors.primary }],
                pressed && styles.pressed,
              ]}
            >
              <Feather name="rotate-cw" size={15} color={colors.primaryForeground} />
              <Text style={[styles.retryText, { color: colors.primaryForeground }]}>إعادة المحاولة</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </>
  );
}

export default PlayerControls;

const styles = StyleSheet.create({
  top: {
    minHeight: 64,
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: { flex: 1, alignItems: 'flex-end', gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  kicker: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 1.7 },
  formatBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  formatText: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 0.6 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 16, textAlign: 'right' },
  // بدون أي خلفية/شريط: الأزرار عائمة مباشرة فوق الفيديو (كل زر له خلفية داكنة شفافة خاصة به فقط).
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 16, paddingHorizontal: 16, gap: 10 },
  controlsRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 12 },
  controlButton: { width: 42, height: 42, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  controlButtonPrimary: { width: 50, height: 50, borderRadius: 18 },
  autoReplayButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2 },
  autoReplayText: { fontFamily: 'Inter_700Bold', fontSize: 10, letterSpacing: 0.4, color: '#FFFFFF' },
  focusedControl: { transform: [{ scale: 1.08 }], shadowOpacity: 0.55, shadowRadius: 9, shadowOffset: { width: 0, height: 0 }, elevation: 9 },
  errorBox: { padding: 10, borderRadius: 13, borderWidth: 1, gap: 10 },
  errorCopy: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  errorText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'right' },
  retryButton: { minHeight: 36, borderRadius: 10, borderWidth: 2, paddingHorizontal: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 7 },
  retryText: { fontFamily: 'Inter_700Bold', fontSize: 11 },
  pressed: { opacity: 0.72 },
});
