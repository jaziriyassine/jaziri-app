
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';

type AuthPayload = {
  idToken?: string;
  id_token?: string;
  refreshToken?: string;
  refresh_token?: string;
  expiresIn?: string | number;
  expires_in?: string | number;
  error?: {
    message?: string;
    status?: string;
  };
};

let idToken = '';
let refreshToken = '';
let expiresAt = 0;

let refreshPromise: Promise<string> | null = null;

const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {}
): Promise<Response> => {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
};

const readAuthResponse = async (
  response: Response
): Promise<AuthPayload> => {
  const raw = await response.text();

  let payload: AuthPayload;

  try {
    payload = JSON.parse(raw) as AuthPayload;
  } catch {
    throw new Error(
      `استجابة Firebase Authentication ليست JSON صالحًا (HTTP ${response.status}). تحقق من API Key وإعدادات Firebase.`
    );
  }

  if (!response.ok || payload.error) {
    const providerCode =
      payload.error?.message ??
      payload.error?.status ??
      '';

    const messages: Record<string, string> = {
      OPERATION_NOT_ALLOWED:
        'تسجيل الدخول المجهول غير مفعّل. فعّل Anonymous من Firebase Console ثم Authentication ثم Sign-in method.',

      API_KEY_INVALID:
        'مفتاح Firebase API غير صحيح. راجع EXPO_PUBLIC_FIREBASE_API_KEY في إعدادات البناء.',

      PROJECT_NOT_FOUND:
        'مشروع Firebase المرتبط بمفتاح API غير موجود أو غير صحيح.',

      TOO_MANY_ATTEMPTS_TRY_LATER:
        'Firebase أوقفت محاولات الدخول مؤقتًا لكثرة الطلبات. انتظر قليلًا ثم أعد المحاولة.',

      BILLING_NOT_ENABLED:
        'خدمة Firebase المطلوبة غير متاحة بسبب إعدادات الفوترة في المشروع.',
    };

    const friendly = messages[providerCode];

    throw new Error(
      friendly ??
        `فشل Firebase Authentication (HTTP ${response.status}${providerCode ? `: ${providerCode}` : ''}). تحقق من API Key وتفعيل Anonymous.`
    );
  }

  return payload;
};

const saveSession = (payload: AuthPayload): string => {
  const nextIdToken =
    payload.idToken ??
    payload.id_token;

  if (
    !nextIdToken ||
    typeof nextIdToken !== 'string'
  ) {
    const returnedFields = Object.keys(payload).filter(
      (key) => key !== 'error'
    );

    throw new Error(
      `Firebase Authentication لم تُرجع idToken. الحقول المستلمة: ${
        returnedFields.join(', ') || 'لا توجد حقول'
      }. تأكد أن API Key تابع لمشروع jaziri-s-iptv وأن Anonymous مفعّل، ثم أعد بناء التطبيق بعد تحديث إعدادات GitHub.`
    );
  }

  idToken = nextIdToken;

  const nextRefreshToken =
    payload.refreshToken ??
    payload.refresh_token;

  if (nextRefreshToken) {
    refreshToken = nextRefreshToken;
  }

  const rawExpiresIn =
    payload.expiresIn ??
    payload.expires_in ??
    3600;

  const expiresIn = Number(rawExpiresIn);

  expiresAt =
    Date.now() +
    (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000;

  return idToken;
};

export const signInAnonymously = async (): Promise<string> => {
  if (
    !isFirebaseConfigured() ||
    !firebaseConfig.apiKey
  ) {
    throw new Error(
      'Firebase غير مهيأ بعد. تحقق من EXPO_PUBLIC_FIREBASE_API_KEY.'
    );
  }

  const response = await fetchWithTimeout(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(
      firebaseConfig.apiKey.trim()
    )}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        returnSecureToken: true,
      }),
    }
  );

  const payload = await readAuthResponse(response);

  return saveSession(payload);
};

const refreshSession = async (): Promise<string> => {
  if (!firebaseConfig.apiKey) {
    throw new Error('Firebase API Key غير متوفر.');
  }

  if (!refreshToken) {
    return signInAnonymously();
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  }).toString();

  const response = await fetchWithTimeout(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(
      firebaseConfig.apiKey.trim()
    )}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    }
  );

  if (!response.ok) {
    refreshToken = '';
    idToken = '';
    expiresAt = 0;

    return signInAnonymously();
  }

  const payload = await readAuthResponse(response);

  return saveSession(payload);
};

export const getAuthToken = async (
  forceRefresh = false
): Promise<string> => {
  if (!isFirebaseConfigured()) {
    return '';
  }

  if (
    !forceRefresh &&
    idToken &&
    Date.now() < expiresAt - REFRESH_MARGIN_MS
  ) {
    return idToken;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = refreshSession();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
};

export const clearAuthSession = (): void => {
  idToken = '';
  refreshToken = '';
  expiresAt = 0;
  refreshPromise = null;
};
