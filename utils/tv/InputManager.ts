import { BackHandler, DeviceEventEmitter, NativeModules, Platform } from 'react-native';

/**
 * InputManager (إعادة بناء)
 * ---------------------------
 * نقطة مركزية وحيدة لكل أزرار الريموت/التلفزيون، بدل ما يبني كل مكوّن منطقه
 * الخاص. الطبقات:
 *
 *   ريموت/كيبورد (Android) → HardwareKeyModule (أصلي، عبر plugins/withAndroidTV.js)
 *     → InputManager (هذا الملف: يطبّع الكود الخام لحدث مسمّى)
 *       → الشاشة الحالية (تشترك بالحدث المسمّى الذي يهمّها فقط)
 *
 * - **زر الرجوع** (Back/Escape): عبر `BackHandler` الحقيقي من react-native
 *   (لا يحتاج أي موديول أصلي إضافي، يعمل دايمًا على أندرويد). نظام "مكدّس"
 *   (stack): كل شاشة تسجّل معالِجها عند الدخول وتُزيله عند المغادرة، وآخر
 *   معالِج مسجَّل هو من يتحكم (يعني شاشة فرعية مفتوحة فوق شاشة أخرى تتحكم
 *   بزر الرجوع أولًا، تمامًا كترتيب فتح الشاشات).
 * - **باقي الأزرار** (CH+/CH-, GUIDE, MENU, INFO, SEARCH، مفاتيح الوسائط
 *   PLAY/PAUSE/STOP/FF/REWIND/NEXT/PREVIOUS، والأرقام 0-9): تصل عبر موديول
 *   Android أصلي اختياري (HardwareKeyModule). إذا لم يكن موجودًا (iOS، أو
 *   Expo Go بدون prebuild) فالـInputManager يستمر بالعمل بدون هذه الميزات
 *   تحديدًا، بدون أي خطأ — استعمل `hasHardwareKeySupport()` لمعرفة الحالة.
 *
 * **عن قصد لا نتدخّل بأزرار DPAD (فوق/تحت/يمين/يسار) ولا OK/Enter هنا**:
 * أندرويد يتعامل معها أصلًا على مستوى النظام عبر آلية التركيز الأصلية
 * (View focus + nextFocusUp/Down/Left/Right) التي يستعملها React Native
 * تلقائيًا مع أي عنصر `focusable` — واعتراضها هنا كان سيعني ازدواجية
 * معالجة (الحدث يوصل مرتين: مرة عبر آلية التركيز العادية، ومرة عبر هذا
 * الموديول) وقد يكسر التنقل الطبيعي. الملف utils/tv/FocusManager.tsx يبني
 * فوق آلية التركيز الأصلية هذه بدل استبدالها.
 *
 * **زر EXIT**: لا يوجد Android KeyCode قابل للاعتراض من داخل تطبيق عادي
 * لزر "خروج" مخصص — أقرب شيء (KEYCODE_HOME) محجوز على مستوى النظام ولا
 * تصل ضغطته للتطبيقات إطلاقًا (تُغلق أي تطبيق فورًا وتفتح اللانشر)، لذلك
 * لم نضِف onExitKey هنا؛ إضافته ستكون واجهة بلا وظيفة فعلية.
 */

export type HardwareKeyEvent = { keyCode: number; action: 'down' | 'up'; repeatCount?: number; eventTime?: number };
export type RemoteKeyListener = (event: HardwareKeyEvent) => void;
export type ChannelDirection = 'up' | 'down';
export type MediaAction = 'play' | 'pause' | 'play_pause' | 'stop' | 'rewind' | 'fast_forward' | 'next' | 'previous';

type BackListener = () => boolean; // ترجع true إذا "استهلكت" الحدث (توقف الانتشار)
type ChannelListener = (direction: ChannelDirection) => void;
type SimpleListener = () => void;
type MediaListener = (action: MediaAction) => void;

const backStack: BackListener[] = [];
const channelListeners = new Set<ChannelListener>();
const guideListeners = new Set<SimpleListener>();
const menuListeners = new Set<SimpleListener>();
const infoListeners = new Set<SimpleListener>();
const searchListeners = new Set<SimpleListener>();
const mediaListeners = new Set<MediaListener>();
const keyListeners = new Set<RemoteKeyListener>();
const lastSemanticEventAt = new Map<number, number>();

// أكواد أزرار Android القياسية (نفس القيم بكل ريموتات/أجهزة أندرويد TV/التحكم المتوافقة).
const KEYCODE_CHANNEL_UP = 166;
const KEYCODE_CHANNEL_DOWN = 167;
const KEYCODE_GUIDE = 172;
const KEYCODE_MENU = 82;
const KEYCODE_INFO = 165;
const KEYCODE_SEARCH = 84;
const KEYCODE_MEDIA_PLAY = 126;
const KEYCODE_MEDIA_PAUSE = 127;
const KEYCODE_MEDIA_PLAY_PAUSE = 85;
const KEYCODE_MEDIA_STOP = 86;
const KEYCODE_MEDIA_REWIND = 89;
const KEYCODE_MEDIA_FAST_FORWARD = 90;
const KEYCODE_MEDIA_NEXT = 87;
const KEYCODE_MEDIA_PREVIOUS = 88;

const MEDIA_KEYCODE_TO_ACTION: Record<number, MediaAction> = {
  [KEYCODE_MEDIA_PLAY]: 'play',
  [KEYCODE_MEDIA_PAUSE]: 'pause',
  [KEYCODE_MEDIA_PLAY_PAUSE]: 'play_pause',
  [KEYCODE_MEDIA_STOP]: 'stop',
  [KEYCODE_MEDIA_REWIND]: 'rewind',
  [KEYCODE_MEDIA_FAST_FORWARD]: 'fast_forward',
  [KEYCODE_MEDIA_NEXT]: 'next',
  [KEYCODE_MEDIA_PREVIOUS]: 'previous',
};

let nativeSubscription: { remove: () => void } | null = null;
let backHandlerAttached = false;

const handleBackPress = (): boolean => {
  const handler = backStack[backStack.length - 1];
  if (!handler) return false;
  return handler();
};

const ensureBackHandlerAttached = () => {
  if (backHandlerAttached || Platform.OS !== 'android') return;
  BackHandler.addEventListener('hardwareBackPress', handleBackPress);
  backHandlerAttached = true;
};

/** تُستدعى من useEffect داخل الشاشة؛ ترجع دالة تنظيف. */
export function pushBackHandler(listener: BackListener): () => void {
  ensureBackHandlerAttached();
  backStack.push(listener);
  return () => {
    const index = backStack.lastIndexOf(listener);
    if (index !== -1) backStack.splice(index, 1);
  };
}

const ensureNativeSubscription = () => {
  if (nativeSubscription || Platform.OS !== 'android') return;
  // الموديول الأصلي اختياري: إذا ما كانش موجود (Expo Go أو بناء بدون prebuild) نتجاهل بصمت.
  if (!NativeModules.HardwareKeyModule) return;
  nativeSubscription = DeviceEventEmitter.addListener('HardwareKeyEvent', (event: HardwareKeyEvent) => {
    // 1) كل مستمع خام (onRemoteKey) يوصله كل حدث كما هو، بدون تصفية — للاستعمالات
    //    المخصّصة (مثل تجميع أرقام القناة في useChannelNumberInput).
    keyListeners.forEach((listener) => listener(event));
    if (event.action !== 'down') return;

    // Some TV remotes emit the same key several times for one physical press.
    // Consume repeated semantic actions centrally; native D-pad focus remains untouched.
    const now = event.eventTime ?? Date.now();
    const isRepeat = (event.repeatCount ?? 0) > 0;
    const last = lastSemanticEventAt.get(event.keyCode) ?? 0;
    if (isRepeat && now - last < 180) return;
    lastSemanticEventAt.set(event.keyCode, now);

    // 2) طبقة التطبيع: كود خام → حدث مسمّى، لكل الأزرار المعروفة.
    if (event.keyCode === KEYCODE_CHANNEL_UP) channelListeners.forEach((listener) => listener('up'));
    else if (event.keyCode === KEYCODE_CHANNEL_DOWN) channelListeners.forEach((listener) => listener('down'));
    else if (event.keyCode === KEYCODE_GUIDE) guideListeners.forEach((listener) => listener());
    else if (event.keyCode === KEYCODE_MENU) menuListeners.forEach((listener) => listener());
    else if (event.keyCode === KEYCODE_INFO) infoListeners.forEach((listener) => listener());
    else if (event.keyCode === KEYCODE_SEARCH) searchListeners.forEach((listener) => listener());
    else if (event.keyCode in MEDIA_KEYCODE_TO_ACTION) {
      const action = MEDIA_KEYCODE_TO_ACTION[event.keyCode];
      mediaListeners.forEach((listener) => listener(action));
    }
  });
};

function makeSubscribe<T extends (...args: never[]) => void>(registry: Set<T>) {
  return (listener: T): (() => void) => {
    ensureNativeSubscription();
    registry.add(listener);
    return () => registry.delete(listener);
  };
}

/** الاشتراك في أزرار CH+/CH- الفعلية على الريموت (إن وُجد الموديول الأصلي). ترجع دالة إلغاء. */
export const onChannelKey = makeSubscribe(channelListeners);
/** الاشتراك في زر GUIDE الفعلي (يفتح دليل البرامج). */
export const onGuideKey = makeSubscribe(guideListeners);
/** الاشتراك في زر MENU الفعلي. */
export const onMenuKey = makeSubscribe(menuListeners);
/** الاشتراك في زر INFO الفعلي. */
export const onInfoKey = makeSubscribe(infoListeners);
/** الاشتراك في زر SEARCH الفعلي. */
export const onSearchKey = makeSubscribe(searchListeners);
/** الاشتراك في مفاتيح الوسائط الفعلية (PLAY/PAUSE/STOP/FF/REWIND/NEXT/PREVIOUS). */
export const onMediaKey = makeSubscribe(mediaListeners);

/** الاشتراك بكل أحداث الريموت الخام بدون تصفية (down/up). */
export function onRemoteKey(listener: RemoteKeyListener): () => void {
  ensureNativeSubscription();
  keyListeners.add(listener);
  return () => keyListeners.delete(listener);
}

/** هل الموديول الأصلي لمفاتيح الريموت متوفر في هذا البناء؟ */
export function hasHardwareKeySupport(): boolean {
  return Platform.OS === 'android' && Boolean(NativeModules.HardwareKeyModule);
}

export const InputManager = {
  pushBackHandler,
  onChannelKey,
  onGuideKey,
  onMenuKey,
  onInfoKey,
  onSearchKey,
  onMediaKey,
  onRemoteKey,
  hasHardwareKeySupport,
};
export default InputManager;
