JAZIRI IPTV - TypeScript fixes

انسخ الملفات الموجودة داخل هذا الأرشيف إلى نفس المسارات في مستودع GitHub واستبدل الملفات القديمة.

الملفات:
- app/series/[id].tsx
- app/settings.tsx
- components/AppSidebar.tsx
- context/AppContext.tsx
- data/firebaseAuth.ts
- data/lazyCatalog.ts
- hooks/useColors.ts

ملاحظات:
- تم حذف الخاصية inverted غير المدعومة في ScrollView.
- تم نقل تتبع التركيز في عناصر SwitchRow وOptionButton إلى onFocus/onBlur.
- تم إزالة focused من callbacks التي لا تدعمه PressableStateCallbackType.
- تم إضافة تعريفات حقول Firebase snake_case.
- تم إصلاح type predicate في lazyCatalog.
- تم ضبط نوع hasMore صراحة على boolean.
- تم إصلاح cast الخاص بلوحة الألوان مع إبقاء radius منفصلًا.

لم يتم تعديل VLC أو روابط التشغيل أو إعدادات البث.
هذا الأرشيف لم يتم اختباره داخل GitHub Actions؛ شغّل workflow للتحقق بعد استبدال الملفات.
