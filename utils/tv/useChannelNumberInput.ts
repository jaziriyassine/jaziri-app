import { useCallback, useEffect, useRef, useState } from 'react';
import { onRemoteKey } from '@/utils/tv/InputManager';

/**
 * useChannelNumberInput
 * ----------------------
 * يجمّع ضغطات الأرقام (0-9) القادمة من ريموت التلفزيون في رقم واحد (مثلاً
 * 1 ثم 2 ثم 5 → 125) بدل التعامل مع كل رقم لوحده، تمامًا كما تعمل أجهزة IPTV
 * الاحترافية عند إدخال رقم قناة.
 *
 * - يبدأ التجميع عند أول رقم، ويعرض الأرقام المُدخلة عبر `pendingDigits`.
 * - إذا مرّ `timeoutMs` بدون ضغط رقم جديد، يُستدعى `onComplete` بالرقم الكامل
 *   ويُصفَّر التجميع.
 * - إذا وصل عدد الأرقام إلى `maxDigits`، يُستدعى `onComplete` فورًا (لا داعي
 *   للانتظار — نادرًا ما يتجاوز عدد القنوات 3 أرقام).
 * - يعتمد على `onRemoteKey` من InputManager (موديول Android أصلي اختياري)؛
 *   إن لم يكن متوفرًا (iOS أو بناء بدون prebuild) لا يحدث شيء بصمت، بدون خطأ.
 */

// Android KeyEvent: KEYCODE_0..KEYCODE_9 = 7..16 على التوالي.
const KEYCODE_DIGIT_0 = 7;
const KEYCODE_DIGIT_9 = 16;

type Options = {
  enabled: boolean;
  onComplete: (value: number) => void;
  timeoutMs?: number;
  maxDigits?: number;
};

export function useChannelNumberInput({ enabled, onComplete, timeoutMs = 1500, maxDigits = 4 }: Options) {
  const [pendingDigits, setPendingDigits] = useState('');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const flush = useCallback((digits: string) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setPendingDigits('');
    if (digits) onCompleteRef.current(Number(digits));
  }, []);

  useEffect(() => {
    if (!enabled) {
      setPendingDigits('');
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return;
    }
    return onRemoteKey((event) => {
      if (event.action !== 'down') return;
      if (event.keyCode < KEYCODE_DIGIT_0 || event.keyCode > KEYCODE_DIGIT_9) return;
      const digit = String(event.keyCode - KEYCODE_DIGIT_0);
      setPendingDigits((current) => {
        const next = (current + digit).slice(0, maxDigits);
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        if (next.length >= maxDigits) {
          // نستعمل setTimeout(0) بدل الاستدعاء المباشر حتى لا نستدعي onComplete أثناء تحديث state آخر.
          timeoutRef.current = setTimeout(() => flush(next), 0);
        } else {
          timeoutRef.current = setTimeout(() => flush(next), timeoutMs);
        }
        return next;
      });
    });
  }, [enabled, flush, maxDigits, timeoutMs]);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  return { pendingDigits };
}

export default useChannelNumberInput;
