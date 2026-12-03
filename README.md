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
- [x] Guilds, owner/admin roles, rotating invite codes
- [x] Guild tabs: Overview, Lobbies, and admin-only Settings
- [x] Owner-only guild deletion with typed confirmation
- [x] Per-guild Discord server list with invite validation
- [x] Per-guild game list managed from Settings
- [x] Lobbies: start time, custom squad size, waitlist auto-promotion, host transfer
- [x] Lobby activity feed, room notifications, and nudge button
- [x] Closing a lobby or losing its last confirmed player deletes it
- [ ] Push notifications + in-app inbox (nudges and room notices log events)
- [ ] PWA install, icons, deployment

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
    login/                  sign in / sign up
    layout.tsx              root layout + auth provider
    page.tsx                auth-aware redirect
  components/
    auth/                   auth form, route guard
    app/                    app shell / header
    brand/                  logo
    guilds/                 guild tabs, settings, Discord server + game UI
    lobbies/                lobby forms, roster, activity feed
    providers/              Firebase auth context
    ui/                     button, input, select, textarea, dialog, spinner
  lib/
    firebase/client.ts      client SDK + emulator wiring
    firebase/admin.ts       Admin SDK (server only)
    firebase/users.ts       profile bootstrap
    guilds/                 guild + Discord server API and hooks
    lobbies/                lobby types, API, hooks
    validation/             zod schemas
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
  player leaves. Room notification cooldowns are stored on the guild and enforced
  by rules. No Cloud Functions are required for v1.
- Authenticated routes use a thin Server Component `page.tsx` that exports
  `instant = false` and renders a sibling client view (e.g.
  `guilds/page.tsx` → `guilds/guilds-view.tsx`). The `(app)` auth gate renders a
  loader until the Firebase session resolves, so Next 16 would otherwise report
  the page as a "dropped segment" in instant-navigation validation.
