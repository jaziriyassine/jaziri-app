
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

type ReportProgressArgs = {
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
};

type ExternalProgress = {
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
  reportProgress: (args: ReportProgressArgs) => void;
  removeContinueWatching: (key: string) => Promise<void> | void;

  // عندما يكون VLC هو المشغل النشط، نمرر تقدمه هنا.
  externalProgress?: ExternalProgress;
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

  const latestProgressRef = useRef<ExternalProgress>({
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

  // حفظ آخر تقدم معروف حتى يمكن تسجيله عند مغادرة الشاشة.
  if (engine === 'vlc' && externalProgress) {
    latestProgressRef.current = externalProgress;
  } else if (engine === 'expo') {
    latestProgressRef.current = {
      currentTime: Number.isFinite(player.currentTime)
        ? player.currentTime
        : 0,
      duration: Number.isFinite(player.duration)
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
  }, [source]);

  // متابعة Expo Video كما كان سابقاً.
  useEffect(() => {
    if (engine !== 'expo') return;

    const statusSubscription = player.addListener(
      'statusChange',
      ({ status: nextStatus }) => {
        if (nextStatus !== 'readyToPlay') return;

        if (
          !isLive &&
          !resumeAppliedRef.current &&
          params.resumeSeconds
        ) {
          const resumeSeconds = Number(params.resumeSeconds);

          if (
            Number.isFinite(resumeSeconds) &&
            resumeSeconds > 0
          ) {
            player.currentTime = resumeSeconds;
          }

          resumeAppliedRef.current = true;
        }
      }
    );

    const timeSubscription = player.addListener(
      'timeUpdate',
      ({ currentTime }) => {
        if (!Number.isFinite(currentTime)) return;

        const duration = player.duration;

        latestProgressRef.current = {
          currentTime,
          duration:
            Number.isFinite(duration) && duration > 0
              ? duration
              : 0,
        };

        // تحديث HLS قبل النهاية لأفلام وحلقات Expo فقط.
        if (
          isHls &&
          !isLive &&
          !player.isLive &&
          !nearEndRefreshRef.current
        ) {
          const remaining = duration - currentTime;

          if (
            Number.isFinite(duration) &&
            duration > 0 &&
            remaining > 0 &&
            remaining <= HLS_REFRESH_LEAD_SECONDS
          ) {
            nearEndRefreshRef.current = true;
            void reloadSource('near-end');
          }
        }

        if (!isLive && params.continueKey) {
          const now = Date.now();

          if (
            now - lastReportedAtRef.current >=
            PROGRESS_REPORT_INTERVAL_MS
          ) {
            lastReportedAtRef.current = now;

            reportProgress({
              key: String(params.continueKey),
              kind:
                params.kind === 'episode'
                  ? 'episode'
                  : 'movie',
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
            });
          }
        }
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

  // متابعة VLC: يستقبل الوقت والمدة من onProgress.
  useEffect(() => {
    if (engine !== 'vlc' || isLive) return;
    if (!params.continueKey) return;
    if (!externalProgress) return;

    const { currentTime, duration } = externalProgress;

    if (!Number.isFinite(currentTime) || currentTime < 0) {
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

    lastReportedAtRef.current = now;

    reportProgress({
      key: String(params.continueKey),
      kind:
        params.kind === 'episode'
          ? 'episode'
          : 'movie',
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
    });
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

  // تسجيل آخر موضع عند مغادرة المشغل، سواء كان VLC أو Expo.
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
        currentTime < 10
      ) {
        return;
      }

      const key = String(latest.params.continueKey);

      if (
        Number.isFinite(duration) &&
        duration > 0 &&
        duration - currentTime <= 20
      ) {
        void latest.removeContinueWatching(key);
        return;
      }

      latest.reportProgress({
        key,
        kind:
          latest.params.kind === 'episode'
            ? 'episode'
            : 'movie',
        refId: latest.params.episodeId
          ? String(latest.params.episodeId)
          : key,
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
      });
    };
  }, []);
}

export default usePlayerProgress;
