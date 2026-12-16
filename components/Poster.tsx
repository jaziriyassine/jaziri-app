import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { localPoster } from '@/data/catalog';
import { useColors } from '@/hooks/useColors';

export function Poster({ uri, size = 'medium' }: { uri?: string; size?: 'small' | 'medium' | 'large' }) {
  const colors = useColors();
  const dimensions = size === 'small' ? { width: 94, height: 132 } : size === 'large' ? { width: 168, height: 236 } : { width: 126, height: 178 };
  return (
    <View style={[styles.frame, dimensions, { backgroundColor: colors.muted }]}>
      <Image
        source={uri && uri !== 'local://poster' ? { uri } : localPoster}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={180}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 16, overflow: 'hidden' },
});