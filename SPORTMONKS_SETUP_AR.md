# Match Day

يستخدم Match Day مصدر Sportmonks Football API v3 لجلب مباريات اليوم مع `tvStations` في نفس الطلب.

أضف مفتاحك إلى بيئة البناء:

`EXPO_PUBLIC_SPORTMONKS_API_TOKEN=...`

لا تضع المفتاح داخل ملفات المصدر أو Git. عند نشر التطبيق للإنتاج، يفضل نقل الطلب إلى backend/proxy وإزالة المفتاح من حزمة التطبيق.

Match Day يحاول مطابقة اسم الناقل من `tvStations` مع قناة IPTV الموجودة في Firebase، ويشغّل القناة المطابقة عند الضغط على المباراة.
