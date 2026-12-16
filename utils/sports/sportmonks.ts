import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Match, MatchBroadcaster, MatchStatus } from './types';

const BASE_URL = 'https://api.sportmonks.com/v3/football';
const CACHE_PREFIX = 'streambox:matches:v1:';
const CACHE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 12_000;

const token = String(process.env.EXPO_PUBLIC_SPORTMONKS_API_TOKEN ?? '').trim();

function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

function parseStatus(raw: unknown): MatchStatus {
  const objectValue = typeof raw === 'object' && raw !== null ? raw as { short?: unknown; name?: unknown; state?: { short?: unknown; name?: unknown } } : null;
  const value = normalize(objectValue?.short ?? objectValue?.state?.short ?? objectValue?.name ?? objectValue?.state?.name ?? raw);
  if (['live', 'in play', 'in_play', '1h', '2h', 'et', 'aet', 'pen'].includes(value)) return 'live';
  if (['ht', 'half time', 'halftime'].includes(value)) return 'halftime';
  if (['ft', 'finished', 'aet', 'after extra time', 'penalties'].includes(value)) return 'finished';
  if (['pst', 'postponed', 'delayed'].includes(value)) return 'postponed';
  if (['canc', 'cancelled', 'canceled'].includes(value)) return 'cancelled';
  if (['ns', 'not started', 'scheduled'].includes(value)) return 'upcoming';
  return 'unknown';
}

function scoreFor(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'object' && value !== null) {
    const score = (value as { goals?: unknown; score?: unknown }).goals ?? (value as { score?: unknown }).score;
    if (typeof score === 'number' && Number.isFinite(score)) return score;
    if (typeof score === 'object' && score !== null && 'goals' in score) {
      const goals = (score as { goals?: unknown }).goals;
      return typeof goals === 'number' && Number.isFinite(goals) ? goals : null;
    }
  }
  return null;
}

function extractScore(scores: unknown, side: 'home' | 'away'): number | null {
  if (!Array.isArray(scores)) return null;
  const preferredTypes = side === 'home'
    ? ['CURRENT', 'CURRENT_SCORE', '2ND_HALF', 'FULL_TIME']
    : ['CURRENT', 'CURRENT_SCORE', '2ND_HALF', 'FULL_TIME'];
  for (const type of preferredTypes) {
    const item = scores.find((entry) => normalize((entry as { description?: unknown; type?: { code?: unknown } })?.type?.code ?? (entry as { description?: unknown })?.description) === normalize(type));
    const value = scoreFor(item);
    if (value !== null) return value;
  }
  for (const item of scores) {
    const participant = normalize((item as { participant_id?: unknown; participant?: { meta?: { location?: unknown } } }).participant?.meta?.location);
    if ((side === 'home' && participant === 'home') || (side === 'away' && participant === 'away')) {
      const value = scoreFor(item);
      if (value !== null) return value;
    }
  }
  return null;
}

function splitTeams(name: string): [string, string] {
  const parts = name.split(/\s+(?:vs?|v|–|—|-|@)\s+/i).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts.slice(1).join(' vs ')];
  return [name.trim(), ''];
}

function parseBroadcasters(value: unknown): MatchBroadcaster[] {
  if (!Array.isArray(value)) return [];
  const result: MatchBroadcaster[] = [];
  for (const item of value) {
    const row = item as { tvstation?: { id?: number; name?: string; image_path?: string }; country?: { name?: string; iso2?: string } };
    const station = row.tvstation;
    if (!station?.name) continue;
    result.push({ id: station.id, name: station.name, logoUrl: station.image_path, country: row.country?.name, countryCode: row.country?.iso2 });
  }
  const seen = new Set<string>();
  return result.filter((item) => {
    const key = `${normalize(item.name)}|${normalize(item.countryCode)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mapFixture(raw: any, fallbackLeague?: any): Match | null {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const name = String(raw.name ?? '').trim();
  let home = '';
  let away = '';
  const participants = Array.isArray(raw.participants) ? raw.participants : [];
  const homeParticipant = participants.find((p: any) => normalize(p?.meta?.location) === 'home') ?? participants[0];
  const awayParticipant = participants.find((p: any) => normalize(p?.meta?.location) === 'away') ?? participants[1];
  if (homeParticipant?.name && awayParticipant?.name) {
    home = String(homeParticipant.name);
    away = String(awayParticipant.name);
  } else {
    [home, away] = splitTeams(name);
  }
  const status = parseStatus(raw.state ?? raw.status ?? raw.state_id);
  const minuteRaw = raw.minute ?? raw.state?.minute ?? raw.period?.minute;
  const minute = typeof minuteRaw === 'number' && Number.isFinite(minuteRaw) ? minuteRaw : null;
  const broadcasters = parseBroadcasters(raw.tvstations ?? raw.tvStations ?? raw.tv_stations);
  const startingAt = String(raw.starting_at ?? raw.startingAt ?? '');
  const league = raw.league?.name ?? fallbackLeague?.name ?? 'Football';
  const logo = raw.league?.image_path ?? fallbackLeague?.image_path;
  const timestamp = typeof raw.starting_at_timestamp === 'number' ? raw.starting_at_timestamp : undefined;
  const scores = raw.scores;
  let homeScore = extractScore(scores, 'home');
  let awayScore = extractScore(scores, 'away');
  if (homeScore === null && raw.home_score !== undefined) homeScore = scoreFor(raw.home_score);
  if (awayScore === null && raw.away_score !== undefined) awayScore = scoreFor(raw.away_score);
  return {
    id: String(raw.id),
    name: name || `${home} vs ${away}`,
    homeTeam: home,
    awayTeam: away,
    league: String(league),
    leagueLogoUrl: typeof logo === 'string' ? logo : undefined,
    startTime: startingAt,
    timestamp,
    status,
    minute,
    homeScore,
    awayScore,
    broadcasters,
  };
}

async function requestJson(path: string): Promise<any> {
  if (!token) throw new Error('Sportmonks API token is not configured.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL}${path}${path.includes('?') ? '&' : '?'}api_token=${encodeURIComponent(token)}`, { signal: controller.signal });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Sportmonks returned ${response.status}${body ? `: ${body.slice(0, 180)}` : ''}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function readCache(key: string): Promise<Match[] | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; matches?: Match[] };
    if (!parsed.savedAt || !Array.isArray(parsed.matches)) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return parsed.matches;
    return parsed.matches;
  } catch {
    return null;
  }
}

async function writeCache(key: string, matches: Match[]): Promise<void> {
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({ savedAt: Date.now(), matches }));
  } catch {
    // Match data is disposable; cache failures must never break the screen.
  }
}

export async function fetchMatchesForDate(date: string, options: { force?: boolean } = {}): Promise<Match[]> {
  const cacheKey = date;
  const cached = await readCache(cacheKey);
  if (cached && !options.force) {
    void requestMatches(date).then((fresh) => writeCache(cacheKey, fresh)).catch(() => undefined);
    return cached;
  }
  const matches = await requestMatches(date);
  await writeCache(cacheKey, matches);
  return matches;
}

async function requestMatches(date: string): Promise<Match[]> {
  const payload = await requestJson(`/fixtures/date/${encodeURIComponent(date)}?include=country;participants;scores;state;league;tvStations.tvstation;tvStations.country`);
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const result = rows.map((item: any) => mapFixture(item)).filter(Boolean) as Match[];
  // دعم تنسيق بيانات Sportmonks المجمعة حسب الدوري، وهو نفس الشكل الموجود في ملف البيانات المرفق بالمشروع.
  if (result.length > 0) return result;
  const grouped = Array.isArray(payload?.data) ? payload.data : [];
  return grouped.flatMap((league: any) => Array.isArray(league?.today) ? league.today.map((fixture: any) => mapFixture(fixture, league)).filter(Boolean) : []) as Match[];
}

export async function fetchLiveMatches(): Promise<Match[]> {
  const payload = await requestJson('/livescores/inplay?include=participants;scores;state;league;tvStations');
  return (Array.isArray(payload?.data) ? payload.data : []).map((item: any) => mapFixture(item)).filter(Boolean) as Match[];
}

export function resolveBroadcasterChannel(match: Match, channels: { id: string; name: string; category: string }[], preferredCountryCode = 'TN') {
  const broadcasters = [...match.broadcasters].sort((a, b) => {
    const aCountry = a.countryCode === preferredCountryCode ? 0 : 1;
    const bCountry = b.countryCode === preferredCountryCode ? 0 : 1;
    return aCountry - bCountry;
  });
  const scored = channels.map((channel) => {
    const channelName = normalize(channel.name);
    let best = 0;
    let broadcaster: MatchBroadcaster | undefined;
    for (const item of broadcasters) {
      const name = normalize(item.name);
      if (!name) continue;
      let score = 0;
      if (channelName === name) score = 100;
      else if (channelName.includes(name) || name.includes(channelName)) score = 85;
      else {
        const tokens = name.split(' ').filter((t) => t.length > 2);
        const hits = tokens.filter((t) => channelName.includes(t)).length;
        score = tokens.length ? Math.round((hits / tokens.length) * 70) : 0;
      }
      if (item.countryCode === preferredCountryCode) score += 15;
      if (score > best) { best = score; broadcaster = item; }
    }
    return { channel, score: best, broadcaster };
  }).filter((item) => item.score >= 55).sort((a, b) => b.score - a.score);
  return scored[0] ?? null;
}

export function hasSportmonksToken(): boolean {
  return Boolean(token);
}
