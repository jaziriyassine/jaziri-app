
import * as FileSystem from 'expo-file-system/legacy';
import type {
  Channel,
  Movie,
  Series,
} from '@/data/catalog';

const CATALOG_CACHE_FILE =
  `${FileSystem.documentDirectory}jaziri-catalog-cache-v3.json`;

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
    try {
      const info = await FileSystem.getInfoAsync(
        CATALOG_CACHE_FILE
      );

      if (!info.exists) return null;

      const raw = await FileSystem.readAsStringAsync(
        CATALOG_CACHE_FILE
      );

      const parsed = JSON.parse(raw) as CatalogSnapshot;

      if (
        !parsed ||
        !Array.isArray(parsed.channels)
      ) {
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  };

export const writeCatalogSnapshot = async (
  snapshot: CatalogSnapshot
): Promise<void> => {
  try {
    await FileSystem.writeAsStringAsync(
      CATALOG_CACHE_FILE,
      JSON.stringify(snapshot)
    );
  } catch {
    // فشل التخزين المحلي لا يوقف التطبيق.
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
    refreshed?: boolean;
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

    // عمر الكاش يُحسب من آخر تحديث كامل، لا من آخر إضافة.
    savedAt: patch.refreshed ? Date.now() : current.savedAt || Date.now(),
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

    try {
      const info = await FileSystem.getInfoAsync(
        CATALOG_CACHE_FILE
      );

      if (info.exists) {
        await FileSystem.deleteAsync(
          CATALOG_CACHE_FILE,
          { idempotent: true }
        );
      }
    } catch {
      // ignore
    }
  };
