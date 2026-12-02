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
| Data | Firestore (client SDK reads, callable functions for roster writes) |
| Functions | Firebase Cloud Functions (Node) |
| Push | Firebase Cloud Messaging (web push) |
| Hosting | Vercel |

## Status

- [x] Next.js scaffold, dark UI shell, route protection
- [x] Email/password + Google authentication (emulator-ready)
- [x] User profile documents + baseline Firestore rules
- [ ] Guilds, owner/admin roles, rotating invite codes
- [ ] Per-guild Discord server list with invite validation
- [ ] Lobbies: slots, waitlist auto-promotion, host transfer, activity feed
- [ ] Nudge button with shared 2-minute cooldown
- [ ] Push notifications + in-app inbox
- [ ] PWA install, icons, deployment

## Local development

**Prerequisites:** Node.js 20.9+ and npm. The Firestore emulator also needs a
Java 21 runtime on `PATH`.

```bash
npm install
npm run emulators   # Auth :9099, Firestore :8080, UI :4000
npm run dev         # http://localhost:3000
```

`.env.local` is already set up for emulator mode (`NEXT_PUBLIC_USE_EMULATORS=true`)
with the `demo-ready-check` project id, so no real Firebase project is required
for day-to-day work.

To point at a real Firebase project instead:

1. Create a web app in the Firebase console.
2. Copy its config into `.env.local` (see `.env.example`).
3. Set `NEXT_PUBLIC_USE_EMULATORS=false`.
4. Enable the Email/Password and Google providers, and add
   `localhost` to the authorised domains.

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
      guilds/               guild board (next phase)
    login/                  sign in / sign up
    layout.tsx              root layout + auth provider
    page.tsx                auth-aware redirect
  components/
    auth/                   auth form, route guard
    app/                    app shell / header
    brand/                  logo
    providers/              Firebase auth context
    ui/                     button, input, spinner
  lib/
    firebase/client.ts      client SDK + emulator wiring
    firebase/admin.ts       Admin SDK (server only)
    firebase/users.ts       profile bootstrap
    validation/             zod schemas
firestore.rules             authorization baseline
firebase.json               emulator + deploy config
```

## Conventions

- No secrets in the repo. `.env.local` is ignored; `.env.example` documents keys.
- Firestore rules are the authorization layer — UI checks are UX only.
- Roster mutations will go through Cloud Functions so counters and waitlist
  promotion stay transactional.
