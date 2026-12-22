
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';

type AuthPayload = {
  idToken?: string;
  refreshToken?: string;
  expiresIn?: string;
  id_token?: string;
  refresh_token?: string;
  expires_in?: string;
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

const saveSession = (payload: AuthPayload): string => {
  if (!payload.idToken) {
    throw new Error('لم تُرجع Firebase رمز مصادقة صالحاً.');
  }

  idToken = payload.idToken;

  if (payload.refreshToken) {
    refreshToken = payload.refreshToken;
  }

  const expiresIn = Number(payload.expiresIn ?? 3600);

  expiresAt =
    Date.now() +
    (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000;

  return idToken;
};

export const signInAnonymously = async (): Promise<string> => {
  if (!isFirebaseConfigured() || !firebaseConfig.apiKey) {
    throw new Error('Firebase غير مهيأ بعد.');
  }

  const response = await fetchWithTimeout(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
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

  if (!response.ok) {
    throw new Error('تعذر الاتصال بخدمة Firebase Authentication.');
  }

  const payload = await response.json() as AuthPayload;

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
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    }
  );

  if (!response.ok) {
    // إذا أصبح refresh token غير صالح، ننشئ جلسة مجهولة جديدة.
    refreshToken = '';
    idToken = '';
    expiresAt = 0;

    return signInAnonymously();
  }

  const payload = await response.json() as AuthPayload;

  return saveSession({
    idToken: payload.id_token ?? payload.idToken,
    refreshToken: payload.refresh_token ?? payload.refreshToken,
    expiresIn: payload.expires_in ?? payload.expiresIn,
  });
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
