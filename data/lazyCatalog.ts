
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

const encodePath = (path: string) =>
  path
    .split('/')
    .map(encodeURIComponent)
    .join('/');

async function databaseGet<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  const token = await getAuthToken();

  const query = new URLSearchParams({
    ...params,
    auth: token,
  });

  const response = await fetch(
    `${DATABASE_URL}/${encodePath(path)}.json?${query.toString()}`,
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      `Firebase ${response.status}: ${message}`,
    );
  }

  return (await response.json()) as T;
}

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
 * القنوات:
 * نقرأ مفاتيح الفئات ثم مفاتيح القنوات داخل كل فئة فقط.
 * لا يتم تنزيل أسماء القنوات أو روابط البث.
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
 * الأفلام والمسلسلات:
 *
 * يعتمد على فهرس خفيف في Firebase:
 *
 * catalog_index/
 *   movies/
 *     total: 1200
 *     categories/
 *       Action: { name: "أكشن", count: 120 }
 *
 *   series/
 *     total: 300
 *     categories/
 *       Drama: { name: "دراما", count: 80 }
 *
 * لا نقرأ عناصر المكتبة هنا.
 */
async function readMediaStats(
  collection: 'movies' | 'series',
): Promise<LazyCollectionStats> {
  const [index, rootKeys] = await Promise.all([
    databaseGet<
      Record<
        string,
        { name?: string; count?: number } | number | null
      > | null
    >(INDEX_PATHS[collection], { shallow: 'false' })
      .catch(() => null),

    databaseGet<Record<string, unknown> | null>(
      COLLECTION_PATHS[collection],
      { shallow: 'true' },
    ),
  ]);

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
    .sort((a, b) => a.name.localeCompare(b.name));

  const total = categories.length
    ? categories.reduce(
        (sum, category) => sum + category.count,
        0,
      )
    : countKeys(rootKeys);

  // إذا لم يوجد الفهرس، نظهر العدد الكلي فقط.
  // لا نخترع أسماء فئات أو أعداداً غير دقيقة.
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
 * إحصائيات المكتبة الثلاث دون تنزيل عناصرها.
 */
export async function readLazyCatalogStats(): Promise<LazyCatalogStats> {
  const [channels, movies, series] = await Promise.all([
    readChannelStats(),
    readMediaStats('movies'),
    readMediaStats('series'),
  ]);

  return {
    channels,
    movies,
    series,
  };
}

/**
 * تحميل فئة القنوات المختارة فقط.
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

  const entries = Object.entries(payload ?? {})
    .filter(([, value]) => isObject(value))
    .sort((a, b) => numericSort([a[0], b[0]]).indexOf(a[0]) -
      numericSort([a[0], b[0]]).indexOf(b[0]));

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
 * تحميل فئة أفلام أو مسلسلات اعتماداً على فهرس IDs.
 *
 * بنية الفهرس المطلوبة:
 * catalog_index/movies/items/{categoryId}/{itemId}: true
 * catalog_index/series/items/{categoryId}/{itemId}: true
 */
export async function readLazyMedia(
  collection: 'movies' | 'series',
  categoryId: string,
  limit = 30,
  cursor?: string,
): Promise<LazyPage<Record<string, unknown>>> {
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

  let ids = numericSort(
    Object.keys(idsPayload ?? {}).filter(
      (id) => idsPayload?.[id] === true,
    ),
  );

  if (cursor) {
    ids = ids.filter((id) => id !== cursor);
  }

  const hasMore = ids.length > limit;
  const selectedIds = ids.slice(0, limit);

  const path = COLLECTION_PATHS[collection];

  const items = await Promise.all(
    selectedIds.map(async (id) => {
      const item = await databaseGet<
        Record<string, unknown> | null
      >(`${path}/${id}`);

      return item
        ? { id, ...item }
        : null;
    }),
  );

  return {
    items: items.filter(
      (item): item is Record<string, unknown> =>
        item !== null,
    ),
    nextCursor: selectedIds.at(-1),
    hasMore,
  };
}
