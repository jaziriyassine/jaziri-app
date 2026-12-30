# إصلاحات JAZIRI IPTV

هذا الأرشيف يحتوي الملفات المعدّلة فقط، إضافة إلى فيديو المقدمة.

## الملفات

- `app/index.tsx` — تشغيل فيديو المقدمة عند فتح التطبيق، مع زر تخطي والانتقال بعد نهاية الفيديو إلى شاشة الدخول أو الصفحة الرئيسية.
- `assets/videos/JAZIRI_IPTV_intro.mp4` — فيديو المقدمة MP4.
- `app/series/[id].tsx` — إزالة الخاصية `inverted` غير المدعومة من `ScrollView`، مع الحفاظ على ترتيب المواسم من اليمين إلى اليسار.
- `app/settings.tsx` — يعالج استعمال `focused` عبر النوع المحدّث في `FocusPressable`.
- `components/FocusPressable.tsx` — إضافة `focused` إلى حالة دالة `style` المخصصة.
- `components/ChannelCard.tsx` — إزالة خاصية `cachePolicy` المكررة.
- `context/AppContext.tsx` — تثبيت نوع متغير `more` كـ `boolean` في حلقة تحميل المكتبة.

## طريقة الدمج

فك ضغط الأرشيف داخل جذر المشروع، ووافق على استبدال الملفات الموجودة مع الحفاظ على المسارات كما هي.

بعدها شغّل:

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
```

ملاحظة: لم أتمكن من تشغيل TypeScript محلياً في بيئة إعداد الأرشيف لأن تثبيت الحزم تعذّر بسبب عدم توفر اتصال بسجل npm. لذلك يجب تشغيل أمر `typecheck` في بيئة المشروع للتأكد النهائي.
