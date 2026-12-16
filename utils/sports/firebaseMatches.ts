import AsyncStorage from '@react-native-async-storage/async-storage';
import { readItem } from '@/data/firebase';
import type { Match } from './types';

const CACHE_PREFIX = 'streambox:firebase-match-day:v1:';
const CACHE_TTL_MS = 5 * 60_000;

async function readCache(date: string): Promise<Match[] | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${date}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; matches?: Match[] };
    if (!Array.isArray(parsed.matches)) return null;
    return parsed.matches;
  } catch {
    return null;
  }
}

async function writeCache(date: string, matches: Match[]): Promise<void> {
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${date}`, JSON.stringify({ savedAt: Date.now(), matches }));
  } catch {
    // Cache is optional and must never break Match Day.
  }
}

async function requestMatches(date: string): Promise<Match[]> {
  const payload = await readItem<Record<string, Match | null>>(`match_day/${date}/matches`);
  return Object.entries(payload ?? {})
    .flatMap(([id, value]) => value && typeof value === 'object' ? [{ ...value, id: String(value.id ?? id) }] : [])
    .filter((match) => Boolean(match.homeTeam && match.awayTeam));
}

export async function fetchMatchesForDate(date: string, options: { force?: boolean } = {}): Promise<Match[]> {
  const cached = await readCache(date);
  if (cached && !options.force) {
    // Show cached data immediately, then refresh in the background.
    void requestMatches(date).then((fresh) => writeCache(date, fresh)).catch(() => undefined);
    return cached;
  }
  const fresh = await requestMatches(date);
  await writeCache(date, fresh);
  return fresh;
}

export async function fetchLiveMatches(date = localDate()): Promise<Match[]> {
  const matches = await requestMatches(date);
  return matches.filter((match) => match.status === 'live' || match.status === 'halftime');
}

export function resolveBroadcasterChannel(
  match: Match,
  channels: { id: string; name: string; category: string }[],
  preferredCountryCode = 'TN',
) {
  const broadcasters = [...match.broadcasters].sort((a, b) => {
    const aCountry = a.countryCode === preferredCountryCode ? 0 : 1;
    const bCountry = b.countryCode === preferredCountryCode ? 0 : 1;
    return aCountry - bCountry;
  });
  const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();
  const scored = channels.map((channel) => {
    const channelName = normalize(channel.name);
    let best = 0;
    let broadcaster = broadcasters[0];
    for (const item of broadcasters) {
      const name = normalize(item.name);
      if (!name) continue;
      let score = channelName === name ? 100 : channelName.includes(name) || name.includes(channelName) ? 85 : 0;
      if (!score) {
        const tokens = name.split(' ').filter((token) => token.length > 2);
        const hits = tokens.filter((token) => channelName.includes(token)).length;
        score = tokens.length ? Math.round((hits / tokens.length) * 70) : 0;
      }
      if (item.countryCode === preferredCountryCode) score += 15;
      if (score > best) { best = score; broadcaster = item; }
    }
    return { channel, score: best, broadcaster };
  }).filter((item) => item.score >= 55).sort((a, b) => b.score - a.score);
  return scored[0] ?? null;
}

export function localDate(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
