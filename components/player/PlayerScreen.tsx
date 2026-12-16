import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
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

// عدد محاولات إعادة الاتصال المتتالية الفاشلة بالمحرّك الأساسي (expo-video/
// ExoPlayer) قبل التبديل التلقائي للمحرّك البديل (VLC) على نفس الرابط. لا
// حاجة لتدخل المستخدم — "الأقوى" هو ببساطة أيهما ينجح فعليًا مع هذا الرابط.
const ENGINE_SWITCH_ERROR_THRESHOLD = 4;

// مراقبة التقدم: إذا الفيديو "يعمل" لكن الوقت ما يتزادش لمدة أطول من هذا، نعتبروها تعليقة (stall) ونعاودو الاتصال.
// هذا هو خط الدفاع الوحيد لاسترجاع البث المباشر بعد الآن (لا يوجد أي إعادة اتصال دورية "أعمى" بعد اليوم —
// كانت تُعيد تحميل المصدر كل 20-45 ثانية حتى لو كان البث يعمل بشكل ممتاز، وهو ما طلب المستخدم إلغاءه).
const STALL_CHECK_INTERVAL_MS = 4000;
const STALL_THRESHOLD_MS = 11000;
// تأخير إعادة المحاولة التلقائية بعد خطأ، بتصاعد (backoff) باش ما نضغطوش على السيرفر، بحد أقصى
// (سقف زمني للتأخير بين المحاولات فقط — لا يوجد أي حد لعدد المحاولات نفسها، تستمر إلى الأبد
// بصمت تام: بدون رسالة خطأ ولا مؤشر تحميل، مهما طال الانقطاع). زر "تحديث" اليدوي يبقى متاح
// دايمًا لو المستخدم حب يتدخل بنفسه.
// تأخير إعادة المحاولة التلقائية بعد خطأ: أقل ما يمكن عمليًا (50 مللي ثانية ثابتة، بدون أي
// تصاعد/backoff) بناءً على طلب المستخدم. صفر تام (0ms) حرفيًا غير ممكن هنا لأن setTimeout
// بالمتصفح/RN يقرّبه لحد أدنى فعلي على أي حال، و50ms غير محسوسة للعين البشرية بينما تمنع
// استدعاء متزامن متكرر جدًا (busy loop) قد يستهلك المعالج بلا داعٍ لو تكرر الخطأ فورًا.
const AUTO_RETRY_BASE_DELAY_MS = 50;

export type RefreshMode = 'manual' | 'near-end' | 'auto-retry' | 'stall-recover' | null;

function isHlsSource(source: string) {
  return /\.m3u8(?:$|[?#])/i.test(source);
}

// بعض سيرفرات IPTV ترفض الاتصال أو تقطعه (خصوصًا عند الدخول لوضع ملء الشاشة
// وإعادة إنشاء الاتصال) إذا لم يصل معه User-Agent/Referer مقبولان — وهذا أحد
// أسباب "المشغل سيء في التعامل مع الروابط". إرسالهما مع كل طلب يحسّن التوافق،
// ويجعل الرابط الخام المنسوخ من خارج التطبيق (مثلاً بمشغل آخر لا يرسل نفس
// الترويسات) أقل قابلية للعمل مباشرة، وهو حماية إضافية بسيطة ضد سرقة الروابط.
const STREAM_REQUEST_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 12; StreamBox IPTV) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36',
  Referer: 'https://streambox.app/',
};

function toVideoSource(url: string): VideoSource | null {
  if (!url) return null;
  return { uri: url, headers: STREAM_REQUEST_HEADERS };
}

/**
 * PlayerScreen
 * -------------
 * جذر شاشة المشغّل: يملك نسخة `player` الوحيدة (useVideoPlayer) وكل منطق
 * "محرّك" التشغيل المرتبط مباشرة بدورة حياتها — إعادة التحميل بعد عطل،
 * إعادة المحاولة بتصاعد، كشف التعليق (stall) واسترجاعه عند رجوع التطبيق
 * من الخلفية، وتبديل القنوات (زابر). هذا الجزء تحديدًا بقي هنا ولم يُفصل
 * لملف مستقل لأنه متشابك بإحكام مع نسخة `player` نفسها — فصله كان سيعني
 * تمرير عشرات الـrefs/setters بين ملفات، وهذا خطر تغيير سلوك حقيقي بدون
 * إمكانية اختبار على جهاز، بينما كل الأجزاء القابلة للفصل بأمان (الإعدادات،
 * الإدخال، تتبع التقدّم، الواجهة) فُصلت فعليًا للملفات الستة المطلوبة.
 */
export default function PlayerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    title?: string; url?: string; kind?: string; channelId?: string;
    resumeSeconds?: string; continueKey?: string; posterUrl?: string;
    seriesId?: string; seriesTitle?: string; episodeId?: string;
  }>();
  const { channels } = useApp();
  const { reportProgress, removeContinueWatching, recordChannelWatch } = useLibrary();

  // يمنع تصوير الشاشة أو تسجيلها أثناء التشغيل (Android FLAG_SECURE / تعتيم
  // iOS عند لقطة الشاشة)، لحماية بث المحتوى المدفوع من إعادة التوزيع.
  usePreventScreenCapture('streambox-player');

  const isLive = params.kind === 'live';

  // بالنسبة للبث المباشر فقط: القناة الحالية تتغيّر محليًا عند استعمال الزابر
  // (CH+/CH-) دون الخروج من شاشة المشغل ودون إعادة تحميل الشاشة كاملة.
  const [activeChannel, setActiveChannel] = useState<Channel | null>(() => {
    if (!isLive) return null;
    const fromList = channels.find((item) => item.id === params.channelId);
    if (fromList) return fromList;
    return { id: params.channelId ?? 'unknown', name: params.title ?? '', category: '', streamUrl: String(params.url ?? '') };
  });

  const title = isLive ? (activeChannel?.name ?? params.title) : params.title;
  const source = String((isLive ? activeChannel?.streamUrl : params.url) ?? '').trim();
  const isHls = isHlsSource(source);

  const player = useVideoPlayer(toVideoSource(source), (instance) => {
    instance.loop = false;
    instance.keepScreenOnWhilePlaying = true;
    instance.timeUpdateEventInterval = 1;
    // حماية إضافية: التأكد صراحة أن الصوت غير مكتوم وعلى أقصى مستوى. لا يحل هذا
    // مشكلة "بدون صوت" إذا كان سببها الحقيقي عدم توافق كوديك الصوت داخل الرابط
    // نفسه مع ExoPlayer (الأكثر شيوعًا مع بعض روابط IPTV القديمة بصيغة MPEG
    // Audio Layer 1/2 داخل HLS) — تلك الحالة تحتاج تحويل الصوت إلى AAC من
    // جهة السيرفر، لا يمكن حلها من كود التطبيق. راجع تقرير التسليم.
    instance.muted = false;
    instance.volume = 1;
    // إعدادات التخزين المؤقت (Android فقط — expo-video لا يكشف عن كل معاملات
    // ExoPlayer's LoadControl الأربعة مباشرة كما في ExoPlayer الخام، بل يكشف
    // فقط عن preferredForwardBufferDuration (المعادل التقريبي لـ Max Buffer:
    // كم ثانية يحاول المشغل تخزينها مسبقًا) وminBufferForPlayback (المعادل
    // التقريبي لـ Buffer For Playback: الحد الأدنى المطلوب لاستئناف التشغيل
    // بعد توقف/تعليق). لا يوجد مكافئ مباشر لـ "Min Buffer" الثابت في هذه
    // الواجهة، لذلك اعتمدنا القيم الأقرب لطلبك ضمن الحدود المتاحة.
    if (Platform.OS === 'android') {
      instance.bufferOptions = {
        preferredForwardBufferDuration: 55, // بين 50-60 ثانية (Max Buffer)
        minBufferForPlayback: 4, // بين 2.5-5 ثوانٍ (Buffer For Playback)
        prioritizeTimeOverSizeThreshold: true,
      };
    }
    instance.play();
  });

  // المحرّك النشط حاليًا لهذا الرابط. يبدأ دايمًا بـexpo-video (الأساسي، فيه كل
  // ميزات المشغل: الزابر، متابعة المشاهدة، EPG...). لو فشل بشكل متكرر يتبدّل
  // تلقائيًا لـVLC كخط دفاع ثانٍ، ولو فشل هذا بدوره يرجع لexpo-video من جديد.
  const [engine, setEngine] = useState<'expo' | 'vlc'>('expo');
  const previousEngineRef = useRef<'expo' | 'vlc'>('expo');
  // نقرأ التفضيل اليدوي المحفوظ (قنوات مباشرة مقابل أفلام/مسلسلات) عند كل
  // تحميل رابط جديد، ونبدأ بيه مباشرة بدل انتظار فشل expo-video أولاً.
  useEffect(() => {
    let cancelled = false;
    setEngine('expo');
    previousEngineRef.current = 'expo';
    void getPlayerSettings().then((settings) => {
      if (cancelled) return;
      const preferred = isLive ? settings.preferredEngineChannels : settings.preferredEngineMovies;
      if (preferred === 'vlc') {
        setEngine('vlc');
        previousEngineRef.current = 'vlc';
      }
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const [error, setError] = useState('');
  // true أثناء محاولة استعادة تلقائية "صامتة" (بعد أي خطأ/تعليق تشغيل، بدون حد لعدد
  // المحاولات) — تُخفي رسالة الخطأ ومؤشر التحميل تمامًا عن المستخدم دايمًا.
  const [silentRecovery, setSilentRecovery] = useState(false);
  const [status, setStatus] = useState(player.status);
  const [isPlaying, setIsPlaying] = useState(player.playing);
  const [refreshMode, setRefreshMode] = useState<RefreshMode>(null);
  const refreshingRef = useRef(false);
  const exitingRef = useRef(false);
  const mountedRef = useRef(true);
  const autoRetryRef = useRef(false);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const lastProgressTimeRef = useRef(0);
  const lastProgressAtRef = useRef(Date.now());
  const videoViewRef = useRef<React.ComponentRef<typeof VideoView>>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { autoRestartChannel, autoReplay, toggleAutoReplay } = usePlayerSettings(player, isLive);

  // زر تكبير/تصغير الشاشة الجانبي: احتياطي مستقل عن زر ملء الشاشة داخل عناصر
  // التحكم الأصلية (nativeControls)، لأن الأخير يتصرف أحيانًا بشكل غير متوقع
  // مع بعض روابط IPTV (خصوصًا HLS المباشر) عند تغيير حجم العرض.
  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) videoViewRef.current?.exitFullscreen();
    else videoViewRef.current?.enterFullscreen();
  }, [isFullscreen]);

  const togglePlayPause = useCallback(() => {
    if (player.playing) player.pause();
    else player.play();
  }, [player]);

  // إيقاف VOD فعليًا وإرجاعه للبداية؛ لا يُستخدم للبث المباشر.
  const stopPlayback = useCallback(() => {
    if (isLive) return;
    try {
      player.pause();
      player.currentTime = 0;
    } catch {
      // اللاعب قد يكون في طور الإغلاق.
    }
  }, [isLive, player]);

  const seekBy = useCallback((deltaSeconds: number) => {
    if (isLive) return;
    const duration = player.duration;
    const current = Number.isFinite(player.currentTime) ? player.currentTime : 0;
    let target = current + deltaSeconds;
    if (target < 0) target = 0;
    if (Number.isFinite(duration) && duration > 0 && target > duration) target = duration;
    player.currentTime = target;
  }, [isLive, player]);

  const reloadSource = useCallback(async (mode: Exclude<RefreshMode, null> = 'manual') => {
    if (exitingRef.current || !mountedRef.current || !source || refreshingRef.current) return;

    if (mode === 'manual') {
      autoRetryRef.current = false;
      consecutiveErrorsRef.current = 0;
    }
    // إعادة محاولة تلقائية (auto-retry/stall-recover) صامتة تمامًا دايمًا، بدون أي حد
    // لعدد المحاولات: لا refreshMode ظاهر، لا مؤشر تحميل، لا رسالة خطأ، مهما طال الانقطاع.
    const isSilentAttempt = mode !== 'manual';
    refreshingRef.current = true;
    if (!isSilentAttempt) setRefreshMode(mode);
    setError('');

    const wasPlaying = player.playing;
    const shouldResume = wasPlaying || player.status === 'error';
    const playbackTime = Number.isFinite(player.currentTime) ? player.currentTime : 0;
    const shouldRestorePosition = !isLive && !player.isLive && playbackTime > 0;

    try {
      await player.replaceAsync(toVideoSource(source));
      if (shouldRestorePosition) {
        player.currentTime = playbackTime;
      }
      if (shouldResume) {
        player.play();
      }
      lastProgressTimeRef.current = Number.isFinite(player.currentTime) ? player.currentTime : 0;
      lastProgressAtRef.current = Date.now();
    } catch (reloadError) {
      if (!isSilentAttempt) {
        setError(reloadError instanceof Error ? reloadError.message : 'تعذر تحديث البث.');
      }
    } finally {
      refreshingRef.current = false;
      if (!isSilentAttempt) setRefreshMode(null);
      // ملاحظة: لا نصفّر silentRecovery هون عمدًا. لو صفّرناها هون، عناصر التحكم
      // كانت ح"ترجع تظهر" لحظيًا بين كل محاولة صامتة فاشلة والتالية (وميض مزعج
      // مع إعادة المحاولة السريعة الآن). تبقى مخفية باستمرار طوال سلسلة محاولات
      // الاستعادة، ولا تُصفَّر إلا عند نجاح فعلي (readyToPlay) أو تغيّر المصدر.
    }
  }, [isLive, player, source]);

  // لما نرجع من VLC لexpo-video (بعد ما VLC فشل بدوره)، محرّك expo-video كان
  // موقوف/في وضع خطأ من قبل — لازم نعيد تحميله صراحة بدل افتراض أنه سيشتغل
  // تلقائيًا لمجرد إعادة إظهار الـVideoView.
  useEffect(() => {
    if (previousEngineRef.current === 'vlc' && engine === 'expo') {
      void reloadSource('auto-retry');
    }
    previousEngineRef.current = engine;
  }, [engine, reloadSource]);

  // تبديل قناة (زابر) — عملية مختلفة عن "إعادة تحميل بعد عطل": نستبدل المصدر
  // مباشرة، نعيد ضبط كل حالة المراقبة، ونحدّث EPG للقناة الجديدة.
  const switchChannel = useCallback(async (channel: Channel) => {
    if (exitingRef.current || !mountedRef.current || refreshingRef.current || channel.id === activeChannel?.id) return;
    refreshingRef.current = true;
    setError('');
    setActiveChannel(channel);
    try {
      await player.replaceAsync(toVideoSource(channel.streamUrl));
      player.play();
      recordChannelWatch(channel.id, channel.name);
    } catch (switchError) {
      setError(switchError instanceof Error ? switchError.message : 'تعذر تشغيل هذه القناة.');
    } finally {
      refreshingRef.current = false;
    }
  }, [activeChannel?.id, player, recordChannelWatch]);

  const zapTo = useCallback((direction: 'up' | 'down') => {
    if (!isLive || channels.length < 2 || !activeChannel) return;
    const currentIndex = channels.findIndex((item) => item.id === activeChannel.id);
    const baseIndex = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex = direction === 'up'
      ? (baseIndex + 1) % channels.length
      : (baseIndex - 1 + channels.length) % channels.length;
    void switchChannel(channels[nextIndex]);
  }, [activeChannel, channels, isLive, switchChannel]);

  // إدخال رقم القناة من الريموت (مثلاً 1 ثم 2 ثم 5 → القناة رقم 125 حسب ترتيبها
  // بقائمة القنوات الحالية).
  const jumpToChannelNumber = useCallback((value: number) => {
    if (!isLive || channels.length === 0) return;
    const index = value - 1;
    if (index < 0 || index >= channels.length) return;
    void switchChannel(channels[index]);
  }, [channels, isLive, switchChannel]);

  const exitPlayer = useCallback(() => {
    if (exitingRef.current) return true;
    exitingRef.current = true;
    autoRetryRef.current = false;
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    refreshingRef.current = false;
    try { player.pause(); } catch { /* player may already be disposed */ }
    return false;
  }, [player]);

  const { pendingDigits } = usePlayerInput({
    isLive,
    onZap: zapTo,
    onJumpToChannelNumber: jumpToChannelNumber,
    onPlayPause: togglePlayPause,
    onStop: stopPlayback,
    onSeek: seekBy,
    onExit: exitPlayer,
  });

  // تسجيل أول مشاهدة للقناة عند دخول الشاشة (وليس عند كل إعادة رسم).
  useEffect(() => {
    if (isLive && activeChannel) recordChannelWatch(activeChannel.id, activeChannel.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // جلب EPG "الآن/بعده" حُذف من هنا (كان يخدم الزابر الجانبي فقط، والذي أُزيل من
  // شاشة المشغّل بناءً على الطلب — دليل البرامج الكامل بشاشة /guide يغطي نفس الحاجة).

  // محرّك التشغيل: أخطاء/إعادة محاولة + حالة "يعمل/متوقف". منطق
  // "الوقت والتقدّم" (استئناف، متابعة المشاهدة، إعادة القراءة قبل النهاية)
  // منفصل بالكامل داخل usePlayerProgress أدناه.
  useEffect(() => {
    mountedRef.current = true;
    const statusSubscription = player.addListener('statusChange', ({ status: nextStatus, error: playerError }) => {
      setStatus(nextStatus);
      if (!mountedRef.current || exitingRef.current) return;
      if (nextStatus === 'error') {
        // لو المستخدم عطّل إعادة الاتصال التلقائي للبث المباشر: ما راح يصير أي محاولة
        // تلقائية أصلًا، فلازم نظهر الخطأ فورًا (وإلا الشاشة تضل عالقة بدون تفسير).
        if (isLive && !autoRestartChannel) {
          setSilentRecovery(false);
          setError(playerError?.message ?? 'تعذر تشغيل هذا الرابط.');
          return;
        }
        const attempt = consecutiveErrorsRef.current;
        // بعد عدد كافٍ من الفشل المتتالي بهذا المحرّك على نفس الرابط، نبدّل
        // تلقائيًا لمحرّك VLC البديل بدل الاستمرار بمحاولات صامتة لا نهائية
        // على محرّك ثبت أنه لا يعمل مع هذا الرابط بالذات.
        if (attempt + 1 >= ENGINE_SWITCH_ERROR_THRESHOLD) {
          consecutiveErrorsRef.current = 0;
          setSilentRecovery(false);
          setEngine('vlc');
          return;
        }
        // بدون أي حد أقصى إجمالي: كل محاولة تلقائية صامتة، مهما تكرر الفشل،
        // إلى أن يصل العدّاد لعتبة التبديل أعلاه.
        setSilentRecovery(true);
        setError('');
        if (!autoRetryRef.current && !refreshingRef.current) {
          autoRetryRef.current = true;
          consecutiveErrorsRef.current = attempt + 1;
          const delay = AUTO_RETRY_BASE_DELAY_MS;
          retryTimeoutRef.current = setTimeout(() => {
            retryTimeoutRef.current = null;
            autoRetryRef.current = false;
            void reloadSource('auto-retry');
          }, delay);
        }
      } else if (nextStatus === 'readyToPlay') {
        setError('');
        setSilentRecovery(false);
        autoRetryRef.current = false;
        consecutiveErrorsRef.current = 0;
      }
    });
    const playingSubscription = player.addListener('playingChange', ({ isPlaying: nextIsPlaying }) => {
      setIsPlaying(nextIsPlaying);
    });

    return () => {
      mountedRef.current = false;
      statusSubscription.remove();
      playingSubscription.remove();
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [autoRestartChannel, isLive, player, reloadSource]);

  usePlayerProgress({
    player, isLive, isHls, source, title, params, reloadSource, reportProgress, removeContinueWatching,
  });

  // مراقبة "التعليق" (stall): البث يبدو "يعمل" لكن الوقت ما يتقدمش — نعتبروها انقطاع صامت ونعاودو الاتصال.
  // هذا هو خط الدفاع الوحيد المتبقي لاسترجاع الاتصال المفقود، بدل التحديث الدوري الأعمى السابق.
  const checkStall = useCallback(() => {
    if (refreshingRef.current || !player.playing || player.status === 'error') return;
    const currentTime = player.currentTime;
    if (!Number.isFinite(currentTime)) return;
    if (Math.abs(currentTime - lastProgressTimeRef.current) > 0.25) {
      lastProgressTimeRef.current = currentTime;
      lastProgressAtRef.current = Date.now();
      return;
    }
    if (Date.now() - lastProgressAtRef.current >= STALL_THRESHOLD_MS) {
      lastProgressAtRef.current = Date.now();
      void reloadSource('stall-recover');
    }
  }, [player, reloadSource]);

  useEffect(() => {
    if (!source) return;
    const interval = setInterval(checkStall, STALL_CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [checkStall, source]);

  // عندما يدخل المشغل وضع "ملء الشاشة" الأصلي (native fullscreen)، أندرويد أحيانًا
  // يضع نشاط React Native في الخلفية، فيتباطأ أو يتوقف مؤقت setInterval الخاص
  // بمراقبة التعليق (JS timer throttling) — وهذا هو سبب "توقف إعادة الاتصال
  // التلقائية عند ملء الشاشة". كحل: نراقب AppState ونعيد فحص التعليق فورًا في
  // كل مرة يرجع فيها التطبيق للمقدمة (foreground)، بدل الاعتماد فقط على المؤقّت.
  useEffect(() => {
    if (!source) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') checkStall();
    });
    return () => subscription.remove();
  }, [checkStall, source]);

  useEffect(() => {
    autoRetryRef.current = false;
    consecutiveErrorsRef.current = 0;
    lastProgressTimeRef.current = 0;
    lastProgressAtRef.current = Date.now();
    setSilentRecovery(false);
  }, [source]);

  const isAutomaticRefresh = refreshMode === 'near-end';
  const isLoading = !silentRecovery && ((status === 'loading' && !isAutomaticRefresh) || refreshMode === 'manual' || refreshMode === 'auto-retry' || refreshMode === 'stall-recover');
  // إخفاء شريط/قائمة التحكم بالكامل (العلوي والسفلي) طوال أي محاولة إعادة اتصال —
  // صامتة كانت أو يدوية — بناءً على طلب المستخدم: مشاهدة نظيفة بدون أي واجهة تظهر
  // أثناء الاستعادة، والفيديو نفسه يملأ الشاشة بالكامل بمفرده في تلك اللحظة.
  const hideControls = silentRecovery || isLoading;

  useEffect(() => () => {
    exitingRef.current = true;
    mountedRef.current = false;
    autoRetryRef.current = false;
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    try { player.pause(); } catch { /* disposal race is harmless */ }
  }, [player]);

  if (engine === 'vlc') {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <VlcFallbackPlayer
          source={source}
          title={title}
          headers={STREAM_REQUEST_HEADERS}
          onExit={exitPlayer}
          onGiveUp={() => setEngine('expo')}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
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
        onFullscreenExit={() => { setIsFullscreen(false); checkStall(); }}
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
  root: { flex: 1 },
});
