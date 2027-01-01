
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type Language = 'ar' | 'en' | 'fr';
export type LanguagePreference = Language | 'auto';

function detectDeviceLanguage(): Language {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    if (locale.startsWith('ar')) return 'ar';
    if (locale.startsWith('fr')) return 'fr';
  } catch {
    // Use English when the runtime does not expose locale information.
  }
  return 'en';
}

const LANGUAGE_KEY = 'jaziri-language';

const translations = {
  ar: {
    home_syncing: 'جارٍ تحميل المحتوى في الخلفية',
    nav_live: 'القنوات المباشرة',
    nav_movies: 'الأفلام',
    nav_series: 'المسلسلات',
    nav_match: 'مباريات اليوم',
    nav_search: 'البحث',
    nav_settings: 'الإعدادات',
    home_continue: 'متابعة المشاهدة',
    settings: 'الإعدادات',
    settings_eyebrow: 'الحساب',
    account_section: 'الحساب',
    account_active: 'الحساب مفعل',
    preview_mode: 'وضع المعاينة',
    active_badge: 'نشط',
    demo_badge: 'تجريبي',

    language_section: 'لغة التطبيق',
    language_hint: 'اختر لغة واجهة التطبيق. سيتم حفظ اختيارك على هذا الجهاز.',
    language_auto: 'تلقائي حسب الجهاز',
    language_ar: 'العربية',
    language_en: 'English',
    language_fr: 'Français',

    player_section: 'إعدادات المشغّل',
    auto_restart_title: 'إعادة تشغيل القناة تلقائيًا',
    auto_restart_hint: 'يحاول التطبيق إعادة تشغيل القناة عند اكتشاف انقطاع أو توقف فعلي للبث.',
    auto_replay_title: 'إعادة الفيلم أو الحلقة تلقائيًا',
    auto_replay_hint: 'عند انتهاء الفيلم أو الحلقة، يبدأ التشغيل من البداية تلقائيًا. لا يؤثر هذا الخيار على القنوات المباشرة.',

    engine_section: 'المشغّل المفضّل',
    engine_hint: 'اختر المشغّل الذي يبدأ به التشغيل. قد يحاول التطبيق استخدام المشغّل الآخر عند تعذّر التشغيل.',
    engine_channels_title: 'القنوات المباشرة',
    engine_vod_title: 'الأفلام والمسلسلات',
    engine_vlc: 'VLC',
    engine_expo: 'ExoPlayer',

    library_section: 'المكتبة',
    refresh_library: 'تحديث المكتبة الآن',
    refreshing_library: 'جارٍ تحديث المكتبة...',
    refresh_library_hint: 'استخدم هذا الخيار لجلب أحدث المحتوى والفئات من المصدر المتصل.',

    usage_notes: 'ملاحظات الاستخدام',
    usage_note_1: 'بيانات المحتوى تُقرأ تدريجيًا لتجنب تجميد الواجهة.',
    usage_note_2: 'الصور تُحمّل بكاش محلي لتقليل الطلبات.',
    usage_note_3: 'يمكن استخدام D-pad في Android TV مع أزرار التركيز الظاهرة.',

    firebase_help: 'مساعدة Firebase',
    open_firebase_console: 'فتح Firebase Console',

    sign_out: 'تسجيل الخروج',
    sign_out_confirm_title: 'تسجيل الخروج',
    sign_out_confirm_message: 'هل أنت متأكد أنك تريد تسجيل الخروج من هذا الجهاز؟',
    cancel: 'إلغاء',
    settings_save_error: 'تعذر حفظ الإعداد. حاول مرة أخرى.',

    home_tagline: 'مكتبتك جاهزة للمشاهدة',
    home_welcome: 'أهلًا بك في Jaziri.',
    home_featured: 'مميز هذا الأسبوع',
    home_hero_title: 'شاهد اللحظة،\nولا تفوّت الحكاية.',
    home_start_watching: 'ابدأ المشاهدة',
    home_demo_notice: 'أنت في وضع المعاينة. عند إضافة Firebase ستظهر بياناتك الحقيقية هنا.',
    home_retry_hint: '— اضغط للمحاولة',
    home_live_channels: 'القنوات المباشرة',
    home_featured_movies: 'أفلام مختارة',
    home_series_worth: 'مسلسلات تستحق المتابعة',
    home_preparing: 'نجهّز مكتبتك...',

    channel_unit: 'قناة',
    movie_unit: 'فيلم',
    series_unit: 'مسلسل',

    movies_title: 'الأفلام',
    movies_eyebrow: 'مختارة لك',
    movies_search_placeholder: 'ابحث عن فيلم أو نوع...',
    movies_loading: 'جارٍ تحميل الأفلام...',
    movies_empty: 'لا توجد أفلام بعد.',

    series_title: 'المسلسلات',
    series_eyebrow: 'مسلسلات تستحق المتابعة',
    series_search_placeholder: 'ابحث عن مسلسل أو نوع...',
    series_loading: 'جارٍ تحميل المسلسلات...',
    series_empty: 'لا توجد مسلسلات بعد.',

    channels_title: 'القنوات المباشرة',
    channels_eyebrow: 'مباشر الآن',
    channels_search_placeholder: 'ابحث عن قناة أو تصنيف...',
    channels_loading: 'جارٍ تحميل القنوات والفئات...',
    channels_empty: 'لا توجد قنوات في هذا التصنيف بعد.',
    channels_all: 'الكل',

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
    match_no_channel: 'لا توجد قناة مرتبطة',
    match_empty: 'لا توجد مباريات اليوم',
    match_empty_hint: 'لا توجد بيانات متاحة للمباريات في هذا اليوم.',
    match_error: 'تعذر تحميل مباريات اليوم.',
    match_setup_title: 'مباريات اليوم غير مهيأة',
    match_setup_hint: 'أضف EXPO_PUBLIC_SPORTMONKS_API_TOKEN إلى إعدادات البناء لتفعيل Match Day.',
    home_match_day: 'مباريات اليوم',
    match_channel: 'القناة الناقلة',
    match_commentator: 'المعلق',
    match_no_commentator: 'غير محدد',
    match_last_updated: 'آخر تحديث',
    match_total: 'إجمالي المباريات',
    match_pull_hint: 'اسحب للأسفل للتحديث',

    result_count: 'نتيجة',
    loaded_items_hint: 'البحث في العناصر المحمّلة',
    load_more: 'تحميل المزيد',
    load_more_firebase: 'تحميل المزيد من Firebase',
    load_more_search: 'تحميل المزيد لتوسيع البحث',
    loading_more: 'جارٍ تحميل المزيد...',
    retry: 'إعادة المحاولة',
    clear_search: 'مسح البحث',
    no_matching_results: 'لا توجد نتائج مطابقة في العناصر المحمّلة.',

    guide_title: 'دليل البرامج',
    guide_eyebrow: 'دليل التلفاز',
    guide_open: 'الدليل',
    guide_loading: 'جارٍ تحميل دليل البرامج...',
    guide_no_data: 'لا يوجد دليل برامج لهذه القناة حاليًا.',
    guide_now: 'الآن',
  },

  en: {
    home_syncing: 'Loading in the background',
    nav_live: 'Live TV',
    nav_movies: 'Movies',
    nav_series: 'Series',
    nav_match: 'Match Day',
    nav_search: 'Search',
    nav_settings: 'Settings',
    home_continue: 'Continue watching',
    settings: 'Settings',
    settings_eyebrow: 'ACCOUNT',
    account_section: 'Account',
    account_active: 'Account active',
    preview_mode: 'Preview mode',
    active_badge: 'ACTIVE',
    demo_badge: 'DEMO',

    language_section: 'App language',
    language_hint: 'Choose the app interface language. Your choice is saved on this device.',
    language_auto: 'Automatic (device language)',
    language_ar: 'العربية',
    language_en: 'English',
    language_fr: 'Français',

    player_section: 'Player settings',
    auto_restart_title: 'Automatically restart live channels',
    auto_restart_hint: 'The app attempts to restart a channel when an actual stream interruption or stall is detected.',
    auto_replay_title: 'Automatically replay movies and episodes',
    auto_replay_hint: 'When a movie or episode ends, playback starts again from the beginning. This does not affect live channels.',

    engine_section: 'Preferred player',
    engine_hint: 'Choose which player to start with. The app may try the other player when playback fails.',
    engine_channels_title: 'Live channels',
    engine_vod_title: 'Movies and series',
    engine_vlc: 'VLC',
    engine_expo: 'ExoPlayer',

    library_section: 'Library',
    refresh_library: 'Refresh library now',
    refreshing_library: 'Refreshing library...',
    refresh_library_hint: 'Use this option to fetch the latest content and categories from the connected source.',

    usage_notes: 'Usage notes',
    usage_note_1: 'Content data loads gradually to keep the interface responsive.',
    usage_note_2: 'Images use local caching to reduce requests.',
    usage_note_3: 'D-pad navigation works on Android TV with visible focus states.',

    firebase_help: 'Firebase help',
    open_firebase_console: 'Open Firebase Console',

    sign_out: 'Sign out',
    sign_out_confirm_title: 'Sign out',
    sign_out_confirm_message: 'Are you sure you want to sign out on this device?',
    cancel: 'Cancel',
    settings_save_error: 'Could not save this setting. Please try again.',

    home_tagline: 'Your library is ready to watch',
    home_welcome: 'Welcome to Jaziri.',
    home_featured: 'Featured this week',
    home_hero_title: 'Watch the moment,\ndon’t miss the story.',
    home_start_watching: 'Start watching',
    home_demo_notice: 'You’re in preview mode. Real data will appear here once Firebase is configured.',
    home_retry_hint: '— tap to retry',
    home_live_channels: 'Live channels',
    home_featured_movies: 'Featured movies',
    home_series_worth: 'Series worth binging',
    home_preparing: 'Preparing your library...',

    channel_unit: 'channels',
    movie_unit: 'movies',
    series_unit: 'series',

    movies_title: 'Movies',
    movies_eyebrow: 'CURATED FOR YOU',
    movies_search_placeholder: 'Search a movie or genre...',
    movies_loading: 'Loading movies...',
    movies_empty: 'No movies yet.',

    series_title: 'Series',
    series_eyebrow: 'YOUR NEXT BINGE',
    series_search_placeholder: 'Search a series or genre...',
    series_loading: 'Loading series...',
    series_empty: 'No series yet.',

    channels_title: 'Live channels',
    channels_eyebrow: 'LIVE NOW',
    channels_search_placeholder: 'Search a channel or category...',
    channels_loading: 'Loading channels and categories...',
    channels_empty: 'No channels in this category yet.',
    channels_all: 'All',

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
    match_no_channel: 'No linked channel',
    match_empty: 'No matches today',
    match_empty_hint: 'No match data is available for today.',
    match_error: "Could not load today's matches.",
    match_setup_title: 'Match Day is not configured',
    match_setup_hint: 'Add EXPO_PUBLIC_SPORTMONKS_API_TOKEN to the build environment to enable Match Day.',
    home_match_day: 'Match Day',
    match_channel: 'Broadcast channel',
    match_commentator: 'Commentator',
    match_no_commentator: 'Not specified',
    match_last_updated: 'Last updated',
    match_total: 'Total matches',
    match_pull_hint: 'Pull down to refresh',

    result_count: 'results',
    loaded_items_hint: 'Searching loaded items',
    load_more: 'Load more',
    load_more_firebase: 'Load more from Firebase',
    load_more_search: 'Load more to widen the search',
    loading_more: 'Loading more...',
    retry: 'Retry',
    clear_search: 'Clear search',
    no_matching_results: 'No matching results in the loaded items.',

    guide_title: 'TV Guide',
    guide_eyebrow: 'TV GUIDE',
    guide_open: 'Guide',
    guide_loading: 'Loading TV guide...',
    guide_no_data: 'No guide data for this channel yet.',
    guide_now: 'Now',
  },

  fr: {
    home_syncing: 'Chargement en arrière-plan',
    nav_live: 'TV en direct',
    nav_movies: 'Films',
    nav_series: 'Séries',
    nav_match: 'Matchs du jour',
    nav_search: 'Recherche',
    nav_settings: 'Paramètres',
    home_continue: 'Reprendre la lecture',
    settings: 'Paramètres',
    settings_eyebrow: 'COMPTE',
    account_section: 'Compte',
    account_active: 'Compte activé',
    preview_mode: 'Mode aperçu',
    active_badge: 'ACTIF',
    demo_badge: 'DÉMO',

    language_section: 'Langue de l’application',
    language_hint: 'Choisissez la langue de l’interface. Votre choix sera enregistré sur cet appareil.',
    language_auto: 'Automatique (langue de l’appareil)',
    language_ar: 'العربية',
    language_en: 'English',
    language_fr: 'Français',

    player_section: 'Paramètres du lecteur',
    auto_restart_title: 'Redémarrer automatiquement les chaînes',
    auto_restart_hint: 'L’application tente de relancer une chaîne lorsqu’une interruption ou un blocage réel du flux est détecté.',
    auto_replay_title: 'Relancer automatiquement les films et épisodes',
    auto_replay_hint: 'À la fin d’un film ou d’un épisode, la lecture recommence automatiquement. Cette option ne concerne pas les chaînes en direct.',

    engine_section: 'Lecteur préféré',
    engine_hint: 'Choisissez le lecteur utilisé en premier. L’application peut essayer l’autre lecteur en cas d’échec.',
    engine_channels_title: 'Chaînes en direct',
    engine_vod_title: 'Films et séries',
    engine_vlc: 'VLC',
    engine_expo: 'ExoPlayer',

    library_section: 'Bibliothèque',
    refresh_library: 'Actualiser la bibliothèque',
    refreshing_library: 'Actualisation en cours...',
    refresh_library_hint: 'Utilisez cette option pour récupérer les derniers contenus et catégories depuis la source connectée.',

    usage_notes: 'Conseils d’utilisation',
    usage_note_1: 'Les contenus sont chargés progressivement pour préserver la fluidité de l’interface.',
    usage_note_2: 'Les images utilisent un cache local pour réduire les requêtes.',
    usage_note_3: 'La navigation avec le D-pad est disponible sur Android TV avec des indicateurs de focus visibles.',

    firebase_help: 'Aide Firebase',
    open_firebase_console: 'Ouvrir Firebase Console',

    sign_out: 'Se déconnecter',
    sign_out_confirm_title: 'Déconnexion',
    sign_out_confirm_message: 'Voulez-vous vraiment vous déconnecter de cet appareil ?',
    cancel: 'Annuler',
    settings_save_error: 'Impossible d’enregistrer ce paramètre. Veuillez réessayer.',

    home_tagline: 'Votre bibliothèque est prête',
    home_welcome: 'Bienvenue sur Jaziri.',
    home_featured: 'À la une cette semaine',
    home_hero_title: 'Vivez le moment,\nne manquez pas l’histoire.',
    home_start_watching: 'Commencer à regarder',
    home_demo_notice: 'Vous êtes en mode aperçu. Vos données réelles apparaîtront ici lorsque Firebase sera configuré.',
    home_retry_hint: '— appuyez pour réessayer',
    home_live_channels: 'Chaînes en direct',
    home_featured_movies: 'Films à découvrir',
    home_series_worth: 'Séries à ne pas manquer',
    home_preparing: 'Préparation de votre bibliothèque...',

    channel_unit: 'chaînes',
    movie_unit: 'films',
    series_unit: 'séries',

    movies_title: 'Films',
    movies_eyebrow: 'SÉLECTION POUR VOUS',
    movies_search_placeholder: 'Rechercher un film ou un genre...',
    movies_loading: 'Chargement des films...',
    movies_empty: 'Aucun film pour le moment.',

    series_title: 'Séries',
    series_eyebrow: 'VOTRE PROCHAINE SÉRIE',
    series_search_placeholder: 'Rechercher une série ou un genre...',
    series_loading: 'Chargement des séries...',
    series_empty: 'Aucune série pour le moment.',

    channels_title: 'Chaînes en direct',
    channels_eyebrow: 'EN DIRECT',
    channels_search_placeholder: 'Rechercher une chaîne ou une catégorie...',
    channels_loading: 'Chargement des chaînes et catégories...',
    channels_empty: 'Aucune chaîne dans cette catégorie.',
    channels_all: 'Toutes',

    match_title: 'Matchs du jour',
    match_eyebrow: 'MATCH DAY',
    match_upcoming: 'À venir',
    match_live: 'En direct',
    match_halftime: 'Mi-temps',
    match_finished: 'Terminé',
    match_postponed: 'Reporté',
    match_cancelled: 'Annulé',
    match_unknown: 'Inconnu',
    match_watch: 'Regarder',
    match_details: 'Détails',
    match_no_channel: 'Aucune chaîne associée',
    match_empty: 'Aucun match aujourd’hui',
    match_empty_hint: 'Aucune donnée disponible pour les matchs de cette journée.',
    match_error: 'Impossible de charger les matchs du jour.',
    match_setup_title: 'Match Day n’est pas configuré',
    match_setup_hint: 'Ajoutez EXPO_PUBLIC_SPORTMONKS_API_TOKEN aux paramètres de build pour activer Match Day.',
    home_match_day: 'Matchs du jour',
    match_channel: 'Chaîne de diffusion',
    match_commentator: 'Commentateur',
    match_no_commentator: 'Non indiqué',
    match_last_updated: 'Dernière mise à jour',
    match_total: 'Nombre total de matchs',
    match_pull_hint: 'Tirez vers le bas pour actualiser',

    result_count: 'résultats',
    loaded_items_hint: 'Recherche dans les éléments chargés',
    load_more: 'Charger davantage',
    load_more_firebase: 'Charger davantage depuis Firebase',
    load_more_search: 'Charger davantage pour élargir la recherche',
    loading_more: 'Chargement en cours...',
    retry: 'Réessayer',
    clear_search: 'Effacer la recherche',
    no_matching_results: 'Aucun résultat correspondant parmi les éléments chargés.',

    guide_title: 'Guide TV',
    guide_eyebrow: 'GUIDE TV',
    guide_open: 'Guide',
    guide_loading: 'Chargement du guide TV...',
    guide_no_data: 'Aucun programme disponible pour cette chaîne actuellement.',
    guide_now: 'Maintenant',
  },
} as const;

export type TranslationKey = keyof typeof translations.ar;

type LanguageContextValue = {
  language: Language;
  languagePreference: LanguagePreference;
  isRTL: boolean;
  setLanguage: (language: LanguagePreference) => void;
  t: (key: TranslationKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [language, setLanguageState] = useState<Language>(() => detectDeviceLanguage());
  const [languagePreference, setLanguagePreference] = useState<LanguagePreference>('auto');

  useEffect(() => {
    let active = true;

    const restore = async () => {
      try {
        const stored = await AsyncStorage.getItem(LANGUAGE_KEY);

        if (active) {
          if (stored === 'ar' || stored === 'en' || stored === 'fr') {
            setLanguagePreference(stored);
            setLanguageState(stored);
          } else {
            // Auto is the default and follows the device language.
            setLanguagePreference('auto');
            setLanguageState(detectDeviceLanguage());
          }
        }
      } catch {
        // Garder la langue par défaut.
      }
    };

    void restore();

    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((next: LanguagePreference) => {
    setLanguagePreference(next);
    setLanguageState(next === 'auto' ? detectDeviceLanguage() : next);

    void AsyncStorage.setItem(LANGUAGE_KEY, next).catch(() => {
      // La langue reste utilisable même si la sauvegarde échoue.
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languagePreference,
      isRTL: language === 'ar',
      setLanguage,
      t: (key) => translations[language][key] ?? translations.ar[key] ?? key,
    }),
    [language, languagePreference, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = (): LanguageContextValue => {
  const value = useContext(LanguageContext);

  if (!value) {
    throw new Error(
      'useLanguage يجب أن يستخدم داخل LanguageProvider.',
    );
  }

  return value;
};
