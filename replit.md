# Jaziri Iptv

تطبيق IPTV لأجهزة Android والهاتف وAndroid TV، مع تفعيل عبر كود، محتوى Firebase Realtime Database، تصفح عربي، وكاش محلي للصور والمحتوى.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- `pnpm --filter @workspace/streambox-iptv run dev` — run the Expo mobile app
- Firebase environment: `EXPO_PUBLIC_FIREBASE_DATABASE_URL`, `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `app/` — Expo Router screens for activation, home, catalog, detail, player, and settings
- `context/AppContext.tsx` — local session, demo fallback, Firebase catalog state, cache-aware pagination
- `data/firebase.ts` — Firebase REST and anonymous-auth client
- `FIREBASE_SETUP_AR.md` — Arabic setup guide, Realtime Database Rules, and sample records
- `constants/colors.ts` — Jaziri dark visual tokens

## Architecture decisions

- Firebase is accessed with the Realtime Database REST API and anonymous Firebase Auth so the Android bundle never contains Admin credentials.
- Login codes are read through the exact `app_config/{code}` path, never by downloading the whole configuration collection.
- The app uses a clearly labeled `DEMO-2026` preview mode until public Firebase environment variables are configured.
- Catalog reads are bounded with `limitToFirst`/`startAt`; poster images use Expo Image memory-disk caching.
- The player uses Expo Video for HLS/MP4 and reports that MKV playback depends on the Android device codec support.

## Product

Jaziri IPTV lets a subscriber activate a device with a code, browse live channels by category, explore movies and series, select seasons and episodes, and play licensed video URLs in an in-app player. The UI is Arabic-first, landscape-first, and also works with touch or Android TV remote navigation.

## User preferences

The product name is Jaziri Iptv.

## Gotchas

- `device_id` checks are enforced client-side for an existing binding. First-device binding should be performed by a trusted Cloud Function or admin tool; never open client write access to `app_config`.
- Android publishing requires an Android build pipeline outside Expo Launch; Expo Launch is for iOS/App Store publishing.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
