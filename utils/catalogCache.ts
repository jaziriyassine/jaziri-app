import * as FileSystem from 'expo-file-system/legacy';
import type { Channel, Movie, Series } from '@/data/catalog';

// نخزّن المكتبة كاملة في ملف محلي (وليس AsyncStorage) لأن AsyncStorage على
// أندرويد مبني فوق SQLite وله حد لحجم الصف الواحد (~2MB، خطأ CursorWindow)،
// وهو ما يفشل بسهولة مع آلاف الأفلام/المسلسلات. الهدف: تنزيل المكتبة مرة
// واحدة فقط والاعتماد على هذا الملف في كل مرة يُفتح فيها التطبيق بعد ذلك،
// بدل إعادة التحميل من Firebase في كل دخول.
const CATALOG_CACHE_FILE = `${FileSystem.documentDirectory}jaziri-catalog-cache-v2.json`;

export type CatalogCursors = { channels?: string; movies?: string; series?: string };
export type CatalogHasMore = { channels: boolean; movies: boolean; series: boolean };

export type CatalogSnapshot = {
  channels: Channel[];
  movies: Movie[];
  series: Series[];
  categoryNames: Record<string, string>;
  cursors: CatalogCursors;
  hasMore: CatalogHasMore;
  savedAt: number;
};

const emptySnapshot = (): CatalogSnapshot => ({
  channels: [],
  movies: [],
  series: [],
  categoryNames: {},
  cursors: {},
  hasMore: { channels: true, movies: true, series: true },
  savedAt: 0,
});

export const readCatalogSnapshot = async (): Promise<CatalogSnapshot | null> => {
  try {
    const info = await FileSystem.getInfoAsync(CATALOG_CACHE_FILE);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(CATALOG_CACHE_FILE);
    const parsed = JSON.parse(raw) as CatalogSnapshot;
    if (!parsed || !Array.isArray(parsed.channels)) return null;
    return parsed;
  } catch {
    // ملف كاش تالف أو غير موجود؛ نتجاهله ونعتمد على التحميل من الشبكة.
    return null;
  }
};

export const writeCatalogSnapshot = async (snapshot: CatalogSnapshot): Promise<void> => {
  try {
    await FileSystem.writeAsStringAsync(CATALOG_CACHE_FILE, JSON.stringify(snapshot));
  } catch {
    // فشل الحفظ المحلي لا يجب أن يوقف التطبيق؛ يستمر بالاعتماد على الذاكرة فقط.
  }
};

// دمج جزئي: نقرأ الملف الحالي (إن وجد) ونحدّث فيه فقط الحقول الممرَّرة، بدل
// استبدال المكتبة كاملة في كل عملية تحميل تدريجي (تمرير/عرض الكل).
//
// كانت هذه الدالة تُستدعى من AppContext.loadMore() في كل مرة يصل فيها
// المستخدم لآخر القائمة أثناء السكرول (onEndReached)، وكل استدعاء كان يقرأ
// الملف الكامل من القرص، يدمجه، ثم يعيد كتابة المكتبة بأكملها (قنوات + أفلام
// + مسلسلات، آلاف العناصر) من جديد — على الـ JS thread. هذا هو السبب
// الرئيسي وراء بطء التطبيق العام أثناء التصفح: كل خطوة سكرول كانت تجمّد
// الواجهة لحظيًا بسبب JSON.stringify/write لملف بحجم ميغابايتات.
//
// الحل: نجمّع آخر patch في الذاكرة فقط، ونكتب فعليًا للقرص مرة واحدة بعد
// توقف النشاط لمدة قصيرة (debounce). لو المستخدم استمر بالسكرول، كل استدعاء
// جديد يلغي المؤقت السابق ويعيد تأجيله، فلا نكتب إلا بعد ما يهدأ فعلاً.
let pendingSnapshot: CatalogSnapshot | null = null;
let pendingBase: Promise<CatalogSnapshot> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const SNAPSHOT_WRITE_DEBOUNCE_MS = 1500;

const flushPendingSnapshot = async () => {
  debounceTimer = null;
  if (!pendingSnapshot) return;
  const toWrite = pendingSnapshot;
  pendingSnapshot = null;
  pendingBase = null;
  await writeCatalogSnapshot(toWrite);
};

export const updateCatalogSnapshot = async (patch: {
  channels?: Channel[];
  movies?: Movie[];
  series?: Series[];
  categoryNames?: Record<string, string>;
  cursors?: Partial<CatalogCursors>;
  hasMore?: Partial<CatalogHasMore>;
}): Promise<void> => {
  if (!pendingBase) pendingBase = readCatalogSnapshot().then((snap) => snap ?? emptySnapshot());
  const current = pendingSnapshot ?? (await pendingBase);
  const next: CatalogSnapshot = {
    channels: patch.channels ?? current.channels,
    movies: patch.movies ?? current.movies,
    series: patch.series ?? current.series,
    categoryNames: patch.categoryNames ?? current.categoryNames,
    cursors: { ...current.cursors, ...patch.cursors },
    hasMore: { ...current.hasMore, ...patch.hasMore },
    savedAt: Date.now(),
  };
  pendingSnapshot = next;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => { void flushPendingSnapshot(); }, SNAPSHOT_WRITE_DEBOUNCE_MS);
};

// يكتب أي تحديث معلّق فورًا بدون انتظار المؤقّت — يُستدعى عند الخروج من
// التطبيق أو تسجيل الخروج، حتى لا نخسر آخر صفحة تم تحميلها لو أُغلق التطبيق
// قبل انقضاء مهلة الـ debounce.
export const flushCatalogSnapshotNow = async (): Promise<void> => {
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
  await flushPendingSnapshot();
};

export const clearCatalogSnapshot = async (): Promise<void> => {
  // نلغي أي كتابة معلّقة (debounced) أولًا، وإلا ممكن تنفّذ بعد المسح مباشرة
  // وتُعيد كتابة الملف بمحتوى قديم (تسجيل خروج ثم كتابة متأخرة تصل بعده).
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
  pendingSnapshot = null;
  pendingBase = null;
  try {
    const info = await FileSystem.getInfoAsync(CATALOG_CACHE_FILE);
    if (info.exists) await FileSystem.deleteAsync(CATALOG_CACHE_FILE, { idempotent: true });
  } catch {
    // ignore
  }
};
