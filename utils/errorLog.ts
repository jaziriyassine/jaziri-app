import AsyncStorage from '@react-native-async-storage/async-storage';

const ERROR_LOG_KEY = 'jaziri-internal-error-log-v1';
const MAX_ERROR_ENTRIES = 12;

export type AppErrorEntry = {
  id: string;
  occurredAt: string;
  message: string;
  stack?: string;
  componentStack?: string;
};

export async function recordAppError(
  error: Error,
  componentStack?: string,
): Promise<AppErrorEntry> {
  const entry: AppErrorEntry = {
    id: `JZ-${Date.now().toString(36).toUpperCase()}`,
    occurredAt: new Date().toISOString(),
    message: error?.message || 'Unknown application error',
    stack: error?.stack,
    componentStack,
  };

  try {
    const raw = await AsyncStorage.getItem(ERROR_LOG_KEY);
    const previous = raw ? JSON.parse(raw) : [];
    const entries: AppErrorEntry[] = Array.isArray(previous) ? previous : [];
    await AsyncStorage.setItem(
      ERROR_LOG_KEY,
      JSON.stringify([entry, ...entries].slice(0, MAX_ERROR_ENTRIES)),
    );
  } catch (storageError) {
    // Keep the original exception visible in native logs if local storage fails.
    console.error('[JAZIRI] Could not persist internal error log', storageError);
  }

  console.error(`[JAZIRI] Internal error ${entry.id}`, error, componentStack ?? '');
  return entry;
}

export async function readAppErrorLog(): Promise<AppErrorEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(ERROR_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppErrorEntry[]) : [];
  } catch (error) {
    console.error('[JAZIRI] Could not read internal error log', error);
    return [];
  }
}
