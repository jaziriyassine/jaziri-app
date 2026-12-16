import { useEffect } from 'react';
import { router } from 'expo-router';
import { InputManager } from './InputManager';

type Options = {
  /** زر SEARCH الفعلي → يفتح شاشة البحث الشاملة. مفعّل افتراضيًا. */
  search?: boolean;
  /** زر MENU الفعلي → يفتح شاشة الإعدادات. مفعّل افتراضيًا. */
  menu?: boolean;
  /** زر GUIDE الفعلي → يفتح دليل البرامج الكامل. مُعطّل افتراضيًا (فقط الشاشات
   * المرتبطة بالبث المباشر — القنوات والمشغّل — تفعّله). */
  guide?: boolean;
};

/**
 * useGlobalRemoteShortcuts
 * --------------------------
 * اختصارات الريموت "العامة" المشتركة بين أكثر من شاشة (SEARCH/MENU/GUIDE)،
 * بسطر واحد بدل تكرار نفس ثلاث useEffect بكل شاشة تصفّح (القنوات، الأفلام،
 * المسلسلات، الرئيسية). كل شاشة تحدّد فقط أي الأزرار تهمّها عبر الخيارات.
 */
export function useGlobalRemoteShortcuts({ search = true, menu = true, guide = false }: Options = {}) {
  useEffect(() => {
    if (!search) return undefined;
    return InputManager.onSearchKey(() => router.push('/search'));
  }, [search]);

  useEffect(() => {
    if (!menu) return undefined;
    return InputManager.onMenuKey(() => router.push('/settings'));
  }, [menu]);

  useEffect(() => {
    if (!guide) return undefined;
    return InputManager.onGuideKey(() => router.push('/guide'));
  }, [guide]);
}

export default useGlobalRemoteShortcuts;
