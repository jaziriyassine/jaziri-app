// components/player/VlcFallbackPlayer.tsx

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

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

type Progress = {
  currentTime: number;
  duration: number;
};

export type VlcFallbackPlayerProps = {
  source: string;
  title?: string;
  onExit: () => boolean | void;

  // أبقيناها للتوافق مع الاستدعاء القديم.
  // لن نستعملها للتحويل التلقائي إلى ExoPlayer.
  onGiveUp?: () => void;

  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
  initialPositionSeconds?: number;
  onProgressChange?: (progress: Progress) => void;

  // عند توفرها، تطلب رابطاً جديداً من Firebase / Xtream.
  onRefreshSource?: () => Promise<string | null | undefined>;
};

type VlcProgressEvent = {
  currentTime?: number;
  duration?: number;
  position?: number;
};

type VlcLoadEvent = {
  duration?: number;
};

const STALL_CHECK_INTERVAL_MS = 1500;
const STALL_TIMEOUT_MS = 15000;
const INITIAL_LOAD_TIMEOUT_MS = 35000;

const RETRY_BASE_DELAY_MS = 2000;
const RETRY_MAX_DELAY_MS = 30000;

const STABLE_PLAYBACK_RESET_MS = 60000;
const CONTROLS_HIDE_DELAY_MS = 5000;
const SEEK_STEP_SECONDS = 10;

function toSeconds(value: unknown): number {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue <= 0) {
    return 0;
  }

  // بعض إصدارات المكتبة ترسل milliseconds،
  // والإصدارات الأحدث توثق القيم بالثواني.
  return numberValue > 10000
    ? numberValue / 1000
    : numberValue;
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
  isLive,
  initialPositionSeconds = 0,
  onProgressChange,
  onRefreshSource,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const [activeSource, setActiveSource] = useState(source);
  const [streamKey, setStreamKey] = useState(0);

  const [paused, setPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);

  const [currentTime, setCurrentTime] = useState(
    isLive ? 0 : Math.max(0, initialPositionSeconds)
  );
  const [duration, setDuration] = useState(0);
  const [seekPosition, setSeekPosition] = useState(0);

  const [connectionMessage, setConnectionMessage] = useState(
    'جارٍ الاتصال بالبث...'
  );

  const mountedRef = useRef(true);
  const pausedRef = useRef(false);
  const reconnectingRef = useRef(false);
  const hasStartedRef = useRef(false);
  const retryCountRef = useRef(0);

  const currentTimeRef = useRef(
    isLive ? 0 : Math.max(0, initialPositionSeconds)
  );
  const durationRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const lastObservedTimeRef = useRef<number | null>(null);
  const stableSinceRef = useRef(0);

  const resumeTargetRef = useRef<number>(
    isLive ? 0 : Math.max(0, initialPositionSeconds)
  );
  const resumeAppliedRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);

  const retryTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const controlsTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const progressCallbackRef = useRef(onProgressChange);
  const refreshCallbackRef = useRef(onRefreshSource);

  useEffect(() => {
    progressCallbackRef.current = onProgressChange;
  }, [onProgressChange]);

  useEffect(() => {
    refreshCallbackRef.current = onRefreshSource;
  }, [onRefreshSource]);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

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
      if (mountedRef.current && !pausedRef.current) {
        setControlsVisible(false);
      }
    }, CONTROLS_HIDE_DELAY_MS);
  }, [clearControlsTimer]);

  const leavePlayer = useCallback(() => {
    clearRetryTimer();
    clearControlsTimer();

    const handled = onExit();

    if (handled !== true) {
      router.back();
    }
  }, [
    clearControlsTimer,
    clearRetryTimer,
    onExit,
  ]);

  const notifyProgress = useCallback(
    (nextTime: number, nextDuration: number) => {
      progressCallbackRef.current?.({
        currentTime: Math.max(0, nextTime),
        duration: Math.max(0, nextDuration),
      });
    },
    []
  );

  const scheduleReconnect = useCallback(
    (reason: string) => {
      if (
        !mountedRef.current ||
        reconnectingRef.current ||
        pausedRef.current ||
        !activeSource
      ) {
        return;
      }

      reconnectingRef.current = true;
      hasStartedRef.current = false;

      // احتفظ بآخر موضع وصل إليه الفيديو قبل إعادة إنشاء VLC.
      if (!isLive && currentTimeRef.current > 0) {
        resumeTargetRef.current = currentTimeRef.current;
      }

      lastProgressAtRef.current = Date.now();
      lastObservedTimeRef.current = null;

      setIsBuffering(true);
      setConnectionMessage(reason);

      clearRetryTimer();

      retryCountRef.current += 1;

      const delay = Math.min(
        RETRY_BASE_DELAY_MS *
          Math.pow(1.6, Math.max(0, retryCountRef.current - 1)),
        RETRY_MAX_DELAY_MS
      );

      retryTimerRef.current = setTimeout(async () => {
        retryTimerRef.current = null;

        if (!mountedRef.current || pausedRef.current) {
          reconnectingRef.current = false;
          return;
        }

        let nextSource: string | null | undefined;

        // اطلب رابطاً جديداً من مصدر البيانات عند توفر callback.
        if (refreshCallbackRef.current) {
          try {
            nextSource =
              await refreshCallbackRef.current();
          } catch {
            // فشل التجديد لا يمنع إعادة طلب الرابط الحالي.
            nextSource = null;
          }
        }

        if (!mountedRef.current) return;

        if (
          typeof nextSource === 'string' &&
          nextSource.trim() &&
          nextSource.trim() !== activeSource
        ) {
          setActiveSource(nextSource.trim());
        }

        setStreamKey((value) => value + 1);
      }, delay);
    },
    [
      activeSource,
      clearRetryTimer,
      isLive,
    ]
  );

  const handleError = useCallback(() => {
    scheduleReconnect('تعذر تشغيل البث، جارٍ إعادة الاتصال...');
  }, [scheduleReconnect]);

  const handleEnd = useCallback(() => {
    if (!isLive) {
      // نهاية الفيلم أو الحلقة طبيعية.
      leavePlayer();
      return;
    }

    scheduleReconnect('انتهى الاتصال بالقناة، جارٍ استعادته...');
  }, [
    isLive,
    leavePlayer,
    scheduleReconnect,
  ]);

  const applyResumePosition = useCallback(
    (loadedDuration: number) => {
      if (
        isLive ||
        resumeAppliedRef.current ||
        loadedDuration <= 0
      ) {
        return;
      }

      const target = Math.max(
        0,
        Math.min(resumeTargetRef.current, loadedDuration)
      );

      if (target <= 0) {
        resumeAppliedRef.current = true;
        return;
      }

      // لا نعيد تشغيل فيديو انتهى تقريباً من البداية.
      if (
        loadedDuration - target <= 20 ||
        target / loadedDuration >= 0.97
      ) {
        resumeAppliedRef.current = true;
        return;
      }

      resumeAppliedRef.current = true;
      pendingSeekRef.current = target;

      currentTimeRef.current = target;
      durationRef.current = loadedDuration;

      setCurrentTime(target);
      setDuration(loadedDuration);
      setSeekPosition(target / loadedDuration);

      notifyProgress(target, loadedDuration);
    },
    [isLive, notifyProgress]
  );

  const retryManually = useCallback(() => {
    clearRetryTimer();

    retryCountRef.current = 0;
    reconnectingRef.current = false;
    hasStartedRef.current = false;

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;

    resumeAppliedRef.current = false;
    pendingSeekRef.current = null;

    if (!isLive && currentTimeRef.current > 0) {
      resumeTargetRef.current = currentTimeRef.current;
    }

    setPaused(false);
    pausedRef.current = false;

    setIsBuffering(true);
    setConnectionMessage('جارٍ إعادة الاتصال...');

    setStreamKey((value) => value + 1);
    showControls();
  }, [
    clearRetryTimer,
    isLive,
    showControls,
  ]);

  const seekToSeconds = useCallback(
    (target: number) => {
      if (
        isLive ||
        durationRef.current <= 0 ||
        !Number.isFinite(target)
      ) {
        return;
      }

      const safeTarget = Math.max(
        0,
        Math.min(durationRef.current, target)
      );

      pendingSeekRef.current = safeTarget;
      resumeTargetRef.current = safeTarget;
      currentTimeRef.current = safeTarget;

      setCurrentTime(safeTarget);
      setSeekPosition(safeTarget / durationRef.current);

      notifyProgress(safeTarget, durationRef.current);
      showControls();
    },
    [
      isLive,
      notifyProgress,
      showControls,
    ]
  );

  const seekBy = useCallback(
    (delta: number) => {
      if (isLive) return;

      seekToSeconds(currentTimeRef.current + delta);
    },
    [isLive, seekToSeconds]
  );

  const togglePlayPause = useCallback(() => {
    if (isLive) return;

    setPaused((previous) => {
      const next = !previous;
      pausedRef.current = next;
      return next;
    });

    showControls();
  }, [isLive, showControls]);

  const stopPlayback = useCallback(() => {
    if (isLive) return;

    setPaused(true);
    pausedRef.current = true;

    seekToSeconds(0);
    showControls();
  }, [
    isLive,
    seekToSeconds,
    showControls,
  ]);

  // دعم أزرار الريموت.
  useEffect(() => {
    return InputManager.onMediaKey((action) => {
      if (isLive) return;

      if (action === 'play') {
        pausedRef.current = false;
        setPaused(false);
        showControls();
      } else if (action === 'pause') {
        pausedRef.current = true;
        setPaused(true);
        showControls();
      } else if (action === 'play_pause') {
        setPaused((previous) => {
          const next = !previous;
          pausedRef.current = next;
          return next;
        });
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
    isLive,
    seekBy,
    showControls,
    stopPlayback,
  ]);

  // راقب توقف تقدم الفيديو حتى لو لم ترسل VLC حدث خطأ.
  useEffect(() => {
    const interval = setInterval(() => {
      if (
        !mountedRef.current ||
        pausedRef.current ||
        reconnectingRef.current
      ) {
        return;
      }

      const elapsed = Date.now() - lastProgressAtRef.current;

      if (!hasStartedRef.current) {
        if (elapsed >= INITIAL_LOAD_TIMEOUT_MS) {
          scheduleReconnect('تأخر بدء الفيديو، جارٍ إعادة المحاولة...');
        }
        return;
      }

      if (elapsed >= STALL_TIMEOUT_MS) {
        scheduleReconnect('توقف تقدم الفيديو، جارٍ استعادة البث...');
      }
    }, STALL_CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [
    scheduleReconnect,
    streamKey,
  ]);

  // عند تغيير المصدر من الشاشة الأم، ابدأ جلسة جديدة.
  useEffect(() => {
    clearRetryTimer();

    setActiveSource(source);

    retryCountRef.current = 0;
    reconnectingRef.current = false;
    hasStartedRef.current = false;

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;

    resumeAppliedRef.current = false;
    pendingSeekRef.current = null;

    const initialPosition = isLive
      ? 0
      : Math.max(0, initialPositionSeconds);

    currentTimeRef.current = initialPosition;
    resumeTargetRef.current = initialPosition;
    durationRef.current = 0;

    setCurrentTime(initialPosition);
    setDuration(0);
    setSeekPosition(0);

    setPaused(false);
    pausedRef.current = false;

    setIsBuffering(true);
    setConnectionMessage('جارٍ الاتصال بالبث...');

    notifyProgress(0, 0);
  }, [
    source,
    initialPositionSeconds,
    isLive,
    clearRetryTimer,
    notifyProgress,
  ]);

  // بعد نجاح التشغيل المستقر، ابدأ عداد المحاولات من جديد.
  useEffect(() => {
    const interval = setInterval(() => {
      if (
        hasStartedRef.current &&
        !reconnectingRef.current &&
        stableSinceRef.current > 0 &&
        Date.now() - stableSinceRef.current >=
          STABLE_PLAYBACK_RESET_MS
      ) {
        retryCountRef.current = 0;
        stableSinceRef.current = Date.now();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [streamKey]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearRetryTimer();
      clearControlsTimer();
    };
  }, [
    clearControlsTimer,
    clearRetryTimer,
  ]);

  // إعدادات التخزين المؤقت:
  // البث المباشر يحتاج تأخيراً أقل، والأفلام تحتاج هامشاً أكبر.
  const vlcSource = useMemo(
    () => ({
      uri: activeSource,
      initType: 2 as const,
      initOptions: isLive
        ? [
            '--network-caching=2500',
            '--live-caching=2500',
            '--file-caching=2500',
          ]
        : [
            '--network-caching=4500',
            '--file-caching=4500',
            '--http-reconnect',
          ],
    }),
    [activeSource, isLive]
  );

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
      <VLCPlayer
        key={streamKey}
        style={StyleSheet.absoluteFill}
        source={vlcSource}
        autoplay
        paused={paused}
        seek={seekPosition}
        autoAspectRatio
        onLoad={(event: VlcLoadEvent) => {
          lastProgressAtRef.current = Date.now();

          const loadedDuration = toSeconds(event?.duration);

          if (loadedDuration > 0) {
            durationRef.current = loadedDuration;
            setDuration(loadedDuration);
            applyResumePosition(loadedDuration);
          }

          setIsBuffering(false);
        }}
        onProgress={(event: VlcProgressEvent) => {
          const nextTime = toSeconds(event?.currentTime);
          const nextDuration = toSeconds(event?.duration);

          if (nextDuration > 0) {
            durationRef.current = nextDuration;
            setDuration(nextDuration);
          }

          if (nextTime >= 0) {
            const pendingTarget = pendingSeekRef.current;

            if (
              pendingTarget !== null &&
              Math.abs(nextTime - pendingTarget) <= 3
            ) {
              pendingSeekRef.current = null;
            }

            currentTimeRef.current = nextTime;
            setCurrentTime(nextTime);

            if (!isLive && nextTime > 0) {
              resumeTargetRef.current = nextTime;
            }

            notifyProgress(
              nextTime,
              nextDuration > 0
                ? nextDuration
                : durationRef.current
            );

            if (
              lastObservedTimeRef.current === null ||
              Math.abs(
                nextTime - lastObservedTimeRef.current
              ) > 0.25
            ) {
              lastObservedTimeRef.current = nextTime;
              lastProgressAtRef.current = Date.now();

              hasStartedRef.current = true;
              reconnectingRef.current = false;

              if (stableSinceRef.current === 0) {
                stableSinceRef.current = Date.now();
              }

              setIsBuffering(false);
            }
          }
        }}
        onBuffering={() => {
          if (!pausedRef.current) {
            setIsBuffering(true);
          }
        }}
        onPlaying={() => {
          hasStartedRef.current = true;
          reconnectingRef.current = false;

          lastProgressAtRef.current = Date.now();
          stableSinceRef.current = Date.now();

          setIsBuffering(false);
          setConnectionMessage('متصل');
        }}
        onPaused={() => {
          // لا نغيّر حالة pause من حدث VLC؛
          // مصدر الحالة هو أزرار المستخدم حتى لا تتضارب
          // أحداث إعادة إنشاء المشغل مع حالة التشغيل.
        }}
        onError={handleError}
        onEnd={handleEnd}
      />

      {isBuffering ? (
        <View
          style={styles.loadingLayer}
          pointerEvents="none"
        >
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />
          <Text style={styles.connectionText}>
            {connectionMessage}
          </Text>
          {retryCountRef.current > 0 ? (
            <Text style={styles.retryCount}>
              محاولة الاتصال {retryCountRef.current}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Pressable
        style={styles.touchSurface}
        onPress={showControls}
        accessible={false}
      />

      {controlsVisible ? (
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
                  accessibilityLabel={paused ? 'تشغيل' : 'إيقاف مؤقت'}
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

      {isBuffering ? (
        <Pressable
          style={styles.retryOverlayButton}
          onPress={retryManually}
          focusable
          accessibilityRole="button"
          accessibilityLabel="إعادة الاتصال الآن"
        >
          <Feather
            name="refresh-cw"
            size={16}
            color="#FFFFFF"
          />
          <Text style={styles.retryOverlayText}>
            إعادة الاتصال الآن
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },

  loadingLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    zIndex: 4,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },

  connectionText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 20,
  },

  retryCount: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },

  touchSurface: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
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

  retryOverlayButton: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 95,
    zIndex: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.78)',
  },

  retryOverlayText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
});
