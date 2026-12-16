# إعداد Firebase لتطبيق Jaziri Iptv

التطبيق يقرأ المحتوى من Firebase Realtime Database مباشرة، ويقرأ كود التفعيل من المسار المحدد فقط. أكواد الدخول موجودة تحت `app_config/{code}`. قاعدة البيانات المستخدمة هي:

`https://jaziri-s-iptv-default-rtdb.europe-west1.firebasedatabase.app`

يستخدم التطبيق رابط قاعدة البيانات أعلاه افتراضيًا. عند إضافة `EXPO_PUBLIC_FIREBASE_API_KEY` يستخدم Anonymous Authentication ويرسل رمز الجلسة مع كل قراءة. إذا لم تضف المفتاح، فلن تعمل قواعد القراءة التي تشترط `auth != null`؛ استخدم وضع المعاينة المحلي فقط أثناء التطوير أو أضف مفتاح Web ثم فعّل Anonymous.

## 1. إنشاء مشروع Firebase

1. افتح Firebase Console وأنشئ مشروعًا جديدًا.
2. من **Build → Realtime Database** اختر **Create Database**.
3. اختر أقرب منطقة لمستخدميك، ثم ابدأ بوضع **Locked mode**.
4. من **Project settings → General → Your apps** أضف Web app، وانسخ `apiKey` و`projectId`.
5. انسخ رابط قاعدة البيانات، مثل:
   `https://jaziri-s-iptv-default-rtdb.europe-west1.firebasedatabase.app`
6. من **Authentication → Sign-in method** فعّل **Anonymous**. يستخدم التطبيق هذا الحساب المؤقت لقراءة البيانات من دون وضع مفاتيح خاصة داخل التطبيق.
7. أضف المتغيرات الموجودة في `.env.example` إلى متغيرات بيئة التطبيق:
   - `EXPO_PUBLIC_FIREBASE_DATABASE_URL`
   - `EXPO_PUBLIC_FIREBASE_API_KEY`
   - `EXPO_PUBLIC_FIREBASE_PROJECT_ID`

> `apiKey` الخاص بتطبيق Firebase Web ليس سرًا بحد ذاته. لا تضع أبدًا service account JSON أو `databaseSecret` أو مفتاح Admin داخل تطبيق Android.

## 2. قواعد Realtime Database المقترحة

هذه القواعد تمنع تنزيل شجرة `app_config` كاملة: التطبيق يطلب مسار الكود المباشر `app_config/{code}` بعد إنشاء جلسة Anonymous. المحتوى يقرأه المستخدم المسجل فقط، بينما الكتابة محظورة من التطبيق وتتم من Firebase Console أو لوحة إدارة آمنة مستقبلًا.

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "app_config": {
      "$code": {
        ".read": "auth != null && data.exists()",
        ".write": false,
        ".validate": "newData.isBoolean() || newData.hasChildren()",
        "active": { ".validate": "newData.isBoolean()" },
        "expiry_date": { ".validate": "newData.isString()" },
        "device_id": { ".validate": "newData.isString()" }
      }
    },
    "channels_by_category": {
      ".read": "auth != null",
      "$category": {
        "$channelId": { ".write": false }
      }
    },
    "movies": {
      ".read": "auth != null",
      ".indexOn": ["genre"],
      "$movieId": { ".write": false }
    },
    "series_full_details": {
      ".read": "auth != null",
      ".indexOn": ["genre"],
      "$seriesId": { ".write": false }
    }
  }
}
```

### ملاحظة مهمة عن ربط الجهاز

إذا كان `device_id` موجودًا في الكود، يرفض التطبيق استخدامه على جهاز مختلف. أما تعبئة `device_id` لأول جهاز بشكل آمن فلا ينبغي أن تتم من العميل مباشرة لأن العميل لا يملك صلاحية كتابة. في الإنتاج استخدم Cloud Function أو لوحة إدارة موثوقة تقوم بربط أول جهاز بعد التحقق من الكود. لا تفتح صلاحية الكتابة للعميل.

## 3. الهيكلة الجذرية

الصق كل مثال من الأمثلة التالية كعقدة مستقلة داخل Realtime Database:

```text
channels_by_category/
  3/
    21183/
movies/
  13907/
series_full_details/
  6/
app_config/
  YASSINE: true
  xtream/
    username: true
    password: true
    server: true
```



## 3A. استيراد ملف JSON الموحّد للقنوات (البنية الجديدة)

إذا كان ملف JSON الموحّد مستوردًا مباشرة داخل `channels_by_category`، فالبنية التي يدعمها التطبيق هي:

```json
{
  "categories": [
    {
      "name": "القنوات العالمية",
      "count": 8251,
      "channels": [
        {
          "id": "79541",
          "name": "اسم القناة",
          "logo": "https://example.com/logo.png",
          "url": "http://example.com/live/channel.ts",
          "original_category": "FRANCE UHD/FHD/HD"
        }
      ]
    }
  ],
  "total_categories": 11,
  "total_channels": 14093
}
```

المسار يكون:

```text
channels_by_category/
  categories/
    0/
      name
      count
      channels/
        0/
          id
          name
          logo
          url
          original_category
    1/
      ...
  total_categories
  total_channels
```

يدعم قارئ القنوات الآن هذه البنية الجديدة، ويحمّل القنوات على دفعات داخل كل تصنيف بدل تنزيل جميع قنوات التصنيف الكبير مرة واحدة. كما يدعم البنية القديمة `channels_by_category/{categoryId}/{channelId}` للتوافق مع قواعد البيانات السابقة.

**مهم:** لا تنشئ عقدة `categories` يدويًا إذا كنت قد استوردت JSON كاملًا بالفعل. تحقق فقط أن المسار الفعلي هو `channels_by_category/categories/0` وأنه يحتوي `name` و`channels`.

## 4. إضافة قناة جديدة

1. افتح **Realtime Database → Data**.
2. بجانب الجذر اضغط **+**، اكتب المفتاح `channels_by_category`.
3. داخلها أنشئ تصنيفًا رقميًا مثل `3`.
4. داخل `3` أنشئ معرفًا رقميًا مثل `21183`.
5. أضف الحقول المختصرة المستخدمة في التصدير:

```json
{
  "n": "اسم القناة",
  "i": "https://example.com/logo.png",
  "u": "https://example.com/live/stream.m3u8"
}
```

يدعم التطبيق أيضًا الحقول الطويلة `name` و`logo_url` و`stream_url`. الحقل `u` يمكن أن يكون رابط HLS بصيغة `m3u8` أو رابط بث مباشر يدعمه جهاز Android.

## 5. إضافة فيلم جديد

1. أنشئ عقدة `movies`.
2. أضف معرفًا رقميًا مثل `13907`.
3. أضف الحقول:

```json
{
  "title": "|FR|VO| Criminal Squad - 2018",
  "poster": "https://image.tmdb.org/t/p/w600_and_h900_bestv2/example.jpg",
  "stream_id": "13907",
  "stream_url": "http://example.com/movie/13907.mkv",
  "added_at": "1524355440"
}
```

يستخدم التطبيق `poster` و`stream_url` مباشرة، ويدعم أيضًا `poster_url` و`video_url`. للفيديو من YouTube استخدم:

```json
{
  "title": "Behind the Signal",
  "poster_url": "https://cdn.example.com/posters/behind-signal.jpg",
  "youtube_id": "dQw4w9WgXcQ",
  "genre": "Documentary",
  "duration": 52
}
```

> الأفضل استخدام استضافة فيديو مباشرة أو HLS مرخصة. مشغل التطبيق يمرر الرابط كما هو ولا يتجاوز حماية أو حقوق أي مزود.

## 6. إضافة مسلسل جديد

1. أنشئ عقدة `series_full_details`.
2. أضف معرفًا رقميًا مثل `6`.
3. التصدير الحالي للمسلسل يستخدم `info` و`seasons` و`episodes`:

```json
{
  "info": {
    "name": "The Rain (2018)",
    "cover": "https://image.tmdb.org/t/p/w600_and_h900_bestv2/example.jpg",
    "genre": "Drama",
    "plot": "وصف المسلسل"
  },
  "seasons": [
    {
      "season_number": 1,
      "name": "Saison 1",
      "episode_count": "8"
    }
  ],
  "episodes": [
    null,
    [
      {
        "id": "150943",
        "episode_num": 1,
        "title": "The Rain (2018) - S01E01",
        "info": {
          "name": "Restez à l'abri",
          "episode_run_time": 45,
          "duration_secs": 2700
        },
        "direct_source": ""
      }
    ]
  ]
}
```

الفهرس داخل `episodes` يطابق رقم الموسم؛ حلقات الموسم الأول تكون داخل `episodes[1]`. إذا كان `direct_source` فارغًا فلن يظهر رابط تشغيل مباشر للحلقة حتى يتم توفير رابط فيديو لها.

إذا كانت بيانات Xtream متاحة، يستطيع التطبيق بناء رابط الحلقة تلقائيًا بهذا الشكل:

```text
{server_url}/series/{username}/{password}/{episode_id}.{extension}
```

يُنظّف التطبيق الشرطة المائلة الأخيرة من `server_url`، ويزيل النقاط من بداية الامتداد، ويستخدم `mp4` تلقائيًا عند عدم وجود امتداد. يقرأ التطبيق إعدادات Xtream الأساسية مباشرة من `app_config/xtream`:

```text
app_config/
  xtream/
    server: "https://iptv.example.com/"
    username: "your-username"
    password: "your-password"
```

يقبل التطبيق أيضًا اسم الحقل `server_url` بدل `server`. إذا لم توجد قيم نصية صالحة في `app_config/xtream`، يعتمد التطبيق على `direct_source` أو `video_url` الموجود داخل Firebase. يمكن استخدام متغيرات `.env` كخيار احتياطي فقط.

## 7. إضافة كود دخول جديد

1. افتح عقدة `app_config`.
2. أضف مفتاحًا يساوي كود الدخول، مثل `YASSINE`.
3. اجعل قيمته Boolean:

```json
true
```

لتعطيل الكود اجعل قيمته:

```json
false
```

التطبيق يقرأ `app_config/{code}` مباشرة. إذا كانت القيمة `true` يسمح بالدخول دون تاريخ انتهاء، وإذا كانت `false` يرفض الكود. إذا كانت القيمة كائنًا، يسمح بالدخول ما لم تكن `active: false`، ويتحقق من `expiry_date` إن وُجد، ومن `device_id` إن كان محددًا. هذا يدعم بنية مثل `xtream` الموجودة حاليًا:

```json
{
  "username": true,
  "password": true,
  "server": true
}
```

ويمكن لاحقًا استخدام كائن بهذه الحقول عند الحاجة إلى انتهاء الصلاحية وربط الجهاز:

```json
{
  "active": true,
  "expiry_date": "2027-08-31T23:59:59.000Z",
  "device_id": ""
}
```

التطبيق يقرأ الأكواد من `app_config/{code}` فقط ولا يكتب إليها. احفظ `device_id` من لوحة إدارة موثوقة إذا أردت تقييد الكود بجهاز معين؛ لا تترك للتطبيق صلاحية ربط الجهاز أو تعديل الكود. تُحفظ الجلسة محليًا ويُعاد الدخول تلقائيًا عند فتح التطبيق. بعد حذف التطبيق أو بياناته، أدخل الكود مجددًا؛ لا يمكن البحث عن كود الجهاز تلقائيًا لأن قواعد القراءة تمنع تنزيل شجرة `app_config` كاملة.

## 8. الأداء والتحميل التدريجي

- بعد التفعيل يقرأ التطبيق جميع التصنيفات والقنوات والأفلام الموجودة في Firebase، ويقرأ المسلسلات على دفعات تلقائيًا عند النزول إلى نهاية القائمة. هذا ضروري لأن تصدير `series_full_details` الكامل كبير جدًا بالنسبة لذاكرة Android.
- شاشات القوائم تستخدم `FlatList`، والصور تستخدم `memory-disk` cache، بينما تبقى بيانات الكتالوج الكبيرة في الذاكرة أثناء الجلسة.
- لا يوجد حد نهائي للمسلسلات: كل ضغطة أو وصول إلى نهاية القائمة يطلب الدفعة التالية من Firebase حتى نهاية العقدة.
- إذا انقطع الاتصال بعد وجود كاش، يعرض التطبيق آخر صفحة محفوظة محليًا؛ وإذا لم يوجد كاش يظهر خطأ قابل لإعادة المحاولة.