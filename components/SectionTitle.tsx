import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useFocusHighlight } from '@/utils/tv/useFocusHighlight';

export function SectionTitle({ title, count, onPress }: { title: string; count?: string; onPress?: () => void }) {
  const colors = useColors();
  const { focused, onFocus, onBlur } = useFocusHighlight();
  return (
    <View style={styles.row}>
      <View style={styles.heading}>
        <View style={[styles.dot, { backgroundColor: colors.accent }]} />
        <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
        {count ? <Text style={[styles.count, { color: colors.mutedForeground }]}>{count}</Text> : null}
      </View>
      {onPress ? (
        <Pressable
          focusable
          onFocus={onFocus}
          onBlur={onBlur}
          onPress={onPress}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.more,
            focused && [styles.focused, { backgroundColor: colors.muted, borderColor: colors.primary }],
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.moreText, { color: colors.primary }]}>عرض الكل</Text>
          <Feather name="arrow-left" size={15} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16},
  heading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  dot: { display: 'none', width: 7, height: 7, borderRadius: 4 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 18, textAlign: 'right' },
  count: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  more: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  moreText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  pressed: { opacity: 0.6 },
  focused: { transform: [{ scale: 1.06 }] },
});