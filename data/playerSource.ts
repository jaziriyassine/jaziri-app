
import {
  getXtreamConfig,
  readItem,
  readXtreamConfig,
} from '@/data/firebase';

import { buildXtreamEpisodeUrl } from '@/utils/xtream';

type FirebaseRecord = Record<string, unknown>;

function isRecord(value: unknown): value is FirebaseRecord {
  return Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value);
}

function getString(
  record: FirebaseRecord,
  keys: string[],
): string {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

function findEpisodeRecord(
  value: unknown,
  episodeId: string,
  key?: string,
  depth = 0,
): FirebaseRecord | undefined {
  if (depth > 10 || value == null) {
    return undefined;
  }

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = findEpisodeRecord(
        value[index],
        episodeId,
        String(index),
        depth + 1,
      );

      if (found) return found;
    }

    return undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const recordId =
    recordIdString(value.id) || key || '';

  const hasEpisodeData =
    typeof value.video_url === 'string' ||
    typeof value.stream_url === 'string' ||
    typeof value.direct_source === 'string' ||
    typeof value.container_extension === 'string';

  if (recordId === episodeId && hasEpisodeData) {
    return value;
  }

  // بيانات المسلسلات في المشروع تأتي عبر seasons أو episodes.
  for (const field of ['episodes', 'seasons'] as const) {
    const child = value[field];

    if (child == null) continue;

    const found = findEpisodeRecord(
      child,
      episodeId,
      undefined,
      depth + 1,
    );

    if (found) return found;
  }

  // دعم الحلقات المحفوظة ككائنات ذات مفاتيح رقمية.
  for (const [childKey, child] of Object.entries(value)) {
    if (childKey === 'info') continue;
    if (childKey === 'episodes' || childKey === 'seasons') {
      continue;
    }

    if (!isRecord(child) && !Array.isArray(child)) {
      continue;
    }

    const found = findEpisodeRecord(
      child,
      episodeId,
      childKey,
      depth + 1,
    );

    if (found) return found;
  }

  return undefined;
}

function recordIdString(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }

  return '';
}

/**
 * إعادة قراءة رابط الفيلم من Firebase.
 */
export async function refreshMovieSource(
  movieId: string,
): Promise<string | null> {
  if (!movieId.trim()) return null;

  try {
    const movie = await readItem<FirebaseRecord>(
      `movies/${movieId}`,
    );

    if (!movie || !isRecord(movie)) {
      return null;
    }

    const url = getString(movie, [
      'video_url',
      'stream_url',
    ]);

    return url || null;
  } catch (error) {
    console.warn('Movie source refresh failed:', error);
    return null;
  }
}

/**
 * إعادة بناء رابط حلقة Xtream من بياناتها الحالية.
 * إذا تعذر بناء رابط Xtream، نستخدم الرابط المباشر المحفوظ.
 */
export async function refreshEpisodeSource(
  seriesId: string,
  episodeId: string,
): Promise<string | null> {
  if (!seriesId.trim() || !episodeId.trim()) {
    return null;
  }

  try {
    const series = await readItem<FirebaseRecord>(
      `series_full_details/${seriesId}`,
    );

    if (!series || !isRecord(series)) {
      return null;
    }

    const episode = findEpisodeRecord(
      series,
      episodeId,
    );

    if (!episode) {
      return null;
    }

    let config = getXtreamConfig();

    try {
      config = await readXtreamConfig();
    } catch {
      // نستخدم آخر إعداد Xtream متاح محليًا.
    }

    const generatedUrl = buildXtreamEpisodeUrl({
      ...config,
      episode_id:
        typeof episode.id === 'string' ||
        typeof episode.id === 'number'
          ? episode.id
          : undefined,
      extension:
        typeof episode.container_extension === 'string'
          ? episode.container_extension
          : undefined,
    });

    if (generatedUrl) {
      return generatedUrl;
    }

    const directUrl = getString(episode, [
      'video_url',
      'stream_url',
      'direct_source',
    ]);

    return directUrl || null;
  } catch (error) {
    console.warn('Episode source refresh failed:', error);
    return null;
  }
}
