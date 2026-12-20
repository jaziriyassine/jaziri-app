
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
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
import { usePlayerInput } from './PlayerInput';
import { usePlayerProgress } from './PlayerProgress';
import { VlcFallbackPlayer } from './VlcFallbackPlayer';

const ENGINE_SWITCH_ERROR_THRESHOLD = 4;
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

const STREAM_REQUEST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 12; StreamBox IPTV) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36',
  Referer: 'https://streambox.app/',
};

function toVideoSource(url: string): VideoSource | null {
  if (!url) return null;

  return {
    uri: url,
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

  const source = String(
    (isLive ? activeChannel?.streamUrl : params.url) ?? ''
  ).trim();

  const isHls = isHlsSource(source);

  const player = useVideoPlayer(
    toVideoSource(source),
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

      // لا تبدأ ExoPlayer تلقائياً.
      // VLC هو المشغل الافتراضي، وExo يعمل عند اختياره أو عند فشل VLC.
    }
  );

  // VLC هو الخيار الأول من أول render.
  const [engine, setEngine] = useState<'expo' | 'vlc'>('vlc');

  const previousEngineRef = useRef<'expo' | 'vlc'>('vlc');

  // تقدم VLC لمتابعة المشاهدة والاستئناف.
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

  useEffect(() => {
    let cancelled = false;

    // ابدأ دائماً بـ VLC عند تغيير المصدر.
    setEngine('vlc');
    previousEngineRef.current = 'vlc';

    void getPlayerSettings().then((settings) => {
      if (cancelled) return;

      const preferred = isLive
        ? settings.preferredEngineChannels
        : settings.preferredEngineMovies;

      // احترام اختيار المستخدم إذا فضّل ExoPlayer.
      if (preferred === 'expo') {
        setEngine('expo');
      }
    }).catch(() => {
      // إذا تعذرت قراءة الإعدادات، يبقى VLC هو الافتراضي.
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

  // لا تشغّل ExoPlayer إلا عندما يكون هو المشغل النشط والمصدر جاهزاً.
  useEffect(() => {
    if (engine !== 'expo') return;
    if (status !== 'readyToPlay') return;
    if (exitingRef.current) return;

    try {
      if (!player.playing) {
        player.play();
      }
    } catch {
      // تجاهل محاولة التشغيل أثناء تغيير المصدر.
    }
  }, [engine, player, status, source]);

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

  // تشغيل مباشر من أزرار Play في الريموت.
  const playPlayback = useCallback(() => {
    if (engine !== 'expo') return;
    player.play();
  }, [engine, player]);

  // إيقاف مؤقت مباشر من أزرار Pause في الريموت.
  const pausePlayback = useCallback(() => {
    if (engine !== 'expo') return;
    player.pause();
  }, [engine, player]);

  const stopPlayback = useCallback(() => {
    if (isLive || engine !== 'expo') return;

    try {
      player.pause();
      player.currentTime = 0;
    } catch {
      // قد يكون اللاعب في طور الإغلاق.
    }
  }, [engine, isLive, player]);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      if (isLive || engine !== 'expo') return;

      const duration = player.duration;
      const current = Number.isFinite(player.currentTime)
        ? player.currentTime
        : 0;

      let target = current + deltaSeconds;

      if (target < 0) target = 0;

      if (
        Number.isFinite(duration) &&
        duration > 0 &&
        target > duration
      ) {
        target = duration;
      }

      player.currentTime = target;
    },
    [engine, isLive, player]
  );

  // إعادة تحميل المصدر مع محاولات فورية لقنوات البث المباشر.
  const reloadSource = useCallback(
    async (
      mode: Exclude<RefreshMode, null> = 'manual'
    ) => {
      if (
        engine !== 'expo' ||
        exitingRef.current ||
        !mountedRef.current ||
        !source ||
        refreshingRef.current
      ) {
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
          ? ENGINE_SWITCH_ERROR_THRESHOLD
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
            await player.replaceAsync(
              toVideoSource(source)
            );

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
          if (
            isLive &&
            autoRestartChannel &&
            isSilentAttempt
          ) {
            setSilentRecovery(false);
            setEngine('vlc');
          } else if (!isSilentAttempt) {
            setError(
              lastReloadError instanceof Error
                ? lastReloadError.message
                : 'تعذر تحديث البث.'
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
      source,
    ]
  );

  // العودة من VLC إلى Expo Video إذا فشل المشغل البديل.
  useEffect(() => {
    if (
      previousEngineRef.current === 'vlc' &&
      engine === 'expo'
    ) {
      let cancelled = false;

      const startExpoFallback = async () => {
        if (!source || exitingRef.current) return;

        try {
          await player.replaceAsync(toVideoSource(source));

          if (cancelled || exitingRef.current) return;

          player.play();
        } catch {
          if (cancelled || exitingRef.current) return;

          // محاولة الاستعادة بالطريقة المعتادة.
          void reloadSource('auto-retry');
        }
      };

      void startExpoFallback();

      previousEngineRef.current = engine;

      return () => {
        cancelled = true;
      };
    }

    previousEngineRef.current = engine;
  }, [engine, player, reloadSource, source]);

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

      refreshingRef.current = true;
      setError('');
      setActiveChannel(channel);

      try {
        // عند استخدام VLC، يتغير المصدر عبر prop الخاص بالمشغل.
        // لا نشغّل ExoPlayer في الخلفية.
        if (engine === 'expo') {
          await player.replaceAsync(
            toVideoSource(channel.streamUrl)
          );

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
      activeChannel?.id,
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

      const index = value - 1;

      if (index < 0 || index >= channels.length) return;

      void switchChannel(channels[index]);
    },
    [channels, isLive, switchChannel]
  );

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

          if (
            attempt >= ENGINE_SWITCH_ERROR_THRESHOLD
          ) {
            consecutiveErrorsRef.current = 0;
            setSilentRecovery(false);
            setEngine('vlc');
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

    // المصدر انتهى: إعادة الاتصال فوراً للقناة المباشرة.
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
    autoRestartChannel,
    engine,
    isLive,
    player,
    reloadSource,
  ]);

  // متابعة تقدم VLC وExpo من خلال نظام واحد.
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

  // كشف الانقطاع الصامت الذي لا يرسل حدث خطأ أو انتهاء.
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

  // إعادة فحص الاتصال فور رجوع التطبيق إلى المقدمة.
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

    // لا نحتفظ بتقدم المصدر السابق عند الانتقال إلى مصدر جديد.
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
          onGiveUp={() => setEngine('expo')}
          isLive={isLive}
          autoRestartEnabled={autoRestartChannel}
          initialPositionSeconds={Number(
            params.resumeSeconds ?? 0
          )}
          onProgressChange={handleVlcProgress}
        />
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
