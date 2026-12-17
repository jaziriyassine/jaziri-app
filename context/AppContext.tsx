
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { demoChannels, demoMovies, demoSeries, type Channel, type Movie, type Series } from '@/data/catalog';
import { isFirebaseConfigured } from '@/config/firebase';
import {
  mapMovie,
  mapSeries,
  readCategoryNames,
  readChannelsByCategory,
  readCode,
  readCollection,
  readItem,
  readXtreamConfig,
  signInAnonymously,
} from '@/data/firebase';
import { getDeviceIdentifier } from '@/utils/device';
import {
  clearCatalogSnapshot,
  flushCatalogSnapshotNow,
  readCatalogSnapshot,
  updateCatalogSnapshot,
  writeCatalogSnapshot,
} from '@/utils/catalogCache';

type Session = { code: string; expiryDate?: string; activatedAt: string };
type ActivationResult = { ok: boolean; message?: string };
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

// زيادة عدد الفئات المحمّلة في البداية لتقليل طلبات Firebase.
const INITIAL_CHANNEL_CATEGORY_PAGE_SIZE = 18;

const CHANNEL_PAGE_SIZE = 12;
const MOVIES_PAGE_SIZE = 100;
const SERIES_PAGE_SIZE = 100;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [activating, setActivating] = useState(false);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [series, setSeries] = useState<Series[]>([]);

  const [categoryNames, setCategoryNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState<CollectionKey | null>(null);

  const [hasMore, setHasMore] = useState<Record<CollectionKey, boolean>>({
    channels: true,
    movies: true,
    series: true,
  });

  const [cursors, setCursors] = useState<Record<CollectionKey, string | undefined>>({
    channels: undefined,
    movies: undefined,
    series: undefined,
  });

  const [lastError, setLastError] = useState<string | null>(null);

  const catalogRequestRef = useRef(0);

  const loadAllInFlightRef = useRef<Record<CollectionKey, boolean>>({
    channels: false,
    movies: false,
    series: false,
  });

  useEffect(() => {
    const restore = async () => {
      const stored = await AsyncStorage.getItem(SESSION_KEY);

      if (stored) {
        try {
          setSession(JSON.parse(stored) as Session);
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

      setBooting(false);
    };

    void restore();
  }, []);

  // فحص دوري لانتهاء صلاحية الاشتراك.
  useEffect(() => {
    if (!session?.expiryDate) return;

    const checkExpiry = () => {
      const expiry = new Date(session.expiryDate!).getTime();

      if (Number.isFinite(expiry) && Date.now() > expiry) {
        void signOut();
      }
    };

    checkExpiry();

    const interval = setInterval(checkExpiry, 2 * 60 * 1000);

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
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

  const refreshCatalog = async () => {
    const requestId = catalogRequestRef.current + 1;
    catalogRequestRef.current = requestId;

    setLoading(true);
    setLoadingMore(null);
    setLastError(null);

    if (!isFirebaseConfigured()) {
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

    try {
      // أسماء الفئات وإعداد Xtream لا يمنعان تحميل بقية المحتوى عند فشلهما.
      const [categoryResult, xtreamResult] = await Promise.allSettled([
        readCategoryNames(),
        readXtreamConfig(),
      ]);

      if (requestId !== catalogRequestRef.current) return;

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

      // تحميل كل مجموعة بشكل مستقل.
      const [channelResult, movieResult, seriesResult] = await Promise.allSettled([
        readChannelsByCategory(
          INITIAL_CHANNEL_CATEGORY_PAGE_SIZE,
          undefined,
          nextCategoryNames
        ),
        readCollection<Record<string, unknown>>(
          'movies',
          INITIAL_MOVIES_PAGE_SIZE
        ),
        readCollection<Record<string, unknown>>(
          'series_full_details',
          INITIAL_SERIES_PAGE_SIZE
        ),
      ]);

      if (requestId !== catalogRequestRef.current) return;

      const nextCursors = { ...cursors };
      const nextHasMore = { ...hasMore };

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
        const payload = movieResult.value;

        nextMovies = payload.map(mapMovie);
        nextCursors.movies = payload.at(-1)?.id;
        nextHasMore.movies = payload.length >= INITIAL_MOVIES_PAGE_SIZE;

        setMovies(nextMovies);
      } else {
        errors.push('تعذر تحميل الأفلام');
      }

      if (seriesResult.status === 'fulfilled') {
        const payload = seriesResult.value;

        nextSeries = payload.map((item) =>
          mapSeries(item, xtreamConfig ?? undefined, false)
        );

        nextCursors.series = payload.at(-1)?.id;
        nextHasMore.series = payload.length >= INITIAL_SERIES_PAGE_SIZE;

        setSeries(nextSeries);
      } else {
        errors.push('تعذر تحميل المسلسلات');
      }

      setCursors(nextCursors);
      setHasMore(nextHasMore);

      setLastError(errors.length > 0 ? errors.join('، ') : null);

      // حفظ البيانات الجديدة مع الاحتفاظ بالبيانات القديمة للأقسام الفاشلة.
      void writeCatalogSnapshot({
        channels: nextChannels,
        movies: nextMovies,
        series: nextSeries,
        categoryNames: nextCategoryNames,
        cursors: nextCursors,
        hasMore: nextHasMore,
        savedAt: Date.now(),
      });
    } catch (error) {
      if (requestId !== catalogRequestRef.current) return;

      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحديث المحتوى من Firebase.'
      );
    } finally {
      if (requestId === catalogRequestRef.current) {
        setLoading(false);
      }
    }
  };

  const loadMore = async (collection: CollectionKey) => {
    if (
      !isFirebaseConfigured() ||
      loading ||
      loadingMore ||
      !hasMore[collection]
    ) {
      return;
    }

    setLoadingMore(collection);
    setLastError(null);

    const path =
      collection === 'movies'
        ? 'movies'
        : 'series_full_details';

    const limit =
      collection === 'channels'
        ? CHANNEL_PAGE_SIZE
        : collection === 'movies'
          ? MOVIES_PAGE_SIZE
          : SERIES_PAGE_SIZE;

    try {
      if (collection === 'channels') {
        const page = await readChannelsByCategory(
          CHANNEL_PAGE_SIZE,
          cursors.channels,
          categoryNames
        );

        const nextChannels = [...channels, ...page.channels];
        const nextCursor = page.nextCategory ?? cursors.channels;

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
          cursors: { channels: nextCursor },
          hasMore: { channels: page.hasMoreCategories },
        });

        return;
      }

      const payload = await readCollection<Record<string, unknown>>(
        path,
        limit,
        cursors[collection]
      );

      const fresh = payload.filter(
        (item) => item.id !== cursors[collection]
      );

      const nextCursorValue =
        fresh.at(-1)?.id ?? cursors[collection];

      const nextHasMoreValue =
        payload.length >= limit && fresh.length > 0;

      if (collection === 'movies') {
        const nextMovies = [
          ...movies,
          ...fresh.map(mapMovie),
        ];

        setMovies(nextMovies);

        void updateCatalogSnapshot({
          movies: nextMovies,
          cursors: { movies: nextCursorValue },
          hasMore: { movies: nextHasMoreValue },
        });
      }

      if (collection === 'series') {
        const nextSeries = [
          ...series,
          ...fresh.map((item) => mapSeries(item, undefined, false)),
        ];

        setSeries(nextSeries);

        void updateCatalogSnapshot({
          series: nextSeries,
          cursors: { series: nextCursorValue },
          hasMore: { series: nextHasMoreValue },
        });
      }

      setCursors((current) => ({
        ...current,
        [collection]: nextCursorValue,
      }));

      setHasMore((current) => ({
        ...current,
        [collection]: nextHasMoreValue,
      }));
    } catch (error) {
      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحميل المزيد من المحتوى.'
      );
    } finally {
      setLoadingMore(null);
    }
  };

  // تحميل المكتبة كاملة عند الضغط على "عرض الكل".
  const loadAll = async (collection: CollectionKey) => {
    if (
      !isFirebaseConfigured() ||
      loadAllInFlightRef.current[collection] ||
      !hasMore[collection]
    ) {
      return;
    }

    loadAllInFlightRef.current[collection] = true;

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
            categoryNames
          );

          if (
            page.channels.length === 0 &&
            !page.hasMoreCategories
          ) {
            more = false;
            break;
          }

          accumulated = [...accumulated, ...page.channels];

          setChannels(accumulated);

          cursor = page.nextCategory ?? cursor;
          more = page.hasMoreCategories;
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
          cursors: { channels: cursor },
          hasMore: { channels: false },
        });

        return;
      }

      const path =
        collection === 'movies'
          ? 'movies'
          : 'series_full_details';

      // المسلسلات أثقل بسبب تفاصيل المواسم والحلقات.
      const bulkLimit = collection === 'series' ? 60 : 300;

      let cursor = cursors[collection];
      let more: boolean = hasMore[collection];

      let accumulatedMovies = movies;
      let accumulatedSeries = series;

      while (more) {
        const payload = await readCollection<Record<string, unknown>>(
          path,
          bulkLimit,
          cursor
        );

        const fresh = payload.filter(
          (item) => item.id !== cursor
        );

        if (fresh.length > 0) {
          if (collection === 'movies') {
            accumulatedMovies = [
              ...accumulatedMovies,
              ...fresh.map(mapMovie),
            ];

            setMovies(accumulatedMovies);
          }

          if (collection === 'series') {
            accumulatedSeries = [
              ...accumulatedSeries,
              ...fresh.map((item) => mapSeries(item, undefined, false)),
            ];

            setSeries(accumulatedSeries);
          }
        }

        cursor = fresh.at(-1)?.id ?? cursor;
        more = payload.length >= bulkLimit && fresh.length > 0;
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
          cursors: { movies: cursor },
          hasMore: { movies: false },
        });
      }

      if (collection === 'series') {
        void updateCatalogSnapshot({
          series: accumulatedSeries,
          cursors: { series: cursor },
          hasMore: { series: false },
        });
      }
    } catch (error) {
      setLastError(
        error instanceof Error
          ? error.message
          : 'تعذر تحميل المكتبة كاملة.'
      );
    } finally {
      setLoadingMore(null);
      loadAllInFlightRef.current[collection] = false;
    }
  };

  useEffect(() => {
    if (!session) return;

    let cancelled = false;

    const bootstrapCatalog = async () => {
      if (isFirebaseConfigured()) {
        const snapshot = await readCatalogSnapshot();

        if (cancelled) return;

        if (snapshot) {
          // عرض الكاش فورًا ثم تحديثه عند الحاجة.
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

          if (Date.now() - snapshot.savedAt > 5 * 60 * 1000) {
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

  // حفظ الكاش عند انتقال التطبيق إلى الخلفية.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void flushCatalogSnapshotNow();
      }
    });

    return () => subscription.remove();
  }, []);

  const activate = async (rawCode: string): Promise<ActivationResult> => {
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
            message: 'وضع المعاينة يقبل الكود DEMO-2026 فقط.',
          };
        }

        const demoSession = {
          code,
          activatedAt: new Date().toISOString(),
        };

        await AsyncStorage.setItem(
          SESSION_KEY,
          JSON.stringify(demoSession)
        );

        setSession(demoSession);

        return { ok: true };
      }

      // تسجيل الدخول المجهول إلى Firebase.
      await signInAnonymously();

      // قراءة الكود من app_config/{code}.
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
        const parsedExpiry = Date.parse(record.expiry_date);

        if (!Number.isFinite(parsedExpiry)) {
          return {
            ok: false,
            message: 'تاريخ انتهاء الكود غير صالح في Firebase.',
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
          message: 'عفواً، هذا الكود مخصص لجهاز آخر.',
        };
      }

      const nextSession = {
        code,
        ...(expirationTime !== undefined
          ? {
              expiryDate: new Date(expirationTime).toISOString(),
            }
          : {}),
        activatedAt: new Date(now).toISOString(),
      };

      await AsyncStorage.setItem(
        SESSION_KEY,
        JSON.stringify(nextSession)
      );

      setSession(nextSession);

      const daysLeft =
        expirationTime === undefined
          ? null
          : Math.max(
              0,
              Math.ceil((expirationTime - now) / MS_PER_DAY)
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
          error instanceof Error && error.name === 'AbortError'
            ? 'انتهت مهلة الاتصال بـ Firebase. تحقق من الإنترنت وحاول مجددًا.'
            : error instanceof Error
              ? error.message
              : 'تعذر الاتصال بـ Firebase.',
      };
    } finally {
      setActivating(false);
    }
  };

  const signOut = async () => {
    catalogRequestRef.current += 1;

    await AsyncStorage.removeItem(SESSION_KEY);

    setSession(null);
    setLoading(false);
    setLoadingMore(null);

    setChannels([]);
    setMovies([]);
    setSeries([]);
    setCategoryNames({});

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

  const getMovie = async (id: string) => {
    const local = movies.find((movie) => movie.id === id);

    if (local) return local;

    if (!isFirebaseConfigured()) {
      return demoMovies.find((movie) => movie.id === id);
    }

    const payload = await readItem<Record<string, unknown>>(
      `movies/${id}`
    );

    return payload ? mapMovie({ id, ...payload }) : undefined;
  };

  const getSeries = async (id: string) => {
    // عناصر القوائم خفيفة ولا تحتوي الحلقات.
    const local = series.find((item) => item.id === id);

    if (local?.hasFullDetails) return local;

    if (!isFirebaseConfigured()) {
      return local ?? demoSeries.find((item) => item.id === id);
    }

    const payload = await readItem<Record<string, unknown>>(
      `series_full_details/${id}`
    );

    if (!payload) return local;

    return mapSeries({ id, ...payload }, undefined, true);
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
    ]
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
    throw new Error('useApp يجب أن يستخدم داخل AppProvider.');
  }

  return value;
};
