import { firebaseConfig } from '@/config/firebase';
import { getAdminIdToken } from '@/services/adminAuth';

export type ManagedSubscription = {
  code: string;
  customerName: string;
  active: boolean;
  expiryDate: string | null;
  deviceBound: boolean;
  legacy: boolean;
  createdAt: number | null;
};

export type SubscriptionPage = {
  items: ManagedSubscription[];
  nextCursor: string | null;
};

const ADMIN_API_URL = (firebaseConfig.adminApiUrl ||
  `https://europe-west1-${firebaseConfig.projectId || 'jaziri-s-iptv'}.cloudfunctions.net/adminApi`
).replace(/\/$/, '');

async function adminRequest<T>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  const token = await getAdminIdToken();
  const response = await fetch(`${ADMIN_API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await response.json().catch(() => null) as
    | T
    | { error?: string; message?: string }
    | null;

  if (!response.ok) {
    const message = payload && typeof payload === 'object'
      ? ('error' in payload ? payload.error : 'message' in payload ? payload.message : undefined)
      : undefined;
    throw new Error(message || `تعذر تنفيذ طلب الإدارة (${response.status}).`);
  }
  if (payload === null) throw new Error('استجاب الخادم ببيانات غير صالحة.');
  return payload as T;
}

export async function verifyAdminAccess(): Promise<void> {
  await adminRequest<{ ok: true; uid: string }>('/me', 'GET');
}

export function listSubscriptions(limit = 200, cursor?: string): Promise<SubscriptionPage> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  return adminRequest<SubscriptionPage>(`/subscriptions?${params.toString()}`, 'GET');
}

export function createSubscription(input: { customerName: string; durationDays: number }): Promise<{ code: string; expiryDate: string }> {
  return adminRequest('/subscriptions', 'POST', input);
}

export function updateSubscription(
  code: string,
  input: { active?: boolean; extendDays?: number; resetDevice?: boolean; customerName?: string },
): Promise<{ ok: true; expiryDate?: string | null }> {
  return adminRequest(`/subscriptions/${encodeURIComponent(code)}`, 'PATCH', input);
}

export function deleteSubscription(code: string): Promise<{ ok: true }> {
  return adminRequest(`/subscriptions/${encodeURIComponent(code)}`, 'DELETE');
}
