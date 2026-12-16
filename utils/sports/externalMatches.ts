// جلب جدول مباريات اليوم من الـ API الخارجي وتحويله إلى شكل موحّد يستعمله match-day.tsx.
// المصدر لا يحتاج مفتاح API؛ فقط طلب GET عادي يرجع JSON بالهيكل الموصوف في matches.json.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExternalMatch, ExternalMatchesResponse, LeagueGroup } from './types';

const MATCHES_API_URL = 'https://jaziriyassine.github.io/api-day-match/matches.json';
const CACHE_KEY = 'streambox:external-match-day:v1';
const FETCH_TIMEOUT_MS = 12_000;

type CachedPayload = { savedAt: number; data: ExternalMatchesResponse };

function normalizeMatch(raw: any, index: number): ExternalMatch | null {
  const homeTeam = String(raw?.home_team ?? '').trim();
  const awayTeam = String(raw?.away_team ?? '').trim();
  if (!homeTeam && !awayTeam) return null;
  const league = String(raw?.league ?? '').trim() || 'مباريات أخرى';
  const time = String(raw?.time ?? '').trim();
  return {
    id: `${league}-${homeTeam}-${awayTeam}-${time}-${index}`,
    league,
    homeTeam: homeTeam || '—',
    awayTeam: awayTeam || '—',
    time,
    status: String(raw?.status ?? '').trim(),
    channel: Array.isArray(raw?.channel)
      ? raw.channel.map((item: unknown) => String(item ?? '').trim()).filter(Boolean).join(', ')
      : String(raw?.channel ?? '').trim(),
    commentator: String(raw?.commentator ?? '').trim(),
  };
}

async function readCache(): Promise<ExternalMatchesResponse | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload;
    if (!parsed?.data || !Array.isArray(parsed.data.matches)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

async function writeCache(data: ExternalMatchesResponse): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data } as CachedPayload));
  } catch {
    // الكاش اختياري فقط لتحسين تجربة عدم الاتصال، فشله لا يجب أن يوقف الشاشة.
  }
}

async function requestMatches(): Promise<ExternalMatchesResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(MATCHES_API_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`تعذر الاتصال بخادم المباريات (HTTP ${response.status}).`);
    const json = await response.json();
    const rawMatches = Array.isArray(json?.matches) ? json.matches : [];
    const matches = rawMatches
      .map((item: any, index: number) => normalizeMatch(item, index))
      .filter((match: ExternalMatch | null): match is ExternalMatch => Boolean(match));
    return {
      status: String(json?.status ?? 'success'),
      timezone: String(json?.timezone ?? ''),
      lastUpdated: String(json?.last_updated ?? ''),
      totalMatches: Number(json?.total_matches ?? matches.length),
      matches,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('انتهت مهلة الاتصال بخادم المباريات، يرجى المحاولة مجددًا.');
    }
    throw error instanceof Error ? error : new Error('تعذر تحميل مباريات اليوم.');
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * يجلب مباريات اليوم من الـ API الخارجي.
 * - بدون force: يعرض النسخة المخزّنة محليًا فورًا (إن وُجدت) ثم يحدّثها في الخلفية.
 * - مع force (مثل السحب للتحديث): يطلب من الشبكة مباشرة، ويعود للنسخة المخزّنة فقط عند فشل الاتصال.
 */
export async function fetchDailyMatches(options: { force?: boolean } = {}): Promise<ExternalMatchesResponse> {
  const cached = await readCache();
  if (cached && !options.force) {
    void requestMatches().then(writeCache).catch(() => undefined);
    return cached;
  }
  try {
    const fresh = await requestMatches();
    await writeCache(fresh);
    return fresh;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

export function groupMatchesByLeague(matches: ExternalMatch[]): LeagueGroup[] {
  const order: string[] = [];
  const map = new Map<string, ExternalMatch[]>();
  for (const match of matches) {
    if (!map.has(match.league)) {
      map.set(match.league, []);
      order.push(match.league);
    }
    map.get(match.league)!.push(match);
  }
  return order.map((league) => ({
    league,
    matches: map.get(league)!.sort((a, b) => a.time.localeCompare(b.time)),
  }));
}

export function isLiveStatus(status: string): boolean {
  return /(مباشر|جاري|جارية|الآن)/.test(status);
}

export function isFinishedStatus(status: string): boolean {
  return /(انتهت|انتهى|منتهية)/.test(status);
}

/**
 * يحاول مطابقة اسم القناة الناقلة القادم من API المباريات مع إحدى قنوات المستخدم في IPTV،
 * لإتاحة فتح البث مباشرة عند الضغط على المباراة إن وُجدت قناة مطابقة.
 */
export function resolveChannelByName<T extends { id: string; name: string; category?: string }>(
  channelName: string,
  channels: T[],
): T | null {
  const clean = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\b(hd|fhd|uhd|4k|hevc|h265|h264|sd)\b/g, ' ')
      .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const rawTarget = String(channelName ?? '').trim();
  if (!rawTarget) return null;

  // يدعم API الذي يعيد أكثر من ناقل بصيغة "A, B" أو "A / B".
  const targets = rawTarget
    .split(/[,/|]|\s+or\s+|\s+و\s+/i)
    .map(clean)
    .filter(Boolean);
  if (!targets.length) return null;

  const isSports = (category: string) =>
    /(sport|sports|رياض|bein|ssc|arena)/i.test(category);

  let best: { channel: T; score: number } | null = null;

  for (const channel of channels) {
    const candidate = clean(channel.name);
    if (!candidate) continue;
    const candidateTokens = candidate.split(' ').filter((token) => token.length > 1);

    for (const target of targets) {
      const targetTokens = target.split(' ').filter((token) => token.length > 1);
      let score = 0;

      if (candidate === target) score = 120;
      else if (candidate.includes(target) || target.includes(candidate)) score = 100;
      else {
        const hits = targetTokens.filter((token) => candidateTokens.includes(token)).length;
        const partialHits = targetTokens.filter((token) => candidate.includes(token)).length;
        score = Math.max(
          targetTokens.length ? (hits / targetTokens.length) * 82 : 0,
          targetTokens.length ? (partialHits / targetTokens.length) * 68 : 0,
        );
      }

      // القنوات الرياضية أرجح عند مطابقة ناقل مباراة.
      if (isSports(String(channel.category ?? ''))) score += 8;

      if (!best || score > best.score) {
        best = { channel, score };
      }
    }
  }

  return best && best.score >= 60 ? best.channel : null;
}
