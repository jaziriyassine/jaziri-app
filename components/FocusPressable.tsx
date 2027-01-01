import React, { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useColors } from '@/hooks/useColors';

type FocusPressableState = PressableStateCallbackType & {
  focused: boolean;
};

type FocusPressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: FocusPressableState) => StyleProp<ViewStyle>);
};

/** زر موحّد: إطار واضح على العنصر المحدد بالريموت في كل الشاشات. */
export const FocusPressable = forwardRef<React.ComponentRef<typeof Pressable>, FocusPressableProps>(
  function FocusPressable({ style, onFocus, onBlur, ...props }, ref) {
    const colors = useColors();
    const [focused, setFocused] = useState(false);

    return (
      <Pressable
        ref={ref}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={(state) => {
          const base = StyleSheet.flatten(
            typeof style === 'function' ? style({ ...state, focused }) : style,
          );
          // Reserve the ring width while idle so focusing never shifts layout.
          return [
            { borderWidth: 2, borderColor: 'transparent' },
            base,
            focused && { borderWidth: Math.max(2, base?.borderWidth || 0), borderColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.78, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 8, transform: [{ scale: 1.035 }] },
          ];
        }}
      />
    );
  },
);
