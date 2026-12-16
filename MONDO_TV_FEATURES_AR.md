# ميزات Android TV الجديدة — دليل سريع

هذا الملف يشرح كل ما أُضيف للمشروع في هذه الدفعة، وأين تجده، وأي خطوات يدوية
تحتاجها قبل البناء.

## 1) المفضلة + متابعة المشاهدة + سجل المشاهدة
- الملف: `context/LibraryContext.tsx` (مُضاف في `app/_layout.tsx` كـ`LibraryProvider`).
- زر النجمة ⭐ ظاهر الآن على `ChannelCard` و`MediaCard` مباشرة.
- شاشة `home.tsx` تعرض صف "متابعة المشاهدة" (بشريط تقدّم) وصف "المفضلة" تلقائيًا
  عند وجود عناصر.
- التخزين محلي عبر AsyncStorage (لا يحتاج Firebase)، مع تحديد أقصى لعدد
  العناصر المحفوظة (60 لمتابعة المشاهدة، 200 للسجل) لتفادي تضخّم AsyncStorage.
- منطق "انتهى المحتوى": يُعتبر منتهيًا إذا تبقّى أقل من 20 ثانية أو تمت مشاهدة
  92% منه — عندها يُحذف من "متابعة المشاهدة" ويُسجَّل في السجل.

## 2) نظام InputManager + FocusManager (Android TV / TV Box)
- `utils/tv/FocusManager.tsx`: يحل مشكلة حقيقية في هذا المشروع — استعمال
  `FlatList` بخاصية `inverted` (لدعم RTL) يُخرّب خوارزمية Android الهندسية
  للتنقل بالـD-pad. الحل: ربط صريح لـ`nextFocusUp/Down/Left/Right` بمقابض
  العناصر الحقيقية. مُفعَّل حاليًا في `app/channels.tsx` (شرائح التصنيف + قائمة
  القنوات)؛ يمكن تعميمه على `movies.tsx`/`series.tsx` بنفس الطريقة.
- `utils/tv/InputManager.ts`: نقطة مركزية لـ:
  - زر الرجوع (`pushBackHandler`) — مُستعمل حاليًا في `app/player.tsx`.
  - أزرار CH+/CH- الفعلية على الريموت (`onChannelKey`) — تحتاج الموديول
    الأصلي أدناه.

## 3) موديول أصلي لأزرار الريموت (CH+/CH-) + دعم Android TV Launcher
- `plugins/withAndroidTV.js` (Expo config plugin) يُضيف تلقائيًا عند تشغيل
  `expo prebuild`:
  - `uses-feature android.software.leanback` + intent-filter
    `LEANBACK_LAUNCHER` حتى يظهر التطبيق في واجهة تلفزيون Android TV، ليس فقط
    كتطبيق هاتف.
  - موديول Java صغير (`HardwareKeyModule` + `HardwareKeyPackage`) يلتقط
    `onKeyDown` في `MainActivity` ويبثّه لـJS كحدث `HardwareKeyEvent`
    (`utils/tv/InputManager.ts` يستهلكه).
- **مهم:** الموديول يحتاج معرفة اسم حزمة Android (`android.package`). ضبطته
  مؤقتًا في `app.json` على `com.jaziri.iptv` — غيّره إلى الاسم النهائي الذي
  تريده **قبل** أول `expo prebuild` (تغييره لاحقًا يتطلب حذف مجلد `android/`
  وإعادة `prebuild`).
- إذا بنيت بدون prebuild (Expo Go)، الموديول غير موجود ببساطة، والتطبيق
  يستمر يعمل عاديًا بدون هذه الميزة (`hasHardwareKeySupport()` ترجع false).
- أضفت `@expo/config-plugins` إلى `devDependencies` — إذا فشل التثبيت بسبب
  رقم إصدار غير متطابق مع نسخة `expo`، عدّل الرقم في `package.json` ليطابق.

## 4) إعادة تصميم Player Recovery (حذف إعادة الاتصال الدورية غير الضرورية)
في `app/player.tsx`، حذفت بالكامل:
- التحديث الدوري لكل بث مباشر كل 20 ثانية (`live-refresh`).
- إعادة الاتصال الدورية "الاستباقية" كل 45 ثانية لكل المحتوى (`keepalive`).

كانت الاثنتان تُعيدان تحميل الفيديو بشكل كامل حتى لو كان يعمل بلا مشاكل، مما
يسبب قطعة صورة/صوت غير ضرورية. الباقي الآن:
- كشف "تعليق" حقيقي (stall detection): إذا توقف تقدّم الوقت فعليًا لأكثر من
  11 ثانية أثناء التشغيل → إعادة اتصال.
- إعادة محاولة تلقائية عند خطأ صريح من المشغل، بتصاعد زمني (backoff).
- تحديث سلس قبل نهاية مقاطع HLS للفيديو حسب الطلب فقط (أفلام/حلقات).

## 5) Channel Zapper + CH+/CH- + EPG + بحث شامل
- `components/ChannelZapper.tsx`: لوحة جانبية في شاشة المشغل (تظهر فقط للبث
  المباشر) فيها زر "القناة التالية/السابقة" (focusable بالـD-pad) + عرض
  "الآن/بعده" من EPG.
- التبديل بين القنوات يستبدل مصدر الفيديو فقط (`player.replaceAsync`) دون
  الخروج من شاشة المشغل أو إعادة تحميلها بالكامل.
- أزرار CH+/CH- الفعلية على الريموت (إن توفرت، انظر النقطة 3) تُبدّل القناة
  مباشرة عبر `InputManager.onChannelKey`.
- `utils/epg.ts`: يجلب EPG عبر Xtream Codes API (`get_short_epg`). **يحتاج**
  أن يكون معرّف القناة في Firebase رقميًا ومطابقًا لـ`stream_id` في Xtream —
  إذا لم يكن كذلك، يُخفى قسم EPG بهدوء دون أي خطأ ظاهر للمستخدم.
- `app/search.tsx`: بحث شامل عبر القنوات + الأفلام + المسلسلات المحمّلة
  حاليًا في الذاكرة (بدون طلب شبكة إضافي)، مع رابط سريع من أيقونة 🔍 في
  الصفحة الرئيسية.

## نقاط تحتاج انتباهك قبل البناء
1. راجع `android.package` في `app.json` (حاليًا `com.jaziri.iptv`).
2. تأكد أن بيانات Xtream في `app_config/xtream` على Firebase صحيحة إذا تريد
   EPG فعليًا.
3. لم أُشغّل `pnpm install` أو `tsc --noEmit` فعليًا في هذه البيئة (لا توجد
   أدوات pnpm/شبكة كاملة هنا) — راجع بسرعة عبر `pnpm install && pnpm
   typecheck` قبل رفع البناء لـGitHub Actions.
4. يمكنك تعميم `useFocusGrid` من `utils/tv/FocusManager.tsx` على شاشات
   `movies.tsx`/`series.tsx` بنفس الأسلوب المستعمل في `channels.tsx`.
