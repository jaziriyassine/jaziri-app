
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

const encodePath = (path: string) =>
  path
    .split('/')
    .map(encodeURIComponent)
    .join('/');

function isObject(
  value: unknown,
): value is Record<string, unknown> {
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
      Number.isFinite(right)
    ) {
      return left - right;
    }

    return a.localeCompare(b);
  });
}

function firebaseKeySort(keys: string[]): string[] {
  return [...keys].sort((a, b) =>
    a.localeCompare(b),
  );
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

/**
 * طلب Firebase مع:
 * - مهلة زمنية.
 * - تجديد Token عند 401 أو 403.
 * - إعادة المحاولة مرة واحدة فقط.
 */
async function databaseGet<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  const url = `${DATABASE_URL}/${encodePath(path)}.json`;

  const execute = async (
    forceRefresh: boolean,
  ): Promise<Response> => {
    const token = await getAuthToken(forceRefresh);

    const query = new URLSearchParams({
      ...params,
      auth: token,
    });

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      20000,
    );

    try {
      return await fetch(
        `${url}?${query.toString()}`,
        {
          method: 'GET',
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeout);
    }
  };

  let response = await execute(false);

  if (
    response.status === 401 ||
    response.status === 403
  ) {
    response = await execute(true);
  }

  if (!response.ok) {
    const message = await response.text();

    throw new Error(
      `Firebase ${response.status}: ${message}`,
    );
  }

  return (await response.json()) as T;
}

/**
 * إحصائيات القنوات.
 * أسماء الفئات وعدد القنوات فقط.
 * لا يتم تحميل روابط البث.
 */
async function readChannelStats(): Promise<LazyCollectionStats> {
  const categoryKeys = await databaseGet<
    Record<string, unknown> | null
  >(
    'channels_by_category/categories',
    { shallow: 'true' },
  );

  const ids = numericSort(
    Object.keys(categoryKeys ?? {}),
  );

  const categories: LazyCategory[] = [];
  const BATCH_SIZE = 8;

  for (
    let offset = 0;
    offset < ids.length;
    offset += BATCH_SIZE
  ) {
    const batch = ids.slice(
      offset,
      offset + BATCH_SIZE,
    );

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
    total: categories.reduce(
      (sum, category) => sum + category.count,
      0,
    ),
    categories,
  };
}

/**
 * إحصائيات الأفلام والمسلسلات.
 * يعتمد على catalog_index عندما يكون موجوداً.
 *
 * عند عدم وجود الفهرس:
 * يقرأ مفاتيح العقدة الأصلية فقط باستخدام shallow.
 */
async function readMediaStats(
  collection: 'movies' | 'series',
): Promise<LazyCollectionStats> {
  const index = await databaseGet<
    Record<
      string,
      { name?: string; count?: number } | number | null
    > | null
  >(
    INDEX_PATHS[collection],
  ).catch(() => null);

  // The category index is sufficient in the normal case.
  const rootKeys = index && Object.keys(index).length > 0
    ? null
    : await databaseGet<Record<string, unknown> | null>(
        COLLECTION_PATHS[collection],
        { shallow: 'true' },
      );

  const categories: LazyCategory[] = Object.entries(
    index ?? {},
  )
    .filter(([, value]) => value !== null)
    .map(([id, value]) => {
      if (typeof value === 'number') {
        return {
          id,
          name: id,
          count: value,
        };
      }

      return {
        id,
        name:
          typeof value?.name === 'string'
            ? value.name
            : id,
        count:
          typeof value?.count === 'number'
            ? value.count
            : 0,
      };
    })
    .sort((a, b) =>
      a.name.localeCompare(b.name),
    );

  const total = categories.length
    ? categories.reduce(
        (sum, category) => sum + category.count,
        0,
      )
    : countKeys(rootKeys);

  return {
    total,
    categories:
      categories.length > 0
        ? categories
        : [
            {
              id: 'all',
              name: 'الكل',
              count: total,
            },
          ],
  };
}

/**
 * إحصائيات المكتبة.
 */
export async function readLazyMediaStats(): Promise<{
  movies: LazyCollectionStats;
  series: LazyCollectionStats;
}> {
  const [movies, series] = await Promise.all([
    readMediaStats('movies'),
    readMediaStats('series'),
  ]);

  return { movies, series };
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

/** ترتيب مطابق لـ orderBy=$key في Firebase: الأرقام أولاً ثم النصوص. */
function mediaKeySort(keys: string[]): string[] {
  const isInt = (key: string) =>
    /^-?(0|[1-9]\d*)$/.test(key) && Math.abs(Number(key)) <= 2147483647;

  return [...keys].sort((a, b) => {
    if (isInt(a) && isInt(b)) return Number(a) - Number(b);
    if (isInt(a) !== isInt(b)) return isInt(a) ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
}

/** إعادة المحاولة عند انقطاع مؤقت حتى لا يسقط عنصر من القائمة. */
async function getMediaItem(
  path: string,
): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await databaseGet<Record<string, unknown> | null>(path);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }
  return null;
}

/**
 * تحميل صفحة من القنوات داخل فئة واحدة.
 */
export async function readLazyChannels(
  categoryId: string,
  limit = 40,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
  const params: Record<string, string> = {
    orderBy: '"$key"',
    limitToFirst: String(limit + 1),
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

  const entries = firebaseKeySort(
    Object.keys(payload ?? {}),
  )
    .map((id) => [id, payload?.[id]] as const)
    .filter(
      (
        entry,
      ): entry is readonly [
        string,
        Record<string, unknown>,
      ] => isObject(entry[1]),
    );

  const fresh = cursor
    ? entries.filter(([id]) => id !== cursor)
    : entries;

  const hasMore = fresh.length > limit;
  const selected = fresh.slice(0, limit);

  return {
    items: selected.map(([id, value]) => ({
      id,
      ...value,
    })),
    nextCursor: selected.at(-1)?.[0],
    hasMore,
  };
}

/**
 * تحميل صفحة من الأفلام أو المسلسلات داخل فئة واحدة.
 *
 * إذا كانت الفئة all:
 * نقرأ المفاتيح من العقدة الأصلية مباشرة.
 *
 * إذا كانت فئة عادية:
 * نقرأ المعرفات من catalog_index.
 *
 * المسلسلات:
 * نقرأ info فقط ولا نقرأ الحلقات.
 *
 * الأفلام:
 * نقرأ بيانات الفيلم من movies/{id}.
 */
export async function readLazyMedia(
  collection: 'movies' | 'series',
  categoryId: string,
  limit = 30,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
  const path = COLLECTION_PATHS[collection];

  let ids: string[];

  if (categoryId === 'all') {
    // لا ننزل بيانات الأفلام أو المسلسلات كاملة.
    // نطلب أسماء المفاتيح فقط.
    const rootKeys = await databaseGet<
      Record<string, unknown> | null
    >(
      path,
      { shallow: 'true' },
    );

    ids = numericSort(
      Object.keys(rootKeys ?? {}),
    );

    if (cursor) {
      const cursorIndex = ids.indexOf(cursor);

      if (cursorIndex >= 0) {
        ids = ids.slice(cursorIndex + 1);
      } else {
        ids = ids.filter((id) => {
          const a = Number(id);
          const b = Number(cursor);

          if (
            Number.isFinite(a) &&
            Number.isFinite(b)
          ) {
            return a > b;
          }

          return id.localeCompare(cursor) > 0;
        });
      }
    }
  } else {
    const idsPayload = await databaseGet<
      Record<string, boolean | null> | null
    >(
      `catalog_index/${collection}/items/${categoryId}`,
      {
        orderBy: '"$key"',
        limitToFirst: String(limit + 1),
        ...(cursor
          ? { startAt: JSON.stringify(cursor) }
          : {}),
      },
    );

    ids = mediaKeySort(
      Object.keys(idsPayload ?? {}).filter(
        (id) => idsPayload?.[id] === true,
      ),
    );

    if (cursor) {
      ids = ids.filter((id) => id !== cursor);
    }
  }

  const hasMore = ids.length > limit;
  const selectedIds = ids.slice(0, limit);

  const items = await mapWithConcurrency<string, Record<string, unknown> | null>(
    selectedIds,
    16,
    async (id) => {
      if (collection === 'series') {
        const info = await getMediaItem(`${path}/${id}/info`);

        return info ? { id, info } : null;
      }

      const item = await getMediaItem(`${path}/${id}`);

      return item ? { id, ...item } : null;
    },
  );

  return {
    items: items.filter(
      (item): item is Record<string, unknown> => item !== null,
    ),
    nextCursor: selectedIds.at(-1),
    hasMore,
  };
}

/**
 * إنشاء Cursor مركب للفئات المتعددة.
 *
 * يحفظ:
 * - رقم الفئة الحالية.
 * - آخر عنصر تم تحميله داخل الفئة.
 */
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

function parseMediaCursor(
  cursor?: string,
): {
  categoryIndex: number;
  itemCursor?: string;
} {
  if (!cursor) {
    return {
      categoryIndex: 0,
    };
  }

  const parts = cursor.split(':');

  if (
    parts.length !== 3 ||
    parts[0] !== PAGE_CURSOR_PREFIX
  ) {
    return {
      categoryIndex: 0,
    };
  }

  const categoryIndex = Number(parts[1]);

  if (
    !Number.isInteger(categoryIndex) ||
    categoryIndex < 0
  ) {
    return {
      categoryIndex: 0,
    };
  }

  let itemCursor: string | undefined;

  try {
    itemCursor =
      decodeURIComponent(parts[2]) || undefined;
  } catch {
    itemCursor = undefined;
  }

  return {
    categoryIndex,
    itemCursor,
  };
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

/**
 * تحميل صفحة من جميع الفئات.
 *
 * - ينتقل تلقائياً إلى الفئة التالية.
 * - يحفظ مؤشر كل صفحة.
 * - لا يكرر آخر عنصر بين الصفحات.
 * - لا يحمل حلقات المسلسلات.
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
        nextCursor: createMediaCursor(
          categoryIndex,
          page.nextCursor,
        ),
        hasMore: true,
      };
    }

    // انتهت الفئة الحالية.
    categoryIndex += 1;
    itemCursor = undefined;
  }

  const hasMore =
    categoryIndex < validCategories.length;

  return {
    items,
    nextCursor: hasMore
      ? createMediaCursor(categoryIndex)
      : undefined,
    hasMore,
  };
}
