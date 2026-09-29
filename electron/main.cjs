const { app, BrowserWindow, dialog, ipcMain, Notification, safeStorage, shell } = require("electron");
const AdmZip = require("adm-zip");
const DiscordRPC = require("discord-rpc");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const dns = require("node:dns/promises");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { DISCORD_SERVER_ASSETS } = require("./discord-server-assets.cjs");
const { startPackagedRendererServer } = require("./renderer-server.cjs");

const rendererUrlArgument = process.argv.find((argument) => argument.startsWith("--renderer-url="));
const rendererUrl = rendererUrlArgument?.slice("--renderer-url=".length)
  || process.env.ELECTRON_START_URL
  || "http://127.0.0.1:3000";
const useRendererServer = Boolean(rendererUrlArgument || process.env.ELECTRON_START_URL || !app.isPackaged);
const discordClientId = process.env.DISCORD_CLIENT_ID || "1545859573607563345";
const zeroClientDiscordLogoKey = "discord-rich-presence-512";
const discordReconnectDelays = [1_000, 2_000, 5_000, 10_000, 30_000];
const serverFaviconCacheTtl = 24 * 60 * 60 * 1_000;
const rendererAssetRoot = path.join(__dirname, "..", app.isPackaged ? "out" : "public");
const appIconPath = path.join(rendererAssetRoot, "pera", "logo-exports", "zero-logo-256.png");

app.commandLine.appendSwitch("no-proxy-server");

let mainWindow;
let installLogWindow;
let packagedRendererServer = null;
let packagedRendererOrigin = null;
let activeLogProfileId = null;
const installControllers = new Map();
const downloadControllers = new Map();
const contentInstallControllers = new Map();
const minecraftInstallControllers = new Map();
const minecraftProcesses = new Map();
const launcherAdminUrl = (process.env.LAUNCHER_ADMIN_URL || process.env.NEXT_PUBLIC_LAUNCHER_ADMIN_URL || "https://launcher-admin-beige.vercel.app").replace(/\/$/, "");
let heartbeatTimer = null;
let discordClient = null;
let discordConnecting = null;
let discordEnabled = false;
let discordReady = false;
let discordActivity = null;
let discordStartTimestamp = Date.now();
let discordReconnectAttempt = 0;
let discordReconnectTimer = null;
let discordNextConnectAt = 0;
let discordLoggedUnavailable = false;
let discordAppQuitting = false;

function normalizeDiscordActivity(payload = {}) {
  const details = String(payload.details || "Browsing Zero Client").slice(0, 128);
  const state = String(payload.state || "Ready to Play").slice(0, 128);
  return {
    details,
    state,
    startTimestamp: payload.startTimestamp || discordStartTimestamp,
    largeImageKey: payload.largeImageKey || zeroClientDiscordLogoKey,
    largeImageText: payload.largeImageText || "Zero Client",
    smallImageKey: payload.smallImageKey || undefined,
    smallImageText: payload.smallImageText || undefined,
    instance: false,
  };
}

function normalizeServerAddress(server) {
  let value = String(server || "").trim().toLowerCase();
  if (!value) return "";
  value = value.replace(/^[a-z]+:\/\//i, "");
  const slash = value.indexOf("/");
  if (slash >= 0) value = value.slice(0, slash);
  const colon = value.lastIndexOf(":");
  if (colon > 0 && value.indexOf(":") === colon) value = value.slice(0, colon);
  value = value.replace(/\.$/, "");
  return value;
}

function discordServerForAddress(server) {
  const normalized = normalizeServerAddress(server);
  if (!normalized) return null;
  for (const entry of DISCORD_SERVER_ASSETS) {
    if (entry.hosts.some((host) => normalized === host || normalized.endsWith(`.${host}`))) {
      return entry;
    }
  }
  return null;
}

function minecraftDiscordActivity({ version, startedAt, mode = "running", server } = {}) {
  const minecraftVersion = String(version || "").trim();
  const state = minecraftVersion ? `On Minecraft ${minecraftVersion}` : "On Minecraft";
  if (mode === "singleplayer") {
    return {
      details: "Playing Singleplayer",
      state,
      startTimestamp: startedAt || Date.now(),
      largeImageKey: zeroClientDiscordLogoKey,
      largeImageText: "Zero Client",
    };
  }
  if (mode === "multiplayer") {
    const normalizedServer = normalizeServerAddress(server);
    const mappedServer = discordServerForAddress(normalizedServer);
    const serverName = mappedServer?.name || normalizedServer || String(server || "Multiplayer").trim() || "Multiplayer";
    const largeImageKey = mappedServer?.asset || zeroClientDiscordLogoKey;
    return {
      details: `Playing ${serverName}`,
      state,
      startTimestamp: startedAt || Date.now(),
      largeImageKey,
      largeImageText: serverName,
      smallImageKey: largeImageKey === zeroClientDiscordLogoKey ? undefined : zeroClientDiscordLogoKey,
      smallImageText: largeImageKey === zeroClientDiscordLogoKey ? undefined : "Zero Client",
    };
  }
  return {
    details: "Playing Minecraft",
    state,
    startTimestamp: startedAt || Date.now(),
    largeImageKey: zeroClientDiscordLogoKey,
    largeImageText: "Zero Client",
  };
}

function parseMinecraftPresenceLine(line) {
  const text = String(line || "");
  const lower = text.toLowerCase();
  const connecting = text.match(/Connecting to\s+([^\s,]+)(?:,\s*(\d+))?/i);
  if (connecting?.[1]) return { mode: "multiplayer", server: connecting[1] };
  const joining = text.match(/Joining (?:server )?([^\s,]+)/i);
  if (joining?.[1] && !lower.includes("singleplayer")) return { mode: "multiplayer", server: joining[1] };
  if (
    lower.includes("starting integrated minecraft server")
    || lower.includes("started integrated server")
    || lower.includes("preparing start region for dimension")
  ) return { mode: "singleplayer" };
  if (
    lower.includes("disconnecting")
    || lower.includes("connecting aborted")
    || lower.includes("lost connection")
    || lower.includes("stopping worker threads")
    || lower.includes("closing channel")
  ) return { mode: "running", server: null };
  return null;
}

function encodeVarInt(value) {
  const bytes = [];
  let remaining = value >>> 0;
  do {
    let byte = remaining & 0x7f;
    remaining >>>= 7;
    if (remaining) byte |= 0x80;
    bytes.push(byte);
  } while (remaining);
  return Buffer.from(bytes);
}

function decodeVarInt(buffer, offset = 0) {
  let value = 0;
  let position = 0;
  for (let index = offset; index < buffer.length && position < 35; index += 1) {
    const byte = buffer[index];
    value |= (byte & 0x7f) << position;
    if ((byte & 0x80) === 0) return { value, size: index - offset + 1 };
    position += 7;
  }
  return null;
}

function minecraftString(value) {
  const content = Buffer.from(String(value), "utf8");
  return Buffer.concat([encodeVarInt(content.length), content]);
}

function parseMinecraftServerEndpoint(server) {
  const raw = String(server || "").trim().replace(/^[a-z]+:\/\//i, "").split("/")[0];
  const ipv6 = raw.match(/^\[([^\]]+)](?::(\d+))?$/);
  if (ipv6) return { host: ipv6[1], port: Number(ipv6[2] || 25565), explicitPort: Boolean(ipv6[2]) };
  const match = raw.match(/^([^:]+)(?::(\d+))?$/);
  if (!match) return null;
  return { host: match[1].toLowerCase().replace(/\.$/, ""), port: Number(match[2] || 25565), explicitPort: Boolean(match[2]) };
}

async function resolveMinecraftServerEndpoint(server) {
  const endpoint = parseMinecraftServerEndpoint(server);
  if (!endpoint || endpoint.explicitPort) return endpoint;
  try {
    const records = await dns.resolveSrv(`_minecraft._tcp.${endpoint.host}`);
    const selected = records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)[0];
    if (selected) return { host: selected.name, port: selected.port, handshakeHost: endpoint.host };
  } catch {
    // Most servers do not use an SRV record.
  }
  return endpoint;
}

async function queryMinecraftServerStatus(server) {
  const endpoint = await resolveMinecraftServerEndpoint(server);
  if (!endpoint) return null;
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: endpoint.host, port: endpoint.port });
    let settled = false;
    let response = Buffer.alloc(0);
    const finish = (result = null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(4_000, () => finish());
    socket.once("error", () => finish());
    socket.on("data", (chunk) => {
      response = Buffer.concat([response, chunk]);
      const packetLength = decodeVarInt(response);
      if (!packetLength || response.length < packetLength.size + packetLength.value) return;
      let offset = packetLength.size;
      const packetId = decodeVarInt(response, offset);
      if (!packetId || packetId.value !== 0) return finish();
      offset += packetId.size;
      const jsonLength = decodeVarInt(response, offset);
      if (!jsonLength) return finish();
      offset += jsonLength.size;
      if (response.length < offset + jsonLength.value) return;
      try {
        finish(JSON.parse(response.subarray(offset, offset + jsonLength.value).toString("utf8")));
      } catch {
        finish();
      }
    });
    socket.once("connect", () => {
      const handshakeHost = endpoint.handshakeHost || endpoint.host;
      const port = Buffer.alloc(2);
      port.writeUInt16BE(endpoint.port);
      const handshakeBody = Buffer.concat([
        encodeVarInt(0),
        encodeVarInt(769),
        minecraftString(handshakeHost),
        port,
        encodeVarInt(1),
      ]);
      socket.write(Buffer.concat([encodeVarInt(handshakeBody.length), handshakeBody, Buffer.from([1, 0])]));
    });
  });
}

async function cacheMinecraftServerFavicon(server) {
  const normalized = normalizeServerAddress(server);
  if (!normalized) return null;
  const cacheDirectory = path.join(app.getPath("userData"), "server-favicons");
  const cachePath = path.join(cacheDirectory, `${crypto.createHash("sha256").update(normalized).digest("hex")}.png`);
  try {
    const stat = await fs.stat(cachePath);
    if (Date.now() - stat.mtimeMs < serverFaviconCacheTtl) return cachePath;
  } catch {
    // Cache miss.
  }
  const status = await queryMinecraftServerStatus(server);
  const match = String(status?.favicon || "").match(/^data:image\/png;base64,([a-z0-9+/=]+)$/i);
  if (!match) return null;
  await fs.mkdir(cacheDirectory, { recursive: true });
  await fs.writeFile(cachePath, Buffer.from(match[1], "base64"));
  return cachePath;
}

function attachLineReader(stream, onLine) {
  let remainder = "";
  stream?.setEncoding("utf8");
  stream?.on("data", (chunk) => {
    const lines = `${remainder}${String(chunk)}`.split(/\r?\n/);
    remainder = lines.pop() || "";
    for (const line of lines) if (line) onLine(line);
  });
  stream?.once("end", () => {
    if (remainder) onLine(remainder);
    remainder = "";
  });
}

function followLatestMinecraftLog(logPath, onLine) {
  const directory = path.dirname(logPath);
  let offset = 0;
  let watcher = null;
  let timer = null;
  let stopped = false;
  let reading = false;
  let remainder = "";
  const readAppended = async () => {
    if (reading || stopped) return;
    reading = true;
    try {
      const stat = await fs.stat(logPath);
      if (stat.size < offset) {
        offset = 0;
        remainder = "";
      }
      if (stat.size === offset) return;
      const handle = await fs.open(logPath, "r");
      try {
        const length = stat.size - offset;
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await handle.read(buffer, 0, length, offset);
        offset += bytesRead;
        const lines = `${remainder}${buffer.subarray(0, bytesRead).toString("utf8")}`.split(/\r?\n/);
        remainder = lines.pop() || "";
        for (const line of lines) if (line) onLine(line);
      } finally {
        await handle.close();
      }
    } catch {
      offset = 0;
    } finally {
      reading = false;
    }
  };
  const scheduleRead = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void readAppended(), 120);
  };
  void fs.mkdir(directory, { recursive: true }).then(async () => {
    try {
      offset = (await fs.stat(logPath)).size;
    } catch {
      offset = 0;
    }
    if (stopped) return;
    watcher = fsSync.watch(directory, (_event, filename) => {
      if (!filename || String(filename).toLowerCase() === path.basename(logPath).toLowerCase()) scheduleRead();
    });
    watcher.on("error", () => watcher?.close());
  });
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    watcher?.close();
  };
}

function clearDiscordReconnectTimer() {
  if (discordReconnectTimer) clearTimeout(discordReconnectTimer);
  discordReconnectTimer = null;
}

function scheduleDiscordReconnect() {
  if (!discordEnabled || discordReconnectTimer || discordAppQuitting) return;
  const delay = discordReconnectDelays[Math.min(discordReconnectAttempt, discordReconnectDelays.length - 1)];
  discordReconnectAttempt += 1;
  discordNextConnectAt = Date.now() + delay;
  discordReconnectTimer = setTimeout(() => {
    discordReconnectTimer = null;
    discordNextConnectAt = 0;
    discordLoggedUnavailable = false;
    void ensureDiscordRpc({ force: true });
  }, delay);
  discordReconnectTimer.unref?.();
}

function destroyDiscordClientSafely(client, wasReady = false) {
  if (!client) return;
  client.removeAllListeners?.();
  // discord-rpc@4 throws inside IPCTransport.close() when login failed before
  // creating a socket. Only destroy clients that reached the ready state, and
  // always consume the returned promise so Discord being closed never creates
  // an unhandled rejection in Electron.
  if (!wasReady) return;
  try {
    const result = client.destroy?.();
    if (result && typeof result.catch === "function") {
      void result.catch((error) => {
        console.warn("[discord-rpc] Cleanup failed:", error?.message || error);
      });
    }
  } catch (error) {
    console.warn("[discord-rpc] Cleanup failed:", error?.message || error);
  }
}

function handleDiscordDisconnect() {
  const client = discordClient;
  const wasReady = discordReady;
  discordReady = false;
  discordClient = null;
  discordConnecting = null;
  destroyDiscordClientSafely(client, wasReady);
  scheduleDiscordReconnect();
}

async function ensureDiscordRpc(options = {}) {
  if (!discordEnabled) return false;
  if (discordReady && discordClient) return true;
  if (discordConnecting) return discordConnecting;
  // Activity updates can arrive while Discord is unavailable. Let the single
  // bounded reconnect timer own the next attempt instead of letting every
  // activity update start another IPC login and flood the terminal.
  if (!options.force && (discordReconnectTimer || (discordNextConnectAt && Date.now() < discordNextConnectAt))) return false;
  DiscordRPC.register(discordClientId);
  const client = new DiscordRPC.Client({ transport: "ipc" });
  discordClient = client;
  client.once("ready", () => {
    if (discordClient !== client) return;
    discordReady = true;
    discordReconnectAttempt = 0;
    discordNextConnectAt = 0;
    discordLoggedUnavailable = false;
    clearDiscordReconnectTimer();
    if (discordActivity) void setDiscordActivity(discordActivity);
  });
  client.once("disconnected", () => {
    if (discordClient === client) handleDiscordDisconnect();
  });
  discordConnecting = client.login({ clientId: discordClientId })
    .then(() => true)
    .catch((error) => {
      if (!discordLoggedUnavailable) {
        console.warn("[discord-rpc] Discord is unavailable; rich presence will retry in the background.");
        discordLoggedUnavailable = true;
      }
      handleDiscordDisconnect();
      return false;
    })
    .finally(() => {
      discordConnecting = null;
    });
  return discordConnecting;
}

async function setDiscordActivity(payload = {}) {
  discordActivity = normalizeDiscordActivity(payload);
  if (!discordEnabled) return false;
  const connected = await ensureDiscordRpc();
  if (!connected || !discordClient || !discordReady) return false;
  try {
    await discordClient.setActivity(discordActivity);
    return true;
  } catch (error) {
    console.warn("[discord-rpc] Could not set activity:", error?.message || error);
    if (discordActivity.largeImageKey !== zeroClientDiscordLogoKey && discordClient && discordReady) {
      const fallbackActivity = {
        ...discordActivity,
        largeImageKey: zeroClientDiscordLogoKey,
        largeImageText: "Zero Client",
        smallImageKey: undefined,
        smallImageText: undefined,
      };
      try {
        await discordClient.setActivity(fallbackActivity);
        discordActivity = fallbackActivity;
        return true;
      } catch (fallbackError) {
        console.warn("[discord-rpc] Could not set fallback activity:", fallbackError?.message || fallbackError);
      }
    }
    handleDiscordDisconnect();
    return false;
  }
}

async function clearDiscordActivity() {
  discordActivity = null;
  if (!discordClient || !discordReady) return true;
  await discordClient.clearActivity().catch(() => {});
  return true;
}

async function setDiscordEnabled(enabled) {
  discordEnabled = Boolean(enabled);
  if (!discordEnabled) {
    clearDiscordReconnectTimer();
    discordReconnectAttempt = 0;
    discordNextConnectAt = 0;
    discordLoggedUnavailable = false;
    await clearDiscordActivity();
    const client = discordClient;
    const wasReady = discordReady;
    discordClient = null;
    discordReady = false;
    destroyDiscordClientSafely(client, wasReady);
    return true;
  }
  return ensureDiscordRpc();
}

async function readJsonStore() {
  const storePath = path.join(app.getPath("userData"), "launcher-state.json");
  try {
    const raw = await fs.readFile(storePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJsonStore(data) {
  const storePath = path.join(app.getPath("userData"), "launcher-state.json");
  await fs.mkdir(path.dirname(storePath), { recursive: true });
  await ensureLauncherFolders(data);
  await fs.writeFile(storePath, JSON.stringify(data, null, 2), "utf8");
  void sendLauncherHeartbeat(data);
  return true;
}

function authSessionPath() {
  return path.join(app.getPath("userData"), "auth-session.dat");
}

async function readAuthSession() {
  try {
    const encrypted = await fs.readFile(authSessionPath());
    const decrypted = safeStorage.decryptString(encrypted);
    return JSON.parse(decrypted);
  } catch {
    return null;
  }
}

async function writeAuthSession(data) {
  await fs.mkdir(path.dirname(authSessionPath()), { recursive: true });
  const encrypted = safeStorage.encryptString(JSON.stringify(data));
  await fs.writeFile(authSessionPath(), encrypted);
  return true;
}

async function clearAuthSession() {
  await fs.rm(authSessionPath(), { force: true }).catch(() => {});
  return true;
}

function launcherHwid() {
  const raw = [
    os.hostname(),
    os.userInfo().username,
    app.getPath("userData"),
    process.platform,
    process.arch,
  ].join("|");
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function activeLauncherUsername(state) {
  const accounts = Array.isArray(state?.accounts) ? state.accounts : [];
  return accounts.find((account) => account?.active)?.username || accounts[0]?.username || "Offline User";
}

async function sendLauncherHeartbeat(state) {
  try {
    await fetch(`${launcherAdminUrl}/api/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "ZeroClientLauncher/1.0",
      },
      body: JSON.stringify({
        hwid: launcherHwid(),
        username: activeLauncherUsername(state),
      }),
    });
  } catch {
    /* dashboard heartbeat is best-effort */
  }
}

function startLauncherHeartbeat() {
  if (heartbeatTimer) return;
  const beat = async () => sendLauncherHeartbeat(await readJsonStore());
  void beat();
  heartbeatTimer = setInterval(() => void beat(), 60_000);
}

async function ensureLauncherFolders(data = {}) {
  const root = app.getPath("userData");
  const dirs = [
    "cache",
    "downloads",
    "instances",
    "profiles",
    "skins",
  ];
  await Promise.all(dirs.map((dir) => fs.mkdir(path.join(root, dir), { recursive: true })));
  await Promise.all((data.profiles || []).map(async (profile) => {
    const safeId = String(profile.id || profile.name || "profile").replace(/[^a-zA-Z0-9._-]/g, "_");
    const base = path.join(root, "profiles", safeId);
    await Promise.all(["mods", "resourcepacks", "shaderpacks", "datapacks", "config", "saves"].map((dir) => fs.mkdir(path.join(base, dir), { recursive: true })));
  }));
}

function safeName(value) {
  return String(value || "profile").replace(/[^a-zA-Z0-9._ -]/g, "_").trim() || "profile";
}

function sectionFromPath(filePath) {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  if (normalized.startsWith("mods/") && normalized.endsWith(".jar")) return "mods";
  if (normalized.startsWith("resourcepacks/")) return "resourcepacks";
  if (normalized.startsWith("shaderpacks/")) return "shaders";
  if (normalized.includes("/datapacks/")) return "datapacks";
  return null;
}

function sendInstallProgress(installId, patch) {
  if (!installId || !mainWindow) return;
  mainWindow.webContents.send("modrinth:installProgress", { installId, ...patch });
}

function sendDownloadProgress(downloadId, patch) {
  if (!downloadId || !mainWindow) return;
  mainWindow.webContents.send("desktop:downloadProgress", { downloadId, ...patch });
}

function sendContentInstallProgress(installId, patch) {
  if (!installId || !mainWindow) return;
  mainWindow.webContents.send("modrinth:contentInstallProgress", { installId, ...patch });
}

function sendMinecraftInstallProgress(installId, patch) {
  if (!installId || !mainWindow) return;
  mainWindow.webContents.send("minecraft:installProgress", { installId, ...patch });
  appendInstallLog(installId, patch);
}

function sendMinecraftLaunchUpdate(launchId, patch) {
  if (!launchId || !mainWindow) return;
  mainWindow.webContents.send("minecraft:launchUpdate", { launchId, ...patch });
}

function createInstallLogWindow(installId, profileName, profileId = null) {
  activeLogProfileId = profileId || activeLogProfileId;
  const zeroLogoPath = path.join(rendererAssetRoot, "pera", "zero-logo.png");
  const zeroLogoUrl = `data:image/png;base64,${fsSync.readFileSync(zeroLogoPath).toString("base64")}`;
  if (installLogWindow && !installLogWindow.isDestroyed()) {
    installLogWindow.focus();
    installLogWindow.webContents.send("installer-log:init", { installId, profileName, profileId });
    return installLogWindow;
  }
  installLogWindow = new BrowserWindow({
    width: 1260,
    height: 720,
    minWidth: 900,
    minHeight: 420,
    backgroundColor: "#090a0f",
    title: "Logs Page",
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "logs-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  installLogWindow.setMenuBarVisibility(false);
  installLogWindow.on("closed", () => { installLogWindow = null; });
  void installLogWindow.loadFile(path.join(__dirname, "logs.html")).then(() => {
    installLogWindow?.webContents.send("installer-log:init", { installId, profileName, profileId });
  });
  return installLogWindow;
  installLogWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Logs Page</title>
    <style>
      * { box-sizing: border-box; }
      html, body { width: 100%; height: 100%; overflow: hidden; }
      body { margin: 0; background: #090a0f; color: #eef2ff; font-family: Inter, Segoe UI, Arial, sans-serif; }
      .shell { display: grid; grid-template-columns: 84px minmax(640px, 818px) 1fr; height: 100vh; background: #090a0f; }
      .rail { display: flex; flex-direction: column; align-items: center; gap: 28px; padding: 54px 0 28px; background: #0d0e14; border-right: 1px solid rgba(255,255,255,.03); }
      .rail .active { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; color: #a9adba; }
      .rail svg, .tool svg, .window-action svg { width: 17px; height: 17px; stroke: currentColor; stroke-width: 2.4; fill: none; stroke-linecap: round; stroke-linejoin: round; }
      .rail .active { background: #f4f7ff; color: #11131a; box-shadow: 0 10px 24px rgba(255,255,255,.08); }
      .rail .spacer { flex: 1; width: 30px; border-bottom: 1px solid rgba(255,255,255,.12); }
      .rail .close { position: relative; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; border: 2px solid #e1424f; color: #e1424f; background: transparent; cursor: pointer; }
      .rail .close svg { width: 14px; height: 14px; }
      .rail .close:hover:after { content: "Close game"; position: absolute; left: 50%; bottom: 34px; transform: translateX(-50%); width: max-content; max-width: 86px; white-space: nowrap; border-radius: 7px; background: #1f2028; color: #fff; padding: 5px 7px; font: 800 10px Inter, sans-serif; box-shadow: 0 10px 20px rgba(0,0,0,.35); pointer-events: none; }
      .workspace { padding: 36px 0 0; }
      .crumbs { position: fixed; top: 14px; left: 20px; z-index: 3; color: #dfe5ff; font-size: 12px; font-weight: 650; -webkit-app-region: drag; }
      .window-actions { position: fixed; top: 8px; right: 10px; z-index: 3; display: flex; gap: 4px; color: #fff; -webkit-app-region: no-drag; }
      .window-action { display: grid; place-items: center; width: 30px; height: 28px; border: 0; background: transparent; color: #fff; border-radius: 6px; cursor: pointer; }
      .window-action:hover { background: rgba(255,255,255,.08); }
      .window-action.close-window:hover { background: rgba(199,24,37,.8); }
      .panel { height: calc(100vh - 36px); margin-right: 0; padding: 16px; border-radius: 8px 8px 0 0; background: #12131b; }
      .toolbar { display: grid; grid-template-columns: 92px 1fr 44px 44px 44px; gap: 8px; margin-bottom: 12px; }
      .select, .search, .tool { height: 44px; border: 0; border-radius: 11px; background: #242531; color: #eef2ff; font: 700 13px Inter, Segoe UI, sans-serif; }
      .select { display: flex; align-items: center; justify-content: center; gap: 6px; }
      .search { padding: 0 16px; color: #dfe5ff; font-weight: 600; outline: 0; }
      .search::placeholder { color: #b8c1df; opacity: 1; }
      .tool { display: grid; place-items: center; color: #ced3e0; cursor: pointer; }
      .tool:disabled { cursor: default; opacity: .6; }
      .tool:not(:disabled):hover, .search:focus { background: #2b2d3a; }
      .console { position: relative; height: calc(100vh - 144px); overflow: hidden; border-radius: 7px; background: #000; box-shadow: inset 0 0 0 1px rgba(255,255,255,.025); }
      #empty { position: absolute; inset: 0; display: grid; place-items: center; color: #d9e5ff; font: 500 14px Consolas, "JetBrains Mono", monospace; letter-spacing: .08em; }
      #log { height: 100%; overflow: auto; padding: 14px 26px 22px 12px; font: 15px/1.45 Consolas, "JetBrains Mono", monospace; scrollbar-color: #272a34 transparent; }
      .live { position: absolute; top: 9px; right: 9px; display: inline-flex; align-items: center; gap: 8px; height: 33px; padding: 0 14px; border-radius: 10px; background: rgba(120,14,20,.85); color: #ff5963; font: 900 15px Inter, sans-serif; }
      .live:before { content: ""; width: 11px; height: 11px; border-radius: 999px; background: #ff4658; box-shadow: 0 0 18px rgba(255,70,88,.65); }
      .line { padding: 9px 0; border-bottom: 1px solid rgba(255,255,255,.08); color: #00bfff; white-space: pre-wrap; overflow-wrap: anywhere; }
      .time { color: #00d5ff; margin-right: 10px; }
      .phase { color: #ff5963; margin-right: 8px; font-weight: 900; }
      .failed { color: #ff5963; }
      .complete { color: #69ffb5; }
      .side-mark { display: grid; place-items: center; opacity: .18; min-width: 260px; }
      .side-mark img { width: min(24vw, 300px); height: auto; filter: grayscale(1) brightness(.9); }
      #bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,.07); }
      #fill { height: 100%; width: 0%; background: linear-gradient(90deg,#ff6a73,#c71825); transition: width .2s ease; }
    </style>
  </head>
  <body>
    <div class="crumbs">Mission Control&nbsp;&nbsp;/&nbsp;&nbsp;${profileName || "ZeroClient"} with Fabric</div>
    <div class="window-actions">
      <button class="window-action" id="minimize" aria-label="Minimize"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
      <button class="window-action" id="maximize" aria-label="Maximize"><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg></button>
      <button class="window-action close-window" id="closeWindow" aria-label="Close logs"><svg viewBox="0 0 24 24"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg></button>
    </div>
    <div class="shell">
      <aside class="rail">
        <div class="active"><svg viewBox="0 0 24 24"><path d="M4 7h8"/><path d="M4 12h12"/><path d="M4 17h8"/></svg></div>
        <div class="spacer"></div>
        <button class="close" id="closeGame" aria-label="Close game"><svg viewBox="0 0 24 24"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg></button>
      </aside>
      <section class="workspace">
        <div class="panel">
          <div class="toolbar">
            <div class="select">Latest</div>
            <input id="search" class="search" placeholder="Search logs..." />
            <button class="tool" disabled aria-label="Upload disabled"><svg viewBox="0 0 24 24"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/></svg></button>
            <button class="tool" id="openLogs" aria-label="Open logs folder"><svg viewBox="0 0 24 24"><path d="M4 7a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg></button>
            <button class="tool" id="settings" aria-label="Settings"><svg viewBox="0 0 24 24"><path d="M12 15.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5Z"/><path d="M19.4 15a1.8 1.8 0 0 0 .36 1.98l.04.04a2.1 2.1 0 1 1-2.97 2.97l-.04-.04A1.8 1.8 0 0 0 14.8 19.6a1.8 1.8 0 0 0-1.08 1.65V21.4a2.1 2.1 0 1 1-4.2 0v-.06A1.8 1.8 0 0 0 8.4 19.7a1.8 1.8 0 0 0-1.98.36l-.04.04a2.1 2.1 0 1 1-2.97-2.97l.04-.04A1.8 1.8 0 0 0 3.8 15.1a1.8 1.8 0 0 0-1.65-1.08H2.1a2.1 2.1 0 1 1 0-4.2h.06A1.8 1.8 0 0 0 3.8 8.7a1.8 1.8 0 0 0-.36-1.98l-.04-.04a2.1 2.1 0 1 1 2.97-2.97l.04.04A1.8 1.8 0 0 0 8.4 4.1a1.8 1.8 0 0 0 1.08-1.65V2.4a2.1 2.1 0 1 1 4.2 0v.06A1.8 1.8 0 0 0 14.8 4.1a1.8 1.8 0 0 0 1.98-.36l.04-.04a2.1 2.1 0 1 1 2.97 2.97l-.04.04A1.8 1.8 0 0 0 19.4 8.7a1.8 1.8 0 0 0 1.65 1.08h.06a2.1 2.1 0 1 1 0 4.2h-.06A1.8 1.8 0 0 0 19.4 15Z"/></svg></button>
          </div>
          <main class="console">
            <div id="empty">Launching...</div>
            <div class="live">Live</div>
            <div id="log"></div>
            <div id="bar"><div id="fill"></div></div>
          </main>
        </div>
      </section>
      <aside class="side-mark"><img src="${zeroLogoUrl}" alt="" /></aside>
    </div>
    <script>
      const { ipcRenderer } = require("electron");
      const log = document.getElementById("log");
      const fill = document.getElementById("fill");
      const empty = document.getElementById("empty");
      const search = document.getElementById("search");
      const lines = [];
      function escapeHtml(value) {
        return String(value).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
      }
      function applySearch() {
        const query = search.value.trim().toLowerCase();
        for (const div of lines) div.style.display = !query || div.dataset.text.includes(query) ? "" : "none";
      }
      function add(update) {
        if (!update) return;
        if (typeof update.progress === "number") fill.style.width = Math.max(0, Math.min(100, update.progress)) + "%";
        const lines = update.logs && update.logs.length ? update.logs : [update.message || update.currentFile].filter(Boolean);
        for (const text of lines) {
          empty.style.display = "none";
          const div = document.createElement("div");
          div.className = "line " + (update.phase === "failed" ? "failed" : update.phase === "complete" ? "complete" : "");
          div.dataset.text = String(text).toLowerCase();
          div.innerHTML = '<span class="time">' + new Date().toLocaleTimeString("en-GB") + '</span>'
            + (update.phase ? '<span class="phase">' + escapeHtml(update.phase) + '</span>' : '')
            + escapeHtml(text);
          log.appendChild(div);
          lines.push(div);
        }
        applySearch();
        log.scrollTop = log.scrollHeight;
      }
      search.addEventListener("input", applySearch);
      document.getElementById("minimize").addEventListener("click", () => ipcRenderer.invoke("logsWindow:minimize"));
      document.getElementById("maximize").addEventListener("click", () => ipcRenderer.invoke("logsWindow:maximize"));
      document.getElementById("closeWindow").addEventListener("click", () => ipcRenderer.invoke("logsWindow:close"));
      document.getElementById("openLogs").addEventListener("click", () => ipcRenderer.invoke("logsWindow:openLogsFolder"));
      document.getElementById("settings").addEventListener("click", () => ipcRenderer.invoke("logsWindow:focusMainSettings"));
      document.getElementById("closeGame").addEventListener("click", () => ipcRenderer.invoke("logsWindow:closeGame"));
      ipcRenderer.on("installer-log:init", (_event, info) => add({ message: "Preparing " + (info.profileName || "Minecraft") }));
      ipcRenderer.on("installer-log:update", (_event, update) => add(update));
      add({ message: "Preparing ${profileName || "Minecraft"}" });
    </script>
  </body>
</html>`)}`
  );
  return installLogWindow;
}

function appendInstallLog(installId, patch) {
  if (!installLogWindow || installLogWindow.isDestroyed()) return;
  installLogWindow.webContents.send("installer-log:update", { installId, ...patch });
}

function verifyBuffer(buffer, file) {
  if (file.size && buffer.byteLength !== file.size) throw new Error(`Size mismatch for ${file.filename || file.path}`);
  const hashes = file.hashes || {};
  for (const algorithm of ["sha1", "sha512"]) {
    if (!hashes[algorithm]) continue;
    const actual = crypto.createHash(algorithm).update(buffer).digest("hex");
    if (actual !== hashes[algorithm]) throw new Error(`${algorithm.toUpperCase()} mismatch for ${file.filename || file.path}`);
  }
}

async function downloadBuffer(url, { signal, onProgress, file = {} } = {}) {
  const response = await fetch(url, { headers: { "User-Agent": "PeraClientLauncher/1.0" }, signal });
  if (!response.ok) throw new Error(`Download failed ${response.status}: ${url}`);
  const total = Number(response.headers.get("content-length") || file.size || 0);
  const chunks = [];
  let received = 0;
  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    verifyBuffer(buffer, file);
    onProgress?.(buffer.byteLength, buffer.byteLength);
    return buffer;
  }
  const reader = response.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    chunks.push(chunk);
    received += chunk.byteLength;
    onProgress?.(received, total);
  }
  const buffer = Buffer.concat(chunks);
  verifyBuffer(buffer, file);
  return buffer;
}

async function downloadToFile({ downloadId, url, destinationPath, expected = {} }) {
  if (!downloadId || !url || !destinationPath) throw new Error("Missing download payload");
  const controller = new AbortController();
  downloadControllers.set(downloadId, controller);
  const signal = controller.signal;
  const target = path.resolve(destinationPath);
  const tempTarget = `${target}.part`;
  try {
    await fs.mkdir(path.dirname(target), { recursive: true });
    sendDownloadProgress(downloadId, { phase: "downloading", message: `Downloading ${path.basename(target)}`, progress: 0 });
    const buffer = await downloadBuffer(url, {
      signal,
      file: expected,
      onProgress: (done, total) => sendDownloadProgress(downloadId, {
        phase: "downloading",
        receivedBytes: done,
        totalBytes: total || undefined,
        progress: total ? Math.floor((done / total) * 100) : 0,
      }),
    });
    await fs.writeFile(tempTarget, buffer);
    await fs.rename(tempTarget, target);
    sendDownloadProgress(downloadId, { phase: "complete", message: "Download complete", progress: 100, path: target });
    return { path: target, size: buffer.byteLength };
  } catch (error) {
    try { await fs.rm(tempTarget, { force: true }); } catch {}
    const cancelled = signal.aborted || error?.name === "AbortError";
    sendDownloadProgress(downloadId, {
      phase: cancelled ? "cancelled" : "failed",
      message: cancelled ? "Download cancelled" : "Download failed",
      error: error?.message || "Unknown error",
    });
    throw error;
  } finally {
    downloadControllers.delete(downloadId);
  }
}

async function writeFileInside(root, relativePath, data) {
  const target = path.resolve(root, relativePath);
  const resolvedRoot = path.resolve(root);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) throw new Error(`Unsafe path in modpack: ${relativePath}`);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);
}

function iconCacheRoot() {
  return path.join(app.getPath("userData"), "icon-cache");
}

function safeCacheKey(value) {
  return String(value || "icon").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160);
}

function imageMime(buffer, hint = "") {
  if (buffer?.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer?.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (buffer?.subarray(0, 4).toString("ascii") === "RIFF" && buffer?.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buffer?.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "image/gif";
  if (/jpe?g/i.test(hint)) return "image/jpeg";
  if (/webp/i.test(hint)) return "image/webp";
  if (/gif/i.test(hint)) return "image/gif";
  return "image/png";
}

function extensionForMime(mime) {
  return mime === "image/jpeg" ? ".jpg" : mime === "image/webp" ? ".webp" : mime === "image/gif" ? ".gif" : ".png";
}

async function pathExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function cacheIconBuffer(buffer, namespace, key, hint = "") {
  if (!buffer?.length) return null;
  const mime = imageMime(buffer, hint);
  const directory = path.join(iconCacheRoot(), namespace);
  const target = path.join(directory, `${safeCacheKey(key)}${extensionForMime(mime)}`);
  await fs.mkdir(directory, { recursive: true });
  if (!(await pathExists(target))) await fs.writeFile(target, buffer);
  return target;
}

async function cachedIconData(cachedPath) {
  if (!cachedPath) return null;
  const cacheRoot = path.resolve(iconCacheRoot());
  const target = path.resolve(cachedPath);
  if (target !== cacheRoot && !target.startsWith(`${cacheRoot}${path.sep}`)) return null;
  try {
    const buffer = await fs.readFile(target);
    return `data:${imageMime(buffer, target)};base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

async function cacheRemoteIcon(remoteUrl, cacheKey, forceRefresh = false) {
  if (!/^https:\/\//i.test(remoteUrl || "")) return null;
  const key = safeCacheKey(cacheKey || crypto.createHash("sha1").update(remoteUrl).digest("hex"));
  const directory = path.join(iconCacheRoot(), "modrinth");
  await fs.mkdir(directory, { recursive: true });
  if (!forceRefresh) {
    const existing = (await fs.readdir(directory)).find((name) => name.startsWith(`${key}.`));
    if (existing) return path.join(directory, existing);
  }
  const response = await fetch(remoteUrl, { headers: { "User-Agent": "PeraClientLauncher/1.0" } });
  if (!response.ok) throw new Error(`Icon download failed ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") || remoteUrl;
  if (!contentType.startsWith("image/") && !/\.(png|jpe?g|webp|gif)(?:\?|$)/i.test(remoteUrl)) throw new Error("Remote icon is not an image");
  return cacheIconBuffer(buffer, "modrinth", key, contentType);
}

async function resolveContentIcon(_event, payload = {}) {
  let project = null;
  let remoteIconUrl = payload.remoteIconUrl || payload.iconUrl || null;
  let cachedIconPath = payload.cachedIconPath || payload.localIconPath || null;
  let src = await cachedIconData(cachedIconPath);
  if (src) return { src, cachedIconPath, remoteIconUrl, modrinthProjectId: payload.modrinthProjectId || null };

  if (!remoteIconUrl && payload.modrinthProjectId) {
    try {
      const response = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(payload.modrinthProjectId)}`, { headers: { "User-Agent": "PeraClientLauncher/1.0" } });
      if (response.ok) {
        project = await response.json();
        remoteIconUrl = project.icon_url || project.raw_icon_url || null;
      }
    } catch {
      project = null;
    }
  }

  if (remoteIconUrl) {
    try {
      cachedIconPath = await cacheRemoteIcon(remoteIconUrl, payload.modrinthProjectId || payload.cacheKey, payload.forceRefresh);
      src = await cachedIconData(cachedIconPath);
    } catch {
      if (!payload.forceRefresh) {
        try {
          cachedIconPath = await cacheRemoteIcon(remoteIconUrl, payload.modrinthProjectId || payload.cacheKey, true);
          src = await cachedIconData(cachedIconPath);
        } catch {
          src = null;
        }
      }
    }
  }

  return {
    src,
    cachedIconPath,
    remoteIconUrl,
    modrinthProjectId: project?.id || payload.modrinthProjectId || null,
    downloads: typeof project?.downloads === "number" ? project.downloads : undefined,
    slug: project?.slug,
    description: project?.description,
    tags: project?.categories,
  };
}

function cleanContentName(filename) {
  return path.basename(filename).replace(/\.(jar|zip|mrpack|mcpack|json)$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

function authorName(author) {
  if (typeof author === "string") return author;
  return author?.name || author?.username || null;
}

async function archiveMetadata(filePath, section) {
  const result = {};
  try {
    const zip = new AdmZip(filePath);
    const entries = zip.getEntries();
    const byLowerName = new Map(entries.map((entry) => [entry.entryName.replace(/\\/g, "/").toLowerCase(), entry]));
    let iconEntry = null;
    if (section === "mods") {
      const fabric = byLowerName.get("fabric.mod.json");
      const quilt = byLowerName.get("quilt.mod.json");
      if (fabric) {
        const metadata = JSON.parse(fabric.getData().toString("utf8"));
        result.name = metadata.name;
        result.author = Array.isArray(metadata.authors) ? metadata.authors.map(authorName).filter(Boolean).join(", ") : authorName(metadata.authors);
        result.description = metadata.description;
        result.slug = metadata.id;
        const icon = typeof metadata.icon === "string" ? metadata.icon : metadata.icon && Object.values(metadata.icon).at(-1);
        if (icon) iconEntry = byLowerName.get(String(icon).toLowerCase());
      } else if (quilt) {
        const metadata = JSON.parse(quilt.getData().toString("utf8"));
        const loader = metadata.quilt_loader || {};
        const details = loader.metadata || {};
        result.name = details.name || loader.id;
        result.author = Array.isArray(details.contributors) ? details.contributors.map(authorName).filter(Boolean).join(", ") : null;
        result.description = details.description;
        result.slug = loader.id;
        const icon = typeof details.icon === "string" ? details.icon : details.icon && Object.values(details.icon).at(-1);
        if (icon) iconEntry = byLowerName.get(String(icon).toLowerCase());
      } else {
        const forge = entries.find((entry) => /meta-inf\/(?:neoforge|mods)\.toml$/i.test(entry.entryName));
        if (forge) {
          const toml = forge.getData().toString("utf8");
          result.name = toml.match(/displayName\s*=\s*["']([^"']+)/i)?.[1];
          result.author = toml.match(/authors\s*=\s*["']([^"']+)/i)?.[1];
          result.description = toml.match(/description\s*=\s*(?:'''|""")?([\s\S]*?)(?:'''|"""|\n\w+\s*=)/i)?.[1]?.trim();
          result.slug = toml.match(/modId\s*=\s*["']([^"']+)/i)?.[1];
          const logo = toml.match(/logoFile\s*=\s*["']([^"']+)/i)?.[1];
          if (logo) iconEntry = byLowerName.get(logo.toLowerCase());
        }
      }
    }
    if (!iconEntry) {
      const candidates = section === "shaders"
        ? ["pack.png", "icon.png", "preview.png", "thumbnail.png", "logo.png", "pack.jpg", "preview.jpg", "preview.webp"]
        : ["pack.png", "icon.png", "logo.png", "pack.jpg", "pack.webp"];
      iconEntry = entries.find((entry) => {
        const normalized = entry.entryName.replace(/\\/g, "/").toLowerCase();
        return !entry.isDirectory && normalized.split("/").length <= 3 && candidates.includes(path.posix.basename(normalized));
      });
    }
    if (iconEntry) {
      const stat = await fs.stat(filePath);
      const key = crypto.createHash("sha1").update(`${filePath}:${stat.size}:${stat.mtimeMs}:${iconEntry.entryName}`).digest("hex");
      result.cachedIconPath = await cacheIconBuffer(iconEntry.getData(), "local", key, iconEntry.entryName);
    }
  } catch {
    // Non-zip or malformed archives keep their type-specific fallback.
  }
  return result;
}

async function directoryIcon(directory, section) {
  const candidates = section === "shaders"
    ? ["pack.png", "icon.png", "preview.png", "thumbnail.png", "logo.png", "pack.jpg", "preview.jpg", "preview.webp"]
    : ["pack.png", "icon.png", "logo.png", "pack.jpg", "pack.webp"];
  for (const candidate of candidates) {
    const source = path.join(directory, candidate);
    if (!(await pathExists(source))) continue;
    try {
      const stat = await fs.stat(source);
      const buffer = await fs.readFile(source);
      const key = crypto.createHash("sha1").update(`${source}:${stat.size}:${stat.mtimeMs}`).digest("hex");
      return await cacheIconBuffer(buffer, "local", key, source);
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

async function contentItemFromDisk(section, fullPath, projectTitle) {
  const stat = await fs.stat(fullPath);
  const metadata = stat.isDirectory()
    ? { cachedIconPath: await directoryIcon(fullPath, section) }
    : await archiveMetadata(fullPath, section);
  const fallbackName = cleanContentName(fullPath);
  const name = metadata.name || fallbackName;
  return {
    id: `${section}:${crypto.createHash("sha1").update(path.resolve(fullPath)).digest("hex")}`,
    name,
    author: metadata.author || "Local",
    description: metadata.description || `Installed in ${projectTitle}/${path.relative(path.dirname(fullPath), fullPath)}`,
    tags: [section === "resourcepacks" ? "resource pack" : section === "datapacks" ? "data pack" : section.slice(0, -1), stat.isDirectory() ? "folder" : path.extname(fullPath).slice(1) || "file"],
    iconText: name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    iconBg: "#c71825",
    installed: true,
    iconUrl: null,
    cachedIconPath: metadata.cachedIconPath || null,
    localIconPath: metadata.cachedIconPath || null,
    remoteIconUrl: null,
    modrinthProjectId: null,
    sourcePath: fullPath,
    contentType: section,
    fallbackType: section,
    slug: metadata.slug || `${section}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  };
}

async function listContentDirectory(root, section, projectTitle, extensions) {
  let entries = [];
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const items = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(root, entry.name);
    if (!entry.isDirectory() && extensions.length > 0 && !extensions.some((extension) => entry.name.toLowerCase().endsWith(extension))) continue;
    try {
      items.push(await contentItemFromDisk(section, fullPath, projectTitle));
    } catch {
      // A single unreadable file must not stop the profile scan.
    }
  }
  return items;
}

async function sha1File(filePath) {
  const buffer = await fs.readFile(filePath);
  return crypto.createHash("sha1").update(buffer).digest("hex");
}

async function enrichWithModrinth(content) {
  const candidates = Object.values(content).flat().filter((item) => item?.sourcePath && /\.(jar|zip|mrpack|mcpack)$/i.test(item.sourcePath));
  if (candidates.length === 0) return;
  const hashToItem = new Map();
  for (const item of candidates) {
    try {
      const hash = await sha1File(item.sourcePath);
      hashToItem.set(hash, item);
    } catch {
      // Local metadata remains usable without a hash.
    }
  }
  if (hashToItem.size === 0) return;
  try {
    const versionsResponse = await fetch("https://api.modrinth.com/v2/version_files", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "PeraClientLauncher/1.0" },
      body: JSON.stringify({ hashes: [...hashToItem.keys()], algorithm: "sha1" }),
    });
    if (!versionsResponse.ok) return;
    const versionsByHash = await versionsResponse.json();
    const projectIds = [...new Set(Object.values(versionsByHash).map((version) => version?.project_id).filter(Boolean))];
    const projects = new Map();
    for (let index = 0; index < projectIds.length; index += 50) {
      const ids = projectIds.slice(index, index + 50);
      const response = await fetch(`https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`, { headers: { "User-Agent": "PeraClientLauncher/1.0" } });
      if (!response.ok) continue;
      for (const project of await response.json()) projects.set(project.id, project);
    }
    for (const [hash, item] of hashToItem) {
      const version = versionsByHash[hash];
      const project = version && projects.get(version.project_id);
      if (!project) continue;
      item.modrinthProjectId = project.id;
      item.remoteIconUrl = project.icon_url || project.raw_icon_url || null;
      item.iconUrl = item.remoteIconUrl;
      item.downloads = project.downloads;
      item.description = project.description || item.description;
      item.tags = project.categories?.slice(0, 4) || item.tags;
      item.slug = project.slug || item.slug;
      if (item.author === "Local") item.author = "Modrinth";
    }
  } catch {
    // Offline scans still return local metadata and cached artwork.
  }
}

function contentRegistryPath(profileRoot) {
  return path.join(profileRoot, ".peraclient", "content-registry.json");
}

async function readContentRegistry(profileRoot) {
  const registry = await readJsonFile(contentRegistryPath(profileRoot));
  return registry?.schemaVersion === 1 && registry.items && typeof registry.items === "object"
    ? registry
    : { schemaVersion: 1, items: {} };
}

async function writeContentRegistry(profileRoot, registry) {
  const target = contentRegistryPath(profileRoot);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(registry, null, 2));
  await fs.rename(temporary, target);
}

function contentDirectoryName(section) {
  if (section === "mods") return "mods";
  if (section === "resourcepacks") return "resourcepacks";
  if (section === "shaders") return "shaderpacks";
  throw new Error(`Unsupported content section: ${section}`);
}

async function applyContentRegistry(profileRoot, content) {
  const registry = await readContentRegistry(profileRoot);
  const byPath = new Map(Object.values(registry.items).map((item) => [path.resolve(profileRoot, item.relativePath), item]));
  for (const section of ["mods", "resourcepacks", "shaders"]) {
    for (const item of content[section]) {
      const metadata = item.sourcePath ? byPath.get(path.resolve(item.sourcePath)) : null;
      if (!metadata) continue;
      item.modrinthProjectId = metadata.projectId;
      item.remoteIconUrl = metadata.iconUrl || item.remoteIconUrl;
      item.iconUrl = metadata.iconUrl || item.iconUrl;
      item.downloads = metadata.downloads;
      item.description = metadata.description || item.description;
      item.tags = metadata.categories?.length ? metadata.categories : item.tags;
      item.slug = metadata.slug || item.slug;
      item.versionId = metadata.versionId;
      item.versionNumber = metadata.versionNumber;
      item.fileName = metadata.fileName;
      item.autoInstalled = Boolean(metadata.autoInstalled);
      item.requiredBy = metadata.requiredBy || [];
    }
  }
}

async function scanProfileContent(profileRoot, projectTitle, modpackItem) {
  const content = {
    mods: await listContentDirectory(path.join(profileRoot, "mods"), "mods", projectTitle, [".jar"]),
    modpacks: modpackItem ? [modpackItem] : [],
    resourcepacks: await listContentDirectory(path.join(profileRoot, "resourcepacks"), "resourcepacks", projectTitle, [".zip", ".mcpack"]),
    shaders: await listContentDirectory(path.join(profileRoot, "shaderpacks"), "shaders", projectTitle, [".zip"]),
    datapacks: await listContentDirectory(path.join(profileRoot, "datapacks"), "datapacks", projectTitle, [".zip", ".json"]),
  };
  let worlds = [];
  try {
    worlds = await fs.readdir(path.join(profileRoot, "saves"), { withFileTypes: true });
  } catch {
    worlds = [];
  }
  for (const world of worlds.filter((entry) => entry.isDirectory())) {
    content.datapacks.push(...await listContentDirectory(path.join(profileRoot, "saves", world.name, "datapacks"), "datapacks", projectTitle, [".zip", ".json"]));
  }
  await enrichWithModrinth(content);
  await applyContentRegistry(profileRoot, content);
  return content;
}

function profileRootFor(profileId) {
  const safeId = String(profileId || "profile").replace(/[^a-zA-Z0-9._-]/g, "_");
  return path.join(app.getPath("userData"), "profiles", safeId);
}

async function hasMinecraftContent(root) {
  for (const directory of ["mods", "resourcepacks", "shaderpacks", "datapacks", "saves"]) {
    try {
      if ((await fs.stat(path.join(root, directory))).isDirectory()) return true;
    } catch {
      // Continue checking known content directories.
    }
  }
  return false;
}

async function resolveContentRoot(candidate) {
  if (await hasMinecraftContent(candidate)) return candidate;
  const dotMinecraft = path.join(candidate, ".minecraft");
  if (await hasMinecraftContent(dotMinecraft)) return dotMinecraft;
  return null;
}

async function discoverProfileRoots(selectedRoot) {
  const directRoot = await resolveContentRoot(selectedRoot);
  if (directRoot) return [directRoot];
  const roots = [];
  const containers = [selectedRoot, path.join(selectedRoot, "instances"), path.join(selectedRoot, "profiles")];
  for (const container of containers) {
    let entries = [];
    try {
      entries = await fs.readdir(container, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries.filter((candidate) => candidate.isDirectory())) {
      const candidate = path.join(container, entry.name);
      const contentRoot = await resolveContentRoot(candidate);
      if (contentRoot) roots.push(contentRoot);
    }
  }
  return [...new Set(roots.map((root) => path.resolve(root)))].slice(0, 100);
}

async function readJsonFile(target) {
  try {
    return JSON.parse(await fs.readFile(target, "utf8"));
  } catch {
    return null;
  }
}

function normalizeLoader(value) {
  const loader = String(value || "").toLowerCase();
  if (loader.includes("neoforge")) return "NeoForge";
  if (loader.includes("forge")) return "Forge";
  if (loader.includes("quilt")) return "Quilt";
  if (loader.includes("fabric")) return "Fabric";
  return "Vanilla";
}

function javaForMinecraft(version) {
  const parts = String(version || "").match(/^1\.(\d+)(?:\.(\d+))?/);
  const minor = Number(parts?.[1] || 21);
  const patch = Number(parts?.[2] || 0);
  if (minor > 20 || (minor === 20 && patch >= 5)) return "Java 21+";
  if (minor >= 18) return "Java 17+";
  return "Java 8+";
}

async function detectProfileMetadata(contentRoot, fallbackName) {
  const instanceRoot = path.basename(contentRoot) === ".minecraft" ? path.dirname(contentRoot) : contentRoot;
  let name = fallbackName || path.basename(instanceRoot);
  let version = null;
  let loader = null;
  try {
    const cfg = await fs.readFile(path.join(instanceRoot, "instance.cfg"), "utf8");
    name = cfg.match(/^name=(.+)$/mi)?.[1]?.trim() || name;
  } catch {}

  const modrinthIndex = await readJsonFile(path.join(instanceRoot, "modrinth.index.json"))
    || await readJsonFile(path.join(contentRoot, "modrinth.index.json"));
  if (modrinthIndex) {
    name = modrinthIndex.name || name;
    version = modrinthIndex.dependencies?.minecraft || version;
    loader = Object.keys(modrinthIndex.dependencies || {}).find((dependency) => dependency !== "minecraft") || loader;
  }
  const curse = await readJsonFile(path.join(instanceRoot, "minecraftinstance.json"))
    || await readJsonFile(path.join(instanceRoot, "manifest.json"))
    || await readJsonFile(path.join(contentRoot, "manifest.json"));
  if (curse) {
    name = curse.name || curse.baseModLoader?.name || name;
    version = curse.gameVersion || curse.minecraft?.version || version;
    loader = curse.baseModLoader?.name || curse.minecraft?.modLoaders?.[0]?.id || loader;
  }
  const prism = await readJsonFile(path.join(instanceRoot, "mmc-pack.json"));
  if (prism?.components) {
    version = prism.components.find((component) => component.uid === "net.minecraft")?.version || version;
    loader = prism.components.find((component) => /(?:fabric-loader|quilt-loader|neoforge|forge)$/i.test(component.uid || ""))?.uid || loader;
  }
  const generic = await readJsonFile(path.join(instanceRoot, "profile.json"))
    || await readJsonFile(path.join(contentRoot, "profile.json"));
  if (generic) {
    name = generic.name || name;
    version = generic.gameVersion || generic.minecraftVersion || generic.version || version;
    loader = generic.loader || generic.modLoader || loader;
  }

  version ||= "Unknown";
  const normalizedLoader = normalizeLoader(loader);
  return {
    name,
    version,
    loader: normalizedLoader,
    java: javaForMinecraft(version),
    memory: "4.0GB",
    performancePack: normalizedLoader !== "Vanilla",
    lastPlayed: "Never",
  };
}

async function localModpackItem(root, payload, index) {
  const name = index === 0 && payload.projectTitle ? payload.projectTitle : path.basename(root);
  const localPackIcon = await directoryIcon(root, "modpacks");
  return {
    id: `modpack:${payload.profileId || crypto.createHash("sha1").update(root).digest("hex")}`,
    name,
    author: "Local",
    description: `Scanned from ${root}`,
    tags: ["local", "imported"],
    iconText: String(name).slice(0, 2).toUpperCase(),
    iconBg: "#c71825",
    installed: true,
    iconUrl: null,
    cachedIconPath: localPackIcon,
    localIconPath: localPackIcon,
    remoteIconUrl: null,
    modrinthProjectId: null,
    sourcePath: root,
    contentType: "modpacks",
    fallbackType: "modpacks",
  };
}

async function scanProfileById(_event, payload = {}) {
  const profileRoot = payload.path ? path.resolve(payload.path) : profileRootFor(payload.profileId);
  const discoveredRoots = payload.path ? await discoverProfileRoots(profileRoot) : [profileRoot];
  const roots = discoveredRoots.length > 0 ? discoveredRoots : [profileRoot];
  const content = { mods: [], modpacks: [], resourcepacks: [], shaders: [], datapacks: [] };
  const imports = [];
  for (const [index, root] of roots.entries()) {
    const profile = await detectProfileMetadata(root, index === 0 ? payload.projectTitle : undefined);
    const modpackItem = index === 0 && payload.modpackItem ? payload.modpackItem : await localModpackItem(root, { ...payload, projectTitle: profile.name }, index);
    const scanned = await scanProfileContent(root, profile.name, modpackItem);
    imports.push({ path: root, profile, content: scanned });
    for (const section of Object.keys(content)) content[section].push(...scanned[section]);
  }
  return { path: profileRoot, scannedRoots: roots, profile: imports[0]?.profile, imports, content };
}

async function indexedFileBuffer(file, signal, onProgress) {
  const hash = file.hashes?.sha1 || file.hashes?.sha512 || crypto.createHash("sha1").update(file.downloads?.[0] || file.path).digest("hex");
  const cacheDirectory = path.join(app.getPath("userData"), "cache", "modrinth-files");
  const cachePath = path.join(cacheDirectory, safeCacheKey(hash));
  try {
    const cached = await fs.readFile(cachePath);
    verifyBuffer(cached, file);
    onProgress?.(cached.byteLength, cached.byteLength, true);
    return cached;
  } catch {
    await fs.rm(cachePath, { force: true });
  }
  const buffer = await downloadBuffer(file.downloads[0], { signal, file, onProgress: (done, total) => onProgress?.(done, total, false) });
  await fs.mkdir(cacheDirectory, { recursive: true });
  await fs.writeFile(`${cachePath}.part`, buffer);
  await fs.rename(`${cachePath}.part`, cachePath);
  return buffer;
}

async function preserveUserProfileData(existingRoot, stagingRoot) {
  if (!(await pathExists(existingRoot))) return;
  for (const directory of ["saves", "screenshots"]) {
    const source = path.join(existingRoot, directory);
    if (await pathExists(source)) await fs.cp(source, path.join(stagingRoot, directory), { recursive: true, force: true });
  }
  for (const filename of ["options.txt", "optionsof.txt", "servers.dat", "servers.dat_old", "usercache.json"]) {
    const source = path.join(existingRoot, filename);
    if (await pathExists(source)) await fs.copyFile(source, path.join(stagingRoot, filename));
  }
}

async function installModpack(_event, payload) {
  const { project, version, installId, existingProfileId } = payload || {};
  if (!project?.title || !project?.project_id || !version?.id) throw new Error("Missing modpack install payload");
  const mrpackFiles = version.files?.filter((file) => file.filename?.toLowerCase().endsWith(".mrpack")) ?? [];
  const mrpackFile = mrpackFiles.find((file) => file.primary) ?? mrpackFiles[0];
  if (!mrpackFile?.url) throw new Error("No downloadable .mrpack file found for this version");

  const controller = new AbortController();
  if (installId) installControllers.set(installId, controller);
  const signal = controller.signal;
  const profileId = existingProfileId || `mp-${project.project_id}`;
  const profileRoot = profileRootFor(profileId);
  const profilesRoot = path.dirname(profileRoot);
  const stagingRoot = path.join(profilesRoot, `.${safeCacheKey(profileId)}.${safeCacheKey(installId || "install")}.staging`);
  const backupRoot = path.join(profilesRoot, `.${safeCacheKey(profileId)}.${safeCacheKey(installId || "install")}.backup`);
  const wasUpdate = await pathExists(profileRoot);
  let committed = false;
  let backupCreated = false;

  try {
    await fs.mkdir(profilesRoot, { recursive: true });
    await fs.rm(stagingRoot, { recursive: true, force: true });
    await fs.rm(backupRoot, { recursive: true, force: true });
    await fs.mkdir(stagingRoot, { recursive: true });

    sendInstallProgress(installId, { phase: "download-archive", message: `Downloading ${mrpackFile.filename}`, progress: 2, logs: [`Downloading ${mrpackFile.filename}`] });
    const archiveBuffer = await downloadBuffer(mrpackFile.url, {
      signal,
      file: mrpackFile,
      onProgress: (done, total) => sendInstallProgress(installId, { phase: "download-archive", currentFile: mrpackFile.filename, fileProgress: total ? done / total : 0, progress: total ? Math.min(12, 2 + (done / total) * 10) : 5 }),
    });
    const downloadsRoot = path.join(app.getPath("userData"), "downloads");
    await fs.mkdir(downloadsRoot, { recursive: true });
    await fs.writeFile(path.join(downloadsRoot, `${safeCacheKey(project.project_id)}-${safeCacheKey(version.id)}.mrpack`), archiveBuffer);

    sendInstallProgress(installId, { phase: "extract", message: "Reading modpack index", progress: 14, logs: ["Reading modrinth.index.json"] });
    const zip = new AdmZip(archiveBuffer);
    const indexEntry = zip.getEntry("modrinth.index.json");
    if (!indexEntry) throw new Error("This .mrpack is missing modrinth.index.json");
    const index = JSON.parse(indexEntry.getData().toString("utf8"));
    if (index.game && index.game !== "minecraft") throw new Error(`Unsupported game: ${index.game}`);
    const gameVersion = index.dependencies?.minecraft ?? version.game_versions?.[0] ?? "Unknown";
    const loaderDependency = Object.keys(index.dependencies || {}).find((key) => key !== "minecraft") || version.loaders?.[0] || "vanilla";
    const loader = normalizeLoader(loaderDependency);
    await Promise.all(["mods", "resourcepacks", "shaderpacks", "datapacks", "config", "saves", "screenshots"].map((directory) => fs.mkdir(path.join(stagingRoot, directory), { recursive: true })));

    const modpackItem = {
      id: `modpack:${project.project_id}:${version.id}`,
      name: project.title,
      author: project.author || "Modrinth",
      description: version.name || project.description || "Installed Modrinth modpack",
      tags: ["modpack", version.version_type || "release"],
      iconText: project.title.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
      iconBg: "#c71825",
      downloads: project.downloads,
      installed: true,
      iconUrl: project.icon_url || null,
      remoteIconUrl: project.icon_url || project.raw_icon_url || null,
      cachedIconPath: null,
      localIconPath: null,
      modrinthProjectId: project.project_id,
      contentType: "modpacks",
      fallbackType: "modpacks",
      slug: project.slug,
    };

    const files = (index.files || []).filter((file) => file.path && file.downloads?.[0] && file.env?.client !== "unsupported");
    let completed = 0;
    for (const file of files) {
      if (signal.aborted) throw new Error("Install cancelled");
      sendInstallProgress(installId, { phase: "download-files", currentFile: file.path, message: `Downloading ${file.path}`, logs: [`Downloading ${file.path}`] });
      const fileBuffer = await indexedFileBuffer(file, signal, (done, total, cached) => {
        const perFile = total ? done / total : 0;
        const overall = 15 + ((completed + perFile) / Math.max(files.length, 1)) * 68;
        sendInstallProgress(installId, { phase: "download-files", currentFile: file.path, fileProgress: perFile, completedFiles: completed, totalFiles: files.length, progress: overall, message: cached ? `Using cached ${file.path}` : `Downloading ${file.path}` });
      });
      await writeFileInside(stagingRoot, file.path, fileBuffer);
      completed += 1;
      sendInstallProgress(installId, { phase: "download-files", completedFiles: completed, totalFiles: files.length, logs: [`Verified ${file.path}`] });
    }

    sendInstallProgress(installId, { phase: "overrides", message: "Copying overrides", progress: 85, logs: ["Copying overrides and client-overrides"] });
    for (const entry of zip.getEntries()) {
      if (signal.aborted) throw new Error("Install cancelled");
      if (entry.isDirectory) continue;
      const normalized = entry.entryName.replace(/\\/g, "/");
      const prefix = normalized.startsWith("overrides/") ? "overrides/" : normalized.startsWith("client-overrides/") ? "client-overrides/" : null;
      if (!prefix) continue;
      const relativePath = normalized.slice(prefix.length);
      if (relativePath) await writeFileInside(stagingRoot, relativePath, entry.getData());
    }

    if (wasUpdate) {
      sendInstallProgress(installId, { phase: "preserve", message: "Preserving saves and player settings", progress: 90, logs: ["Preserving saves, screenshots and player settings"] });
      await preserveUserProfileData(profileRoot, stagingRoot);
    }

    const metadataDirectory = path.join(stagingRoot, ".peraclient");
    await fs.mkdir(metadataDirectory, { recursive: true });
    await fs.writeFile(path.join(metadataDirectory, "modpack.json"), JSON.stringify({
      schemaVersion: 1,
      project: { id: project.project_id, slug: project.slug, title: project.title, iconUrl: project.icon_url || null },
      version: { id: version.id, number: version.version_number, name: version.name, type: version.version_type },
      dependencies: index.dependencies || {},
      installedAt: new Date().toISOString(),
      sourceFile: mrpackFile.filename,
      files: files.map((file) => ({ path: file.path, hashes: file.hashes, size: file.fileSize || file.size })),
    }, null, 2));

    sendInstallProgress(installId, { phase: "commit", message: wasUpdate ? "Applying modpack update" : "Creating profile", progress: 94, logs: [wasUpdate ? "Applying update atomically" : "Committing profile files"] });
    if (wasUpdate) {
      await fs.rename(profileRoot, backupRoot);
      backupCreated = true;
    }
    await fs.rename(stagingRoot, profileRoot);
    committed = true;

    sendInstallProgress(installId, { phase: "scan", message: "Refreshing installed content", progress: 97, logs: ["Refreshing installed content from disk"] });
    const content = await scanProfileContent(profileRoot, project.title, modpackItem);
    const result = {
      installStatus: { installId, status: "installed", projectId: project.project_id, versionId: version.id, profileId, completedAt: new Date().toISOString(), path: profileRoot },
      profile: { name: project.title, version: gameVersion, loader, java: javaForMinecraft(gameVersion), memory: "4.0GB", performancePack: loader !== "Vanilla", lastPlayed: "Never" },
      profileId,
      content,
      path: profileRoot,
      updated: wasUpdate,
    };
    if (backupCreated) await fs.rm(backupRoot, { recursive: true, force: true });
    sendInstallProgress(installId, { phase: "complete", message: wasUpdate ? "Modpack updated" : "Install complete", progress: 100, logs: [wasUpdate ? "Modpack update complete" : "Install complete"], result });
    return result;
  } catch (error) {
    if (committed && backupCreated && await pathExists(backupRoot)) {
      await fs.rm(profileRoot, { recursive: true, force: true });
      await fs.rename(backupRoot, profileRoot);
    }
    await fs.rm(stagingRoot, { recursive: true, force: true });
    await fs.rm(backupRoot, { recursive: true, force: true });
    const cancelled = signal.aborted || error?.name === "AbortError" || error?.message === "Install cancelled";
    sendInstallProgress(installId, { phase: cancelled ? "cancelled" : "failed", message: cancelled ? "Install cancelled" : "Install failed", logs: [cancelled ? "Install cancelled; existing profile was preserved" : `Install failed: ${error?.message || "Unknown error"}`], progress: cancelled ? undefined : 0, error: error?.message || "Unknown error" });
    throw error;
  } finally {
    installControllers.delete(installId);
  }
}

async function deleteProfileFiles(_event, profileId) {
  const profilesRoot = path.resolve(path.join(app.getPath("userData"), "profiles"));
  const target = path.resolve(profileRootFor(profileId));
  if (target === profilesRoot || !target.startsWith(`${profilesRoot}${path.sep}`)) throw new Error("Unsafe profile path");
  await fs.rm(target, { recursive: true, force: true });
  return true;
}

async function modrinthJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { "User-Agent": "PeraClientLauncher/1.0", ...(options.headers || {}) } });
  if (!response.ok) throw new Error(`Modrinth request failed (${response.status})`);
  return response.json();
}

function sectionForProject(project, fallback = "mods") {
  if (project.project_type === "resourcepack") return "resourcepacks";
  if (project.project_type === "shader") return "shaders";
  if (project.project_type === "mod") return "mods";
  return fallback;
}

function versionSupportsProfile(version, profile, section) {
  if (!version.game_versions?.includes(profile.version)) return false;
  if (section !== "mods") return true;
  const wanted = String(profile.loader || "").toLowerCase();
  return version.loaders?.some((loader) => String(loader).toLowerCase() === wanted);
}

async function chooseContentVersion(projectId, profile, section, preferredVersionId) {
  if (preferredVersionId) {
    const version = await modrinthJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(preferredVersionId)}`);
    if (!versionSupportsProfile(version, profile, section)) throw new Error(`Dependency ${projectId} has no compatible ${profile.loader} ${profile.version} version`);
    return version;
  }
  const versions = await modrinthJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version`);
  const compatible = versions.filter((version) => versionSupportsProfile(version, profile, section) && version.files?.length > 0);
  compatible.sort((a, b) => {
    const rank = { release: 0, beta: 1, alpha: 2 };
    return (rank[a.version_type] ?? 3) - (rank[b.version_type] ?? 3) || new Date(b.date_published).getTime() - new Date(a.date_published).getTime();
  });
  if (!compatible[0]) throw new Error(`No compatible ${profile.loader} ${profile.version} version is available`);
  return compatible[0];
}

async function buildContentInstallPlan({ projectId, section, profile, preferredVersionId, parentProjectId, registry, entries, ordered, stack }) {
  if (stack.has(projectId)) throw new Error(`Circular dependency detected for ${projectId}`);
  const existingPlan = entries.get(projectId);
  if (existingPlan) {
    if (parentProjectId) existingPlan.requiredBy.add(parentProjectId);
    return existingPlan;
  }
  stack.add(projectId);
  const project = await modrinthJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}`);
  const resolvedSection = sectionForProject(project, section);
  if (!['mods', 'resourcepacks', 'shaders'].includes(resolvedSection)) throw new Error(`Unsupported dependency type: ${project.project_type}`);
  const version = await chooseContentVersion(projectId, profile, resolvedSection, preferredVersionId);
  const file = version.files?.find((candidate) => candidate.primary) || version.files?.[0];
  if (!file?.url || !file.filename) throw new Error(`${project.title} has no downloadable file`);
  const entry = { project, version, file, section: resolvedSection, requiredBy: new Set(parentProjectId ? [parentProjectId] : []), dependencies: [], autoInstalled: Boolean(parentProjectId) };
  entries.set(projectId, entry);

  for (const dependency of version.dependencies || []) {
    if (dependency.dependency_type === 'incompatible' && dependency.project_id && registry.items[dependency.project_id]) {
      throw new Error(`${project.title} is incompatible with ${registry.items[dependency.project_id].title || dependency.project_id}`);
    }
    if (dependency.dependency_type !== 'required' || !dependency.project_id) continue;
    entry.dependencies.push(dependency.project_id);
    await buildContentInstallPlan({ projectId: dependency.project_id, section: 'mods', profile, preferredVersionId: dependency.version_id || undefined, parentProjectId: projectId, registry, entries, ordered, stack });
  }
  stack.delete(projectId);
  ordered.push(entry);
  return entry;
}

function safeContentTarget(profileRoot, section, filename) {
  const directory = path.resolve(profileRoot, contentDirectoryName(section));
  const cleanFilename = path.basename(String(filename)).replace(/[^a-zA-Z0-9._+()\- ]/g, '_');
  if (!cleanFilename) throw new Error('Invalid content filename');
  const target = path.resolve(directory, cleanFilename);
  if (!target.startsWith(`${directory}${path.sep}`)) throw new Error('Unsafe content path');
  return target;
}

async function removeRegistryFile(profileRoot, item) {
  if (!item?.relativePath) return;
  const target = path.resolve(profileRoot, item.relativePath);
  const root = path.resolve(profileRoot);
  if (target === root || !target.startsWith(`${root}${path.sep}`)) throw new Error('Unsafe registered content path');
  await fs.rm(target, { force: true });
}

async function releaseDependency(profileRoot, registry, dependencyId, parentProjectId) {
  const dependency = registry.items[dependencyId];
  if (!dependency) return;
  dependency.requiredBy = (dependency.requiredBy || []).filter((id) => id !== parentProjectId);
  if (!dependency.autoInstalled || dependency.requiredBy.length > 0) return;
  await removeRegistryFile(profileRoot, dependency);
  delete registry.items[dependencyId];
  for (const nestedId of dependency.dependencies || []) await releaseDependency(profileRoot, registry, nestedId, dependencyId);
}

async function installModrinthContent(_event, payload = {}) {
  const { profileId, profile, projectId, section, installId } = payload;
  if (!profileId || !profile?.version || !projectId || !['mods', 'resourcepacks', 'shaders'].includes(section)) throw new Error('Invalid content install payload');
  const controller = new AbortController();
  if (installId) contentInstallControllers.set(installId, controller);
  const signal = controller.signal;
  const profileRoot = profileRootFor(profileId);
  const registry = await readContentRegistry(profileRoot);
  const registryBefore = JSON.parse(JSON.stringify(registry));
  const entries = new Map();
  const ordered = [];
  const staged = [];
  const committed = [];
  try {
    sendContentInstallProgress(installId, { phase: 'resolving', message: 'Resolving compatible version and dependencies', progress: 3 });
    await buildContentInstallPlan({ projectId, section, profile, preferredVersionId: payload.versionId, registry, entries, ordered, stack: new Set() });
    if (signal.aborted) throw new Error('Install cancelled');
    const incompatible = [...entries.values()].flatMap((entry) => entry.version.dependencies || []).filter((dependency) => dependency.dependency_type === 'incompatible' && dependency.project_id && registry.items[dependency.project_id]);
    if (incompatible.length) throw new Error('An incompatible project is already installed');

    let completed = 0;
    for (const entry of ordered) {
      if (signal.aborted) throw new Error('Install cancelled');
      const target = safeContentTarget(profileRoot, entry.section, entry.file.filename);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const temporary = `${target}.${safeCacheKey(installId || 'install')}.part`;
      const fileSpec = { ...entry.file, path: entry.file.filename, downloads: [entry.file.url] };
      sendContentInstallProgress(installId, { phase: 'downloading', currentProject: entry.project.title, currentFile: entry.file.filename, message: `Downloading ${entry.project.title}`, completedFiles: completed, totalFiles: ordered.length, progress: 8 + (completed / Math.max(ordered.length, 1)) * 72 });
      const buffer = await indexedFileBuffer(fileSpec, signal, (done, total, cached) => {
        const fraction = total ? done / total : 0;
        sendContentInstallProgress(installId, { phase: 'downloading', currentProject: entry.project.title, currentFile: entry.file.filename, fileProgress: fraction, completedFiles: completed, totalFiles: ordered.length, message: cached ? `Using cached ${entry.project.title}` : `Downloading ${entry.project.title}`, progress: 8 + ((completed + fraction) / Math.max(ordered.length, 1)) * 72 });
      });
      await fs.writeFile(temporary, buffer);
      staged.push({ entry, target, temporary });
      completed += 1;
    }

    sendContentInstallProgress(installId, { phase: 'installing', message: 'Installing files atomically', progress: 84 });
    for (const stage of staged) {
      if (signal.aborted) throw new Error('Install cancelled');
      const backup = `${stage.target}.${safeCacheKey(installId || 'install')}.backup`;
      const targetExisted = await pathExists(stage.target);
      if (targetExisted) await fs.rename(stage.target, backup);
      await fs.rename(stage.temporary, stage.target);
      committed.push({ ...stage, backup: targetExisted ? backup : null });
    }

    const rootEntry = entries.get(projectId);
    const oldRoot = registry.items[projectId];
    const obsoleteFiles = [];
    for (const entry of ordered) {
      const projectKey = entry.project.id;
      const previous = registry.items[projectKey];
      const target = safeContentTarget(profileRoot, entry.section, entry.file.filename);
      const relativePath = path.relative(profileRoot, target).replace(/\\/g, '/');
      registry.items[projectKey] = {
        projectId: projectKey,
        title: entry.project.title,
        slug: entry.project.slug,
        description: entry.project.description,
        categories: entry.project.categories || [],
        downloads: entry.project.downloads,
        iconUrl: entry.project.icon_url || entry.project.raw_icon_url || null,
        projectType: entry.project.project_type,
        section: entry.section,
        versionId: entry.version.id,
        versionNumber: entry.version.version_number,
        fileName: entry.file.filename,
        relativePath,
        hashes: entry.file.hashes || {},
        autoInstalled: previous?.autoInstalled === false ? false : entry.autoInstalled,
        requiredBy: [...new Set([...(previous?.requiredBy || []), ...entry.requiredBy])],
        dependencies: entry.dependencies,
        installedAt: new Date().toISOString(),
      };
      if (previous?.relativePath && previous.relativePath !== relativePath) obsoleteFiles.push(previous);
    }
    if (rootEntry) registry.items[projectId].autoInstalled = false;
    for (const dependencyId of oldRoot?.dependencies || []) {
      if (!rootEntry?.dependencies.includes(dependencyId)) await releaseDependency(profileRoot, registry, dependencyId, projectId);
    }
    await writeContentRegistry(profileRoot, registry);
    for (const item of obsoleteFiles) await removeRegistryFile(profileRoot, item).catch(() => {});
    for (const item of committed) if (item.backup) await fs.rm(item.backup, { force: true });
    const content = await scanProfileContent(profileRoot, profile.name || 'Profile', null);
    const result = { projectId, versionId: rootEntry.version.id, versionNumber: rootEntry.version.version_number, fileName: rootEntry.file.filename, dependenciesInstalled: ordered.length - 1, content };
    sendContentInstallProgress(installId, { phase: 'complete', message: `${rootEntry.project.title} installed`, progress: 100, result });
    return result;
  } catch (error) {
    for (const item of committed.reverse()) {
      await fs.rm(item.target, { force: true });
      if (item.backup && await pathExists(item.backup)) await fs.rename(item.backup, item.target);
    }
    for (const item of staged) await fs.rm(item.temporary, { force: true });
    await writeContentRegistry(profileRoot, registryBefore).catch(() => {});
    const cancelled = signal.aborted || /cancel/i.test(error?.message || '');
    sendContentInstallProgress(installId, { phase: cancelled ? 'cancelled' : 'failed', message: cancelled ? 'Install cancelled' : 'Install failed', error: error?.message || 'Unknown error' });
    throw error;
  } finally {
    contentInstallControllers.delete(installId);
  }
}

async function uninstallModrinthContent(_event, payload = {}) {
  const { profileId, projectId, sourcePath, section } = payload;
  if (!profileId || !['mods', 'resourcepacks', 'shaders'].includes(section)) throw new Error('Invalid uninstall payload');
  const profileRoot = profileRootFor(profileId);
  const registry = await readContentRegistry(profileRoot);
  if (projectId && registry.items[projectId]) {
    const item = registry.items[projectId];
    await removeRegistryFile(profileRoot, item);
    delete registry.items[projectId];
    for (const dependencyId of item.dependencies || []) await releaseDependency(profileRoot, registry, dependencyId, projectId);
    await writeContentRegistry(profileRoot, registry);
  } else if (sourcePath) {
    const target = path.resolve(sourcePath);
    const allowedRoot = path.resolve(profileRoot, contentDirectoryName(section));
    if (!target.startsWith(`${allowedRoot}${path.sep}`)) throw new Error('Refusing to delete a file outside this profile');
    await fs.rm(target, { recursive: true, force: true });
  } else {
    throw new Error('Installed file metadata is missing');
  }
  return { content: await scanProfileContent(profileRoot, payload.profileName || 'Profile', null) };
}

const MINECRAFT_VERSION_MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const FABRIC_META = "https://meta.fabricmc.net/v2";
const QUILT_META = "https://meta.quiltmc.org/v3";
const FORGE_PROMOTIONS = "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json";
const FORGE_MAVEN = "https://maven.minecraftforge.net/";
const NEOFORGE_MAVEN = "https://maven.neoforged.net/releases/";

function minecraftRoot() {
  return path.join(app.getPath("userData"), "minecraft");
}

function minecraftOsName() {
  if (process.platform === "win32") return "windows";
  if (process.platform === "darwin") return "osx";
  return "linux";
}

function adoptiumOsName() {
  if (process.platform === "win32") return "windows";
  if (process.platform === "darwin") return "mac";
  return "linux";
}

function adoptiumArchName() {
  if (process.arch === "x64") return "x64";
  if (process.arch === "arm64") return "aarch64";
  if (process.arch === "ia32") return "x32";
  return process.arch;
}

function minecraftRuleMatches(rule) {
  if (rule.features && Object.keys(rule.features).length > 0) return false;
  if (!rule.os) return true;
  if (rule.os.name && rule.os.name !== minecraftOsName()) return false;
  if (rule.os.arch) {
    const architecture = process.arch === "x64" ? "x86_64" : process.arch;
    if (rule.os.arch !== process.arch && rule.os.arch !== architecture) return false;
  }
  if (rule.os.version) {
    try {
      if (!new RegExp(rule.os.version).test(require("node:os").release())) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function minecraftLibraryAllowed(library) {
  if (!library.rules?.length) return true;
  let allowed = false;
  for (const rule of library.rules) {
    if (minecraftRuleMatches(rule)) allowed = rule.action === "allow";
  }
  return allowed;
}

function minecraftNativeClassifier(library) {
  const classifier = library.natives?.[minecraftOsName()];
  if (!classifier) return null;
  const arch = process.arch === "x64" || process.arch === "arm64" ? "64" : "32";
  return classifier.replace("${arch}", arch);
}

async function fileMatches(target, spec = {}) {
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile()) return false;
    if (spec.size && stat.size !== spec.size) return false;
    if (spec.sha1) {
      const buffer = await fs.readFile(target);
      if (crypto.createHash("sha1").update(buffer).digest("hex") !== spec.sha1) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function minecraftCachedBuffer(url, spec, signal, onProgress) {
  const key = spec.sha1 || crypto.createHash("sha1").update(url).digest("hex");
  const cacheDirectory = path.join(app.getPath("userData"), "cache", "minecraft-files");
  const cachePath = path.join(cacheDirectory, safeCacheKey(key));
  if (await fileMatches(cachePath, spec)) {
    const cached = await fs.readFile(cachePath);
    onProgress?.(cached.byteLength, cached.byteLength, true);
    return cached;
  }
  await fs.rm(cachePath, { force: true });
  const buffer = await downloadBuffer(url, {
    signal,
    file: { filename: spec.name, size: spec.size, hashes: spec.sha1 ? { sha1: spec.sha1 } : {} },
    onProgress: (done, total) => onProgress?.(done, total, false),
  });
  await fs.mkdir(cacheDirectory, { recursive: true });
  const temporary = `${cachePath}.${process.pid}.${crypto.randomUUID()}.part`;
  await fs.writeFile(temporary, buffer);
  try {
    await fs.rename(temporary, cachePath);
  } catch (error) {
    if (await fileMatches(cachePath, spec)) await fs.rm(temporary, { force: true });
    else throw error;
  }
  return buffer;
}

async function ensureMinecraftFile(task, signal, onProgress) {
  if (await fileMatches(task.target, task)) {
    onProgress?.(task.size || 0, task.size || 0, true, true);
    return "verified";
  }
  if (signal.aborted) throw new Error("Minecraft installation cancelled");
  const buffer = await minecraftCachedBuffer(task.url, task, signal, (done, total, cached) => onProgress?.(done, total, cached, false));
  await fs.mkdir(path.dirname(task.target), { recursive: true });
  const temporary = `${task.target}.${process.pid}.${crypto.randomUUID()}.part`;
  try {
    await fs.writeFile(temporary, buffer);
    if (!(await fileMatches(temporary, task))) throw new Error(`Verification failed for ${task.name}`);
    await fs.rm(task.target, { force: true });
    await fs.rename(temporary, task.target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return "downloaded";
}

async function mapWithConcurrency(items, concurrency, worker, signal) {
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, concurrency), items.length || 1) }, async () => {
    while (true) {
      if (signal.aborted) throw new Error("Minecraft installation cancelled");
      const index = nextIndex++;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

function mergeMinecraftVersion(parent, child) {
  const libraries = new Map();
  for (const library of [...(parent.libraries || []), ...(child.libraries || [])]) libraries.set(library.name, library);
  return {
    ...parent,
    ...child,
    downloads: { ...(parent.downloads || {}), ...(child.downloads || {}) },
    arguments: {
      game: [...(parent.arguments?.game || []), ...(child.arguments?.game || [])],
      jvm: [...(parent.arguments?.jvm || []), ...(child.arguments?.jvm || [])],
    },
    libraries: [...libraries.values()],
  };
}

async function fetchMinecraftJson(url, spec, target, signal) {
  const buffer = await minecraftCachedBuffer(url, { ...spec, name: path.basename(target) }, signal);
  let value;
  try {
    value = JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new Error(`Invalid JSON downloaded from ${url}`);
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.part`;
  await fs.writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
  await fs.rm(target, { force: true });
  await fs.rename(temporary, target);
  return value;
}

async function fetchText(url, signal) {
  const response = await fetch(url, { headers: { "User-Agent": "ZeroClientLauncher/1.0" }, signal });
  if (!response.ok) throw new Error(`Request failed ${response.status}: ${url}`);
  return response.text();
}

async function resolveMinecraftVersion(versionId, manifest, signal, seen = new Set()) {
  if (seen.has(versionId)) throw new Error(`Circular Minecraft version inheritance: ${versionId}`);
  seen.add(versionId);
  const entry = manifest.versions?.find((version) => version.id === versionId);
  if (!entry?.url) throw new Error(`Minecraft ${versionId} was not found in Mojang's version manifest`);
  const versionDirectory = path.join(minecraftRoot(), "versions", safeName(versionId));
  const versionJsonPath = path.join(versionDirectory, `${safeName(versionId)}.json`);
  const value = await fetchMinecraftJson(entry.url, { sha1: entry.sha1, size: entry.size }, versionJsonPath, signal);
  if (!value.inheritsFrom) return { value, versionJsonPath };
  const parent = await resolveMinecraftVersion(value.inheritsFrom, manifest, signal, seen);
  return { value: mergeMinecraftVersion(parent.value, value), versionJsonPath };
}

async function resolveInstalledVersion(versionId, manifest, signal, seen = new Set()) {
  if (seen.has(versionId)) throw new Error(`Circular Minecraft version inheritance: ${versionId}`);
  seen.add(versionId);
  const versionDirectory = path.join(minecraftRoot(), "versions", safeName(versionId));
  const versionJsonPath = path.join(versionDirectory, `${safeName(versionId)}.json`);
  const local = await readJsonFile(versionJsonPath);
  if (!local) return resolveMinecraftVersion(versionId, manifest, signal, seen);
  if (!local.inheritsFrom) return { value: local, versionJsonPath };
  const parent = manifest.versions?.some((version) => version.id === local.inheritsFrom)
    ? await resolveMinecraftVersion(local.inheritsFrom, manifest, signal, seen)
    : await resolveInstalledVersion(local.inheritsFrom, manifest, signal, seen);
  return { value: mergeMinecraftVersion(parent.value, local), versionJsonPath };
}

function safeMinecraftTarget(root, relativePath) {
  const base = path.resolve(root);
  const target = path.resolve(base, relativePath);
  if (target === base || !target.startsWith(`${base}${path.sep}`)) throw new Error(`Unsafe Minecraft path: ${relativePath}`);
  return target;
}

function mavenArtifactPath(name) {
  const [coordinates, extensionOverride] = String(name || "").split("@");
  const parts = coordinates.split(":");
  if (parts.length < 3) throw new Error(`Invalid Maven coordinate: ${name}`);
  const [group, artifact, version, classifier] = parts;
  const extension = extensionOverride || "jar";
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ""}.${extension}`;
  return path.join(...group.split("."), artifact, version, file);
}

function normalizeMavenLibrary(library, fallbackUrl) {
  if (!library) return null;
  const name = library.name || library.maven;
  if (!name) return null;
  return {
    ...library,
    name,
    url: library.url || fallbackUrl,
  };
}

function mavenArtifactUrl(library, fallbackBase) {
  const artifactPath = mavenArtifactPath(library.name).replace(/\\/g, "/");
  const base = (library.url || fallbackBase || "https://libraries.minecraft.net/").replace(/\/?$/, "/");
  return `${base}${artifactPath}`;
}

async function ensureMavenLibrary(library, root, signal, fallbackBase) {
  const relativePath = mavenArtifactPath(library.name);
  const target = safeMinecraftTarget(root, relativePath);
  const url = mavenArtifactUrl(library, fallbackBase);
  await ensureMinecraftFile({
    kind: "library",
    name: library.name,
    url,
    sha1: library.sha1 || library.downloads?.artifact?.sha1,
    size: library.size || library.downloads?.artifact?.size,
    target,
  }, signal);
  return target;
}

function argumentAllowed(argument) {
  if (!argument?.rules?.length) return true;
  let allowed = false;
  for (const rule of argument.rules) {
    if (minecraftRuleMatches(rule)) allowed = rule.action === "allow";
  }
  return allowed;
}

function flattenMinecraftArguments(args = []) {
  const result = [];
  for (const arg of args) {
    if (typeof arg === "string") result.push(arg);
    else if (arg && argumentAllowed(arg)) {
      if (Array.isArray(arg.value)) result.push(...arg.value);
      else if (typeof arg.value === "string") result.push(arg.value);
    }
  }
  return result;
}

function replaceLaunchPlaceholders(args, replacements) {
  return args.map((arg) => String(arg).replace(/\$\{([^}]+)\}/g, (_match, key) => replacements[key] ?? ""));
}

function offlineUuid(username) {
  const hash = crypto.createHash("md5").update(`OfflinePlayer:${username}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function parseJvmArgs(value) {
  return String(value || "").match(/(?:[^\s"]+|"[^"]*")+/g)?.map((part) => part.replace(/^"|"$/g, "")) || [];
}

const FPS_BOOST_JVM_ARGS = [
  "-XX:+UseG1GC",
  "-XX:+ParallelRefProcEnabled",
  "-XX:MaxGCPauseMillis=50",
  "-XX:+UnlockExperimentalVMOptions",
  "-XX:+DisableExplicitGC",
  "-XX:G1NewSizePercent=20",
  "-XX:G1ReservePercent=20",
  "-XX:InitiatingHeapOccupancyPercent=15",
  "-XX:G1MixedGCCountTarget=4",
];

function mergeJvmArgs(...groups) {
  const seen = new Set();
  const result = [];
  for (const arg of groups.flat().filter(Boolean)) {
    const key = String(arg).split("=")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(arg);
  }
  return result;
}

async function applyMaxFpsOptions(profileRoot, log) {
  const optionsPath = path.join(profileRoot, "options.txt");
  const boostOptions = new Map([
    ["enableVsync", "false"],
    ["maxFps", "260"],
    ["graphicsMode", "fast"],
    ["particles", "minimal"],
    ["clouds", "false"],
    ["entityShadows", "false"],
    ["biomeBlendRadius", "0"],
    ["mipmapLevels", "0"],
    ["renderDistance", "8"],
    ["simulationDistance", "5"],
  ]);
  const lines = [];
  try {
    const existing = await fs.readFile(optionsPath, "utf8");
    const handled = new Set();
    for (const line of existing.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const separator = line.indexOf(":");
      if (separator === -1) {
        lines.push(line);
        continue;
      }
      const key = line.slice(0, separator);
      if (boostOptions.has(key)) {
        lines.push(`${key}:${boostOptions.get(key)}`);
        handled.add(key);
      } else {
        lines.push(line);
      }
    }
    for (const [key, value] of boostOptions) if (!handled.has(key)) lines.push(`${key}:${value}`);
  } catch {
    for (const [key, value] of boostOptions) lines.push(`${key}:${value}`);
  }
  await fs.mkdir(profileRoot, { recursive: true });
  await fs.writeFile(optionsPath, `${lines.join("\n")}\n`, "utf8");
  log?.({ phase: "performance", message: "Applied max FPS boost settings", progress: 100 });
}

function requiredJavaMajor(versionJson = {}) {
  const major = Number(versionJson.javaVersion?.majorVersion);
  if (Number.isFinite(major) && major > 0) return major;
  return 21;
}

function javaRuntimeRoot(major) {
  return path.join(app.getPath("userData"), "java", `temurin-${major}`);
}

function managedJavaExecutable(major) {
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const runtimeRoot = javaRuntimeRoot(major);
  const direct = path.join(runtimeRoot, "bin", exe);
  if (fsSync.existsSync(direct)) return direct;
  try {
    const stack = [runtimeRoot];
    while (stack.length) {
      const current = stack.pop();
      for (const entry of fsSync.readdirSync(current, { withFileTypes: true })) {
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) stack.push(fullPath);
        else if (entry.name === exe && path.basename(path.dirname(fullPath)) === "bin") return fullPath;
      }
    }
  } catch {}
  return null;
}

function adoptiumJavaUrl(major) {
  const osName = adoptiumOsName();
  const arch = adoptiumArchName();
  const image = "jre";
  return `https://api.adoptium.net/v3/binary/latest/${major}/ga/${osName}/${arch}/${image}/hotspot/normal/eclipse?project=jdk`;
}

async function moveExtractedRuntime(extractRoot, targetRoot) {
  const entries = await fs.readdir(extractRoot, { withFileTypes: true });
  const rootEntries = entries.filter((entry) => !entry.name.startsWith("__MACOSX"));
  const sourceRoot = rootEntries.length === 1 && rootEntries[0].isDirectory()
    ? path.join(extractRoot, rootEntries[0].name)
    : extractRoot;
  await fs.rm(targetRoot, { recursive: true, force: true });
  await fs.mkdir(targetRoot, { recursive: true });
  for (const entry of await fs.readdir(sourceRoot)) {
    await fs.rename(path.join(sourceRoot, entry), path.join(targetRoot, entry));
  }
}

async function ensureJavaRuntime(major, installId, signal) {
  const existing = managedJavaExecutable(major);
  if (existing) {
    sendMinecraftInstallProgress(installId, { phase: "java-complete", message: `Java ${major} already installed`, progress: 8, javaMajor: major, javaPath: existing });
    return existing;
  }

  const runtimeRoot = javaRuntimeRoot(major);
  const temporaryZip = path.join(app.getPath("userData"), "java", `temurin-${major}.${process.pid}.${crypto.randomUUID()}.zip`);
  const temporaryExtract = path.join(app.getPath("userData"), "java", `temurin-${major}.${process.pid}.${crypto.randomUUID()}.extract`);
  const url = adoptiumJavaUrl(major);
  try {
    sendMinecraftInstallProgress(installId, { phase: "java", message: `Installing Java ${major}`, progress: 2, javaMajor: major });
    const buffer = await downloadBuffer(url, {
      signal,
      file: { filename: `temurin-${major}.zip` },
      onProgress: (done, total) => sendMinecraftInstallProgress(installId, {
        phase: "java",
        message: `Downloading Java ${major}`,
        progress: total ? Math.min(8, 2 + (done / total) * 6) : 3,
        javaMajor: major,
      }),
    });
    await fs.mkdir(path.dirname(temporaryZip), { recursive: true });
    await fs.writeFile(temporaryZip, buffer);
    sendMinecraftInstallProgress(installId, { phase: "java", message: `Extracting Java ${major}`, progress: 8, javaMajor: major });
    await fs.rm(temporaryExtract, { recursive: true, force: true });
    await fs.mkdir(temporaryExtract, { recursive: true });
    new AdmZip(temporaryZip).extractAllTo(temporaryExtract, true);
    await moveExtractedRuntime(temporaryExtract, runtimeRoot);
    const executable = managedJavaExecutable(major);
    if (!executable) throw new Error(`Java ${major} installed but java executable was not found`);
    sendMinecraftInstallProgress(installId, { phase: "java-complete", message: `Java ${major} installed`, progress: 10, javaMajor: major, javaPath: executable });
    return executable;
  } finally {
    await fs.rm(temporaryZip, { force: true }).catch(() => {});
    await fs.rm(temporaryExtract, { recursive: true, force: true }).catch(() => {});
  }
}

function javaExecutable(settings = {}, requiredMajor) {
  if (requiredMajor) {
    const managed = managedJavaExecutable(requiredMajor);
    if (managed) return managed;
  }
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const envJava = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin", exe) : null;
  if (envJava && fsSync.existsSync(envJava)) return envJava;
  return exe;
}

async function resolveFabricVersion(versionId, signal) {
  const response = await fetch(`${FABRIC_META}/versions/loader/${encodeURIComponent(versionId)}`, { headers: { "User-Agent": "ZeroClientLauncher/1.0" }, signal });
  if (!response.ok) throw new Error(`Fabric loader is not available for Minecraft ${versionId} (${response.status})`);
  const versions = await response.json();
  const stable = versions.find((entry) => entry.loader?.stable) || versions[0];
  if (!stable?.loader?.maven) throw new Error(`No Fabric loader metadata found for Minecraft ${versionId}`);
  return stable;
}

async function resolveQuiltVersion(versionId, signal) {
  const response = await fetch(`${QUILT_META}/versions/loader/${encodeURIComponent(versionId)}`, { headers: { "User-Agent": "ZeroClientLauncher/1.0" }, signal });
  if (!response.ok) throw new Error(`Quilt loader is not available for Minecraft ${versionId} (${response.status})`);
  const versions = await response.json();
  const stable = versions.find((entry) => entry.loader?.stable) || versions[0];
  if (!stable?.loader?.maven) throw new Error(`No Quilt loader metadata found for Minecraft ${versionId}`);
  return stable;
}

function forgeInstallerCoordinate(minecraftVersion, forgeVersion) {
  return {
    id: `${minecraftVersion}-forge-${forgeVersion}`,
    name: `net.minecraftforge:forge:${minecraftVersion}-${forgeVersion}:installer`,
    url: FORGE_MAVEN,
  };
}

async function resolveForgeInstaller(minecraftVersion, signal) {
  const response = await fetch(FORGE_PROMOTIONS, { headers: { "User-Agent": "ZeroClientLauncher/1.0" }, signal });
  if (!response.ok) throw new Error(`Forge promotions unavailable (${response.status})`);
  const promotions = await response.json();
  const promoted = promotions.promos?.[`${minecraftVersion}-recommended`] || promotions.promos?.[`${minecraftVersion}-latest`];
  if (!promoted) throw new Error(`Forge is not available for Minecraft ${minecraftVersion}`);
  return forgeInstallerCoordinate(minecraftVersion, promoted);
}

function neoforgePrefixFor(minecraftVersion) {
  const match = String(minecraftVersion).match(/^1\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  const minor = Number(match[1]);
  const patch = Number(match[2] || 0);
  if (minor < 20 || (minor === 20 && patch < 2)) return null;
  return `${minor}.${patch}`;
}

async function resolveNeoForgeInstaller(minecraftVersion, signal) {
  const prefix = neoforgePrefixFor(minecraftVersion);
  if (!prefix) throw new Error(`NeoForge is not available for Minecraft ${minecraftVersion}`);
  const xml = await fetchText(`${NEOFORGE_MAVEN}net/neoforged/neoforge/maven-metadata.xml`, signal);
  const versions = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((match) => match[1]);
  const latest = versions.filter((version) => version.startsWith(`${prefix}.`)).at(-1);
  if (!latest) throw new Error(`NeoForge is not available for Minecraft ${minecraftVersion}`);
  return {
    id: `neoforge-${latest}`,
    name: `net.neoforged:neoforge:${latest}:installer`,
    url: NEOFORGE_MAVEN,
  };
}

function runProcess(executable, args, options = {}, onLine) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { ...options, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) onLine?.("stdout", line);
    });
    child.stderr?.on("data", (chunk) => {
      for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) onLine?.("stderr", line);
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve({ code, signal });
      else reject(new Error(`${path.basename(executable)} exited with code ${code}${signal ? ` (${signal})` : ""}`));
    });
  });
}

async function ensureInstallerLoader(loader, marker, java, signal, log) {
  const installer = loader === "NeoForge"
    ? await resolveNeoForgeInstaller(marker.versionId, signal)
    : await resolveForgeInstaller(marker.versionId, signal);
  const librariesRoot = marker.librariesRoot || path.join(marker.gameRoot, "libraries");
  const installerPath = await ensureMavenLibrary(installer, librariesRoot, signal, installer.url);
  const versionJsonPath = path.join(marker.gameRoot, "versions", safeName(installer.id), `${safeName(installer.id)}.json`);
  if (await pathExists(versionJsonPath)) {
    log({ phase: loader.toLowerCase(), message: `${loader} ${installer.id} already installed`, progress: 100 });
    return installer.id;
  }
  log({ phase: loader.toLowerCase(), message: `Installing ${loader} ${installer.id}`, progress: 100 });
  await runProcess(java, ["-jar", installerPath, "--installClient", marker.gameRoot], { cwd: marker.gameRoot }, (stream, line) => {
    log({ phase: stream, message: line });
  });
  if (!(await pathExists(versionJsonPath))) throw new Error(`${loader} installer finished but did not create ${installer.id}`);
  return installer.id;
}

function uniqueExisting(paths) {
  return [...new Set(paths.filter(Boolean).map((entry) => path.resolve(entry)))];
}

async function prepareFabricLaunch(payload, signal, log) {
  const { profileId, profile, settings = {}, account = {} } = payload;
  const profileRoot = profileRootFor(profileId);
  const marker = await getMinecraftInstallation(null, { profileId, versionId: profile?.version });
  if (!marker?.ready) throw new Error(`Minecraft ${profile?.version || ""} files are not installed`);

  log({ phase: "fabric", message: `Resolving Fabric loader for ${marker.versionId}`, progress: 100 });
  const fabric = await resolveFabricVersion(marker.versionId, signal);
  const versionJson = await readJsonFile(marker.versionJsonPath);
  if (!versionJson) throw new Error("Minecraft version metadata is missing");
  const javaMajor = requiredJavaMajor(versionJson);

  const librariesRoot = marker.librariesRoot || path.join(marker.gameRoot, "libraries");
  const fabricLibraries = [
    fabric.loader,
    fabric.intermediary,
    ...(fabric.launcherMeta?.libraries?.common || []),
    ...(fabric.launcherMeta?.libraries?.client || []),
  ].map((library) => normalizeMavenLibrary(library, "https://maven.fabricmc.net/")).filter(Boolean);

  const fabricLibraryPaths = [];
  for (const library of fabricLibraries) {
    log({ phase: "fabric", message: `Preparing ${library.name}`, progress: 100 });
    fabricLibraryPaths.push(await ensureMavenLibrary(library, librariesRoot, signal, library.url));
  }

  const vanillaLibraryPaths = [];
  for (const library of versionJson.libraries || []) {
    if (!minecraftLibraryAllowed(library)) continue;
    const artifactPath = library.downloads?.artifact?.path;
    if (artifactPath) vanillaLibraryPaths.push(safeMinecraftTarget(librariesRoot, artifactPath));
  }
  const classpath = uniqueExisting([...vanillaLibraryPaths, ...fabricLibraryPaths, marker.clientJar]);
  const missing = [];
  for (const item of classpath) if (!(await pathExists(item))) missing.push(item);
  if (missing.length) throw new Error(`Missing launch libraries: ${missing.slice(0, 3).join(", ")}`);

  const username = account.username || "Player";
  const uuid = account.uuid || offlineUuid(username);
  const replacements = {
    auth_player_name: username,
    version_name: `${marker.versionId}-fabric-${fabric.loader.version}`,
    game_directory: profileRoot,
    assets_root: marker.assetsRoot,
    assets_index_name: marker.assetsIndex,
    auth_uuid: uuid,
    auth_access_token: "0",
    user_type: "msa",
    version_type: "ZeroClient",
    natives_directory: marker.nativesDirectory,
    launcher_name: "ZeroClient",
    launcher_version: "1.0.0",
    classpath: classpath.join(path.delimiter),
  };

  const gameArgs = versionJson.arguments?.game
    ? flattenMinecraftArguments(versionJson.arguments.game)
    : String(versionJson.minecraftArguments || "").split(/\s+/).filter(Boolean);
  const jvmArgs = versionJson.arguments?.jvm ? flattenMinecraftArguments(versionJson.arguments.jvm) : ["-Djava.library.path=${natives_directory}", "-cp", "${classpath}"];
  const memoryMb = Math.max(512, Math.round((Number(settings.memoryGB) || 3) * 1024));
  const customJvmArgs = mergeJvmArgs(FPS_BOOST_JVM_ARGS, parseJvmArgs(settings.jvmArgs)).filter((arg) => !/^-Xm[sx]/i.test(arg));
  await applyMaxFpsOptions(profileRoot, log);
  const args = [
    `-Xmx${memoryMb}M`,
    `-Xms${Math.min(memoryMb, 1024)}M`,
    ...customJvmArgs,
    ...replaceLaunchPlaceholders(jvmArgs, replacements),
    fabric.launcherMeta?.mainClass?.client || "net.fabricmc.loader.impl.launch.knot.KnotClient",
    ...replaceLaunchPlaceholders(gameArgs, replacements),
  ];

  return {
    java: javaExecutable(settings, javaMajor),
    args,
    cwd: profileRoot,
    profileRoot,
    fabricVersion: fabric.loader.version,
    javaMajor,
  };
}

async function prepareVersionJsonLaunch(payload, marker, versionJson, options = {}) {
  const { profileId, settings = {}, account = {} } = payload;
  const profileRoot = profileRootFor(profileId);
  const librariesRoot = marker.librariesRoot || path.join(marker.gameRoot, "libraries");
  const libraryPaths = [];
  for (const library of versionJson.libraries || []) {
    if (!minecraftLibraryAllowed(library)) continue;
    const artifactPath = library.downloads?.artifact?.path;
    if (artifactPath) libraryPaths.push(safeMinecraftTarget(librariesRoot, artifactPath));
    else if (library.name && library.url) libraryPaths.push(safeMinecraftTarget(librariesRoot, mavenArtifactPath(library.name)));
  }
  const versionJar = options.versionId
    ? path.join(marker.gameRoot, "versions", safeName(options.versionId), `${safeName(options.versionId)}.jar`)
    : null;
  const classpath = uniqueExisting([...libraryPaths, options.extraLibraryPaths || [], versionJar, marker.clientJar].flat());
  const missing = [];
  for (const item of classpath) if (!(await pathExists(item))) missing.push(item);
  if (missing.length) throw new Error(`Missing launch libraries: ${missing.slice(0, 3).join(", ")}`);

  const username = account.username || "Player";
  const uuid = account.uuid || offlineUuid(username);
  const replacements = {
    auth_player_name: username,
    version_name: options.versionName || marker.versionId,
    game_directory: profileRoot,
    assets_root: marker.assetsRoot,
    assets_index_name: marker.assetsIndex,
    auth_uuid: uuid,
    auth_access_token: "0",
    user_type: "msa",
    version_type: "ZeroClient",
    natives_directory: marker.nativesDirectory,
    launcher_name: "ZeroClient",
    launcher_version: "1.0.0",
    classpath: classpath.join(path.delimiter),
  };

  const gameArgs = versionJson.arguments?.game
    ? flattenMinecraftArguments(versionJson.arguments.game)
    : String(versionJson.minecraftArguments || "").split(/\s+/).filter(Boolean);
  const jvmArgs = versionJson.arguments?.jvm ? flattenMinecraftArguments(versionJson.arguments.jvm) : ["-Djava.library.path=${natives_directory}", "-cp", "${classpath}"];
  const memoryMb = Math.max(512, Math.round((Number(settings.memoryGB) || 3) * 1024));
  const customJvmArgs = mergeJvmArgs(FPS_BOOST_JVM_ARGS, parseJvmArgs(settings.jvmArgs)).filter((arg) => !/^-Xm[sx]/i.test(arg));
  const mainClass = options.mainClass || versionJson.mainClass;
  if (!mainClass) throw new Error("Minecraft launch metadata is missing a main class");
  const javaMajor = requiredJavaMajor(versionJson);
  await applyMaxFpsOptions(profileRoot, options.log);
  return {
    java: javaExecutable(settings, javaMajor),
    args: [
      `-Xmx${memoryMb}M`,
      `-Xms${Math.min(memoryMb, 1024)}M`,
      ...customJvmArgs,
      ...replaceLaunchPlaceholders(jvmArgs, replacements),
      mainClass,
      ...replaceLaunchPlaceholders(gameArgs, replacements),
    ],
    cwd: profileRoot,
    profileRoot,
    javaMajor,
  };
}

async function prepareMinecraftLaunch(payload, signal, log) {
  const { profileId, profile, settings = {} } = payload;
  const loader = profile?.loader || "Vanilla";
  const marker = await getMinecraftInstallation(null, { profileId, versionId: profile?.version });
  if (!marker?.ready) throw new Error(`Minecraft ${profile?.version || ""} files are not installed`);
  if (loader === "Fabric") return prepareFabricLaunch(payload, signal, log);
  if (loader === "Quilt") {
    log({ phase: "quilt", message: `Resolving Quilt loader for ${marker.versionId}`, progress: 100 });
    const quilt = await resolveQuiltVersion(marker.versionId, signal);
    const versionJson = await readJsonFile(marker.versionJsonPath);
    if (!versionJson) throw new Error("Minecraft version metadata is missing");
    const librariesRoot = marker.librariesRoot || path.join(marker.gameRoot, "libraries");
    const quiltLibraries = [
      quilt.loader,
      quilt.hashed,
      quilt.intermediary,
      ...(quilt.launcherMeta?.libraries?.common || []),
      ...(quilt.launcherMeta?.libraries?.client || []),
    ].map((library) => normalizeMavenLibrary(library, "https://maven.quiltmc.org/repository/release/")).filter(Boolean);
    const quiltLibraryPaths = [];
    for (const library of quiltLibraries) {
      log({ phase: "quilt", message: `Preparing ${library.name}`, progress: 100 });
      quiltLibraryPaths.push(await ensureMavenLibrary(library, librariesRoot, signal, library.url));
    }
    return prepareVersionJsonLaunch(payload, marker, versionJson, {
      versionName: `${marker.versionId}-quilt-${quilt.loader.version}`,
      mainClass: quilt.launcherMeta?.mainClass?.client || "org.quiltmc.loader.impl.launch.knot.KnotClient",
      extraLibraryPaths: quiltLibraryPaths,
      log,
    });
  }
  const manifestResponse = await fetch(MINECRAFT_VERSION_MANIFEST, { headers: { "User-Agent": "ZeroClientLauncher/1.0" }, signal });
  if (!manifestResponse.ok) throw new Error(`Could not fetch Mojang version manifest (${manifestResponse.status})`);
  const manifest = await manifestResponse.json();
  if (loader === "Forge" || loader === "NeoForge") {
    const java = javaExecutable(settings, Number(marker.javaMajor) || undefined);
    const loaderVersionId = await ensureInstallerLoader(loader, marker, java, signal, log);
    const { value: versionJson } = await resolveInstalledVersion(loaderVersionId, manifest, signal);
    return prepareVersionJsonLaunch(payload, marker, versionJson, {
      versionId: loaderVersionId,
      versionName: loaderVersionId,
      log,
    });
  }
  if (loader === "Vanilla") {
    const versionJson = await readJsonFile(marker.versionJsonPath);
    if (!versionJson) throw new Error("Minecraft version metadata is missing");
    return prepareVersionJsonLaunch(payload, marker, versionJson, { versionName: marker.versionId, log });
  }
  throw new Error(`${loader} launch is not implemented yet`);
}

async function extractMinecraftNatives(nativeTasks, nativesDirectory) {
  await fs.rm(nativesDirectory, { recursive: true, force: true });
  await fs.mkdir(nativesDirectory, { recursive: true });
  for (const task of nativeTasks) {
    const zip = new AdmZip(task.target);
    const excludes = ["META-INF/", ...(task.excludes || [])].map((value) => value.replace(/\\/g, "/"));
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue;
      const relative = entry.entryName.replace(/\\/g, "/");
      if (excludes.some((prefix) => relative.startsWith(prefix))) continue;
      const target = safeMinecraftTarget(nativesDirectory, relative);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, entry.getData());
    }
  }
}

async function installMinecraftVersion(_event, payload = {}) {
  const { profileId, profile, installId } = payload;
  const versionId = profile?.version || payload.versionId;
  if (!profileId || !versionId) throw new Error("A profile and Minecraft version are required");
  createInstallLogWindow(installId, profile?.name || versionId, profileId);
  const controller = new AbortController();
  if (installId) minecraftInstallControllers.set(installId, controller);
  const signal = controller.signal;
  const gameRoot = minecraftRoot();
  const profileRoot = profileRootFor(profileId);
  const startedAt = new Date().toISOString();
  try {
    sendMinecraftInstallProgress(installId, { phase: "manifest", message: "Fetching Mojang version manifest", progress: 1, completedFiles: 0, totalFiles: 0 });
    const manifestResponse = await fetch(MINECRAFT_VERSION_MANIFEST, { headers: { "User-Agent": "PeraClientLauncher/1.0" }, signal });
    if (!manifestResponse.ok) throw new Error(`Could not fetch Mojang version manifest (${manifestResponse.status})`);
    const manifest = await manifestResponse.json();
    const { value: version, versionJsonPath } = await resolveMinecraftVersion(versionId, manifest, signal);
    if (!version.downloads?.client?.url) throw new Error(`Minecraft ${versionId} has no client download`);
    if (!version.assetIndex?.url || !version.assetIndex?.id) throw new Error(`Minecraft ${versionId} has no asset index`);
    const javaMajor = requiredJavaMajor(version);
    const javaPath = await ensureJavaRuntime(javaMajor, installId, signal);

    sendMinecraftInstallProgress(installId, { phase: "planning", message: "Resolving libraries and assets", progress: 10 });
    const assetsIndexPath = path.join(gameRoot, "assets", "indexes", `${safeName(version.assetIndex.id)}.json`);
    const assetIndex = await fetchMinecraftJson(version.assetIndex.url, { sha1: version.assetIndex.sha1, size: version.assetIndex.size }, assetsIndexPath, signal);
    const versionDirectory = path.join(gameRoot, "versions", safeName(versionId));
    const tasks = [{
      kind: "client",
      name: `Minecraft ${versionId} client`,
      url: version.downloads.client.url,
      sha1: version.downloads.client.sha1,
      size: version.downloads.client.size,
      target: path.join(versionDirectory, `${safeName(versionId)}.jar`),
    }];
    const loggingFile = version.logging?.client?.file;
    if (loggingFile?.url && loggingFile.id) {
      tasks.push({
        kind: "logging",
        name: loggingFile.id,
        url: loggingFile.url,
        sha1: loggingFile.sha1,
        size: loggingFile.size,
        target: safeMinecraftTarget(path.join(gameRoot, "assets", "log_configs"), loggingFile.id),
      });
    }
    const nativeTasks = [];
    for (const library of version.libraries || []) {
      if (!minecraftLibraryAllowed(library)) continue;
      const artifact = library.downloads?.artifact;
      if (artifact?.url && artifact.path) {
        tasks.push({
          kind: "library",
          name: library.name,
          url: artifact.url,
          sha1: artifact.sha1,
          size: artifact.size,
          target: safeMinecraftTarget(path.join(gameRoot, "libraries"), artifact.path),
        });
      }
      const nativeClassifier = minecraftNativeClassifier(library);
      const native = nativeClassifier && library.downloads?.classifiers?.[nativeClassifier];
      if (native?.url && native.path) {
        const task = {
          kind: "native",
          name: `${library.name} (${nativeClassifier})`,
          url: native.url,
          sha1: native.sha1,
          size: native.size,
          target: safeMinecraftTarget(path.join(gameRoot, "libraries"), native.path),
          excludes: library.extract?.exclude || [],
        };
        tasks.push(task);
        nativeTasks.push(task);
      }
    }
    for (const [assetName, asset] of Object.entries(assetIndex.objects || {})) {
      if (!/^[a-f0-9]{40}$/i.test(asset.hash)) throw new Error(`Invalid asset hash for ${assetName}`);
      tasks.push({
        kind: "asset",
        name: assetName,
        url: `https://resources.download.minecraft.net/${asset.hash.slice(0, 2)}/${asset.hash}`,
        sha1: asset.hash,
        size: asset.size,
        target: path.join(gameRoot, "assets", "objects", asset.hash.slice(0, 2), asset.hash),
      });
    }
    const uniqueTasks = [...new Map(tasks.map((task) => [task.target, task])).values()];
    let completedFiles = 0;
    let downloadedFiles = 0;
    let verifiedFiles = 0;
    const totalFiles = uniqueTasks.length;
    const concurrency = Math.min(12, Math.max(1, Number(payload.concurrency) || 6));
    sendMinecraftInstallProgress(installId, { phase: "downloading", message: `Verifying ${totalFiles} Minecraft files`, progress: 10, completedFiles, totalFiles });
    await mapWithConcurrency(uniqueTasks, concurrency, async (task) => {
      const result = await ensureMinecraftFile(task, signal, (done, total, cached, existing) => {
        const fileProgress = total ? done / total : 0;
        sendMinecraftInstallProgress(installId, {
          phase: existing ? "verifying" : "downloading",
          message: existing ? `Verified ${task.name}` : cached ? `Using cached ${task.name}` : `Downloading ${task.name}`,
          currentFile: task.name,
          fileProgress,
          completedFiles,
          totalFiles,
          progress: Math.min(94, 10 + ((completedFiles + fileProgress) / Math.max(1, totalFiles)) * 84),
        });
      });
      if (result === "downloaded") downloadedFiles += 1;
      else verifiedFiles += 1;
      completedFiles += 1;
      sendMinecraftInstallProgress(installId, {
        phase: "verifying",
        message: `${completedFiles} of ${totalFiles} files ready`,
        currentFile: task.name,
        fileProgress: 1,
        completedFiles,
        totalFiles,
        progress: Math.min(94, 10 + (completedFiles / Math.max(1, totalFiles)) * 84),
      });
    }, signal);
    if (signal.aborted) throw new Error("Minecraft installation cancelled");

    const nativesDirectory = path.join(gameRoot, "natives", safeName(versionId), minecraftOsName());
    sendMinecraftInstallProgress(installId, { phase: "natives", message: "Extracting native libraries", progress: 96, completedFiles, totalFiles });
    await extractMinecraftNatives(nativeTasks, nativesDirectory);
    await Promise.all(["mods", "resourcepacks", "shaderpacks", "datapacks", "config", "saves", "logs"].map((directory) => fs.mkdir(path.join(profileRoot, directory), { recursive: true })));
    const marker = {
      schemaVersion: 1,
      profileId,
      versionId,
      type: version.type || "release",
      gameRoot,
      versionJsonPath,
      clientJar: path.join(versionDirectory, `${safeName(versionId)}.jar`),
      librariesRoot: path.join(gameRoot, "libraries"),
      assetsRoot: path.join(gameRoot, "assets"),
      assetsIndex: version.assetIndex.id,
      nativesDirectory,
      javaMajor,
      javaPath,
      totalFiles,
      downloadedFiles,
      verifiedFiles,
      installedAt: startedAt,
      verifiedAt: new Date().toISOString(),
    };
    const markerPath = path.join(profileRoot, ".peraclient", "minecraft-install.json");
    await fs.mkdir(path.dirname(markerPath), { recursive: true });
    await fs.writeFile(`${markerPath}.part`, JSON.stringify(marker, null, 2), "utf8");
    await fs.rm(markerPath, { force: true });
    await fs.rename(`${markerPath}.part`, markerPath);
    sendMinecraftInstallProgress(installId, { phase: "complete", message: `Minecraft ${versionId} is ready`, progress: 100, completedFiles, totalFiles, result: marker });
    return marker;
  } catch (error) {
    const cancelled = signal.aborted || /cancel/i.test(error?.message || "");
    sendMinecraftInstallProgress(installId, { phase: cancelled ? "cancelled" : "failed", message: cancelled ? "Minecraft installation cancelled" : "Minecraft installation failed", error: error?.message || "Unknown error" });
    throw error;
  } finally {
    minecraftInstallControllers.delete(installId);
  }
}

async function getMinecraftInstallation(_event, payload = {}) {
  if (!payload.profileId) return null;
  const marker = await readJsonFile(path.join(profileRootFor(payload.profileId), ".peraclient", "minecraft-install.json"));
  if (!marker || marker.versionId !== (payload.versionId || marker.versionId)) return null;
  const [clientReady, versionReady, assetsReady] = await Promise.all([
    pathExists(marker.clientJar),
    pathExists(marker.versionJsonPath),
    pathExists(path.join(marker.assetsRoot || "", "indexes", `${safeName(marker.assetsIndex)}.json`)),
  ]);
  return { ...marker, ready: clientReady && versionReady && assetsReady };
}

async function launchMinecraftProcess(_event, payload = {}) {
  const { launchId, profileId, profile } = payload;
  if (!launchId || !profileId) throw new Error("Missing launch payload");
  createInstallLogWindow(launchId, profile?.name || profileId, profileId);
  appendInstallLog(launchId, { phase: "launching", message: `Launching ${profile?.name || "Minecraft"}`, progress: 100 });
  if (minecraftProcesses.has(profileId)) {
    const existing = minecraftProcesses.get(profileId);
    appendInstallLog(launchId, { phase: "running", message: `${existing.profileName || "Minecraft"} is already running`, progress: 100 });
    return { launchId: existing.launchId, startedAt: existing.startedAt, alreadyRunning: true };
  }

  const startedAt = Date.now();
  let closed = false;
  let child = null;
  let stopLatestLogFollower = null;
  const minecraftVersion = profile?.version || profile?.minecraftVersion || "";
  let currentPresence = { mode: "running", server: null };
  const publishMinecraftPresence = (patch = {}) => {
    const nextPresence = { ...currentPresence, ...patch };
    if (nextPresence.mode !== "multiplayer") nextPresence.server = null;
    if (
      nextPresence.mode === currentPresence.mode
      && nextPresence.server === currentPresence.server
      && patch.mode !== "running"
    ) return;
    currentPresence = nextPresence;
    void setDiscordActivity(minecraftDiscordActivity({
      version: minecraftVersion,
      startedAt,
      ...currentPresence,
    }));
    sendMinecraftLaunchUpdate(launchId, {
      status: "running",
      startedAt,
      gameMode: currentPresence.mode,
      minecraftServer: currentPresence.mode === "multiplayer" ? currentPresence.server : null,
    });
    if (currentPresence.mode === "multiplayer" && currentPresence.server) {
      void cacheMinecraftServerFavicon(currentPresence.server).catch(() => null);
    }
  };

  const finish = (code = 0, signal = null) => {
    if (closed) return;
    closed = true;
    stopLatestLogFollower?.();
    stopLatestLogFollower = null;
    minecraftProcesses.delete(profileId);
    void setDiscordActivity({
      details: "Browsing Zero Client",
      state: "Ready to Play",
      largeImageKey: zeroClientDiscordLogoKey,
      largeImageText: "Zero Client",
    });
    appendInstallLog(launchId, {
      phase: code === 0 ? "complete" : "failed",
      message: code === 0 ? "Minecraft closed cleanly" : `Minecraft exited with code ${code}${signal ? ` (${signal})` : ""}`,
    });
    sendMinecraftLaunchUpdate(launchId, { status: "closed", code, signal, endedAt: Date.now() });
  };

  try {
    const prepared = await prepareMinecraftLaunch(payload, new AbortController().signal, (patch) => appendInstallLog(launchId, patch));
    appendInstallLog(launchId, { phase: "launching", message: `Starting Java: ${prepared.java}` });
    child = spawn(prepared.java, prepared.args, {
      cwd: prepared.cwd,
      detached: false,
      windowsHide: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const handleMinecraftLine = (phase, line) => {
      appendInstallLog(launchId, { phase, message: line });
      const parsed = parseMinecraftPresenceLine(line);
      if (parsed) publishMinecraftPresence(parsed);
    };
    attachLineReader(child.stdout, (line) => handleMinecraftLine("stdout", line));
    attachLineReader(child.stderr, (line) => handleMinecraftLine("stderr", line));
    stopLatestLogFollower = followLatestMinecraftLog(
      path.join(prepared.profileRoot || prepared.cwd, "logs", "latest.log"),
      (line) => {
        const parsed = parseMinecraftPresenceLine(line);
        if (parsed) publishMinecraftPresence(parsed);
      },
    );
    child.once("exit", finish);
    child.once("error", (error) => {
      minecraftProcesses.delete(profileId);
      appendInstallLog(launchId, { phase: "failed", message: error?.message || "Launch failed" });
      sendMinecraftLaunchUpdate(launchId, { status: "error", error: error?.message || "Launch failed" });
    });
  } catch (error) {
    stopLatestLogFollower?.();
    minecraftProcesses.delete(profileId);
    appendInstallLog(launchId, { phase: "failed", message: error?.message || "Launch failed" });
    sendMinecraftLaunchUpdate(launchId, { status: "error", error: error?.message || "Launch failed" });
    throw error;
  }

  minecraftProcesses.set(profileId, {
    launchId,
    profileId,
    profileName: profile?.name || profileId,
    startedAt,
    stop: () => {
      appendInstallLog(launchId, { phase: "stopping", message: "Stopping Minecraft" });
      if (child && !child.killed) child.kill();
      finish(0, "SIGTERM");
    },
  });
  appendInstallLog(launchId, { phase: "running", message: `${profile?.name || "Minecraft"} is running`, progress: 100 });
  publishMinecraftPresence({ mode: "running" });
  sendMinecraftLaunchUpdate(launchId, { status: "running", startedAt, profileId });
  return {
    launchId,
    startedAt,
    gameMode: currentPresence.mode,
    minecraftServer: currentPresence.mode === "multiplayer" ? currentPresence.server : null,
  };
}

function stopMinecraftProcess(_event, payload = {}) {
  const running = minecraftProcesses.get(payload.profileId);
  if (!running) return false;
  running.stop();
  return true;
}


async function importLocalModpack(_event, payload = {}) {
  const filePath = path.resolve(payload.path || "");
  if (!/\.(mrpack|zip)$/i.test(filePath)) throw new Error("Select a .mrpack or .zip file");
  const stat = await fs.stat(filePath);
  const zip = new AdmZip(filePath);
  const indexEntry = zip.getEntry("modrinth.index.json");
  const index = indexEntry ? JSON.parse(indexEntry.getData().toString("utf8")) : null;
  const profileName = safeName(index?.name || path.basename(filePath).replace(/\.(mrpack|zip)$/i, ""));
  const profileId = `import-${crypto.createHash("sha1").update(`${filePath}:${stat.size}:${stat.mtimeMs}`).digest("hex").slice(0, 18)}`;
  const profileRoot = profileRootFor(profileId);
  await fs.rm(profileRoot, { recursive: true, force: true });
  await Promise.all(["mods", "resourcepacks", "shaderpacks", "datapacks", "config", "saves"].map((directory) => fs.mkdir(path.join(profileRoot, directory), { recursive: true })));

  if (index) {
    for (const file of index.files || []) {
      if (!file.path || !file.downloads?.[0] || file.env?.client === "unsupported") continue;
      const buffer = await downloadBuffer(file.downloads[0], { file });
      await writeFileInside(profileRoot, file.path, buffer);
    }
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory) continue;
      const normalized = entry.entryName.replace(/\\/g, "/");
      const prefix = normalized.startsWith("overrides/") ? "overrides/" : normalized.startsWith("client-overrides/") ? "client-overrides/" : null;
      if (!prefix) continue;
      const relativePath = normalized.slice(prefix.length);
      if (relativePath) await writeFileInside(profileRoot, relativePath, entry.getData());
    }
  } else {
    const entries = zip.getEntries().filter((entry) => !entry.isDirectory);
    const firstSegments = new Set(entries.map((entry) => entry.entryName.replace(/\\/g, "/").split("/")[0]).filter(Boolean));
    const stripRoot = firstSegments.size === 1 ? `${[...firstSegments][0]}/` : "";
    for (const entry of entries) {
      const normalized = entry.entryName.replace(/\\/g, "/");
      const relativePath = stripRoot && normalized.startsWith(stripRoot) ? normalized.slice(stripRoot.length) : normalized;
      if (relativePath) await writeFileInside(profileRoot, relativePath, entry.getData());
    }
  }

  const dependencies = index?.dependencies || {};
  const gameVersion = dependencies.minecraft || "Unknown";
  const loaderDependency = Object.keys(dependencies).find((dependency) => dependency !== "minecraft");
  const loader = normalizeLoader(loaderDependency);
  const archiveArtwork = await archiveMetadata(filePath, "modpacks");
  const modpackItem = {
    id: `modpack:${profileId}`,
    name: profileName,
    author: "Imported",
    description: index?.summary || `Imported from ${filePath}`,
    tags: ["modpack", index ? "mrpack" : "zip"],
    iconText: profileName.slice(0, 2).toUpperCase(),
    iconBg: "#c71825",
    installed: true,
    iconUrl: null,
    cachedIconPath: archiveArtwork.cachedIconPath || await directoryIcon(profileRoot, "modpacks"),
    localIconPath: archiveArtwork.cachedIconPath || null,
    remoteIconUrl: null,
    modrinthProjectId: null,
    sourcePath: filePath,
    contentType: "modpacks",
    fallbackType: "modpacks",
  };
  const content = await scanProfileContent(profileRoot, profileName, modpackItem);
  const profile = {
    name: profileName,
    version: gameVersion,
    loader,
    java: javaForMinecraft(gameVersion),
    memory: "4.0GB",
    performancePack: loader !== "Vanilla",
    lastPlayed: "Never",
  };
  return { profileId, profile, content, path: profileRoot };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: "#070809",
    title: "ZeroClient",
    icon: appIconPath,
    show: false,
    frame: false,
    titleBarStyle: "hidden",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    console.error(`[electron] Main-frame load failed: ${errorCode} ${errorDescription} ${validatedURL}`);
  });
  mainWindow.webContents.on("did-finish-load", () => {
    console.log(`[electron] Renderer loaded successfully: ${mainWindow.webContents.getURL()}`);
  });
  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    console.error("[electron] Renderer process exited:", details);
  });

  if (useRendererServer) {
    console.log(`[electron] Loading renderer server: ${rendererUrl}`);
    let attempts = 0;
    const loadRenderer = async () => {
      try {
        await mainWindow.loadURL(rendererUrl);
      } catch (error) {
        attempts += 1;
        console.error(`[electron] Renderer load failed (${attempts}/20):`, error?.message || error);
        if (!mainWindow.isDestroyed() && attempts < 20) {
          setTimeout(loadRenderer, 500);
        }
      }
    };
    void loadRenderer();
  } else {
    console.log("[electron] Loading packaged renderer from the private loopback server.");
    void mainWindow.loadURL(packagedRendererOrigin);
  }
}

app.whenReady().then(async () => {
  app.setAppUserModelId("com.zeroclient.launcher");
  ipcMain.handle("window:minimize", () => mainWindow?.minimize());
  ipcMain.handle("window:maximize", () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle("window:close", () => mainWindow?.close());
  ipcMain.handle("logsWindow:minimize", () => installLogWindow?.minimize());
  ipcMain.handle("logsWindow:maximize", () => {
    if (!installLogWindow) return;
    if (installLogWindow.isMaximized()) installLogWindow.unmaximize();
    else installLogWindow.maximize();
  });
  ipcMain.handle("logsWindow:close", () => installLogWindow?.close());
  ipcMain.handle("logsWindow:openLogsFolder", async () => {
    const target = activeLogProfileId ? path.join(profileRootFor(activeLogProfileId), "logs") : path.join(app.getPath("userData"), "logs");
    await fs.mkdir(target, { recursive: true });
    return shell.openPath(target);
  });
  ipcMain.handle("logsWindow:focusMainSettings", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.show();
    mainWindow.focus();
    const target = useRendererServer ? `${rendererUrl.replace(/\/$/, "")}/settings` : null;
    if (target) void mainWindow.loadURL(target);
    return true;
  });
  ipcMain.handle("logsWindow:closeGame", () => {
    if (!activeLogProfileId) return false;
    return stopMinecraftProcess(null, { profileId: activeLogProfileId });
  });
  ipcMain.handle("store:read", () => readJsonStore());
  ipcMain.handle("store:write", (_event, data) => writeJsonStore(data));
  ipcMain.handle("auth:readSession", () => readAuthSession());
  ipcMain.handle("auth:writeSession", (_event, data) => writeAuthSession(data));
  ipcMain.handle("auth:clearSession", () => clearAuthSession());
  ipcMain.handle("dialog:pickFile", async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title || "Select file",
      properties: ["openFile"],
      filters: options.filters || [{ name: "All files", extensions: ["*"] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const stat = await fs.stat(filePath);
    return { path: filePath, name: path.basename(filePath), size: stat.size };
  });
  ipcMain.handle("dialog:pickFolder", async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title || "Select folder",
      properties: ["openDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    return { path: folderPath, name: path.basename(folderPath) };
  });
  ipcMain.handle("path:open", (_event, targetPath) => shell.openPath(targetPath));
  ipcMain.handle("path:showItem", (_event, targetPath) => {
    shell.showItemInFolder(targetPath);
    return true;
  });
  ipcMain.handle("profile:ensureFolders", async (_event, profileId) => {
    const root = profileRootFor(profileId);
    await Promise.all(["mods", "resourcepacks", "shaderpacks", "datapacks", "config", "saves"].map((dir) => fs.mkdir(path.join(root, dir), { recursive: true })));
    return { path: root };
  });
  ipcMain.handle("profile:scanContent", scanProfileById);
  ipcMain.handle("profile:importModpack", importLocalModpack);
  ipcMain.handle("profile:deleteFiles", deleteProfileFiles);
  ipcMain.handle("content:resolveIcon", resolveContentIcon);
  ipcMain.handle("modrinth:installContent", installModrinthContent);
  ipcMain.handle("modrinth:uninstallContent", uninstallModrinthContent);
  ipcMain.handle("modrinth:cancelContentInstall", (_event, installId) => {
    const controller = contentInstallControllers.get(installId);
    if (!controller) return false;
    controller.abort();
    return true;
  });
  ipcMain.handle("minecraft:installVersion", installMinecraftVersion);
  ipcMain.handle("minecraft:getInstallation", getMinecraftInstallation);
  ipcMain.handle("minecraft:launch", launchMinecraftProcess);
  ipcMain.handle("minecraft:stop", stopMinecraftProcess);
  ipcMain.handle("minecraft:cancelInstall", (_event, installId) => {
    const controller = minecraftInstallControllers.get(installId);
    if (!controller) return false;
    controller.abort();
    return true;
  });
  ipcMain.handle("desktop:downloadFile", (_event, payload) => downloadToFile(payload));
  ipcMain.handle("desktop:cancelDownload", (_event, downloadId) => {
    const controller = downloadControllers.get(downloadId);
    if (!controller) return false;
    controller.abort();
    downloadControllers.delete(downloadId);
    sendDownloadProgress(downloadId, { phase: "cancelled", message: "Download cancelled" });
    return true;
  });
  ipcMain.handle("modrinth:installModpack", installModpack);
  ipcMain.handle("modrinth:cancelInstall", (_event, installId) => {
    const controller = installControllers.get(installId);
    if (!controller) return false;
    controller.abort();
    installControllers.delete(installId);
    sendInstallProgress(installId, { phase: "cancelled", message: "Install cancelled", logs: ["Install cancelled"] });
    return true;
  });
  ipcMain.handle("discord:setEnabled", (_event, enabled) => setDiscordEnabled(enabled));
  ipcMain.handle("discord:updateActivity", (_event, payload) => {
    if (minecraftProcesses.size > 0) return true;
    return setDiscordActivity(payload);
  });
  ipcMain.handle("discord:clearActivity", () => clearDiscordActivity());
  ipcMain.handle("desktop:notify", (_event, payload = {}) => {
    if (!Notification.isSupported()) return false;
    const notification = new Notification({
      title: String(payload.title || "ZeroClient").slice(0, 100),
      body: String(payload.body || "").slice(0, 300),
      silent: Boolean(payload.silent),
      icon: path.join(rendererAssetRoot, "pera", "logo-exports", "zero-logo-256.png"),
    });
    notification.on("click", () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    notification.show();
    return true;
  });
  if (!useRendererServer) {
    const packagedRenderer = await startPackagedRendererServer(path.join(__dirname, "..", "out"));
    packagedRendererServer = packagedRenderer.server;
    packagedRendererOrigin = packagedRenderer.origin;
  }
  void ensureLauncherFolders();
  createWindow();
  setTimeout(startLauncherHeartbeat, 3_000);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  packagedRendererServer?.close();
  packagedRendererServer = null;
  packagedRendererOrigin = null;
  discordAppQuitting = true;
  clearDiscordReconnectTimer();
  void clearDiscordActivity();
  const client = discordClient;
  const wasReady = discordReady;
  discordClient = null;
  discordReady = false;
  destroyDiscordClientSafely(client, wasReady);
});
