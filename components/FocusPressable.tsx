import React, { forwardRef, useState } from 'react';
import {
  Pressable,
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
        style={(state) => [
          typeof style === 'function'
            ? style({ ...state, focused })
            : style,
          focused && { borderWidth: 3, borderColor: colors.foreground },
        ]}
      />
    );
  },
);
