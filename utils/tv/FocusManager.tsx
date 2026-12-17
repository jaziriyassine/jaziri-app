
import { useCallback, useRef, useState } from 'react';
import { findNodeHandle, Platform } from 'react-native';

type FocusNode = number | null;
type FocusRef = (node: unknown) => void;

const gridKey = (row: number, col: number) => `${row}:${col}`;

export function useFocusGrid(_gridId?: string) {
  const nodes = useRef<Map<string, FocusNode>>(new Map());
  const callbacks = useRef<Map<string, FocusRef>>(new Map());
  const [, refresh] = useState(0);

  const setRef = useCallback((row: number, col: number): FocusRef => {
    const id = gridKey(row, col);
    const existing = callbacks.current.get(id);

    if (existing) return existing;

    const callback: FocusRef = (node) => {
      const handle = node
        ? findNodeHandle(node as never)
        : null;

      const previous = nodes.current.get(id);

      if (previous === handle) return;

      if (handle === null) {
        nodes.current.delete(id);
      } else {
        nodes.current.set(id, handle);
      }

      refresh((value) => value + 1);
    };

    callbacks.current.set(id, callback);
    return callback;
  }, []);

  const focusProps = useCallback((row: number, col: number) => {
    if (Platform.OS !== 'android') return {};

    const get = (r: number, c: number) =>
      nodes.current.get(gridKey(r, c));

    const up = get(row - 1, col);
    const down = get(row + 1, col);
    const left = get(row, col - 1);
    const right = get(row, col + 1);

    return {
      ...(up != null ? { nextFocusUp: up } : {}),
      ...(down != null ? { nextFocusDown: down } : {}),
      ...(left != null ? { nextFocusLeft: left } : {}),
      ...(right != null ? { nextFocusRight: right } : {}),
    } as Record<string, number>;
  }, []);

  return { setRef, focusProps };
}

export type FocusGrid = ReturnType<typeof useFocusGrid>;

export function useRowFocus() {
  const nodes = useRef<Map<number, FocusNode>>(new Map());
  const callbacks = useRef<Map<number, FocusRef>>(new Map());
  const [, refresh] = useState(0);

  const setRef = useCallback((index: number): FocusRef => {
    const existing = callbacks.current.get(index);

    if (existing) return existing;

    const callback: FocusRef = (node) => {
      const handle = node
        ? findNodeHandle(node as never)
        : null;

      const previous = nodes.current.get(index);

      if (previous === handle) return;

      if (handle === null) {
        nodes.current.delete(index);
      } else {
        nodes.current.set(index, handle);
      }

      refresh((value) => value + 1);
    };

    callbacks.current.set(index, callback);
    return callback;
  }, []);

  const focusProps = useCallback((index: number) => {
    if (Platform.OS !== 'android') return {};

    const left = nodes.current.get(index - 1);
    const right = nodes.current.get(index + 1);

    return {
      ...(left != null ? { nextFocusLeft: left } : {}),
      ...(right != null ? { nextFocusRight: right } : {}),
    } as Record<string, number>;
  }, []);

  return { setRef, focusProps };
}

export type RowFocus = ReturnType<typeof useRowFocus>;
