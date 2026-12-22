
import * as FileSystem from 'expo-file-system/legacy';
import type {
  Channel,
  Movie,
  Series,
} from '@/data/catalog';

const CATALOG_CACHE_FILE =
  `${FileSystem.documentDirectory}jaziri-catalog-cache-v3.json`;
const CATALOG_CACHE_TEMP = `${CATALOG_CACHE_FILE}.tmp`;
const CATALOG_CACHE_BACKUP = `${CATALOG_CACHE_FILE}.bak`;

export type CatalogCursors = {
  channels?: string;
  movies?: string;
  series?: string;
};

export type CatalogHasMore = {
  channels: boolean;
  movies: boolean;
  series: boolean;
};

export type CatalogSnapshot = {
  channels: Channel[];
  movies: Movie[];
  series: Series[];
  categoryNames: Record<string, string>;
  cursors: CatalogCursors;
  hasMore: CatalogHasMore;
  savedAt: number;
};

const emptySnapshot = (): CatalogSnapshot => ({
  channels: [],
  movies: [],
  series: [],
  categoryNames: {},
  cursors: {},
  hasMore: {
    channels: true,
    movies: true,
    series: true,
  },
  savedAt: 0,
});

export const readCatalogSnapshot =
  async (): Promise<CatalogSnapshot | null> => {
    // جرّب الملف الأساسي أولاً، ثم النسخة الاحتياطية إذا انقطع الحفظ.
    for (const path of [CATALOG_CACHE_FILE, CATALOG_CACHE_BACKUP]) {
      try {
        const info = await FileSystem.getInfoAsync(path);
        if (!info.exists) continue;

        const raw = await FileSystem.readAsStringAsync(path);
        const parsed = JSON.parse(raw) as CatalogSnapshot;

        if (
          parsed &&
          Array.isArray(parsed.channels) &&
          Array.isArray(parsed.movies) &&
          Array.isArray(parsed.series) &&
          parsed.cursors &&
          parsed.hasMore
        ) {
          return parsed;
        }
      } catch {
        // انتقل إلى النسخة الاحتياطية عند تلف الملف الأساسي.
      }
    }

    return null;
  };

export const writeCatalogSnapshot = async (
  snapshot: CatalogSnapshot
): Promise<void> => {
  try {
    // لا نكتب فوق النسخة الوحيدة مباشرة: اكتب مؤقتاً ثم بدّل الملفات.
    await FileSystem.writeAsStringAsync(
      CATALOG_CACHE_TEMP,
      JSON.stringify(snapshot)
    );

    const activeInfo = await FileSystem.getInfoAsync(CATALOG_CACHE_FILE);
    const backupInfo = await FileSystem.getInfoAsync(CATALOG_CACHE_BACKUP);

    if (activeInfo.exists) {
      if (backupInfo.exists) {
        await FileSystem.deleteAsync(CATALOG_CACHE_BACKUP, { idempotent: true });
      }

      await FileSystem.moveAsync({
        from: CATALOG_CACHE_FILE,
        to: CATALOG_CACHE_BACKUP,
      });
    }

    await FileSystem.moveAsync({
      from: CATALOG_CACHE_TEMP,
      to: CATALOG_CACHE_FILE,
    });

    await FileSystem.deleteAsync(CATALOG_CACHE_BACKUP, { idempotent: true });
  } catch {
    // فشل التخزين المحلي لا يوقف التطبيق؛ تبقى النسخة الاحتياطية قابلة للاسترجاع.
  }
};

let pendingSnapshot: CatalogSnapshot | null = null;
let pendingBase: Promise<CatalogSnapshot> | null = null;

let debounceTimer:
  | ReturnType<typeof setTimeout>
  | null = null;

const SNAPSHOT_WRITE_DEBOUNCE_MS = 1500;

const flushPendingSnapshot = async () => {
  debounceTimer = null;

  if (!pendingSnapshot) return;

  const toWrite = pendingSnapshot;

  pendingSnapshot = null;
  pendingBase = null;

  await writeCatalogSnapshot(toWrite);
};

export const updateCatalogSnapshot = async (
  patch: {
    channels?: Channel[];
    movies?: Movie[];
    series?: Series[];
    categoryNames?: Record<string, string>;
    cursors?: Partial<CatalogCursors>;
    hasMore?: Partial<CatalogHasMore>;
  }
): Promise<void> => {
  if (!pendingBase) {
    pendingBase = readCatalogSnapshot().then(
      (snapshot) => snapshot ?? emptySnapshot()
    );
  }

  const current =
    pendingSnapshot ?? (await pendingBase);

  const next: CatalogSnapshot = {
    channels:
      patch.channels ?? current.channels,

    movies:
      patch.movies ?? current.movies,

    series:
      patch.series ?? current.series,

    categoryNames:
      patch.categoryNames ?? current.categoryNames,

    cursors: {
      ...current.cursors,
      ...patch.cursors,
    },

    hasMore: {
      ...current.hasMore,
      ...patch.hasMore,
    },

    savedAt: Date.now(),
  };

  pendingSnapshot = next;

  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }

  debounceTimer = setTimeout(() => {
    void flushPendingSnapshot();
  }, SNAPSHOT_WRITE_DEBOUNCE_MS);
};

export const flushCatalogSnapshotNow =
  async (): Promise<void> => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }

    await flushPendingSnapshot();
  };

export const clearCatalogSnapshot =
  async (): Promise<void> => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }

    pendingSnapshot = null;
    pendingBase = null;

    for (const path of [
      CATALOG_CACHE_FILE,
      CATALOG_CACHE_TEMP,
      CATALOG_CACHE_BACKUP,
    ]) {
      try {
        await FileSystem.deleteAsync(path, { idempotent: true });
      } catch {
        // ignore
      }
    }
  };
