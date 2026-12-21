
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type FavoriteKind = 'channel' | 'movie' | 'series';

export type FavoriteItem = {
  id: string;
  kind: FavoriteKind;
  title: string;
  posterUrl?: string;
  addedAt: string;
};

export type ContinueWatchingKind = 'movie' | 'episode';

export type ContinueWatchingItem = {
  // مفتاح فريد: id الفيلم، أو `${seriesId}:${episodeId}` للحلقات.
  key: string;
  kind: ContinueWatchingKind;
  refId: string;
  title: string;
  posterUrl?: string;
  videoUrl: string;
  positionSeconds: number;
  durationSeconds?: number;
  seriesId?: string;
  seriesTitle?: string;
  episodeId?: string;
  updatedAt: string;
};

export type HistoryKind = 'channel' | 'movie' | 'episode';

export type HistoryItem = {
  id: string;
  kind: HistoryKind;
  refId: string;
  title: string;
  watchedAt: string;
};

type ProgressItem = Omit<ContinueWatchingItem, 'updatedAt'>;

type LibraryContextValue = {
  favorites: FavoriteItem[];
  isFavorite: (kind: FavoriteKind, id: string) => boolean;
  toggleFavorite: (
    item: Omit<FavoriteItem, 'addedAt'>
  ) => Promise<void>;

  continueWatching: ContinueWatchingItem[];
  getContinueWatching: (
    key: string
  ) => ContinueWatchingItem | undefined;

  // force=true يسمح بحفظ آخر تقدم عند الخروج دون انتظار مهلة التخزين.
  reportProgress: (
    item: ProgressItem,
    force?: boolean
  ) => void;

  removeContinueWatching: (key: string) => Promise<void>;

  history: HistoryItem[];
  clearHistory: () => Promise<void>;

  recordChannelWatch: (
    channelId: string,
    title: string
  ) => void;
};

const LibraryContext =
  createContext<LibraryContextValue | null>(null);

const FAVORITES_KEY = 'jaziri-favorites-v1';
const CONTINUE_KEY = 'jaziri-continue-watching-v1';
const HISTORY_KEY = 'jaziri-watch-history-v1';

const HISTORY_LIMIT = 200;
const CONTINUE_LIMIT = 60;

const FINISH_TAIL_SECONDS = 20;
const FINISH_RATIO = 0.92;

const PROGRESS_WRITE_THROTTLE_MS = 8000;
const MIN_TRACKED_SECONDS = 15;

const readJson = async <T,>(
  key: string,
  fallback: T
): Promise<T> => {
  try {
    const raw = await AsyncStorage.getItem(key);

    if (!raw) return fallback;

    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const storageWriteQueues = new Map<string, Promise<void>>();

const writeJson = (
  key: string,
  value: unknown
): Promise<void> => {
  const serialized = JSON.stringify(value);
  const previous = storageWriteQueues.get(key) ?? Promise.resolve();

  const next = previous.then(async () => {
    try {
      await AsyncStorage.setItem(key, serialized);
    } catch {
      // لا نوقف التطبيق بسبب خطأ في التخزين.
    }
  });

  storageWriteQueues.set(key, next);
  return next;
};

export function LibraryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [continueWatching, setContinueWatching] =
    useState<ContinueWatchingItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const lastWriteAtRef = useRef<Record<string, number>>({});
  const loadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const [
        storedFavorites,
        storedContinue,
        storedHistory,
      ] = await Promise.all([
        readJson<FavoriteItem[]>(FAVORITES_KEY, []),
        readJson<ContinueWatchingItem[]>(CONTINUE_KEY, []),
        readJson<HistoryItem[]>(HISTORY_KEY, []),
      ]);

      if (cancelled) return;

      setFavorites(storedFavorites);
      setContinueWatching(storedContinue);
      setHistory(storedHistory);

      loadedRef.current = true;
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist committed state changes outside state updater callbacks.
  // This avoids side effects being repeated by React Strict Mode.
  useEffect(() => {
    if (!loadedRef.current) return;
    void writeJson(FAVORITES_KEY, favorites);
  }, [favorites]);

  useEffect(() => {
    if (!loadedRef.current) return;
    void writeJson(CONTINUE_KEY, continueWatching);
  }, [continueWatching]);

  useEffect(() => {
    if (!loadedRef.current) return;
    void writeJson(HISTORY_KEY, history);
  }, [history]);

  const isFavorite = useCallback(
    (kind: FavoriteKind, id: string) =>
      favorites.some(
        (item) =>
          item.kind === kind &&
          item.id === id
      ),
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (item: Omit<FavoriteItem, 'addedAt'>) => {
      setFavorites((current) => {
        const exists = current.some(
          (entry) =>
            entry.kind === item.kind &&
            entry.id === item.id
        );

        const next = exists
          ? current.filter(
              (entry) =>
                !(
                  entry.kind === item.kind &&
                  entry.id === item.id
                )
            )
          : [
              {
                ...item,
                addedAt: new Date().toISOString(),
              },
              ...current,
            ];

        return next;
      });
    },
    []
  );

  const getContinueWatching = useCallback(
    (key: string) =>
      continueWatching.find(
        (item) => item.key === key
      ),
    [continueWatching]
  );

  const pushHistory = useCallback(
    (
      entry: Omit<HistoryItem, 'id' | 'watchedAt'>
    ) => {
      setHistory((current) => {
        const watchedAt = new Date().toISOString();

        const recentDuplicate =
          current[0]?.refId === entry.refId &&
          current[0]?.kind === entry.kind &&
          Date.now() -
            new Date(current[0].watchedAt).getTime() <
            5 * 60 * 1000;

        const withoutDuplicate = recentDuplicate
          ? current.slice(1)
          : current;

        const next = [
          {
            ...entry,
            id: `${entry.kind}:${entry.refId}:${watchedAt}`,
            watchedAt,
          },
          ...withoutDuplicate,
        ].slice(0, HISTORY_LIMIT);

        return next;
      });
    },
    []
  );

  const removeContinueWatching = useCallback(
    async (key: string) => {
      setContinueWatching((current) => {
        const next = current.filter(
          (item) => item.key !== key
        );

        return next;
      });
    },
    []
  );

  const reportProgress = useCallback(
    (
      item: ProgressItem,
      force = false
    ) => {
      if (!loadedRef.current) return;

      if (
        !Number.isFinite(item.positionSeconds) ||
        item.positionSeconds < MIN_TRACKED_SECONDS
      ) {
        return;
      }

      const now = Date.now();
      const lastWrite =
        lastWriteAtRef.current[item.key] ?? 0;

      // الكتابة الدورية تبقى محدودة، لكن الحفظ النهائي يتجاوز المهلة.
      if (
        !force &&
        now - lastWrite < PROGRESS_WRITE_THROTTLE_MS
      ) {
        return;
      }

      lastWriteAtRef.current[item.key] = now;

      const isFinished = Boolean(
        item.durationSeconds &&
          item.durationSeconds > 0 &&
          (
            item.durationSeconds - item.positionSeconds <=
              FINISH_TAIL_SECONDS ||
            item.positionSeconds / item.durationSeconds >=
              FINISH_RATIO
          )
      );

      setContinueWatching((current) => {
        const withoutCurrent = current.filter(
          (entry) => entry.key !== item.key
        );

        const next = isFinished
          ? withoutCurrent
          : [
              {
                ...item,
                updatedAt: new Date().toISOString(),
              },
              ...withoutCurrent,
            ].slice(0, CONTINUE_LIMIT);


        return next;
      });

      if (isFinished) {
        pushHistory({
          kind: item.kind,
          refId:
            item.kind === 'episode'
              ? item.episodeId ?? item.refId
              : item.refId,
          title: item.title,
        });
      }
    },
    [pushHistory]
  );

  const clearHistory = useCallback(async () => {
    setHistory([]);
  }, []);

  const recordChannelWatch = useCallback(
    (channelId: string, title: string) => {
      pushHistory({
        kind: 'channel',
        refId: channelId,
        title,
      });
    },
    [pushHistory]
  );

  const value = useMemo(
    () => ({
      favorites,
      isFavorite,
      toggleFavorite,

      continueWatching,
      getContinueWatching,
      reportProgress,
      removeContinueWatching,

      history,
      clearHistory,
      recordChannelWatch,
    }),
    [
      favorites,
      isFavorite,
      toggleFavorite,
      continueWatching,
      getContinueWatching,
      reportProgress,
      removeContinueWatching,
      history,
      clearHistory,
      recordChannelWatch,
    ]
  );

  return (
    <LibraryContext.Provider value={value}>
      {children}
    </LibraryContext.Provider>
  );
}

export const useLibrary = (): LibraryContextValue => {
  const value = useContext(LibraryContext);

  if (!value) {
    throw new Error(
      'useLibrary يجب أن يستخدم داخل LibraryProvider.'
    );
  }

  return value;
};

// تسجيل مشاهدة القناة مباشرة في السجل.
export const buildLiveHistoryEntry = (
  channelId: string,
  title: string
): Omit<HistoryItem, 'id' | 'watchedAt'> => ({
  kind: 'channel',
  refId: channelId,
  title,
});
