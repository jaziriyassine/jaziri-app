
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';
import { getAuthToken } from '@/data/firebaseAuth';

const PROGRESS_KEY = 'jaziri-series-index-progress-v1';
const TEMP_PATH = 'catalog_index/series_build';
const FINAL_PATH = 'catalog_index/series';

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
  return path.split('/').map(encodeURIComponent).join('/');
}

function decodeTokenPayload(token: string): Record<string, unknown> {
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
  const bytes = Uint8Array.from(binary, (char) =>
    char.charCodeAt(0),
  );

  return JSON.parse(
    new TextDecoder().decode(bytes),
  ) as Record<string, unknown>;
}

/**
 * يجب أن يحمل المستخدم Custom Claim باسم admin=true.
 * قواعد Firebase يجب أن تتحقق من claim نفسها أيضًا.
 */
export async function assertSeriesIndexerAdmin(): Promise<string> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  const token = await getAuthToken();

  if (!token) {
    throw new Error('لم يتم تسجيل الدخول إلى Firebase.');
  }

  const claims = decodeTokenPayload(token);

  if (claims.admin !== true) {
    throw new Error(
      'ليس لديك صلاحية المدير لتشغيل فهرسة المسلسلات.',
    );
  }

  return token;
}

async function request<T>(
  path: string,
  method: 'GET' | 'PATCH' | 'PUT' | 'DELETE',
  body?: unknown,
): Promise<T> {
  const token = await assertSeriesIndexerAdmin();

  const url =
    `${firebaseConfig.databaseUrl}/${encodePath(path)}.json` +
    `?auth=${encodeURIComponent(token)}`;

  const response = await fetch(url, {
    method,
    headers: body
      ? { 'Content-Type': 'application/json' }
      : undefined,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Firebase ${response.status}: ${detail}`,
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

export async function loadProgress(): Promise<SeriesIndexProgress | null> {
  const raw = await AsyncStorage.getItem(PROGRESS_KEY);

  if (!raw) return null;

  try {
    return JSON.parse(raw) as SeriesIndexProgress;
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
 * تخزين دفعة في مساحة مؤقتة.
 * استخدام PATCH يجعل إعادة إرسال الدفعة آمنًا؛
 * فالمعرّفات تحفظ بقيمة true ولا تتكرر.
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
    for (const categoryId of item.categoryIds) {
      if (!stagedItems[categoryId]) {
        stagedItems[categoryId] = {};
      }

      stagedItems[categoryId][item.id] = true;

      if (!stagedNames[categoryId]) {
        stagedNames[categoryId] =
          item.genre.trim() || 'غير مصنف';
      }
    }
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
 * نشر الفهرس النهائي بعد اكتمال جميع الدفعات.
 * نحسب الأعداد من IDs الفعلية، لا بجمع عدادات قد تتكرر.
 */
export async function publishSeriesIndex(): Promise<{
  categories: number;
  series: number;
}> {
  const staged = await request<{
    items?: Record<string, Record<string, boolean> | null>;
    names?: Record<string, string>;
  } | null>(TEMP_PATH, 'GET');

  if (!staged?.items) {
    throw new Error('لا توجد بيانات مؤقتة لنشر الفهرس.');
  }

  const categories: Record<
    string,
    { name: string; count: number }
  > = {};

  let totalSeries = 0;
  const uniqueSeries = new Set<string>();

  for (const [categoryId, rawItems] of Object.entries(
    staged.items,
  )) {
    const itemIds = Object.keys(rawItems ?? {}).filter(
      (id) => rawItems?.[id] === true,
    );

    categories[categoryId] = {
      name:
        staged.names?.[categoryId]?.trim() ||
        categoryId,
      count: itemIds.length,
    };

    itemIds.forEach((id) => uniqueSeries.add(id));
  }

  totalSeries = uniqueSeries.size;

  await request(FINAL_PATH, 'PUT', {
    total: totalSeries,
    categories,
    items: staged.items,
  });

  await request(TEMP_PATH, 'DELETE');

  return {
    categories: Object.keys(categories).length,
    series: totalSeries,
  };
}
