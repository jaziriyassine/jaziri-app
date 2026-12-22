
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  demoChannels,
  demoMovies,
  demoSeries,
  type Channel,
  type Movie,
  type Series,
} from '@/data/catalog';

import { isFirebaseConfigured } from '@/config/firebase';
import { clearAuthSession } from '@/data/firebaseAuth';

import {
  mapMovie,
  mapSeries,
  readCategoryNames,
  readChannelsByCategory,
  readCode,
  readItem,
  readXtreamConfig,
  signInAnonymously,
} from '@/data/firebase';

import {
  readLazyMediaStats,
  readLazyMediaPage,
  type LazyCategory,
} from '@/data/lazyCatalog';

import { getDeviceIdentifier } from '@/utils/device';

import {
  clearCatalogSnapshot,
  flushCatalogSnapshotNow,
  readCatalogSnapshot,
  updateCatalogSnapshot,
  writeCatalogSnapshot,
} from '@/utils/catalogCache';

type Session = {
  code: string;
  expiryDate?: string;
  activatedAt: string;
};

type ActivationResult = {
  ok: boolean;
  message?: string;
};

type CollectionKey = 'channels' | 'movies' | 'series';

type AppContextValue = {
  session: Session | null;
  booting: boolean;
  activating: boolean;
  firebaseReady: boolean;
  demoMode: boolean;

  activate: (code: string) => Promise<ActivationResult>;
  signOut: () => Promise<void>;

  channels: Channel[];
  categoryNames: Record<string, string>;
  movies: Movie[];
  series: Series[];

  loading: boolean;
  loadingMore: CollectionKey | null;
  hasMore: Record<CollectionKey, boolean>;
  lastError: string | null;

  refreshCatalog: () => Promise<void>;
  loadMore: (collection: CollectionKey) => Promise<'ok' | 'retry' | 'fatal'>;
  loadAll: (collection: CollectionKey) => Promise<void>;

  getMovie: (id: string) => Promise<Movie | undefined>;
  getSeries: (id: string) => Promise<Series | undefined>;
};

const AppContext = createContext<AppContextValue | null>(null);

const SESSION_KEY = 'jaziri-session';

const INITIAL_SERIES_PAGE_SIZE = 24;
const INITIAL_MOVIES_PAGE_SIZE = 24;

const INITIAL_CHANNEL_CATEGORY_PAGE_SIZE = 24;

const CHANNEL_PAGE_SIZE = 40;
const MOVIES_PAGE_SIZE = 48;
const SERIES_PAGE_SIZE = 48;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function withCatalogRetry<T>(
  operation: () => Promise<T>,
  attempts = 2,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) {
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );
      }
    }
  }

  throw lastError;
}

function appendUnique<T extends { id: string }>(
  current: T[],
  incoming: T[],
): T[] {
  const existing = new Set(current.map((item) => item.id));

  return [
    ...current,
    ...incoming.filter((item) => {
      if (existing.has(item.id)) {
        return false;
      }

      existing.add(item.id);
      return true;
    }),
  ];
}

export function AppProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [activating, setActivating] = useState(false);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [series, setSeries] = useState<Series[]>([]);

  const [categoryNames, setCategoryNames] = useState<
    Record<string, string>
  >({});

  const [loading, setLoading] = useState(false);

  const [loadingMore, setLoadingMore] =
    useState<CollectionKey | null>(null);

  const [hasMore, setHasMore] = useState<
    Record<CollectionKey, boolean>
  >({
    channels: true,
    movies: true,
    series: true,
  });

  const [cursors, setCursors] = useState<
    Record<CollectionKey, string | undefined>
  >({
    channels: undefined,
    movies: undefined,
    series: undefined,
  });

  const [lastError, setLastError] = useState<string | null>(
    null,
  );

  const catalogRequestRef = useRef(0);

  const mediaCategoriesRef = useRef<{
    movies: LazyCategory[];
    series: LazyCategory[];
  }>({
    movies: [],
    series: [],
  });

  const loadAllInFlightRef = useRef<
    Record<CollectionKey, boolean>
  >({
    channels: false,
    movies: false,
    series: false,
  });

  const loadingMoreRef = useRef(false);
  const pagingRef = useRef<Record<CollectionKey, boolean>>({ channels: false, movies: false, series: false });

  /**
   * استرجاع الفئات عند الحاجة.
   * يفيد خصوصاً عندما نبدأ من الكاش المحلي.
   */
  const ensureMediaCategories = async (
    collection: 'movies' | 'series',
  ): Promise<LazyCategory[]> => {
    const cached = mediaCategoriesRef.current[collection];

    if (cached.length > 0) {
      return cached;
    }

    const stats = await readLazyMediaStats();

    mediaCategoriesRef.current = {
      movies: stats.movies.categories,
      series: stats.series.categories,
    };

    return mediaCategoriesRef.current[collection];
  };

  /**
   * استعادة الجلسة وتسجيل الدخول المجهول.
   */
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      try {
        const stored = await AsyncStorage.getItem(SESSION_KEY);

        if (stored) {
          try {
            const restoredSession = JSON.parse(
              stored,
            ) as Session;

            if (!cancelled) {
              setSession(restoredSession);
            }
          } catch {
            await AsyncStorage.removeItem(SESSION_KEY);
          }
        }

        if (isFirebaseConfigured()) {
          try {
            await signInAnonymously();
          } catch {
            // سيظهر الخطأ عند محاولة تحميل المحتوى.
          }
        }
      } finally {
        if (!cancelled) {
          setBooting(false);
        }
      }
    };

    void restore();

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * فحص دوري لانتهاء صلاحية الاشتراك.
   */
  useEffect(() => {
    if (!session?.expiryDate) {
      return;
    }

    const checkExpiry = () => {
      const expiry = new Date(
        session.expiryDate!,
      ).getTime();

      if (
        Number.isFinite(expiry) &&
        Date.now() > expiry
      ) {
        void signOut();
      }
    };

    checkExpiry();

    const interval = setInterval(
      checkExpiry,
      2 * 60 * 1000,
    );

    const appStateSubscription =
      AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') {
          checkExpiry();
        }
      });

    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.expiryDate]);

  /**
   * تحديث المكتبة.
   *
   * القنوات:
   * تبقى على نظام التحميل الحالي.
   *
   * الأفلام والمسلسلات:
   * تستخدم الفهرس والتحميل التدريجي.
   * المسلسلات لا تحمل الحلقات في هذه المرحلة.
   */
  const refreshCatalog = async () => {
    const requestId = catalogRequestRef.current + 1;
    catalogRequestRef.current = requestId;

    setLoading(true);
    setLoadingMore(null);
    loadingMoreRef.current = false;
    setLastError(null);

    if (!isFirebaseConfigured()) {
      mediaCategoriesRef.current = {
        movies: [],
        series: [],
      };

      setChannels(demoChannels);
      setMovies(demoMovies);
      setSeries(demoSeries);

      setHasMore({
        channels: false,
        movies: false,
        series: false,
      });

      setCursors({
        channels: undefined,
        movies: undefined,
        series: undefined,
      });

      setLoading(false);
      return;
    }

    const errors: string[] = [];
    const isCurrentRequest = () =>
      requestId === catalogRequestRef.current;

    let nextCategoryNames = categoryNames;
    let nextChannels = channels;
    let nextMovies = movies;
    let nextSeries = series;

    const nextCursors = { ...cursors };
    const nextHasMore = { ...hasMore };

    const reportError = (message: string) => {
      errors.push(message);
      if (isCurrentRequest()) {
        setLastError(errors.join('، '));
      }
    };

    // كل مسار تحميل يعمل مستقلاً؛ لا ننتظر إعدادات Xtream أو أسماء
    // الفئات حتى نعرض أول دفعة من القنوات والأفلام والمسلسلات.
    const channelsTask = (async () => {
      try {
        const page = await withCatalogRetry(() =>
          readChannelsByCategory(
            INITIAL_CHANNEL_CATEGORY_PAGE_SIZE,
            undefined,
            categoryNames,
          ),
        );

        if (!isCurrentRequest()) return;

        nextChannels = page.channels;
        nextCursors.channels = page.nextCategory;
        nextHasMore.channels = page.hasMoreCategories;

        setChannels(nextChannels);
        setCursors((current) => ({
          ...current,
          channels: page.nextCategory,
        }));
        setHasMore((current) => ({
          ...current,
          channels: page.hasMoreCategories,
        }));
      } catch (error) {
        if (!isCurrentRequest()) return;
        reportError(
          error instanceof Error
            ? `القنوات: ${error.message}`
            : 'تعذر تحميل القنوات.',
        );
      }
    })();

    const categoriesTask = (async () => {
      try {
        const names = await readCategoryNames();
        if (!isCurrentRequest()) return;

        nextCategoryNames = names;
        setCategoryNames(names);
      } catch {
        if (isCurrentRequest()) {
          reportError('تعذر تحميل أسماء الفئات.');
        }
      }
    })();

    // هذا الطلب يحدّث إعداد Xtream داخل data/firebase.ts ويُستخدم
    // لاحقاً عند فتح تفاصيل الحلقات. لا نوقف القوائم بانتظاره.
    const xtreamTask = (async () => {
      try {
        await readXtreamConfig();
      } catch {
        if (isCurrentRequest()) {
          reportError('تعذر تحميل إعدادات Xtream.');
        }
      }
    })();

    const mediaTask = (async () => {
      try {
        const stats = await withCatalogRetry(() =>
          readLazyMediaStats(),
        );
        if (!isCurrentRequest()) return;

        mediaCategoriesRef.current = {
          movies: stats.movies.categories,
          series: stats.series.categories,
        };

        const moviesTask = (async () => {
          try {
            const page = await withCatalogRetry(() =>
              readLazyMediaPage(
                'movies',
                stats.movies.categories,
                INITIAL_MOVIES_PAGE_SIZE,
              ),
            );

            if (!isCurrentRequest()) return;

            nextMovies = page.items.map((item) =>
              mapMovie(item as Record<string, unknown> & {
                id: string;
              }),
            );
            nextCursors.movies = page.nextCursor;
            nextHasMore.movies = page.hasMore;

            setMovies(nextMovies);
            setCursors((current) => ({
              ...current,
              movies: page.nextCursor,
            }));
            setHasMore((current) => ({
              ...current,
              movies: page.hasMore,
            }));
          } catch (error) {
            if (!isCurrentRequest()) return;
            reportError(
              error instanceof Error
                ? `الأفلام: ${error.message}`
                : 'تعذر تحميل الأفلام.',
            );
          }
        })();

        const seriesTask = (async () => {
          try {
            const page = await withCatalogRetry(() =>
              readLazyMediaPage(
                'series',
                stats.series.categories,
                INITIAL_SERIES_PAGE_SIZE,
              ),
            );

            if (!isCurrentRequest()) return;

            nextSeries = page.items.map((item) =>
              mapSeries(
                item as Record<string, unknown> & {
                  id: string;
                },
                undefined,
                false,
              ),
            );
            nextCursors.series = page.nextCursor;
            nextHasMore.series = page.hasMore;

            setSeries(nextSeries);
            setCursors((current) => ({
              ...current,
              series: page.nextCursor,
            }));
            setHasMore((current) => ({
              ...current,
              series: page.hasMore,
            }));
          } catch (error) {
            if (!isCurrentRequest()) return;
            reportError(
              error instanceof Error
                ? `المسلسلات: ${error.message}`
                : 'تعذر تحميل المسلسلات.',
            );
          }
        })();

        await Promise.all([moviesTask, seriesTask]);
      } catch (error) {
        if (!isCurrentRequest()) return;
        reportError(
          error instanceof Error
            ? `فهرس المكتبة: ${error.message}`
            : 'تعذر تحميل فهرس الأفلام والمسلسلات.',
        );
      }
    })();

    try {
      // ننتظر البيانات الأساسية فقط. أسماء الفئات وإعداد Xtream
      // تكمل في الخلفية بعد ظهور العناصر الأولى.
      await Promise.all([channelsTask, mediaTask]);

      if (!isCurrentRequest()) return;

      setLoading(false);

      await Promise.allSettled([
        categoriesTask,
        xtreamTask,
      ]);

      if (!isCurrentRequest()) return;

      setLastError(
        errors.length > 0 ? errors.join('، ') : null,
      );

      await writeCatalogSnapshot({
        channels: nextChannels,
        movies: nextMovies,
        series: nextSeries,
        categoryNames: nextCategoryNames,
        cursors: nextCursors,
        hasMore: nextHasMore,
        savedAt: Date.now(),
      });
    } finally {
      if (isCurrentRequest()) {
        setLoading(false);
      }
    }
  };

  /**
   * تحميل صفحة إضافية.
   */
  const loadMore = async (
    collection: CollectionKey,
  ): Promise<'ok' | 'retry' | 'fatal'> => {
    if (
      !isFirebaseConfigured() ||
      loading ||
      pagingRef.current[collection] ||
      loadAllInFlightRef.current[collection] ||
      !hasMore[collection]
    ) {
      return 'ok';
    }

    pagingRef.current[collection] = true;
    loadingMoreRef.current = true;
    setLoadingMore(collection);
    setLastError(null);

    try {
      if (collection === 'channels') {
        const page = await withCatalogRetry(() =>
          readChannelsByCategory(
            CHANNEL_PAGE_SIZE,
            cursors.channels,
            categoryNames,
          ),
        );

        const nextChannels = appendUnique(
          channels,
          page.channels,
        );

        const nextCursor =
          page.nextCategory ?? cursors.channels;

        setChannels(nextChannels);

        setCursors((current) => ({
          ...current,
          channels: nextCursor,
        }));

        setHasMore((current) => ({
          ...current,
          channels: page.hasMoreCategories,
        }));

        void updateCatalogSnapshot({
          channels: nextChannels,
          cursors: {
            channels: nextCursor,
          },
          hasMore: {
            channels: page.hasMoreCategories,
          },
        });

        return 'ok';
      }

      const categories = await ensureMediaCategories(
        collection,
      );

      const page = await withCatalogRetry(() =>
        readLazyMediaPage(
          collection,
          categories,
          collection === 'movies'
            ? MOVIES_PAGE_SIZE
            : SERIES_PAGE_SIZE,
          cursors[collection],
        ),
      );

      const nextCursor =
        page.nextCursor ?? cursors[collection];

      if (collection === 'movies') {
        const freshMovies = page.items.map((item) =>
          mapMovie(item as Record<string, unknown> & {
            id: string;
          }),
        );

        const nextMovies = appendUnique(
          movies,
          freshMovies,
        );

        setMovies((previous) => appendUnique(previous, freshMovies));

        void updateCatalogSnapshot({
          movies: nextMovies,
          cursors: {
            movies: nextCursor,
          },
          hasMore: {
            movies: page.hasMore,
          },
        });
      }

      if (collection === 'series') {
        const freshSeries = page.items.map((item) =>
          mapSeries(
            item as Record<string, unknown> & {
              id: string;
            },
            undefined,
            false,
          ),
        );

        const nextSeries = appendUnique(
          series,
          freshSeries,
        );

        setSeries((previous) => appendUnique(previous, freshSeries));

        void updateCatalogSnapshot({
          series: nextSeries,
          cursors: {
            series: nextCursor,
          },
          hasMore: {
            series: page.hasMore,
          },
        });
      }

      setCursors((current) => ({
        ...current,
        [collection]: nextCursor,
      }));

      setHasMore((current) => ({
        ...current,
        [collection]: page.hasMore,
      }));
      return 'ok';
    } catch (error) {
      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحميل المزيد من المحتوى.',
      );
      return /permission|denied|401|403|صلاحي/i.test(String(error)) ? 'fatal' : 'retry';
    } finally {
      pagingRef.current[collection] = false;
      loadingMoreRef.current = Object.values(pagingRef.current).some(Boolean);
      setLoadingMore((current) => (current === collection ? null : current));
    }
  };

  /**
   * تحميل المكتبة كاملة عند الضغط على عرض الكل.
   *
   * يتم التحميل على دفعات لتجنب تنزيل
   * آلاف العناصر دفعة واحدة.
   */
  const loadAll = async (
    collection: CollectionKey,
  ) => {
    if (
      !isFirebaseConfigured() ||
      loadAllInFlightRef.current[collection] ||
      !hasMore[collection]
    ) {
      return;
    }

    loadAllInFlightRef.current[collection] = true;
    loadingMoreRef.current = true;

    setLoadingMore(collection);
    setLastError(null);

    try {
      if (collection === 'channels') {
        let cursor = cursors.channels;
        let more = hasMore.channels;
        let accumulated = channels;

        while (more) {
          const page = await readChannelsByCategory(
            24,
            cursor,
            categoryNames,
          );

          accumulated = appendUnique(
            accumulated,
            page.channels,
          );

          setChannels(accumulated);

          cursor = page.nextCategory ?? cursor;
          more = page.hasMoreCategories;

          if (
            page.channels.length === 0 &&
            !more
          ) {
            break;
          }
        }

        setCursors((current) => ({
          ...current,
          channels: cursor,
        }));

        setHasMore((current) => ({
          ...current,
          channels: false,
        }));

        void updateCatalogSnapshot({
          channels: accumulated,
          cursors: {
            channels: cursor,
          },
          hasMore: {
            channels: false,
          },
        });

        return;
      }

      const categories = await ensureMediaCategories(
        collection,
      );

      let cursor = cursors[collection];
      let more: boolean = hasMore[collection];

      let accumulatedMovies = movies;
      let accumulatedSeries = series;

      const pageSize =
        collection === 'movies'
          ? MOVIES_PAGE_SIZE
          : SERIES_PAGE_SIZE;

      while (more) {
        const page = await readLazyMediaPage(
          collection,
          categories,
          pageSize,
          cursor,
        );

        if (collection === 'movies') {
          const mapped = page.items.map((item) =>
            mapMovie(item as Record<string, unknown> & {
              id: string;
            }),
          );

          accumulatedMovies = appendUnique(
            accumulatedMovies,
            mapped,
          );

          setMovies(accumulatedMovies);
        }

        if (collection === 'series') {
          const mapped = page.items.map((item) =>
            mapSeries(
              item as Record<string, unknown> & {
                id: string;
              },
              undefined,
              false,
            ),
          );

          accumulatedSeries = appendUnique(
            accumulatedSeries,
            mapped,
          );

          setSeries(accumulatedSeries);
        }

        cursor = page.nextCursor ?? cursor;
        more = page.hasMore;

        if (
          page.items.length === 0 &&
          !page.hasMore
        ) {
          break;
        }

        if (
          page.items.length === 0 &&
          page.hasMore &&
          !page.nextCursor
        ) {
          throw new Error(
            'تعذر متابعة تحميل المكتبة: لم يتم إرجاع مؤشر الصفحة.',
          );
        }
      }

      setCursors((current) => ({
        ...current,
        [collection]: cursor,
      }));

      setHasMore((current) => ({
        ...current,
        [collection]: false,
      }));

      if (collection === 'movies') {
        void updateCatalogSnapshot({
          movies: accumulatedMovies,
          cursors: {
            movies: cursor,
          },
          hasMore: {
            movies: false,
          },
        });
      }

      if (collection === 'series') {
        void updateCatalogSnapshot({
          series: accumulatedSeries,
          cursors: {
            series: cursor,
          },
          hasMore: {
            series: false,
          },
        });
      }
    } catch (error) {
      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحميل المكتبة كاملة.',
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(null);

      loadAllInFlightRef.current[collection] = false;
    }
  };

  /**
   * عرض الكاش أولاً، ثم تحديثه عند الحاجة.
   */
  useEffect(() => {
    if (!session) {
      return;
    }

    let cancelled = false;

    const bootstrapCatalog = async () => {
      if (isFirebaseConfigured()) {
        const snapshot = await readCatalogSnapshot();

        if (cancelled) {
          return;
        }

        if (snapshot) {
          setCategoryNames(snapshot.categoryNames);
          setChannels(snapshot.channels);
          setMovies(snapshot.movies);
          setSeries(snapshot.series);

          setCursors({
            channels: snapshot.cursors.channels,
            movies: snapshot.cursors.movies,
            series: snapshot.cursors.series,
          });

          setHasMore(snapshot.hasMore);
          setLoading(false);

          // Show the local snapshot immediately, then refresh it in the
          // background on every app launch so automatic loading never
          // depends on the cache age.
          void refreshCatalog();

          return;
        }
      }

      await refreshCatalog();
    };

    void bootstrapCatalog();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  /**
   * حفظ الكاش عند انتقال التطبيق إلى الخلفية.
   */
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState) => {
        if (
          nextState === 'background' ||
          nextState === 'inactive'
        ) {
          void flushCatalogSnapshotNow();
        }
      },
    );

    return () => subscription.remove();
  }, []);

  /**
   * تفعيل التطبيق.
   */
  const activate = async (
    rawCode: string,
  ): Promise<ActivationResult> => {
    const code = rawCode.trim();

    if (!code) {
      return {
        ok: false,
        message: 'أدخل كود التفعيل أولًا.',
      };
    }

    setActivating(true);

    try {
      const deviceId = await getDeviceIdentifier();

      // وضع المعاينة.
      if (!isFirebaseConfigured()) {
        if (code.toUpperCase() !== 'DEMO-2026') {
          return {
            ok: false,
            message:
              'وضع المعاينة يقبل الكود DEMO-2026 فقط.',
          };
        }

        const demoSession = {
          code,
          activatedAt: new Date().toISOString(),
        };

        await AsyncStorage.setItem(
          SESSION_KEY,
          JSON.stringify(demoSession),
        );

        setSession(demoSession);

        return {
          ok: true,
        };
      }

      await signInAnonymously();

      const record = await readCode(code);

      if (!record) {
        return {
          ok: false,
          message: 'الكود غير صحيح.',
        };
      }

      const hasLegacyDuration =
        typeof record.activation_date === 'number' &&
        Number.isFinite(record.activation_date) &&
        typeof record.duration_days === 'number' &&
        Number.isFinite(record.duration_days) &&
        record.duration_days > 0;

      const isValidActivation =
        record.active === true ||
        record.activated === true ||
        hasLegacyDuration;

      if (!isValidActivation) {
        return {
          ok: false,
          message: 'الكود غير صحيح أو معطّل.',
        };
      }

      const now = Date.now();

      let expirationTime: number | undefined;

      if (typeof record.expiry_date === 'string') {
        const parsedExpiry = Date.parse(
          record.expiry_date,
        );

        if (!Number.isFinite(parsedExpiry)) {
          return {
            ok: false,
            message:
              'تاريخ انتهاء الكود غير صالح في Firebase.',
          };
        }

        expirationTime = parsedExpiry;
      } else if (hasLegacyDuration) {
        expirationTime =
          record.activation_date! +
          record.duration_days! * MS_PER_DAY;
      }

      if (
        expirationTime !== undefined &&
        now > expirationTime
      ) {
        return {
          ok: false,
          message: 'انتهت صلاحية هذا الكود.',
        };
      }

      if (
        typeof record.device_id === 'string' &&
        record.device_id.length > 0 &&
        record.device_id !== deviceId
      ) {
        return {
          ok: false,
          message:
            'عفواً، هذا الكود مخصص لجهاز آخر.',
        };
      }

      const nextSession: Session = {
        code,
        ...(expirationTime !== undefined
          ? {
              expiryDate: new Date(
                expirationTime,
              ).toISOString(),
            }
          : {}),
        activatedAt: new Date(now).toISOString(),
      };

      await AsyncStorage.setItem(
        SESSION_KEY,
        JSON.stringify(nextSession),
      );

      setSession(nextSession);

      const daysLeft =
        expirationTime === undefined
          ? null
          : Math.max(
              0,
              Math.ceil(
                (expirationTime - now) / MS_PER_DAY,
              ),
            );

      return {
        ok: true,
        message:
          daysLeft !== null
            ? `تم الدخول بنجاح، الأيام المتبقية على اشتراكك: ${daysLeft}.`
            : 'تم التحقق من الكود والدخول بنجاح.',
      };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error &&
          error.name === 'AbortError'
            ? 'انتهت مهلة الاتصال بـ Firebase. تحقق من الإنترنت وحاول مجددًا.'
            : error instanceof Error
              ? error.message
              : 'تعذر الاتصال بـ Firebase.',
      };
    } finally {
      setActivating(false);
    }
  };

  /**
   * تسجيل الخروج ومسح بيانات الجلسة والكاش.
   */
  const signOut = async () => {
    catalogRequestRef.current += 1;

    await AsyncStorage.removeItem(SESSION_KEY);
    await clearAuthSession();

    setSession(null);
    setLoading(false);
    setLoadingMore(null);

    loadingMoreRef.current = false;

    setChannels([]);
    setMovies([]);
    setSeries([]);
    setCategoryNames({});

    mediaCategoriesRef.current = {
      movies: [],
      series: [],
    };

    setCursors({
      channels: undefined,
      movies: undefined,
      series: undefined,
    });

    setHasMore({
      channels: true,
      movies: true,
      series: true,
    });

    setLastError(null);

    void clearCatalogSnapshot();
  };

  /**
   * جلب تفاصيل فيلم واحد عند فتحه.
   */
  const getMovie = async (
    id: string,
  ): Promise<Movie | undefined> => {
    const local = movies.find(
      (movie) => movie.id === id,
    );

    if (local) {
      return local;
    }

    if (!isFirebaseConfigured()) {
      return demoMovies.find(
        (movie) => movie.id === id,
      );
    }

    const payload = await readItem<
      Record<string, unknown>
    >(`movies/${id}`);

    return payload
      ? mapMovie({
          id,
          ...payload,
        })
      : undefined;
  };

  /**
   * جلب تفاصيل مسلسل واحد عند فتحه.
   *
   * هنا فقط يتم تحميل المواسم والحلقات.
   */
  const getSeries = async (
    id: string,
  ): Promise<Series | undefined> => {
    const local = series.find(
      (item) => item.id === id,
    );

    if (local?.hasFullDetails) {
      return local;
    }

    if (!isFirebaseConfigured()) {
      return (
        local ??
        demoSeries.find((item) => item.id === id)
      );
    }

    const payload = await readItem<
      Record<string, unknown>
    >(`series_full_details/${id}`);

    if (!payload) {
      return local;
    }

    return mapSeries(
      {
        id,
        ...payload,
      },
      undefined,
      true,
    );
  };

  const value = useMemo(
    () => ({
      session,
      booting,
      activating,

      firebaseReady: isFirebaseConfigured(),
      demoMode: !isFirebaseConfigured(),

      activate,
      signOut,

      channels,
      categoryNames,
      movies,
      series,

      loading,
      loadingMore,
      hasMore,
      lastError,

      refreshCatalog,
      loadMore,
      loadAll,

      getMovie,
      getSeries,
    }),
    [
      session,
      booting,
      activating,
      channels,
      categoryNames,
      movies,
      series,
      loading,
      loadingMore,
      hasMore,
      lastError,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = (): AppContextValue => {
  const value = useContext(AppContext);

  if (!value) {
    throw new Error(
      'useApp يجب أن يستخدم داخل AppProvider.',
    );
  }

  return value;
};
