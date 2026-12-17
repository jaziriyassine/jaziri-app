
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

const VLC_STALL_THRESHOLD_MS = 11000;
const VLC_ERROR_RETRY_LIMIT = 3;
const END_RETRY_BASE_MS = 1000;
const END_RETRY_MAX_MS = 15000;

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

  const playerRef = useRef<React.ComponentRef<typeof VLCPlayer>>(null);

  const [isBuffering, setIsBuffering] = useState(true);
  const [errored, setErrored] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    'تعذر تشغيل هذا الرابط بالمشغل البديل.'
  );
  const [streamKey, setStreamKey] = useState(0);

  const errorCountRef = useRef(0);
  const endRetryCountRef = useRef(0);

  const lastTimeRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const sessionStartedAtRef = useRef(Date.now());

  const reconnectTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleError = useCallback(() => {
    errorCountRef.current += 1;

    if (errorCountRef.current >= VLC_ERROR_RETRY_LIMIT) {
      onGiveUp();
      return;
    }

    setErrorMessage('تعذر تشغيل هذا الرابط بالمشغل البديل.');
    setErrored(true);
  }, [onGiveUp]);

  // إعادة تشغيل رابط القناة عند انتهاء مصدر TS.
  const handleEnded = useCallback(() => {
    // الأفلام والمسلسلات تحتفظ بسلوكها الطبيعي.
    if (!isLive) {
      onExit();
      return;
    }

    if (!autoRestartEnabled) {
      setErrorMessage('انتهى بث القناة. أعد المحاولة للاتصال مجددًا.');
      setErrored(true);
      return;
    }

    // إذا اشتغل البث أكثر من دقيقة، نبدأ من جديد بتأخير قصير.
    if (Date.now() - sessionStartedAtRef.current > 60000) {
      endRetryCountRef.current = 0;
    }

    const delay = Math.min(
      END_RETRY_BASE_MS * Math.pow(2, endRetryCountRef.current),
      END_RETRY_MAX_MS
    );

    endRetryCountRef.current = Math.min(
      endRetryCountRef.current + 1,
      4
    );

    setIsBuffering(true);

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectTimeoutRef.current = null;

      lastTimeRef.current = 0;
      lastProgressAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();

      setErrored(false);
      setIsBuffering(true);

      // إعادة إنشاء VLCPlayer بنفس رابط البث.
      setStreamKey((value) => value + 1);
    }, delay);
  }, [isLive, autoRestartEnabled, onExit]);

  const retry = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    errorCountRef.current = 0;
    endRetryCountRef.current = 0;

    lastTimeRef.current = 0;
    lastProgressAtRef.current = Date.now();
    sessionStartedAtRef.current = Date.now();

    setErrored(false);
    setIsBuffering(true);
    setStreamKey((value) => value + 1);
  }, []);

  // تنظيف المؤقت عند الخروج من المشغل.
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, []);

  // اكتشاف توقف البث دون خطأ صريح.
  useEffect(() => {
    const interval = setInterval(() => {
      if (errored || isBuffering) return;

      if (
        Date.now() - lastProgressAtRef.current >=
        VLC_STALL_THRESHOLD_MS
      ) {
        lastProgressAtRef.current = Date.now();
        handleError();
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [errored, isBuffering, handleError]);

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

              if (
                Date.now() - sessionStartedAtRef.current > 60000
              ) {
                errorCountRef.current = 0;
                endRetryCountRef.current = 0;
                sessionStartedAtRef.current = Date.now();
              }

              if (isBuffering) {
                setIsBuffering(false);
              }
            }
          }}
          onBuffering={() => setIsBuffering(true)}
          onPlaying={() => setIsBuffering(false)}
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
            onPress={retry}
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
