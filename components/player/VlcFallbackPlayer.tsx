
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
  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
  initialPositionSeconds?: number;
  onProgressChange?: (progress: Progress) => void;
  onRefreshSource?: () => Promise<string | null | undefined>;
  onFallback?: () => void;
};

type VlcProgressEvent = {
  currentTime?: number;
  duration?: number;
  position?: number;
};

type VlcLoadEvent = {
  duration?: number;
};

const STALL_CHECK_INTERVAL_MS = 2000;
const STALL_TIMEOUT_MS = 30000;
const INITIAL_LOAD_TIMEOUT_MS = 35000;

const RETRY_BASE_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 10000;

const STABLE_PLAYBACK_RESET_MS = 60000;
const CONTROLS_HIDE_DELAY_MS = 5000;
const SEEK_STEP_SECONDS = 10;

function toSeconds(value: unknown): number {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue <= 0) {
    return 0;
  }

  // react-native-vlc-media-player reports currentTime and duration in seconds.
  return numberValue;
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
  headers,
  isLive,
  autoRestartEnabled,
  initialPositionSeconds = 0,
  onProgressChange,
  onRefreshSource,
  onFallback,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const [activeSource, setActiveSource] = useState(source);
  const [streamKey, setStreamKey] = useState(0);

  const [paused, setPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [showSpinner, setShowSpinner] = useState(true);
  const hasEverStartedRef = useRef(false);
  const [bufferBoost, setBufferBoost] = useState(0);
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

  // لا نُظهر دائرة التحميل للتوقفات القصيرة أثناء التشغيل.
  useEffect(() => {
    if (!isBuffering || hasEverStartedRef.current) {
      setShowSpinner(false);
      return undefined;
    }

    const timer = setTimeout(() => setShowSpinner(true), 0);
    return () => clearTimeout(timer);
  }, [isBuffering]);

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

  /**
   * يعيد تشغيل VLC دون حد أقصى لعدد المحاولات.
   * عند توفر دالة تحديث المصدر، نحاول جلب رابط جديد قبل إعادة التشغيل.
   */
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

      if (isLive && !autoRestartEnabled) {
        setIsBuffering(false);
        setConnectionMessage(
          'انقطع البث. يمكنك إعادة الاتصال يدوياً.'
        );
        return;
      }

      // بعد 3 محاولات فاشلة للقناة ننتقل إلى ExoPlayer.
      if (isLive && onFallback && retryCountRef.current >= 3) {
        onFallback();
        return;
      }

      reconnectingRef.current = true;
      hasStartedRef.current = false;
      setShowSpinner(!hasEverStartedRef.current);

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
          Math.pow(1.6, retryCountRef.current - 1),
        RETRY_MAX_DELAY_MS
      );

      retryTimerRef.current = setTimeout(async () => {
        retryTimerRef.current = null;

        if (!mountedRef.current || pausedRef.current) {
          reconnectingRef.current = false;
          return;
        }

        // روابط القنوات المباشرة بصيغة TS ثابتة طوال جلسة المشاهدة.
        // لا نطلب رابطاً بديلاً ولا نبدّل المصدر عند انقطاع مؤقت؛
        // نعيد فتح نفس URI فقط. الأفلام والحلقات يمكنها تجديد المصدر عند الحاجة.
        if (!isLive && refreshCallbackRef.current) {
          try {
            const nextSource = await refreshCallbackRef.current();
            if (
              mountedRef.current &&
              typeof nextSource === 'string' &&
              nextSource.trim()
            ) {
              setActiveSource(nextSource.trim());
            }
          } catch {
            // استمر باستخدام آخر مصدر صالح.
          }
        }

        if (!mountedRef.current) return;

        // تحديث مصدر VLC مع إبقاء عنصر الفيديو الأصلي مثبتاً لتجنب الشاشة السوداء.
        hasStartedRef.current = false;
        reconnectingRef.current = false;
        lastProgressAtRef.current = Date.now();
        lastObservedTimeRef.current = null;
        resumeAppliedRef.current = false;

        // بعد كل انقطاع نرفع التخزين المؤقت تدريجياً حتى 6 ثوانٍ إضافية.
        setBufferBoost((value) => Math.min(value + 3000, 6000));
        setStreamKey((value) => value + 1);
      }, delay);
    },
    [
      activeSource,
      autoRestartEnabled,
      clearRetryTimer,
      isLive,
      onFallback,
    ]
  );

  const handleError = useCallback(() => {
    scheduleReconnect(
      'تعذر تشغيل البث، جارٍ إعادة الاتصال...'
    );
  }, [scheduleReconnect]);

  const handleEnd = useCallback(() => {
    if (!isLive) {
      leavePlayer();
      return;
    }

    scheduleReconnect(
      'انتهى الاتصال بالقناة، جارٍ استعادته...'
    );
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

      // لا نستأنف قرب نهاية الفيديو حتى لا نعيد فتحه عند انتهائه.
      if (
        loadedDuration - target <= 20 ||
        target / loadedDuration >= 0.97
      ) {
        resumeAppliedRef.current = true;
        return;
      }

      resumeAppliedRef.current = true;

      currentTimeRef.current = target;
      durationRef.current = loadedDuration;

      setCurrentTime(target);
      setDuration(loadedDuration);
      setSeekPosition(target / loadedDuration);

      notifyProgress(target, loadedDuration);
    },
    [isLive, notifyProgress]
  );

  const retryManually = useCallback(async () => {
    clearRetryTimer();

    retryCountRef.current = 0;
    reconnectingRef.current = true;
    hasStartedRef.current = false;
    hasEverStartedRef.current = false;
    setShowSpinner(true);

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;

    resumeAppliedRef.current = false;

    if (!isLive && currentTimeRef.current > 0) {
      resumeTargetRef.current = currentTimeRef.current;
    }

    setPaused(false);
    pausedRef.current = false;

    setIsBuffering(true);
    setConnectionMessage('جارٍ إعادة الاتصال...');

    if (!isLive && refreshCallbackRef.current) {
      try {
        const nextSource = await refreshCallbackRef.current();

        if (
          mountedRef.current &&
          typeof nextSource === 'string' &&
          nextSource.trim()
        ) {
          setActiveSource(nextSource.trim());
        }
      } catch {
        // نستمر باستخدام آخر رابط متاح.
      }
    }

    if (!mountedRef.current) return;

    reconnectingRef.current = false;
    lastProgressAtRef.current = Date.now();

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

      currentTimeRef.current = safeTarget;
      resumeTargetRef.current = safeTarget;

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

  // استقبال أزرار الوسائط من InputManager.
  // Play وPause يعملان للقنوات والأفلام والمسلسلات.
  useEffect(() => {
    return InputManager.onMediaKey((action) => {
      if (action === 'play') {
        pausedRef.current = false;
        setPaused(false);
        showControls();
        return;
      }

      if (action === 'pause') {
        pausedRef.current = true;
        setPaused(true);
        showControls();
        return;
      }

      if (action === 'play_pause') {
        setPaused((previous) => {
          const next = !previous;
          pausedRef.current = next;
          return next;
        });

        showControls();
        return;
      }

      // Stop والترجيع والتقديم للمحتوى المسجل فقط.
      if (isLive) return;

      if (action === 'stop') {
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

  // مراقبة توقف تقدم الفيديو ومحاولة استعادته.
  useEffect(() => {
    const interval = setInterval(() => {
      // الإيقاف المؤقت ليس توقفاً في البث: لا نحسب مدته ضمن مهلة التعليق.
      if (pausedRef.current) {
        lastProgressAtRef.current = Date.now();
        return;
      }

      if (!mountedRef.current || reconnectingRef.current) {
        return;
      }

      const elapsed = Date.now() - lastProgressAtRef.current;

      if (!hasStartedRef.current) {
        if (elapsed >= INITIAL_LOAD_TIMEOUT_MS) {
          scheduleReconnect(
            'تأخر بدء الفيديو، جارٍ إعادة المحاولة...'
          );
        }
        return;
      }

      if (elapsed >= STALL_TIMEOUT_MS) {
        scheduleReconnect(
          'توقف تقدم الفيديو، جارٍ استعادة البث...'
        );
      }
    }, STALL_CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [
    scheduleReconnect,
    streamKey,
  ]);

  // إعادة تهيئة الحالة عند الانتقال إلى مصدر مختلف.
  useEffect(() => {
    clearRetryTimer();

    setActiveSource(source);

    retryCountRef.current = 0;
    reconnectingRef.current = false;
    hasStartedRef.current = false;
    hasEverStartedRef.current = false;
    setShowSpinner(true);

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;
    stableSinceRef.current = 0;

    resumeAppliedRef.current = false;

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
    setBufferBoost(0);

    notifyProgress(0, 0);
  }, [
    source,
    initialPositionSeconds,
    isLive,
    clearRetryTimer,
    notifyProgress,
  ]);

  // تصفير عداد المحاولات بعد تشغيل مستقر.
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

  // إعداد Buffer مختلف للبث المباشر والمحتوى المسجل.
  const vlcSource = useMemo(() => {
    // Cache معتدل لتخفيف التقطّع دون إضافة تأخير مفرط للقنوات المباشرة.
    const liveCache = 6000 + bufferBoost;
    const options = isLive
      ? [
          `--network-caching=${liveCache}`,
          `--live-caching=${liveCache}`,
          `--file-caching=${liveCache}`,
          '--http-reconnect',
          '--network-reconnect',
          '--avcodec-hw=any',
        ]
      : [
          `--network-caching=${8000 + bufferBoost}`,
          `--file-caching=${8000 + bufferBoost}`,
          '--http-reconnect',
          '--http-continuous',
          '--network-reconnect',
          '--avcodec-hw=any',
        ];

    // libVLC supports User-Agent and Referer, not arbitrary HTTP headers.
    const userAgent = Object.entries(headers ?? {}).find(
      ([name]) => name.toLowerCase() === 'user-agent'
    )?.[1];

    const referer = Object.entries(headers ?? {}).find(
      ([name]) => name.toLowerCase() === 'referer'
    )?.[1];

    if (userAgent) options.push(`--http-user-agent=${userAgent}`);
    if (referer) options.push(`--http-referrer=${referer}`);

    return {
      uri: activeSource,
      initType: 2 as const,
      initOptions: options,
    };
  }, [activeSource, bufferBoost, headers, isLive, streamKey]);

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
            if (!isLive) setDuration(nextDuration);
          }

          if (nextTime >= 0) {
            const newSecond =
              Math.floor(nextTime) !== Math.floor(currentTimeRef.current);
            currentTimeRef.current = nextTime;

            if (!isLive && nextTime > 0) {
              resumeTargetRef.current = nextTime;
            }

            // البث المباشر بلا شريط تقدم، فلا نعيد رسم الشاشة أثناء تشغيله.
            if (!isLive && newSecond) {
              setCurrentTime(nextTime);
              notifyProgress(nextTime, durationRef.current);
            }

            if (
              lastObservedTimeRef.current === null ||
              Math.abs(
                nextTime - lastObservedTimeRef.current
              ) > 0.25
            ) {
              lastObservedTimeRef.current = nextTime;
              lastProgressAtRef.current = Date.now();

              hasStartedRef.current = true;
              hasEverStartedRef.current = true;
              setShowSpinner(false);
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
          hasEverStartedRef.current = true;
          setShowSpinner(false);
          reconnectingRef.current = false;

          lastProgressAtRef.current = Date.now();
          stableSinceRef.current = Date.now();

          setIsBuffering(false);
          setConnectionMessage('متصل');
        }}
        onPaused={() => {
          // حالة الإيقاف يتحكم بها المستخدم.
        }}
        onError={handleError}
        onEnd={handleEnd}
      />

      {showSpinner ? (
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
                    color="#FFFFFF"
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

      {showSpinner ? (
        <Pressable
          style={styles.retryOverlayButton}
          onPress={() => void retryManually()}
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
