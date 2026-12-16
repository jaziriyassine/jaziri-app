import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';
import type { Channel, Movie, Series, Season, Episode } from '@/data/catalog';
import { buildXtreamEpisodeUrl, loadXtreamConfig, type XtreamConfig } from '@/utils/xtream';

let authToken = '';
let xtreamConfig = loadXtreamConfig({
  server_url: process.env.EXPO_PUBLIC_XTREAM_SERVER_URL,
  username: process.env.EXPO_PUBLIC_XTREAM_USERNAME,
  password: process.env.EXPO_PUBLIC_XTREAM_PASSWORD,
});

const encodePath = (path: string): string =>
  path.split('/').map((part) => encodeURIComponent(part)).join('/');

const withQuery = (url: string, params: Record<string, string>): string => {
  const search = new URLSearchParams(params);
  return `${url}?${search.toString()}`;
};

const fetchWithTimeout = async (url: string, options?: RequestInit, timeoutMs = 15000): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

export const signInAnonymously = async (): Promise<void> => {
  if (!isFirebaseConfigured() || !firebaseConfig.apiKey) return;
  const response = await fetchWithTimeout(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) },
  );
  if (!response.ok) throw new Error('تعذر الاتصال بخدمة Firebase Authentication.');
  const payload = (await response.json()) as { idToken?: string };
  if (!payload.idToken) throw new Error('لم تُرجع Firebase جلسة مصادقة صالحة.');
  authToken = payload.idToken;
};

const databaseRequest = async <T>(path: string, params: Record<string, string> = {}, timeoutMs = 15000): Promise<T> => {
  if (!isFirebaseConfigured()) throw new Error('Firebase غير مهيأ بعد.');
  const query: Record<string, string> = { ...params };
  if (authToken) query.auth = authToken;
  const response = await fetchWithTimeout(withQuery(`${firebaseConfig.databaseUrl}/${encodePath(path)}.json`, query), undefined, timeoutMs);
  if (!response.ok) {
    const detail = await response.text();
    let providerMessage = '';
    try {
      const payload = JSON.parse(detail) as { error?: string };
      providerMessage = payload.error ? ` ${payload.error}` : '';
    } catch {
      providerMessage = '';
    }
    throw new Error(`Firebase أعادت رمز الخطأ ${response.status}.${providerMessage}`);
  }
  return (await response.json()) as T;
};

const toArray = <T extends object>(payload: Record<string, T | null> | Array<T | null> | null): Array<T & { id: string }> => {
  const entries = Array.isArray(payload)
    ? payload.map((value, index) => [String(index), value] as const)
    : Object.entries(payload ?? {});
  return entries.flatMap(([id, value]) =>
    value && typeof value === 'object' ? [{ id, ...value } as T & { id: string }] : [],
  );
};

type CategoryRecord = { name?: unknown };

export type CodeRecord = {
  active?: boolean;
  expiry_date?: string;
  device_id?: string;
  // حقول قديمة تُقرأ للتوافق مع الأكواد التي سبق إعدادها.
  activated?: boolean;
  activation_date?: number;
  duration_days?: number;
};

// أكواد الاشتراك موجودة في app_config/{code} حسب بنية Firebase الموثقة.
// يدعم السجل القديم true/false والسجل الحديث الذي يحتوي active/expiry_date/device_id.
export const readCode = async (code: string): Promise<CodeRecord | null> => {
  const payload = await databaseRequest<boolean | CodeRecord | null>(`app_config/${code}`);
  if (payload === null || payload === false) return payload === false ? { active: false } : null;
  if (payload === true) return { active: true };
  if (typeof payload !== 'object' || Array.isArray(payload)) return null;
  return payload;
};

export const readCategoryNames = async (): Promise<Record<string, string>> => {
  const payload = await databaseRequest<Record<string, CategoryRecord | null> | null>('categories');
  return Object.fromEntries(
    Object.entries(payload ?? {}).map(([id, value]) => [
      id,
      value && typeof value.name === 'string' && value.name.trim() ? value.name.trim() : id,
    ]),
  );
};

export const readXtreamConfig = async (): Promise<XtreamConfig> => {
  const payload = await databaseRequest<Record<string, unknown>>('app_config/xtream');
  xtreamConfig = loadXtreamConfig(payload, xtreamConfig);
  return xtreamConfig;
};

// يرجع آخر إعدادات Xtream معروفة بدون طلب شبكة جديد (تُستعمل لـEPG داخل المشغل).
export const getXtreamConfig = (): XtreamConfig => xtreamConfig;

// v2: مفتاح جديد لتجاوز أي صف كاش كبير مخزّن سابقًا تحت "jaziri-cache:" وكان يسبب
// خطأ "Row too big to fit into CursorWindow" عند القراءة على أندرويد (AsyncStorage يعتمد SQLite).
const CACHE_KEY_PREFIX = 'jaziri-cache-v2:';
// أقصى حجم (بالبايت تقريبًا) نقبل تخزينه في صف واحد؛ نبقى بهامش أمان بعيد عن حد CursorWindow (~2MB).
const MAX_CACHE_PAYLOAD_BYTES = 500_000;

const readCache = async (cacheKey: string): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(`${CACHE_KEY_PREFIX}${cacheKey}`);
  } catch {
    // صف كاش فاسد أو كبير جدًا: نتجاهله بدل ما نطيح التطبيق بالكامل.
    return null;
  }
};

const writeCache = async (cacheKey: string, payload: unknown): Promise<void> => {
  try {
    const serialized = JSON.stringify(payload ?? {});
    if (serialized.length > MAX_CACHE_PAYLOAD_BYTES) {
      // الحزمة كبيرة برشا باش تتخزن في صف واحد بأمان؛ نخليها في الذاكرة فقط.
      return;
    }
    await AsyncStorage.setItem(`${CACHE_KEY_PREFIX}${cacheKey}`, serialized);
  } catch {
    // Large catalog responses should remain in memory instead of blocking the UI on cache limits.
  }
};

export const readCollection = async <T extends object>(path: string, limit?: number, startAt?: string): Promise<Array<T & { id: string }>> => {
  const cacheKey = `${path}|limit=${limit ?? 'all'}|startAt=${startAt ?? ''}`;
  const cached = await readCache(cacheKey);
  try {
    const payload = await databaseRequest<Record<string, T | null> | Array<T | null>>(path, {
      orderBy: '"$key"',
      ...(limit ? { limitToFirst: String(limit) } : {}),
      ...(startAt ? { startAt: JSON.stringify(startAt) } : {}),
    }, limit ? 15000 : 60000);
    if (limit) {
      await writeCache(cacheKey, payload);
    }
    return toArray(payload);
  } catch (error) {
    if (cached) return toArray(JSON.parse(cached) as Record<string, T>);
    throw error;
  }
};

export const readItem = async <T>(path: string): Promise<T | null> => databaseRequest<T | null>(path);

type ChannelPage = {
  channels: Channel[];
  categories: string[];
  nextCategory?: string;
  hasMoreCategories: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const numericKeySort = (keys: string[]): string[] =>
  keys.sort((a, b) => {
    const left = Number(a);
    const right = Number(b);
    return Number.isFinite(left) && Number.isFinite(right) ? left - right : a.localeCompare(b);
  });

/**
 * Supports both the legacy layout:
 * channels_by_category/{categoryId}/{channelId}
 * and the imported JSON layout:
 * channels_by_category/categories/{index}/{name,count,channels[]}.
 *
 * The JSON layout is paged at channel level so the 8k-channel category is
 * never downloaded in one request.
 */
export const readChannelsByCategory = async (
  limitCategories?: number,
  startAt?: string,
  categoryNames: Record<string, string> = {},
): Promise<ChannelPage> => {
  const rootKeys = await databaseRequest<Record<string, unknown> | null>(
    'channels_by_category',
    { shallow: 'true' },
    15000,
  );

  // New JSON import: { categories: [{ name, count, channels: [...] }], ... }
  if (rootKeys && Object.prototype.hasOwnProperty.call(rootKeys, 'categories')) {
    const categoryKeysPayload = await databaseRequest<Record<string, unknown> | null>(
      'channels_by_category/categories',
      { shallow: 'true' },
      15000,
    );
    const categoryKeys = numericKeySort(Object.keys(categoryKeysPayload ?? {}));
    const pageSize = Math.max(1, limitCategories ?? 200);
    const cursorMatch = startAt?.match(/^json:(\d+):(\d+)$/);
    let categoryPosition = cursorMatch ? Number(cursorMatch[1]) : 0;
    let channelPosition = cursorMatch ? Number(cursorMatch[2]) : 0;
    const channels: Channel[] = [];
    const visitedCategories: string[] = [];

    while (categoryPosition < categoryKeys.length && channels.length < pageSize) {
      const categoryKey = categoryKeys[categoryPosition];
      const [categoryName, channelPayload] = await Promise.all([
        databaseRequest<string | null>(`channels_by_category/categories/${categoryKey}/name`, {}, 15000),
        databaseRequest<Record<string, Record<string, unknown> | null> | Array<Record<string, unknown> | null> | null>(
          `channels_by_category/categories/${categoryKey}/channels`,
          {
            orderBy: '"$key"',
            startAt: JSON.stringify(String(channelPosition)),
            limitToFirst: String(pageSize - channels.length + 1),
          },
          30000,
        ),
      ]);

      const entries = Array.isArray(channelPayload)
        ? channelPayload.map((item, index) => [String(index), item] as const)
        : Object.entries(channelPayload ?? {});
      const validEntries = entries
        .filter((entry): entry is readonly [string, Record<string, unknown>] => isRecord(entry[1]))
        .sort((a, b) => Number(a[0]) - Number(b[0]));

      const displayCategory = typeof categoryName === 'string' && categoryName.trim()
        ? categoryName.trim()
        : categoryNames[categoryKey] ?? categoryKey;
      if (validEntries.length > 0) visitedCategories.push(categoryKey);

      const remaining = pageSize - channels.length;
      if (validEntries.length > remaining) {
        const selected = validEntries.slice(0, remaining);
        for (const [id, item] of selected) {
          channels.push(mapChannel({
            ...item,
            id: String(item.id ?? id),
            category: displayCategory,
          }));
        }
        const nextChannelPosition = Number(selected[selected.length - 1][0]) + 1;
        return {
          channels,
          categories: visitedCategories,
          nextCategory: `json:${categoryPosition}:${nextChannelPosition}`,
          hasMoreCategories: true,
        };
      }

      for (const [id, item] of validEntries) {
        channels.push(mapChannel({
          ...item,
          id: String(item.id ?? id),
          category: displayCategory,
        }));
      }

      // This category is exhausted. Continue from the next category.
      categoryPosition += 1;
      channelPosition = 0;
    }

    const hasMoreCategories = categoryPosition < categoryKeys.length;
    return {
      channels,
      categories: visitedCategories,
      nextCategory: hasMoreCategories ? `json:${categoryPosition}:0` : undefined,
      hasMoreCategories,
    };
  }

  // Legacy layout: category IDs are direct children of channels_by_category.
  const query: Record<string, string> = { orderBy: '"$key"' };
  if (limitCategories) query.limitToFirst = String(limitCategories + (startAt ? 2 : 1));
  if (startAt) query.startAt = JSON.stringify(startAt);
  const payload = await databaseRequest<Record<string, Record<string, Record<string, unknown>> | null> | null>(
    'channels_by_category', query, 30000,
  );
  let categories = Object.keys(payload ?? {});
  if (startAt && categories[0] === startAt) categories = categories.slice(1);
  const hasMoreCategories = Boolean(limitCategories && categories.length > limitCategories);
  if (limitCategories) categories = categories.slice(0, limitCategories);
  const channels = categories.flatMap((category) =>
    Object.entries(payload?.[category] ?? {}).flatMap(([id, item]) =>
      isRecord(item)
        ? [mapChannel({ ...item, id: String(item.id ?? id), category: categoryNames[category] ?? category })]
        : [],
    ),
  );
  return {
    channels,
    categories,
    nextCategory: categories.at(-1),
    hasMoreCategories,
  };
};

export const mapChannel = (item: Record<string, unknown> & { id: string }): Channel => ({
  id: item.id,
  name: String(item.name ?? item.n ?? item.id),
  logoUrl: typeof item.logo_url === 'string'
    ? item.logo_url
    : typeof item.logo === 'string'
      ? item.logo
      : typeof item.i === 'string'
        ? item.i
        : undefined,
  streamUrl: String(item.stream_url ?? item.url ?? item.u ?? ''),
  category: String(item.category ?? 'أخرى'),
});

export const mapMovie = (item: Record<string, unknown> & { id: string }): Movie => ({
  id: item.id,
  title: String(item.title ?? item.id),
  posterUrl: typeof item.poster_url === 'string' ? item.poster_url : typeof item.poster === 'string' ? item.poster : undefined,
  videoUrl: typeof item.video_url === 'string' ? item.video_url : typeof item.stream_url === 'string' ? item.stream_url : undefined,
  youtubeId: typeof item.youtube_id === 'string' ? item.youtube_id : undefined,
  genre: String(item.genre ?? 'عام'),
  duration: typeof item.duration === 'number' ? item.duration : typeof item.duration === 'string' ? Number(item.duration) || undefined : undefined,
  description: typeof item.description === 'string' ? item.description : undefined,
});

export const mapSeries = (
  item: Record<string, unknown> & { id: string },
  config: XtreamConfig = xtreamConfig,
  // false للقوائم/الشبكات (عرض ملصق فقط، لا حاجة لأي حلقة) — true فقط عند فتح
  // صفحة تفاصيل مسلسل واحد حيث تُستعمل الحلقات فعليًا للتشغيل. تفادي بناء
  // مئات آلاف كائنات الحلقات (regex + تخصيص ذاكرة لكل حلقة) لمجرد عرض شبكة
  // ملصقات هو ما كان يجعل تصفّح المسلسلات بطيئًا جدًا ويجمّد الواجهة.
  includeEpisodes: boolean = true,
): Series => {
  const info = item.info && typeof item.info === 'object' ? item.info as Record<string, unknown> : item;
  const seasonMetadata = Array.isArray(item.seasons) ? item.seasons as Array<Record<string, unknown>> : [];
  const episodeGroups = Array.isArray(item.episodes)
    ? item.episodes as Array<Array<Record<string, unknown>> | null>
    : [];
  const seasonsObject = item.seasons && !Array.isArray(item.seasons) && typeof item.seasons === 'object'
    ? item.seasons as Record<string, { episodes?: Record<string, Record<string, unknown>> }>
    : null;

  const parseDuration = (value: unknown): number | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string') return undefined;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
    const match = value.match(/^(?:(\d+):)?(\d+):(\d+)$/);
    if (!match) return undefined;
    return Number(match[1] ?? 0) * 60 + Number(match[2]) + Number(match[3]) / 60;
  };

  const mapEpisode = (episode: Record<string, unknown>, fallbackNumber: number): Episode => {
    const episodeInfo = episode.info && typeof episode.info === 'object' ? episode.info as Record<string, unknown> : {};
    const number = Number(episode.episode_num ?? fallbackNumber);
    const directUrl = String(episode.video_url ?? episode.stream_url ?? episode.direct_source ?? '');
    const generatedUrl = buildXtreamEpisodeUrl({
      ...config,
      episode_id: typeof episode.id === 'string' || typeof episode.id === 'number' ? episode.id : undefined,
      extension: typeof episode.container_extension === 'string' ? episode.container_extension : undefined,
    });
    return {
      id: String(episode.id ?? `${item.id}-episode-${number}`),
      number,
      title: String(episode.title ?? episodeInfo.name ?? `الحلقة ${number}`),
      videoUrl: directUrl || generatedUrl,
      duration: parseDuration(episode.duration ?? episodeInfo.episode_run_time ?? episodeInfo.duration)
        ?? (typeof episodeInfo.duration_secs === 'number' ? Math.round(episodeInfo.duration_secs / 60) : undefined),
    };
  };

  // بعض المسلسلات في series_full_details ما عندهاش "genre" أو "info" في جذر
  // العنصر؛ التصنيف يكون فقط جوّه أول حلقة موجودة، مثلاً:
  // series_full_details/{id}/episodes/{season}/{index}/info/genre
  // رقم الموسم ورقم الحلقة يتغيّروا حسب المسلسل، فنمشي على أول حلقة نلقاوها
  // (بالترتيب في episodes[] أو seasons{}.episodes{}) بدل ما نثبّت مسار وحيد.
  // نفحص كل الحلقات (موش بس أول وحدة) ونجرّب عدة أسماء حقول محتملة للتصنيف،
  // لأن بعض السكرابرز تخزّنه تحت genre/category_name/type بدل genre دايمًا.
  const GENRE_FIELD_NAMES = ['genre', 'category_name', 'genres', 'type', 'category'] as const;
  const extractGenreValue = (source?: Record<string, unknown>): string | undefined => {
    if (!source) return undefined;
    for (const field of GENRE_FIELD_NAMES) {
      const value = source[field];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (Array.isArray(value) && value.length) {
        const joined = value.filter((entry) => typeof entry === 'string' && entry.trim()).join('، ');
        if (joined) return joined;
      }
    }
    return undefined;
  };
  const findGenreFromEpisodes = (): string | undefined => {
    for (const group of episodeGroups) {
      if (!group) continue;
      for (const episode of group) {
        const episodeInfo = episode?.info && typeof episode.info === 'object' ? episode.info as Record<string, unknown> : undefined;
        const found = extractGenreValue(episodeInfo) ?? extractGenreValue(episode as Record<string, unknown> | undefined);
        if (found) return found;
      }
    }
    if (seasonsObject) {
      for (const season of Object.values(seasonsObject)) {
        for (const episode of Object.values(season?.episodes ?? {})) {
          const episodeInfo = episode?.info && typeof episode.info === 'object' ? episode.info as Record<string, unknown> : undefined;
          const found = extractGenreValue(episodeInfo) ?? extractGenreValue(episode as Record<string, unknown> | undefined);
          if (found) return found;
        }
      }
    }
    return undefined;
  };
  const genre = extractGenreValue(item as Record<string, unknown>) ?? extractGenreValue(info) ?? findGenreFromEpisodes() ?? 'عام';

  const seasons: Season[] = includeEpisodes
    ? (seasonMetadata.length
      ? seasonMetadata.map((season, index) => {
        const number = Number(season.season_number ?? index + 1);
        return {
          number,
          episodes: (episodeGroups[number] ?? []).map((episode, episodeIndex) => mapEpisode(episode, episodeIndex + 1)),
        };
      })
      : seasonsObject
        ? Object.entries(seasonsObject).map(([seasonNumber, season]) => ({
          number: Number(seasonNumber),
          episodes: Object.entries(season.episodes ?? {}).map(([episodeNumber, episode]) => mapEpisode(episode, Number(episodeNumber))),
        }))
        : [])
    : [];

  return {
    id: item.id,
    title: String(item.title ?? info.name ?? item.id),
    posterUrl: typeof item.poster_url === 'string'
      ? item.poster_url
      : typeof item.poster === 'string'
        ? item.poster
        : typeof info.cover === 'string'
          ? info.cover
          : typeof info.cover_big === 'string'
            ? info.cover_big
            : undefined,
    genre,
    description: typeof item.description === 'string'
      ? item.description
      : typeof info.plot === 'string'
        ? info.plot
        : typeof info.overview === 'string'
          ? info.overview
          : undefined,
    seasons,
    hasFullDetails: includeEpisodes,
  };
};
