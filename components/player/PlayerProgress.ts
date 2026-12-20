
import { useEffect, useRef } from 'react';
import type { VideoPlayer } from 'expo-video';
import type { ContinueWatchingItem } from '@/context/LibraryContext';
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

type ProgressItem = Omit<ContinueWatchingItem, 'updatedAt'>;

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
  reportProgress: (
    item: ProgressItem,
    force?: boolean
  ) => void;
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
  });

  // حفظ آخر قيم تقدم متاحة دائماً.
  if (engine === 'vlc' && externalProgress) {
    latestProgressRef.current = {
      currentTime: Number.isFinite(externalProgress.currentTime)
        ? Math.max(0, externalProgress.currentTime)
        : 0,
      duration:
        Number.isFinite(externalProgress.duration) &&
        externalProgress.duration > 0
          ? externalProgress.duration
          : 0,
    };
  } else if (engine === 'expo') {
    latestProgressRef.current = {
      currentTime: Number.isFinite(player.currentTime)
        ? Math.max(0, player.currentTime)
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
  };

  const createProgressItem = (
    currentTime: number,
    duration: number
  ): ProgressItem | null => {
    if (!params.continueKey) return null;

    return {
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
      positionSeconds: Math.max(0, currentTime),
      durationSeconds:
        Number.isFinite(duration) && duration > 0
          ? duration
          : undefined,
      seriesId: params.seriesId,
      seriesTitle: params.seriesTitle,
      episodeId: params.episodeId,
    };
  };

  // تصفير بيانات المصدر السابق عند الانتقال إلى فيديو أو حلقة جديدة.
  useEffect(() => {
    nearEndRefreshRef.current = false;
    resumeAppliedRef.current = false;
    lastReportedAtRef.current = 0;

    latestProgressRef.current = {
      currentTime: 0,
      duration: 0,
    };
  }, [source]);

  // Expo Video: الاستئناف ومراقبة تقدم الفيديو وتحديث HLS.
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
          const safeResume = Number.isFinite(player.duration) &&
            player.duration > 0
            ? Math.min(resumeSeconds, player.duration)
            : resumeSeconds;

          player.currentTime = safeResume;
        }

        resumeAppliedRef.current = true;
      }
    );

    const timeSubscription = player.addListener(
      'timeUpdate',
      ({ currentTime }) => {
        if (!Number.isFinite(currentTime)) return;

        const rawDuration = player.duration;
        const safeDuration =
          Number.isFinite(rawDuration) && rawDuration > 0
            ? rawDuration
            : 0;

        latestProgressRef.current = {
          currentTime: Math.max(0, currentTime),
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

  // VLC: استقبال التقدم بالثواني بعد تحويله داخل VlcFallbackPlayer.
  useEffect(() => {
    if (engine !== 'vlc' || isLive || !externalProgress) {
      return;
    }

    const currentTime = externalProgress.currentTime;
    const duration = externalProgress.duration;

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

  // حفظ آخر موضع عند مغادرة المشغل، مع تجاوز مهلة الكتابة العادية.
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

      const item: ProgressItem = {
        key: String(latest.params.continueKey),
        kind:
          latest.params.kind === 'episode'
            ? 'episode'
            : 'movie',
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

      // force=true يضمن عدم منع آخر تقدم بسبب مهلة التخزين.
      latest.reportProgress(item, true);
    };
  }, []);
}

export default usePlayerProgress;
