import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig, isFirebaseConfigured } from '@/config/firebase';

type AuthPayload = {
  idToken?: string;
  refreshToken?: string;
  expiresIn?: string;
  id_token?: string;
  refresh_token?: string;
  expires_in?: string;
};

type StoredAuthSession = {
  idToken: string;
  refreshToken: string;
  expiresAt: number;
};

const AUTH_STORAGE_KEY = 'jaziri-firebase-auth-v1';
let idToken = '';
let refreshToken = '';
let expiresAt = 0;
let restorePromise: Promise<void> | null = null;
let refreshPromise: Promise<string> | null = null;

const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {},
): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

const persistSession = async (): Promise<void> => {
  if (!idToken || !refreshToken || !expiresAt) return;

  const value: StoredAuthSession = { idToken, refreshToken, expiresAt };
  try {
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Auth still works for this process if storage is unavailable.
  }
};

const restoreSession = async (): Promise<void> => {
  if (idToken || restorePromise) {
    return restorePromise ?? Promise.resolve();
  }

  restorePromise = (async () => {
    try {
      const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (!stored) return;

      const value = JSON.parse(stored) as Partial<StoredAuthSession>;
      if (
        typeof value.idToken !== 'string' ||
        typeof value.refreshToken !== 'string' ||
        typeof value.expiresAt !== 'number'
      ) {
        await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
        return;
      }

      idToken = value.idToken;
      refreshToken = value.refreshToken;
      expiresAt = value.expiresAt;
    } catch {
      idToken = '';
      refreshToken = '';
      expiresAt = 0;
    }
  })();

  try {
    await restorePromise;
  } finally {
    restorePromise = null;
  }
};

const saveSession = async (payload: AuthPayload): Promise<string> => {
  const nextIdToken = payload.idToken ?? payload.id_token;
  const nextRefreshToken = payload.refreshToken ?? payload.refresh_token;

  if (!nextIdToken) {
    throw new Error('لم تُرجع Firebase رمز مصادقة صالحاً.');
  }

  idToken = nextIdToken;
  if (nextRefreshToken) refreshToken = nextRefreshToken;

  const expiresIn = Number(payload.expiresIn ?? payload.expires_in ?? 3600);
  expiresAt = Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000;

  await persistSession();
  return idToken;
};

export const signInAnonymously = async (): Promise<string> => {
  if (!isFirebaseConfigured() || !firebaseConfig.apiKey) {
    throw new Error('Firebase غير مهيأ بعد.');
  }

  // Restore the existing anonymous session first. Do not create a new
  // Firebase anonymous account on every cold launch.
  await restoreSession();
  if (idToken && refreshToken && Date.now() < expiresAt - REFRESH_MARGIN_MS) {
    return idToken;
  }

  return getAuthToken();
};

const createAnonymousSession = async (): Promise<string> => {
  const response = await fetchWithTimeout(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`تعذر تسجيل الدخول إلى Firebase (${response.status}). ${detail.slice(0, 180)}`);
  }

  return saveSession(await response.json() as AuthPayload);
};

const refreshSession = async (): Promise<string> => {
  if (!firebaseConfig.apiKey) {
    throw new Error('Firebase API Key غير متوفر.');
  }

  await restoreSession();

  if (!refreshToken) {
    return createAnonymousSession();
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  }).toString();

  const response = await fetchWithTimeout(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
  );

  if (!response.ok) {
    // A revoked/invalid refresh token requires a new anonymous session.
    refreshToken = '';
    idToken = '';
    expiresAt = 0;
    try { await AsyncStorage.removeItem(AUTH_STORAGE_KEY); } catch {}
    return createAnonymousSession();
  }

  return saveSession(await response.json() as AuthPayload);
};

export const getAuthToken = async (forceRefresh = false): Promise<string> => {
  if (!isFirebaseConfigured()) return '';

  await restoreSession();

  if (!forceRefresh && idToken && Date.now() < expiresAt - REFRESH_MARGIN_MS) {
    return idToken;
  }

  if (!refreshPromise) {
    refreshPromise = refreshSession();
  }

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
};

export const clearAuthSession = async (): Promise<void> => {
  idToken = '';
  refreshToken = '';
  expiresAt = 0;
  refreshPromise = null;
  try {
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
};
