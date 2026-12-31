import { firebaseConfig } from '@/config/firebase';

type FirebaseTokenResponse = {
  idToken?: string;
  refreshToken?: string;
  expiresIn?: string;
  id_token?: string;
  refresh_token?: string;
  expires_in?: string;
  error?: { message?: string };
};

type AdminSession = {
  idToken: string;
  refreshToken: string;
  expiresAt: number;
};

let adminSession: AdminSession | null = null;
let refreshTask: Promise<string> | null = null;

const REQUEST_TIMEOUT_MS = 15000;
const REFRESH_MARGIN_MS = 5 *  60 * 1000;

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const payload = await response.json() as T & { error?: { message?: string } };
    if (!response.ok) {
      const message = payload && typeof payload === 'object' && 'error' in payload
        ? String(payload.error?.message ?? '')
        : '';
      throw new Error(message || `Firebase Authentication error (${response.status}).`);
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeClaims(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) throw new Error('Firebase returned an invalid ID token.');
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function applyToken(payload: FirebaseTokenResponse): string {
  const idToken = payload.idToken ?? payload.id_token;
  const nextRefreshToken = payload.refreshToken ?? payload.refresh_token;
  const expiresIn = Number(payload.expiresIn ?? payload.expires_in ?? 3600);
  if (!idToken || !nextRefreshToken) {
    throw new Error('لم تُرجع Firebase بيانات جلسة إدارية صالحة.');
  }
  const claims = decodeClaims(idToken);
  if (claims.admin !== true) {
    adminSession = null;
    throw new Error('هذا الحساب لا يحمل صلاحية المدير admin=true.');
  }
  adminSession = {
    idToken,
    refreshToken: nextRefreshToken,
    expiresAt: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000,
  };
  return idToken;
}

export async function signInAdmin(email: string, password: string): Promise<void> {
  const safeEmail = email.trim().toLowerCase();
  if (!safeEmail || !password) throw new Error('أدخل البريد الإلكتروني وكلمة المرور.');
  if (!firebaseConfig.apiKey) throw new Error('مفتاح Firebase API غير مضبوط.');

  const payload = await requestJson<FirebaseTokenResponse>(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: safeEmail, password, returnSecureToken: true }),
    },
  );
  applyToken(payload);
}

async function refreshAdminSession(): Promise<string> {
  if (!adminSession?.refreshToken || !firebaseConfig.apiKey) {
    adminSession = null;
    throw new Error('انتهت جلسة المدير. سجّل الدخول مجددًا.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: adminSession.refreshToken,
  }).toString();

  const payload = await requestJson<FirebaseTokenResponse>(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
  );
  return applyToken(payload);
}

export async function getAdminIdToken(forceRefresh = false): Promise<string> {
  if (!adminSession) throw new Error('سجّل الدخول بحساب المدير أولًا.');
  if (!forceRefresh && Date.now() < adminSession.expiresAt - REFRESH_MARGIN_MS) {
    return adminSession.idToken;
  }
  if (!refreshTask) refreshTask = refreshAdminSession();
  try {
    return await refreshTask;
  } finally {
    refreshTask = null;
  }
}

export function hasAdminSession(): boolean {
  return Boolean(adminSession);
}

export function signOutAdmin(): void {
  adminSession = null;
  refreshTask = null;
}
