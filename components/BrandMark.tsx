import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

export function BrandMark({ large = false }: { large?: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View style={[styles.mark, large && styles.largeMark, { backgroundColor: colors.primary }]}>
        <Feather name="play" size={large ? 28 : 18} color={colors.primaryForeground} fill={colors.primaryForeground} />
      </View>
      <Text style={[styles.name, large && styles.largeName, { color: colors.foreground }]}>JAZIRI<Text style={{ color: colors.primary }}> IPTV</Text></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  mark: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  largeMark: { width: 54, height: 54, borderRadius: 18 },
  name: { fontFamily: 'Inter_700Bold', letterSpacing: 1.4, fontSize: 18 },
  largeName: { fontSize: 26 },
});