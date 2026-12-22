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
import { ChannelOverlay, type LiveInfo } from '@/components/player/ChannelOverlay';
import {
  normalizeStreamUrl,
  safeVlcHeader,
} from '@/utils/streamSecurity';

type Progress = {
  currentTime: number;
  duration: number;
};

export type VlcFallbackPlayerProps = {
  live?: LiveInfo;
  source: string;
  title?: string;
  onExit: () => boolean | void;
  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
  initialPositionSeconds?: number;
  onProgressChange?: (progress: Progress) => void;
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

const STALL_CHECK_INTERVAL_MS = 2000;
const STALL_TIMEOUT_MS = 30000;
const LIVE_STALL_TIMEOUT_MS = 15000;
const INITIAL_LOAD_TIMEOUT_MS = 35000;

const RETRY_BASE_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 10000;

const SOURCE_REFRESH_TIMEOUT_MS = 8000;

const STABLE_PLAYBACK_RESET_MS = 60000;
const CONTROLS_HIDE_DELAY_MS = 5000;
const SEEK_STEP_SECONDS = 10;

function toSeconds(value: unknown): number {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue <= 0) {
    return 0;
  }

  // أحداث VLC في هذه المكتبة تصل بوحدة milliseconds.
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
  live,
  source,
  title,
  onExit,
  headers,
  isLive,
  autoRestartEnabled,
  initialPositionSeconds = 0,
  onProgressChange,
  onRefreshSource,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const normalizedInitialSource = normalizeStreamUrl(source);

  const [activeSource, setActiveSource] = useState(
    normalizedInitialSource ?? ''
  );

  const [streamKey, setStreamKey] = useState(0);

  const [sourceError, setSourceError] = useState(
    normalizedInitialSource
      ? ''
      : 'رابط البث غير صالح أو غير مدعوم.'
  );

  const reconnectGenerationRef = useRef(0);

  // منع إظهار شاشة التحميل أثناء طلب رابط جديد.
  const [showInitialLoading, setShowInitialLoading] =
    useState(true);

  // إظهار زر يدوي فقط عندما نحتاج تدخل المستخدم.
  const [canRetryManually, setCanRetryManually] =
    useState(false);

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

  const retryTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const controlsTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const progressCallbackRef = useRef(onProgressChange);
  const refreshCallbackRef = useRef(onRefreshSource);

  const lastIncomingSourceRef = useRef(
    normalizedInitialSource ?? ''
  );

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

  /**
   * طلب رابط جديد بمهلة محددة.
   * إذا تأخر مصدر الرابط، نكمل باستخدام الرابط السابق.
   */
  const requestFreshSource = useCallback(
    async (): Promise<string | null | undefined> => {
      const refresh = refreshCallbackRef.current;

      if (!refresh) {
        return null;
      }

      let timeout:
        | ReturnType<typeof setTimeout>
        | null = null;

      try {
        return await Promise.race([
          Promise.resolve().then(() => refresh()),

          new Promise<null>((resolve) => {
            timeout = setTimeout(() => {
              resolve(null);
            }, SOURCE_REFRESH_TIMEOUT_MS);
          }),
        ]);
      } catch {
        return null;
      } finally {
        if (timeout) {
          clearTimeout(timeout);
        }
      }
    },
    []
  );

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

    reconnectGenerationRef.current += 1;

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
   * إعادة الاتصال دون إظهار شاشة تغطي الفيديو.
   *
   * المحاولات مستمرة، مع تأخير تدريجي لتجنب الضغط
   * على السيرفر عند حدوث انقطاع طويل.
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
        setCanRetryManually(true);

        setConnectionMessage(
          'انقطع البث. يمكنك إعادة الاتصال يدوياً.'
        );

        return;
      }

      reconnectingRef.current = true;
      hasStartedRef.current = false;

      // إخفاء شاشة التحميل الكاملة بمجرد بدء إعادة الاتصال.
      setShowInitialLoading(false);
      setCanRetryManually(false);

      if (!isLive && currentTimeRef.current > 0) {
        resumeTargetRef.current = currentTimeRef.current;
      }

      lastProgressAtRef.current = Date.now();
      lastObservedTimeRef.current = null;

      setIsBuffering(true);
      setConnectionMessage(reason);

      clearRetryTimer();

      retryCountRef.current += 1;

      const generation =
        ++reconnectGenerationRef.current;

      const exponentialDelay = Math.min(
        RETRY_BASE_DELAY_MS *
          Math.pow(1.6, retryCountRef.current - 1),
        RETRY_MAX_DELAY_MS
      );

      // توزيع المحاولات لتقليل ضغط الاتصالات المتزامنة.
      const firstLiveRetry = isLive && retryCountRef.current === 1;
      const delay = firstLiveRetry
        ? 200
        : Math.round(exponentialDelay * (0.85 + Math.random() * 0.3));

      retryTimerRef.current = setTimeout(async () => {
        retryTimerRef.current = null;

        if (
          !mountedRef.current ||
          pausedRef.current ||
          generation !== reconnectGenerationRef.current
        ) {
          reconnectingRef.current = false;
          return;
        }

        // تحديث الرابط مع مهلة زمنية.
        const nextSource = firstLiveRetry ? null : await requestFreshSource();

        if (
          !mountedRef.current ||
          generation !== reconnectGenerationRef.current
        ) {
          reconnectingRef.current = false;
          return;
        }

        if (
          typeof nextSource === 'string' &&
          nextSource.trim()
        ) {
          const safeSource = normalizeStreamUrl(nextSource);

          if (!safeSource) {
            setSourceError(
              'رفض المشغل رابط إعادة اتصال غير صالح.'
            );

            setIsBuffering(false);
            setCanRetryManually(true);
            reconnectingRef.current = false;

            return;
          }

          setActiveSource(safeSource);
        }

        // بدء دورة تشغيل جديدة.
        hasStartedRef.current = false;
        reconnectingRef.current = false;

        lastProgressAtRef.current = Date.now();
        lastObservedTimeRef.current = null;
        resumeAppliedRef.current = false;

        setStreamKey((value) => value + 1);
      }, delay);
    },
    [
      activeSource,
      autoRestartEnabled,
      clearRetryTimer,
      isLive,
      requestFreshSource,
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

      // لا نستأنف قرب نهاية الفيديو.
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

  /**
   * إعادة الاتصال اليدوية.
   */
  const retryManually = useCallback(async () => {
    clearRetryTimer();

    retryCountRef.current = 0;
    reconnectingRef.current = true;
    hasStartedRef.current = false;

    setCanRetryManually(false);
    setShowInitialLoading(false);
    setSourceError('');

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

    const generation =
      ++reconnectGenerationRef.current;

    const nextSource = await requestFreshSource();

    if (
      !mountedRef.current ||
      generation !== reconnectGenerationRef.current
    ) {
      reconnectingRef.current = false;
      return;
    }

    if (
      typeof nextSource === 'string' &&
      nextSource.trim()
    ) {
      const safeSource = normalizeStreamUrl(nextSource);

      if (!safeSource) {
        setSourceError(
          'رفض المشغل رابط إعادة اتصال غير صالح.'
        );

        setIsBuffering(false);
        setCanRetryManually(true);
        reconnectingRef.current = false;

        return;
      }

      setActiveSource(safeSource);
    }

    reconnectingRef.current = false;
    lastProgressAtRef.current = Date.now();

    setStreamKey((value) => value + 1);

    showControls();
  }, [
    clearRetryTimer,
    isLive,
    requestFreshSource,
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

  /**
   * مراقبة توقف تقدم الفيديو ومحاولة استعادته.
   */
  useEffect(() => {
    const interval = setInterval(() => {
      // الإيقاف المؤقت ليس توقفاً في البث.
      if (pausedRef.current) {
        lastProgressAtRef.current = Date.now();
        return;
      }

      if (
        !mountedRef.current ||
        reconnectingRef.current
      ) {
        return;
      }

      const elapsed =
        Date.now() - lastProgressAtRef.current;

      if (!hasStartedRef.current) {
        if (elapsed >= INITIAL_LOAD_TIMEOUT_MS) {
          scheduleReconnect(
            'تأخر بدء الفيديو، جارٍ إعادة المحاولة...'
          );
        }

        return;
      }

      if (elapsed >= (isLive ? LIVE_STALL_TIMEOUT_MS : STALL_TIMEOUT_MS)) {
        scheduleReconnect(
          'توقف تقدم الفيديو، جارٍ استعادة البث...'
        );
      }
    }, STALL_CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [
    scheduleReconnect,
    streamKey,
    isLive,
  ]);

  /**
   * إعادة تهيئة الحالة عند تغيير المصدر.
   */
  useEffect(() => {
    clearRetryTimer();

    const safeSource = normalizeStreamUrl(source);
    const incomingSource = safeSource ?? '';

    const sourceChanged =
      lastIncomingSourceRef.current !== incomingSource;

    lastIncomingSourceRef.current = incomingSource;

    setActiveSource(incomingSource);

    setSourceError(
      safeSource
        ? ''
        : 'رابط البث غير صالح أو غير مدعوم.'
    );

    reconnectGenerationRef.current += 1;

    retryCountRef.current = 0;
    reconnectingRef.current = false;
    hasStartedRef.current = false;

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
    setShowInitialLoading(true);
    setCanRetryManually(false);

    setConnectionMessage('جارٍ الاتصال بالبث...');

    notifyProgress(0, 0);

    // إعادة إنشاء VLC عند الانتقال إلى مصدر مختلف.
    if (sourceChanged) {
      setStreamKey((value) => value + 1);
    }
  }, [
    source,
    initialPositionSeconds,
    isLive,
    clearRetryTimer,
    notifyProgress,
  ]);

  /**
   * تصفير عداد المحاولات بعد تشغيل مستقر.
   */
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
      reconnectGenerationRef.current += 1;

      clearRetryTimer();
      clearControlsTimer();
    };
  }, [
    clearControlsTimer,
    clearRetryTimer,
  ]);

  /**
   * إعداد Buffer الخاص بـ VLC.
   *
   * Buffer شبكي أكبر قليلاً للقنوات لتقليل التقطّع عند تذبذب الاتصال.
   * هذا تخزين مؤقت في الذاكرة وليس تنزيل البث إلى القرص.
   */
  const vlcSource = useMemo(() => {
    const options = isLive
      ? [
          '--network-caching=8000',
          '--live-caching=8000',
          '--file-caching=8000',
          '--http-reconnect',
          '--avcodec-hw=any',
          '--drop-late-frames',
          '--skip-frames',
        ]
      : [
          '--network-caching=7000',
          '--file-caching=7000',
          '--http-reconnect',
          '--avcodec-hw=any',
        ];

    // libVLC يدعم User-Agent و Referer.
    const userAgentRaw = Object.entries(headers ?? {}).find(
      ([name]) => name.toLowerCase() === 'user-agent'
    )?.[1];

    const refererRaw = Object.entries(headers ?? {}).find(
      ([name]) => name.toLowerCase() === 'referer'
    )?.[1];

    const userAgent = safeVlcHeader(userAgentRaw);
    const referer = safeVlcHeader(refererRaw);

    if (userAgent) {
      options.push(`--http-user-agent=${userAgent}`);
    }

    if (referer) {
      options.push(`--http-referrer=${referer}`);
    }

    return {
      uri: activeSource,
      initType: 2 as const,
      initOptions: options,
    };
  }, [activeSource, headers, isLive]);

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
      {sourceError || !activeSource ? (
        <View style={styles.loadingLayer}>
          <Feather
            name="alert-triangle"
            size={28}
            color="#FFB86B"
          />

          <Text style={styles.connectionText}>
            {sourceError || 'رابط البث غير متوفر.'}
          </Text>

          {canRetryManually ? (
            <Pressable
              style={styles.retryButton}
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
      ) : (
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

            const loadedDuration = toSeconds(
              event?.duration
            );

            if (loadedDuration > 0) {
              durationRef.current = loadedDuration;
              setDuration(loadedDuration);

              applyResumePosition(loadedDuration);
            }

            setIsBuffering(false);
          }}
          onProgress={(event: VlcProgressEvent) => {
            const rawCurrentTime = Number(
              event?.currentTime
            );

            // تجاهل أحداث التقدم غير الصالحة.
            if (
              !Number.isFinite(rawCurrentTime) ||
              rawCurrentTime < 0
            ) {
              return;
            }

            const nextTime = toSeconds(rawCurrentTime);
            const nextDuration = toSeconds(
              event?.duration
            );

            if (nextDuration > 0) {
              durationRef.current = nextDuration;
              setDuration(nextDuration);
            }

            // تحديث الواجهة مرة في الثانية لتخفيف الحمل في المشاهدة الطويلة
            const newSecond =
              Math.floor(nextTime) !== Math.floor(currentTimeRef.current);
            currentTimeRef.current = nextTime;
            if (newSecond) setCurrentTime(nextTime);

            if (!isLive && nextTime > 0) {
              resumeTargetRef.current = nextTime;
            }

            if (newSecond) {
              notifyProgress(nextTime, nextDuration > 0 ? nextDuration : durationRef.current);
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
              reconnectingRef.current = false;
              // عاد البث وحده: ألغِ إعادة التشغيل المنتظرة
              clearRetryTimer();

              setIsBuffering(false);
              setShowInitialLoading(false);
              setCanRetryManually(false);

              if (stableSinceRef.current === 0) {
                stableSinceRef.current = Date.now();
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
            setShowInitialLoading(false);
            setCanRetryManually(false);

            setConnectionMessage('متصل');
          }}
          onPaused={() => {
            // حالة الإيقاف يتحكم بها المستخدم.
          }}
          onError={handleError}
          onEnd={handleEnd}
        />
      )}

      {/*
        شاشة التحميل الكاملة تظهر في بداية التشغيل فقط.
        عند إعادة طلب الرابط لا نغطي الفيديو بهذه الطبقة.
      */}
      {isBuffering &&
      showInitialLoading &&
      !sourceError &&
      activeSource ? (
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
        </View>
      ) : null}

      <Pressable
        style={styles.touchSurface}
        onPress={showControls}
        accessible={false}
      />

      {live ? <ChannelOverlay live={live} controlsVisible={controlsVisible} /> : null}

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
              <Text style={styles.badgeText}>
                VLC
              </Text>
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

      {canRetryManually && !sourceError ? (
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

  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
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
