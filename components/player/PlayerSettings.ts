import { useCallback, useEffect, useState } from 'react';
import type { VideoPlayer } from 'expo-video';
import { getPlayerSettings, setAutoReplay as persistAutoReplay } from '@/utils/playerSettings';

/**
 * usePlayerSettings
 * ------------------
 * إعدادات المشغّل المحفوظة محليًا: إعادة الاتصال التلقائي للبث المباشر
 * (autoRestartChannel، للقراءة فقط هون — يُعدَّل من شاشة الإعدادات) وإعادة
 * التشغيل التلقائي بدون حد للأفلام/الحلقات (autoReplay، قابل للتبديل من هنا).
 * نفس السلوك تمامًا الموجود سابقًا داخل PlayerScreen، فقط بملف مستقل.
 */
export function usePlayerSettings(player: VideoPlayer, isLive: boolean) {
  const [autoRestartChannel, setAutoRestartChannel] = useState(true);
  // إعادة تشغيل تلقائية بدون حد (VOD فقط): إذا مفعّلة، الفيديو يعاود من البداية إلى ما لا نهاية
  // عند وصوله للنهاية (عبر خاصية player.loop الأصلية، وهي بلا أي حد لعدد المرات).
  const [autoReplay, setAutoReplayState] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getPlayerSettings().then((settings) => {
      if (!cancelled) {
        setAutoRestartChannel(settings.autoRestartChannel);
        setAutoReplayState(settings.autoReplay);
      }
    });
    return () => { cancelled = true; };
  }, []);

  // نطبّق حالة "إعادة التشغيل بدون حد" مباشرة على المشغل (VOD فقط، لا معنى لها في البث المباشر).
  useEffect(() => {
    player.loop = !isLive && autoReplay;
  }, [autoReplay, isLive, player]);

  const toggleAutoReplay = useCallback(() => {
    setAutoReplayState((current) => {
      const next = !current;
      void persistAutoReplay(next);
      return next;
    });
  }, []);

  return { autoRestartChannel, autoReplay, toggleAutoReplay };
}

export default usePlayerSettings;
