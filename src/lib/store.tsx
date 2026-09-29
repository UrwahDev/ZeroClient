"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getActiveUploadedSkin } from "./skin-resolver";
import { hasSupabaseConfig, supabaseClient, withExpiry, type PresencePayload, type PresenceStatus, type SocialFriend, type SocialProfile, type SupabaseSession } from "./supabase-client";
import type { Account, DiscoverItem, InstallStatus, ModrinthInstallRecord, NewsItem, PartnerServer, Profile, ProfileContentItem, ProfileContentSection, SavedSkin, SkinPaletteId, ToastData } from "./types";
import { uid } from "./utils";

export interface SettingsState {
  hideCharacter: boolean;
  discordPresence: boolean;
  javaRuntimeId: string;
  jvmArgs: string;
  memoryGB: number;
  downloads: number;
  showSnapshots: boolean;
  closeAfterLaunch: boolean;
  microphoneDeviceId: string;
  outputDeviceId: string;
  cameraDeviceId: string;
  microphoneVolume: number;
  speakerVolume: number;
  notifyFriendRequests: boolean;
  notifyMessages: boolean;
  notifyCalls: boolean;
  notificationSounds: boolean;
  desktopNotifications: boolean;
}

interface LaunchState {
  status: "idle" | "preparing" | "downloading" | "verifying" | "launching" | "running" | "ready" | "error" | "cancelled";
  progress: number;
  step: string;
  installId?: string;
  launchId?: string;
  startedAt?: number;
  minecraftServer?: string | null;
  gameMode?: "running" | "singleplayer" | "multiplayer";
  error?: string;
}

interface PersistedState {
  accounts?: Account[];
  profiles?: Profile[];
  profileContent?: Record<string, Partial<Record<ProfileContentSection, ProfileContentItem[]>>>;
  modrinthInstalls?: Record<string, ModrinthInstallRecord>;
  settings?: Partial<SettingsState>;
  skins?: SavedSkin[];
}

interface AppContextValue {
  authLoading: boolean;
  authBusy: boolean;
  authError: string;
  authSession: SupabaseSession | null;
  socialProfile: SocialProfile | null;
  socialFriends: SocialFriend[];
  socialPresence: Record<string, PresencePayload>;
  onlineUserCount: number | null;
  supabaseConfigured: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSocialFriends: () => Promise<void>;

  profiles: Profile[];
  activeProfile: Profile;
  setActiveProfile: (id: string) => void;
  addProfile: (p: Omit<Profile, "id" | "active">, preferredId?: string) => string;
  updateProfile: (id: string, patch: Partial<Omit<Profile, "id" | "active">>) => void;
  deleteProfile: (id: string) => void;
  profileContent: Record<string, Partial<Record<ProfileContentSection, ProfileContentItem[]>>>;
  setProfileContent: (profileId: string, content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>) => void;
  modrinthInstalls: Record<string, ModrinthInstallRecord>;
  setModrinthInstall: (installId: string, record: ModrinthInstallRecord | ((prev?: ModrinthInstallRecord) => ModrinthInstallRecord)) => void;
  clearModrinthProjectInstalls: (projectId: string, exceptInstallId?: string) => void;

  accounts: Account[];
  activeAccount: Account;
  setActiveAccount: (id: string) => void;
  addAccount: (username: string, type: Account["type"], skin?: Pick<Account, "uuid" | "skinUrl" | "skinModel">, skinChecked?: boolean) => void;
  removeAccount: (id: string) => void;

  skins: SavedSkin[];
  selectedSkin: SavedSkin;
  selectSkin: (id: string) => void;
  addSkin: (name: string, palette: SkinPaletteId, textureUrl?: string, model?: SavedSkin["model"]) => void;
  removeSkin: (id: string) => void;
  renameSkin: (id: string, name: string) => void;

  servers: PartnerServer[];
  news: NewsItem[];
  favoriteServers: Set<string>;
  toggleServerFavorite: (id: string) => void;

  discoverItems: DiscoverItem[];
  installStatus: Record<string, InstallStatus>;
  installProgress: Record<string, number>;
  installItem: (id: string) => void;
  uninstallItem: (id: string) => void;
  discoverFavorites: Set<string>;
  toggleDiscoverFavorite: (id: string) => void;

  settings: SettingsState;
  updateSettings: (patch: Partial<SettingsState>) => void;

  launch: LaunchState;
  startLaunch: () => void;
  cancelLaunch: () => void;

  toasts: ToastData[];
  pushToast: (t: Omit<ToastData, "id">) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_SETTINGS: SettingsState = {
  hideCharacter: false,
  discordPresence: true,
  javaRuntimeId: "bundled-25",
  jvmArgs: "-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCCountTarget=4",
  memoryGB: 4,
  downloads: 6,
  showSnapshots: false,
  closeAfterLaunch: false,
  microphoneDeviceId: "",
  outputDeviceId: "",
  cameraDeviceId: "",
  microphoneVolume: 100,
  speakerVolume: 100,
  notifyFriendRequests: true,
  notifyMessages: true,
  notifyCalls: true,
  notificationSounds: true,
  desktopNotifications: true,
};

const DEFAULT_PROFILE: Profile = {
  id: "default-vanilla",
  name: "Vanilla",
  version: "1.21.1",
  loader: "Vanilla",
  java: "Auto",
  memory: "4 GB",
  active: true,
  performancePack: false,
  lastPlayed: "Never",
};
const DEFAULT_ACCOUNT: Account = { id: "local-player", username: "Player", type: "offline", online: false, added: "", active: true, skinChecked: false };
const DEFAULT_SKIN: SavedSkin = { id: "default-steve", name: "Steve", palette: "steve", selected: true, addedAt: "" };

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

function loadStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function dedupeProfiles(value: unknown): Profile[] {
  const list = Array.isArray(value) && value.length > 0 ? value as Profile[] : [DEFAULT_PROFILE];
  const seen = new Set<string>();
  const result: Profile[] = [];
  for (const profile of list) {
    if (!profile || typeof profile.id !== "string") continue;
    if (seen.has(profile.id)) continue;
    seen.add(profile.id);
    result.push(profile);
  }
  if (result.length === 0) return [DEFAULT_PROFILE];
  const hasActive = result.some((profile) => profile.active);
  return hasActive || result.length === 0 ? result : [{ ...result[0], active: true }, ...result.slice(1)];
}

function normalizeAccounts(value: unknown): Account[] {
  const raw = Array.isArray(value)
    ? value
      .filter((account): account is Account => !!account && typeof account.id === "string" && typeof account.username === "string")
      .map((account) => account.type === "offline" && !account.uuid ? { ...account, skinUrl: undefined, skinModel: undefined, skinChecked: account.skinChecked ?? false } : account)
    : [];
  const seen = new Set<string>();
  const list: Account[] = [];
  for (const account of raw) {
    if (seen.has(account.id)) continue;
    seen.add(account.id);
    list.push(account);
  }
  if (list.length === 0) return [DEFAULT_ACCOUNT];
  return list.some((account) => account.active)
    ? list
    : [{ ...list[0], active: true }, ...list.slice(1)];
}

function normalizeSkins(value: unknown): SavedSkin[] {
  const list = Array.isArray(value)
    ? value.filter((skin): skin is SavedSkin => !!skin && typeof skin.id === "string" && typeof skin.name === "string")
    : [];
  if (list.length === 0) return [DEFAULT_SKIN];
  return list.some((skin) => skin.selected)
    ? list
    : [{ ...list[0], selected: true }, ...list.slice(1)];
}

function normalizeRecord<T>(value: unknown, fallback: T): T {
  return value && typeof value === "object" && !Array.isArray(value) ? value as T : fallback;
}

function presenceStatusForLaunch(launch: LaunchState): PresenceStatus {
  return launch.status === "running" ? "playing" : "launcher";
}

function presenceMessage(status: PresenceStatus, activeProfile: Profile, launch: LaunchState) {
  if (status === "playing" && launch.gameMode === "multiplayer" && launch.minecraftServer) return `Playing ${launch.minecraftServer}`;
  if (status === "playing" && launch.gameMode === "singleplayer") return "Playing Singleplayer";
  if (status === "playing") return `Playing Minecraft ${activeProfile.version}`;
  if (status === "launcher") return "In Launcher";
  if (status === "online") return "Online";
  return "Offline";
}

function discordDetailsForLaunch(launch: LaunchState, activeProfile: Profile) {
  if (launch.status === "running") return "Playing Minecraft";
  if (launch.status === "launching") return "Launching Minecraft";
  if (launch.status === "preparing" || launch.status === "downloading" || launch.status === "verifying") return "Preparing Minecraft";
  if (launch.status === "error") return "Launch failed";
  return "Browsing Zero Client";
}

function discordStateForLaunch(launch: LaunchState, activeProfile: Profile) {
  const loader = activeProfile.loader ? activeProfile.loader[0]?.toUpperCase() + activeProfile.loader.slice(1) : "Minecraft";
  if (launch.status === "running" || launch.status === "launching") return `On Minecraft ${activeProfile.version}`;
  if (launch.status === "preparing" || launch.status === "downloading" || launch.status === "verifying") return `${activeProfile.name} • ${loader}`;
  return "Ready to Play";
}

async function readPersistedAuthSession(): Promise<SupabaseSession | null> {
  if (typeof window === "undefined") return null;
  if (window.peraDesktop?.authSessionRead) return window.peraDesktop.authSessionRead<SupabaseSession>();
  try {
    const raw = window.localStorage.getItem("zc-auth-session");
    return raw ? JSON.parse(raw) as SupabaseSession : null;
  } catch {
    return null;
  }
}

async function writePersistedAuthSession(session: SupabaseSession) {
  if (window.peraDesktop?.authSessionWrite) {
    await window.peraDesktop.authSessionWrite(session);
    return;
  }
  window.localStorage.setItem("zc-auth-session", JSON.stringify(session));
}

async function clearPersistedAuthSession() {
  if (window.peraDesktop?.authSessionClear) {
    await window.peraDesktop.authSessionClear();
    return;
  }
  window.localStorage.removeItem("zc-auth-session");
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSession, setAuthSession] = useState<SupabaseSession | null>(null);
  const [socialProfile, setSocialProfile] = useState<SocialProfile | null>(null);
  const [socialFriends, setSocialFriends] = useState<SocialFriend[]>([]);
  const [socialPresence, setSocialPresence] = useState<Record<string, PresencePayload>>({});
  const [onlineUserCount, setOnlineUserCount] = useState<number | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>(() => dedupeProfiles(loadStored("fc-profiles", [DEFAULT_PROFILE])));
  const [profileContent, setProfileContentState] = useState<Record<string, Partial<Record<ProfileContentSection, ProfileContentItem[]>>>>(() => normalizeRecord(loadStored("fc-profile-content", {}), {}));
  const [modrinthInstalls, setModrinthInstalls] = useState<Record<string, ModrinthInstallRecord>>(() => normalizeRecord(loadStored("fc-modrinth-installs", {}), {}));
  const [accounts, setAccounts] = useState<Account[]>(() => normalizeAccounts(loadStored("fc-accounts", [DEFAULT_ACCOUNT])));
  const [skins, setSkins] = useState<SavedSkin[]>(() => normalizeSkins(loadStored("fc-skins", [DEFAULT_SKIN])));
  const [favoriteServers, setFavoriteServers] = useState<Set<string>>(() => new Set());
  const [installStatus, setInstallStatus] = useState<Record<string, InstallStatus>>({});
  const [installProgress, setInstallProgress] = useState<Record<string, number>>({});
  const [discoverFavorites, setDiscoverFavorites] = useState<Set<string>>(() => new Set());
  const [settings, setSettings] = useState<SettingsState>(() => load("fc-settings", DEFAULT_SETTINGS));
  const [remoteServers, setRemoteServers] = useState<PartnerServer[] | null>(null);
  const [remoteNews, setRemoteNews] = useState<NewsItem[] | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const [launch, setLaunch] = useState<LaunchState>({ status: "idle", progress: 0, step: "" });
  const authAccessToken = authSession?.access_token;
  const timers = useRef<number[]>([]);
  const desktopStoreReady = useRef(false);
  const activeMinecraftInstall = useRef<string | null>(null);
  const activeMinecraftLaunch = useRef<{ launchId: string; profileId: string } | null>(null);
  const javaInstallToast = useRef<string | null>(null);
  const socialSkinSyncKey = useRef<string>("");
  const currentPresence = useRef<PresencePayload | null>(null);
  const presenceSessionId = useRef(crypto.randomUUID());

  const pushToast = useCallback((t: Omit<ToastData, "id">) => {
    const id = uid("toast");
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3600);
    timers.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const persistSession = useCallback(async (session: SupabaseSession) => {
    const expiringSession = withExpiry(session);
    setAuthSession(expiringSession);
    await writePersistedAuthSession(expiringSession);
    return expiringSession;
  }, []);

  const loadProfileForSession = useCallback(async (session: SupabaseSession, username?: string) => {
    const userId = session.user?.id;
    if (!userId) throw new Error("Supabase session is missing the user id.");
    let profile = await supabaseClient.getProfile(session.access_token, userId);
    if (!profile && username) profile = await supabaseClient.createProfile(session.access_token, userId, username);
    setSocialProfile(profile);
    if (profile?.username) {
      const socialAccountId = `social-${profile.id}`;
      setAccounts((prev) => normalizeAccounts([
        { id: socialAccountId, username: profile.username, type: "offline", online: true, added: new Date().toLocaleDateString("en-GB"), active: true, skinChecked: true },
        ...prev.filter((account) => account.id !== socialAccountId).map((account) => ({ ...account, active: false })),
      ]));
    }
    return profile;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError("");
    try {
      const session = await persistSession(await supabaseClient.signIn(email, password));
      await loadProfileForSession(session);
      pushToast({ kind: "success", title: "Logged in", description: "Your PeraClient session is ready." });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Login failed.");
    } finally {
      setAuthBusy(false);
    }
  }, [loadProfileForSession, persistSession, pushToast]);

  const register = useCallback(async (username: string, email: string, password: string) => {
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = await supabaseClient.signUp(email, password, username);
      if (!result.access_token || !result.refresh_token) {
        setAuthError("Account created. Check your email to verify before logging in.");
        return;
      }
      const session = await persistSession(withExpiry(result as SupabaseSession));
      await loadProfileForSession(session, username);
      pushToast({ kind: "success", title: "Account created", description: `${username} is ready.` });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Registration failed.");
    } finally {
      setAuthBusy(false);
    }
  }, [loadProfileForSession, persistSession, pushToast]);

  const requestPasswordReset = useCallback(async (email: string) => {
    setAuthBusy(true);
    setAuthError("");
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : undefined;
      await supabaseClient.sendPasswordResetEmail(email, origin ? `${origin}/reset-password` : undefined);
      pushToast({ kind: "success", title: "Reset email sent", description: "If an account exists for this email, a password reset link has been sent." });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not send password reset email.");
    } finally {
      setAuthBusy(false);
    }
  }, [pushToast]);

  const logout = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (authSession?.access_token) {
        await supabaseClient.removePresenceSession(authSession.access_token, presenceSessionId.current).catch(() => {});
      }
      if (authSession?.access_token) await supabaseClient.signOut(authSession.access_token).catch(() => {});
      await clearPersistedAuthSession();
      setAuthSession(null);
      setSocialProfile(null);
      setSocialFriends([]);
      setSocialPresence({});
      pushToast({ kind: "success", title: "Logged out", description: "Your secure session was cleared." });
    } finally {
      setAuthBusy(false);
    }
  }, [authSession?.access_token, pushToast]);

  const refreshSocialFriends = useCallback(async () => {
    if (!authAccessToken) {
      setSocialFriends([]);
      return;
    }
    const friends = await supabaseClient.getFriends(authAccessToken);
    setSocialFriends(friends);
  }, [authAccessToken]);

  const activeProfile = useMemo(() => profiles.find((p) => p.active) ?? profiles[0] ?? DEFAULT_PROFILE, [profiles]);
  const activeAccount = useMemo(() => accounts.find((a) => a.active) ?? accounts[0] ?? DEFAULT_ACCOUNT, [accounts]);
  const selectedSkin = useMemo(() => skins.find((s) => s.selected) ?? skins[0] ?? DEFAULT_SKIN, [skins]);
  const activeUploadedSkin = useMemo(() => getActiveUploadedSkin(skins, selectedSkin), [selectedSkin, skins]);
  const mergedSocialFriends = useMemo(() => socialFriends.map((friend) => {
    const live = socialPresence[friend.user_id];
    return live ? {
      ...friend,
      presence_status: live.status,
      status_message: live.status_message,
      minecraft_version: live.minecraft_version ?? null,
      minecraft_server: live.minecraft_server ?? null,
      last_seen: live.last_seen,
    } : friend;
  }), [socialFriends, socialPresence]);

  const buildPresencePayload = useCallback((statusOverride?: PresenceStatus): PresencePayload | null => {
    const userId = authSession?.user?.id;
    if (!userId || !socialProfile) return null;
    const status = statusOverride ?? presenceStatusForLaunch(launch);
    return {
      user_id: userId,
      session_id: presenceSessionId.current,
      username: socialProfile.username,
      status,
      status_message: presenceMessage(status, activeProfile, launch),
      minecraft_version: status === "playing" ? activeProfile.version : null,
      minecraft_server: status === "playing" ? launch.minecraftServer ?? null : null,
      last_seen: new Date().toISOString(),
    };
  }, [activeProfile, authSession?.user?.id, launch, socialProfile]);

  const publishPresence = useCallback(async (payload: PresencePayload, durable = true) => {
    currentPresence.current = payload;
    setSocialPresence((prev) => ({ ...prev, [payload.user_id]: payload }));
    if (!durable || !authAccessToken) return;
    await supabaseClient.updatePresenceSession(authAccessToken, payload).catch(() => {});
  }, [authAccessToken]);

  useEffect(() => {
    const userId = authSession?.user?.id;
    if (!authAccessToken || !userId || !socialProfile) return;
    const initial: PresencePayload = {
      user_id: userId,
      session_id: presenceSessionId.current,
      username: socialProfile.username,
      status: presenceStatusForLaunch(launch),
      status_message: presenceMessage(presenceStatusForLaunch(launch), activeProfile, launch),
      minecraft_version: launch.status === "running" ? activeProfile.version : null,
      minecraft_server: launch.status === "running" ? launch.minecraftServer ?? null : null,
      last_seen: new Date().toISOString(),
    };
    const initialTimer = window.setTimeout(() => void publishPresence(initial), 0);

    const heartbeat = window.setInterval(() => {
      const current = currentPresence.current ?? initial;
      void publishPresence({ ...current, last_seen: new Date().toISOString() });
    }, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        const current = currentPresence.current ?? initial;
        void publishPresence({ ...current, last_seen: new Date().toISOString() });
      }
    };
    const removeSession = () => {
      void supabaseClient.removePresenceSession(authAccessToken, presenceSessionId.current).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", removeSession);
    return () => {
      window.clearInterval(heartbeat);
      window.clearTimeout(initialTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", removeSession);
      removeSession();
    };
    // Reconnect only when the authenticated social identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authAccessToken, authSession?.user?.id, socialProfile?.id, socialProfile?.username]);

  useEffect(() => {
    const payload = buildPresencePayload();
    if (!payload) return;
    const previous = currentPresence.current;
    if (
      previous?.status === payload.status &&
      previous.status_message === payload.status_message &&
      previous.minecraft_version === payload.minecraft_version &&
      previous.minecraft_server === payload.minecraft_server
    ) return;
    void publishPresence(payload);
  }, [buildPresencePayload, publishPresence]);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      if (!hasSupabaseConfig()) {
        setAuthLoading(false);
        return;
      }
      try {
        const saved = await readPersistedAuthSession();
        if (!saved?.refresh_token || cancelled) return;
        const now = Math.floor(Date.now() / 1000);
        const session = saved.expires_at && saved.expires_at > now + 90
          ? saved
          : await persistSession(await supabaseClient.refresh(saved.refresh_token));
        if (cancelled) return;
        setAuthSession(session);
        await loadProfileForSession(session);
      } catch {
        await clearPersistedAuthSession();
        if (!cancelled) {
          setAuthSession(null);
          setSocialProfile(null);
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    };
    void restore();
    return () => { cancelled = true; };
  }, [loadProfileForSession, persistSession]);

  useEffect(() => {
    if (!authSession?.refresh_token) return;
    const interval = window.setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      if (!authSession.expires_at || authSession.expires_at > now + 180) return;
      void supabaseClient.refresh(authSession.refresh_token)
        .then((session) => persistSession(session))
        .catch(() => clearPersistedAuthSession().then(() => setAuthSession(null)));
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [authSession?.expires_at, authSession?.refresh_token, persistSession]);

  useEffect(() => {
    if (!authAccessToken) return;
    const initial = window.setTimeout(() => void refreshSocialFriends().catch(() => {}), 0);
    const interval = window.setInterval(() => void refreshSocialFriends().catch(() => {}), 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [authAccessToken, refreshSocialFriends]);

  useEffect(() => {
    if (!authAccessToken) return;
    let cancelled = false;
    const refreshOnlineCount = async () => {
      try {
        const count = await supabaseClient.getLauncherOnlineCount(authAccessToken);
        if (!cancelled) setOnlineUserCount(count);
      } catch {
        if (!cancelled) setOnlineUserCount(null);
      }
    };
    void refreshOnlineCount();
    const interval = window.setInterval(() => void refreshOnlineCount(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [authAccessToken]);

  useEffect(() => {
    const userId = authSession?.user?.id;
    if (!authAccessToken || !userId) return;
    const channel = supabaseClient.createSocialRealtimeChannel(authAccessToken, userId, (event) => {
      if (event.table === "friend_requests" && event.eventType === "INSERT" && event.new.receiver_id === userId) {
        if (settings.notifyFriendRequests) pushToast({ kind: "info", title: "New friend request", description: "Open Social → Requests to respond." });
        if (settings.notifyFriendRequests && settings.desktopNotifications) {
          void window.peraDesktop?.showDesktopNotification?.({ title: "New friend request", body: "Open ZeroClient Social to respond.", silent: !settings.notificationSounds });
        }
      }
      if (event.table === "friendships" || event.table === "blocks" || event.table === "presence_sessions") {
        void refreshSocialFriends().catch(() => {});
      }
    });
    return () => { void channel?.cleanup(); };
  }, [authAccessToken, authSession?.user?.id, pushToast, refreshSocialFriends, settings.desktopNotifications, settings.notificationSounds, settings.notifyFriendRequests]);

  useEffect(() => {
    const desktop = window.peraDesktop;
    if (!desktop) return;
    let cancelled = false;
    desktop.storeRead<PersistedState>().then((state) => {
      if (cancelled) return;
      if (state?.accounts) setAccounts(normalizeAccounts(state.accounts));
      if (state?.profiles) setProfiles(dedupeProfiles(state.profiles));
      if (state?.profileContent) setProfileContentState(normalizeRecord(state.profileContent, {}));
      if (state?.modrinthInstalls) setModrinthInstalls(normalizeRecord(state.modrinthInstalls, {}));
      if (state?.skins) setSkins(normalizeSkins(state.skins));
      if (state?.settings) setSettings((prev) => ({ ...prev, ...state.settings }));
    }).finally(() => {
      if (!cancelled) desktopStoreReady.current = true;
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const desktop = window.peraDesktop;
    if (!desktop || !desktopStoreReady.current) return;
    void desktop.storeWrite({ accounts, profiles, profileContent, modrinthInstalls, settings, skins } satisfies PersistedState);
  }, [accounts, modrinthInstalls, profileContent, profiles, settings, skins]);

  useEffect(() => {
    if (window.peraDesktop) return;
    try {
      window.localStorage.setItem("fc-settings", JSON.stringify(settings));
    } catch {
      /* noop */
    }
  }, [settings]);

  useEffect(() => {
    const desktop = window.peraDesktop;
    if (!desktop?.setDiscordPresenceEnabled || !desktop.updateDiscordActivity || !desktop.clearDiscordActivity) return;
    if (!settings.discordPresence) {
      void desktop.setDiscordPresenceEnabled(false);
      void desktop.clearDiscordActivity();
      return;
    }

    const activity = {
      details: discordDetailsForLaunch(launch, activeProfile),
      state: discordStateForLaunch(launch, activeProfile),
      startTimestamp: launch.startedAt ?? Date.now(),
      largeImageKey: "discord-rich-presence-512",
      largeImageText: "Zero Client",
      smallImageText: "Zero Client",
    };

    void desktop.setDiscordPresenceEnabled(true).then(() => desktop.updateDiscordActivity(activity)).catch(() => false);
  }, [activeProfile, launch, settings.discordPresence]);

  useEffect(() => {
    if (window.peraDesktop) return;
    try {
      window.localStorage.setItem("fc-profiles", JSON.stringify(profiles));
      window.localStorage.setItem("fc-profile-content", JSON.stringify(profileContent));
      window.localStorage.setItem("fc-modrinth-installs", JSON.stringify(modrinthInstalls));
      window.localStorage.setItem("fc-skins", JSON.stringify(skins));
      window.localStorage.setItem("fc-accounts", JSON.stringify(accounts));
    } catch {
      /* noop */
    }
  }, [accounts, modrinthInstalls, profileContent, profiles, skins]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    let cancelled = false;
    const loadAdminContent = async () => {
      try {
        const [serversResponse, announcementsResponse] = await Promise.all([
          fetch("/api/admin/partner-servers"),
          fetch("/api/admin/announcements"),
        ]);
        const [serversJson, announcementsJson] = await Promise.all([serversResponse.json(), announcementsResponse.json()]);
        if (cancelled) return;
        const servers = Array.isArray(serversJson.servers)
          ? serversJson.servers.map((server: Record<string, unknown>, index: number): PartnerServer => ({
            id: String(server.id || `remote-server-${index}`),
            name: String(server.name || "Partner Server"),
            address: String(server.ip_address || server.address || ""),
            players: Number(server.players || 0),
            maxPlayers: Number(server.max_players || server.maxPlayers || 1000),
            online: server.online !== false,
            category: "SMP",
            featured: index === 0,
            accent: "#c71825",
            motd: String(server.description || "Partnered ZeroClient server."),
            description: String(server.description || "Partnered ZeroClient server."),
            logoUrl: typeof server.icon_url === "string" ? server.icon_url : undefined,
            backgroundUrl: typeof server.background_url === "string" ? server.background_url : undefined,
          }))
          : [];
        const announcements = Array.isArray(announcementsJson.announcements)
          ? announcementsJson.announcements.map((item: Record<string, unknown>, index: number): NewsItem => ({
            id: String(item.id || `announcement-${index}`),
            title: String(item.title || "Announcement").toUpperCase(),
            subtitle: String(item.content || ""),
            image: typeof item.image_url === "string" && item.image_url
              ? item.image_url
              : index % 2 === 0 ? "/images/news-cosmetics-superheroes.jpg" : "/images/news-giveaways.png",
            tag: "Announcement",
            date: item.created_at ? new Date(String(item.created_at)).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Live",
          }))
          : [];
        if (servers.length) setRemoteServers(servers);
        setRemoteNews(announcements);
      } catch {
        /* keep bundled fallback content */
      }
    };
    void loadAdminContent();
    const interval = window.setInterval(() => void loadAdminContent(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const pending = accounts.filter((account) => !account.skinChecked).slice(0, 4);
    if (pending.length === 0) return;
    let cancelled = false;
    pending.forEach((account) => {
      fetch(`/api/minecraft/profile?${new URLSearchParams({ username: account.username }).toString()}`)
        .then((response) => response.ok ? response.json() : null)
        .then((profile: { found?: boolean; username?: string; uuid?: string; skinUrl?: string | null; model?: Account["skinModel"] } | null) => {
          if (cancelled) return;
          setAccounts((prev) => prev.map((entry) => entry.id === account.id ? {
            ...entry,
            username: profile?.username ?? entry.username,
            uuid: profile?.found ? profile.uuid : undefined,
            skinUrl: profile?.found ? profile.skinUrl ?? undefined : undefined,
            skinModel: profile?.found ? profile.model : undefined,
            skinChecked: true,
          } : entry));
        })
        .catch(() => {
          // Temporary Mojang/network failure is not the same as "profile not found".
          // Leave skinChecked false so a later app session or account refresh can retry.
        });
    });
    return () => { cancelled = true; };
  }, [accounts]);

  useEffect(() => {
    const userId = authSession?.user?.id;
    if (!authAccessToken || !userId || !socialProfile) return;
    const key = activeUploadedSkin?.textureUrl
      ? `${userId}:${activeUploadedSkin.id}:${activeUploadedSkin.textureUrl.slice(0, 80)}`
      : `${userId}:none`;
    if (socialSkinSyncKey.current === key) return;
    socialSkinSyncKey.current = key;
    void (async () => {
      try {
        const updated = activeUploadedSkin?.textureUrl
          ? await supabaseClient.uploadActiveSocialSkin(authAccessToken, userId, activeUploadedSkin).then(() => supabaseClient.getProfile(authAccessToken, userId))
          : await supabaseClient.updateProfileAvatar(authAccessToken, userId, null);
        if (updated) setSocialProfile(updated);
        await refreshSocialFriends().catch(() => {});
      } catch (error) {
        socialSkinSyncKey.current = "";
        pushToast({ kind: "warning", title: "Skin sync failed", description: error instanceof Error ? error.message : "Your social avatar will use the default head until sync works." });
      }
    })();
  }, [activeUploadedSkin, authAccessToken, authSession?.user?.id, pushToast, refreshSocialFriends, socialProfile]);

  useEffect(() => {
    if (!window.peraDesktop?.getMinecraftInstallation || activeMinecraftInstall.current) return;
    let cancelled = false;
    window.peraDesktop.getMinecraftInstallation<{ ready?: boolean }>({ profileId: activeProfile.id, versionId: activeProfile.version })
      .then((installation) => {
        if (cancelled || activeMinecraftInstall.current) return;
        setLaunch(installation?.ready
          ? { status: "ready", progress: 100, step: `${activeProfile.loader} ${activeProfile.version} ready` }
          : { status: "idle", progress: 0, step: "" });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeProfile.id, activeProfile.loader, activeProfile.version]);

  useEffect(() => {
    if (!window.peraDesktop?.onMinecraftInstallProgress) return;
    return window.peraDesktop.onMinecraftInstallProgress((update) => {
      if (!activeMinecraftInstall.current || update.installId !== activeMinecraftInstall.current) return;
      const phase = update.phase;
      if (phase === "failed") {
        javaInstallToast.current = null;
        setLaunch({ status: "error", progress: 0, step: "Installation failed", installId: update.installId, error: update.error });
        return;
      }
      if (phase === "cancelled") {
        javaInstallToast.current = null;
        setLaunch({ status: "cancelled", progress: 0, step: "Installation cancelled", installId: update.installId });
        return;
      }
      if (phase === "complete") {
        javaInstallToast.current = null;
        setLaunch((prev) => ({ ...prev, status: "launching", progress: 100, step: "Launching Minecraft", installId: update.installId }));
        return;
      }
      if (phase === "java" && javaInstallToast.current !== update.installId) {
        javaInstallToast.current = update.installId;
        pushToast({ kind: "success", title: "Java installing", description: update.message || "Installing required Java runtime." });
      }
      if (phase === "java-complete") {
        pushToast({ kind: "success", title: "Java installed", description: update.message || "Required Java runtime is ready." });
      }
      setLaunch({
        status: phase === "verifying" || phase === "natives" ? "verifying" : phase === "downloading" ? "downloading" : "preparing",
        progress: Math.max(0, Math.min(100, Math.floor(update.progress ?? 0))),
        step: update.message || "Preparing Minecraft files",
        installId: update.installId,
      });
    });
  }, [pushToast]);

  useEffect(() => {
    if (!window.peraDesktop?.onMinecraftLaunchUpdate) return;
    return window.peraDesktop.onMinecraftLaunchUpdate((update) => {
      const running = activeMinecraftLaunch.current;
      if (!running || update.launchId !== running.launchId) return;
      if (update.status === "running") {
        setLaunch((prev) => ({
          ...prev,
          status: "running",
          progress: 100,
          step: update.gameMode === "multiplayer" && update.minecraftServer ? `Playing ${update.minecraftServer}` : update.gameMode === "singleplayer" ? "Playing Singleplayer" : "Minecraft is running",
          launchId: update.launchId,
          startedAt: prev.startedAt ?? update.startedAt ?? Date.now(),
          gameMode: update.gameMode ?? prev.gameMode,
          minecraftServer: update.minecraftServer ?? null,
        }));
        return;
      }
      if (update.status === "closed") {
        activeMinecraftLaunch.current = null;
        setLaunch({ status: "ready", progress: 100, step: `${activeProfile.loader} ${activeProfile.version} ready` });
        return;
      }
      if (update.status === "error") {
        activeMinecraftLaunch.current = null;
        setLaunch({ status: "error", progress: 0, step: "Launch failed", error: update.error || "Could not launch Minecraft." });
      }
    });
  }, [activeProfile.loader, activeProfile.version]);
  const setActiveProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.map((p) => ({ ...p, active: p.id === id })));
  }, []);

  const addProfile = useCallback((p: Omit<Profile, "id" | "active">, preferredId?: string) => {
    const id = preferredId ?? uid("p");
    setProfiles((prev) => {
      const existing = prev.find((profile) => profile.id === id);
      if (existing) return dedupeProfiles(prev.map((profile) => profile.id === id ? { ...profile, ...p } : profile));
      return dedupeProfiles([...prev, { ...p, id, active: false }]);
    });
    return id;
  }, []);

  const updateProfile = useCallback((id: string, patch: Partial<Omit<Profile, "id" | "active">>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const setProfileContent = useCallback((profileId: string, content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>) => {
    setProfileContentState((prev) => ({ ...prev, [profileId]: content }));
  }, []);

  const setModrinthInstall = useCallback((installId: string, record: ModrinthInstallRecord | ((prev?: ModrinthInstallRecord) => ModrinthInstallRecord)) => {
    setModrinthInstalls((prev) => ({
      ...prev,
      [installId]: typeof record === "function" ? record(prev[installId]) : record,
    }));
  }, []);

  const clearModrinthProjectInstalls = useCallback((projectId: string, exceptInstallId?: string) => {
    setModrinthInstalls((prev) => Object.fromEntries(Object.entries(prev).filter(([installId, record]) => record.projectId !== projectId || installId === exceptInstallId)));
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => {
      const target = prev.find((p) => p.id === id);
      const rest = prev.filter((p) => p.id !== id);
      if (target?.active && rest.length > 0) rest[0] = { ...rest[0], active: true };
      return rest;
    });
    setProfileContentState((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setModrinthInstalls((prev) => Object.fromEntries(Object.entries(prev).filter(([, record]) => record.profileId !== id)));
  }, []);

  const setActiveAccount = useCallback(
    (id: string) => {
      setAccounts((prev) => prev.map((a) => ({ ...a, active: a.id === id })));
      const acc = accounts.find((a) => a.id === id);
      if (acc) pushToast({ kind: "success", title: `${acc.username} is now active`, description: "Skins and launches will use this account." });
    },
    [accounts, pushToast]
  );

  const addAccount = useCallback(
    (username: string, type: Account["type"], skin?: Pick<Account, "uuid" | "skinUrl" | "skinModel">, skinChecked?: boolean) => {
      const now = new Date();
      const added = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
      setAccounts((prev) => [...prev, { id: uid("a"), username, type, online: type === "microsoft", added, active: false, skinChecked: skinChecked ?? Boolean(skin?.uuid || skin?.skinUrl || type === "offline"), ...skin }]);
      pushToast({ kind: "success", title: "Account added", description: skin?.skinUrl ? `${username}'s premium skin was found and applied.` : `${username} was added to the launcher.` });
    },
    [pushToast]
  );

  const removeAccount = useCallback((id: string) => {
    setAccounts((prev) => {
      const target = prev.find((a) => a.id === id);
      const rest = prev.filter((a) => a.id !== id);
      if (target?.active && rest.length > 0) rest[0] = { ...rest[0], active: true };
      return rest;
    });
  }, []);

  const selectSkin = useCallback((id: string) => {
    setSkins((prev) => prev.map((s) => ({ ...s, selected: s.id === id })));
  }, []);

  const addSkin = useCallback(
    (name: string, palette: SkinPaletteId, textureUrl?: string, model: SavedSkin["model"] = "default") => {
      const skin: SavedSkin = { id: uid("sk"), name, palette, selected: false, addedAt: new Date().toISOString().slice(0, 10), textureUrl, model };
      setSkins((prev) => textureUrl ? [...prev.map((s) => ({ ...s, selected: false })), { ...skin, selected: true }] : [...prev, skin]);
      pushToast({ kind: "success", title: "Skin uploaded", description: `"${name}" was added to your saved skins.` });
    },
    [pushToast]
  );

  const removeSkin = useCallback((id: string) => {
    setSkins((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target?.selected) return prev;
      return prev.filter((s) => s.id !== id);
    });
  }, []);

  const renameSkin = useCallback((id: string, name: string) => {
    setSkins((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
  }, []);

  const toggleServerFavorite = useCallback((id: string) => {
    setFavoriteServers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleDiscoverFavorite = useCallback((id: string) => {
    setDiscoverFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const installItem = useCallback(
    (id: string) => {
      setInstallStatus((prev) => ({ ...prev, [id]: "installing" }));
      setInstallProgress((prev) => ({ ...prev, [id]: 0 }));
      let p = 0;
      const tick = () => {
        p += 8 + Math.random() * 22;
        if (p >= 100) {
          setInstallProgress((prev) => ({ ...prev, [id]: 100 }));
          setInstallStatus((prev) => ({ ...prev, [id]: "installed" }));
          pushToast({ kind: "success", title: "Installed", description: "Content is ready to use." });
          return;
        }
        setInstallProgress((prev) => ({ ...prev, [id]: Math.floor(p) }));
        const t = window.setTimeout(tick, 220);
        timers.current.push(t);
      };
      const t = window.setTimeout(tick, 240);
      timers.current.push(t);
    },
    [pushToast]
  );

  const uninstallItem = useCallback((id: string) => {
    setInstallStatus((prev) => ({ ...prev, [id]: "idle" }));
    setInstallProgress((prev) => ({ ...prev, [id]: 0 }));
  }, []);

  const updateSettings = useCallback((patch: Partial<SettingsState>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const startGameProcess = useCallback(async () => {
    if (!window.peraDesktop?.launchMinecraft) {
      setLaunch({ status: "ready", progress: 100, step: `${activeProfile.loader} ${activeProfile.version} ready` });
      return;
    }
    const launchId = uid("launch");
    activeMinecraftLaunch.current = { launchId, profileId: activeProfile.id };
    setLaunch({ status: "launching", progress: 100, step: "Launching Minecraft", launchId });
    const result = await window.peraDesktop.launchMinecraft<{ launchId: string; startedAt: number; gameMode?: LaunchState["gameMode"]; minecraftServer?: string | null }>({
      launchId,
      profileId: activeProfile.id,
      profile: activeProfile,
      settings: { memoryGB: settings.memoryGB, jvmArgs: settings.jvmArgs, javaRuntimeId: settings.javaRuntimeId },
      account: { username: activeAccount.username, uuid: activeAccount.uuid },
    });
    setLaunch({
      status: "running",
      progress: 100,
      step: result.gameMode === "multiplayer" && result.minecraftServer ? `Playing ${result.minecraftServer}` : result.gameMode === "singleplayer" ? "Playing Singleplayer" : "Minecraft is running",
      launchId: result.launchId,
      startedAt: result.startedAt,
      gameMode: result.gameMode,
      minecraftServer: result.minecraftServer ?? null,
    });
  }, [activeAccount.username, activeAccount.uuid, activeProfile, settings.javaRuntimeId, settings.jvmArgs, settings.memoryGB]);

  const startLaunch = useCallback(async () => {
    if (!window.peraDesktop?.installMinecraftVersion) {
      pushToast({ kind: "error", title: "Desktop required", description: "Minecraft files can only be installed by the Electron launcher." });
      return;
    }
    if (launch.status === "running" || launch.status === "launching") return;
    const installId = uid("minecraft");
    activeMinecraftInstall.current = installId;
    setLaunch({ status: "preparing", progress: 1, step: "Checking Java", installId });
    try {
      await window.peraDesktop.installMinecraftVersion({
        profileId: activeProfile.id,
        profile: activeProfile,
        installId,
        repair: true,
        concurrency: settings.downloads,
      });
      await startGameProcess();
    } catch (error) {
      activeMinecraftLaunch.current = null;
      javaInstallToast.current = null;
      const cancelled = error instanceof Error && /cancel/i.test(error.message);
      setLaunch({
        status: cancelled ? "cancelled" : "error",
        progress: 0,
        step: cancelled ? "Installation cancelled" : "Installation failed",
        installId,
        error: error instanceof Error ? error.message : "Could not install Minecraft.",
      });
      if (!cancelled) pushToast({ kind: "error", title: "Minecraft install failed", description: error instanceof Error ? error.message : "Could not install Minecraft." });
    } finally {
      activeMinecraftInstall.current = null;
    }
  }, [activeProfile, launch.status, pushToast, settings.downloads, startGameProcess]);

  const cancelLaunch = useCallback(() => {
    if (activeMinecraftLaunch.current) {
      const running = activeMinecraftLaunch.current;
      void window.peraDesktop?.stopMinecraft?.({ profileId: running.profileId });
      activeMinecraftLaunch.current = null;
      setLaunch({ status: "ready", progress: 100, step: `${activeProfile.loader} ${activeProfile.version} ready` });
      return;
    }
    const installId = activeMinecraftInstall.current;
    if (!installId) return;
    void window.peraDesktop?.cancelMinecraftInstall?.(installId);
  }, [activeProfile.loader, activeProfile.version]);

  const value: AppContextValue = {
    authLoading,
    authBusy,
    authError,
    authSession,
    socialProfile,
    socialFriends: mergedSocialFriends,
    socialPresence,
    onlineUserCount,
    supabaseConfigured: hasSupabaseConfig(),
    login,
    register,
    requestPasswordReset,
    logout,
    refreshSocialFriends,
    profiles,
    activeProfile,
    setActiveProfile,
    addProfile,
    updateProfile,
    deleteProfile,
    profileContent,
    setProfileContent,
    modrinthInstalls,
    setModrinthInstall,
    clearModrinthProjectInstalls,
    accounts,
    activeAccount,
    setActiveAccount,
    addAccount,
    removeAccount,
    skins,
    selectedSkin,
    selectSkin,
    addSkin,
    removeSkin,
    renameSkin,
    servers: remoteServers ?? [],
    news: remoteNews ?? [],
    favoriteServers,
    toggleServerFavorite,
    discoverItems: [],
    installStatus,
    installProgress,
    installItem,
    uninstallItem,
    discoverFavorites,
    toggleDiscoverFavorite,
    settings,
    updateSettings,
    launch,
    startLaunch,
    cancelLaunch,
    toasts,
    pushToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
