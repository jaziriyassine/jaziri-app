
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
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { VLCPlayer } from 'react-native-vlc-media-player';
import { PlayerExtras, type Track } from './PlayerExtras';

import { useColors } from '@/hooks/useColors';
import { InputManager } from '@/utils/tv/InputManager';
import { normalizeVlcStreamUrl, safeVlcHeader } from '@/utils/streamSecurity';

type Progress = {
  currentTime: number;
  duration: number;
};

export type VlcFallbackPlayerProps = {
  source: string;
  title?: string;
  onExit: () => boolean | void;
  showSkipIntro?: boolean;
  headers?: Record<string, string>;
  isLive: boolean;
  autoRestartEnabled: boolean;
  initialPositionSeconds?: number;
  onProgressChange?: (progress: Progress) => void;
  onRefreshSource?: () => Promise<string | null | undefined>;
  onFallback?: (lastSource: string) => boolean | void;
  /** يُستدعى إذا لم يبدأ المصدر إطلاقًا، ليجرّب الأب رابطًا آخر. */
  onStartFailure?: () => void;
};

type VlcProgressEvent = {
  currentTime?: number;
  duration?: number;
  position?: number;
};

type VlcLoadEvent = {
  duration?: number;
  audioTracks?: Track[];
  textTracks?: Track[];
};

const STALL_CHECK_INTERVAL_MS = 2000;
const STALL_TIMEOUT_MS = 30000;
const LIVE_STALL_TIMEOUT_MS = 10000;
const ALTERNATE_LOAD_TIMEOUT_MS = 12000;
// تشغيل دام هذه المدة ثم انقطع = انقطاع عادي من الخادم، لا فشل.
const HEALTHY_PLAYBACK_MS = 4000;
const LIVE_RECONNECT_DELAY_MS = 100;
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
  source,
  title,
  onExit,
  showSkipIntro,
  headers,
  isLive,
  autoRestartEnabled,
  initialPositionSeconds = 0,
  onProgressChange,
  onRefreshSource,
  onFallback,
  onStartFailure,
}: VlcFallbackPlayerProps) {
  const colors = useColors();

  const validatedSource = normalizeVlcStreamUrl(source);
  const [activeSource, setActiveSource] = useState(validatedSource ?? '');
  const [streamKey, setStreamKey] = useState(0);

  const [paused, setPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [showSpinner, setShowSpinner] = useState(true);
  const hasEverStartedRef = useRef(false);
  const [bufferBoost, setBufferBoost] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);

  const initialPosition =
    !isLive && Number.isFinite(initialPositionSeconds)
      ? Math.max(0, initialPositionSeconds)
      : 0;

  const [currentTime, setCurrentTime] = useState(initialPosition);

  const [duration, setDuration] = useState(0);
  const [seekPosition, setSeekPosition] = useState(0);
  const [audioTracks, setAudioTracks] = useState<Track[]>([]);
  const [textTracks, setTextTracks] = useState<Track[]>([]);
  const [audioTrack, setAudioTrack] = useState<number | undefined>();
  const [textTrack, setTextTrack] = useState<number | undefined>();
  const [aspect, setAspect] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [connectionMessage, setConnectionMessage] = useState(
    'جارٍ الاتصال بالبث...'
  );

  const mountedRef = useRef(true);
  const pausedRef = useRef(false);
  const reconnectingRef = useRef(false);
  const appStateRef = useRef(AppState.currentState ?? 'active');
  const sourceGenerationRef = useRef(0);
  const manualRetryInProgressRef = useRef(false);
  const manualRetryTokenRef = useRef(0);
  const fallbackRequestedRef = useRef(false);
  const hasStartedRef = useRef(false);

  const retryCountRef = useRef(0);
  const playingSinceRef = useRef(0);

  const currentTimeRef = useRef(initialPosition);

  const durationRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const lastObservedTimeRef = useRef<number | null>(null);
  const stableSinceRef = useRef(0);

  const resumeTargetRef = useRef<number>(initialPosition);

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

  /** Reconnect with bounded retries; switch engines after repeated failures. */
  const scheduleReconnect = useCallback(
    (reason: string) => {
      if (
        !mountedRef.current ||
        appStateRef.current !== 'active' ||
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

      if (onStartFailure && !hasEverStartedRef.current) {
        onStartFailure();
        return;
      }

      const healthyDrop =
        isLive &&
        playingSinceRef.current > 0 &&
        Date.now() - playingSinceRef.current >= HEALTHY_PLAYBACK_MS;
      playingSinceRef.current = 0;
      if (healthyDrop) retryCountRef.current = 0;

      // بعد ثلاث إعادات اتصال فاشلة، جرّب المشغل البديل أيضاً مع VOD.
      if (onFallback && retryCountRef.current >= 3) {
        if (!fallbackRequestedRef.current) {
          fallbackRequestedRef.current = true;
          reconnectingRef.current = false;
          setIsBuffering(false);
          setShowSpinner(true);
          setConnectionMessage('تعذر استعادة VLC، جارٍ تجربة المشغل البديل...');
          try {
            const fallbackAccepted = onFallback(activeSource);
            if (fallbackAccepted === false) {
              setConnectionMessage(
                'هذا الرابط لا يدعمه المشغل البديل. أعد المحاولة أو ارجع إلى القائمة.'
              );
            }
          } catch {
            setConnectionMessage(
              'تعذر الانتقال إلى المشغل البديل. أعد المحاولة أو ارجع إلى القائمة.'
            );
          }
        }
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

      const delay = healthyDrop
        ? LIVE_RECONNECT_DELAY_MS
        : Math.min(
            RETRY_BASE_DELAY_MS *
              Math.pow(1.6, retryCountRef.current - 1),
            RETRY_MAX_DELAY_MS
          );

      const sourceGeneration = sourceGenerationRef.current;

      retryTimerRef.current = setTimeout(async () => {
        retryTimerRef.current = null;

        if (
          !mountedRef.current ||
          pausedRef.current ||
          appStateRef.current !== 'active' ||
          sourceGeneration !== sourceGenerationRef.current
        ) {
          reconnectingRef.current = false;
          return;
        }

        // روابط القنوات المباشرة بصيغة TS ثابتة طوال جلسة المشاهدة.
        // لا نطلب رابطاً بديلاً ولا نبدّل المصدر عند انقطاع مؤقت؛
        // نعيد فتح نفس URI فقط. الأفلام والحلقات يمكنها تجديد المصدر عند الحاجة.
        if (!isLive && refreshCallbackRef.current) {
          try {
            const nextSource = await refreshCallbackRef.current();
            const safeNextSource = normalizeVlcStreamUrl(nextSource);
            if (
              mountedRef.current &&
              sourceGeneration === sourceGenerationRef.current &&
              safeNextSource
            ) {
              setActiveSource(safeNextSource);
            }
          } catch {
            // استمر باستخدام آخر مصدر صالح.
          }
        }

        if (
          !mountedRef.current ||
          sourceGeneration !== sourceGenerationRef.current ||
          appStateRef.current !== 'active'
        ) {
          reconnectingRef.current = false;
          return;
        }

        // تحديث مصدر VLC مع إبقاء عنصر الفيديو الأصلي مثبتاً لتجنب الشاشة السوداء.
        hasStartedRef.current = false;
        reconnectingRef.current = false;
        lastProgressAtRef.current = Date.now();
        lastObservedTimeRef.current = null;
        resumeAppliedRef.current = false;
        // نصفّر أمر القفز ليُنفَّذ من جديد على المشغل المعاد فتحه.
        if (!isLive) setSeekPosition(-1);

        // بعد كل انقطاع نرفع التخزين المؤقت تدريجياً حتى 6 ثوانٍ إضافية.
        // الانقطاع العادي لا يحتاج تخزينًا أكبر (كان سيؤخر العودة).
        if (!healthyDrop) {
          setBufferBoost((value) => Math.min(value + 3000, 6000));
        }
        setStreamKey((value) => value + 1);
      }, delay);
    },
    [
      activeSource,
      autoRestartEnabled,
      clearRetryTimer,
      isLive,
      onFallback,
      onStartFailure,
    ]
  );

  const handleError = useCallback(() => {
    scheduleReconnect(
      'تعذر تشغيل البث، جارٍ إعادة الاتصال...'
    );
  }, [scheduleReconnect]);

  const handleEnd = useCallback(() => {
    if (!isLive) {
      // انقطاع الاتصال قد يظهر كنهاية للفيديو: نستأنف بدل الخروج.
      const total = durationRef.current;
      // وإذا كانت المدة مجهولة، فالنهاية خلال أول دقيقة تُعد انقطاعاً.
      const endedEarly =
        total > 0
          ? currentTimeRef.current < total * 0.95
          : currentTimeRef.current < 60;
      if (endedEarly) {
        scheduleReconnect('انقطع الاتصال، جارٍ استئناف المشاهدة...');
        return;
      }

      // لا نغلق المشغل تلقائياً: المستخدم يخرج بزر الرجوع.
      pausedRef.current = true;
      setPaused(true);
      showControls();
      return;
    }

    scheduleReconnect(
      'انتهى الاتصال بالقناة، جارٍ استعادته...'
    );
  }, [
    isLive,
    scheduleReconnect,
    showControls,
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
      // يمنع اعتبار القفزة توقفاً أو بداية من الصفر.
      lastProgressAtRef.current = Date.now();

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
    if (
      manualRetryInProgressRef.current ||
      !activeSource ||
      appStateRef.current !== 'active'
    ) {
      return;
    }

    manualRetryInProgressRef.current = true;
    const retryToken = ++manualRetryTokenRef.current;
    const sourceGeneration = sourceGenerationRef.current;
    clearRetryTimer();

    retryCountRef.current = 0;
    fallbackRequestedRef.current = false;
    reconnectingRef.current = true;
    hasStartedRef.current = false;
    hasEverStartedRef.current = false;
    setShowSpinner(true);

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;
    resumeAppliedRef.current = false;
    if (!isLive) setSeekPosition(-1);

    if (!isLive && currentTimeRef.current > 0) {
      resumeTargetRef.current = currentTimeRef.current;
    }

    setPaused(false);
    pausedRef.current = false;
    setIsBuffering(true);
    setConnectionMessage('جارٍ إعادة الاتصال...');

    try {
      if (!isLive && refreshCallbackRef.current) {
        try {
          const nextSource = await refreshCallbackRef.current();
          const safeNextSource = normalizeVlcStreamUrl(nextSource);

          if (
            mountedRef.current &&
            sourceGeneration === sourceGenerationRef.current &&
            safeNextSource
          ) {
            setActiveSource(safeNextSource);
          }
        } catch {
          // نستمر باستخدام آخر رابط صالح.
        }
      }

      if (
        !mountedRef.current ||
        sourceGeneration !== sourceGenerationRef.current ||
        appStateRef.current !== 'active'
      ) {
        return;
      }

      reconnectingRef.current = false;
      lastProgressAtRef.current = Date.now();
      setStreamKey((value) => value + 1);
      showControls();
    } finally {
      if (retryToken === manualRetryTokenRef.current) {
        manualRetryInProgressRef.current = false;
      }
    }
  }, [
    activeSource,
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
      // فرق ضئيل حتى يُنفَّذ القفز إلى نفس الموضع مرة ثانية.
      const fraction = safeTarget / durationRef.current;
      setSeekPosition((previous) =>
        previous === fraction ? Math.abs(fraction - 0.000001) : fraction
      );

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
        const loadTimeout =
          onStartFailure && !hasEverStartedRef.current
            ? ALTERNATE_LOAD_TIMEOUT_MS
            : INITIAL_LOAD_TIMEOUT_MS;
        if (elapsed >= loadTimeout) {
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
    onStartFailure,
  ]);

  // إعادة تهيئة الحالة عند الانتقال إلى مصدر مختلف.
  useEffect(() => {
    sourceGenerationRef.current += 1;
    manualRetryTokenRef.current += 1;
    manualRetryInProgressRef.current = false;
    clearRetryTimer();

    setActiveSource(validatedSource ?? '');

    retryCountRef.current = 0;
    playingSinceRef.current = 0;
    fallbackRequestedRef.current = false;
    reconnectingRef.current = false;
    hasStartedRef.current = false;
    hasEverStartedRef.current = false;
    setShowSpinner(true);

    lastProgressAtRef.current = Date.now();
    lastObservedTimeRef.current = null;
    stableSinceRef.current = 0;

    resumeAppliedRef.current = false;

    const sourceInitialPosition = isLive ? 0 : initialPosition;

    currentTimeRef.current = sourceInitialPosition;
    resumeTargetRef.current = sourceInitialPosition;
    durationRef.current = 0;

    setCurrentTime(sourceInitialPosition);
    setDuration(0);
    setSeekPosition(0);
    setAudioTracks([]);
    setTextTracks([]);
    setAudioTrack(undefined);
    setTextTrack(undefined);

    setPaused(false);
    pausedRef.current = false;

    setIsBuffering(Boolean(validatedSource));
    setShowSpinner(Boolean(validatedSource));
    setConnectionMessage(
      validatedSource
        ? 'جارٍ الاتصال بالبث...'
        : 'رابط البث غير صالح أو أن البروتوكول غير مدعوم.'
    );
    setBufferBoost(0);

    notifyProgress(0, 0);
  }, [
    validatedSource,
    initialPosition,
    isLive,
    clearRetryTimer,
    notifyProgress,
  ]);


  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      lastProgressAtRef.current = Date.now();

      if (nextState !== 'active') {
        clearRetryTimer();
        reconnectingRef.current = false;
      }
    });

    return () => subscription.remove();
  }, [clearRetryTimer]);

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
    const cache = (isLive ? 6000 : 15000) + bufferBoost;
    const options = isLive
      ? [
          `--network-caching=${cache}`,
          `--live-caching=${cache}`,
          `--file-caching=${cache}`,
          '--http-reconnect',
        ]
      : [
          `--network-caching=${cache}`,
          `--file-caching=${cache}`,
          '--http-reconnect',
        ];

    const findHeader = (wantedName: string): string | null => {
      const entry = Object.entries(headers ?? {}).find(
        ([name]) => name.toLowerCase() === wantedName
      );
      return safeVlcHeader(entry?.[1]);
    };

    const userAgent = findHeader('user-agent');
    const referer = findHeader('referer');

    if (userAgent) options.push(`--http-user-agent=${userAgent}`);
    if (referer) options.push(`--http-referrer=${referer}`);

    // react-native-vlc-media-player currently drops the final initOptions item.
    // Keep this harmless, supported option last so every real option above is applied.
    options.push('--input-repeat=0');

    return {
      uri: activeSource,
      initType: 2 as const,
      initOptions: options,
    };
  }, [activeSource, bufferBoost, headers, isLive]);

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
      {activeSource ? (
      <VLCPlayer
        key={streamKey}
        style={StyleSheet.absoluteFill}
        source={vlcSource}
        autoplay
        rate={playbackRate}
        audioTrack={audioTrack}
        textTrack={textTrack}
        videoAspectRatio={aspect as '16:9' | '1:1' | '4:3' | '3:2' | '21:9' | '9:16' | undefined}
        autoAspectRatio={!aspect}
        paused={paused}
        seek={seekPosition}
        onLoad={(event: VlcLoadEvent) => {
          lastProgressAtRef.current = Date.now();
          const nextAudioTracks = Array.isArray(event?.audioTracks) ? event.audioTracks : [];
          const nextTextTracks = Array.isArray(event?.textTracks) ? event.textTracks : [];
          setAudioTracks(nextAudioTracks);
          setTextTracks(nextTextTracks);
          setAudioTrack((current) => current !== undefined && nextAudioTracks.some((track) => track.id === current) ? current : nextAudioTracks.find((track) => track.id !== -1)?.id);
          setTextTrack((current) => current !== undefined && nextTextTracks.some((track) => track.id === current) ? current : undefined);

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

          // الاستئناف حتى لو لم يُرسل onLoad مدة الفيديو.
          const resumePending =
            !isLive && !resumeAppliedRef.current && resumeTargetRef.current > 0;

          if (resumePending && nextTime > 0 && durationRef.current > 0) {
            applyResumePosition(durationRef.current);
            return;
          }

          if (nextTime >= 0 && !resumePending) {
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
              if (!playingSinceRef.current) playingSinceRef.current = Date.now();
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
      ) : (
        <View style={styles.invalidSourceLayer}>
          <Text style={styles.connectionText}>{connectionMessage}</Text>
          <Pressable
            onPress={leavePlayer}
            focusable
            accessibilityRole="button"
            style={styles.retryOverlayButton}
          >
            <Text style={styles.retryOverlayText}>العودة</Text>
          </Pressable>
        </View>
      )}

      {showSpinner && activeSource ? (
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

      <PlayerExtras
        controlsVisible={controlsVisible}
        audioTracks={audioTracks}
        textTracks={textTracks}
        audio={audioTrack}
        subtitle={textTrack}
        aspect={aspect}
        playbackRate={playbackRate}
        onAudio={setAudioTrack}
        onSubtitle={setTextTrack}
        onAspect={setAspect}
        onPlaybackRate={setPlaybackRate}
      />

      {showSkipIntro && !isLive && currentTime > 5 && currentTime < 180 && duration > 300 ? (
        <Pressable focusable onPress={() => seekBy(85)}
          style={{ position: 'absolute', left: 30, bottom: 130, zIndex: 20, backgroundColor: '#333', padding: 12, borderRadius: 8 }}>
          <Text style={{ color: '#fff' }}>تخطي المقدمة</Text>
        </Pressable>
      ) : null}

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
                    color="#070B14"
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

      {showSpinner && activeSource ? (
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
  invalidSourceLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: '#080B16',
  },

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
