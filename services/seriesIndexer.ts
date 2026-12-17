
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
  title?: string;
  category_id?: string | number;
  category_ids?: Array<string | number> | Record<string, unknown>;
  genre?: string;
};

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function databaseGet<T>(path: string): Promise<T> {
  const token = await getAuthToken();

  const response = await fetch(
    `${firebaseConfig.databaseUrl}/${encodePath(path)}.json?auth=${encodeURIComponent(token)}`,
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
      .filter((value) => value !== null && value !== undefined)
      .map(String);
  } else if (
    info.category_ids &&
    typeof info.category_ids === 'object'
  ) {
    ids = Object.keys(info.category_ids);
  }

  if (ids.length === 0 && info.category_id !== undefined) {
    ids = [String(info.category_id)];
  }

  if (ids.length === 0) {
    ids = ['uncategorized'];
  }

  return [...new Set(ids.filter(Boolean))];
}

async function readSeriesInfo(
  id: string,
): Promise<SeriesIndexBatchItem> {
  const info = await databaseGet<SeriesInfo | null>(
    `${ROOT_PATH}/${id}/info`,
  );

  if (!info || typeof info !== 'object') {
    throw new Error(`لا توجد معلومات للمسلسل ${id}.`);
  }

  return {
    id,
    categoryIds: normalizeCategoryIds(info),
    genre:
      typeof info.genre === 'string' && info.genre.trim()
        ? info.genre.trim()
        : typeof info.name === 'string' && info.name.trim()
          ? info.name.trim()
          : 'غير مصنف',
  };
}

async function readSeriesIds(): Promise<string[]> {
  const keys = await databaseGet<
    Record<string, unknown> | null
  >(ROOT_PATH + '?shallow=true');

  if (!keys || typeof keys !== 'object') {
    return [];
  }

  return Object.keys(keys).sort((a, b) => {
    const left = Number(a);
    const right = Number(b);

    if (Number.isFinite(left) && Number.isFinite(right)) {
      return left - right;
    }

    return a.localeCompare(b);
  });
}

function createRunId(): string {
  return `series-${Date.now()}`;
}

export async function runSeriesIndexer(
  onProgress?: (status: SeriesIndexerStatus) => void,
): Promise<SeriesIndexerStatus> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase غير مهيأ.');
  }

  await assertSeriesIndexerAdmin();

  const ids = await readSeriesIds();

  if (ids.length === 0) {
    throw new Error('لم يتم العثور على أي مسلسل.');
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

  const processed = new Set(progress.processedIds);
  const remaining = ids.filter((id) => !processed.has(id));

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

    if (validItems.length > 0) {
      await saveSeriesBatch(validItems);
    }

    // لا نسجل إلا المعرفات التي نجحت كتابتها.
    for (const id of successfulIds) {
      processed.add(id);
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

  // لا ننشر الفهرس إذا فشلت قراءة بعض المسلسلات.
  // يمكن تشغيل العملية مجددًا، وستعيد محاولة الفاشل فقط.
  if (failed > 0 || processed.size < ids.length) {
    return {
      total: ids.length,
      processed: processed.size,
      failed,
      categories: 0,
      completed: false,
    };
  }

  const published = await publishSeriesIndex();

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
