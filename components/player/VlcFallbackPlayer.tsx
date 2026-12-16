import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { VLCPlayer } from 'react-native-vlc-media-player';
import { useColors } from '@/hooks/useColors';

/**
 * VlcFallbackPlayer
 * ------------------
 * محرّك تشغيل ثانٍ (VLC عبر libVLC، طبقة فك ترميز مختلفة تمامًا عن ExoPlayer
 * الذي يستعمله expo-video) يُستعمل تلقائيًا كبديل عندما يفشل المحرّك
 * الأساسي بشكل متكرر على رابط معيّن — بعض روابط IPTV القديمة أو صيغ الحاويات
 * غير القياسية (بعض MKV، أو صوت MPEG Layer 1/2 داخل HLS) تعمل مع VLC ولا
 * تعمل مع ExoPlayer أو العكس. الهدف "خلي الأقوى يشتغل دايمًا": PlayerScreen
 * يجرّب المحرّك الأول، ولو فشل بشكل متكرر يبدّل لهذا المكوّن تلقائيًا بدون
 * تدخّل المستخدم، ولو فشل هذا بدوره يرجع للأول (تبديل دوري، لا يوجد "محرك
 * ثابت أفضل" مسبقًا — الأفضل هو أيهما ينجح فعليًا مع هذا الرابط بالذات).
 *
 * ملاحظة مهمة: واجهة react-native-vlc-media-player الدقيقة (أسماء الأحداث/
 * طريقة seek) تختلف قليلاً بين إصدارات المكتبة. هذا الملف مكتوب على الواجهة
 * الأكثر شيوعًا للإصدار 1.x، لكنه يحتاج تجربة فعلية على جهاز واحد على الأقل
 * قبل الإصدار النهائي (npm install ثم build) — لم يكن ممكنًا اختباره هنا.
 */

export type VlcFallbackPlayerProps = {
  source: string;
  title?: string;
  onExit: () => void;
  /** يُستدعى بعد عدد كافٍ من الأخطاء المتتالية هنا، لنرجع للمحرّك الأول. */
  onGiveUp: () => void;
  headers?: Record<string, string>;
};

const VLC_STALL_THRESHOLD_MS = 11000;
const VLC_ERROR_RETRY_LIMIT = 3;

export function VlcFallbackPlayer({ source, title, onExit, onGiveUp, headers }: VlcFallbackPlayerProps) {
  const colors = useColors();
  const playerRef = useRef<React.ComponentRef<typeof VLCPlayer>>(null);
  const [isBuffering, setIsBuffering] = useState(true);
  const [errored, setErrored] = useState(false);
  const errorCountRef = useRef(0);
  const lastTimeRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());

  const handleError = useCallback(() => {
    errorCountRef.current += 1;
    if (errorCountRef.current >= VLC_ERROR_RETRY_LIMIT) {
      // هذا المحرّك فشل بدوره بشكل متكرر مع هذا الرابط: نتخلى عنه ونرجع
      // للمحرّك الأساسي (قد ينجح لو كان الخطأ مؤقتًا من طرف السيرفر).
      onGiveUp();
      return;
    }
    setErrored(true);
  }, [onGiveUp]);

  const retry = useCallback(() => {
    setErrored(false);
    setIsBuffering(true);
    lastProgressAtRef.current = Date.now();
  }, []);

  // كشف تعليق (stall): نفس منطق المحرّك الأساسي — إذا الوقت ما يتقدمش لمدة
  // طويلة رغم عدم وجود خطأ صريح من المكتبة.
  useEffect(() => {
    const interval = setInterval(() => {
      if (errored) return;
      if (Date.now() - lastProgressAtRef.current >= VLC_STALL_THRESHOLD_MS) {
        lastProgressAtRef.current = Date.now();
        handleError();
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [errored, handleError]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {!errored ? (
        <VLCPlayer
          ref={playerRef}
          style={StyleSheet.absoluteFill}
          source={{
            uri: source,
            headers,
            initType: 2,
            hwDecoderEnabled: 1,
            hwDecoderForced: 1,
          }}
          autoplay
          autoAspectRatio
          onProgress={(event: { currentTime?: number }) => {
            const currentTime = event?.currentTime ?? 0;
            if (Math.abs(currentTime - lastTimeRef.current) > 250) {
              lastTimeRef.current = currentTime;
              lastProgressAtRef.current = Date.now();
              if (isBuffering) setIsBuffering(false);
            }
          }}
          onBuffering={() => setIsBuffering(true)}
          onPlaying={() => setIsBuffering(false)}
          onError={handleError}
          onEnded={onExit}
        />
      ) : (
        <View style={styles.center}>
          <Text style={[styles.errorText, { color: colors.foreground }]}>تعذر تشغيل هذا الرابط بالمشغل البديل.</Text>
          <Pressable onPress={retry} style={[styles.retryButton, { backgroundColor: colors.primary }]}>
            <Feather name="refresh-cw" size={16} color={colors.primaryForeground} />
            <Text style={[styles.retryText, { color: colors.primaryForeground }]}>إعادة المحاولة</Text>
          </Pressable>
        </View>
      )}

      {isBuffering && !errored ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : null}

      <View style={styles.topBar}>
        <Pressable onPress={onExit} style={[styles.iconButton, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
          <Feather name="chevron-right" size={20} color="#FFFFFF" />
        </Pressable>
        {title ? <Text numberOfLines={1} style={styles.title}>{title}</Text> : null}
        {/* شارة صغيرة صامتة: مفيدة أثناء التطوير للتأكد أي محرّك يعمل حاليًا؛
            يمكن حذفها بعد التأكد من استقرار التبديل التلقائي على الأجهزة. */}
        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
          <Text style={styles.badgeText}>VLC</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 14 },
  errorText: { fontFamily: 'Inter_500Medium', fontSize: 13, textAlign: 'center', paddingHorizontal: 30 },
  retryButton: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  retryText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  topBar: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: '#FFFFFF', fontFamily: 'Inter_600SemiBold', fontSize: 13, textAlign: 'right' },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 10 },
});
