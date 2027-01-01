# تجهيز نسخة الإصدار

## 1) أنشئ مفتاح التوقيع (مرة واحدة فقط، على جهازك، يتطلب Java)
    keytool -genkeypair -v -keystore jaziri-release.keystore -alias jaziri -keyalg RSA -keysize 2048 -validity 10000
**احتفظ بنسختين من الملف وكلمة المرور. إذا ضاع المفتاح لن تستطيع تحديث التطبيق عند المشتركين.**
لا ترفعه إلى GitHub.

## 2) حوّله إلى نص
- Linux: `base64 -w0 jaziri-release.keystore`
- macOS: `base64 -i jaziri-release.keystore`
- Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\jaziri-release.keystore"))`

## 3) أضف الأسرار في GitHub
Settings ← Secrets and variables ← Actions:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS` (القيمة: jaziri)
- `ANDROID_KEY_PASSWORD` (نفس كلمة مرور المخزن ما لم تختر غيرها)

## 4) ابنِ النسخة
Actions ← Build JAZIRI IPTV Android ← Run workflow. البناء يفشل إن نقص سر أو كان التوقيع بمفتاح debug.

## مهم: المشتركون الحاليون
- يجب حذف النسخة القديمة ثم تثبيت الجديدة (التوقيع تغيّر).
- معرّف الجهاز في أندرويد يتغيّر مع مفتاح التوقيع، فسيظهر "هذا الكود مخصص لجهاز آخر". أعد ربط أكوادهم من لوحة الإدارة.

## عند كل إصدار جديد
ارفع `version` في `app.json`. رقم `versionCode` يزيد تلقائيًا.
