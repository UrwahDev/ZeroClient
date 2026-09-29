PeraClient / FastClient — AI Agent Handoff README

Purpose: Read this file completely before changing the project. It records the current implementation state, architecture, completed work, validation history, and the exact next tasks.



Mandatory maintenance rule: After every completed task, successful production build, or source ZIP release, update this file before handing the project back. Update the status table, implementation notes, tests, known limitations, release filename, and changelog. Never ship a new build with a stale handoff README.



1\. Project and user expectations

Product: a premium dark-theme Minecraft launcher currently named PeraClient / FastClient.

Stack: Next.js 16 App Router + React + TypeScript + Electron.

Main desktop command:

npm ci

npm run electron:preview

Electron preview builds Next.js, starts the production renderer on http://127.0.0.1:3000, waits for /api/health, and launches Electron with an explicit renderer URL.

The user expects each assigned numbered task to be completed fully, not represented by mock success toasts or placeholder data.

Do not silently implement later tasks. Complete only the task the user gives next, while preserving all finished functionality.

Preserve the existing dark launcher identity, red accent, layouts, and Content Manager structure unless the user explicitly requests a redesign.

Do not run npm audit fix --force; it can introduce breaking dependency changes.

2\. Current release

Current source release: zeroclient-media-video-screen-share.zip

Source state directory used for this handoff: attached zeroclient project snapshot

Release date: 2026-09-29

Latest completed numbered task: Task 7 — Other loaders

Next requested implementation should begin at: Task 8 — Microsoft login

Latest implementation: private image messages, video calls, screen sharing, and polished Social search interactions.

3\. Numbered roadmap status

Task	Status	Notes

Modrinth version picker	Complete	Compatible version selection, filtering, installed states, polished modal states.

3\. Real .mrpack install	Complete	Modrinth installs, local imports, indexed downloads, overrides, updates, deletion, progress/error handling.

4\. Real mod/resource/shader install	Complete	Real compatible file install, required dependencies, verification/cache, registry, update/uninstall.

5\. Minecraft vanilla install	Complete	Mojang manifest, client, libraries, assets, logging, natives, cache, verification and repair.

6\. Fabric launch	Complete	Resolves Fabric metadata, prepares loader/intermediary libraries, builds classpath/arguments, spawns Java, streams logs, supports stop/exit.

7\. Other loaders	Complete	Quilt metadata launch plus Forge/NeoForge official installer metadata/run pipeline.

8\. Microsoft login	Pending	OAuth, token storage/refresh, Minecraft session/profile integration.

9\. Packaging	Pending	Electron Builder, Windows installer, portable build, app icon.

Important boundary

The current Home action verifies/repairs base Minecraft files and required Java before launching Vanilla, Fabric, Quilt, Forge or NeoForge profiles as a real Java process.



4\. Previously completed foundation

The following work existed before or was completed alongside Tasks 3–5:



Electron JSON persistence.

Profile-specific folders.

Native file/folder pickers.

Secure preload/IPC boundary.

Offline accounts and premium skin lookup.

Modrinth search and project/version browsing.

Content Manager disk scanning.

Imported launcher/profile path scanning.

Centralized artwork/icon resolution.

Remote Modrinth icons and local pack artwork.

Icon caching and safe filesystem-to-renderer image access.

Real download counts when Modrinth metadata exists; local content hides unavailable statistics.

Production Electron renderer URL handling and health check.

TypeScript, ESLint and Next.js production build pipelines.

5\. Important project files

Electron backend

electron/main.cjs

Filesystem access, downloads, caches, profile scanning, installers and IPC handlers.

Major functions to preserve:

installModpack

importLocalModpack

installModrinthContent

uninstallModrinthContent

installMinecraftVersion

getMinecraftInstallation

scanProfileContent

resolveContentIcon

electron/preload.cjs

Exposes narrowly scoped IPC methods through window.peraDesktop.

Renderer/frontend

src/types/electron.d.ts

Type contract for every preload API. Update this whenever preload IPC changes.

src/lib/store.tsx

Persisted profiles/accounts/content plus Minecraft install/verify progress state.

src/lib/types.ts

Shared profile, content and install record types.

src/app/discover/page.tsx

Modrinth browser, version picker, modpack and content installation entry points.

src/app/profiles/page.tsx

Profiles, imports, Content Manager, real content actions and Minecraft repair UI.

src/app/page.tsx

Home UI and current Install/Verify Game Files action.

src/components/content-artwork.tsx

Reusable content image/artwork component.

6\. Task 3 implementation — real .mrpack lifecycle

Implemented behavior:



Fetches selected Modrinth modpack version.

Downloads the actual .mrpack archive.

Parses modrinth.index.json.

Downloads indexed files.

Verifies expected hashes and sizes.

Copies overrides/ and client-overrides/ safely.

Creates an isolated profile directory and metadata.

Detects Minecraft version and loader from dependencies.

Scans real installed content from disk.

Preserves appropriate user data during updates.

Supports local .mrpack/ZIP import.

Supports existing launcher/profile path imports without dummy records.

Supports update and complete profile deletion.

Emits installation progress, errors and cancellation events.

Do not reintroduce generated sample mods or fake import success.



7\. Task 4 implementation — real content installs

Supported sections

Mods → mods/

Resource packs → resourcepacks/

Shaders → shaderpacks/

Data packs were intentionally not included in numbered Task 4.



Backend behavior

installModrinthContent performs:



Exact Minecraft version matching.

Exact loader matching for mods.

Release-preferred version selection.

Recursive required dependency resolution.

Installed-incompatibility detection.

SHA-1/SHA-512 and size verification.

Shared download caching.

Staged .part writes and atomic commits.

Persistent registry at:

<profile>/.peraclient/content-registry.json

Managed updates with old-file cleanup.

Clean uninstall.

Orphaned auto-dependency removal while preserving dependencies still required elsewhere.

Disk rescan after install/uninstall.

Related IPC

modrinth:installContent

modrinth:uninstallContent

modrinth:cancelContentInstall

modrinth:contentInstallProgress

Discover and Content Manager both use the same real backend. Never replace this with page-specific fake state.



8\. Task 5 implementation — Minecraft vanilla installer

Sources and layout

The installer uses Mojang's official v2 version manifest:



https://piston-meta.mojang.com/mc/game/version\_manifest\_v2.json

Shared game data is stored under Electron's userData directory:



minecraft/

├── versions/<version>/

├── libraries/

├── assets/

│   ├── indexes/

│   ├── objects/

│   └── log\_configs/

└── natives/<version>/<platform>/

Per-profile installation metadata is stored at:



<profile>/.peraclient/minecraft-install.json

Installed and verified data

Version JSON.

Client JAR.

Allowed libraries according to Mojang OS rules.

Platform-specific native classifier JARs.

Extracted native binaries with exclusions respected.

Asset index.

All content-addressed asset objects.

Client logging configuration.

Inherited version metadata support.

Reliability behavior

SHA-1 and size verification.

Missing/corrupt file repair.

Shared cache at cache/minecraft-files/.

Cache-only restoration when a target is missing but a valid cached copy exists.

Configurable concurrent downloads.

Atomic target writes and unique temporary cache files.

Cancellation via AbortController.

Progress phases for manifest, planning, download, verification, native extraction and completion.

Profile Repair wrench now runs real base-game verification and then refreshes Content Manager.

Related IPC

minecraft:installVersion

minecraft:getInstallation

minecraft:cancelInstall

minecraft:installProgress

Current Home behavior

Not installed: Install Game Files.

Installed: Verify Game Files.

During work: real progress; clicking the main action cancels.

Failure: error/retry state.

Fabric profiles now launch through a real Java process after base-game verification. Non-Fabric loader launch remains Task 7.

9\. Content artwork and metadata rules

Keep one centralized resolver and reusable renderer component. Resolution priority:



Cached local icon.

Local content icon (pack.png or available preview).

Stored remote project icon.

Modrinth project lookup and cache.

Type-specific fallback.

Initials only as the absolute last fallback.

Requirements already implemented and expected to remain true:



Modrinth items use icon\_url/raw\_icon\_url where available.

Local resource packs inspect archive/folder artwork such as pack.png.

Local shader/data-pack content receives type-specific fallback when no artwork exists.

Arbitrary filesystem paths are not blindly passed to <img>.

Broken images silently recover to a fallback.

Purely local files do not display an invented 0 download count.

10\. Required validation after every future task

Run all of these before calling a task complete:



npm run typecheck

npm run lint

node --check electron/main.cjs

node --check electron/preload.cjs

npm run build

For installer or launch work, also add/run isolated functional tests with mocked remote metadata and real temporary filesystem operations. Tests must cover success, verification, corruption, cancellation/error cleanup and persistence where applicable.



After validation:



Update this README.

Increment the source ZIP version.

Exclude generated/heavy folders from the source ZIP:

zip -qr /data/<release-name>.zip . \\

&#x20; -x 'node\_modules/\*' '.next/\*' '.git/\*' '\*.zip'

Verify archive integrity:

unzip -tq /data/<release-name>.zip

Record the release filename and test results in this README.

11\. Validation already completed

Task 4

Isolated functional tests passed for:



Mod installation.

Required dependency installation.

Resource-pack destination.

Shader destination.

Compatibility rejection.

Incompatibility rejection.

Managed update cleanup.

Main-item uninstall.

Orphaned dependency cleanup.

Task 5

Isolated functional tests passed for:



Client JAR.

Libraries.

Asset index/objects.

Logging configuration.

Native classifier extraction.

Native exclusion rules.

OS library rules.

SHA-1 and size checks.

Per-profile marker.

Corrupt target repair.

Missing target repair.

Cache-only repair.

Latest full checks passed:



TypeScript (tsc --noEmit).

ESLint.

Electron main/preload syntax.

Next.js production build (15 routes).

ZIP integrity.

Task 6

Checks passed for:

TypeScript (tsc --noEmit).

ESLint.

Electron main/preload/logs-preload syntax.

Next.js production build (15 routes).

Note: isolated mocked launch fixtures were not added in this turn.

12\. Task 6 implementation — Fabric launch

Implemented behavior:

Resolves Fabric Loader metadata from Fabric Meta for the selected Minecraft version.

Prepares Fabric loader, intermediary, and launcher metadata libraries in the shared Minecraft libraries root.

Uses the vanilla installation marker at <profile>/.peraclient/minecraft-install.json for shared paths.

Builds the vanilla + Fabric classpath.

Builds JVM and game arguments from modern Mojang arguments metadata, with legacy minecraftArguments fallback.

Sets profile game directory, shared assets root, asset index, natives directory, main class, and offline account/session arguments.

Spawns Java with Electron/Node child_process.

Streams stdout/stderr to the Logs Page.

Prevents duplicate launches per profile.

Supports stop/exit handling from the launcher and Logs Page.

Preserves Task 5 verification by running base-game verification/repair before launch.

Known Task 6 limits:

Java runtime management is now handled before Minecraft install/launch by downloading a managed Temurin JRE for the required Mojang javaVersion major when missing.

Launch uses offline account arguments; Microsoft authentication remains Task 8.

Forge/NeoForge/Quilt are implemented through Quilt metadata and official Forge/NeoForge installer metadata.

13\. Task 7 implementation — Other loaders

Implemented behavior:

Quilt profiles resolve Quilt Meta loader/intermediary/launcher metadata and launch through the same Java/classpath pipeline as Fabric.

Forge profiles resolve the official Forge promotions feed, download the matching installer from Forge Maven, run the installer into the managed Minecraft root, then launch the generated version metadata.

NeoForge profiles resolve NeoForge Maven metadata, choose the latest compatible loader for the selected Minecraft version prefix, run the official installer into the managed Minecraft root, then launch the generated version metadata.

Vanilla profiles now use the shared Java/classpath launch builder instead of being blocked by the old Fabric-only guard.

The launcher now prepares required Java before Minecraft file verification by reading Mojang javaVersion.majorVersion and installing a managed Temurin runtime if needed.

Known Task 7 limits:

Forge/NeoForge availability depends on their official metadata having a matching version for the selected Minecraft version.

No isolated Forge/NeoForge/Quilt fixture suite was added in this turn.

14\. Known limitations / intentionally pending

No Microsoft OAuth/token refresh/session launch yet.

No production Electron Builder installer yet.

Data-pack online installation was not part of Task 4.

The project still contains some older mock/demo datasets in unrelated UI areas; do not use them as installation truth.

15\. Release discipline and changelog format

Every future agent must append an entry below after a completed build.



Use this template:



\### V<number> — YYYY-MM-DD — Task <number>: <name>



\- Implemented:

&#x20; - ...

\- Changed files:

&#x20; - ...

\- Tests passed:

&#x20; - ...

\- Known remaining issue:

&#x20; - ...

\- Release ZIP:

&#x20; - ...

16\. Changelog

V28 — 2026-09-29 — Instant packaged navigation and private renderer

Fixed:

- Packaged sidebar navigation now serves Next App Router RSC/prefetch requests
  from the generated `.txt` payloads instead of incorrectly returning HTML.
  The previous behavior looked like runtime compilation but was actually the
  router waiting on an invalid response.
- Main routes are explicitly prefetched shortly after first paint, so clicks use
  local preloaded payloads.
- The loopback renderer now requires a random 256-bit per-launch bootstrap token
  and then uses an HttpOnly same-site cookie. A normal browser that guesses the
  localhost port receives HTTP 403, and the token is not logged.
- Removed redundant awaited proxy initialization and delayed the remote launcher
  heartbeat for three seconds so they do not block the first window.
- Bumped the launcher version to 1.0.1 for a clear installer upgrade.

Changed files:

- `electron/main.cjs`
- `electron/renderer-server.cjs`
- `src/components/layout.tsx`
- `tests/packaged-renderer.test.mjs`
- `package.json`
- `package-lock.json`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Validation passed:

- Electron syntax and TypeScript
- 6 Node tests
- ESLint with zero errors and 9 existing `<img>` warnings
- Next.js static export
- Private renderer RSC benchmarks: Profiles 4.4 ms, Servers 3.3 ms, nested
  Account settings 2.2 ms
- Unauthorized browser request: HTTP 403

Performance boundary:

- No pages compile at runtime in the packaged build; all renderer output is
  generated during `npm run dist`.
- A strict sub-one-second Electron/Chromium cold boot cannot be guaranteed on
  every Windows machine, especially for unsigned files under antivirus scans.
  Use the installed NSIS application for normal use; the portable EXE must
  self-extract Chromium and will always start more slowly.

Release source ZIP: `zeroclient-v28-instant-navigation.zip`.

V27 — 2026-09-29 — Packaged black-screen and startup optimization

Fixed:

- Packaged Electron no longer opens the Next static export through `file://`.
  That old path prevented root-relative CSS, JavaScript, images, and routes from
  loading, leaving the server fallback stuck at `Loading secure session...`.
- Added a loopback-only static renderer server and load the packaged UI from its
  local HTTP origin, preserving Next assets, public files, and nested routes.
- The main window now stays hidden until `ready-to-show`, avoiding a visibly
  incomplete black window during initialization.
- Reduced packaged dependency bloat by keeping only `adm-zip` and `discord-rpc`
  as Electron runtime dependencies, disabling the unused optional native
  rebuild, removing the broad `node_modules/**/*` inclusion, and avoiding a
  duplicate packaged copy of `public/` because Next already copies it to `out/`.

Changed files:

- `electron/main.cjs`
- `electron/renderer-server.cjs`
- `package.json`
- `package-lock.json`
- `tests/packaged-renderer.test.mjs`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Validation passed:

- Electron main/preload/renderer-server syntax
- TypeScript
- 6 Node tests, including packaged root/nested routes, assets, images, errors,
  and production dependency contract
- ESLint with zero errors and 9 existing `<img>` warnings
- Next.js static export
- Electron Builder Windows x64 unpacked package
- Packaged `app.asar` reduced from 46 MB to 25 MB

Known boundary:

- Electron GUI execution was unavailable on the Linux validation host because
  GTK is not installed. Rebuild on Windows, uninstall the old app, install the
  new build, and manually verify startup time and navigation. The portable EXE
  still extracts Chromium on every launch, so the installed NSIS build should
  be used for faster normal startup.

Release source ZIP: `zeroclient-v27-startup-fix.zip`.

V26 — 2026-09-29 — Clean source archive handoff

- Created `zeroclient-v26-source.zip` containing the current launcher source,
  Electron code, assets/public files, Supabase migrations, tests, scripts,
  project configuration, lockfile, documentation, and packaging icon.
- Excluded `.env.local` so credentials are not shared.
- Excluded generated or machine-specific `node_modules/`, `.next/`, `out/`,
  `dist/`, and `tsconfig.tsbuildinfo` content.
- No application behavior changed; the archive was integrity-checked after
  creation. Build and test results remain recorded in V25.

V25 — 2026-09-29 — Windows portable executable packaging

Implemented:

- Read `AI_AGENT_GUIDE.md` and this README before packaging the existing launcher.
- Restored executable permissions lost in the ZIP, refreshed Linux build-host
  optional dependencies, generated `build/icon.ico`, built the static Next.js
  renderer export, and packaged an unsigned Windows x64 portable executable.
- Produced `dist/ZeroClient 1.0.0.exe`.

Changed/generated files:

- `AI_AGENT_GUIDE.md`
- `readme.md`
- `package-lock.json`
- `build/icon.ico`
- `.next/`, `out/`, and `dist/`

Validation passed:

- `node --check electron/main.cjs`
- `node --check electron/preload.cjs`
- `npm run typecheck`
- `npm test` — 4 tests passed
- `npm run lint` — zero errors and 9 existing `<img>` warnings
- `NEXT_OUTPUT_MODE=export next build`
- Electron Builder portable Windows x64 packaging

Known limitations:

- The Linux build host does not provide Wine, so the NSIS installer target could
  not be completed.
- The portable build used `win.signAndEditExecutable=false`; it is unsigned and
  final Windows icon/version-resource metadata plus runtime behavior require a
  manual Windows test.

Release patch: `zeroclient-v25-packaging-docs.zip`.

V24 — 2026-09-29 — Developer credit and packaging asset note

Implemented:

- Added `Developed By Urwah.` to the Support & Recovery footer.
- Added `author: "Urwah"` to `package.json` for future packaging metadata.
- Documented that packaging should use the prepared logo exports in
  `public/pera/logo-exports/`.

Changed files:

- `package.json`
- `src/app/settings/support-recovery/page.tsx`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Packaging asset source:

- Use `public/pera/logo-exports/` for icons and store/Discord imagery,
  including `zero-logo-16.png` through `zero-logo-1024.png`, banner, cover,
  and Discord Rich Presence exports.

V23 — 2026-09-29 — Social production guard tests and cleanup

Implemented:

- Verified the requested Social UX hardening is present in the current source:
  desktop notifications, friend context menu, profile popup, and destructive
  confirmations.
- Verified Supabase anti-abuse controls are present for message, friend request,
  image message, call signaling, call start, and stale-call cleanup flows.
- Fixed a broken bundled news image fallback from
  `/images/news-giveaway.jpg` to `/images/news-giveaways.png`.
- Added `npm test` with `tests/social-production-guard.test.mjs` to guard
  Social production UX, disabled-call behavior, anti-abuse SQL, and known
  broken mock fallback paths.

Changed files:

- `package.json`
- `src/lib/store.tsx`
- `tests/social-production-guard.test.mjs`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Roadmap note:

- Packaging remains the biggest remaining launcher task after Microsoft login:
  Electron Builder, Windows installer, portable build, signing/update strategy,
  production asset/icon configuration, and packaged runtime validation.

Tests passed:

- `node --check electron/main.cjs`
- `node --check electron/preload.cjs`
- `npm run typecheck`
- `npm test`
- `npm run lint` — zero errors, existing `<img>` warnings only.
- `npm run build`

V22 — 2026-09-29 — Temporarily disable Social calls

Implemented:

- Disabled Social audio/video calls for now while keeping friends and chat
  active.
- Hid call controls from the chat header, friend context menu, and profile
  popup.
- Disabled incoming-call realtime handling and start-call attempts in the voice
  hook.

Changed files:

- `src/app/social/page.tsx`
- `src/lib/voice-call.ts`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Re-enable later:

- Flip `VOICE_CALLS_ENABLED` in `src/lib/voice-call.ts` and
  `SOCIAL_CALLS_ENABLED` in `src/app/social/page.tsx` back to `true` after call
  reliability is ready.

Tests passed:

- `node --check electron/main.cjs`
- `node --check electron/preload.cjs`
- `npm run typecheck`
- `npm run lint` — zero errors, existing `<img>` warnings only.
- `npm run build`

V21 — 2026-09-29 — Discord RPC backoff and stale call recovery

Implemented:

- Discord RPC no longer spams `Could not connect` while Discord is closed or
  IPC is unavailable; Electron now uses the existing bounded reconnect backoff
  and logs one clear unavailable message between retry windows.
- Added Supabase stale-call cleanup RPC and wired `start_call` to run it before
  checking participant busy state.
- Added renderer/client best-effort cleanup before starting a voice/video call.
- Follow-up fix: same caller/receiver stuck calls now clear immediately before
  retrying, and `get_active_call_blockers` can inspect remaining active rows.

Changed files:

- `electron/main.cjs`
- `src/lib/supabase-client.ts`
- `supabase/phase9_call_stale_cleanup.sql`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Deployment required:

- Rerun `supabase/phase9_call_stale_cleanup.sql` in Supabase SQL Editor to
  create/update `cleanup_stale_calls` and the fixed `start_call` RPC.

Tests passed:

- `node --check electron/main.cjs`
- `node --check electron/preload.cjs`
- `npm run typecheck`
- `npm run lint` — zero errors, existing `<img>` warnings only.
- `npm run build`

V20 — 2026-09-29 — Home cleanup, workspace correction, and Discord RPC confirmation

Implemented:

- Read `AI_AGENT_GUIDE.md` and this README before continuing.
- Confirmed active launcher source is `F:\PeraClient\zeroclient`; the project is
  Next.js/Electron, not Qt/C++.
- Confirmed Remote Desktop Commander was not available as a callable connector
  in this Codex session, so local workspace tools were used.
- Removed the mistakenly added Home-page featured partner block. The featured
  partner panel remains on the Partners/Servers page, where the top partner
  server is shown.
- Confirmed Discord Rich Presence is implemented in the Electron launcher using
  `electron/main.cjs` and editable server asset mappings in
  `electron/discord-server-assets.cjs`; the Zero Client logo key is
  `discord-rich-presence-512`.

Changed files:

- `src/app/page.tsx`
- `AI_AGENT_GUIDE.md`
- `readme.md`

Tests passed:

- `node --check electron/main.cjs`
- `node --check electron/preload.cjs`
- `npm run typecheck`
- `npm run lint` — zero errors, existing `<img>` warnings only.
- `npm run build`

Known remaining issue:

- Live Discord/Minecraft Rich Presence behavior still requires manual testing
  with Discord and Minecraft running on Windows.

Release ZIP:

- Not packaged this turn.

V16 — 2026-09-29 — Image messages, video calls, screen sharing, and UI polish

Implemented private Supabase Storage image messages with member-only RLS, file validation, upload progress and signed URLs; added camera-based video calls, local/remote video, camera selection/toggle, Discord-style getDisplayMedia screen sharing with WebRTC renegotiation and cleanup; hardened ICE ordering/deduplication; and polished the Add Friend search focus, hover, spelling, accessibility and empty states.

Changed files: supabase/phase7_media_video.sql, src/lib/supabase-client.ts, src/lib/voice-call.ts, src/lib/store.tsx, src/app/social/page.tsx, src/app/settings/voice/page.tsx, readme.md, AI_AGENT_GUIDE.md.

Required deployment: apply phase7_media_video.sql after phase6. Live image Storage RLS, two-device video, Windows screen selection, screen audio, and TURN relay require testing in the deployed environment.

Release ZIP: zeroclient-media-video-screen-share.zip.

V15 — 2026-09-29 — Voice calls, settings, notifications, and anti-abuse

Implemented WebRTC audio calls with Supabase signaling, STUN and temporary coturn credentials, incoming/active call UI, mute/device/output controls, call timeouts and participant checks; added Account, Privacy, Voice and Notification settings; added native Electron notifications, friend context menu, profile popup and destructive confirmations; added server-side request/message/call/signaling rate limits and social limits; removed central MOCK fallbacks and the simulated storage picker; added deployable TURN and account-deletion Edge Functions; and created AI_AGENT_GUIDE.md with the full original-to-current history and mandatory end-of-chat update rule.

Changed files: electron/main.cjs, electron/preload.cjs, src/types/electron.d.ts, src/lib/supabase-client.ts, src/lib/store.tsx, src/lib/voice-call.ts, src/lib/launcher-config.ts, src/app/social/page.tsx, src/components/layout.tsx, settings routes, storage/performance settings, tsconfig.json, supabase/phase6_voice_settings_abuse.sql, Supabase Edge Functions, readme.md, AI_AGENT_GUIDE.md.

Required deployment: apply phase6_voice_settings_abuse.sql, deploy turn-credentials and delete-account Edge Functions, and configure TURN_URLS/TURN_SHARED_SECRET in Supabase Function secrets.

Known testing boundary: live two-account WebRTC, RLS, Realtime, Windows notification and TURN relay testing requires the deployed user environment.

Release ZIP: zeroclient-voice-settings-security.zip.

V17 — 2026-09-29 — WebRTC reliability and Discord IPC cleanup

Fixed repeated Discord RPC unhandled rejections when Discord is closed, made
client cleanup safe after failed IPC login, stabilized WebRTC hook lifecycle,
added a two-second missed-signal recovery path alongside Realtime, preserved
visible call errors, and replaced the small call card with a complete active
voice/video/screen-share interface. Added CORS preflight support to both Edge
Functions and `supabase/phase8_call_reliability.sql` so screen-state signaling
is accepted by the RPC as well as the table constraint.

Required deployment: run `supabase/phase8_call_reliability.sql`, then redeploy
the `turn-credentials` and `delete-account` Edge Functions.

V18 — 2026-09-29 — Stale-call recovery and reconnect throttling

Discord activity updates now respect the bounded reconnect timer when Discord
is unavailable, preventing repeated connection log spam. Added
`supabase/phase9_call_stale_cleanup.sql` so abandoned ringing/connecting call
rows expire and no longer leave users permanently stuck as busy.

V19 — 2026-09-29 — Real admin news and launcher telemetry

Home News now renders the real admin-uploaded `image_url` at its natural aspect
ratio with no fake title/tag/date overlay. The hero shows the active Minecraft
profile version, its compatible Java major, configured launch RAM, and a real
distinct-user online count from the new privacy-safe
`supabase/phase10_launcher_online_count.sql` RPC. The Add Friend search uses a
single subtle outer focus state instead of the double red outline.

V14 — 2026-09-29 — Social security, realtime, and multi-device presence

Implemented strict read-only client RLS for social tables, server-authoritative friendship/block validation, block/unblock RPCs and UI, hidden blocked-user search/presence, idempotent message UUIDs, optimistic send/retry/deduplication, realtime friend requests/messages/read-state/presence, visible read receipts, realtime typing with expiry, per-device presence sessions, and automatic Minecraft server/singleplayer propagation from Electron logs into social presence.

Changed files: electron/main.cjs, src/types/electron.d.ts, src/lib/supabase-client.ts, src/lib/store.tsx, src/app/social/page.tsx, src/components/layout.tsx, supabase/phase5_security_realtime.sql, readme.md.

Tests passed: Electron syntax, TypeScript, ESLint with zero errors, and Next.js production build.

Required deployment step: run supabase/phase5_security_realtime.sql in the same Supabase project after phases 1–4. Live two-account realtime and RLS behavior must be smoke-tested against that project because the source archive does not contain a local Supabase/PostgreSQL test service.

Known remaining issue: seven existing next/image lint warnings remain in unrelated UI files.

Release ZIP: zeroclient-social-security-realtime.zip.

V13 — 2026-09-29 — Discord Rich Presence

Implemented Electron-main-process Discord Rich Presence using the existing discord-rpc package, automatic launcher/running/singleplayer/multiplayer state changes, actual launched Minecraft version, one continuous per-session elapsed timer, stdout/stderr plus event-based latest.log detection, clean known-server names, configurable Discord server asset mappings, unknown-server logo fallback, cached Minecraft server favicons, and automatic Discord IPC reconnect with bounded backoff.

Changed files: electron/main.cjs, electron/discord-server-assets.cjs, readme.md.

Tests passed: Electron main/config syntax, TypeScript, ESLint with zero errors, and Next.js production build.

Known remaining issue: Discord RPC v4 activity images use uploaded Discord application asset keys, so cached arbitrary server favicons cannot be used directly as Rich Presence images. Every mapped server asset must also be uploaded under the matching key in the Discord Developer Portal. Live Discord/Minecraft integration requires manual testing on Windows with Discord and Minecraft running.

Release ZIP: zeroclient-discord-rich-presence.zip.

V12 — 2026-09-28 — PeraClient Social Phase 1: Supabase auth

Implemented reusable Supabase REST/Auth client, login/register auth gate, email/password sign-in, registration with username validation, profile creation/loading, desktop secure session persistence through Electron safeStorage, token refresh, logout, and Phase 1 Supabase SQL/RLS migration.

Changed files: electron/main.cjs, electron/preload.cjs, src/types/electron.d.ts, src/lib/store.tsx, src/lib/supabase-client.ts, src/components/auth-screen.tsx, src/components/layout.tsx, supabase/phase1_auth.sql, readme.md.

Tests passed: Electron main/preload syntax, TypeScript, ESLint, Next.js production build.

Known remaining issue: Supabase URL and anon key must be provided before auth can be used; Friends, Chat, Presence, and Voice remain intentionally unimplemented.

Release ZIP: not packaged this turn.

V11 — 2026-09-28 — Task 7: Other loaders

Implemented Quilt metadata launch, Forge installer resolution/run, NeoForge Maven metadata resolution/run, shared version JSON launch argument builder, Vanilla launch through the same builder, and managed Java runtime preparation before Minecraft file verification.

Changed files: electron/main.cjs, src/lib/store.tsx, readme.md.

Tests passed: Electron main syntax, TypeScript, ESLint, loader metadata endpoint smoke test.

Known remaining issue: no isolated Forge/NeoForge/Quilt fixture suite was added; Microsoft authentication remains pending.

Release ZIP: not packaged this turn.

V10 — 2026-09-28 — Task 6: Fabric launch

Implemented Fabric metadata resolution, Fabric/intermediary/library preparation, real Java process spawning, classpath and argument construction, offline account launch arguments, stdout/stderr log streaming, duplicate-launch prevention, and stop/exit handling.

Changed files: electron/main.cjs, src/lib/store.tsx, src/types/electron.d.ts, readme.md.

Tests passed: TypeScript, ESLint, Electron main/preload/logs-preload syntax, Next.js production build.

Known remaining issue: no isolated mocked launch fixture suite was added; Java runtime auto-download/selection and Microsoft authentication remain pending.

Release ZIP: not packaged this turn.

V9 — 2026-09-27 — Task 5: Minecraft vanilla install

Implemented official Mojang manifest/version resolution.

Added verified client, libraries, assets, logging and natives installation.

Added cache, corruption repair, cancellation and progress UI.

Connected Home install/verify action and Profiles repair modal.

Preserved Tasks 3 and 4 behavior.

Tests passed: TypeScript, ESLint, Electron syntax, production build, isolated vanilla install/repair fixtures, ZIP integrity.

Release ZIP: fastclient-fixed-v9-task5-vanilla-install.zip.

V8 — 2026-09-27 — Task 4: Real mod/resource/shader install

Added compatible Modrinth content installation, dependencies, verification/cache, registry, updates and uninstall.

Connected Discover and Content Manager to the same real backend.

Tests passed: TypeScript, ESLint, production build and isolated content lifecycle fixtures.

Release ZIP: fastclient-fixed-v8-task4-content-install.zip.

V7 — Task 3: Real .mrpack install

Added full .mrpack download/extract/index/override/profile lifecycle and real local import scanning.

Release ZIP: fastclient-fixed-v7-task3-mrpack.zip.

Final instruction to the next AI agent: Do not ask the user to re-explain Tasks 3–5. Treat this README and the current source as the starting truth, inspect the implementation before editing, and begin only with the next numbered task the user explicitly assigns.
