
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

import {
  claimDevice,
  mapMovie,
  mapSeries,
  readCategoryNames,
  readChannelsByCategory,
  readCode,
  readItem,
  readXtreamConfig,
  getXtreamConfig,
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
} from '@/utils/catalogCache';
import { playback } from '@/utils/playbackState';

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
  loadMore: (collection: CollectionKey) => Promise<void>;
  loadAll: (collection: CollectionKey) => Promise<void>;

  getMovie: (id: string) => Promise<Movie | undefined>;
  getSeries: (id: string) => Promise<Series | undefined>;
};

const AppContext = createContext<AppContextValue | null>(null);

const SESSION_KEY = 'jaziri-session';

const INITIAL_SERIES_PAGE_SIZE = 40;
const INITIAL_MOVIES_PAGE_SIZE = 60;

const INITIAL_CHANNEL_CATEGORY_PAGE_SIZE = 18;

const CHANNEL_PAGE_SIZE = 60;
const MOVIES_PAGE_SIZE = 100;
const SERIES_PAGE_SIZE = 100;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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
  const sessionAliveRef = useRef(false);
  const autoFailuresRef = useRef({ channels: 0, movies: 0, series: 0 });

  // مزامنة الأفلام والمسلسلات الصامتة.
  const moviesRef = useRef(movies);
  const seriesRef = useRef(series);
  const cursorsRef = useRef(cursors);
  moviesRef.current = movies;
  seriesRef.current = series;
  cursorsRef.current = cursors;
  // رقم الجيل الذي تعمل فيه المزامنة الحالية (null = لا توجد).
  const mediaSyncRef = useRef<{ movies: number | null; series: number | null }>({
    movies: null,
    series: null,
  });
  // نسخة جديدة تُبنى في الخفاء أثناء تحديث مكتبة معروضة مسبقاً.
  const rebuildRef = useRef<{ movies: Movie[] | null; series: Series[] | null }>({
    movies: null,
    series: null,
  });
  const [syncTick, setSyncTick] = useState(0);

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
   * إعادة التحقق من الكود عند كل فتح: يربط الجلسات القديمة بالجهاز
   * ويُخرج الكود المعطّل أو المنتهي أو المربوط بجهاز آخر.
   */
  useEffect(() => {
    const code = session?.code;
    if (!code || !isFirebaseConfigured()) return;
    void (async () => {
      try {
        await signInAnonymously();
        const record = await readCode(code);
        // null يعني أن المدير حذف الكود؛ أخطاء الشبكة ترمي استثناء ولا تصل هنا.
        if (!record) {
          await signOut();
          return;
        }
        const disabled = record.active === false && record.activated !== true;
        const parsedExpiry = typeof record.expiry_date === 'string' ? Date.parse(record.expiry_date) : undefined;
        const invalidExpiry = parsedExpiry !== undefined && !Number.isFinite(parsedExpiry);
        const expired = parsedExpiry !== undefined && Number.isFinite(parsedExpiry) && parsedExpiry < Date.now();
        if (disabled || invalidExpiry || expired || !(await claimDevice(code, await getDeviceIdentifier()))) {
          await signOut();
        }
      } catch {
        // خطأ شبكة: نُبقي الجلسة.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.code]);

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
    autoFailuresRef.current = { channels: 0, movies: 0, series: 0 };

    try {
      const channelRequest = readChannelsByCategory(
        INITIAL_CHANNEL_CATEGORY_PAGE_SIZE,
        undefined,
        categoryNames,
      );

      // نعرض القنوات فور وصولها دون انتظار الأفلام والمسلسلات.
      channelRequest.then(
        (page) => {
          if (requestId === catalogRequestRef.current) {
            setChannels(page.channels);
          }
        },
        () => {},
      );

      // Start independent requests together so channel loading does
      // not wait for every category name and media index.
      const [
        categoryResult,
        xtreamResult,
        statsResult,
        channelResult,
      ] = await Promise.allSettled([
        readCategoryNames(),
        readXtreamConfig(),
        readLazyMediaStats(),
        channelRequest,
      ]);

      if (requestId !== catalogRequestRef.current) {
        return;
      }

      const nextCategoryNames =
        categoryResult.status === 'fulfilled'
          ? categoryResult.value
          : categoryNames;

      if (categoryResult.status === 'rejected') {
        errors.push('تعذر تحميل أسماء الفئات');
      }

      const xtreamConfig =
        xtreamResult.status === 'fulfilled'
          ? xtreamResult.value
          : null;

      if (xtreamResult.status === 'rejected') {
        errors.push('تعذر تحميل إعدادات Xtream');
      }

      if (statsResult.status === 'fulfilled') {
        mediaCategoriesRef.current = {
          movies: statsResult.value.movies.categories,
          series: statsResult.value.series.categories,
        };
      } else {
        errors.push('تعذر تحميل فهرس الأفلام والمسلسلات');
      }

      const [
        movieResult,
        seriesResult,
      ] = await Promise.allSettled([
        statsResult.status === 'fulfilled'
          ? readLazyMediaPage(
              'movies',
              statsResult.value.movies.categories,
              INITIAL_MOVIES_PAGE_SIZE,
            )
          : Promise.reject(
              new Error('فهرس الأفلام غير متاح'),
            ),

        statsResult.status === 'fulfilled'
          ? readLazyMediaPage(
              'series',
              statsResult.value.series.categories,
              INITIAL_SERIES_PAGE_SIZE,
            )
          : Promise.reject(
              new Error('فهرس المسلسلات غير متاح'),
            ),
      ]);

      if (requestId !== catalogRequestRef.current) {
        return;
      }

      const nextCursors = {
        channels: undefined as string | undefined,
        movies: undefined as string | undefined,
        series: undefined as string | undefined,
      };

      const nextHasMore = {
        channels: false,
        movies: false,
        series: false,
      };

      let nextChannels = channels;
      let nextMovies = movies;
      let nextSeries = series;

      if (categoryResult.status === 'fulfilled') {
        setCategoryNames(nextCategoryNames);
      }

      if (channelResult.status === 'fulfilled') {
        const page = channelResult.value;

        nextChannels = page.channels;
        nextCursors.channels = page.nextCategory;
        nextHasMore.channels = page.hasMoreCategories;

        setChannels(nextChannels);
      } else {
        errors.push('تعذر تحميل القنوات');
      }

      if (movieResult.status === 'fulfilled') {
        const page = movieResult.value;

        nextMovies = page.items.map((item) =>
          mapMovie(item as Record<string, unknown> & {
            id: string;
          }),
        );

        nextCursors.movies = page.nextCursor;
        nextHasMore.movies = page.hasMore;

        // لا نقلّص القائمة المعروضة: نحدّثها ونبني الجديدة في الخلفية.
        const shown = moviesRef.current;
        rebuildRef.current.movies = null;
        if (nextHasMore.movies && shown.length > nextMovies.length) {
          rebuildRef.current.movies = nextMovies;
          nextMovies = appendUnique(nextMovies, shown);
        }

        setMovies(nextMovies);
      } else {
        errors.push('تعذر تحميل الأفلام');
      }

      if (seriesResult.status === 'fulfilled') {
        const page = seriesResult.value;

        nextSeries = page.items.map((item) =>
          mapSeries(
            item as Record<string, unknown> & {
              id: string;
            },
            xtreamConfig ?? undefined,
            false,
          ),
        );

        nextCursors.series = page.nextCursor;
        nextHasMore.series = page.hasMore;

        const shown = seriesRef.current;
        rebuildRef.current.series = null;
        if (nextHasMore.series && shown.length > nextSeries.length) {
          rebuildRef.current.series = nextSeries;
          nextSeries = appendUnique(nextSeries, shown);
        }

        setSeries(nextSeries);
      } else {
        errors.push('تعذر تحميل المسلسلات');
      }

      const loaded = {
        channels: channelResult.status === 'fulfilled',
        movies: movieResult.status === 'fulfilled',
        series: seriesResult.status === 'fulfilled',
      };
      const keys = (['channels', 'movies', 'series'] as const)
        .filter((key) => loaded[key]);
      const cursorPatch = Object.fromEntries(
        keys.map((key) => [key, nextCursors[key]]),
      );
      const hasMorePatch = Object.fromEntries(
        keys.map((key) => [key, nextHasMore[key]]),
      );

      setCursors((previous) => ({ ...previous, ...cursorPatch }));
      setHasMore((previous) => ({ ...previous, ...hasMorePatch }));

      setLastError(
        errors.length > 0 ? errors.join('، ') : null,
      );

      // نحفظ فقط ما نجح تحميله، فيبقى الكاش السابق سليماً.
      if (keys.length > 0) {
        void updateCatalogSnapshot({
          refreshed: true,
          channels: loaded.channels ? nextChannels : undefined,
          movies: loaded.movies ? nextMovies : undefined,
          series: loaded.series ? nextSeries : undefined,
          categoryNames:
            categoryResult.status === 'fulfilled'
              ? nextCategoryNames
              : undefined,
          cursors: cursorPatch,
          hasMore: hasMorePatch,
        });
      }
    } catch (error) {
      if (requestId !== catalogRequestRef.current) {
        return;
      }

      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحديث المحتوى من Firebase.',
      );
    } finally {
      if (requestId === catalogRequestRef.current) {
        setLoading(false);
      }
    }
  };

  /**
   * تحميل صفحة إضافية.
   */
  const loadMore = async (
    collection: CollectionKey,
  ) => {
    if (
      !isFirebaseConfigured() ||
      loading ||
      loadingMoreRef.current ||
      !hasMore[collection] ||
      (collection !== 'channels' && mediaSyncRef.current[collection] !== null)
    ) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(collection);
    setLastError(null);

    try {
      if (collection === 'channels') {
        const page = await readChannelsByCategory(
          CHANNEL_PAGE_SIZE,
          cursors.channels,
          categoryNames,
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

        return;
      }

      const categories = await ensureMediaCategories(
        collection,
      );

      const page = await readLazyMediaPage(
        collection,
        categories,
        collection === 'movies'
          ? MOVIES_PAGE_SIZE
          : SERIES_PAGE_SIZE,
        cursors[collection],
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

        setMovies(nextMovies);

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

        setSeries(nextSeries);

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
    } catch (error) {
      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحميل المزيد من المحتوى.',
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(null);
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
    // الأفلام والمسلسلات تُحمَّل بصمت، دون مؤشر تحميل.
    if (collection !== 'channels') {
      await syncMedia(collection);
      return;
    }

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

    // يتوقف التنزيل إذا بدأ تحديث جديد أو خرج المستخدم.
    const generation = catalogRequestRef.current;
    const stale = () =>
      generation !== catalogRequestRef.current || !sessionAliveRef.current;
    let publishedAt = 0;

    try {
      if (collection === 'channels') {
        let cursor = cursors.channels;
        let more = hasMore.channels;
        let accumulated = channels;

        while (more && !stale()) {
          const page = await readChannelsByCategory(
            200,
            cursor,
            categoryNames,
          );

          accumulated = appendUnique(
            accumulated,
            page.channels,
          );

          cursor = page.nextCategory ?? cursor;
          more = page.hasMoreCategories;

          // نحدّث الشاشة كل ثانيتين حتى لا تثقل على الأجهزة الضعيفة.
          if (!stale() && (!more || Date.now() - publishedAt > 2000)) {
            publishedAt = Date.now();
            const saved = cursor;
            setChannels(accumulated);
            setCursors((current) => ({ ...current, channels: saved }));
          }

          if (
            page.channels.length === 0 &&
            !more
          ) {
            break;
          }
        }

        if (stale()) return;
        autoFailuresRef.current.channels = 0;
        setChannels(accumulated);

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
    } catch (error) {
      autoFailuresRef.current[collection] += 1;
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
   * تحميل بقية الأفلام أو المسلسلات بصمت:
   * لا مؤشر تحميل ولا رسائل خطأ، مع إعادة المحاولة.
   */
  const syncMedia = async (collection: 'movies' | 'series') => {
    const generation = catalogRequestRef.current;

    if (
      !isFirebaseConfigured() ||
      !hasMore[collection] ||
      loadingMoreRef.current && loadingMore === collection ||
      mediaSyncRef.current[collection] === generation
    ) {
      return;
    }

    mediaSyncRef.current[collection] = generation;
    const stale = () =>
      generation !== catalogRequestRef.current || !sessionAliveRef.current;

    const isMovies = collection === 'movies';
    const rebuild: { id: string }[] | null = rebuildRef.current[collection];
    let shown: { id: string }[] = isMovies ? moviesRef.current : seriesRef.current;
    let fresh = rebuild;
    let cursor = cursorsRef.current[collection];
    let publishedAt = Date.now();

    const publish = (list: { id: string }[]) => {
      if (isMovies) setMovies(list as Movie[]);
      else setSeries(list as Series[]);
    };

    try {
      const categories = await ensureMediaCategories(collection);
      let more = true;

      while (more && !stale()) {
        // لا ننافس الفيديو على الشبكة: ننتظر حتى يُغلق المشغل.
        while (playback.vod > 0 && !stale()) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
        if (stale()) return;

        const page = await readLazyMediaPage(collection, categories, 100, cursor);

        if (page.hasMore && !page.nextCursor) {
          throw new Error('missing cursor');
        }

        const mapped: { id: string }[] = page.items.map((item) => {
          const record = item as Record<string, unknown> & { id: string };
          return isMovies
            ? mapMovie(record)
            : mapSeries(record, undefined, false);
        });

        shown = appendUnique(shown, mapped);
        if (fresh) fresh = appendUnique(fresh, mapped);
        cursor = page.nextCursor ?? cursor;
        more = page.hasMore;

        // تحديث متباعد للشاشة حتى لا يشعر المستخدم بتقطيع.
        if (more && !stale() && Date.now() - publishedAt > 4000) {
          publishedAt = Date.now();
          publish(shown);
          const saved = cursor;
          setCursors((current) => ({ ...current, [collection]: saved }));
          if (fresh) rebuildRef.current[collection] = fresh as Movie[] & Series[];
        }
      }

      if (stale()) return;

      const result = fresh ?? shown;
      rebuildRef.current[collection] = null;
      autoFailuresRef.current[collection] = 0;
      publish(result);
      setCursors((current) => ({ ...current, [collection]: cursor }));
      setHasMore((current) => ({ ...current, [collection]: false }));

      void updateCatalogSnapshot({
        [collection]: result,
        cursors: { [collection]: cursor },
        hasMore: { [collection]: false },
      });
    } catch {
      if (!stale()) {
        // نستأنف لاحقاً من آخر صفحة ناجحة.
        autoFailuresRef.current[collection] += 1;
        publish(shown);
        const saved = cursor;
        setCursors((current) => ({ ...current, [collection]: saved }));
        if (fresh) rebuildRef.current[collection] = fresh as Movie[] & Series[];
        setTimeout(() => setSyncTick((tick) => tick + 1), 15000);
      }
    } finally {
      if (mediaSyncRef.current[collection] === generation) {
        mediaSyncRef.current[collection] = null;
      }
    }
  };

  // تبدأ الأفلام والمسلسلات بعد القنوات، كما كان الترتيب سابقاً.
  useEffect(() => {
    sessionAliveRef.current = Boolean(session);

    const failures = autoFailuresRef.current;
    if (!session || loading || (hasMore.channels && failures.channels < 3)) {
      return undefined;
    }

    const next = (['movies', 'series'] as const).find(
      (key) => hasMore[key] && failures[key] < 5,
    );

    if (!next) return undefined;

    const timer = setTimeout(() => void syncMedia(next), 1500);
    return () => clearTimeout(timer);
  }, [session, loading, hasMore, syncTick]);

  /**
   * تنزيل بقية المكتبة آلياً في الخلفية، قسماً بعد قسم.
   */
  useEffect(() => {
    sessionAliveRef.current = Boolean(session);

    if (!session || loading || loadingMore) return undefined;

    const failures = autoFailuresRef.current;
    const next = (['channels'] as const).find(
      (key) => hasMore[key] && failures[key] < 3,
    );

    if (!next) return undefined;

    const timer = setTimeout(
      () => void loadAll(next),
      1500 + failures[next] * 10000,
    );
    return () => clearTimeout(timer);
  }, [session, loading, loadingMore, hasMore]);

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

        // الكاش الفارغ لا يُعتمد، بل نحمّل من جديد.
        if (
          snapshot &&
          (snapshot.channels.length > 0 ||
            snapshot.movies.length > 0 ||
            snapshot.series.length > 0)
        ) {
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

          if (
            Date.now() - snapshot.savedAt >
            6 * 60 * 60 * 1000
          ) {
            void refreshCatalog();
          }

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

      const isExplicitlyDisabled =
        record.active === false && record.activated !== true;
      const isValidActivation =
        !isExplicitlyDisabled && (
          record.active === true ||
          record.activated === true ||
          hasLegacyDuration
        );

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

      if (!(await claimDevice(code, deviceId))) {
        return {
          ok: false,
          message: 'عفواً، هذا الكود مخصص لجهاز آخر.',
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

    // عند الفتح من الكاش لا تكون إعدادات Xtream محمّلة، فتخرج الروابط فارغة.
    const xtream = getXtreamConfig();
    if (!xtream.server_url || !xtream.username || !xtream.password) {
      await readXtreamConfig().catch(() => undefined);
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
