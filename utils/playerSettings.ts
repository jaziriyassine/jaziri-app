import AsyncStorage from '@react-native-async-storage/async-storage';

const PLAYER_SETTINGS_KEY = 'streambox-player-settings-v1';

export type PlayerEngine = 'expo' | 'vlc';

export type PlayerSettings = {
  autoRestartChannel: boolean;
  // إعادة تشغيل تلقائية بدون حد لأفلام/الحلقات عند وصولها للنهاية (لا تشمل البث المباشر).
  autoReplay: boolean;
  // المشغل الأساسي المفضّل يدويًا من المستخدم، بشكل منفصل للقنوات المباشرة
  // وللأفلام/المسلسلات. الافتراضي دائمًا expo-video (ExoPlayer)؛ لو المستخدم
  // اختار VLC يدويًا، هو من يبدأ به مباشرة (بدل ما ينتظر فشل 4 محاولات).
  // في الحالتين، إذا فشل المشغل المختار بشكل متكرر، التطبيق يبدّل تلقائيًا
  // للمشغل الآخر كخط دفاع — التفضيل اليدوي يحدد نقطة البداية فقط، مش يعطل
  // التبديل التلقائي.
  preferredEngineChannels: PlayerEngine;
  preferredEngineMovies: PlayerEngine;
};

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  // Live channels restart automatically by default.
  autoRestartChannel: true,
  autoReplay: false,
  preferredEngineChannels: 'expo',
  preferredEngineMovies: 'expo',
};

export async function getPlayerSettings(): Promise<PlayerSettings> {
  try {
    const raw = await AsyncStorage.getItem(PLAYER_SETTINGS_KEY);
    if (!raw) return DEFAULT_PLAYER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    return { ...DEFAULT_PLAYER_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_PLAYER_SETTINGS;
  }
}

export async function setAutoRestartChannel(enabled: boolean): Promise<void> {
  const current = await getPlayerSettings();
  await AsyncStorage.setItem(
    PLAYER_SETTINGS_KEY,
    JSON.stringify({ ...current, autoRestartChannel: enabled }),
  );
}

export async function setAutoReplay(enabled: boolean): Promise<void> {
  const current = await getPlayerSettings();
  await AsyncStorage.setItem(
    PLAYER_SETTINGS_KEY,
    JSON.stringify({ ...current, autoReplay: enabled }),
  );
}

export async function setPreferredEngine(scope: 'channels' | 'movies', engine: PlayerEngine): Promise<void> {
  const current = await getPlayerSettings();
  const key = scope === 'channels' ? 'preferredEngineChannels' : 'preferredEngineMovies';
  await AsyncStorage.setItem(
    PLAYER_SETTINGS_KEY,
    JSON.stringify({ ...current, [key]: engine }),
  );
}
