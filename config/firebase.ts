
export type FirebaseConfig = {
  databaseUrl: string;
  apiKey: string;
  projectId?: string;
  adminApiUrl?: string;
};

export const firebaseConfig: FirebaseConfig = {
  databaseUrl: (
    process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ||
    'https://jaziri-s-iptv-default-rtdb.europe-west1.firebasedatabase.app'
  ).replace(/\/$/, ''),

  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',

  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
    'jaziri-s-iptv',

  adminApiUrl: process.env.EXPO_PUBLIC_ADMIN_API_URL || undefined,
};

export const isFirebaseConfigured = (): boolean =>
  Boolean(
    firebaseConfig.databaseUrl &&
    firebaseConfig.apiKey
  );
