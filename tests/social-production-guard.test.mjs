import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const root = process.cwd();
const read = (file) => readFile(path.join(root, file), "utf8");

test("social production UX guardrails are wired", async () => {
  const [socialPage, layout, store, preload, main, ui] = await Promise.all([
    read("src/app/social/page.tsx"),
    read("src/components/layout.tsx"),
    read("src/lib/store.tsx"),
    read("electron/preload.cjs"),
    read("electron/main.cjs"),
    read("src/components/ui.tsx"),
  ]);

  assert.match(preload, /showDesktopNotification/);
  assert.match(main, /ipcMain\.handle\("desktop:notify"/);
  assert.match(layout, /New ZeroClient message/);
  assert.match(store, /New friend request/);
  assert.match(socialPage, /contextFriend/);
  assert.match(socialPage, /profilePopup/);
  assert.match(socialPage, /ConfirmDialog/);
  assert.match(ui, /requireText/);
});

test("social calls remain disabled while chat stays available", async () => {
  const [socialPage, voiceCall] = await Promise.all([
    read("src/app/social/page.tsx"),
    read("src/lib/voice-call.ts"),
  ]);

  assert.match(socialPage, /const SOCIAL_CALLS_ENABLED = false/);
  assert.match(voiceCall, /const VOICE_CALLS_ENABLED = false/);
  assert.match(socialPage, /openFriendChat/);
  assert.match(socialPage, /sendChatMessage/);
});

test("anti-abuse database controls cover social mutations", async () => {
  const [phase6, phase7, phase8, phase9] = await Promise.all([
    read("supabase/phase6_voice_settings_abuse.sql"),
    read("supabase/phase7_media_video.sql"),
    read("supabase/phase8_call_reliability.sql"),
    read("supabase/phase9_call_stale_cleanup.sql"),
  ]);

  assert.match(phase6, /create table if not exists public\.rate_limit_events/);
  assert.match(phase6, /enforce_rate_limit\('message',\s*20,\s*interval '10 seconds'\)/);
  assert.match(phase6, /enforce_rate_limit\('friend_request',\s*10,\s*interval '1 minute'\)/);
  assert.match(phase7, /enforce_rate_limit\('image_message',\s*8,\s*interval '1 minute'\)/);
  assert.match(phase8, /enforce_rate_limit\('call_signal',\s*180,\s*interval '1 minute'\)/);
  assert.match(phase9, /cleanup_stale_calls/);
});

test("production paths avoid known broken mock fallbacks", async () => {
  const [store, modrinthRoute] = await Promise.all([
    read("src/lib/store.tsx"),
    read("src/app/api/modrinth/search/route.ts"),
  ]);

  assert.doesNotMatch(store, /news-giveaway\.jpg/);
  assert.match(store, /news-giveaways\.png/);
  assert.match(modrinthRoute, /allowFallback/);
  assert.match(modrinthRoute, /requestedVersion/);
});
