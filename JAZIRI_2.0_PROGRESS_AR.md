# JAZIRI IPTV 2.0 / 2.1 — تقدم التنفيذ

## شرط الحفاظ على الشاشة الرئيسية
- `app/home.tsx` مطابق للنسخة الأصلية في الأرشيف، ولم يُعدّل.
- لا تشمل التحديثات الحالية شاشة Home.

## تحديثات الواجهة السابقة
- `components/TVBrowse.tsx`: تحسين الترويسة والعدد والتخطيط المتجاوب مع الحفاظ على التحميل التدريجي.
- `components/AppSidebar.tsx`: تحسين الشريط الجانبي وإضافة الوصول إلى دليل البرامج.
- `components/MediaCard.tsx` و`components/ChannelCard.tsx`: ضبط الحواف والمسافات.
- `app/search.tsx`, `app/settings.tsx`, `app/guide.tsx`, `app/match-day.tsx`: تحسين تخطيطات العرض العريض وAndroid TV.

## 3. تطوير مشغّل الفيديو
- `components/player/VlcFallbackPlayer.tsx`: قراءة مسارات الصوت والترجمة من حدث تحميل VLC وتطبيق المسار المختار، مع دعم سرعة التشغيل ونسبة أبعاد الصورة.
- `components/player/PlayerExtras.tsx`: توصيل لوحة إعدادات الصوت والصورة بالمشغّل وإضافة سرعات 0.5x إلى 2x وأبعاد صورة إضافية.
- تبقى آلية VLC/ExoPlayer وإعادة الاتصال واستئناف المشاهدة الحالية قائمة.
- تظهر المسارات فقط إذا أرسلها مصدر الفيديو؛ التطبيق لا ينشئ ترجمة أو مسارات صوت غير موجودة في البث.

## 4. إدارة المشتركين والاشتراكات
- `app/admin/index.tsx`: تسجيل دخول إداري بالبريد وكلمة المرور لحساب Firebase Authentication منفصل عن كود المشاهدة، مع التحقق من claim `admin=true`.
- `app/admin/users.tsx`: واجهة لعرض أكواد الاشتراك، إنشاء كود جديد، التفعيل/التعطيل، تمديد 30 يومًا، فك ارتباط جهاز، والحذف بعد التأكيد.
- `services/adminAuth.ts`: تسجيل دخول إداري واحتفاظ مؤقت بالرمز في ذاكرة التطبيق فقط؛ لا يخزن كلمة المرور أو refresh token محليًا.
- `services/adminApi.ts`: عميل API يرسل ID token إلى الخادم.
- `functions/src/index.ts`: Firebase Cloud Function تتحقق من الرمز مع فحص الإلغاء وتفرض `admin === true`، ثم تنفذ عمليات الاشتراك على Realtime Database باستخدام Admin SDK.
- أسماء المشتركين تحفظ في `admin_subscriptions` المحمي من وصول تطبيق المشاهدة؛ لا تحفظ ضمن سجل الكود الذي يقرأه العميل.
- تم تعديل تحقق تسجيل الدخول في `context/AppContext.tsx` لرفض السجل المعطّل صراحةً حتى لو احتوى على حقول مدة قديمة، ورفض تاريخ الانتهاء غير الصالح عند استعادة الجلسة.
- `functions/scripts/set-admin.mjs`: سكربت لمنح claim المدير لحساب موثوق من بيئة إدارية آمنة.
- `firebase.json` و`.firebaserc`: إعداد نقطة نشر Cloud Functions للمشروع الحالي.

### حدود يجب معرفتها
- نظام الدخول الحالي للمشاهدين يعتمد أكواد `app_config/{code}`. شاشة الإدارة تدير هذه الأكواد؛ لا تنشئ أو تحذف هويات Firebase Authentication الخاصة بالمشتركين.
- إدارة الاشتراكات لن تعمل على Firebase قبل نشر Cloud Function وإعداد حساب المدير. تعليمات ذلك في `ADMIN_MANAGEMENT_SETUP_AR.md`.
- يجب تفعيل Email/Password في Firebase Authentication وإنشاء حساب مدير، ثم منح حسابه `admin=true` من Admin SDK. لا يمكن منح هذا الامتياز من التطبيق.
- لا يوضع مفتاح Service Account في التطبيق أو ZIP. استخدمه فقط من بيئة إدارية موثوقة وخارج مجلد المشروع.

## التحقق
- تم إجراء فحص تحويل/تحليل TypeScript syntax على 54 ملف TypeScript/TSX، ولم تظهر أخطاء صياغة، كما تم فحص إعدادات JSON وملف سكربت Node.
- لم يمكن إجراء `pnpm run typecheck` أو بناء التطبيق بالكامل في بيئة إعداد هذه الحزمة لعدم وجود `node_modules` أو `pnpm`.
- لم يتم نشر Firebase Cloud Function أو اختبارها على مشروع Firebase الحي من هنا؛ يجب تنفيذ خطوات النشر والاختبار الموضحة في `ADMIN_MANAGEMENT_SETUP_AR.md`.
- لا يعني فحص syntax أن فحص TypeScript الكامل أو بناء Android نجح.
