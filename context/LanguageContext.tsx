import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type Language = 'ar' | 'en';

const LANGUAGE_KEY = 'jaziri-language';

const translations = {
  ar: {
    settings: 'الإعدادات',
    settings_eyebrow: 'ACCOUNT',
    account_active: 'الحساب مفعل',
    preview_mode: 'وضع المعاينة',

    usage_notes: 'ملاحظات الاستخدام',
    usage_note_1:
      'بيانات المحتوى تُقرأ تدريجيًا لتجنب تجميد الواجهة.',
    usage_note_2:
      'الصور تُحمّل بكاش محلي memory-disk لتقليل الطلبات.',
    usage_note_3:
      'يمكن استخدام D-pad في Android TV مع أزرار التركيز الظاهرة.',

    firebase_help: 'مساعدة Firebase',
    open_firebase_console: 'فتح Firebase Console',
    sign_out: 'تسجيل الخروج',

    language_section: 'اللغة',
    language_hint:
      'تُطبّق اللغة على الشاشات الرئيسية للتطبيق.',
    language_ar: 'العربية',
    language_en: 'English',

    home_tagline: 'مكتبتك جاهزة للمشاهدة',
    home_welcome: 'أهلًا بك في Jaziri.',
    home_featured: 'مميز هذا الأسبوع',
    home_hero_title:
      'شاهد اللحظة،\nولا تفوّت الحكاية.',
    home_start_watching: 'ابدأ المشاهدة',
    home_demo_notice:
      'أنت في وضع المعاينة. عند إضافة Firebase ستظهر بياناتك الحقيقية هنا.',
    home_retry_hint: '— اضغط للمحاولة',
    home_live_channels: 'القنوات المباشرة',
    home_featured_movies: 'أفلام مختارة',
    home_series_worth: 'مسلسلات تستحق المتابعة',
    home_preparing: 'نجهّز مكتبتك...',

    channel_unit: 'قناة',
    movie_unit: 'فيلم',
    series_unit: 'مسلسل',

    movies_title: 'الأفلام',
    movies_eyebrow: 'CURATED FOR YOU',
    movies_search_placeholder:
      'ابحث عن فيلم أو نوع...',
    movies_loading: 'جارٍ تحميل الأفلام...',
    movies_empty: 'لا توجد أفلام بعد.',

    series_title: 'المسلسلات',
    series_eyebrow: 'YOUR NEXT BINGE',
    series_search_placeholder:
      'ابحث عن مسلسل أو نوع...',
    series_loading: 'جارٍ تحميل المسلسلات...',
    series_empty: 'لا توجد مسلسلات بعد.',

    channels_title: 'القنوات المباشرة',
    channels_eyebrow: 'LIVE NOW',
    channels_search_placeholder:
      'ابحث عن قناة أو تصنيف...',
    channels_loading:
      'جارٍ تحميل القنوات والفئات...',
    channels_empty:
      'لا توجد قنوات في هذا التصنيف بعد.',
    channels_all: 'الكل',

    // Match Day
    match_title: 'مباريات اليوم',
    match_eyebrow: 'MATCH DAY',
    match_upcoming: 'لم تبدأ',
    match_live: 'مباشر',
    match_halftime: 'استراحة',
    match_finished: 'انتهت',
    match_postponed: 'مؤجلة',
    match_cancelled: 'ملغاة',
    match_unknown: 'غير معروف',
    match_watch: 'مشاهدة',
    match_details: 'تفاصيل',
    match_no_channel:
      'لا توجد قناة مرتبطة',
    match_empty: 'لا توجد مباريات اليوم',
    match_empty_hint:
      'لا توجد بيانات متاحة للمباريات في هذا اليوم.',
    match_error:
      'تعذر تحميل مباريات اليوم.',
    match_setup_title:
      'مباريات اليوم غير مهيأة',
    match_setup_hint:
      'أضف EXPO_PUBLIC_SPORTMONKS_API_TOKEN إلى إعدادات البناء لتفعيل Match Day.',
    home_match_day: 'مباريات اليوم',
    match_channel: 'القناة الناقلة',
    match_commentator: 'المعلق',
    match_no_commentator: 'غير محدد',
    match_last_updated: 'آخر تحديث',
    match_total: 'إجمالي المباريات',
    match_pull_hint:
      'اسحب للأسفل للتحديث',

    result_count: 'نتيجة',
    loaded_items_hint:
      'البحث في العناصر المحمّلة',
    load_more: 'تحميل المزيد',
    load_more_firebase:
      'تحميل المزيد من Firebase',
    load_more_search:
      'تحميل المزيد لتوسيع البحث',
    loading_more:
      'جارٍ تحميل المزيد...',
    retry: 'إعادة المحاولة',
    clear_search: 'مسح البحث',
    no_matching_results:
      'لا توجد نتائج مطابقة في العناصر المحمّلة.',

    guide_title: 'دليل البرامج',
    guide_eyebrow: 'TV GUIDE',
    guide_open: 'الدليل',
    guide_loading:
      'جارٍ تحميل دليل البرامج...',
    guide_no_data:
      'لا يوجد دليل برامج لهذه القناة حاليًا.',
    guide_now: 'الآن',
  },

  en: {
    settings: 'Settings',
    settings_eyebrow: 'ACCOUNT',
    account_active: 'Account active',
    preview_mode: 'Preview mode',

    usage_notes: 'Usage notes',
    usage_note_1:
      'Content data loads gradually to keep the interface responsive.',
    usage_note_2:
      'Images use memory-disk caching to reduce requests.',
    usage_note_3:
      'D-pad navigation works on Android TV with visible focus states.',

    firebase_help: 'Firebase help',
    open_firebase_console:
      'Open Firebase Console',
    sign_out: 'Sign out',

    language_section: 'Language',
    language_hint:
      'Language applies to the app’s main screens.',
    language_ar: 'العربية',
    language_en: 'English',

    home_tagline:
      'Your library is ready to watch',
    home_welcome: 'Welcome to Jaziri.',
    home_featured: 'Featured this week',
    home_hero_title:
      'Watch the moment,\ndon’t miss the story.',
    home_start_watching: 'Start watching',
    home_demo_notice:
      'You’re in preview mode. Real data will appear here once Firebase is configured.',
    home_retry_hint: '— tap to retry',
    home_live_channels: 'Live channels',
    home_featured_movies: 'Featured movies',
    home_series_worth:
      'Series worth binging',
    home_preparing:
      'Preparing your library...',

    channel_unit: 'channels',
    movie_unit: 'movies',
    series_unit: 'series',

    movies_title: 'Movies',
    movies_eyebrow: 'CURATED FOR YOU',
    movies_search_placeholder:
      'Search a movie or genre...',
    movies_loading: 'Loading movies...',
    movies_empty: 'No movies yet.',

    series_title: 'Series',
    series_eyebrow: 'YOUR NEXT BINGE',
    series_search_placeholder:
      'Search a series or genre...',
    series_loading: 'Loading series...',
    series_empty: 'No series yet.',

    channels_title: 'Live channels',
    channels_eyebrow: 'LIVE NOW',
    channels_search_placeholder:
      'Search a channel or category...',
    channels_loading:
      'Loading channels and categories...',
    channels_empty:
      'No channels in this category yet.',
    channels_all: 'All',

    // Match Day
    match_title: "Today's Matches",
    match_eyebrow: 'MATCH DAY',
    match_upcoming: 'Upcoming',
    match_live: 'Live',
    match_halftime: 'Half-time',
    match_finished: 'Finished',
    match_postponed: 'Postponed',
    match_cancelled: 'Cancelled',
    match_unknown: 'Unknown',
    match_watch: 'Watch',
    match_details: 'Details',
    match_no_channel:
      'No linked channel',
    match_empty: 'No matches today',
    match_empty_hint:
      'No match data is available for today.',
    match_error:
      "Could not load today's matches.",
    match_setup_title:
      'Match Day is not configured',
    match_setup_hint:
      'Add EXPO_PUBLIC_SPORTMONKS_API_TOKEN to the build environment to enable Match Day.',
    home_match_day: 'Match Day',
    match_channel: 'Broadcast channel',
    match_commentator: 'Commentator',
    match_no_commentator: 'Not specified',
    match_last_updated: 'Last updated',
    match_total: 'Total matches',
    match_pull_hint:
      'Pull down to refresh',

    result_count: 'results',
    loaded_items_hint:
      'Searching loaded items',
    load_more: 'Load more',
    load_more_firebase:
      'Load more from Firebase',
    load_more_search:
      'Load more to widen the search',
    loading_more: 'Loading more...',
    retry: 'Retry',
    clear_search: 'Clear search',
    no_matching_results:
      'No matching results in the loaded items.',

    guide_title: 'TV Guide',
    guide_eyebrow: 'TV GUIDE',
    guide_open: 'Guide',
    guide_loading:
      'Loading TV guide...',
    guide_no_data:
      'No guide data for this channel yet.',
    guide_now: 'Now',
  },
} as const;

export type TranslationKey =
  keyof typeof translations.ar;

type LanguageContextValue = {
  language: Language;
  setLanguage: (
    language: Language,
  ) => void;
  t: (
    key: TranslationKey,
  ) => string;
};

const LanguageContext =
  createContext<LanguageContextValue | null>(
    null,
  );

export function LanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [
    language,
    setLanguageState,
  ] = useState<Language>('ar');

  useEffect(() => {
    const restore = async () => {
      try {
        const stored =
          await AsyncStorage.getItem(
            LANGUAGE_KEY,
          );

        if (
          stored === 'ar' ||
          stored === 'en'
        ) {
          setLanguageState(stored);
        }
      } catch {
        // نبقى على اللغة الافتراضية.
      }
    };

    void restore();
  }, []);

  const setLanguage = (
    next: Language,
  ) => {
    setLanguageState(next);

    void AsyncStorage.setItem(
      LANGUAGE_KEY,
      next,
    ).catch(() => undefined);
  };

  const value =
    useMemo<LanguageContextValue>(
      () => ({
        language,
        setLanguage,
        t: (
          key: TranslationKey,
        ) =>
          translations[language][key] ??
          translations.ar[key] ??
          key,
      }),
      [language],
    );

  return (
    <LanguageContext.Provider
      value={value}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage =
  (): LanguageContextValue => {
    const value =
      useContext(LanguageContext);

    if (!value) {
      throw new Error(
        'useLanguage يجب أن يستخدم داخل LanguageProvider.',
      );
    }

    return value;
  };
