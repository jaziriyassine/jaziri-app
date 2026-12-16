export type FirebaseConfig = {
  databaseUrl: string;
  apiKey: string;
  projectId?: string;
};

const readPublicEnv = (key: string): string =>
  (process.env as Record<string, string | undefined>)[key] ?? '';

export const firebaseConfig: FirebaseConfig = {
  databaseUrl: (readPublicEnv('EXPO_PUBLIC_FIREBASE_DATABASE_URL') || 'https://jaziri-s-iptv-default-rtdb.europe-west1.firebasedatabase.app').replace(/\/$/, ''),
  apiKey: readPublicEnv('EXPO_PUBLIC_FIREBASE_API_KEY'),
  projectId: readPublicEnv('EXPO_PUBLIC_FIREBASE_PROJECT_ID'),
};

export const isFirebaseConfigured = (): boolean =>
  Boolean(firebaseConfig.databaseUrl && firebaseConfig.apiKey);