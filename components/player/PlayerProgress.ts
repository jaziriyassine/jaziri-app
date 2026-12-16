import { useEffect, useRef } from 'react';
import type { VideoPlayer } from 'expo-video';
import type { RefreshMode } from './PlayerScreen';

const HLS_REFRESH_LEAD_SECONDS = 8;
// كل كم ثانية من التشغيل الفعلي نكتب تقدّم "متابعة المشاهدة" (الكتابة نفسها مقيّدة أيضًا داخل LibraryContext).
const PROGRESS_REPORT_INTERVAL_MS = 5000;

type ContinueWatchingParams = {
  title?: string; kind?: string; channelId?: string;
  resumeSeconds?: string; continueKey?: string; posterUrl?: string;
  seriesId?: string; seriesTitle?: string; episodeId?: string;
};

type ReportProgressArgs = {
  key: string; kind: 'movie' | 'episode'; refId: string; title: string;
  posterUrl?: string; videoUrl: string; positionSeconds: number; durationSeconds?: number;
  seriesId?: string; seriesTitle?: string; episodeId?: string;
};

type Options = {
  player: VideoPlayer;
  isLive: boolean;
  isHls: boolean;
  source: string;
  title?: string;
  params: ContinueWatchingParams;
  reloadSource: (mode: Exclude<RefreshMode, null>) => Promise<void>;
  reportProgress: (args: ReportProgressArgs) => void;
  removeContinueWatching: (key: string) => Promise<void> | void;
};

/**
 * usePlayerProgress
 * -------------------
 * كل ما يخص "الوقت والتقدّم" داخل شاشة المشغّل، منفصل عن منطق إعادة
 * الاتصال بعد عطل/تعليق (يبقى في PlayerScreen لارتباطه المباشر بحالة
 * الاتصال نفسها):
 * 1) إعادة قراءة سلسة قبل نهاية مقاطع HLS (أفلام/حلقات فقط).
 * 2) استئناف المشاهدة من آخر موضع محفوظ (مرة واحدة فقط عند أول تشغيل).
 * 3) تسجيل تقدّم "متابعة المشاهدة" دوريًا أثناء التشغيل.
 * 4) كتابة آخر موضع فورًا عند مغادرة الشاشة (أو حذفه إذا اكتمل الفيديو).
 * نفس السلوك تمامًا الموجود سابقًا داخل PlayerScreen، فقط بملف مستقل.
 */
export function usePlayerProgress({
  player, isLive, isHls, source, title, params, reloadSource, reportProgress, removeContinueWatching,
}: Options) {
  const nearEndRefreshRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const lastReportedAtRef = useRef(0);

  useEffect(() => {
    nearEndRefreshRef.current = false;
  }, [source]);

  useEffect(() => {
    // استئناف المشاهدة من حيث توقّف المستخدم آخر مرة (فيلم/حلقة فقط، مرة واحدة).
    const statusSubscription = player.addListener('statusChange', ({ status: nextStatus }) => {
      if (nextStatus !== 'readyToPlay') return;
      if (!isLive && !resumeAppliedRef.current && params.resumeSeconds) {
        const resumeSeconds = Number(params.resumeSeconds);
        if (Number.isFinite(resumeSeconds) && resumeSeconds > 0) {
          player.currentTime = resumeSeconds;
        }
        resumeAppliedRef.current = true;
      }
    });

    const timeSubscription = player.addListener('timeUpdate', ({ currentTime }) => {
      // 1) إعادة قراءة سلسة قبل نهاية مقاطع HLS للفيديو حسب الطلب (أفلام/حلقات فقط).
      if (isHls && !isLive && !player.isLive && !nearEndRefreshRef.current) {
        const duration = player.duration;
        const remaining = duration - currentTime;
        if (Number.isFinite(duration) && duration > 0 && Number.isFinite(currentTime) && remaining > 0 && remaining <= HLS_REFRESH_LEAD_SECONDS) {
          nearEndRefreshRef.current = true;
          void reloadSource('near-end');
        }
      }

      // 2) تسجيل تقدّم "متابعة المشاهدة" لأفلام/حلقات فقط (البث المباشر يُسجَّل في السجل عند البدء فقط).
      if (!isLive && params.continueKey && Number.isFinite(currentTime)) {
        const now = Date.now();
        if (now - lastReportedAtRef.current >= PROGRESS_REPORT_INTERVAL_MS) {
          lastReportedAtRef.current = now;
          const duration = player.duration;
          reportProgress({
            key: String(params.continueKey),
            kind: params.kind === 'episode' ? 'episode' : 'movie',
            refId: params.episodeId ? String(params.episodeId) : String(params.continueKey),
            title: String(title ?? ''),
            posterUrl: params.posterUrl,
            videoUrl: source,
            positionSeconds: currentTime,
            durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : undefined,
            seriesId: params.seriesId,
            seriesTitle: params.seriesTitle,
            episodeId: params.episodeId,
          });
        }
      }
    });

    return () => {
      statusSubscription.remove();
      timeSubscription.remove();
    };
  }, [isHls, isLive, params.continueKey, params.episodeId, params.kind, params.posterUrl, params.resumeSeconds, params.seriesId, params.seriesTitle, player, reloadSource, reportProgress, source, title]);

  // عند مغادرة شاشة المشغل: لو المستخدم توقف قبل أن يُكمل الفيلم/الحلقة، اكتب آخر موضع فورًا
  // (بدل انتظار الفاصل الزمني العادي) حتى لا نفقد آخر بضع ثوانٍ من "متابعة المشاهدة".
  useEffect(() => () => {
    if (isLive || !params.continueKey) return;
    const currentTime = player.currentTime;
    const duration = player.duration;
    if (!Number.isFinite(currentTime) || currentTime < 10) return;
    if (Number.isFinite(duration) && duration > 0 && duration - currentTime <= 20) {
      void removeContinueWatching(String(params.continueKey));
      return;
    }
    reportProgress({
      key: String(params.continueKey),
      kind: params.kind === 'episode' ? 'episode' : 'movie',
      refId: params.episodeId ? String(params.episodeId) : String(params.continueKey),
      title: String(title ?? ''),
      posterUrl: params.posterUrl,
      videoUrl: source,
      positionSeconds: currentTime,
      durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : undefined,
      seriesId: params.seriesId,
      seriesTitle: params.seriesTitle,
      episodeId: params.episodeId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export default usePlayerProgress;
