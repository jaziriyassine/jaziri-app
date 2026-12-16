import { useCallback, useState } from 'react';

/**
 * useFocusHighlight
 * ------------------
 * أبسط "تنوير" ممكن للعنصر الذي يقع عليه تركيز الريموت: نتتبّع onFocus/onBlur
 * (يدعمهما React Native تلقائيًا على العناصر focusable سواء على أندرويد
 * التلفزيون أو الهاتف مع ريموت خارجي) ونرجّع حالة `focused` يستعملها كل
 * مكوّن لإضافة حدود/توهّج/تكبير بسيط. هذا يعوّض غياب أي مؤشر بصري للتركيز
 * في المكوّنات الحالية (Pressable لوحده لا "ينير" شيئًا).
 */
export function useFocusHighlight() {
  const [focused, setFocused] = useState(false);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  return { focused, onFocus, onBlur };
}

export default useFocusHighlight;
