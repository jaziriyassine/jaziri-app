import type { ImageSourcePropType } from 'react-native';

const poster = require('../assets/images/poster.jpg') as ImageSourcePropType;

export type Channel = {
  id: string;
  name: string;
  logoUrl?: string;
  streamUrl: string;
  backupUrl?: string;
  category: string;
};

export type Movie = {
  id: string;
  title: string;
  posterUrl?: string;
  videoUrl?: string;
  youtubeId?: string;
  genre: string;
  duration?: number;
  description?: string;
};

export type Episode = {
  id: string;
  number: number;
  title: string;
  videoUrl: string;
  duration?: number;
};

export type Season = {
  number: number;
  episodes: Episode[];
};

export type Series = {
  id: string;
  title: string;
  posterUrl?: string;
  genre: string;
  description?: string;
  seasons: Season[];
  /** true عندما يحتوي العنصر على الحلقات كاملة، وfalse في عناصر قوائم التصفح الخفيفة. */
  hasFullDetails?: boolean;
};

export const demoChannels: Channel[] = [
  { id: 'sport-one', name: 'Sport One', category: 'رياضة', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  { id: 'news-now', name: 'News Now', category: 'أخبار', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  { id: 'kids-world', name: 'Kids World', category: 'أطفال', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  { id: 'cinema-live', name: 'Cinema Live', category: 'سينما', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
];

export const demoMovies: Movie[] = [
  { id: 'the-beacon', title: 'The Beacon', genre: 'خيال علمي', duration: 112, posterUrl: 'local://poster', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', description: 'رحلة سينمائية إلى كوكب بعيد حيث يغيّر ضوء واحد مصير بعثة كاملة.' },
  { id: 'beyond-the-line', title: 'Beyond the Line', genre: 'دراما', duration: 98, posterUrl: 'local://poster', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', description: 'قصة عن الشجاعة والاختيارات التي نؤجلها حتى تصبح مستحيلة.' },
  { id: 'deep-current', title: 'Deep Current', genre: 'مغامرة', duration: 124, posterUrl: 'local://poster', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', description: 'فريق صغير يطارد سرًا قديمًا تحت سطح المحيط.' },
];

export const demoSeries: Series[] = [
  {
    id: 'signal-zero',
    title: 'Signal Zero',
    genre: 'إثارة',
    posterUrl: 'local://poster',
    description: 'إشارة مجهولة تظهر في كل مدينة، وتبدأ معها لعبة لا يعرف أحد قواعدها.',
    hasFullDetails: true,
    seasons: [
      { number: 1, episodes: [
        { id: 'signal-zero-s1e1', number: 1, title: 'البداية', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', duration: 42 },
        { id: 'signal-zero-s1e2', number: 2, title: 'النقطة العمياء', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', duration: 44 },
        { id: 'signal-zero-s1e3', number: 3, title: 'الصدى', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', duration: 46 },
      ] },
      { number: 2, episodes: [
        { id: 'signal-zero-s2e1', number: 1, title: 'العودة', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', duration: 48 },
      ] },
    ],
  },
  {
    id: 'night-shift',
    title: 'Night Shift',
    genre: 'جريمة',
    posterUrl: 'local://poster',
    description: 'ورديات الليل لا تنتهي كما بدأت، خصوصًا عندما تختفي المدينة من الخرائط.',
    hasFullDetails: true,
    seasons: [{ number: 1, episodes: [
      { id: 'night-shift-s1e1', number: 1, title: 'الوردية الأولى', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', duration: 51 },
      { id: 'night-shift-s1e2', number: 2, title: 'بعد منتصف الليل', videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', duration: 49 },
    ] }],
  },
];

export const localPoster = poster;