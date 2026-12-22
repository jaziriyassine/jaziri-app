/** Minimal client-side validation for untrusted IPTV source data.
 * This is input hardening, not a replacement for server-side URL allowlists.
 */
export function normalizeStreamUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  const candidate = value.trim();
  if (!candidate || candidate.length > 8192) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function safeVlcHeader(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > 512 || /[\r\n\u0000]/.test(normalized)) return null;
  return normalized;
}
