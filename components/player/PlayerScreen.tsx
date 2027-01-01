
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, type VideoSource } from 'expo-video';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useApp } from '@/context/AppContext';
import { useLibrary } from '@/context/LibraryContext';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Channel } from '@/data/catalog';
import { PlayerControls } from './PlayerControls';
import { PlayerOverlay } from './PlayerOverlay';
import { usePlayerSettings } from './PlayerSettings';
import { getPlayerSettings } from '@/utils/playerSettings';
import { normalizeStreamUrl, normalizeVlcStreamUrl } from '@/utils/streamSecurity';
import { usePlayerInput } from './PlayerInput';
import { usePlayerProgress } from './PlayerProgress';
import { onRemoteKey } from '@/utils/tv/InputManager';
import { VlcFallbackPlayer } from './VlcFallbackPlayer';
import { toHlsLiveUrl } from '@/utils/liveStream';
import { NextEpisode } from './NextEpisode';
import { playback } from '@/utils/playbackState';

import {
  refreshMovieSource,
  refreshEpisodeSource,
} from '@/data/playerSource';

const MAX_RELOAD_ATTEMPTS = 4;
const STALL_CHECK_INTERVAL_MS = 500;
const STALL_THRESHOLD_MS = 3000;

export type RefreshMode =
  | 'manual'
  | 'near-end'
  | 'auto-retry'
  | 'stall-recover'
  | null;

function isHlsSource(source: string) {
  return /\.m3u8(?:$|[?#])/i.test(source);
}

// خوادم IPTV كثيرًا ما ترفض User-Agent المتصفح أو Referer غير معروف.
const STREAM_REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20',
};

function toVideoSource(url: string): VideoSource | null {
  const safeUrl = normalizeStreamUrl(url);
  if (!safeUrl) return null;

  return {
    uri: safeUrl,
    headers: STREAM_REQUEST_HEADERS,
  };
}

export default function PlayerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{
    title?: string;
    url?: string;
    kind?: string;
    channelId?: string;
    movieId?: string;
    resumeSeconds?: string;
    continueKey?: string;
    posterUrl?: string;
    seriesId?: string;
    seriesTitle?: string;
    episodeId?: string;
  }>();

  const { channels } = useApp();

  const {
    reportProgress,
    removeContinueWatching,
    recordChannelWatch,
  } = useLibrary();

  usePreventScreenCapture('streambox-player');

  const isLive = params.kind === 'live';

  useEffect(() => {
    if (isLive) return undefined;
    playback.vod += 1;
    return () => {
      playback.vod -= 1;
    };
  }, [isLive]);

  const [activeChannel, setActiveChannel] = useState<Channel | null>(() => {
    if (!isLive) return null;

    const fromList = channels.find(
      (item) => item.id === params.channelId
    );

    if (fromList) return fromList;

    return {
      id: params.channelId ?? 'unknown',
      name: params.title ?? '',
      category: '',
      streamUrl: String(params.url ?? ''),
    };
  });

  const title = isLive
    ? activeChannel?.name ?? params.title
    : params.title;

  const rawSource = String(
    (isLive ? activeChannel?.streamUrl : params.url) ?? ''
  ).trim();

  // القنوات المباشرة: نجرّب HLS أولًا ونرجع إلى رابط .ts إذا لم يدعمه الخادم.
  const [hlsFailedFor, setHlsFailedFor] = useState<string | null>(null);
  const hlsSource =
    isLive && hlsFailedFor !== rawSource ? toHlsLiveUrl(rawSource) : null;
  const source = hlsSource ?? rawSource;

  // آخر رابط HLS بدأ فعلًا في ExoPlayer.
  const hlsStartedRef = useRef<string | null>(null);

  const abandonHls = useCallback(() => {
    setHlsFailedFor(rawSource);
  }, [rawSource]);

  const isHls = isHlsSource(source);

  // VLC هو المشغل الافتراضي؛ لا نحمّل نفس البث في Expo بالتوازي.
  const [engine, setEngine] = useState<'expo' | 'vlc'>('vlc');
  const [fallbackSource, setFallbackSource] = useState<string | null>(null);
  const [settingsReady, setSettingsReady] = useState(false);

  const player = useVideoPlayer(
    engine === 'expo' ? toVideoSource(fallbackSource ?? source) : null,
    (instance) => {
      instance.loop = false;
      instance.keepScreenOnWhilePlaying = true;
      instance.timeUpdateEventInterval = 1;
      instance.muted = false;
      instance.volume = 1;

      if (Platform.OS === 'android') {
        instance.bufferOptions = {
          preferredForwardBufferDuration: 55,
          minBufferForPlayback: 4,
          prioritizeTimeOverSizeThreshold: true,
        };
      }
    }
  );

  // Track the current engine so an automatic fallback loads the last valid VLC URI.
  const previousEngineRef = useRef<'expo' | 'vlc'>('vlc');

  const [vlcProgress, setVlcProgress] = useState({
    currentTime: 0,
    duration: 0,
  });

  const handleVlcProgress = useCallback(
    (progress: {
      currentTime: number;
      duration: number;
    }) => {
      setVlcProgress((previous) => {
        if (
          previous.currentTime === progress.currentTime &&
          previous.duration === progress.duration
        ) {
          return previous;
        }

        return progress;
      });
    },
    []
  );

  // تجديد رابط الفيلم أو الحلقة عند طلب VLC رابطاً جديداً.
  // القنوات المباشرة تحتفظ بآلية إعادة الاتصال الحالية.
  const refreshVlcSource = useCallback(async (): Promise<
    string | null
  > => {
    if (isLive) return null;

    try {
      if (
        params.kind === 'movie' &&
        params.movieId
      ) {
        return await refreshMovieSource(
          String(params.movieId)
        );
      }

      if (
        params.kind === 'episode' &&
        params.seriesId &&
        params.episodeId
      ) {
        return await refreshEpisodeSource(
          String(params.seriesId),
          String(params.episodeId)
        );
      }

      return null;
    } catch (error) {
      console.warn(
        '[PlayerScreen] Source refresh failed:',
        error
      );

      return null;
    }
  }, [
    isLive,
    params.kind,
    params.movieId,
    params.seriesId,
    params.episodeId,
  ]);

  // قراءة المشغل الذي اختاره المستخدم.
  useEffect(() => {
    let cancelled = false;

    void getPlayerSettings()
      .then((settings) => {
        if (cancelled) return;

        const preferred = isLive
          ? settings.preferredEngineChannels
          : settings.preferredEngineMovies;

        setEngine(preferred === 'expo' ? 'expo' : 'vlc');
        setSettingsReady(true);
      })
      .catch(() => {
        // VLC يبقى الافتراضي إذا تعذرت قراءة الإعدادات.
        if (!cancelled) setSettingsReady(true);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const [error, setError] = useState('');
  const [silentRecovery, setSilentRecovery] = useState(false);
  const [status, setStatus] = useState(player.status);
  const [isPlaying, setIsPlaying] = useState(player.playing);
  const [refreshMode, setRefreshMode] = useState<RefreshMode>(null);

  const refreshingRef = useRef(false);
  const exitingRef = useRef(false);
  const mountedRef = useRef(true);
  const autoRetryRef = useRef(false);

  const retryTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const consecutiveErrorsRef = useRef(0);
  const lastProgressTimeRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());

  const videoViewRef =
    useRef<React.ComponentRef<typeof import('expo-video').VideoView>>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);

  const {
    autoRestartChannel,
    autoReplay,
    toggleAutoReplay,
  } = usePlayerSettings(player, isLive);

  // تشغيل Expo فقط إذا كان هو المشغل المختار.
  useEffect(() => {
    if (engine !== 'expo') return;
    if (status !== 'readyToPlay') return;
    if (exitingRef.current) return;

    try {
      if (!player.playing) {
        player.play();
      }
    } catch {
      // تجاهل المحاولة أثناء تغيير المصدر.
    }
  }, [engine, fallbackSource, player, status, source]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      videoViewRef.current?.exitFullscreen();
    } else {
      videoViewRef.current?.enterFullscreen();
    }
  }, [isFullscreen]);

  const togglePlayPause = useCallback(() => {
    if (engine !== 'expo') return;

    if (player.playing) {
      player.pause();
    } else {
      player.play();
    }
  }, [engine, player]);

  // زر Play في الريموت.
  const playPlayback = useCallback(() => {
    if (engine !== 'expo') return;

    try {
      player.play();
    } catch {
      // تجاهل حالة الإغلاق.
    }
  }, [engine, player]);

  // زر Pause في الريموت.
  const pausePlayback = useCallback(() => {
    if (engine !== 'expo') return;

    try {
      player.pause();
    } catch {
      // تجاهل حالة الإغلاق.
    }
  }, [engine, player]);

  const stopPlayback = useCallback(() => {
    if (isLive || engine !== 'expo') return;

    try {
      player.pause();
      player.currentTime = 0;
    } catch {
      // تجاهل حالة الإغلاق.
    }
  }, [engine, isLive, player]);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      if (isLive || engine !== 'expo') return;

      const duration = player.duration;
      const current = Number.isFinite(player.currentTime)
        ? player.currentTime
        : 0;

      let target = Math.max(0, current + deltaSeconds);

      if (
        Number.isFinite(duration) &&
        duration > 0
      ) {
        target = Math.min(target, duration);
      }

      player.currentTime = target;
    },
    [engine, isLive, player]
  );

  // إعادة تحميل مصدر Expo.
  // لا يغيّر المحرك عند فشل المحاولات.
  const reloadSource = useCallback(
    async (
      mode: Exclude<RefreshMode, null> = 'manual'
    ) => {
      const targetUrl = fallbackSource ?? source;
      const targetVideoSource = toVideoSource(targetUrl);

      if (
        engine !== 'expo' ||
        exitingRef.current ||
        !mountedRef.current ||
        !targetVideoSource ||
        refreshingRef.current
      ) {
        if (engine === 'expo' && !targetVideoSource) {
          setError('رابط البث غير صالح أو غير مدعوم في ExoPlayer.');
        }
        return;
      }

      if (mode === 'manual') {
        autoRetryRef.current = false;
        consecutiveErrorsRef.current = 0;
      }

      const isSilentAttempt = mode !== 'manual';

      refreshingRef.current = true;

      if (!isSilentAttempt) {
        setRefreshMode(mode);
      }

      setError('');

      const wasPlaying = player.playing;

      const shouldResume =
        wasPlaying ||
        player.status === 'error' ||
        isLive;

      const playbackTime = Number.isFinite(player.currentTime)
        ? player.currentTime
        : 0;

      const shouldRestorePosition =
        !isLive &&
        !player.isLive &&
        playbackTime > 0;

      const maxAttempts =
        isLive && autoRestartChannel && isSilentAttempt
          ? MAX_RELOAD_ATTEMPTS
          : 1;

      let completed = false;
      let lastReloadError: unknown = null;

      try {
        for (
          let attempt = 0;
          attempt < maxAttempts;
          attempt += 1
        ) {
          if (exitingRef.current || !mountedRef.current) {
            return;
          }

          try {
            await player.replaceAsync(targetVideoSource);

            if (shouldRestorePosition) {
              player.currentTime = playbackTime;
            }

            if (shouldResume) {
              player.play();
            }

            lastProgressTimeRef.current =
              Number.isFinite(player.currentTime)
                ? player.currentTime
                : 0;

            lastProgressAtRef.current = Date.now();

            completed = true;
            break;
          } catch (reloadError) {
            lastReloadError = reloadError;
          }
        }

        if (!completed) {
          setSilentRecovery(false);

          if (!isSilentAttempt) {
            setError(
              lastReloadError instanceof Error
                ? lastReloadError.message
                : 'تعذر تحديث البث.'
            );
          } else {
            setError(
              'تعذر استعادة التشغيل. يمكنك إعادة المحاولة.'
            );
          }
        }
      } finally {
        refreshingRef.current = false;

        if (!isSilentAttempt) {
          setRefreshMode(null);
        }
      }
    },
    [
      autoRestartChannel,
      engine,
      isLive,
      player,
      fallbackSource,
      source,
    ]
  );

  // Load the current URI when the selected engine changes from VLC to Expo.
  useEffect(() => {
    if (
      previousEngineRef.current === 'vlc' &&
      engine === 'expo'
    ) {
      let cancelled = false;

      const startExpo = async () => {
        const targetSource = fallbackSource ?? source;
        const videoSource = toVideoSource(targetSource);
        if (!videoSource || exitingRef.current) {
          setError('رابط البث غير صالح أو غير مدعوم في ExoPlayer.');
          return;
        }

        try {
          await player.replaceAsync(videoSource);

          if (cancelled || exitingRef.current) return;

          player.play();
        } catch {
          if (cancelled || exitingRef.current) return;

          setError('تعذر تشغيل المصدر باستخدام ExoPlayer.');
        }
      };

      void startExpo();
      previousEngineRef.current = engine;

      return () => {
        cancelled = true;
      };
    }

    previousEngineRef.current = engine;
  }, [engine, fallbackSource, player, source]);

  useEffect(() => {
    setFallbackSource(null);
  }, [source]);

  const lastChannelRef = useRef<Channel | null>(null);

  const switchChannel = useCallback(
    async (channel: Channel) => {
      if (
        exitingRef.current ||
        !mountedRef.current ||
        refreshingRef.current ||
        channel.id === activeChannel?.id
      ) {
        return;
      }

      const nextVideoSource = engine === 'expo'
        ? toVideoSource(toHlsLiveUrl(channel.streamUrl) ?? channel.streamUrl)
        : null;
      if (engine === 'expo' && !nextVideoSource) {
        setError('رابط هذه القناة غير صالح أو غير مدعوم في ExoPlayer.');
        return;
      }

      refreshingRef.current = true;
      setError('');
      lastChannelRef.current = activeChannel;
      setFallbackSource(null);
      setActiveChannel(channel);

      try {
        if (engine === 'expo' && nextVideoSource) {
          await player.replaceAsync(nextVideoSource);
          player.play();
        }

        recordChannelWatch(channel.id, channel.name);
      } catch (switchError) {
        setError(
          switchError instanceof Error
            ? switchError.message
            : 'تعذر تشغيل هذه القناة.'
        );
      } finally {
        refreshingRef.current = false;
      }
    },
    [
      activeChannel,
      engine,
      player,
      recordChannelWatch,
    ]
  );

  const zapTo = useCallback(
    (direction: 'up' | 'down') => {
      if (
        !isLive ||
        channels.length < 2 ||
        !activeChannel
      ) {
        return;
      }

      const currentIndex = channels.findIndex(
        (item) => item.id === activeChannel.id
      );

      const baseIndex = currentIndex === -1
        ? 0
        : currentIndex;

      const nextIndex = direction === 'up'
        ? (baseIndex + 1) % channels.length
        : (baseIndex - 1 + channels.length) % channels.length;

      void switchChannel(channels[nextIndex]);
    },
    [activeChannel, channels, isLive, switchChannel]
  );

  const jumpToChannelNumber = useCallback(
    (value: number) => {
      if (!isLive || channels.length === 0) return;

      // 0 = الرجوع إلى القناة السابقة.
      if (value === 0) {
        if (lastChannelRef.current) void switchChannel(lastChannelRef.current);
        return;
      }

      const index = value - 1;

      if (index < 0 || index >= channels.length) return;

      void switchChannel(channels[index]);
    },
    [channels, isLive, switchChannel]
  );

  // زر Last Channel في الريموت (KEYCODE 229).
  useEffect(() => onRemoteKey((event) => {
    if (event.action === 'down' && event.keyCode === 229) jumpToChannelNumber(0);
  }), [jumpToChannelNumber]);

  // عند فشل VLC: جرّب الرابط البديل أولًا، ثم ExoPlayer.
  const handleVlcFallback = useCallback((lastSource: string): boolean => {
    const backup = activeChannel?.backupUrl;
    const safeBackup = normalizeVlcStreamUrl(backup);

    if (
      activeChannel &&
      safeBackup &&
      activeChannel.streamUrl !== safeBackup
    ) {
      setActiveChannel({ ...activeChannel, streamUrl: safeBackup });
      return true;
    }

    const safeExpoSource = normalizeStreamUrl(lastSource);
    if (safeExpoSource) {
      setFallbackSource(safeExpoSource);
      setEngine('expo');
      setError('تم تحويل التشغيل إلى ExoPlayer بعد تعذر VLC.');
      return true;
    }

    setError('تعذر تشغيل هذا الرابط في VLC ولا يدعم ExoPlayer بروتوكوله.');
    return false;
  }, [activeChannel]);

  const exitPlayer = useCallback(() => {
    if (exitingRef.current) return true;

    exitingRef.current = true;
    autoRetryRef.current = false;

    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    refreshingRef.current = false;

    try {
      player.pause();
    } catch {
      // تجاهل الإغلاق المتزامن.
    }

    return false;
  }, [player]);

  // ربط جميع أزرار الريموت.
  const { pendingDigits } = usePlayerInput({
    isLive,
    onZap: zapTo,
    onJumpToChannelNumber: jumpToChannelNumber,
    onPlayPause: togglePlayPause,
    onPlay: playPlayback,
    onPause: pausePlayback,
    onStop: stopPlayback,
    onSeek: seekBy,
    onExit: exitPlayer,
  });

  useEffect(() => {
    if (isLive && activeChannel) {
      recordChannelWatch(
        activeChannel.id,
        activeChannel.name
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // مراقبة أخطاء الاتصال وانتهاء المصدر.
  useEffect(() => {
    mountedRef.current = true;

    const requestReconnect = () => {
      if (
        engine !== 'expo' ||
        !isLive ||
        !autoRestartChannel ||
        !mountedRef.current ||
        exitingRef.current ||
        refreshingRef.current ||
        autoRetryRef.current
      ) {
        return;
      }

      autoRetryRef.current = true;
      setSilentRecovery(true);
      setError('');

      void reloadSource('auto-retry').finally(() => {
        autoRetryRef.current = false;
      });
    };

    const statusSubscription = player.addListener(
      'statusChange',
      ({ status: nextStatus, error: playerError }) => {
        setStatus(nextStatus);

        if (
          !mountedRef.current ||
          exitingRef.current ||
          engine !== 'expo'
        ) {
          return;
        }

        if (nextStatus === 'error') {
          // لم يبدأ HLS قط: الخادم لا يوفره غالبًا.
          if (hlsSource && hlsStartedRef.current !== hlsSource) {
            abandonHls();
            return;
          }

          if (isLive && !autoRestartChannel) {
            setSilentRecovery(false);
            setError(
              playerError?.message ??
              'تعذر تشغيل هذا الرابط.'
            );
            return;
          }

          setSilentRecovery(true);
          setError('');

          if (isLive && autoRestartChannel) {
            requestReconnect();
            return;
          }

          const attempt =
            consecutiveErrorsRef.current + 1;

          if (attempt >= MAX_RELOAD_ATTEMPTS) {
            consecutiveErrorsRef.current = 0;
            setSilentRecovery(false);
            setError(
              playerError?.message ??
              'فشل التشغيل بعد عدة محاولات.'
            );
            return;
          }

          consecutiveErrorsRef.current = attempt;

          if (
            !autoRetryRef.current &&
            !refreshingRef.current
          ) {
            autoRetryRef.current = true;

            void reloadSource('auto-retry').finally(() => {
              autoRetryRef.current = false;
            });
          }
        } else if (nextStatus === 'readyToPlay') {
          hlsStartedRef.current = hlsSource;
          setError('');
          setSilentRecovery(false);
          autoRetryRef.current = false;
          consecutiveErrorsRef.current = 0;

          lastProgressTimeRef.current =
            Number.isFinite(player.currentTime)
              ? player.currentTime
              : 0;

          lastProgressAtRef.current = Date.now();
        }
      }
    );

    const endSubscription = player.addListener(
      'playToEnd',
      () => {
        if (engine !== 'expo' || !isLive) return;

        if (!autoRestartChannel) {
          setSilentRecovery(false);
          setError(
            'انتهى بث القناة. اضغط إعادة المحاولة.'
          );
          return;
        }

        requestReconnect();
      }
    );

    const playingSubscription = player.addListener(
      'playingChange',
      ({ isPlaying: nextIsPlaying }) => {
        setIsPlaying(nextIsPlaying);
      }
    );

    return () => {
      mountedRef.current = false;

      statusSubscription.remove();
      endSubscription.remove();
      playingSubscription.remove();

      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [
    hlsSource,
    abandonHls,
    autoRestartChannel,
    engine,
    isLive,
    player,
    reloadSource,
  ]);

  // حفظ ومتابعة تقدم VLC وExpo من خلال نظام واحد.
  usePlayerProgress({
    player,
    isLive,
    isHls,
    source,
    title,
    params,
    reloadSource,
    reportProgress,
    removeContinueWatching,
    engine,
    externalProgress:
      engine === 'vlc' ? vlcProgress : undefined,
  });

  // اكتشاف توقف تقدم الفيديو.
  const checkStall = useCallback(() => {
    if (
      engine !== 'expo' ||
      refreshingRef.current ||
      player.status === 'error'
    ) {
      return;
    }

    if (!player.playing) return;
    if (isLive && !autoRestartChannel) return;

    const currentTime = player.currentTime;

    if (!Number.isFinite(currentTime)) return;

    if (
      Math.abs(
        currentTime - lastProgressTimeRef.current
      ) > 0.25
    ) {
      lastProgressTimeRef.current = currentTime;
      lastProgressAtRef.current = Date.now();
      return;
    }

    if (
      Date.now() - lastProgressAtRef.current >=
      STALL_THRESHOLD_MS
    ) {
      lastProgressAtRef.current = Date.now();

      if (isLive) {
        setSilentRecovery(true);
      }

      void reloadSource('stall-recover');
    }
  }, [
    autoRestartChannel,
    engine,
    isLive,
    player,
    reloadSource,
  ]);

  useEffect(() => {
    if (!source || engine !== 'expo') return;

    const interval = setInterval(
      checkStall,
      STALL_CHECK_INTERVAL_MS
    );

    return () => clearInterval(interval);
  }, [checkStall, engine, source]);

  // فحص الاتصال عند العودة للتطبيق.
  useEffect(() => {
    if (!source || engine !== 'expo') return;

    const subscription = AppState.addEventListener(
      'change',
      (nextState) => {
        if (nextState === 'active') {
          checkStall();
        }
      }
    );

    return () => subscription.remove();
  }, [checkStall, engine, source]);

  useEffect(() => {
    autoRetryRef.current = false;
    consecutiveErrorsRef.current = 0;
    lastProgressTimeRef.current = 0;
    lastProgressAtRef.current = Date.now();

    setSilentRecovery(false);

    setVlcProgress({
      currentTime: 0,
      duration: 0,
    });
  }, [source]);

  const isAutomaticRefresh =
    refreshMode === 'near-end';

  const isLoading =
    !silentRecovery &&
    (
      (status === 'loading' && !isAutomaticRefresh) ||
      refreshMode === 'manual' ||
      refreshMode === 'auto-retry' ||
      refreshMode === 'stall-recover'
    );

  const hideControls =
    silentRecovery || isLoading;

  useEffect(() => () => {
    exitingRef.current = true;
    mountedRef.current = false;
    autoRetryRef.current = false;

    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    try {
      player.pause();
    } catch {
      // تجاهل الإغلاق المتزامن.
    }
  }, [player]);

  // ننتظر قراءة المشغل المختار حتى لا نفتح اتصالاً بـVLC ثم نغلقه.
  if (!settingsReady) {
    return <View style={[styles.root, { backgroundColor: colors.background }]} />;
  }

  if (engine === 'vlc') {
    return (
      <View
        style={[
          styles.root,
          { backgroundColor: colors.background },
        ]}
      >
        <VlcFallbackPlayer
          source={source}
          title={title}
          headers={STREAM_REQUEST_HEADERS}
          onExit={exitPlayer}
          isLive={isLive}
          autoRestartEnabled={autoRestartChannel}
          initialPositionSeconds={Number(
            params.resumeSeconds ?? 0
          )}
          onProgressChange={handleVlcProgress}
          onRefreshSource={refreshVlcSource}
          onFallback={handleVlcFallback}
          onStartFailure={hlsSource ? abandonHls : undefined}
          showSkipIntro={params.kind === 'episode'}
        />
        {params.kind === 'episode' && params.seriesId && params.episodeId ? (
          <NextEpisode
            key={params.episodeId}
            seriesId={String(params.seriesId)}
            episodeId={String(params.episodeId)}
            {...vlcProgress}
          />
        ) : null}
        {pendingDigits ? (
          <Text style={{ position: 'absolute', top: 28, right: 36, color: '#FFFFFF', fontSize: 44, fontWeight: '700' }}>
            {pendingDigits}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.background },
      ]}
    >
      <PlayerControls
        insetsTop={insets.top}
        hideControls={hideControls}
        isLive={isLive}
        isHls={isHls}
        error={error}
        title={title}
        onRetry={() => void reloadSource('manual')}
        isPlaying={isPlaying}
        autoReplay={autoReplay}
        onTogglePlayPause={togglePlayPause}
        onStop={stopPlayback}
        onSeekBy={seekBy}
        onToggleAutoReplay={toggleAutoReplay}
        onExit={exitPlayer}
      />

      <PlayerOverlay
        source={source}
        player={player}
        videoViewRef={videoViewRef}
        isFullscreen={isFullscreen}
        onFullscreenEnter={() => setIsFullscreen(true)}
        onFullscreenExit={() => {
          setIsFullscreen(false);
          checkStall();
        }}
        onToggleFullscreen={toggleFullscreen}
        isLoading={isLoading}
        refreshMode={refreshMode}
        isLive={isLive}
        onRefresh={() => void reloadSource()}
        refreshDisabled={refreshMode !== null}
        pendingDigits={pendingDigits}
        hideOverlayControls={hideControls}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
