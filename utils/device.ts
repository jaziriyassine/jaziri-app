import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Application from 'expo-application';

const DEVICE_ID_KEY = 'jaziri-device-id';

/**
 * getDeviceIdentifier
 * --------------------
 * يرجع معرّفًا فريدًا وثابتًا لهذا الجهاز/التركيب، يُستعمل للتحقق من device_id إذا كان محددًا مسبقًا في سجل الاشتراك على Firebase.
 *
 * ملاحظة مهمة: عنوان MAC الحقيقي للواي فاي **غير متاح** لتطبيقات الطرف
 * الثالث منذ أندرويد 6 (API 23) لأسباب خصوصية — أي محاولة لقراءته عبر
 * NetworkInterface أو WifiInfo ترجع قيمة وهمية ثابتة واحدة
 * (02:00:00:00:00:00) على كل الأجهزة وكل التطبيقات، فهو عديم الفائدة تمامًا
 * كمعرّف مميّز. البديل الرسمي المعتمد من Google لهذا الغرض بالضبط هو
 * ANDROID_ID (Settings.Secure.ANDROID_ID) — فريد لكل تركيب تطبيق/جهاز،
 * ويبقى ثابتًا طالما لم يُحذف التطبيق أو تتم إعادة ضبط الجهاز من المصنع.
 * نصل إليه عبر `expo-application` بدل كتابة موديول أصلي خاص.
 *
 * على iOS نستعمل identifierForVendor (نفس فكرة ANDROID_ID تقريبًا: فريد لكل
 * بائع/جهاز، يتغيّر فقط إذا حُذفت كل تطبيقات نفس البائع من الجهاز).
 *
 * على أي منصة أخرى (ويب، أو لو فشل الوصول للمعرّف الأصلي لأي سبب) نرجع إلى
 * معرّف عشوائي نولّده مرة واحدة ونخزّنه محليًا — نفس الأسلوب المستعمل سابقًا
 * في التطبيق.
 */
export async function getDeviceIdentifier(): Promise<string> {
  try {
    if (Platform.OS === 'android') {
      const androidId = Application.getAndroidId();
      if (androidId) return `android:${androidId}`;
    } else if (Platform.OS === 'ios') {
      const vendorId = await Application.getIosIdForVendorAsync();
      if (vendorId) return `ios:${vendorId}`;
    }
  } catch {
    // نتابع إلى الـfallback أدناه لو فشل الوصول للمعرّف الأصلي لأي سبب
    // (صلاحيات، منصة غير مدعومة، إلخ) بدل تعطيل التفعيل بالكامل.
  }

  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const generated = `${Platform.OS}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}
