import React, { forwardRef, useState } from 'react';
import { Pressable, PressableProps, View } from 'react-native';

import { useColors } from '@/hooks/useColors';

/** زر موحّد: إطار واضح على العنصر المحدد بالريموت في كل الشاشات. */
export const FocusPressable = forwardRef<View, PressableProps>(function FocusPressable(
  { style, onFocus, onBlur, ...props },
  ref,
) {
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
        typeof style === 'function' ? style(state) : style,
        focused && { borderWidth: 3, borderColor: colors.foreground },
      ]}
    />
  );
});
