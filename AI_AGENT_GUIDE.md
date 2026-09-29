# ZeroClient — Next AI Agent Guide

## Mandatory rule for every future AI

**Before ending every implementation chat/task, update this file and `readme.md`.**

Record:

1. What the user requested in that chat.
2. Every file created, changed, or deleted.
3. Features added and bugs fixed.
4. Database migrations or deployment steps required.
5. Validation commands and their results.
6. Known limitations or manual tests still required.
7. The produced ZIP/patch filename.

Never hand the project back with stale documentation. Do not claim a feature was
tested live when only static/build validation was available.

## Project boundary

- Product: ZeroClient/PeraClient Minecraft launcher.
- Stack: Next.js 16, React 19, TypeScript, Electron, Supabase.
- It is **not Qt or C++**.
- User project location: `F:\PeraClient\zeroclient`.
- Work in the existing project only. Do not create a separate demo.
- Preserve launcher, Minecraft installation/launching, Supabase auth/social,
  profiles, skins, settings, and Electron IPC.
- Never ship a Supabase service-role key or permanent TURN shared secret in the
  Electron/renderer bundle.

## Original ZIP state received in this conversation

The original `zeroclient.zip` already contained:

- Next.js/Electron launcher UI and Minecraft installation/launch process.
- Vanilla, Fabric, Quilt, Forge, and NeoForge launch preparation.
- Supabase authentication/profile migration.
- Basic friend requests, direct conversations, polling chat, unread counts, and
  initial presence migrations.
- An early `discord-rpc` integration.
- Mock fallback datasets in the central store and simulated storage controls.

Initial gaps found:

- Chat/friend requests were polling rather than realtime.
- No typing, visible receipts, idempotent retry, block RPC/UI, or strict social
  mutation security.
- Presence was one row per user and one device could mark all devices offline.
- No WebRTC voice calls, TURN credentials, account/privacy/voice/notification
  settings, native notifications, profile popup, or context menu.
- Production store fell back to demo datasets.
- README social status was stale and no dedicated future-agent guide existed.

## Changes made in this conversation

### V13 — Discord Rich Presence

- Reused `discord-rpc` v4.0.1 in Electron main.
- Added launcher/running/singleplayer/multiplayer states.
- Added actual launched Minecraft version and continuous session timestamp.
- Detects server changes from stdout/stderr and event-based `latest.log`.
- Added Discord reconnect with bounded backoff.
- Added editable mappings in `electron/discord-server-assets.cjs`.
- Added native Minecraft status ping and cached server favicons.
- Unknown server falls back to the ZeroClient Discord asset.

### V14 — Social security and realtime

- Added `supabase/phase5_security_realtime.sql`.
- Removed direct client mutation fallbacks.
- Added strict RLS/RPC friendship and block enforcement.
- Added block/unblock RPCs and UI.
- Added realtime friend requests, messages, reads, typing, and presence.
- Added optimistic sending, UUID idempotency, retry, and deduplication.
- Added visible `Sending`, `Sent`, `Read`, and `Retry` message states.
- Added per-device presence sessions.
- Propagated detected Minecraft server/singleplayer state into social presence.

### V15 — Voice, settings, notifications, anti-abuse, and production cleanup

- Added `supabase/phase6_voice_settings_abuse.sql`.
- Added call/call-signal tables and server-authoritative call RPCs.
- Added WebRTC audio with SDP offer/answer, ICE candidates, STUN, TURN,
  microphone capture, output routing, mute, accept/decline/end, busy checking,
  and 30-second missed-call timeout.
- Added Supabase Edge Function for temporary coturn credentials:
  `supabase/functions/turn-credentials/index.ts`.
- Added secure account-deletion Edge Function:
  `supabase/functions/delete-account/index.ts`.
- Added Account, Privacy, Voice, and Notification settings pages.
- Added native Electron desktop notifications.
- Added friend context menu, profile popup, block/remove confirmations, and
  incoming/active call overlays.
- Added database rate limits for messages, friend requests, calls, and call
  signaling plus friend/pending-request limits.
- Added privacy enforcement for friend requests and calls.
- Removed `MOCK_*` fallbacks from the central production store.
- Replaced simulated storage directory picker with existing native Electron IPC.
- Moved static runtime/directory metadata to `src/lib/launcher-config.ts`.

### V16 — Private image messages, video calls, screen sharing, and Social polish

- Added `supabase/phase7_media_video.sql`.
- Added private `chat-media` Storage bucket with conversation-member RLS,
  owner-only uploads/deletes, a 10 MB limit, and PNG/JPEG/WebP/GIF allowlist.
- Added realtime image messages, upload progress, private signed URLs, previews,
  and full-size image opening.
- Added audio/video call type, camera capture/preview/toggle, remote video, and
  camera selection.
- Added Discord-style screen/window sharing using `getDisplayMedia`, WebRTC
  track replacement, renegotiation, remote screen state, and automatic cleanup.
- Reviewed ICE handling: candidates queue until remote descriptions exist and
  duplicate signaling rows are ignored.
- Rebuilt Add Friend search focus/hover as one unified accessible control,
  removed spellcheck decoration, softened card/button hover, and corrected
  empty/minimum-query states.

### V17 — Call reliability, active-call screen, CORS, and Discord cleanup

- Fixed `discord-rpc@4` cleanup after a failed Discord IPC login so Discord
  being closed no longer produces repeated `IPCTransport.send` unhandled
  promise rejections.
- Made WebRTC cleanup independent from changing React option objects and added
  a low-frequency signaling recovery pass for offers/answers missed while
  Supabase Realtime is subscribing or reconnecting.
- Added visible persistent call errors and a full active-call screen with
  connection state, local preview, remote video/screen, and call controls.
- Failed media setup now marks the server-side call failed instead of leaving a
  participant stuck in a ringing/busy state.
- Added CORS and OPTIONS handling to both Supabase Edge Functions.
- Added `supabase/phase8_call_reliability.sql`; it permits the `screen_state`
  signal in the server RPC, matching the Phase 7 table constraint.

### V18 — Stale-call recovery and Discord reconnect throttling

- Prevented renderer activity updates from bypassing the existing Discord
  reconnect timer while Discord is unavailable, eliminating repeated IPC login
  log spam.
- Added `supabase/phase9_call_stale_cleanup.sql` to expire abandoned ringing
  and connecting calls before the busy check, while preserving protection for
  genuine active calls.

### V19 — Admin news images, real home telemetry, and Social focus polish

- Launcher News now uses each announcement's real `image_url`, renders the
  complete natural-aspect banner without fake overlay title/tag/date content,
  and retains a bundled image only for old announcements without an image.
- Replaced the hard-coded Java 25 label with the active profile's compatible
  Java major and displays the configured launch memory plus Minecraft version.
- Added `supabase/phase10_launcher_online_count.sql` and a privacy-safe
  authenticated aggregate RPC so the Home online badge counts distinct live
  ZeroClient users instead of summing admin-entered partner-server values.
- Removed the global red focus outline from the Add Friend username input and
  moved focus feedback to one subtle neutral outer border.

### V20 — Home cleanup and workspace correction

- Read `AI_AGENT_GUIDE.md` and `readme.md` before continuing work.
- Confirmed the active launcher project is `F:\PeraClient\zeroclient`; the repo
  is Next.js/Electron, not Qt/C++.
- Confirmed Remote Desktop Commander was not exposed as a callable connector in
  this Codex session, so work continued with local workspace tools.
- Removed the accidentally added Home-page featured partner block; the featured
  partner design remains on the Partners/Servers page, where the first partner
  server is displayed.
- Confirmed Discord Rich Presence belongs in this Electron project and uses
  `electron/main.cjs` plus `electron/discord-server-assets.cjs`, with
  `discord-rich-presence-512` as the Zero Client logo asset key.
- Validation passed: `node --check electron/main.cjs`,
  `node --check electron/preload.cjs`, `npm run typecheck`, `npm run lint`
  with existing `<img>` warnings only, and `npm run build`.

### V21 — Discord RPC backoff and stale call recovery

- Fixed Electron Discord RPC reconnect spam when Discord is closed/unavailable:
  failed IPC login attempts now use the existing bounded backoff timer and only
  log one unavailable message between retries.
- Added `cleanup_stale_calls` to `supabase/phase9_call_stale_cleanup.sql` and
  made `start_call` run it before checking participant busy state.
- Added a client-side best-effort stale call cleanup before `startCall`, so old
  ringing/connecting/abandoned call rows are cleared once the SQL is deployed.
- Follow-up fix: same caller/receiver stuck calls now clear immediately before a
  retry, and `get_active_call_blockers` can list any remaining active rows.
- Required deployment step: rerun `supabase/phase9_call_stale_cleanup.sql` in
  Supabase SQL editor, then retry the call that was stuck as busy.
- Validation passed: `node --check electron/main.cjs`,
  `node --check electron/preload.cjs`, `npm run typecheck`, `npm run lint`
  with existing `<img>` warnings only, and `npm run build`.

### V22 — Temporarily disable Social voice/video calls

- User requested audio and video calls disabled for now while keeping chat.
- Added `VOICE_CALLS_ENABLED = false` in `src/lib/voice-call.ts`; the hook no
  longer subscribes to incoming call realtime events and refuses start attempts.
- Added `SOCIAL_CALLS_ENABLED = false` in `src/app/social/page.tsx`; chat-header
  call buttons, friend context menu voice call, and profile popup call action
  are hidden.
- To re-enable later, inspect/fix call reliability first, then flip both flags
  back to `true`.
- Validation passed: `node --check electron/main.cjs`,
  `node --check electron/preload.cjs`, `npm run typecheck`, `npm run lint`
  with existing `<img>` warnings only, and `npm run build`.

### V23 — Social production guard tests and cleanup

- User requested desktop notifications, context menus, profile popup,
  confirmations, rate limits/anti-abuse controls, mock fallback cleanup, tests,
  build/typecheck fixes, README update, and noted Packaging as the biggest
  remaining task.
- Verified these social UX pieces already exist in current source:
  desktop notification IPC, message/friend request notifications, Social friend
  context menu, profile popup, and destructive confirmations.
- Verified Supabase anti-abuse SQL exists for messages, friend requests, image
  messages, call signaling, start-call rate limiting, and stale call cleanup.
- Fixed a broken bundled news image fallback path from
  `/images/news-giveaway.jpg` to `/images/news-giveaways.png`.
- Added `tests/social-production-guard.test.mjs` and `npm test` to guard the
  social production contract and catch accidental regressions.
- Packaging remains the largest pending roadmap item after Microsoft login.
- Validation passed: `node --check electron/main.cjs`,
  `node --check electron/preload.cjs`, `npm run typecheck`, `npm test`,
  `npm run lint` with existing `<img>` warnings only, and `npm run build`.

### V24 — Developer credit and packaging asset note

- Added visible Support & Recovery footer credit: `Developed By Urwah.`
- Added `author: "Urwah"` to `package.json` for future packaged app metadata.
- Packaging should use existing logo exports from
  `public/pera/logo-exports/`, including `zero-logo-16.png` through
  `zero-logo-1024.png`, Discord rich presence assets, cover, and banner files.

### V25 — Windows portable executable packaging

- User requested that the AI guide and README be read first, followed by a
  Windows executable build of the existing launcher.
- Restored executable permissions lost when `node_modules/.bin` was stored in
  the ZIP, refreshed platform-specific optional dependencies via `npm install
  --include=optional`, and generated `build/icon.ico` from the prepared logo.
- Built the static Next.js export and packaged an unsigned Windows x64 portable
  executable: `ZeroClient 1.0.0.exe`.
- Changed files: `AI_AGENT_GUIDE.md`, `readme.md`, `package-lock.json`, and the
  generated `build/icon.ico`; generated build directories are `out/`, `.next/`,
  and `dist/`. No launcher application source code was changed.
- Validation passed: Electron main/preload syntax, TypeScript, 4 Node tests,
  ESLint with 9 existing `<img>` warnings and zero errors, Next.js export build,
  and Electron Builder portable packaging.
- The NSIS installer target could not be completed because Wine is unavailable
  on the Linux build host. The portable build therefore used
  `win.signAndEditExecutable=false`; it is unsigned and its final Windows icon,
  version-resource metadata, and runtime behavior still require manual Windows
  validation.
- Produced patch: `zeroclient-v25-packaging-docs.zip`.

### V26 — Clean source archive handoff

- User requested a ZIP containing the launcher source code.
- Updated `AI_AGENT_GUIDE.md` and `readme.md`, then created
  `zeroclient-v26-source.zip` from the current project.
- Included application source, Electron code, public/assets, Supabase migrations,
  tests, scripts, project configuration, lockfile, documentation, and the
  generated packaging icon.
- Excluded `.env.local` to prevent credential leakage, along with generated or
  machine-specific `node_modules/`, `.next/`, `out/`, `dist/`, and
  `tsconfig.tsbuildinfo` content.
- No application source behavior was changed. The archive was integrity-checked
  after creation; normal build/test validation remains recorded under V25.
- Produced source ZIP: `zeroclient-v26-source.zip`.

### V27 — Packaged black-screen and startup optimization

- User reported very slow packaged startup followed by a black, unstyled screen
  stuck on `Loading secure session...`.
- Root cause: Electron loaded `out/index.html` with `file://`, while Next's
  exported CSS, JavaScript, images, nested routes, and public assets used
  root-relative URLs. The browser rendered the server fallback text but could
  not load the client bundle that completes secure-session restoration.
- Added `electron/renderer-server.cjs`, a loopback-only static server that maps
  Next export routes and assets safely, and changed packaged Electron startup to
  load that local HTTP origin. Development server behavior remains unchanged.
- Kept the main window hidden until `ready-to-show` to avoid displaying a
  partially loaded black window.
- Reduced packaged dependency bloat: only `adm-zip` and `discord-rpc` remain
  production runtime dependencies, Electron Builder no longer packages every
  `node_modules` entry, native rebuild is disabled for the unused optional
  `register-scheme` addon, and duplicated `public/` assets are read from the
  already-exported `out/` directory.
- Added `tests/packaged-renderer.test.mjs` covering root/nested routes, Next
  assets, public images, error paths, and the production dependency contract.
- Changed files: `electron/main.cjs`, `electron/renderer-server.cjs`,
  `package.json`, `package-lock.json`, `tests/packaged-renderer.test.mjs`,
  `AI_AGENT_GUIDE.md`, and `readme.md`.
- Validation passed: Electron main/preload/renderer-server syntax, TypeScript,
  6 Node tests, ESLint with 9 existing `<img>` warnings and zero errors, Next.js
  static export, direct loopback renderer-server route/asset tests, and an
  Electron Builder Windows x64 unpacked package. Packaged `app.asar` decreased
  from 46 MB to 25 MB after removing duplicated public assets; the Chromium
  runtime remains large. Electron GUI execution could not be performed on the
  Linux host because GTK is unavailable, so final installed startup timing and
  Windows navigation still require manual testing.
- Produced source ZIP: `zeroclient-v27-startup-fix.zip`.

### V28 — Instant packaged navigation and private renderer

- User reported that V27 displayed the main page but sidebar navigation stayed
  stuck or took a long time, and that the loopback renderer could be opened in
  a regular browser at its localhost port. The user requested desktop-style
  sub-second navigation and faster boot.
- Root cause: Next App Router navigation requests RSC payloads using `_rsc`,
  `RSC`, and `Next-Router-Prefetch`, but the V27 renderer server returned route
  HTML instead of the generated `.txt` RSC payload. Next was not compiling at
  runtime; it was waiting on an invalid navigation response.
- Updated `electron/renderer-server.cjs` to map RSC and prefetch requests to the
  static-export `.txt` payloads with `text/x-component`, while normal route
  loads continue to receive HTML. Added correct cache variation headers.
- Added explicit idle-time prefetching for every main sidebar route, making
  subsequent page switches use local preloaded payloads.
- Secured the loopback renderer with a random 256-bit per-launch token and an
  HttpOnly same-site cookie. Requests from an ordinary browser without the
  bootstrap token now receive HTTP 403; the token is no longer printed in the
  Electron log.
- Removed the redundant awaited Electron proxy setup and deferred the remote
  launcher heartbeat for three seconds so neither blocks the first window.
- Bumped the launcher version from 1.0.0 to 1.0.1 for a clear Windows installer
  upgrade.
- Changed files: `electron/main.cjs`, `electron/renderer-server.cjs`,
  `src/components/layout.tsx`, `tests/packaged-renderer.test.mjs`,
  `package.json`, `package-lock.json`, `AI_AGENT_GUIDE.md`, and `readme.md`.
- Validation passed: Electron syntax, TypeScript, 6 Node tests, ESLint with 9
  existing `<img>` warnings and zero errors, and Next.js static export. Real
  exported RSC route benchmarks through the private renderer measured 4.4 ms
  for Profiles, 3.3 ms for Servers, and 2.2 ms for nested Account settings;
  unauthorized browser access returned HTTP 403.
- Electron/Chromium cold boot below one second cannot be guaranteed across
  Windows hardware, antivirus scanning, and unsigned builds. The installed
  NSIS app avoids portable self-extraction and remains the required performance
  target; final cold-start timing still needs manual Windows testing.
- Produced source ZIP: `zeroclient-v28-instant-navigation.zip`.

## Required Supabase deployment

Run migrations in order:

1. `supabase/phase1_auth.sql`
2. `supabase/phase2_friends.sql`
3. `supabase/phase3_chat.sql`
4. `supabase/phase4_presence.sql`
5. `supabase/phase5_security_realtime.sql`
6. `supabase/phase6_voice_settings_abuse.sql`
7. `supabase/phase7_media_video.sql`
8. `supabase/phase8_call_reliability.sql`
9. `supabase/phase9_call_stale_cleanup.sql`
10. `supabase/phase10_launcher_online_count.sql`

Deploy Edge Functions:

```text
supabase functions deploy turn-credentials
supabase functions deploy delete-account
```

Set Supabase Function secrets:

```text
TURN_URLS=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp
TURN_SHARED_SECRET=<coturn shared secret>
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided
to deployed Supabase Edge Functions by Supabase. The service-role key must never
be copied into `.env.local`, Electron, Next.js client code, or packaged files.

## Voice architecture

- Renderer media/WebRTC logic: `src/lib/voice-call.ts`.
- Signaling/auth/rate limits: Phase 6 PostgreSQL RPCs and Realtime rows.
- UI: `src/app/social/page.tsx`.
- Device preferences: `src/app/settings/voice/page.tsx`.
- STUN fallback is used if the TURN Edge Function is unavailable.
- Production reliability across restrictive networks requires coturn and the
  deployed temporary-credential Edge Function.

## Validation required before every handoff

```text
node --check electron/main.cjs
node --check electron/preload.cjs
npm run typecheck
npm run lint
npm run build
```

Also perform manual two-account testing after database deployment:

- Friend request/block/unblock and privacy.
- Realtime send/read/typing/retry.
- Two simultaneous sessions for one account.
- Incoming/accepted/declined/ended calls.
- Microphone, speaker selection, Discord restart, STUN and TURN-only networks.
- Desktop notifications while minimized.

## Known testing boundary

Source validation cannot prove live Supabase RLS, Realtime delivery, microphone
permissions, Windows notifications, or TURN relay behavior. These require the
user's deployed Supabase project, Discord/Windows environment, two accounts,
and a configured coturn service.
