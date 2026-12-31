import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'jaziri-watched-v1';

export async function readWatched(): Promise<string[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export async function markWatched(id: string): Promise<void> {
  const list = await readWatched();
  if (list.includes(id)) return;
  await AsyncStorage.setItem(KEY, JSON.stringify([...list, id].slice(-2000)));
}
