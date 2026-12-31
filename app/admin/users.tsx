import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FocusPressable } from '@/components/FocusPressable';
import { useColors } from '@/hooks/useColors';
import {
  createSubscription,
  deleteSubscription,
  listSubscriptions,
  updateSubscription,
  type ManagedSubscription,
} from '@/services/adminApi';

function formatExpiry(value: string | null): string {
  if (!value) return 'دون تاريخ انتهاء';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'تاريخ انتهاء غير صالح';
  return date.toLocaleDateString('ar-TN', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function AdminUsersScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ManagedSubscription[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const page = await listSubscriptions(100, append ? nextCursor ?? undefined : undefined);
      setItems((current) => append ? [...current, ...page.items] : page.items);
      setNextCursor(page.nextCursor);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تحميل المشتركين.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [nextCursor]);

  useEffect(() => {
    void load(false);
    // Load once when the screen opens; pagination is triggered explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      item.code.toLowerCase().includes(query) ||
      item.customerName.toLowerCase().includes(query),
    );
  }, [items, search]);

  const runUpdate = async (
    item: ManagedSubscription,
    input: { active?: boolean; extendDays?: number; resetDevice?: boolean },
  ) => {
    setBusyCode(item.code);
    setError('');
    try {
      await updateSubscription(item.code, input);
      await load(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تعديل الاشتراك.');
    } finally {
      setBusyCode(null);
    }
  };

  const confirmDelete = (item: ManagedSubscription) => {
    Alert.alert(
      'حذف الاشتراك',
      `سيتم حذف الكود ${item.code} نهائيًا من app_config. هل تريد المتابعة؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف نهائي',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusyCode(item.code);
              try {
                await deleteSubscription(item.code);
                await load(false);
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : 'تعذر حذف الاشتراك.');
              } finally {
                setBusyCode(null);
              }
            })();
          },
        },
      ],
    );
  };

  const submitCreate = async () => {
    const days = Number(durationDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setError('أدخل مدة من يوم واحد إلى 3650 يومًا.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const created = await createSubscription({ customerName, durationDays: days });
      setCustomerName('');
      setDurationDays('30');
      await load(false);
      Alert.alert('تم إنشاء الاشتراك', `كود المشترك الجديد:\n${created.code}\n\nينتهي في: ${formatExpiry(created.expiryDate)}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر إنشاء الاشتراك.');
    } finally {
      setCreating(false);
    }
  };

  const renderSubscription = (item: ManagedSubscription) => {
    const isBusy = busyCode === item.code;
    const expired = Boolean(item.expiryDate && Date.parse(item.expiryDate) < Date.now());
    return (
      <View key={item.code} style={[styles.subscriptionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeading}>
          <View style={[styles.statePill, { backgroundColor: item.active ? '#15392F' : '#40252B' }]}>
            <Text style={[styles.stateText, { color: item.active ? '#7FE0B7' : '#FF9BA8' }]}>{item.active ? 'نشط' : 'متوقف'}</Text>
          </View>
          <View style={styles.cardTitleCopy}>
            <Text style={[styles.customerName, { color: colors.foreground }]} numberOfLines={1}>{item.customerName || 'مشترك بدون اسم'}</Text>
            <Text style={[styles.code, { color: colors.primary }]}>{item.code}</Text>
          </View>
          <Feather name="user" size={21} color={colors.mutedForeground} />
        </View>

        <View style={styles.metaRow}>
          <Text style={[styles.metaValue, { color: colors.foreground }]}>{formatExpiry(item.expiryDate)}</Text>
          <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>تاريخ الانتهاء</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.metaValue, { color: colors.foreground }]}>{item.deviceBound ? 'مرتبط بجهاز' : 'غير مرتبط بجهاز'}</Text>
          <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>حالة الجهاز</Text>
        </View>

        {item.legacy ? <Text style={[styles.legacyHint, { color: colors.mutedForeground }]}>سجل قديم بصيغة Boolean؛ سيُحوّل إلى سجل اشتراك عند تعديله.</Text> : null}

        <View style={styles.actionsRow}>
          <FocusPressable focusable disabled={isBusy} onPress={() => void runUpdate(item, expired ? { extendDays: 30 } : { active: !item.active })} style={[styles.actionButton, { backgroundColor: item.active && !expired ? '#40252B' : '#15392F' }]}>
            <Text style={[styles.actionText, { color: item.active && !expired ? '#FFB0B8' : '#7FE0B7' }]}>{expired ? 'تجديد +30 يومًا' : item.active ? 'تعطيل' : 'تفعيل'}</Text>
          </FocusPressable>
          <FocusPressable focusable disabled={isBusy} onPress={() => void runUpdate(item, { extendDays: 30 })} style={[styles.actionButton, { backgroundColor: colors.secondary }]}>
            <Text style={[styles.actionText, { color: colors.foreground }]}>+30 يومًا</Text>
          </FocusPressable>
          <FocusPressable focusable disabled={isBusy || !item.deviceBound} onPress={() => void runUpdate(item, { resetDevice: true })} style={[styles.actionButton, { backgroundColor: colors.secondary, opacity: item.deviceBound ? 1 : 0.45 }]}>
            <Text style={[styles.actionText, { color: colors.foreground }]}>فك الجهاز</Text>
          </FocusPressable>
          <FocusPressable focusable disabled={isBusy} onPress={() => confirmDelete(item)} style={[styles.deleteButton, { borderColor: colors.border }]}>
            {isBusy ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="trash-2" size={16} color={colors.destructive} />}
          </FocusPressable>
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28, paddingHorizontal: 18 }} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <FocusPressable focusable onPress={() => router.back()} style={[styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="arrow-right" size={19} color={colors.foreground} />
        </FocusPressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>JAZIRI / SUBSCRIBERS</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>المستخدمون والاشتراكات</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>إدارة أكواد الدخول وحالة الاشتراك والأجهزة</Text>
        </View>
        <FocusPressable focusable onPress={() => void load(false)} style={[styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="refresh-cw" size={17} color={colors.primary} />
        </FocusPressable>
      </View>

      <View style={[styles.createPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>إنشاء اشتراك جديد</Text>
        <TextInput value={customerName} onChangeText={setCustomerName} placeholder="اسم المشترك (اختياري)" placeholderTextColor={colors.mutedForeground} style={[styles.input, { color: colors.foreground, borderColor: colors.border }]} />
        <View style={styles.createRow}>
          <TextInput value={durationDays} onChangeText={setDurationDays} keyboardType="number-pad" placeholder="30" placeholderTextColor={colors.mutedForeground} style={[styles.daysInput, { color: colors.foreground, borderColor: colors.border }]} />
          <Text style={[styles.daysLabel, { color: colors.mutedForeground }]}>مدة الاشتراك بالأيام</Text>
        </View>
        <FocusPressable focusable disabled={creating} onPress={() => void submitCreate()} style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: creating ? 0.65 : 1 }]}>
          {creating ? <ActivityIndicator color="#07101E" /> : <Feather name="plus-circle" size={17} color="#07101E" />}
          <Text style={styles.primaryButtonText}>إنشاء كود اشتراك</Text>
        </FocusPressable>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>قائمة المشتركين ({items.length})</Text>
      <TextInput value={search} onChangeText={setSearch} placeholder="ابحث بالاسم أو كود الاشتراك" placeholderTextColor={colors.mutedForeground} style={[styles.input, styles.searchInput, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />

      {error ? <Text style={[styles.error, { color: colors.destructive }]}>{error}</Text> : null}
      {loading ? <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /><Text style={[styles.subtitle, { color: colors.mutedForeground }]}>جارٍ تحميل بيانات المشتركين…</Text></View> : null}
      {!loading && filteredItems.length === 0 ? <Text style={[styles.empty, { color: colors.mutedForeground }]}>{error ? 'تعذر عرض البيانات حتى يتم الاتصال بالخادم.' : 'لا توجد اشتراكات مطابقة.'}</Text> : null}
      {filteredItems.map(renderSubscription)}

      {nextCursor && !search.trim() ? (
        <FocusPressable focusable disabled={loadingMore} onPress={() => void load(true)} style={[styles.moreButton, { borderColor: colors.border, backgroundColor: colors.card }]}>
          {loadingMore ? <ActivityIndicator color={colors.primary} /> : <Text style={[styles.moreText, { color: colors.foreground }]}>تحميل المزيد</Text>}
        </FocusPressable>
      ) : null}
      <Text style={[styles.footer, { color: colors.mutedForeground }]}>هذه الشاشة تدير أكواد الاشتراك المخزنة في Firebase Realtime Database، وليست سجلًا لحسابات Firebase Authentication. تأكد من نشر Cloud Function قبل استعمال عمليات الإدارة.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, marginBottom: 20 },
  headerCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1.4 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 20, textAlign: 'right' },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 10, lineHeight: 16, textAlign: 'right' },
  iconButton: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  createPanel: { borderWidth: 1, borderRadius: 17, padding: 15, gap: 10, marginBottom: 23 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 15, textAlign: 'right', marginBottom: 10 },
  input: { minHeight: 47, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, textAlign: 'right', fontFamily: 'Inter_500Medium', fontSize: 12 },
  createRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  daysInput: { width: 100, height: 45, borderWidth: 1, borderRadius: 12, textAlign: 'center', fontFamily: 'Inter_700Bold', fontSize: 15 },
  daysLabel: { flex: 1, textAlign: 'right', fontFamily: 'Inter_500Medium', fontSize: 11 },
  primaryButton: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 2 },
  primaryButtonText: { color: '#07101E', fontFamily: 'Inter_700Bold', fontSize: 12 },
  searchInput: { marginBottom: 12 },
  subscriptionCard: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10, gap: 11 },
  cardHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  cardTitleCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  customerName: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  code: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1 },
  statePill: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  stateText: { fontFamily: 'Inter_700Bold', fontSize: 9 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaLabel: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  metaValue: { fontFamily: 'Inter_600SemiBold', fontSize: 10 },
  legacyHint: { textAlign: 'right', fontFamily: 'Inter_400Regular', fontSize: 9 },
  actionsRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  actionButton: { minHeight: 36, paddingHorizontal: 11, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: 'Inter_700Bold', fontSize: 10 },
  deleteButton: { width: 36, height: 36, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  error: { textAlign: 'right', fontFamily: 'Inter_500Medium', fontSize: 11, marginBottom: 12 },
  loading: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  empty: { textAlign: 'center', padding: 25, fontFamily: 'Inter_400Regular', fontSize: 11 },
  moreButton: { minHeight: 44, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  moreText: { fontFamily: 'Inter_700Bold', fontSize: 11 },
  footer: { fontFamily: 'Inter_400Regular', fontSize: 9, lineHeight: 16, textAlign: 'right', marginTop: 15 },
});
