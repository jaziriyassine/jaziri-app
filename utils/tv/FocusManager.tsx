import { useCallback, useEffect, useRef, useState } from 'react';
import { findNodeHandle, Platform } from 'react-native';

/**
 * FocusManager
 * ------------
 * منطق التركيز الافتراضي لأندرويد (البحث الهندسي عن أقرب عنصر) يخطئ غالبًا
 * في هذا التطبيق بسبب استعمال FlatList بخاصية `inverted` لدعم RTL — العنصر
 * "الأول" بصريًا ليس بالضرورة "الأول" في الترتيب الذي يحسبه محرك التركيز،
 * فيصير التنقل بالـD-pad بين الصفوف يقفز لعنصر خاطئ أو "يعلق".
 *
 * الحل: نربط صراحة nextFocusUp/Down/Left/Right (خاصية Android أصلية في
 * React Native) بمقابض العناصر الحقيقية (node handles) بدل الاعتماد على
 * التخمين الهندسي.
 *
 * الاستعمال:
 *   const grid = useFocusGrid('channels-list');
 *   <Pressable ref={grid.setRef(row, col)} {...grid.focusProps(row, col)} />
 */

type NodeMap = Map<string, number | null>;

const key = (row: number, col: number) => `${row}:${col}`;

export function useFocusGrid(_gridId?: string) {
  const nodes = useRef<NodeMap>(new Map()).current;
  // نجبر إعادة رسم واحدة بعد أول تركيب باش تتوفر كل المقابض (refs) قبل ما
  // نحسب nextFocus* — التركيب الأول يسجّل المراجع لكن الحساب يحتاج "تمريرة" ثانية.
  const [, forceRerender] = useState(0);
  useEffect(() => {
    const timeout = setTimeout(() => forceRerender((tick) => tick + 1), 0);
    return () => clearTimeout(timeout);
  }, []);

  const setRef = useCallback((row: number, col: number) => (node: unknown) => {
    const handle = node ? findNodeHandle(node as never) : null;
    nodes.set(key(row, col), handle);
  }, [nodes]);

  const handleOf = useCallback((row: number, col: number): number | undefined => {
    const handle = nodes.get(key(row, col));
    return handle ?? undefined;
  }, [nodes]);

  const focusProps = useCallback((row: number, col: number) => {
    if (Platform.OS !== 'android') return {};
    const up = handleOf(row - 1, col);
    const down = handleOf(row + 1, col);
    // Android/RN RTL + inverted can double-reverse the visual order.
    // Keep remote semantics literal: LEFT -> previous visual item, RIGHT -> next visual item.
    const left = handleOf(row, col - 1);
    const right = handleOf(row, col + 1);
    return {
      ...(up !== undefined ? { nextFocusUp: up } : {}),
      ...(down !== undefined ? { nextFocusDown: down } : {}),
      ...(left !== undefined ? { nextFocusLeft: left } : {}),
      ...(right !== undefined ? { nextFocusRight: right } : {}),
    } as Record<string, number>;
  }, [handleOf]);

  return { setRef, focusProps };
}

export type FocusGrid = ReturnType<typeof useFocusGrid>;

/**
 * useRowFocus
 * -----------
 * نفس فكرة useFocusGrid لكن مبسّطة لصف أفقي واحد فقط (بدون up/down)، مخصّصة
 * للصفوف الأفقية في التطبيق والتي كانت تعتمد على
 * خوارزمية التركيز الهندسية الافتراضية لأندرويد — وهي بالضبط الخوارزمية التي
 * تنكسر مع `inverted` (راجع التعليق أعلى useFocusGrid)، وهذا سبب انعكاس
 * أزرار يمين/يسار على الريموت في تلك القوائم. كل قائمة يجب أن تستعمل نسخة
 * مستقلة من هذا الـHook (استدعاء منفصل لكل FlatList) حتى لا تتشارك الفهارس.
 *
 * الاستعمال:
 *   const row = useRowFocus();
 *   <Pressable ref={row.setRef(index)} {...row.focusProps(index)} />
 */
export function useRowFocus() {
  const nodes = useRef<Map<number, number | null>>(new Map()).current;
  const [, forceRerender] = useState(0);
  useEffect(() => {
    const timeout = setTimeout(() => forceRerender((tick) => tick + 1), 0);
    return () => clearTimeout(timeout);
  }, []);

  const setRef = useCallback((index: number) => (node: unknown) => {
    const handle = node ? findNodeHandle(node as never) : null;
    nodes.set(index, handle);
  }, [nodes]);

  const focusProps = useCallback((index: number) => {
    if (Platform.OS !== 'android') return {};
    // Keep D-pad semantics aligned with the visible order.
    const left = nodes.get(index - 1) ?? undefined;
    const right = nodes.get(index + 1) ?? undefined;
    return {
      ...(left !== undefined ? { nextFocusLeft: left } : {}),
      ...(right !== undefined ? { nextFocusRight: right } : {}),
    } as Record<string, number>;
  }, [nodes]);

  return { setRef, focusProps };
}

export type RowFocus = ReturnType<typeof useRowFocus>;
