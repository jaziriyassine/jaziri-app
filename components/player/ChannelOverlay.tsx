import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '@/context/AppContext';
import type { Channel } from '@/data/catalog';
import { InputManager } from '@/utils/tv/InputManager';

export type LiveInfo = {
  channels: Channel[];
  current: Channel | null;
  onSelect: (channel: Channel) => void;
};

const ROW = 52;
const ALL = 'الكل';
const KEY_LEFT = 21;

function Item({ label, active, first, onPress, style }: { label: string; active?: boolean; first?: boolean; onPress: () => void; style?: any }) {
  return (
    <Pressable
      focusable
      hasTVPreferredFocus={first}
      onPress={onPress}
      style={({ focused }: any) => [styles.item, style, active && styles.active, focused && styles.focused]}
    >
      <Text numberOfLines={1} style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export function ChannelOverlay({ live, controlsVisible }: { live: LiveInfo; controlsVisible: boolean }) {
  const { hasMore, loadMore } = useApp();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(ALL);

  const categories = useMemo(
    () => [ALL, ...Array.from(new Set(live.channels.map((c) => c.category).filter(Boolean)))],
    [live.channels]
  );
  const list = useMemo(
    () => (category === ALL ? live.channels : live.channels.filter((c) => c.category === category)),
    [category, live.channels]
  );
  const index = list.findIndex((c) => c.id === live.current?.id);

  // زر MENU، أو السهم الأيسر عندما تكون أزرار التحكم مخفية
  useEffect(() => {
    const offMenu = InputManager.onMenuKey(() => setOpen((v) => !v));
    const offKey = InputManager.onRemoteKey((event) => {
      if (!controlsVisible && event.action === 'down' && event.keyCode === KEY_LEFT) setOpen(true);
    });
    return () => {
      offMenu();
      offKey();
    };
  }, [controlsVisible]);

  // زر الرجوع يغلق القائمة ولا يخرج من المشغّل
  useEffect(() => {
    if (!open) return;
    return InputManager.pushBackHandler(() => {
      setOpen(false);
      return true;
    });
  }, [open]);

  if (!open) {
    return controlsVisible ? <Item label="☰ القنوات" onPress={() => setOpen(true)} style={styles.button} /> : null;
  }

  return (
    <View style={styles.panel}>
      <Item label="✕ إغلاق" onPress={() => setOpen(false)} />
      <FlatList
        horizontal
        data={categories}
        keyExtractor={(c) => c}
        style={styles.categories}
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => (
          <Item label={item} active={item === category} onPress={() => setCategory(item)} style={styles.chip} />
        )}
      />
      <FlatList
        key={category}
        data={list}
        keyExtractor={(c) => String(c.id)}
        getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
        initialScrollIndex={index > 0 ? index : undefined}
        initialNumToRender={12}
        windowSize={5}
        onEndReached={() => {
          if (hasMore.channels) void loadMore('channels');
        }}
        renderItem={({ item, index: i }) => (
          <Item
            label={`${live.channels.indexOf(item) + 1}  ${item.name}`}
            active={item.id === live.current?.id}
            first={i === Math.max(0, index)}
            onPress={() => {
              setOpen(false);
              if (item.id !== live.current?.id) live.onSelect(item);
            }}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 330, padding: 8, backgroundColor: '#080B16ee', zIndex: 40 },
  button: { position: 'absolute', right: 16, top: 90, backgroundColor: '#080B16cc', zIndex: 30 },
  categories: { flexGrow: 0, marginBottom: 6 },
  chip: { marginRight: 6 },
  item: { height: ROW - 4, marginBottom: 4, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  active: { backgroundColor: '#35D0E844' },
  focused: { borderColor: '#fff' },
  text: { color: '#fff', fontSize: 14 },
});
