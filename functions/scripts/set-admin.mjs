import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const uid = process.argv[2]?.trim();
if (!uid) {
  console.error('Usage: node scripts/set-admin.mjs FIREBASE_AUTH_UID');
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId: process.env.GCLOUD_PROJECT || 'jaziri-s-iptv',
});

const auth = getAuth();
const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, {
  ...(user.customClaims ?? {}),
  admin: true,
});
console.log(`Granted admin=true to Firebase Auth UID ${uid}.`);
console.log('The user must sign in again to receive a fresh ID token.');
