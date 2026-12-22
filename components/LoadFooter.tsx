import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';

type Props = { count: number; loading: boolean; failed: boolean; hasMore: boolean; onPress: () => void; status?: string };

export function LoadFooter({ count, loading, failed, hasMore, onPress, status }: Props) {
  const colors = useColors();
  const { t } = useLanguage();
  if (!count) return null;
  return (
    <View style={styles.footer}>
      <Text style={{ color: colors.mutedForeground }}>{count}{hasMore ? '+' : ''}{status ? ` • تلقائي: ${status}` : ''}</Text>
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {failed ? <Text style={{ color: colors.destructive }}>تعذر التحميل</Text> : null}
      {hasMore && !loading ? (
        <Pressable focusable onPress={onPress} style={({ focused }: any) => [styles.button, { borderColor: focused ? colors.primary : colors.border }]}>
          <Text style={{ color: colors.primary }}>{failed ? 'إعادة المحاولة' : t('load_more')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SkeletonGrid() {
  const colors = useColors();
  return (
    <View style={styles.grid}>
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={[styles.box, { backgroundColor: colors.card }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center', gap: 8, padding: 12 },
  button: { borderWidth: 2, borderRadius: 10, paddingHorizontal: 24, paddingVertical: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  box: { width: 126, height: 178, borderRadius: 10, opacity: 0.7 },
});
