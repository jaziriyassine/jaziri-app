import type { XtreamConfig } from '@/utils/xtream';

export type EpgProgram = {
  id: string;
  title: string;
  description?: string;
  start: Date;
  end: Date;
};

const fetchWithTimeout = async (url: string, timeoutMs = 10000): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

// حقول get_short_epg تُرجعها Xtream مُرمّزة base64 (العنوان والوصف)، وbtoa/atob
// متوفرة في محرك JS الخاص بـHermes لأندرويد، لذلك لا نحتاج مكتبة خارجية.
const decodeBase64 = (value: unknown): string => {
  if (typeof value !== 'string' || !value) return '';
  try {
    return typeof atob === 'function' ? decodeURIComponent(escape(atob(value))) : value;
  } catch {
    return value;
  }
};

const parseTimestamp = (raw: unknown): Date | null => {
  if (typeof raw === 'number') return new Date(raw * 1000);
  if (typeof raw !== 'string' || !raw) return null;
  // Xtream يرجع غالبًا "YYYY-MM-DD HH:mm:ss" (بدون منطقة زمنية) أو timestamp رقمي كنص.
  if (/^\d+$/.test(raw)) return new Date(Number(raw) * 1000);
  const isoLike = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const parsed = new Date(isoLike);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * يجلب أقرب برامج EPG لقناة عبر Xtream Codes API (get_short_epg).
 * يحتاج streamId رقميًا (Xtream stream_id)؛ إذا لم تتوفر بيانات Xtream (لا
 * تُخزَّن EPG في Firebase حاليًا) أو كان المعرّف غير رقمي، يرجع مصفوفة فارغة
 * بدل رمي خطأ — الواجهة يجب أن تُخفي قسم EPG في هذه الحالة بهدوء.
 */
export const fetchShortEpg = async (config: XtreamConfig, streamId: string, limit = 4): Promise<EpgProgram[]> => {
  if (!config.server_url || !config.username || !config.password) return [];
  if (!/^\d+$/.test(streamId)) return [];

  const server = config.server_url.replace(/\/+$/, '');
  const url = `${server}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_short_epg&stream_id=${encodeURIComponent(streamId)}&limit=${limit}`;

  try {
    const response = await fetchWithTimeout(url);
    if (!response.ok) return [];
    const payload = (await response.json()) as { epg_listings?: Array<Record<string, unknown>> };
    const listings = Array.isArray(payload.epg_listings) ? payload.epg_listings : [];
    return listings.flatMap((item) => {
      const start = parseTimestamp(item.start_timestamp ?? item.start);
      const end = parseTimestamp(item.stop_timestamp ?? item.end);
      if (!start || !end) return [];
      return [{
        id: String(item.id ?? `${streamId}-${start.getTime()}`),
        title: decodeBase64(item.title) || 'بدون عنوان',
        description: decodeBase64(item.description) || undefined,
        start,
        end,
      }];
    });
  } catch {
    return [];
  }
};

export const isEpgProgramLive = (program: EpgProgram, now: Date = new Date()): boolean =>
  program.start.getTime() <= now.getTime() && now.getTime() < program.end.getTime();

export const formatEpgTimeRange = (program: EpgProgram): string => {
  const fmt = (date: Date) => date.toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });
  return `${fmt(program.start)} - ${fmt(program.end)}`;
};
