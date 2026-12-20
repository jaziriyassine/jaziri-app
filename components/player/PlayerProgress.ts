
import { useEffect, useRef } from 'react';
import type { VideoPlayer } from 'expo-video';
import type { RefreshMode } from './PlayerScreen';

const HLS_REFRESH_LEAD_SECONDS = 8;
const PROGRESS_REPORT_INTERVAL_MS = 5000;

type ContinueWatchingParams = {
  title?: string;
  kind?: string;
  channelId?: string;
  resumeSeconds?: string;
  continueKey?: string;
  posterUrl?: string;
  seriesId?: string;
  seriesTitle?: string;
  episodeId?: string;
};

type Progress = {
  currentTime: number;
  duration: number;
};

type Options = {
  player: VideoPlayer;
  isLive: boolean;
  isHls: boolean;
  source: string;
  title?: string;
  params: ContinueWatchingParams;
  reloadSource: (
    mode: Exclude<RefreshMode, null>
  ) => Promise<void>;
  reportProgress: (item: {
    key: string;
    kind: 'movie' | 'episode';
    refId: string;
    title: string;
    posterUrl?: string;
    videoUrl: string;
    positionSeconds: number;
    durationSeconds?: number;
    seriesId?: string;
    seriesTitle?: string;
    episodeId?: string;
  }) => void;
  removeContinueWatching: (key: string) => Promise<void> | void;
  externalProgress?: Progress;
  engine?: 'expo' | 'vlc';
};

export function usePlayerProgress({
  player,
  isLive,
  isHls,
  source,
  title,
  params,
  reloadSource,
  reportProgress,
  removeContinueWatching,
  externalProgress,
  engine = 'expo',
}: Options) {
  const nearEndRefreshRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const lastReportedAtRef = useRef(0);

  const latestProgressRef = useRef<Progress>({
    currentTime: 0,
    duration: 0,
  });

  const latestArgsRef = useRef({
    isLive,
    source,
    title,
    params,
    reportProgress,
    removeContinueWatching,
  });

  // الاحتفاظ بآخر تقدم معروف.
  if (engine === 'vlc' && externalProgress) {
    latestProgressRef.current = externalProgress;
  } else if (engine === 'expo') {
    latestProgressRef.current = {
      currentTime: Number.isFinite(player.currentTime)
        ? player.currentTime
        : 0,
      duration:
        Number.isFinite(player.duration) && player.duration > 0
          ? player.duration
          : 0,
    };
  }

  latestArgsRef.current = {
    isLive,
    source,
    title,
    params,
    reportProgress,
    removeContinueWatching,
  };

  useEffect(() => {
    nearEndRefreshRef.current = false;
    resumeAppliedRef.current = false;
    lastReportedAtRef.current = 0;

    latestProgressRef.current = {
      currentTime: 0,
      duration: 0,
    };
  }, [source]);

  const createProgressItem = (
    currentTime: number,
    duration: number
  ) => {
    if (!params.continueKey) return null;

    return {
      key: String(params.continueKey),
      kind: params.kind === 'episode'
        ? 'episode' as const
        : 'movie' as const,
      refId: params.episodeId
        ? String(params.episodeId)
        : String(params.continueKey),
      title: String(title ?? ''),
      posterUrl: params.posterUrl,
      videoUrl: source,
      positionSeconds: currentTime,
      durationSeconds:
        Number.isFinite(duration) && duration > 0
          ? duration
          : undefined,
      seriesId: params.seriesId,
      seriesTitle: params.seriesTitle,
      episodeId: params.episodeId,
    };
  };

  // Expo Video: استئناف ومتابعة وتحديث HLS.
  useEffect(() => {
    if (engine !== 'expo') return;

    const statusSubscription = player.addListener(
      'statusChange',
      ({ status }) => {
        if (status !== 'readyToPlay') return;
        if (isLive || resumeAppliedRef.current) return;

        const resumeSeconds = Number(params.resumeSeconds);

        if (
          Number.isFinite(resumeSeconds) &&
          resumeSeconds > 0
        ) {
          player.currentTime = resumeSeconds;
        }

        resumeAppliedRef.current = true;
      }
    );

    const timeSubscription = player.addListener(
      'timeUpdate',
      ({ currentTime }) => {
        if (!Number.isFinite(currentTime)) return;

        const duration = player.duration;

        const safeDuration =
          Number.isFinite(duration) && duration > 0
            ? duration
            : 0;

        latestProgressRef.current = {
          currentTime,
          duration: safeDuration,
        };

        if (
          isHls &&
          !isLive &&
          !player.isLive &&
          !nearEndRefreshRef.current &&
          safeDuration > 0
        ) {
          const remaining = safeDuration - currentTime;

          if (
            remaining > 0 &&
            remaining <= HLS_REFRESH_LEAD_SECONDS
          ) {
            nearEndRefreshRef.current = true;
            void reloadSource('near-end');
          }
        }

        if (isLive) return;

        const now = Date.now();

        if (
          now - lastReportedAtRef.current <
          PROGRESS_REPORT_INTERVAL_MS
        ) {
          return;
        }

        const item = createProgressItem(
          currentTime,
          safeDuration
        );

        if (!item) return;

        lastReportedAtRef.current = now;
        reportProgress(item);
      }
    );

    return () => {
      statusSubscription.remove();
      timeSubscription.remove();
    };
  }, [
    engine,
    isHls,
    isLive,
    params.continueKey,
    params.episodeId,
    params.kind,
    params.posterUrl,
    params.resumeSeconds,
    params.seriesId,
    params.seriesTitle,
    player,
    reloadSource,
    reportProgress,
    source,
    title,
  ]);

  // VLC: استقبال التقدم من VlcFallbackPlayer.
  useEffect(() => {
    if (engine !== 'vlc' || isLive) return;
    if (!externalProgress) return;

    const { currentTime, duration } = externalProgress;

    if (
      !Number.isFinite(currentTime) ||
      currentTime < 0
    ) {
      return;
    }

    latestProgressRef.current = {
      currentTime,
      duration:
        Number.isFinite(duration) && duration > 0
          ? duration
          : 0,
    };

    const now = Date.now();

    if (
      now - lastReportedAtRef.current <
      PROGRESS_REPORT_INTERVAL_MS
    ) {
      return;
    }

    const item = createProgressItem(
      currentTime,
      duration
    );

    if (!item) return;

    lastReportedAtRef.current = now;
    reportProgress(item);
  }, [
    engine,
    externalProgress?.currentTime,
    externalProgress?.duration,
    isLive,
    params.continueKey,
    params.episodeId,
    params.kind,
    params.posterUrl,
    params.seriesId,
    params.seriesTitle,
    reportProgress,
    source,
    title,
  ]);

  // حفظ آخر تقدم عند مغادرة الشاشة.
  useEffect(() => {
    return () => {
      const latest = latestArgsRef.current;

      if (latest.isLive || !latest.params.continueKey) {
        return;
      }

      const { currentTime, duration } =
        latestProgressRef.current;

      if (
        !Number.isFinite(currentTime) ||
        currentTime < 15
      ) {
        return;
      }

      const item = {
        key: String(latest.params.continueKey),
        kind: latest.params.kind === 'episode'
          ? 'episode' as const
          : 'movie' as const,
        refId: latest.params.episodeId
          ? String(latest.params.episodeId)
          : String(latest.params.continueKey),
        title: String(latest.title ?? ''),
        posterUrl: latest.params.posterUrl,
        videoUrl: latest.source,
        positionSeconds: currentTime,
        durationSeconds:
          Number.isFinite(duration) && duration > 0
            ? duration
            : undefined,
        seriesId: latest.params.seriesId,
        seriesTitle: latest.params.seriesTitle,
        episodeId: latest.params.episodeId,
      };

      // LibraryContext يحذف العنصر تلقائياً إذا اكتملت المشاهدة.
      latest.reportProgress(item);
    };
  }, []);
}

export default usePlayerProgress;
