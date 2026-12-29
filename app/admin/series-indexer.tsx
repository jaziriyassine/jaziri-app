
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FocusPressable as Pressable } from '@/components/FocusPressable';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';
import {
  assertSeriesIndexerAdmin,
} from '@/services/seriesIndexStorage';
import {
  getSeriesIndexerProgress,
  runSeriesIndexer,
  type SeriesIndexerStatus,
} from '@/services/seriesIndexer';

export default function SeriesIndexerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] =
    useState<SeriesIndexerStatus | null>(null);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      try {
        await assertSeriesIndexerAdmin();

        const saved = await getSeriesIndexerProgress();

        if (!active) return;

        setAuthorized(true);

        if (saved) {
          setStatus({
            total: 0,
            processed: saved.processedIds.length,
            failed: 0,
            categories: 0,
            completed: false,
          });
        }
      } catch (e) {
        if (active) {
          setError(
            e instanceof Error
              ? e.message
              : 'تعذر التحقق من صلاحيات المدير.',
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    };

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  const startIndexing = async () => {
    if (running || !authorized) return;

    setRunning(true);
    setError(null);

    try {
      const result = await runSeriesIndexer((next) => {
        setStatus(next);
      });

      setStatus(result);

      if (!result.completed) {
        setError(
          `لم يكتمل الفهرس بعد. تمت معالجة ${result.processed} من ${result.total}، وهناك ${result.failed} عملية قراءة فاشلة. اضغط استكمال لإعادة المحاولة.`,
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'حدث خطأ أثناء فهرسة المسلسلات.',
      );
    } finally {
      setRunning(false);
    }
  };

  const percent =
    status && status.total > 0
      ? Math.min(
          100,
          Math.round((status.processed / status.total) * 100),
        )
      : 0;

  return (
    <ScrollView
      style={[
        styles.root,
        { backgroundColor: colors.background },
      ]}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 30,
        paddingHorizontal: 22,
      }}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={[
            styles.back,
            { backgroundColor: colors.card },
          ]}
        >
          <Feather
            name="arrow-right"
            size={21}
            color={colors.foreground}
          />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>
            JAZIRI IPTV ADMIN
          </Text>
          <Text style={[styles.title, { color: colors.foreground }]}>
            فهرسة المسلسلات
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <Feather
            name="database"
            size={24}
            color={colors.primary}
          />
          <Text
            style={[
              styles.cardTitle,
              { color: colors.foreground },
            ]}
          >
            Auto Series Indexer
          </Text>
        </View>

        <Text
          style={[
            styles.description,
            { color: colors.mutedForeground },
          ]}
        >
          قراءة مفاتيح المسلسلات ومعلومات info فقط، دون تنزيل
          الحلقات أو الصور. يتم الحفظ على دفعات مع إمكانية
          الاستكمال بعد إغلاق التطبيق.
        </Text>

        {checking ? (
          <ActivityIndicator
            color={colors.primary}
            style={styles.loader}
          />
        ) : !authorized ? (
          <View
            style={[
              styles.warning,
              { backgroundColor: colors.muted },
            ]}
          >
            <Feather
              name="lock"
              size={20}
              color={colors.destructive}
            />
            <Text
              style={[
                styles.warningText,
                { color: colors.foreground },
              ]}
            >
              هذه الصفحة متاحة لحساب المدير فقط.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.stats}>
              <View
                style={[
                  styles.stat,
                  { backgroundColor: colors.muted },
                ]}
              >
                <Text
                  style={[
                    styles.statValue,
                    { color: colors.foreground },
                  ]}
                >
                  {status?.total || '—'}
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  إجمالي المسلسلات
                </Text>
              </View>

              <View
                style={[
                  styles.stat,
                  { backgroundColor: colors.muted },
                ]}
              >
                <Text
                  style={[
                    styles.statValue,
                    { color: colors.primary },
                  ]}
                >
                  {status?.processed ?? 0}
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  تمت معالجتها
                </Text>
              </View>

              <View
                style={[
                  styles.stat,
                  { backgroundColor: colors.muted },
                ]}
              >
                <Text
                  style={[
                    styles.statValue,
                    { color: colors.foreground },
                  ]}
                >
                  {percent}%
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  التقدم
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.progressTrack,
                { backgroundColor: colors.muted },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: colors.primary,
                    width: `${percent}%`,
                  },
                ]}
              />
            </View>

            {status?.completed ? (
              <Text
                style={[
                  styles.success,
                  { color: colors.primary },
                ]}
              >
                اكتملت الفهرسة بنجاح.
                {'\n'}
                عدد الفئات: {status.categories}
              </Text>
            ) : null}

            <Pressable
              focusable
              disabled={running}
              onPress={() => void startIndexing()}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.primary },
                pressed && styles.pressed,
                running && styles.disabled,
              ]}
            >
              {running ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Feather
                  name="play"
                  size={18}
                  color="#FFFFFF"
                />
              )}

              <Text style={styles.buttonText}>
                {running
                  ? 'جارٍ فهرسة المسلسلات...'
                  : status?.processed
                    ? 'استكمال الفهرسة'
                    : 'بدء الفهرسة'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      {error ? (
        <View
          style={[
            styles.errorBox,
            { backgroundColor: colors.card },
          ]}
        >
          <Feather
            name="alert-circle"
            size={18}
            color={colors.destructive}
          />
          <Text
            style={[
              styles.errorText,
              { color: colors.foreground },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.infoCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <Text
          style={[
            styles.infoTitle,
            { color: colors.foreground },
          ]}
        >
          معلومات العملية
        </Text>

        {[
          'قراءة مفاتيح series_full_details فقط في البداية.',
          'قراءة info لكل مسلسل دون تنزيل episodes.',
          'معالجة 50 مسلسلًا في كل دفعة.',
          'حفظ التقدم محليًا للاستكمال.',
          'نشر catalog_index/series بعد اكتمال العملية.',
        ].map((line) => (
          <View key={line} style={styles.infoRow}>
            <Feather
              name="check-circle"
              size={15}
              color={colors.primary}
            />
            <Text
              style={[
                styles.infoText,
                { color: colors.mutedForeground },
              ]}
            >
              {line}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerText: {
    alignItems: 'flex-end',
    gap: 5,
  },
  eyebrow: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 1.5,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 25,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 16,
  },
  cardHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  cardTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
  },
  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 21,
    textAlign: 'right',
  },
  loader: { marginVertical: 25 },
  warning: {
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  warningText: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    borderRadius: 13,
    padding: 12,
    alignItems: 'center',
    gap: 6,
  },
  statValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 19,
  },
  statLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },
  progressTrack: {
    height: 9,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  success: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'right',
    lineHeight: 22,
  },
  button: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
  errorBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 9,
  },
  errorText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'right',
  },
  infoCard: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 13,
  },
  infoTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    textAlign: 'right',
  },
  infoRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 9,
  },
  infoText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'right',
  },
});
