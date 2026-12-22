import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';
import { getAuthToken } from '@/data/firebaseAuth';

export type LazyCollection = 'channels' | 'movies' | 'series';

export type LazyCategory = {
  id: string;
  name: string;
  count: number;
};

export type LazyCollectionStats = {
  total: number;
  categories: LazyCategory[];
};

export type LazyCatalogStats = {
  channels: LazyCollectionStats;
  movies: LazyCollectionStats;
  series: LazyCollectionStats;
};

export type LazyPage<T> = {
  items: T[];
  nextCursor?: string;
  hasMore: boolean;
};

const DATABASE_URL = firebaseConfig.databaseUrl.replace(/\/$/, '');

const INDEX_PATHS: Record<'movies' | 'series', string> = {
  movies: 'catalog_index/movies/categories',
  series: 'catalog_index/series/categories',
};

const COLLECTION_PATHS: Record<'movies' | 'series', string> = {
  movies: 'movies',
  series: 'series_full_details',
};

const PAGE_CURSOR_PREFIX = 'lazy-v1';
const REQUEST_TIMEOUT_MS = 20000;
const CACHE_TTL_MS = 45000;
// Limit detail fan-out to avoid flooding Firebase on slower mobile networks.
const DETAIL_CONCURRENCY = 5;
const MAX_CACHE_ENTRIES = 180;

type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

const responseCache = new Map<string, CacheEntry>();
const pendingRequests = new Map<string, Promise<unknown>>();

let statsCache: {
  value: {
    movies: LazyCollectionStats;
    series: LazyCollectionStats;
  };
  expiresAt: number;
} | null = null;

let statsRequest: Promise<{
  movies: LazyCollectionStats;
  series: LazyCollectionStats;
}> | null = null;

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function numericSort(keys: string[]): string[] {
  return [...keys].sort((a, b) => {
    const left = Number(a);
    const right = Number(b);

    if (
      Number.isFinite(left) &&
      Number.isFinite(right) &&
      a.trim() !== '' &&
      b.trim() !== ''
    ) {
      return left - right;
    }

    return a.localeCompare(b);
  });
}

function compareFirebaseKeys(a: string, b: string): number {
  const left = Number(a);
  const right = Number(b);
  const leftNumeric = a.trim() !== '' && Number.isFinite(left);
  const rightNumeric = b.trim() !== '' && Number.isFinite(right);

  if (leftNumeric && rightNumeric) return left - right;
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return a.localeCompare(b);
}

function firebaseKeySort(keys: string[]): string[] {
  return [...keys].sort(compareFirebaseKeys);
}

function countKeys(value: unknown): number {
  if (Array.isArray(value)) {
    return value.filter(Boolean).length;
  }

  if (isObject(value)) {
    return Object.keys(value).length;
  }

  return 0;
}

function encodePath(path: string): string {
  return path
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}

function makeCacheKey(
  path: string,
  params: Record<string, string>,
): string {
  const query = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  return `${path}?${query}`;
}

function isCacheable(
  path: string,
  params: Record<string, string>,
): boolean {
  return (
    params.shallow === 'true' ||
    path.startsWith('catalog_index/')
  );
}

function putCache(key: string, value: unknown): void {
  // نحافظ على حجم الكاش محدوداً حتى لا تتراكم صفحات كثيرة في الذاكرة.
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }

  responseCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function performDatabaseGet<T>(
  path: string,
  params: Record<string, string>,
): Promise<T> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  const url = `${DATABASE_URL}/${encodePath(path)}.json`;

  const execute = async (forceRefresh: boolean): Promise<Response> => {
    const token = await getAuthToken(forceRefresh);
    // RTDB REST expects Firebase ID tokens in ?auth=, not a Bearer header.
    const query = new URLSearchParams({
      ...params,
      auth: token,
    });
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );

    try {
      return await fetch(`${url}?${query.toString()}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  let response: Response;

  try {
    response = await execute(false);
  } catch {
    await delay(300);
    response = await execute(false);
  }

  if (response.status === 401 || response.status === 403) {
    response = await execute(true);
  }

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Firebase ${response.status}: ${message}`);
  }

  return (await response.json()) as T;
}

/**
 * قراءة Firebase مع كاش قصير للبيانات الثابتة ودمج الطلبات المتزامنة.
 * لا نخزّن تفاصيل تشغيل الأفلام أو الحلقات في هذا الكاش.
 */
async function databaseGet<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  const cacheable = isCacheable(path, params);
  const cacheKey = makeCacheKey(path, params);

  if (cacheable) {
    const cached = responseCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T;
    }

    if (cached) responseCache.delete(cacheKey);

    const pending = pendingRequests.get(cacheKey);
    if (pending) return pending as Promise<T>;
  }

  const request = performDatabaseGet<T>(path, params);

  if (cacheable) {
    pendingRequests.set(cacheKey, request);
  }

  try {
    const value = await request;

    if (cacheable) {
      putCache(cacheKey, value);
    }

    return value;
  } finally {
    if (cacheable) {
      pendingRequests.delete(cacheKey);
    }
  }
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  const workerCount = Math.min(
    Math.max(1, concurrency),
    values.length,
  );

  let nextIndex = 0;

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= values.length) return;

        results[index] = await mapper(values[index], index);
      }
    }),
  );

  return results;
}

/** إحصائيات القنوات: أسماء الفئات وأعدادها فقط. */
async function readChannelStats(): Promise<LazyCollectionStats> {
  const categoryKeys = await databaseGet<Record<string, unknown> | null>(
    'channels_by_category/categories',
    { shallow: 'true' },
  );

  const ids = numericSort(Object.keys(categoryKeys ?? {}));
  const categories: LazyCategory[] = [];
  const BATCH_SIZE = 10;

  for (let offset = 0; offset < ids.length; offset += BATCH_SIZE) {
    const batch = ids.slice(offset, offset + BATCH_SIZE);

    const results = await Promise.all(
      batch.map(async (id) => {
        const [name, channelKeys] = await Promise.all([
          databaseGet<string | null>(
            `channels_by_category/categories/${id}/name`,
          ).catch(() => null),
          databaseGet<Record<string, unknown> | null>(
            `channels_by_category/categories/${id}/channels`,
            { shallow: 'true' },
          ).catch(() => null),
        ]);

        return {
          id,
          name:
            typeof name === 'string' && name.trim()
              ? name.trim()
              : id,
          count: countKeys(channelKeys),
        };
      }),
    );

    categories.push(...results);
  }

  return {
    total: categories.reduce((sum, category) => sum + category.count, 0),
    categories,
  };
}

/** إحصائيات الأفلام والمسلسلات مع دعم الفهرس القديم. */
async function readMediaStats(
  collection: 'movies' | 'series',
): Promise<LazyCollectionStats> {
  const index = await databaseGet<
    Record<string, { name?: string; count?: number } | number | null> | null
  >(INDEX_PATHS[collection]).catch(() => null);

  const rootKeys = index && Object.keys(index).length > 0
    ? null
    : await databaseGet<Record<string, unknown> | null>(
        COLLECTION_PATHS[collection],
        { shallow: 'true' },
      );

  const categories: LazyCategory[] = Object.entries(index ?? {})
    .filter(([, value]) => value !== null)
    .map(([id, value]) => {
      if (typeof value === 'number') {
        return { id, name: id, count: value };
      }

      return {
        id,
        name: typeof value?.name === 'string' ? value.name : id,
        count: typeof value?.count === 'number' ? value.count : 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const total = categories.length > 0
    ? categories.reduce((sum, category) => sum + category.count, 0)
    : countKeys(rootKeys);

  return {
    total,
    categories: categories.length > 0
      ? categories
      : [{ id: 'all', name: 'الكل', count: total }],
  };
}

/** إحصائيات الأفلام والمسلسلات مع منع الطلبات المكررة. */
export async function readLazyMediaStats(
  forceRefresh = false,
): Promise<{
  movies: LazyCollectionStats;
  series: LazyCollectionStats;
}> {
  if (
    !forceRefresh &&
    statsCache &&
    statsCache.expiresAt > Date.now()
  ) {
    return statsCache.value;
  }

  if (!forceRefresh && statsRequest) {
    return statsRequest;
  }

  statsRequest = Promise.all([
    readMediaStats('movies'),
    readMediaStats('series'),
  ]).then(([movies, series]) => {
    const value = { movies, series };
    statsCache = {
      value,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return value;
  });

  try {
    return await statsRequest;
  } finally {
    statsRequest = null;
  }
}

export async function readLazyCatalogStats(): Promise<LazyCatalogStats> {
  const [channels, media] = await Promise.all([
    readChannelStats(),
    readLazyMediaStats(),
  ]);

  return {
    channels,
    movies: media.movies,
    series: media.series,
  };
}

/** تحميل صفحة من القنوات داخل فئة واحدة. */
export async function readLazyChannels(
  categoryId: string,
  limit = 40,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
  const params: Record<string, string> = {
    orderBy: '"$key"',
    limitToFirst: String(limit + (cursor ? 2 : 1)),
  };

  if (cursor) {
    params.startAt = JSON.stringify(cursor);
  }

  const payload = await databaseGet<
    Record<string, Record<string, unknown> | null> | null
  >(
    `channels_by_category/categories/${categoryId}/channels`,
    params,
  );

  const entries = Object.entries(payload ?? {})
    .filter(([id, value]) => id !== cursor && isObject(value))
    .sort(([a], [b]) => compareFirebaseKeys(a, b));

  const hasMore = entries.length > limit;
  const selected = entries.slice(0, limit);

  return {
    items: selected.map(([id, value]) => ({ id, ...value })),
    nextCursor: selected.at(-1)?.[0],
    hasMore,
  };
}

/**
 * تحميل صفحة من الأفلام أو المسلسلات.
 * قيمة true في الفهرس تعني أن التفاصيل تُقرأ من العقدة الأصلية.
 * ويمكن للفهرس مستقبلاً تخزين بيانات البطاقة المختصرة لتقليل الطلبات.
 */
export async function readLazyMedia(
  collection: 'movies' | 'series',
  categoryId: string,
  limit = 30,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
  const path = COLLECTION_PATHS[collection];
  let selectedIds: string[] = [];
  let indexValues = new Map<string, unknown>();
  let hasMore = false;

  if (categoryId === 'all') {
    const rootKeys = await databaseGet<Record<string, unknown> | null>(
      path,
      { shallow: 'true' },
    );

    let ids = numericSort(Object.keys(rootKeys ?? {}));

    if (cursor) {
      const cursorIndex = ids.indexOf(cursor);
      if (cursorIndex >= 0) {
        ids = ids.slice(cursorIndex + 1);
      } else {
        const cursorNumber = Number(cursor);
        ids = ids.filter((id) => {
          const idNumber = Number(id);
          if (Number.isFinite(idNumber) && Number.isFinite(cursorNumber)) {
            return idNumber > cursorNumber;
          }
          return id.localeCompare(cursor) > 0;
        });
      }
    }

    hasMore = ids.length > limit;
    selectedIds = ids.slice(0, limit);
  } else {
    const params: Record<string, string> = {
      orderBy: '"$key"',
      limitToFirst: String(limit + (cursor ? 2 : 1)),
    };

    if (cursor) {
      params.startAt = JSON.stringify(cursor);
    }

    const idsPayload = await databaseGet<Record<string, unknown> | null>(
      `catalog_index/${collection}/items/${categoryId}`,
      params,
    );

    const entries = Object.entries(idsPayload ?? {})
      .filter(([id, value]) => id !== cursor && value !== null && value !== false)
      .sort(([a], [b]) => compareFirebaseKeys(a, b));

    hasMore = entries.length > limit;
    const selected = entries.slice(0, limit);
    selectedIds = selected.map(([id]) => id);
    indexValues = new Map(selected.map(([id, value]) => [id, value]));
  }

  const items = await mapWithConcurrency(
    selectedIds,
    DETAIL_CONCURRENCY,
    async (id) => {
      const indexedValue = indexValues.get(id);

      if (collection === 'series' && isObject(indexedValue)) {
        if (isObject(indexedValue.info)) {
          return { id, ...indexedValue };
        }

        return {
          id,
          info: indexedValue,
          genre: indexedValue.genre,
        };
      }

      if (collection === 'movies' && isObject(indexedValue)) {
        return { id, ...indexedValue };
      }

      if (collection === 'series') {
        const info = await databaseGet<Record<string, unknown> | null>(
          `${path}/${id}/info`,
        );
        return info ? { id, info } : null;
      }

      const item = await databaseGet<Record<string, unknown> | null>(
        `${path}/${id}`,
      );
      return item ? { id, ...item } : null;
    },
  );

  return {
    items: items.filter(
      (item): item is NonNullable<typeof item> => item !== null,
    ),
    nextCursor: selectedIds.at(-1),
    hasMore,
  };
}

/** إنشاء Cursor مركب للفئات المتعددة. */
function createMediaCursor(
  categoryIndex: number,
  itemCursor?: string,
): string {
  return [
    PAGE_CURSOR_PREFIX,
    String(categoryIndex),
    encodeURIComponent(itemCursor ?? ''),
  ].join(':');
}

function parseMediaCursor(cursor?: string): {
  categoryIndex: number;
  itemCursor?: string;
} {
  if (!cursor) return { categoryIndex: 0 };

  const parts = cursor.split(':');
  if (parts.length !== 3 || parts[0] !== PAGE_CURSOR_PREFIX) {
    return { categoryIndex: 0 };
  }

  const categoryIndex = Number(parts[1]);
  if (!Number.isInteger(categoryIndex) || categoryIndex < 0) {
    return { categoryIndex: 0 };
  }

  let itemCursor: string | undefined;
  try {
    itemCursor = decodeURIComponent(parts[2]) || undefined;
  } catch {
    itemCursor = undefined;
  }

  return { categoryIndex, itemCursor };
}

/**
 * تحميل صفحة من جميع الفئات.
 * يحتفظ بمؤشر الفئة والعنصر، ولا يحمّل حلقات المسلسلات.
 */
export async function readLazyMediaPage(
  collection: 'movies' | 'series',
  categories: LazyCategory[],
  limit = 40,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
  const pageSize = Math.max(1, limit);
  const validCategories = categories.filter(
    (category) =>
      category &&
      typeof category.id === 'string' &&
      category.id.trim().length > 0,
  );

  const parsed = parseMediaCursor(cursor);
  let categoryIndex = parsed.categoryIndex;
  let itemCursor = parsed.itemCursor;
  const items: Record<string, unknown>[] = [];

  while (
    categoryIndex < validCategories.length &&
    items.length < pageSize
  ) {
    const category = validCategories[categoryIndex];
    const remaining = pageSize - items.length;

    const page = await readLazyMedia(
      collection,
      category.id,
      remaining,
      itemCursor,
    );

    items.push(...page.items);

    if (page.hasMore && page.nextCursor) {
      return {
        items,
        nextCursor: createMediaCursor(categoryIndex, page.nextCursor),
        hasMore: true,
      };
    }

    categoryIndex += 1;
    itemCursor = undefined;
  }

  const hasMore = categoryIndex < validCategories.length;

  return {
    items,
    nextCursor: hasMore
      ? createMediaCursor(categoryIndex)
      : undefined,
    hasMore,
  };
}
