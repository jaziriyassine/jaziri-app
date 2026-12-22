JAZIRI IPTV — ملفات تقوية الأمان والمشغل

هذه الحزمة تحتوي على الملفات التي تغيرت في هذه الجولة فقط، وليست نسخة المشروع الكاملة.

طريقة التركيب:
1) فك ضغط هذه الحزمة داخل مجلد جذر مشروع JAZIRI IPTV الحالي (النسخة التي تحتوي على UI_REBUILD_NOTES_AR.md).
2) وافق على استبدال الملفات الموجودة عند السؤال.
3) لا ترفع ملف .env أو مفاتيح Xtream/Sportmonks أو Firebase service-account إلى GitHub.
4) راجع SECURITY_RELEASE_CHECKLIST_AR.md قبل نشر database.rules.json في Firebase Console.
5) نفذ pnpm install --frozen-lockfile ثم pnpm typecheck ثم بناء Release على بيئة التطوير.

مهم:
- database.rules.json لا يتم تطبيقه تلقائياً على Firebase. يجب مراجعته ونشره يدوياً من Firebase Console.
- القواعد تمنع قراءة app_config/xtream عمداً لحماية بيانات Xtream. إذا كان تجديد روابط الحلقات يعتمد على هذه العقدة، انقل التجديد إلى Cloud Function/Backend آمن قبل نشر القواعد واختبر الحلقات.
- هذا التحديث لم ينتج APK ولم يتم اختباره على جهاز فعلي. لا يمكن وصفه بأنه إصدار نهائي معتمد قبل نجاح البناء وتجربة VLC وFirebase على أجهزة فعلية.
