
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { VLCPlayer } from 'react-native-vlc-media-player';
import { useColors } from '@/hooks/useColors';

export type VlcFallbackPlayerProps = {
  source: string;
  title?: string;
  onExit: () => void;
  onGiveUp: () => void;
  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
};

const VLC_STALL_CHECK_MS = 1000;
const VLC_STALL_THRESHOLD_MS = 8000;
const VLC_INITIAL_BUFFER_TIMEOUT_MS = 20000;
const VLC_MAX_IMMEDIATE_RETRIES = 4;
const VLC_STABLE_PLAYBACK_MS = 60000;

export function VlcFallbackPlayer({
  source,
  title,
  onExit,
  onGiveUp,
  headers,
  isLive,
  autoRestartEnabled,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const [isBuffering, setIsBuffering] = useState(true);
  const [errored, setErrored] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    'تعذر تشغيل هذا الرابط.'
  );
  const [streamKey, setStreamKey] = useState(0);

  const retriesRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const lastCurrentTimeRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const reconnectingRef = useRef(false);
  const stableSinceRef = useRef(Date.now());
  const mountedRef = useRef(true);

  const reconnectImmediately = useCallback(() => {
    if (!mountedRef.current) return;

    if (!isLive || !autoRestartEnabled) {
      setErrorMessage('انقطع بث القناة. اضغط إعادة المحاولة.');
      setErrored(true);
      setIsBuffering(false);
      return;
    }

    if (reconnectingRef.current) return;

    retriesRef.current += 1;

    if (retriesRef.current > VLC_MAX_IMMEDIATE_RETRIES) {
      reconnectingRef.current = true;
      setIsBuffering(false);
      onGiveUp();
      return;
    }

    reconnectingRef.current = true;
    lastProgressAtRef.current = Date.now();
    lastCurrentTimeRef.current = null;
    hasPlayedRef.current = false;

    setErrored(false);
    setIsBuffering(true);

    // إعادة إنشاء VLCPlayer بالمصدر نفسه.
    setStreamKey((current) => current + 1);
  }, [isLive, autoRestartEnabled, onGiveUp]);

  const handleError = useCallback(() => {
    reconnectImmediately();
  }, [reconnectImmediately]);

  const handleEnded = useCallback(() => {
    if (!isLive) {
      onExit();
      return;
    }

    // لا نغلق شاشة القناة عند وصول onEnded من بث TS.
    reconnectImmediately();
  }, [isLive, onExit, reconnectImmediately]);

  const retryManually = useCallback(() => {
    retriesRef.current = 0;
    reconnectingRef.current = false;
    hasPlayedRef.current = false;
    lastCurrentTimeRef.current = null;
    lastProgressAtRef.current = Date.now();
    stableSinceRef.current = Date.now();

    setErrored(false);
    setIsBuffering(true);
    setStreamKey((current) => current + 1);
  }, []);

  // السماح لمشغل VLC الجديد باستقبال الأحداث.
  useEffect(() => {
    reconnectingRef.current = false;
    lastProgressAtRef.current = Date.now();
  }, [streamKey]);

  // مراقبة توقف البث، بما في ذلك التعليق قبل أول تشغيل.
  useEffect(() => {
    if (!isLive || !autoRestartEnabled || errored) {
      return;
    }

    const interval = setInterval(() => {
      if (
        !mountedRef.current ||
        reconnectingRef.current ||
        errored
      ) {
        return;
      }

      const elapsed =
        Date.now() - lastProgressAtRef.current;

      // معالجة حالة عدم بدء البث من الأساس.
      if (!hasPlayedRef.current) {
        if (elapsed >= VLC_INITIAL_BUFFER_TIMEOUT_MS) {
          reconnectImmediately();
        }
        return;
      }

      // معالجة توقف البث بعد أن كان يعمل.
      if (elapsed >= VLC_STALL_THRESHOLD_MS) {
        reconnectImmediately();
      }
    }, VLC_STALL_CHECK_MS);

    return () => clearInterval(interval);
  }, [
    isLive,
    autoRestartEnabled,
    errored,
    streamKey,
    reconnectImmediately,
  ]);

  // تنظيف حالة المحاولات عند تغيير القناة.
  useEffect(() => {
    retriesRef.current = 0;
    reconnectingRef.current = false;
    hasPlayedRef.current = false;
    lastCurrentTimeRef.current = null;
    lastProgressAtRef.current = Date.now();
    stableSinceRef.current = Date.now();

    setErrored(false);
    setIsBuffering(true);
  }, [source]);

  // إعادة تعيين حالة الاستقرار بعد مدة تشغيل مستقرة.
  useEffect(() => {
    if (!hasPlayedRef.current) return;

    const interval = setInterval(() => {
      if (
        hasPlayedRef.current &&
        Date.now() - stableSinceRef.current >= VLC_STABLE_PLAYBACK_MS
      ) {
        retriesRef.current = 0;
        stableSinceRef.current = Date.now();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [streamKey]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.background },
      ]}
    >
      {!errored ? (
        <VLCPlayer
          key={streamKey}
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
          onLoad={() => {
            lastProgressAtRef.current = Date.now();
            setIsBuffering(true);
          }}
          onProgress={(event: { currentTime?: number }) => {
            const currentTime = event?.currentTime;

            if (
              typeof currentTime !== 'number' ||
              !Number.isFinite(currentTime)
            ) {
              return;
            }

            if (
              lastCurrentTimeRef.current === null ||
              Math.abs(
                currentTime - lastCurrentTimeRef.current
              ) > 0.25
            ) {
              lastCurrentTimeRef.current = currentTime;
              lastProgressAtRef.current = Date.now();

              hasPlayedRef.current = true;
              reconnectingRef.current = false;

              setIsBuffering(false);

              if (
                Date.now() - stableSinceRef.current >=
                VLC_STABLE_PLAYBACK_MS
              ) {
                retriesRef.current = 0;
                stableSinceRef.current = Date.now();
              }
            }
          }}
          onBuffering={() => {
            lastProgressAtRef.current = Date.now();
            setIsBuffering(true);
          }}
          onPlaying={() => {
            hasPlayedRef.current = true;
            reconnectingRef.current = false;
            lastProgressAtRef.current = Date.now();
            stableSinceRef.current = Date.now();
            setIsBuffering(false);
          }}
          onError={handleError}
          onEnded={handleEnded}
        />
      ) : (
        <View style={styles.center}>
          <Text
            style={[
              styles.errorText,
              { color: colors.foreground },
            ]}
          >
            {errorMessage}
          </Text>

          <Pressable
            onPress={retryManually}
            focusable
            style={[
              styles.retryButton,
              { backgroundColor: colors.primary },
            ]}
          >
            <Feather
              name="refresh-cw"
              size={16}
              color={colors.primaryForeground}
            />
            <Text
              style={[
                styles.retryText,
                { color: colors.primaryForeground },
              ]}
            >
              إعادة المحاولة
            </Text>
          </Pressable>
        </View>
      )}

      {isBuffering && !errored ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />
        </View>
      ) : null}

      <View style={styles.topBar}>
        <Pressable
          onPress={onExit}
          focusable
          style={[
            styles.iconButton,
            { backgroundColor: 'rgba(0,0,0,0.5)' },
          ]}
        >
          <Feather
            name="chevron-right"
            size={20}
            color="#FFFFFF"
          />
        </Pressable>

        {title ? (
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        ) : null}

        <View
          style={[
            styles.badge,
            { backgroundColor: colors.accent },
          ]}
        >
          <Text style={styles.badgeText}>VLC</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  errorText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 30,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  retryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  topBar: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'right',
  },
  badge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
  },
});
