import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { onRequest } from 'firebase-functions/v2/https';

initializeApp({ databaseURL: 'https://jaziri-s-iptv-default-rtdb.europe-west1.firebasedatabase.app' });

const REGION = 'europe-west1';
const MAX_PAGE_SIZE = 200;
const DAY_MS = 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{3,80}$/;

type SubscriptionRecord = {
  active?: boolean;
  activated?: boolean;
  expiry_date?: string;
  device_id?: string;
  activation_date?: number;
  duration_days?: number;
  customer_name?: string;
  created_at?: number;
  updated_at?: number;
};

type HttpRequest = { headers: { authorization?: string | string[] }; method: string; path: string; query: Record<string, unknown>; body?: Record<string, unknown> };
type HttpResponse = { status(code: number): HttpResponse; json(body: unknown): void; send(body: string): void };

function sendError(res: HttpResponse, status: number, message: string) {
  res.status(status).json({ error: message });
}

function asRecord(value: unknown): SubscriptionRecord {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as SubscriptionRecord;
  }
  if (typeof value === 'boolean') return { active: value };
  return {};
}

function publicSubscription(code: string, value: unknown, metadataValue?: unknown) {
  const record = asRecord(value);
  const metadata = metadataValue && typeof metadataValue === 'object' && !Array.isArray(metadataValue)
    ? metadataValue as { customer_name?: unknown }
    : {};
  const legacy = typeof value === 'boolean';
  const activeFlag = legacy
    ? value === true
    : record.active === false && record.activated !== true
      ? false
      : record.active === true || record.activated === true || Boolean(
          typeof record.activation_date === 'number' &&
          typeof record.duration_days === 'number' &&
          record.duration_days > 0,
        );
  const hasExpiry = typeof record.expiry_date === 'string';
  const expiryTime = hasExpiry ? Date.parse(record.expiry_date!) : Number.NaN;
  const invalidOrExpired = hasExpiry && (!Number.isFinite(expiryTime) || expiryTime < Date.now());
  const active = activeFlag && !invalidOrExpired;

  return {
    code,
    customerName: typeof metadata.customer_name === 'string'
      ? metadata.customer_name
      : typeof record.customer_name === 'string' ? record.customer_name : '',
    active,
    expiryDate: typeof record.expiry_date === 'string' ? record.expiry_date : null,
    deviceBound: typeof record.device_id === 'string' && record.device_id.length > 0,
    legacy,
    createdAt: typeof record.created_at === 'number' ? record.created_at : null,
  };
}

function safeDuration(value: unknown): number | null {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 3650) return null;
  return days;
}

async function requireAdmin(request: HttpRequest) {
  const header = request.headers.authorization;
  const authorization = Array.isArray(header) ? header[0] ?? '' : header ?? '';
  if (!authorization.startsWith('Bearer ')) {
    throw Object.assign(new Error('تسجيل دخول المدير مطلوب.'), { status: 401 });
  }
  const idToken = authorization.slice('Bearer '.length).trim();
  if (!idToken) throw Object.assign(new Error('رمز الدخول غير موجود.'), { status: 401 });

  const decoded = await getAuth().verifyIdToken(idToken, true);
  if (decoded.admin !== true) {
    throw Object.assign(new Error('ليس لديك صلاحية إدارة المستخدمين.'), { status: 403 });
  }
  return decoded;
}

async function writeAdminAudit(uid: string, action: string, code?: string) {
  try {
    await getDatabase().ref('admin_audit').push({
      uid,
      action,
      ...(code ? { code } : {}),
      created_at: Date.now(),
    });
  } catch (error) {
    // An audit write failure must not hide the result of a completed subscription operation.
    console.warn('[adminApi] Could not write admin audit entry:', error);
  }
}

export const adminApi = onRequest({ region: REGION, cors: true, maxInstances: 5 }, async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  try {
    const admin = await requireAdmin(req);
    const database = getDatabase();
    const parts = req.path.split('/').filter(Boolean).map((part) => decodeURIComponent(part));

    if (parts.length === 1 && parts[0] === 'me' && req.method === 'GET') {
      res.status(200).json({ ok: true, uid: admin.uid });
      return;
    }

    if (parts.length === 1 && parts[0] === 'subscriptions' && req.method === 'GET') {
      const requestedLimit = Number(req.query.limit ?? 100);
      const limit = Number.isInteger(requestedLimit)
        ? Math.max(1, Math.min(MAX_PAGE_SIZE, requestedLimit))
        : 100;
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : '';
      const baseQuery = database.ref('app_config').orderByKey();
      const query = cursor
        ? baseQuery.startAt(cursor).limitToFirst(limit + 3)
        : baseQuery.limitToFirst(limit + 2);
      const snapshot = await query.get();
      const entries = Object.entries((snapshot.val() ?? {}) as Record<string, unknown>)
        .filter(([code]) => CODE_PATTERN.test(code) && code.toLowerCase() !== 'xtream' && (!cursor || code > cursor))
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
      const hasMore = entries.length > limit;
      const selectedEntries = entries.slice(0, limit);
      let metadata: Record<string, unknown> = {};
      if (selectedEntries.length > 0) {
        const metadataSnapshot = await database.ref('admin_subscriptions')
          .orderByKey()
          .startAt(selectedEntries[0][0])
          .endAt(selectedEntries[selectedEntries.length - 1][0])
          .get();
        metadata = (metadataSnapshot.val() ?? {}) as Record<string, unknown>;
      }
      const page = selectedEntries.map(([code, value]) =>
        publicSubscription(code, value, metadata[code]),
      );
      res.status(200).json({
        items: page,
        nextCursor: hasMore && page.length > 0 ? page[page.length - 1].code : null,
      });
      return;
    }

    if (parts.length === 1 && parts[0] === 'subscriptions' && req.method === 'POST') {
      const customerName = typeof req.body?.customerName === 'string'
        ? req.body.customerName.trim().slice(0, 80)
        : '';
      const durationDays = safeDuration(req.body?.durationDays);
      if (!durationDays) {
        sendError(res, 400, 'مدة الاشتراك يجب أن تكون من يوم واحد إلى 3650 يومًا.');
        return;
      }

      const now = Date.now();
      const expiryDate = new Date(now + durationDays * DAY_MS).toISOString();
      let code = '';
      let created = false;
      for (let attempt = 0; attempt < 5 && !created; attempt += 1) {
        code = `JZ-${randomBytes(5).toString('hex').toUpperCase()}`;
        const result = await database.ref(`app_config/${code}`).transaction(
          (current) => current === null ? {
            active: true,
            activated: false,
            activation_date: now,
            duration_days: durationDays,
            expiry_date: expiryDate,
            created_at: now,
            updated_at: now,
          } : undefined,
          undefined,
          false,
        );
        created = result.committed;
      }
      if (!created) {
        sendError(res, 503, 'تعذر إنشاء كود فريد. أعد المحاولة.');
        return;
      }
      if (customerName) {
        try {
          await database.ref(`admin_subscriptions/${code}`).set({
            customer_name: customerName,
            created_at: now,
            updated_at: now,
          });
        } catch (error) {
          await database.ref(`app_config/${code}`).remove().catch(() => undefined);
          throw error;
        }
      }
      await writeAdminAudit(admin.uid, 'create_subscription', code);
      res.status(201).json({ code, expiryDate });
      return;
    }

    if (parts.length === 2 && parts[0] === 'subscriptions') {
      const code = parts[1];
      if (!CODE_PATTERN.test(code) || code.toLowerCase() === 'xtream') {
        sendError(res, 400, 'كود الاشتراك غير صالح.');
        return;
      }
      const reference = database.ref(`app_config/${code}`);

      if (req.method === 'PATCH') {
        const input = req.body ?? {};
        const allowed = ['active', 'extendDays', 'resetDevice', 'customerName'];
        if (!Object.keys(input).every((key) => allowed.includes(key))) {
          sendError(res, 400, 'طلب التعديل يحتوي حقولًا غير مسموحة.');
          return;
        }
        if (input.active !== undefined && typeof input.active !== 'boolean') {
          sendError(res, 400, 'قيمة حالة الاشتراك غير صالحة.');
          return;
        }
        if (input.resetDevice !== undefined && typeof input.resetDevice !== 'boolean') {
          sendError(res, 400, 'قيمة إعادة ربط الجهاز غير صالحة.');
          return;
        }
        const extendDays = input.extendDays === undefined ? null : safeDuration(input.extendDays);
        if (input.extendDays !== undefined && !extendDays) {
          sendError(res, 400, 'عدد أيام التمديد غير صالح.');
          return;
        }
        if (input.customerName !== undefined && typeof input.customerName !== 'string') {
          sendError(res, 400, 'اسم المشترك غير صالح.');
          return;
        }

        const now = Date.now();
        let nextExpiry: string | null = null;
        let shouldUpdateCustomerName = false;
        let nextCustomerName = '';
        const result = await reference.transaction((current) => {
          shouldUpdateCustomerName = input.customerName !== undefined;
          nextCustomerName = typeof input.customerName === 'string'
            ? input.customerName.trim().slice(0, 80)
            : '';
          // أول استدعاء للمعاملة قد يستلم null من الكاش الفارغ؛ إرجاعه يجعل Firebase
          // تعيد المحاولة بالقيمة الحقيقية بدل إلغاء العملية.
          if (current === null) return current;
          const record = asRecord(current);
          if (input.active === true) {
            record.active = true;
            record.activated = false;
          } else if (input.active === false) {
            record.active = false;
            record.activated = false;
          }
          if (extendDays) {
            const storedExpiry = typeof record.expiry_date === 'string'
              ? Date.parse(record.expiry_date)
              : Number.NaN;
            const base = Number.isFinite(storedExpiry) ? Math.max(now, storedExpiry) : now;
            nextExpiry = new Date(base + extendDays * DAY_MS).toISOString();
            record.expiry_date = nextExpiry;
            record.activation_date = now;
            record.duration_days = extendDays;
            record.active = true;
          }
          if (input.resetDevice === true) delete record.device_id;
          if (input.customerName !== undefined) {
            delete record.customer_name;
          } else if (typeof record.customer_name === 'string') {
            // Move any legacy customer name out of the client-readable app_config record.
            shouldUpdateCustomerName = true;
            nextCustomerName = record.customer_name;
            delete record.customer_name;
          }
          record.updated_at = now;
          return record;
        }, undefined, false);

        if (!result.committed || !result.snapshot.exists()) {
          sendError(res, 404, 'كود الاشتراك غير موجود.');
          return;
        }
        if (shouldUpdateCustomerName) {
          const metadataRef = database.ref(`admin_subscriptions/${code}`);
          if (nextCustomerName) {
            await metadataRef.update({ customer_name: nextCustomerName, updated_at: now });
          } else {
            await metadataRef.child('customer_name').remove();
            await metadataRef.update({ updated_at: now });
          }
        }
        await writeAdminAudit(admin.uid, 'update_subscription', code);
        res.status(200).json({ ok: true, expiryDate: nextExpiry });
        return;
      }

      if (req.method === 'DELETE') {
        const snapshot = await reference.get();
        if (!snapshot.exists()) {
          sendError(res, 404, 'كود الاشتراك غير موجود.');
          return;
        }
        await database.ref().update({
          [`app_config/${code}`]: null,
          [`admin_subscriptions/${code}`]: null,
        });
        await writeAdminAudit(admin.uid, 'delete_subscription', code);
        res.status(200).json({ ok: true });
        return;
      }
    }

    sendError(res, 404, 'المسار المطلوب غير موجود.');
  } catch (error) {
    const status = typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 500;
    if (status >= 400 && status < 500) {
      sendError(res, status, error instanceof Error ? error.message : 'طلب غير مسموح.');
    } else {
      console.error('[adminApi] Request failed:', error);
      sendError(res, 500, 'حدث خطأ داخلي أثناء تنفيذ العملية.');
    }
  }
});
