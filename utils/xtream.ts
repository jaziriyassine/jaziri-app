export type XtreamEpisodeUrlParams = {
  server_url?: string | null;
  username?: string | null;
  password?: string | null;
  episode_id?: string | number | null;
  extension?: string | null;
};

export type XtreamConfig = {
  server_url: string;
  username: string;
  password: string;
};

export const DEFAULT_XTREAM_CONFIG: XtreamConfig = {
  server_url: '',
  username: '',
  password: '',
};

const asTrimmedString = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

const isValidServerUrl = (value: string): boolean => {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
};

/**
 * Builds an Xtream Codes series episode URL.
 *
 * Returns an empty string when a required value is missing, the server URL
 * does not use HTTP(S), or an input would create an unsafe path segment.
 *
 * Example:
 * buildXtreamEpisodeUrl({
 *   server_url: 'https://iptv.example.com/',
 *   username: 'demo-user',
 *   password: 'demo-pass',
 *   episode_id: 150943,
 *   extension: '.mkv',
 * });
 * // https://iptv.example.com/series/demo-user/demo-pass/150943.mkv
 */
export function buildXtreamEpisodeUrl({
  server_url,
  username,
  password,
  episode_id,
  extension,
}: XtreamEpisodeUrlParams): string {
  const server = asTrimmedString(server_url).replace(/\/+$/, '');
  const user = asTrimmedString(username);
  const pass = asTrimmedString(password);
  const id = asTrimmedString(episode_id);

  if (!server || !user || !pass || !id || !isValidServerUrl(server)) return '';
  if (typeof episode_id === 'number' && (!Number.isFinite(episode_id) || !Number.isInteger(episode_id))) return '';
  if (/[/\\?#\s]/.test(id)) return '';

  // Accept ".mkv", "mkv", or an omitted extension. Default to mp4.
  const cleanExtension = asTrimmedString(extension).replace(/^\.+/, '') || 'mp4';
  if (!/^[a-z0-9]+$/i.test(cleanExtension)) return '';

  const encodeSegment = (value: string): string => encodeURIComponent(value);
  return `${server}/series/${encodeSegment(user)}/${encodeSegment(pass)}/${encodeSegment(id)}.${cleanExtension}`;
}

/**
 * Loads credentials from a JSON object/string and falls back to defaults.
 * Both server_url and the common Xtream field name server are accepted.
 */
export function loadXtreamConfig(source?: unknown, fallback: XtreamConfig = DEFAULT_XTREAM_CONFIG): XtreamConfig {
  let value: unknown = source;
  if (typeof source === 'string') {
    try {
      value = JSON.parse(source) as unknown;
    } catch {
      value = {};
    }
  }

  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    server_url: asTrimmedString(record.server_url ?? record.server ?? fallback.server_url),
    username: asTrimmedString(record.username ?? fallback.username),
    password: asTrimmedString(record.password ?? fallback.password),
  };
}