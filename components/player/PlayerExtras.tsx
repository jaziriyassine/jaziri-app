import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Channel } from '@/data/catalog';
import { fetchShortEpg, formatEpgTimeRange, type EpgProgram } from '@/utils/epg';
import { InputManager } from '@/utils/tv/InputManager';

export type Track = { id: number; name: string };
export type LiveInfo = {
  channels: Channel[];
  current: Channel | null;
  onSelect: (channel: Channel) => void;
  pendingDigits?: string | number | null;
};
type Props = {
  live?: LiveInfo;
  controlsVisible: boolean;
  audioTracks: Track[];
  textTracks: Track[];
  audio?: number;
  subtitle?: number;
  aspect: string | null;
  playbackRate: number;
  onAudio: (id: number) => void;
  onSubtitle: (id: number) => void;
  onAspect: (value: string | null) => void;
  onPlaybackRate: (value: number) => void;
};

const ROW = 52;
const ASPECTS: [string | null, string][] = [[null, 'تلقائي'], ['16:9', '16:9'], ['4:3', '4:3'], ['21:9', '21:9'], ['1:1', '1:1']];
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

// بيانات Xtream موجودة داخل رابط القناة نفسه
async function loadEpg(url: string): Promise<EpgProgram[]> {
  const m = url.match(/^(https?:\/\/.+?)\/live\/([^/]+)\/([^/]+)\/(\d+)\.\w+/);
  if (!m) return [];
  return fetchShortEpg(
    { server_url: m[1], username: decodeURIComponent(m[2]), password: decodeURIComponent(m[3]) },
    m[4],
    2
  );
}

function Item({ label, active, first, onPress }: { label: string; active?: boolean; first?: boolean; onPress: () => void }) {
  return (
    <Pressable
      focusable
      hasTVPreferredFocus={first}
      onPress={onPress}
      style={({ focused }: any) => [styles.item, active && styles.active, focused && styles.focused]}
    >
      <Text numberOfLines={1} style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export function PlayerExtras(props: Props) {
  const { live, controlsVisible } = props;
  const current = live?.current;
  const [panel, setPanel] = useState<'list' | 'options' | null>(null);
  const [banner, setBanner] = useState(false);
  const [epg, setEpg] = useState<EpgProgram[]>([]);
  const index = live && current ? live.channels.findIndex((c) => c.id === current.id) : -1;

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    setEpg([]);
    setBanner(true);
    const hide = setTimeout(() => setBanner(false), 5000);
    // تأخير بسيط حتى لا نطلب الدليل أثناء التنقل السريع
    const load = setTimeout(() => {
      void loadEpg(current.streamUrl).then((list) => !cancelled && setEpg(list)).catch(() => undefined);
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(hide);
      clearTimeout(load);
    };
  }, [current?.id]);

  // زر الرجوع يغلق القائمة أولاً
  useEffect(() => {
    if (!panel) return;
    return InputManager.pushBackHandler(() => {
      setPanel(null);
      return true;
    });
  }, [panel]);

  return (
    <>
      {live?.pendingDigits ? <Text style={styles.digits}>{live.pendingDigits}</Text> : null}

      {current && !panel && (banner || controlsVisible) ? (
        <View pointerEvents="none" style={styles.banner}>
          <Text style={styles.title}>{index + 1}  {current.name}</Text>
          {epg.slice(0, 2).map((p, i) => (
            <Text key={p.id} numberOfLines={1} style={styles.text}>
              {i === 0 ? 'الآن' : 'التالي'}: {p.title} ({formatEpgTimeRange(p)})
            </Text>
          ))}
        </View>
      ) : null}

      {controlsVisible && !panel ? (
        <View style={styles.buttons}>
          {live ? <Item label="☰ القنوات" onPress={() => setPanel('list')} /> : null}
          <Item label="⚙ الصوت والصورة" onPress={() => setPanel('options')} />
        </View>
      ) : null}

      {panel === 'list' && live ? (
        <View style={styles.panel}>
          <Item label="✕ إغلاق" onPress={() => setPanel(null)} />
          <FlatList
            data={live.channels}
            keyExtractor={(c) => String(c.id)}
            getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
            initialScrollIndex={Math.max(0, index)}
            initialNumToRender={12}
            windowSize={5}
            renderItem={({ item, index: i }) => (
              <Item
                label={`${i + 1}  ${item.name}`}
                active={i === index}
                first={i === index}
                onPress={() => {
                  setPanel(null);
                  live.onSelect(item);
                }}
              />
            )}
          />
        </View>
      ) : null}

      {panel === 'options' ? (
        <ScrollView style={styles.panel}>
          <Item first label="✕ إغلاق" onPress={() => setPanel(null)} />
          <Text style={styles.title}>أبعاد الصورة</Text>
          {ASPECTS.map(([value, label]) => (
            <Item key={label} label={label} active={props.aspect === value} onPress={() => props.onAspect(value)} />
          ))}
          <Text style={styles.title}>سرعة التشغيل</Text>
          {PLAYBACK_RATES.map((rate) => (
            <Item key={rate} label={`${rate}x`} active={props.playbackRate === rate} onPress={() => props.onPlaybackRate(rate)} />
          ))}
          <Text style={styles.title}>الصوت</Text>
          {props.audioTracks.length === 0 ? <Text style={styles.text}>لا توجد معلومات عن مسارات الصوت</Text> : null}
          {props.audioTracks.map((t) => (
            <Item key={t.id} label={t.name} active={props.audio === t.id} onPress={() => props.onAudio(t.id)} />
          ))}
          <Text style={styles.title}>الترجمة</Text>
          {props.textTracks.length === 0 ? <Text style={styles.text}>لا توجد ترجمة</Text> : null}
          {props.textTracks.map((t) => (
            <Item key={t.id} label={t.name} active={props.subtitle === t.id} onPress={() => props.onSubtitle(t.id)} />
          ))}
        </ScrollView>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 320, maxWidth: '90%', padding: 8, backgroundColor: '#080B16ee', zIndex: 30 },
  item: { height: ROW - 4, marginBottom: 4, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  active: { backgroundColor: '#ffffff22' },
  focused: { borderColor: '#fff' },
  text: { color: '#fff', fontSize: 14 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', marginVertical: 6 },
  banner: { position: 'absolute', left: 24, bottom: 110, maxWidth: '60%', padding: 12, borderRadius: 10, backgroundColor: '#080B16cc', zIndex: 20 },
  buttons: { position: 'absolute', right: 16, top: 90, width: 180, backgroundColor: '#080B16cc', borderRadius: 10, zIndex: 20 },
  digits: { position: 'absolute', top: 24, left: 24, color: '#fff', fontSize: 40, fontWeight: '700', zIndex: 40 },
});
