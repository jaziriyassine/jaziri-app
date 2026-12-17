
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';
import { getAuthToken } from '@/data/firebaseAuth';

import {
  assertSeriesIndexerAdmin,
  clearProgress,
  loadProgress,
  publishSeriesIndex,
  saveProgress,
  saveSeriesBatch,
  type SeriesIndexBatchItem,
  type SeriesIndexProgress,
} from '@/services/seriesIndexStorage';

const ROOT_PATH = 'series_full_details';
const BATCH_SIZE = 50;
const PARALLEL_READS = 8;

export type SeriesIndexerStatus = {
  total: number;
  processed: number;
  failed: number;
  categories: number;
  completed: boolean;
};

type SeriesInfo = {
  name?: string;
  category_id?: string | number;
  category_ids?: Array<string | number> | Record<string, unknown>;
  genre?: string;
};

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function databaseGet<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('لم يتم تسجيل الدخول إلى Firebase.');
  }

  const query = new URLSearchParams({
    ...params,
    auth: token,
  });

  const response = await fetch(
    `${firebaseConfig.databaseUrl}/${encodePath(path)}.json?${query.toString()}`,
  );

  if (!response.ok) {
    throw new Error(
      `Firebase ${response.status}: ${await response.text()}`,
    );
  }

  return (await response.json()) as T;
}

function normalizeCategoryIds(info: SeriesInfo): string[] {
  let ids: string[] = [];

  if (Array.isArray(info.category_ids)) {
    ids = info.category_ids
      .filter(
        (value) =>
          value !== null && value !== undefined,
      )
      .map(String);
  } else if (
    info.category_ids &&
    typeof info.category_ids === 'object'
  ) {
    ids = Object.keys(info.category_ids);
  }

  if (
    ids.length === 0 &&
    info.category_id !== undefined
  ) {
    ids = [String(info.category_id)];
  }

  if (ids.length === 0) {
    ids = ['uncategorized'];
  }

  return [
    ...new Set(
      ids
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
}

async function readSeriesInfo(
  id: string,
): Promise<SeriesIndexBatchItem> {
  // قراءة info فقط، دون episodes أو الصور.
  const info = await databaseGet<SeriesInfo | null>(
    `${ROOT_PATH}/${id}/info`,
  );

  if (!info || typeof info !== 'object') {
    throw new Error(
      `لا توجد معلومات للمسلسل ${id}.`,
    );
  }

  return {
    id,
    categoryIds: normalizeCategoryIds(info),
    genre:
      typeof info.genre === 'string' &&
      info.genre.trim()
        ? info.genre.trim()
        : 'غير مصنف',
  };
}

async function readSeriesIds(): Promise<string[]> {
  // shallow=true معامل مستقل، وليس جزءًا من المسار.
  const keys = await databaseGet<
    Record<string, unknown> | null
  >(ROOT_PATH, {
    shallow: 'true',
  });

  if (!keys || typeof keys !== 'object') {
    return [];
  }

  // لا نعيد ترتيب المفاتيح هنا؛ نحتفظ بترتيب Firebase.
  return Object.keys(keys);
}

function createRunId(): string {
  return `series-${Date.now()}`;
}

export async function runSeriesIndexer(
  onProgress?: (
    status: SeriesIndexerStatus,
  ) => void,
): Promise<SeriesIndexerStatus> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  await assertSeriesIndexerAdmin();

  const ids = await readSeriesIds();

  if (ids.length === 0) {
    throw new Error(
      'لم يتم العثور على أي مسلسل.',
    );
  }

  let progress: SeriesIndexProgress | null =
    await loadProgress();

  if (!progress) {
    progress = {
      runId: createRunId(),
      processedIds: [],
      startedAt: Date.now(),
    };

    await saveProgress(progress);
  }

  const processed = new Set(
    progress.processedIds,
  );

  const remaining = ids.filter(
    (id) => !processed.has(id),
  );

  let failed = 0;

  onProgress?.({
    total: ids.length,
    processed: processed.size,
    failed,
    categories: 0,
    completed: false,
  });

  for (
    let offset = 0;
    offset < remaining.length;
    offset += BATCH_SIZE
  ) {
    const batchIds = remaining.slice(
      offset,
      offset + BATCH_SIZE,
    );

    const validItems: SeriesIndexBatchItem[] = [];
    const successfulIds: string[] = [];

    for (
      let start = 0;
      start < batchIds.length;
      start += PARALLEL_READS
    ) {
      const group = batchIds.slice(
        start,
        start + PARALLEL_READS,
      );

      const results = await Promise.allSettled(
        group.map((id) => readSeriesInfo(id)),
      );

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          validItems.push(result.value);
          successfulIds.push(group[index]);
        } else {
          failed += 1;
        }
      });
    }

    // لا نسجل أي معرف كمكتمل قبل نجاح حفظ الدفعة.
    if (validItems.length > 0) {
      await saveSeriesBatch(validItems);

      successfulIds.forEach((id) => {
        processed.add(id);
      });
    }

    progress = {
      ...progress,
      processedIds: [...processed],
    };

    await saveProgress(progress);

    onProgress?.({
      total: ids.length,
      processed: processed.size,
      failed,
      categories: 0,
      completed: false,
    });
  }

  // لا ننشر الفهرس إذا بقيت أي قراءة فاشلة.
  if (
    failed > 0 ||
    processed.size < ids.length
  ) {
    return {
      total: ids.length,
      processed: processed.size,
      failed,
      categories: 0,
      completed: false,
    };
  }

  const published = await publishSeriesIndex(
    ids.length,
  );

  await clearProgress();

  const finalStatus: SeriesIndexerStatus = {
    total: ids.length,
    processed: processed.size,
    failed: 0,
    categories: published.categories,
    completed: true,
  };

  onProgress?.(finalStatus);

  return finalStatus;
}

export async function getSeriesIndexerProgress() {
  return loadProgress();
}
