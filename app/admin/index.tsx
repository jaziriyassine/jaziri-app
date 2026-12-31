import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusPressable } from '@/components/FocusPressable';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { assertSeriesIndexerAdmin } from '@/services/seriesIndexStorage';
import { signInAdmin, signOutAdmin } from '@/services/adminAuth';

type ModuleCardProps = {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  description: string;
  status: 'ready' | 'planned';
  onPress?: () => void;
};

function ModuleCard({ icon, title, description, status, onPress }: ModuleCardProps) {
  const colors = useColors();
  return (
    <FocusPressable
      focusable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed, focused }) => [
        styles.moduleCard,
        { backgroundColor: colors.card, borderColor: focused ? colors.primary : colors.border },
        pressed && styles.pressed,
        !onPress && styles.disabled,
      ]}
    >
      <View style={[styles.moduleIcon, { backgroundColor: colors.secondary }]}>
        <Feather name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.moduleCopy}>
        <Text style={[styles.moduleTitle, { color: colors.foreground }]}>{title}</Text>
        <Text style={[styles.moduleDescription, { color: colors.mutedForeground }]}>{description}</Text>
      </View>
      <View style={[styles.statusPill, { backgroundColor: status === 'ready' ? '#17382F' : colors.secondary }]}>
        <Text style={[styles.statusText, { color: status === 'ready' ? '#78D6B0' : colors.mutedForeground }]}>
          {status === 'ready' ? 'ACTIVE' : 'PLANNED'}
        </Text>
      </View>
    </FocusPressable>
  );
}

export default function AdminDashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { channels, movies, series, refreshCatalog, loading } = useApp();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let active = true;
    void assertSeriesIndexerAdmin()
      .then(() => { if (active) setAuthorized(true); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'تعذر التحقق من صلاحيات المدير.');
      })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  if (checking) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }

  if (!authorized) {
    const submitAdminLogin = async () => {
      setSigningIn(true);
      setError('');
      try {
        await signInAdmin(adminEmail, adminPassword);
        await assertSeriesIndexerAdmin();
        setAuthorized(true);
        setAdminPassword('');
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'تعذر تسجيل دخول المدير.');
      } finally {
        setSigningIn(false);
      }
    };

    return (
      <ScrollView contentContainerStyle={[styles.center, { backgroundColor: colors.background, padding: 28, flexGrow: 1 }]}>
        <View style={[styles.lockIcon, { backgroundColor: colors.card }]}><Feather name="shield" size={30} color={colors.primary} /></View>
        <Text style={[styles.deniedTitle, { color: colors.foreground }]}>دخول لوحة الإدارة</Text>
        <Text style={[styles.deniedText, { color: colors.mutedForeground }]}>سجّل الدخول بحساب Firebase إداري يحمل الصلاحية admin=true. هذا الدخول منفصل عن كود اشتراك المشاهدة.</Text>
        <TextInput value={adminEmail} onChangeText={setAdminEmail} placeholder="البريد الإلكتروني الإداري" placeholderTextColor={colors.mutedForeground} autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={[styles.loginInput, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
        <TextInput value={adminPassword} onChangeText={setAdminPassword} placeholder="كلمة المرور" placeholderTextColor={colors.mutedForeground} secureTextEntry autoComplete="password" style={[styles.loginInput, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]} />
        {error ? <Text style={[styles.deniedText, { color: colors.destructive }]}>{error}</Text> : null}
        <FocusPressable focusable onPress={() => void submitAdminLogin()} style={[styles.backButton, { backgroundColor: colors.primary, opacity: signingIn ? 0.65 : 1 }]} disabled={signingIn}>
          {signingIn ? <ActivityIndicator color="#07101E" /> : <Text style={styles.backButtonText}>تسجيل دخول المدير</Text>}
        </FocusPressable>
        <FocusPressable focusable onPress={() => router.replace('/settings')} style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <Text style={[styles.backButtonText, { color: colors.foreground }]}>العودة إلى الإعدادات</Text>
        </FocusPressable>
      </ScrollView>
    );
  }

  const statItems = [
    { label: 'القنوات', value: channels.length, icon: 'tv' as const },
    { label: 'الأفلام', value: movies.length, icon: 'film' as const },
    { label: 'المسلسلات', value: series.length, icon: 'layers' as const },
  ];

  return (
    <ScrollView style={[styles.root, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingTop: insets.top + 18, paddingBottom: insets.bottom + 30, paddingHorizontal: width >= 900 ? 36 : 18 }}>
      <View style={styles.header}>
        <FocusPressable focusable onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="arrow-right" size={19} color={colors.foreground} />
        </FocusPressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>JAZIRI IPTV / CONTROL CENTER</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>لوحة تحكم الإدارة</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>إدارة المحتوى ومراقبة جاهزية المنصة</Text>
        </View>
        <View style={styles.headerActions}>
          <FocusPressable focusable onPress={() => void refreshCatalog()} style={[styles.refresh, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="refresh-cw" size={17} color={colors.primary} />
          </FocusPressable>
          <FocusPressable focusable onPress={() => { signOutAdmin(); setAuthorized(false); setError('تم تسجيل خروج المدير.'); }} style={[styles.refresh, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="log-out" size={17} color={colors.destructive} />
          </FocusPressable>
        </View>
      </View>

      <View style={[styles.statusBanner, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.statusLight, { backgroundColor: '#5AC99B' }]} />
        <View style={styles.bannerCopy}>
          <Text style={[styles.bannerTitle, { color: colors.foreground }]}>جلسة مدير موثّقة</Text>
          <Text style={[styles.bannerSub, { color: colors.mutedForeground }]}>تم التحقق من Firebase Custom Claim: admin=true</Text>
        </View>
        <Feather name="shield" size={22} color="#5AC99B" />
      </View>

      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>نظرة عامة على المكتبة</Text>
      <View style={styles.statsGrid}>
        {statItems.map((item) => (
          <View key={item.label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name={item.icon} size={18} color={colors.primary} />
            <Text style={[styles.statValue, { color: colors.foreground }]}>{item.value}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{item.label}</Text>
          </View>
        ))}
      </View>
      {loading ? <Text style={[styles.loadingHint, { color: colors.mutedForeground }]}>يتم تحديث بيانات المكتبة…</Text> : null}

      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>أدوات الإدارة</Text>
      <View style={styles.moduleList}>
        <ModuleCard icon="database" title="فهرسة المسلسلات" description="بناء فهرس التصنيفات ونشره إلى Firebase." status="ready" onPress={() => router.push('/admin/series-indexer')} />
        <ModuleCard icon="users" title="المستخدمون والاشتراكات" description="إدارة أكواد المشتركين، التمديد، التعطيل، وإعادة ربط الأجهزة عبر خادم موثوق." status="ready" onPress={() => router.push('/admin/users')} />
        <ModuleCard icon="video" title="القنوات والمحتوى" description="إدارة مصادر البث والأفلام والمسلسلات — قيد ربط واجهات الإدارة." status="planned" />
        <ModuleCard icon="bell" title="الإشعارات والتحليلات" description="تقارير الاستخدام والتنبيهات بعد تجهيز خدمة الخادم." status="planned" />
      </View>
      <Text style={[styles.footerNote, { color: colors.mutedForeground }]}>تتطلب إدارة الاشتراكات نشر Firebase Cloud Function من مجلد functions. صلاحية المدير يجري التحقق منها على الخادم في كل طلب؛ لا تُخزَّن بيانات دخول المدير داخل التطبيق.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { flexDirection: 'row-reverse', alignItems: 'center', gap: 13, marginBottom: 22 },
  back: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 9, letterSpacing: 1.4 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 24 },
  subtitle: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  headerActions: { flexDirection: 'row', gap: 7 },
  refresh: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  statusBanner: { borderWidth: 1, borderRadius: 17, padding: 15, flexDirection: 'row-reverse', alignItems: 'center', gap: 11, marginBottom: 24 },
  statusLight: { width: 9, height: 9, borderRadius: 5 },
  bannerCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  bannerTitle: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  bannerSub: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'right' },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, textAlign: 'right', marginBottom: 12, marginTop: 8 },
  statsGrid: { flexDirection: 'row-reverse', gap: 10, marginBottom: 22 },
  statCard: { flex: 1, minHeight: 112, borderRadius: 16, borderWidth: 1, padding: 13, alignItems: 'flex-end', justifyContent: 'space-between' },
  statValue: { fontFamily: 'Inter_700Bold', fontSize: 25 },
  statLabel: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  loadingHint: { textAlign: 'right', fontSize: 10, marginTop: -14, marginBottom: 14 },
  moduleList: { gap: 10 },
  moduleCard: { minHeight: 82, borderWidth: 1, borderRadius: 16, padding: 13, flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  moduleIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  moduleCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  moduleTitle: { fontFamily: 'Inter_700Bold', fontSize: 13, textAlign: 'right' },
  moduleDescription: { fontFamily: 'Inter_400Regular', fontSize: 10, lineHeight: 16, textAlign: 'right' },
  statusPill: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 5 },
  statusText: { fontFamily: 'Inter_700Bold', fontSize: 8, letterSpacing: 0.6 },
  footerNote: { fontFamily: 'Inter_400Regular', fontSize: 10, lineHeight: 17, textAlign: 'right', marginTop: 18 },
  loginInput: { width: '100%', maxWidth: 420, minHeight: 50, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, textAlign: 'right', fontFamily: 'Inter_500Medium', marginTop: 8 },
  lockIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  deniedTitle: { fontFamily: 'Inter_700Bold', fontSize: 19 },
  deniedText: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 20, textAlign: 'center' },
  backButton: { borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, marginTop: 8 },
  backButtonText: { color: '#07101E', fontFamily: 'Inter_700Bold', fontSize: 12 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.72 },
});
