# Match Day — إعداد Sportmonks بأمان

يستخدم المشروع مصدر Sportmonks Football API v3 لجلب مباريات اليوم مع `tvStations`.

**لا تضف مفتاح Sportmonks إلى `EXPO_PUBLIC_SPORTMONKS_API_TOKEN` في نسخة الإنتاج.** أي متغير يبدأ بـ `EXPO_PUBLIC_` يتم تضمينه في حزمة التطبيق ويمكن استخراجه من APK. احفظ المفتاح في خادم موثوق أو Firebase Cloud Function، واجعل التطبيق يطلب بيانات المباريات من endpoint عام محدود المعدل لا يكشف المفتاح.

ملف `utils/sports/sportmonks.ts` يحتفظ بعميل مباشر للتوافق مع بيئات التطوير القديمة، لكنه ليس مساراً آمناً لتوزيع مفتاح مدفوع داخل التطبيق. لا تستخدمه في Release مع مفتاح حقيقي قبل نقله إلى proxy خادمي.

Match Day يستطيع مطابقة اسم الناقل من `tvStations` مع قناة IPTV الموجودة في Firebase، ويشغّل القناة المطابقة عند الضغط على المباراة.
