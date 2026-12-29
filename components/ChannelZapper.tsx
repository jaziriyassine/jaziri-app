import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import type { Channel } from '@/data/catalog';
import type { EpgProgram } from '@/utils/epg';
import { formatEpgTimeRange } from '@/utils/epg';

type Props = {
  channel: Channel;
  onNext: () => void;
  onPrev: () => void;
  nowProgram?: EpgProgram;
  nextProgram?: EpgProgram;
};

function ZapButton({ icon, label, onPress }: { icon: 'chevron-up' | 'chevron-down'; label: string; onPress: () => void }) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      focusable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.zapButton,
        { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Feather name={icon} size={22} color={colors.foreground} />
    </Pressable>
  );
}

export function ChannelZapper({ channel, onNext, onPrev, nowProgram, nextProgram }: Props) {
  const colors = useColors();
  return (
    <View pointerEvents="box-none" style={styles.root}>
      <View style={styles.zapColumn}>
        <ZapButton icon="chevron-up" label="القناة التالية (CH+)" onPress={onNext} />
        <View style={[styles.channelPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text numberOfLines={1} style={[styles.channelName, { color: colors.foreground }]}>{channel.name}</Text>
          <Text style={[styles.channelCategory, { color: colors.mutedForeground }]}>{channel.category}</Text>
        </View>
        <ZapButton icon="chevron-down" label="القناة السابقة (CH-)" onPress={onPrev} />
      </View>

      {nowProgram ? (
        <View style={[styles.epgPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.epgRow}>
            <Text style={[styles.epgLabel, { color: colors.primary }]}>الآن</Text>
            <Text numberOfLines={1} style={[styles.epgTitle, { color: colors.foreground }]}>{nowProgram.title}</Text>
            <Text style={[styles.epgTime, { color: colors.mutedForeground }]}>{formatEpgTimeRange(nowProgram)}</Text>
          </View>
          {nextProgram ? (
            <View style={styles.epgRow}>
              <Text style={[styles.epgLabel, { color: colors.mutedForeground }]}>بعده</Text>
              <Text numberOfLines={1} style={[styles.epgTitleMuted, { color: colors.mutedForeground }]}>{nextProgram.title}</Text>
              <Text style={[styles.epgTime, { color: colors.mutedForeground }]}>{formatEpgTimeRange(nextProgram)}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 14, top: 90, bottom: 90, justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  zapColumn: { alignItems: 'center', gap: 8 },
  zapButton: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  channelPill: { minWidth: 46, maxWidth: 120, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center', gap: 2 },
  channelName: { fontFamily: 'Inter_600SemiBold', fontSize: 11, textAlign: 'center' },
  channelCategory: { fontFamily: 'Inter_400Regular', fontSize: 9, textAlign: 'center' },
  epgPanel: { borderWidth: 1, borderRadius: 14, padding: 10, gap: 6, maxWidth: 260 },
  epgRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  epgLabel: { fontFamily: 'Inter_700Bold', fontSize: 9, minWidth: 30, textAlign: 'right' },
  epgTitle: { flex: 1, fontFamily: 'Inter_600SemiBold', fontSize: 11, textAlign: 'right' },
  epgTitleMuted: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 11, textAlign: 'right' },
  epgTime: { fontFamily: 'Inter_400Regular', fontSize: 9 },
  pressed: { opacity: 0.75 },
});
