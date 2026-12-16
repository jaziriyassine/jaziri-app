import { useEffect } from 'react';
import { router } from 'expo-router';
import { InputManager } from '@/utils/tv/InputManager';
import { useChannelNumberInput } from '@/utils/tv/useChannelNumberInput';

type Params = {
  isLive: boolean;
  onZap: (direction: 'up' | 'down') => void;
  onJumpToChannelNumber: (value: number) => void;
  onPlayPause?: () => void;
  onStop?: () => void;
  onSeek?: (deltaSeconds: number) => void;
  onExit?: () => boolean;
};

/**
 * usePlayerInput
 * ---------------
 * كل ما يخص إدخال الريموت داخل شاشة المشغّل: زر الرجوع (عبر InputManager
 * بدل معالجة محلية)، أزرار CH+/CH- الفعلية، زر GUIDE (يفتح دليل البرامج)،
 * وتجميع أرقام الريموت للقفز مباشرة لرقم قناة. نفس السلوك تمامًا الموجود
 * سابقًا داخل PlayerScreen، فقط بملف مستقل.
 */
export function usePlayerInput({ isLive, onZap, onJumpToChannelNumber, onPlayPause, onStop, onSeek, onExit }: Params) {
  // زر الرجوع الفعلي على ريموت التلفزيون: يمرّ عبر InputManager بدل معالجة
  // متفرقة في كل شاشة — يسهّل لاحقًا إضافة سلوك خاص (مثل إخفاء لوحة EPG أولًا).
  useEffect(() => InputManager.pushBackHandler(() => {
    if (onExit && onExit()) return true;
    router.back();
    return true;
  }), [onExit]);


  // أزرار الوسائط الحقيقية: تعمل على المشغّل حتى عندما لا تصل عبر عناصر الواجهة.
  useEffect(() => InputManager.onMediaKey((action) => {
    if (action === 'play_pause') onPlayPause?.();
    else if (action === 'play') onPlayPause?.();
    else if (action === 'pause') onPlayPause?.();
    else if (action === 'stop' && !isLive) onStop?.();
    else if (action === 'rewind' && !isLive) onSeek?.(-10);
    else if (action === 'fast_forward' && !isLive) onSeek?.(10);
    else if (isLive && action === 'next') onZap('up');
    else if (isLive && action === 'previous') onZap('down');
  }), [isLive, onPlayPause, onSeek, onStop, onZap]);

  // أزرار CH+/CH- الفعلية على الريموت (إن توفّر الموديول الأصلي على هذا البناء).
  useEffect(() => {
    if (!isLive) return;
    return InputManager.onChannelKey((direction) => onZap(direction === 'up' ? 'up' : 'down'));
  }, [isLive, onZap]);

  // زر GUIDE الفعلي على الريموت: يفتح دليل البرامج الكامل مباشرة (بث مباشر فقط).
  useEffect(() => {
    if (!isLive) return;
    return InputManager.onGuideKey(() => router.push('/guide'));
  }, [isLive]);

  // إدخال رقم القناة من الريموت (مثلاً 1 ثم 2 ثم 5 → القناة رقم 125 حسب ترتيبها
  // بقائمة القنوات الحالية). يعرض الرقم أثناء الكتابة عبر pendingDigits.
  const { pendingDigits } = useChannelNumberInput({ enabled: isLive, onComplete: onJumpToChannelNumber });

  return { pendingDigits };
}

export default usePlayerInput;
