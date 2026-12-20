
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { VLCPlayer } from 'react-native-vlc-media-player';
import { useColors } from '@/hooks/useColors';
import { InputManager } from '@/utils/tv/InputManager';

export type VlcFallbackPlayerProps = {
  source: string;
  title?: string;
  onExit: () => boolean | void;
  onGiveUp: () => void;
  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
  initialPositionSeconds?: number;
  onProgressChange?: (progress: {
    currentTime: number;
    duration: number;
  }) => void;
};

type VlcProgressEvent = {
  currentTime?: number;
  duration?: number;
  position?: number;
};

type VlcLoadEvent = {
  duration?: number;
};

const VLC_STALL_CHECK_MS = 1000;
const VLC_STALL_THRESHOLD_MS = 8000;
const VLC_INITIAL_BUFFER_TIMEOUT_MS = 20000;
const VLC_MAX_IMMEDIATE_RETRIES = 4;
const VLC_STABLE_PLAYBACK_MS = 60000;

const SEEK_STEP_SECONDS = 10;
const CONTROLS_HIDE_DELAY_MS = 5000;

function millisecondsToSeconds(value: unknown): number {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue < 0) {
    return 0;
  }

  return numberValue / 1000;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }

  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return [
      String(hours).padStart(2, '0'),
      String(minutes).padStart(2, '0'),
      String(secs).padStart(2, '0'),
    ].join(':');
  }

  return [
    String(minutes).padStart(2, '0'),
    String(secs).padStart(2, '0'),
  ].join(':');
}

export function VlcFallbackPlayer({
  source,
  title,
  onExit,
  onGiveUp,
  headers,
  isLive,
  autoRestartEnabled,
  initialPositionSeconds = 0,
  onProgressChange,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const [isBuffering, setIsBuffering] = useState(true);
  const [errored, setErrored] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    'تعذر تشغيل هذا الرابط.'
  );

  const [streamKey, setStreamKey] = useState(0);
  const [paused, setPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekPosition, setSeekPosition] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);

  const retriesRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const lastCurrentTimeRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const reconnectingRef = useRef(false);
  const stableSinceRef = useRef(Date.now());
  const mountedRef = useRef(true);

  const resumeAppliedRef = useRef(false);
  const pendingSeekTargetRef = useRef<number | null>(null);

  const controlsTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const clearControlsTimer = useCallback(() => {
    if (controlsTimerRef.current) {
      clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    }
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    clearControlsTimer();

    controlsTimerRef.current = setTimeout(() => {
      if (!pausedRef.current) {
        setControlsVisible(false);
      }
    }, CONTROLS_HIDE_DELAY_MS);
  }, [clearControlsTimer]);

  const leavePlayer = useCallback(() => {
    clearControlsTimer();

    // onExit يرجع true إذا عالجت الشاشة الخروج بنفسها.
    // إذا رجع false أو undefined نتولى الرجوع مرة واحدة فقط.
    const handled = onExit();

    if (handled !== true) {
      router.back();
    }
  }, [clearControlsTimer, onExit]);

  const reconnectImmediately = useCallback(() => {
    if (!mountedRef.current) return;

    if (!isLive || !autoRestartEnabled) {
      setErrorMessage('انقطع البث. اضغط إعادة المحاولة.');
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

    setStreamKey((current) => current + 1);
  }, [isLive, autoRestartEnabled, onGiveUp]);

  const handleError = useCallback(() => {
    reconnectImmediately();
  }, [reconnectImmediately]);

  const handleEnded = useCallback(() => {
    if (!isLive) {
      leavePlayer();
      return;
    }

    reconnectImmediately();
  }, [isLive, leavePlayer, reconnectImmediately]);

  const applyResumePosition = useCallback(
    (durationSeconds: number) => {
      if (
        isLive ||
        resumeAppliedRef.current ||
        !Number.isFinite(initialPositionSeconds) ||
        initialPositionSeconds <= 0 ||
        !Number.isFinite(durationSeconds) ||
        durationSeconds <= 0
      ) {
        return;
      }

      const resumeTime = Math.max(
        0,
        Math.min(initialPositionSeconds, durationSeconds)
      );

      // لا نستأنف من آخر ثانية إذا كان العنصر انتهى تقريباً.
      if (
        durationSeconds - resumeTime <= 20 ||
        resumeTime / durationSeconds >= 0.92
      ) {
        resumeAppliedRef.current = true;
        return;
      }

      const fraction = Math.max(
        0,
        Math.min(1, resumeTime / durationSeconds)
      );

      resumeAppliedRef.current = true;
      pendingSeekTargetRef.current = resumeTime;

      currentTimeRef.current = resumeTime;
      durationRef.current = durationSeconds;

      setCurrentTime(resumeTime);
      setDuration(durationSeconds);
      setSeekPosition(fraction);
    },
    [initialPositionSeconds, isLive]
  );

  const retryManually = useCallback(() => {
    retriesRef.current = 0;
    reconnectingRef.current = false;
    hasPlayedRef.current = false;
    lastCurrentTimeRef.current = null;
    lastProgressAtRef.current = Date.now();
    stableSinceRef.current = Date.now();

    resumeAppliedRef.current = false;
    pendingSeekTargetRef.current = null;

    setErrored(false);
    setIsBuffering(true);
    setPaused(false);
    setCurrentTime(0);
    setDuration(0);
    setSeekPosition(0);

    currentTimeRef.current = 0;
    durationRef.current = 0;
    pausedRef.current = false;

    setStreamKey((current) => current + 1);
    showControls();
  }, [showControls]);

  const seekToSeconds = useCallback(
    (target: number) => {
      if (
        isLive ||
        durationRef.current <= 0 ||
        errored ||
        !Number.isFinite(target)
      ) {
        return;
      }

      const safeTarget = Math.max(
        0,
        Math.min(durationRef.current, target)
      );

      const fraction = safeTarget / durationRef.current;

      pendingSeekTargetRef.current = safeTarget;

      setSeekPosition(fraction);
      setCurrentTime(safeTarget);
      currentTimeRef.current = safeTarget;

      showControls();
    },
    [errored, isLive, showControls]
  );

  const seekBy = useCallback(
    (delta: number) => {
      if (isLive || errored) return;

      seekToSeconds(currentTimeRef.current + delta);
    },
    [errored, isLive, seekToSeconds]
  );

  const togglePlayPause = useCallback(() => {
    if (isLive || errored) return;

    setPaused((previous) => !previous);
    showControls();
  }, [isLive, errored, showControls]);

  const stopPlayback = useCallback(() => {
    if (isLive || errored) return;

    setPaused(true);
    seekToSeconds(0);
    showControls();
  }, [errored, isLive, seekToSeconds, showControls]);

  // تحكم VLC المباشر بأزرار الوسائط.
  useEffect(() => {
    return InputManager.onMediaKey((action) => {
      if (isLive || errored) return;

      if (action === 'play') {
        setPaused(false);
        showControls();
      } else if (action === 'pause') {
        setPaused(true);
        showControls();
      } else if (action === 'play_pause') {
        setPaused((previous) => !previous);
        showControls();
      } else if (action === 'stop') {
        stopPlayback();
      } else if (action === 'rewind') {
        seekBy(-SEEK_STEP_SECONDS);
      } else if (action === 'fast_forward') {
        seekBy(SEEK_STEP_SECONDS);
      }
    });
  }, [
    errored,
    isLive,
    seekBy,
    showControls,
    stopPlayback,
  ]);

  useEffect(() => {
    reconnectingRef.current = false;
    lastProgressAtRef.current = Date.now();
  }, [streamKey]);

  // مراقبة توقف القنوات المباشرة.
  useEffect(() => {
    if (!isLive || !autoRestartEnabled || errored) {
      return;
    }

    const interval = setInterval(() => {
      if (
        !mountedRef.current ||
        reconnectingRef.current
      ) {
        return;
      }

      const elapsed =
        Date.now() - lastProgressAtRef.current;

      if (!hasPlayedRef.current) {
        if (elapsed >= VLC_INITIAL_BUFFER_TIMEOUT_MS) {
          reconnectImmediately();
        }
        return;
      }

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

  // تهيئة الحالة عند تغيير رابط المصدر.
  useEffect(() => {
    retriesRef.current = 0;
    reconnectingRef.current = false;
    hasPlayedRef.current = false;
    lastCurrentTimeRef.current = null;
    lastProgressAtRef.current = Date.now();
    stableSinceRef.current = Date.now();

    resumeAppliedRef.current = false;
    pendingSeekTargetRef.current = null;

    setErrored(false);
    setIsBuffering(true);
    setPaused(false);
    setCurrentTime(0);
    setDuration(0);
    setSeekPosition(0);
    setControlsVisible(true);

    currentTimeRef.current = 0;
    durationRef.current = 0;
    pausedRef.current = false;

    onProgressChange?.({
      currentTime: 0,
      duration: 0,
    });
  }, [source, onProgressChange]);

  // تصفير عداد المحاولات بعد تشغيل مستقر.
  useEffect(() => {
    const interval = setInterval(() => {
      if (
        hasPlayedRef.current &&
        Date.now() - stableSinceRef.current >=
          VLC_STABLE_PLAYBACK_MS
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
      clearControlsTimer();
    };
  }, [clearControlsTimer]);

  const progress =
    duration > 0
      ? Math.max(0, Math.min(1, currentTime / duration))
      : 0;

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
          paused={paused}
          seek={seekPosition}
          autoAspectRatio
          onLoad={(event: VlcLoadEvent) => {
            lastProgressAtRef.current = Date.now();

            const loadedDuration =
              millisecondsToSeconds(event?.duration);

            if (loadedDuration > 0) {
              setDuration(loadedDuration);
              durationRef.current = loadedDuration;

              applyResumePosition(loadedDuration);
            }

            setIsBuffering(false);
          }}
          onProgress={(event: VlcProgressEvent) => {
            const nextTime =
              millisecondsToSeconds(event?.currentTime);

            if (!Number.isFinite(nextTime)) return;

            const nextDuration =
              millisecondsToSeconds(event?.duration);

            if (nextDuration > 0) {
              setDuration(nextDuration);
              durationRef.current = nextDuration;

              // بعض الروابط لا ترسل مدة الفيديو في onLoad.
              applyResumePosition(nextDuration);
            }

            const actualDuration =
              nextDuration > 0
                ? nextDuration
                : durationRef.current;

            // إذا كان هناك أمر seek، ننتظر وصول VLC للموضع المطلوب.
            const pendingTarget =
              pendingSeekTargetRef.current;

            if (pendingTarget !== null) {
              if (Math.abs(nextTime - pendingTarget) <= 3) {
                pendingSeekTargetRef.current = null;
              }
            }

            setCurrentTime(nextTime);
            currentTimeRef.current = nextTime;

            onProgressChange?.({
              currentTime: nextTime,
              duration: actualDuration,
            });

            if (
              lastCurrentTimeRef.current === null ||
              Math.abs(
                nextTime - lastCurrentTimeRef.current
              ) > 0.25
            ) {
              lastCurrentTimeRef.current = nextTime;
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

            setPaused(false);
            pausedRef.current = false;
            setIsBuffering(false);
          }}
          onPaused={() => {
            setPaused(true);
            pausedRef.current = true;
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
            accessibilityRole="button"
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
        <View
          style={styles.center}
          pointerEvents="none"
        >
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />
        </View>
      ) : null}

      {!errored ? (
        <Pressable
          style={styles.touchSurface}
          onPress={showControls}
          accessible={false}
        />
      ) : null}

      {controlsVisible && !errored ? (
        <>
          <View style={styles.topBar}>
            <Pressable
              onPress={leavePlayer}
              focusable
              accessibilityRole="button"
              accessibilityLabel="العودة"
              style={styles.iconButton}
            >
              <Feather
                name="arrow-left"
                size={21}
                color="#FFFFFF"
              />
            </Pressable>

            {title ? (
              <Text
                numberOfLines={1}
                style={styles.title}
              >
                {title}
              </Text>
            ) : null}

            <View style={styles.badge}>
              <Text style={styles.badgeText}>VLC</Text>
            </View>
          </View>

          {!isLive ? (
            <View style={styles.bottomControls}>
              <View style={styles.buttonsRow}>
                <Pressable
                  focusable
                  accessibilityRole="button"
                  accessibilityLabel="ترجيع 10 ثوانٍ"
                  onPress={() => seekBy(-SEEK_STEP_SECONDS)}
                  style={styles.controlButton}
                >
                  <Feather
                    name="rotate-ccw"
                    size={22}
                    color="#FFFFFF"
                  />
                </Pressable>

                <Pressable
                  focusable
                  accessibilityRole="button"
                  accessibilityLabel={
                    paused ? 'تشغيل' : 'إيقاف مؤقت'
                  }
                  onPress={togglePlayPause}
                  style={[
                    styles.controlButton,
                    styles.mainControlButton,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Feather
                    name={paused ? 'play' : 'pause'}
                    size={25}
                    color={colors.primaryForeground}
                  />
                </Pressable>

                <Pressable
                  focusable
                  accessibilityRole="button"
                  accessibilityLabel="إيقاف الفيديو"
                  onPress={stopPlayback}
                  style={styles.controlButton}
                >
                  <Feather
                    name="square"
                    size={20}
                    color="#FFFFFF"
                  />
                </Pressable>

                <Pressable
                  focusable
                  accessibilityRole="button"
                  accessibilityLabel="تقديم 10 ثوانٍ"
                  onPress={() => seekBy(SEEK_STEP_SECONDS)}
                  style={styles.controlButton}
                >
                  <Feather
                    name="rotate-cw"
                    size={22}
                    color="#FFFFFF"
                  />
                </Pressable>
              </View>

              <View style={styles.progressSection}>
                <View style={styles.timeRow}>
                  <Text style={styles.timeText}>
                    {formatTime(currentTime)}
                  </Text>

                  <Text style={styles.timeText}>
                    {formatTime(duration)}
                  </Text>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${progress * 100}%`,
                        backgroundColor: colors.primary,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    zIndex: 10,
  },
  touchSurface: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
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
    zIndex: 5,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    textAlign: 'right',
  },
  badge: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
  },
  bottomControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 24,
    paddingHorizontal: 18,
    gap: 18,
    zIndex: 5,
  },
  buttonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  controlButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  mainControlButton: {
    width: 58,
    height: 58,
    borderRadius: 20,
    borderWidth: 0,
  },
  progressSection: {
    gap: 7,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },
  progressTrack: {
    height: 5,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
});
