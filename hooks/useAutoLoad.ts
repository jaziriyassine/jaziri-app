import { useCallback, useEffect, useRef, useState } from 'react';

export type LoadOutcome = 'ok' | 'retry' | 'fatal';
type Options = { enabled: boolean; busy: boolean; itemCount: number; visibleCount: number; load: () => Promise<LoadOutcome> };

const MAX_FAILURES = 5;
const MAX_HIDDEN_PAGES = 5; // فلتر لا يطابق: لا نحمّل المكتبة كلها وحدنا

export function useAutoLoad(options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const size = useRef({ layout: 0, content: 0, offset: 0 });
  const inFlight = useRef(false);
  const failures = useRef(0);
  const hidden = useRef(0);
  const lastVisible = useRef(-1);
  const seenIndex = useRef(0);
  const reason = useRef('بانتظار القائمة');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);
  const bump = useCallback(() => setTick((v) => v + 1), []);

  const run = useCallback(async () => {
    const { enabled, busy, itemCount, visibleCount, load } = latest.current;
    const { layout, content, offset } = size.current;
    reason.current = !enabled ? 'غير مفعّل' : busy || inFlight.current ? 'جارٍ التحميل'
      : failures.current >= MAX_FAILURES ? 'توقف بعد أخطاء' : 'جاهز';
    if (!enabled || busy || inFlight.current || timer.current || failures.current >= MAX_FAILURES) return;
    // القائمة القصيرة تعطي مسافة سالبة فيستمر التحميل حتى تمتلئ الشاشة
    // إشارتان مستقلتان: موضع التمرير، أو رسم البطاقات الأخيرة
    const nearByScroll = layout > 0 && content - offset - layout <= layout * 1.5;
    const nearByRender = seenIndex.current >= visibleCount - 15;
    if (!nearByScroll && !nearByRender) return;
    // الحد يخص الفلترة فقط
    if (visibleCount !== lastVisible.current || visibleCount === itemCount) hidden.current = 0;
    if (hidden.current >= MAX_HIDDEN_PAGES) return;
    lastVisible.current = visibleCount;
    hidden.current += 1;
    inFlight.current = true;
    const outcome = await load().catch((): LoadOutcome => 'retry');
    inFlight.current = false;
    if (outcome === 'ok') {
      failures.current = 0;
      setFailed(false);
    } else {
      hidden.current = 0;
      failures.current = outcome === 'fatal' ? MAX_FAILURES : failures.current + 1;
      setFailed(true);
      if (failures.current < MAX_FAILURES) {
        timer.current = setTimeout(() => {
          timer.current = null;
          bump();
        }, Math.min(30000, 2000 * 2 ** (failures.current - 1)));
      }
    }
    bump(); // أعد التقييم بعد انتهاء الطلب حتى لا يضيع
  }, [bump]);

  // يعمل بعد إعادة الرسم، فيستعمل load أحدث cursor
  useEffect(() => {
    void run();
  }, [run, tick, options.enabled, options.busy, options.itemCount, options.visibleCount]);

  // فحص دوري: لا يعتمد على وصول أحداث القائمة
  useEffect(() => {
    const poll = setInterval(() => void run(), 1500);
    return () => clearInterval(poll);
  }, [run]);

  const seen = useCallback((index: number) => {
    if (index > seenIndex.current) seenIndex.current = index;
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const retry = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    failures.current = 0;
    hidden.current = 0;
    setFailed(false);
    bump();
  }, [bump]);

  const listProps = {
    scrollEventThrottle: 100,
    onLayout: (e: any) => { size.current.layout = e.nativeEvent.layout.height; bump(); },
    onContentSizeChange: (_: number, h: number) => { size.current.content = h; bump(); },
    onScroll: (e: any) => { size.current.offset = e.nativeEvent.contentOffset.y; void run(); },
    onScrollBeginDrag: () => { hidden.current = 0; },
    onMomentumScrollBegin: () => { hidden.current = 0; },
    onMomentumScrollEnd: () => { void run(); },
    onEndReached: () => { void run(); },
  };

  return { listProps, failed, retry, seen, reason: reason.current };
}
