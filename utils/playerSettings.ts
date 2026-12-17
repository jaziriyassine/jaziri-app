
import AsyncStorage from '@react-native-async-storage/async-storage';

const PLAYER_SETTINGS_KEY = 'streambox-player-settings-v1';

export type PlayerEngine = 'expo' | 'vlc';

export type PlayerSettings = {
  autoRestartChannel: boolean;
  autoReplay: boolean;
  preferredEngineChannels: PlayerEngine;
  preferredEngineMovies: PlayerEngine;
};

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  autoRestartChannel: true,
  autoReplay: false,

  // VLC هو المشغل الافتراضي للقنوات المباشرة.
  preferredEngineChannels: 'vlc',

  // VLC هو المشغل الافتراضي للأفلام والمسلسلات.
  preferredEngineMovies: 'vlc',
};

function isPlayerEngine(value: unknown): value is PlayerEngine {
  return value === 'vlc' || value === 'expo';
}

export async function getPlayerSettings(): Promise<PlayerSettings> {
  try {
    const raw = await AsyncStorage.getItem(PLAYER_SETTINGS_KEY);

    if (!raw) {
      return { ...DEFAULT_PLAYER_SETTINGS };
    }

    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;

    return {
      autoRestartChannel:
        typeof parsed.autoRestartChannel === 'boolean'
          ? parsed.autoRestartChannel
          : DEFAULT_PLAYER_SETTINGS.autoRestartChannel,

      autoReplay:
        typeof parsed.autoReplay === 'boolean'
          ? parsed.autoReplay
          : DEFAULT_PLAYER_SETTINGS.autoReplay,

      preferredEngineChannels: isPlayerEngine(
        parsed.preferredEngineChannels
      )
        ? parsed.preferredEngineChannels
        : DEFAULT_PLAYER_SETTINGS.preferredEngineChannels,

      preferredEngineMovies: isPlayerEngine(
        parsed.preferredEngineMovies
      )
        ? parsed.preferredEngineMovies
        : DEFAULT_PLAYER_SETTINGS.preferredEngineMovies,
    };
  } catch {
    return { ...DEFAULT_PLAYER_SETTINGS };
  }
}

async function saveSettings(
  settings: PlayerSettings
): Promise<void> {
  await AsyncStorage.setItem(
    PLAYER_SETTINGS_KEY,
    JSON.stringify(settings)
  );
}

export async function setAutoRestartChannel(
  enabled: boolean
): Promise<void> {
  const current = await getPlayerSettings();

  await saveSettings({
    ...current,
    autoRestartChannel: enabled,
  });
}

export async function setAutoReplay(
  enabled: boolean
): Promise<void> {
  const current = await getPlayerSettings();

  await saveSettings({
    ...current,
    autoReplay: enabled,
  });
}

export async function setPreferredEngine(
  scope: 'channels' | 'movies',
  engine: PlayerEngine
): Promise<void> {
  const current = await getPlayerSettings();

  const key =
    scope === 'channels'
      ? 'preferredEngineChannels'
      : 'preferredEngineMovies';

  await saveSettings({
    ...current,
    [key]: engine,
  });
}
