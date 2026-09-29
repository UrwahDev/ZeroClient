export type Loader = "Fabric" | "Forge" | "NeoForge" | "Quilt" | "Vanilla" | "Paper";

export interface Profile {
  id: string;
  name: string;
  version: string;
  loader: Loader;
  java: string;
  memory: string;
  active: boolean;
  performancePack: boolean;
  lastPlayed: string;
}

export type ServerCategory = "Minigames" | "SMP" | "Skyblock" | "Creative" | "Anarchy" | "Modded";

export interface PartnerServer {
  id: string;
  name: string;
  address: string;
  players: number;
  maxPlayers: number;
  online: boolean;
  description: string;
  category: ServerCategory;
  featured?: boolean;
  accent: string;
  motd: string;
  logoUrl?: string;
  backgroundUrl?: string;
}

export type DiscoverTab = "modpacks" | "mods" | "resourcepacks" | "datapacks" | "shaders" | "servers";
export type ProfileContentSection = "mods" | "modpacks" | "resourcepacks" | "datapacks" | "shaders";

export interface ProfileContentItem {
  id: string;
  name: string;
  author: string;
  description: string;
  tags: string[];
  iconText: string;
  iconBg: string;
  downloads?: number;
  installed?: boolean;
  iconUrl?: string | null;
  remoteIconUrl?: string | null;
  cachedIconPath?: string | null;
  localIconPath?: string | null;
  modrinthProjectId?: string | null;
  sourcePath?: string;
  contentType?: ProfileContentSection;
  fallbackType?: ProfileContentSection;
  versionId?: string;
  versionNumber?: string;
  fileName?: string;
  autoInstalled?: boolean;
  requiredBy?: string[];
  slug?: string;
}

export interface DiscoverItem {
  id: string;
  tab: DiscoverTab;
  name: string;
  author: string;
  description: string;
  tags: string[];
  loader: Loader | "Client" | "Client and server";
  downloads: number;
  favorites: number;
  updatedAt: string;
  iconText: string;
  iconBg: string;
  version: string;
}

export interface SkinGroup {
  id: string;
  title: string;
  count: number;
}

export interface SavedSkin {
  id: string;
  name: string;
  palette: SkinPaletteId;
  selected: boolean;
  addedAt: string;
  textureUrl?: string;
  model?: "default" | "slim";
}

export type SkinPaletteId =
  | "crimson-hoodie"
  | "suit"
  | "steve"
  | "alex"
  | "ender"
  | "arctic"
  | "jungle"
  | "nether";

export interface Account {
  id: string;
  username: string;
  type: "microsoft" | "offline";
  online: boolean;
  added: string;
  active: boolean;
  uuid?: string;
  skinUrl?: string;
  skinModel?: "default" | "slim";
  skinChecked?: boolean;
}

export interface NewsItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  tag: string;
  date: string;
}

export interface Friend {
  id: string;
  name: string;
  status: string;
  hue: number;
  playing: boolean;
}

export type InstallStatus = "idle" | "installing" | "installed" | "error";

export type ModrinthInstallStatus = "installing" | "installed" | "failed" | "cancelled";

export interface ModrinthInstallRecord {
  installId: string;
  status: ModrinthInstallStatus;
  projectId: string;
  projectTitle: string;
  versionId: string;
  versionNumber: string;
  profileId?: string;
  path?: string;
  progress: number;
  completedFiles?: number;
  totalFiles?: number;
  currentFile?: string;
  fileProgress?: number;
  message?: string;
  logs: string[];
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface ToastData {
  id: string;
  title: string;
  description?: string;
  kind: "success" | "info" | "warning" | "error";
}
