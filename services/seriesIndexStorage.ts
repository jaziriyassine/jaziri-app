
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  firebaseConfig,
  isFirebaseConfigured,
} from '@/config/firebase';

import { getAuthToken } from '@/data/firebaseAuth';

const PROGRESS_KEY =
  'jaziri-series-index-progress-v2';

const TEMP_PATH = 'catalog_index/series_build';
const FINAL_PATH = 'catalog_index/series';

const COPY_PAGE_SIZE = 400;

export type SeriesIndexProgress = {
  runId: string;
  processedIds: string[];
  startedAt: number;
};

export type SeriesIndexBatchItem = {
  id: string;
  categoryIds: string[];
  genre: string;
};

function encodePath(path: string): string {
  return path
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}

function decodeTokenPayload(
  token: string,
): Record<string, unknown> {
  const parts = token.split('.');

  if (parts.length !== 3) {
    throw new Error('رمز Firebase غير صالح.');
  }

  const base64 = parts[1]
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const padded = base64.padEnd(
    Math.ceil(base64.length / 4) * 4,
    '=',
  );

  const binary = atob(padded);

  const bytes = Uint8Array.from(
    binary,
    (char) => char.charCodeAt(0),
  );

  return JSON.parse(
    new TextDecoder().decode(bytes),
  ) as Record<string, unknown>;
}

/**
 * يجب أن يحمل المستخدم Custom Claim باسم admin=true.
 * لا يمكن منح هذه الصلاحية من التطبيق نفسه.
 */
export async function assertSeriesIndexerAdmin(): Promise<string> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  const token = await getAuthToken();

  if (!token) {
    throw new Error(
      'لم يتم تسجيل الدخول إلى Firebase.',
    );
  }

  const claims = decodeTokenPayload(token);

  if (claims.admin !== true) {
    throw new Error(
      'حسابك لا يملك صلاحية المدير (admin=true).',
    );
  }

  return token;
}

async function request<T>(
  path: string,
  method: 'GET' | 'PATCH' | 'PUT' | 'DELETE',
  body?: unknown,
  params: Record<string, string> = {},
): Promise<T> {
  const token = await assertSeriesIndexerAdmin();

  // Firebase ID tokens for Realtime Database REST must be passed as auth=.
  const query = new URLSearchParams({
    ...params,
    auth: token,
  }).toString();
  const url =
    `${firebaseConfig.databaseUrl}/` +
    `${encodePath(path)}.json?${query}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal: controller.signal,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(
      `Firebase ${response.status}: ${await response.text()}`,
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  const text = await response.text();

  return (
    text ? JSON.parse(text) : null
  ) as T;
}

function isValidFirebaseKey(key: string): boolean {
  return (
    key.length > 0 &&
    !/[.#$[\]/]/.test(key)
  );
}

export async function loadProgress(): Promise<SeriesIndexProgress | null> {
  const raw = await AsyncStorage.getItem(
    PROGRESS_KEY,
  );

  if (!raw) return null;

  try {
    const parsed = JSON.parse(
      raw,
    ) as SeriesIndexProgress;

    if (
      !Array.isArray(parsed.processedIds) ||
      typeof parsed.runId !== 'string'
    ) {
      throw new Error('Invalid progress');
    }

    return parsed;
  } catch {
    await AsyncStorage.removeItem(PROGRESS_KEY);
    return null;
  }
}

export async function saveProgress(
  progress: SeriesIndexProgress,
): Promise<void> {
  await AsyncStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify(progress),
  );
}

export async function clearProgress(): Promise<void> {
  await AsyncStorage.removeItem(PROGRESS_KEY);
}

/**
 * حفظ دفعة في مساحة البناء المؤقتة.
 */
export async function saveSeriesBatch(
  items: SeriesIndexBatchItem[],
): Promise<void> {
  if (items.length === 0) return;

  const stagedItems: Record<
    string,
    Record<string, true>
  > = {};

  const stagedNames: Record<string, string> = {};

  for (const item of items) {
    if (!isValidFirebaseKey(item.id)) {
      continue;
    }

    for (const rawCategoryId of item.categoryIds) {
      const categoryId = String(
        rawCategoryId,
      ).trim();

      if (!isValidFirebaseKey(categoryId)) {
        continue;
      }

      stagedItems[categoryId] ??= {};

      stagedItems[categoryId][item.id] = true;

      if (!stagedNames[categoryId]) {
        stagedNames[categoryId] =
          item.genre.trim() || categoryId;
      }
    }
  }

  if (Object.keys(stagedItems).length === 0) {
    return;
  }

  await request(
    TEMP_PATH,
    'PATCH',
    {
      items: stagedItems,
      names: stagedNames,
    },
  );
}

/**
 * نشر الفهرس من البناء المؤقت.
 *
 * يتم نسخ IDs على صفحات صغيرة لتجنب طلب واحد ضخم.
 */
export async function publishSeriesIndex(
  totalSeries: number,
): Promise<{
  categories: number;
  series: number;
}> {
  const stagedNames = await request<
    Record<string, string> | null
  >(`${TEMP_PATH}/names`, 'GET');

  if (
    !stagedNames ||
    Object.keys(stagedNames).length === 0
  ) {
    throw new Error(
      'لا توجد بيانات مؤقتة لنشر الفهرس.',
    );
  }

  const categoryIds = Object.keys(
    stagedNames,
  ).sort((a, b) => a.localeCompare(b));

  const previousCategories = await request<
    Record<string, unknown> | null
  >(
    `${FINAL_PATH}/categories`,
    'GET',
    undefined,
    { shallow: 'true' },
  );

  // إزالة الفئات القديمة التي لم تعد موجودة.
  for (const oldId of Object.keys(
    previousCategories ?? {},
  )) {
    if (
      !Object.prototype.hasOwnProperty.call(
        stagedNames,
        oldId,
      )
    ) {
      await request(
        `${FINAL_PATH}/items/${encodeURIComponent(oldId)}`,
        'DELETE',
      );
    }
  }

  const categories: Record<
    string,
    { name: string; count: number }
  > = {};

  for (const categoryId of categoryIds) {
    // تنظيف بيانات الفئة السابقة قبل نسخ النسخة الجديدة.
    await request(
      `${FINAL_PATH}/items/${encodeURIComponent(categoryId)}`,
      'DELETE',
    );

    let cursor: string | undefined;
    let count = 0;

    while (true) {
      const params: Record<string, string> = {
        orderBy: '"$key"',
        limitToFirst: String(COPY_PAGE_SIZE),
      };

      if (cursor !== undefined) {
        params.startAt = JSON.stringify(cursor);
      }

      const page = await request<
        Record<string, boolean | null> | null
      >(
        `${TEMP_PATH}/items/${encodeURIComponent(categoryId)}`,
        'GET',
        undefined,
        params,
      );

      // يجب الحفاظ على ترتيب مفاتيح Firebase نفسه.
      const ids = Object.keys(page ?? {})
        .filter(
          (id) =>
            page?.[id] === true &&
            id !== cursor,
        );

      if (ids.length === 0) {
        break;
      }

      const patch: Record<string, true> = {};

      for (const id of ids) {
        patch[id] = true;
      }

      await request(
        `${FINAL_PATH}/items/${encodeURIComponent(categoryId)}`,
        'PATCH',
        patch,
      );

      count += ids.length;
      cursor = ids[ids.length - 1];

      if (ids.length < COPY_PAGE_SIZE) {
        break;
      }
    }

    categories[categoryId] = {
      name:
        String(stagedNames[categoryId] || categoryId),
      count,
    };
  }

  // نشر بيانات الفئات والعدد بعد اكتمال نسخ عناصرها.
  await request(
    `${FINAL_PATH}/categories`,
    'PUT',
    categories,
  );

  await request(
    `${FINAL_PATH}/total`,
    'PUT',
    totalSeries,
  );

  await request(TEMP_PATH, 'DELETE');

  return {
    categories: categoryIds.length,
    series: totalSeries,
  };
}
