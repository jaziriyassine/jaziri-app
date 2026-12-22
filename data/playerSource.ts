
import {
  getXtreamConfig,
  readItem,
  readXtreamConfig,
} from '@/data/firebase';

import { buildXtreamEpisodeUrl } from '@/utils/xtream';

type FirebaseRecord = Record<string, unknown>;

function isRecord(value: unknown): value is FirebaseRecord {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function getString(
  record: FirebaseRecord,
  keys: string[],
): string {
  for (const key of keys) {
    const value = record[key];

    if (
      typeof value === 'string' &&
      value.trim().length > 0
    ) {
      return value.trim();
    }
  }

  return '';
}

function findEpisodeRecord(
  value: unknown,
  episodeId: string,
  depth = 0,
): FirebaseRecord | undefined {
  if (depth > 12 || value == null) {
    return undefined;
  }

  if (Array.isArray(value)) {
    for (const child of value) {
      const found = findEpisodeRecord(
        child,
        episodeId,
        depth + 1,
      );

      if (found) return found;
    }

    return undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const id = value.id;

  const matchesId =
    (typeof id === 'string' ||
      typeof id === 'number') &&
    String(id) === episodeId;

  if (
    matchesId &&
    (
      typeof value.container_extension === 'string' ||
      typeof value.video_url === 'string' ||
      typeof value.stream_url === 'string' ||
      typeof value.direct_source === 'string'
    )
  ) {
    return value;
  }

  for (const field of ['episodes', 'seasons']) {
    const found = findEpisodeRecord(
      value[field],
      episodeId,
      depth + 1,
    );

    if (found) return found;
  }

  for (const [key, child] of Object.entries(value)) {
    if (
      key === 'info' ||
      key === 'episodes' ||
      key === 'seasons'
    ) {
      continue;
    }

    if (
      !isRecord(child) &&
      !Array.isArray(child)
    ) {
      continue;
    }

    const found = findEpisodeRecord(
      child,
      episodeId,
      depth + 1,
    );

    if (found) return found;
  }

  return undefined;
}

export async function refreshMovieSource(
  movieId: string,
): Promise<string | null> {
  if (!movieId.trim()) {
    return null;
  }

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
    console.warn(
      '[PlayerSource] Movie refresh failed:',
      error,
    );

    return null;
  }
}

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
      // الاستمرار باستخدام إعدادات Xtream المتاحة محليًا.
    }

    const episodeRecordId = episode.id;

    const generatedUrl = buildXtreamEpisodeUrl({
      ...config,

      episode_id:
        typeof episodeRecordId === 'string' ||
        typeof episodeRecordId === 'number'
          ? episodeRecordId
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
    console.warn(
      '[PlayerSource] Episode refresh failed:',
      error,
    );

    return null;
  }
}


/**
 * Rebuilds an Xtream live URL from the current server credentials.
 * The existing URL is used only to identify the stream id and extension;
 * credentials are always read from the app's current Xtream configuration.
 */
export async function refreshLiveChannelSource(
  currentUrl: string,
): Promise<string | null> {
  if (!currentUrl?.trim()) return null;

  try {
    const parsed = new URL(currentUrl.trim());
    const match = parsed.pathname.match(
      /\/(?:live)\/[^/]+\/[^/]+\/(\d+)(?:\.([a-z0-9]+))?\/?$/i,
    );

    if (!match) return null;

    let config = getXtreamConfig();
    try {
      config = await readXtreamConfig();
    } catch {
      // Keep the locally available config when the network read fails.
    }

    const server = String(config.server_url ?? '').trim().replace(/\/+$/, '');
    const username = String(config.username ?? '').trim();
    const password = String(config.password ?? '').trim();

    if (!server || !username || !password) return null;

    const serverUrl = new URL(server);
    if (!['http:', 'https:'].includes(serverUrl.protocol)) return null;

    const streamId = match[1];
    const extension = (match[2] || 'ts').toLowerCase();

    return `${server}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${streamId}.${extension}`;
  } catch {
    return null;
  }
}
