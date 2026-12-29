إصلاحات JAZIRI IPTV
===================

الملفات الموجودة في هذا الأرشيف هي الملفات المعدلة فقط، مع الحفاظ على مساراتها الأصلية.

التغييرات:
1) app/home.tsx: إعادة بناء الصفحة الرئيسية بواجهة جديدة تشمل المحتوى المميز، متابعة المشاهدة، القنوات، الأفلام، المسلسلات، ومباريات اليوم.
2) app/_layout.tsx + package.json + pnpm-lock.yaml: تفعيل إبقاء الشاشة مستيقظة أثناء وجود التطبيق في المقدمة عبر expo-keep-awake.
3) components/player/VlcFallbackPlayer.tsx: إزالة شاشة/طبقة التحميل ورسالة إعادة الاتصال وأزرار إعادة الاتصال التي كانت تظهر فوق فيديو VLC. تبقى آلية إعادة الاتصال التلقائي كما هي.
4) components/ErrorFallback.tsx + utils/errorLog.ts + app/_layout.tsx: تسجيل أخطاء React الداخلية محلياً في AsyncStorage مع الرسالة وstack وcomponent stack، والاحتفاظ بسلوك إعادة تشغيل التطبيق.

طريقة التطبيق:
- فك الضغط في جذر مستودع jaziri-app مع السماح باستبدال الملفات.
- شغّل: pnpm install --frozen-lockfile
- ثم: pnpm run typecheck

ملاحظة التحقق:
تم التحقق من تحليل TypeScript/TSX للملفات المعدلة ومن سلامة package.json وpnpm-lock.yaml.
لم يتم تشغيل typecheck الكامل أو بناء APK في هذه البيئة لعدم توفر node_modules.
