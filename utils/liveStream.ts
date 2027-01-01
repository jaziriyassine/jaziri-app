/**
 * روابط Xtream المباشرة بصيغة .ts اتصال واحد طويل: إذا أغلقه الخادم توقف الفيديو.
 * نفس القناة بصيغة HLS (.m3u8) تُحمَّل على مقاطع فيتحمّل المشغل الانقطاعات القصيرة.
 * يقبل الشكلين: host/live/user/pass/id.ts و host/user/pass/id.ts
 * ويرجع null إذا لم يكن الرابط من هذا النوع.
 */
export function toHlsLiveUrl(url: string): string | null {
  const match = url.match(
    /^(https?:\/\/[^/?#]+)\/(?:live\/)?(?!(?:movie|series)\/)([^/?#]+\/[^/?#]+\/\d+)\.ts(\?[^#]*)?$/i,
  );
  return match ? `${match[1]}/live/${match[2]}.m3u8${match[3] ?? ''}` : null;
}
