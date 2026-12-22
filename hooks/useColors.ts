import { useColorScheme } from 'react-native';
import colors from '@/constants/colors';

/** Returns the design tokens for the active color scheme. */
export function useColors() {
  const scheme = useColorScheme();
  const palette =
    scheme === 'dark' && 'dark' in colors
      ? (colors as unknown as { dark: typeof colors.light }).dark
      : colors.light;

  return {
    ...palette,
    radius: colors.radius,
  };
}
