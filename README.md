# Ready Check

**Find your squad. Fill your lobby.**

Ready Check is a web app (installable PWA) for guild-based multiplayer
coordination. Instead of asking "anyone up for a game?" in a group chat, a guild
member opens a lobby, picks the game and squad size, and everyone in the guild
gets pinged. When a lobby fills, extra players land on a waitlist that promotes
automatically. Groups meet up in their guild's Discord server.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Auth | Firebase Auth — email/password + Google |
| Data | Firestore (client SDK reads and transactional writes) |
| Authorization | Firestore security rules (no Cloud Functions in v1) |
| Push | Firebase Cloud Messaging (web push) |
| Hosting | Vercel |

## Status

- [x] Next.js scaffold, dark UI shell, route protection
- [x] Email/password + Google authentication (emulator-ready)
- [x] User profile documents + baseline Firestore rules
- [x] Editable nickname and cropped avatar that sync into guilds and open lobbies
- [x] Guilds, owner/admin roles, rotating invite codes
- [x] Guild tabs: Overview, Lobbies, and admin-only Settings
- [x] Owner-only guild deletion with typed confirmation
- [x] Per-guild Discord server list with invite validation
- [x] Per-guild game list managed from Settings
- [x] Lobbies: start time, custom squad size, waitlist auto-promotion, host transfer
- [x] Leaving or being removed from a guild cleans that member out of every open lobby
- [x] Lobby activity feed, room notifications, and nudge button
- [x] Closing a lobby or losing its last confirmed player deletes it and its inbox entries
- [x] Push notifications for new lobbies, nudges, and room notices, plus an in-app inbox with read and remove controls
- [x] PWA manifest, icons, and install support
- [ ] Deploy to Vercel and verify push on a real device

## Local development

**Prerequisites:** Node.js 20.9+ and npm, plus access to the `readycheck-1de52`
Firebase project.

```bash
npm install
npm run dev         # http://localhost:3000
```

`.env.local` points at the real `readycheck-1de52` project
(`NEXT_PUBLIC_USE_EMULATORS=false`). It is gitignored; copy `.env.example` if you
need the key names.

In the Firebase console the project needs:

- Authentication → Sign-in method: **Email/Password** and **Google** enabled.
- Authentication → Settings → **Authorised domains**: `localhost` (already
  default) plus the production domain once deployed.
- Firestore Database created, in production mode.

### Push notifications

New lobbies, nudges, and room notices are also delivered as web push. The app
writes the in-app inbox entry through the Admin SDK route even when a device has
no push token, so `/notifications` stays complete.

1. Firebase console → **Cloud Messaging** → **Web Push certificates** →
   generate a key pair. Copy the public key into `.env.local` as
   `NEXT_PUBLIC_FIREBASE_VAPID_KEY`. Public env values are baked in at build
   time, so redeploy after changing them.
2. Firebase console → **Project settings** → **Service accounts** → generate a
   new private key.
3. Add that JSON as a server-only environment variable named
   `FIREBASE_SERVICE_ACCOUNT_JSON` (single line, with the private key's `\n`
   escapes preserved). Add the same variable in Vercel. It is only read by
   `/api/notifications/send`; never prefix it with `NEXT_PUBLIC_`. If a
   dashboard keeps mangling the JSON, base64-encode the downloaded file
   instead and set `FIREBASE_SERVICE_ACCOUNT_BASE64`; the server accepts either.
4. Republish `firestore.rules` so the new `devices`, inbox, and roster-removal
   permissions are live.
5. Open **Notifications** in the app and press **Enable notifications** on the
   device that should receive push.
6. `GET /api/notifications/status` reports whether the service account parsed
   and Firestore is reachable. It never returns the key, so it is safe to open
   in a browser when a push fails. `GET /api/health` is a dependency-free
   liveness check that helps separate a platform problem from an Admin SDK one.

`firebase-admin` is deliberately pinned to 13.x. Version 14 pulls in
`jwks-rsa@4` → ESM-only `jose@6`, which crashes Next serverless routes on
Vercel with `ERR_REQUIRE_ESM` while still working locally on newer Node. Revisit
after the Vercel runtime and bundler handle `require()` of ESM reliably.

The nudge/notice document and lobby activity event are still written by the
client. The API route verifies the caller's ID token, re-checks guild/lobby
permissions, and only sends if the matching nudge or notice document was just
written by that user (or, for a lobby announcement, the lobby itself was just
created by that host). Inbox entries are written by that route, so republish the
rules and configure the service account before expecting the bell to update.
Players can turn push off for one device from **Notifications** without changing
the browser-wide permission. Inbox entries can be marked read or removed
individually without opening the lobby. When the app is already open, Firebase
forwards the message to the page instead of displaying it, so the page shows the
OS notification through the service worker; clicking it focuses the app and
opens the lobby.

Closing a lobby (or losing its last confirmed player) asks
`/api/notifications/cleanup` to delete every inbox entry that points at it. The
Admin SDK bypasses security rules. It only runs once the lobby document is gone,
so a stale send cannot recreate an entry for a closed room. The route prefers a
collection-group query over `notifications.lobbyId`; deploy
`firestore.indexes.json` for that index, otherwise it falls back to querying
each current guild member's inbox.

### Profile

The header avatar opens **Profile**, where a player can change their nickname
and picture. Pictures are cropped to a square, resized in the browser, and saved
as a small JPEG data URL in the profile document, so no Cloud Storage bucket or
billing upgrade is needed. Saving updates the player's guild membership in the
browser, then calls `/api/profile/sync` to refresh their entry in every open
lobby roster. The lobby copies stay server-side because adding another lobby
update clause pushes slower lobby transitions over Firestore's 1,000-expression
limit. New joins read the profile document rather than the Google account's
original photo.

### Install as an app

Ready Check is installable from Chrome on desktop and Android. The manifest is
generated from `src/app/manifest.ts`, and the icons in `public/icons/` are
produced by `npm run icons` (the crosshair glyph uses the app's brand
gradient).

1. Open the deployed HTTPS site in Chrome.
2. Use the **Install** button in the header when Chrome offers it, or the
   browser menu/install icon:
   Android: **⋮** → **Install app** (or **Add to Home screen** → Install).
   Desktop: the install icon in the address bar, or **⋮** → **Install Ready
   Check**.
3. Launch it from the home screen/launcher; it opens standalone without browser
   chrome.

The single root service worker (`/firebase-messaging-sw.js`) carries both the
Firebase messaging handlers and a fetch listener, so the app is installable even
before push is enabled. Notification permission is still requested separately
from the Notifications page.

### Emulator mode (optional)

The emulators are wired up for offline work, but they need a Java 21 runtime on
`PATH` (the Firestore emulator is a Java process).

```bash
npm run emulators   # Auth :9099, Firestore :8080, UI :4000
```

Then set `NEXT_PUBLIC_USE_EMULATORS=true` and the `demo-ready-check` project id
in `.env.local`.

### Deploying rules

```bash
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes
```

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint (flat config) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run icons` | Regenerate the PWA icons from the brand colours |
| `npm run emulators` | Firebase emulator suite for the demo project |

## Project structure

```
src/
  app/
    (app)/                  authenticated shell
      guilds/               guild board
        [guildId]/          guild overview, members, invite code
          lobbies/          lobby list + lobby detail
          settings/         admin-only guild details, servers, games
      notifications/        in-app inbox + push permission
    api/notifications/      authenticated FCM send + cleanup routes
    api/profile/            authenticated lobby-roster profile sync
    firebase-messaging-sw.js/  generated Firebase messaging + fetch worker
    manifest.ts              web app manifest for PWA install
    login/                  sign in / sign up
    layout.tsx              root layout + auth provider + SW registration
    page.tsx                auth-aware redirect
  components/
    auth/                   auth form, route guard
    app/                    app shell / header
    brand/                  logo
    guilds/                 guild tabs, settings, Discord server + game UI
    lobbies/                lobby forms, roster, activity feed
    notifications/          bell, inbox, push settings
    providers/              Firebase auth context
    pwa/                    service worker registration
    ui/                     button, input, select, textarea, dialog, spinner
  lib/
    firebase/client.ts      client SDK + emulator wiring
    firebase/admin.ts       Admin SDK (server only)
    firebase/users.ts       profile bootstrap
    guilds/                 guild + Discord server API and hooks
    lobbies/                lobby types, API, hooks
    notifications/          push registration, inbox hooks, send request
    validation/             zod schemas
public/icons/               generated PWA icons (npm run icons)
scripts/                    icon generator
firestore.rules             authorization (including lobby transactions)
firebase.json               emulator + deploy config
```

## Conventions

- No secrets in the repo. `.env.local` is ignored; `.env.example` documents keys.
- Firestore rules are the authorization layer — UI checks are UX only.
- Roster mutations are client-side Firestore transactions that move the whole
  `confirmed`/`waiting` maps atomically, plus activity events in the same write.
  Rules validate every transition; waitlist order and host choice are enforced
  by the transaction. Lobbies are deleted when closed or when the last confirmed
  player leaves. Leaving a guild, or being removed from one, first clears the
  member out of every open lobby (promoting a waitlisted player and handing over
  the host role when needed), then deletes the membership. Room notification
  cooldowns are stored on the guild and enforced by rules. No Cloud Functions
  are required for v1.
- Push is best-effort. The client writes the nudge/notice and activity event
  first, then asks `/api/notifications/send` to fan out. Creating a lobby asks
  the route to announce the new lobby to every member except the host, using the
  freshly created lobby document as the authorization source. The route verifies
  the caller, re-checks permissions, writes inbox entries, sends FCM, and removes
  tokens FCM reports as stale. A push failure never rolls back the in-app event
  or the lobby.
- PWA install is handled by `app/manifest.ts` and one root service worker
  (`/firebase-messaging-sw.js`) that combines Firebase messaging, the
  foreground-notification click handler, and a fetch handler. Keep it the only
  worker registered at scope `/` so installability and push do not fight over
  the scope.
- Authenticated routes use a thin Server Component `page.tsx` that exports
  `instant = false` and renders a sibling client view (e.g.
  `guilds/page.tsx` → `guilds/guilds-view.tsx`). The `(app)` auth gate renders a
  loader until the Firebase session resolves, so Next 16 would otherwise report
  the page as a "dropped segment" in instant-navigation validation.
