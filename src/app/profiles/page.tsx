"use client";

import {
  Archive, Box, Check, ChevronRight, Cuboid, Database, Folder, Gamepad2, Image as ImageIcon,
  Layers, Loader2, Pencil, Plus, RefreshCw, Save, Search, SlidersHorizontal, Sparkles, Trash2,
  Wrench, X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, ConfirmDialog, PrimaryButton } from "@/components/ui";
import { ContentArtwork, type ContentArtworkResolution } from "@/components/content-artwork";
import { useApp } from "@/lib/store";
import type { DiscoverItem, DiscoverTab, Loader, Profile, ProfileContentItem, ProfileContentSection } from "@/lib/types";
import { cn, formatCount, uid } from "@/lib/utils";

const LOADERS: Loader[] = ["Fabric", "Forge", "NeoForge", "Quilt", "Vanilla"];
const RELEASES = ["1.21.11", "1.21.10", "1.21.9", "1.21.8", "1.21.7", "1.21.6", "1.21.5", "1.21.4", "1.21.1", "1.20.6", "1.20.4", "1.20.1", "1.19.4", "1.18.2", "1.16.5", "1.12.2", "1.8.9"];
const SNAPSHOTS = ["26w39a", "26w38a", "26w37a", "25w51a", "25w50a", "24w46a"];
const MINECRAFT_VERSION_MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

type ContentSection = "overview" | DiscoverTab;
type ModrinthProject = {
  project_id: string;
  slug: string;
  title: string;
  author: string;
  description: string;
  downloads: number;
  icon_url: string | null;
  categories: string[];
};
type ContentItem = Pick<DiscoverItem, "name" | "author" | "description" | "tags" | "iconText" | "iconBg"> & {
  id?: string;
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
};

function modrinthLookupName(name: string): string {
  const cleaned = name
    .replace(/\b(v?\d+(?:\.\d+)+(?:[-+][a-z0-9.]+)?)\b/gi, "")
    .replace(/\b(mc|minecraft|fabric|forge|neoforge|quilt|client|mod|jar)\b/gi, "")
    .replace(/[+_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || name;
}

function itemFromFile(file: File, section: ProfileContentSection): ProfileContentItem {
  const base = file.name
    .replace(/\.(jar|zip|mrpack|mcpack|json|datapack)$/i, "")
    .replace(/(\+?mc|minecraft)?\.?1\.\d+(\.\d+)?/gi, "")
    .replace(/\b(fabric|forge|neoforge|quilt)\b/gi, "");
  const clean = modrinthLookupName(base) || file.name;
  return {
    id: `${section}:${file.webkitRelativePath || file.name}`,
    name: clean,
    author: "Imported",
    description: `Imported from ${file.webkitRelativePath || file.name}`,
    tags: [section === "resourcepacks" ? "resource pack" : section.slice(0, -1), file.name.split(".").pop()?.toLowerCase() ?? "file"],
    iconText: clean.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    iconBg: "#c71825",
    installed: true,
    iconUrl: null,
    remoteIconUrl: null,
    cachedIconPath: null,
    localIconPath: null,
    modrinthProjectId: null,
    sourcePath: file.webkitRelativePath || file.name,
    contentType: section,
    fallbackType: section,
    slug: `${section}-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  };
}

function contentFromFiles(files: FileList | File[]): Partial<Record<ProfileContentSection, ProfileContentItem[]>> {
  const content: Partial<Record<ProfileContentSection, ProfileContentItem[]>> = {
    mods: [],
    modpacks: [],
    resourcepacks: [],
    shaders: [],
    datapacks: [],
  };
  Array.from(files).forEach((file) => {
    const path = (file.webkitRelativePath || file.name).toLowerCase();
    const name = file.name.toLowerCase();
    let section: ProfileContentSection | null = null;
    if (path.includes("/mods/") && name.endsWith(".jar")) section = "mods";
    else if ((path.includes("/resourcepacks/") || path.includes("/resource_packs/")) && (name.endsWith(".zip") || name.endsWith(".mcpack"))) section = "resourcepacks";
    else if ((path.includes("/shaderpacks/") || path.includes("/shaders/")) && name.endsWith(".zip")) section = "shaders";
    else if (path.includes("/datapacks/") && (name.endsWith(".zip") || name.endsWith(".json"))) section = "datapacks";
    else if (name.endsWith(".mrpack")) section = "modpacks";
    if (section) content[section]?.push(itemFromFile(file, section));
  });
  return content;
}

const SECTION_META: Record<ContentSection, { label: string; desc: string; icon: React.ElementType; count?: number }> = {
  overview: { label: "Overview", desc: "Everything installed for this profile, in one place.", icon: SlidersHorizontal },
  mods: { label: "Mods", desc: "Loader extensions and performance improvements.", icon: Box, count: 11 },
  modpacks: { label: "Modpacks", desc: "Complete, curated profile setups.", icon: Cuboid, count: 0 },
  resourcepacks: { label: "Resource Packs", desc: "Textures, models, UI and sound packs.", icon: ImageIcon, count: 0 },
  shaders: { label: "Shaders", desc: "Lighting, shadows, clouds and water effects.", icon: Sparkles, count: 0 },
  datapacks: { label: "Data Packs", desc: "World rules, loot tables and server-side features.", icon: Database, count: 0 },
  servers: { label: "Servers", desc: "Saved multiplayer destinations.", icon: Archive, count: 0 },
};

const LIBRARY_SECTIONS: ProfileContentSection[] = ["mods", "modpacks", "resourcepacks", "shaders", "datapacks"];

const SAMPLE_CONTENT: Record<Exclude<ContentSection, "overview" | "servers">, ContentItem[]> = {
  mods: [
    { name: "Fabric API", author: "modmuss50", description: "Lightweight and modular API providing common hooks and interoperability measures utilized by mods using the Fabric toolchain.", tags: ["fabric", "library"], iconText: "FA", iconBg: "#c8b99c", downloads: 261300000, installed: true },
    { name: "Sodium", author: "jellysquid3", description: "Modern rendering engine for smoother frame rates.", tags: ["performance"], iconText: "SO", iconBg: "#65c95d", downloads: 231000000, installed: true },
    { name: "Iris Shaders", author: "coderbot", description: "Shader support for Sodium.", tags: ["graphics"], iconText: "IR", iconBg: "#22c55e", downloads: 179400000, installed: true },
    { name: "Cloth Config API", author: "shedaniel", description: "Configuration menus for Fabric mods.", tags: ["library"], iconText: "CC", iconBg: "#b8ff5a", downloads: 170700000, installed: true },
  ],
  modpacks: [
    { name: "Fabulously Optimized", author: "robotkoer", description: "Beautiful graphics, speedy performance and familiar features in a simple package. Wilderness Bound alpha!", tags: ["performance", "client"], iconText: "FO", iconBg: "#e8e0c8", downloads: 17500000 },
    { name: "Sodium Plus", author: "NoSadBeHappy", description: "A fast client pack built around Sodium, Iris and clean defaults.", tags: ["fps"], iconText: "S+", iconBg: "#67c766", downloads: 2700000 },
    { name: "Vanilla Perfected", author: "demonjoeTV", description: "Vanilla-focused visuals and lightweight quality-of-life changes.", tags: ["vanilla"], iconText: "VP", iconBg: "#ff6a00", downloads: 2500000 },
  ],
  resourcepacks: [
    { name: "Faithful 32x", author: "Faithful Team", description: "Classic double-resolution textures that preserve the vanilla feel.", tags: ["32x"], iconText: "F3", iconBg: "#b45309", downloads: 26400000 },
    { name: "Bare Bones", author: "RobotPantaloones", description: "Clean trailer-style textures.", tags: ["simple"], iconText: "BB", iconBg: "#dc2626", downloads: 11900000 },
  ],
  shaders: [
    { name: "Complementary Reimagined", author: "EminGT", description: "Striking lighting while keeping the vanilla style.", tags: ["vanilla-like"], iconText: "CR", iconBg: "#4d7c0f", downloads: 31200000 },
    { name: "BSL Shaders", author: "capttatsu", description: "Bloom, reflections and rich lighting.", tags: ["vibrant"], iconText: "BS", iconBg: "#0891b2", downloads: 23500000 },
  ],
  datapacks: [
    { name: "Vanilla Tweaks", author: "Vanilla Tweaks", description: "Pick-and-mix survival tweaks and crafting recipes.", tags: ["qol"], iconText: "VT", iconBg: "#0369a1", downloads: 12100000 },
    { name: "Terralith", author: "Starmute", description: "Vanilla-friendly world generation.", tags: ["worldgen"], iconText: "TE", iconBg: "#166534", downloads: 5200000 },
  ],
};

function ProfileTile({ profile, onEdit, onContent, onFolder, onRepair, onDelete }: {
  profile: Profile;
  onEdit: () => void;
  onContent: () => void;
  onFolder: () => void;
  onRepair: () => void;
  onDelete: () => void;
}) {
  const { setActiveProfile, pushToast } = useApp();
  return (
    <article className={cn("group flex min-h-[224px] flex-col overflow-hidden rounded-2xl border bg-black/70 backdrop-blur-md", profile.active ? "border-accent-400 shadow-[0_0_0_1px_rgba(239,51,65,.35),0_16px_44px_rgba(199,24,37,.14)]" : "border-white/15")}>
      <div className={cn("flex items-center gap-4 border-b border-white/10 p-5", profile.active && "bg-accent-500/[.07]")}>
        <span className="grid size-[54px] shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#1b1414]">
          <Image src="/pera/avatar-head.png" alt="" width={54} height={54} className="size-full object-cover [image-rendering:pixelated]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className={cn("truncate text-[18px] font-black", profile.active ? "text-accent-300" : "text-white")}>{profile.name}</h3>
            {profile.active && <Badge className="border-accent-400 bg-accent-400 px-1.5 text-[10px] text-black">ACTIVE</Badge>}
          </div>
          <p className="mt-1 text-[12.5px] text-mist-500">Last played {profile.lastPlayed}</p>
        </div>
        <button onClick={() => { setActiveProfile(profile.id); pushToast({ kind: "success", title: "Profile activated", description: `${profile.name} is now selected.` }); }} className={cn("grid size-10 shrink-0 place-items-center rounded-full border", profile.active ? "border-accent-400 bg-accent-400 text-black shadow-[0_8px_22px_rgba(239,51,65,.35)]" : "border-white/15 text-mist-500 hover:text-white")} aria-label="Set active">
          <Check className="size-4" strokeWidth={3} />
        </button>
      </div>
      <div className="p-5">
        <div className="flex flex-wrap gap-2">
          <Badge className="border-accent-500/50 bg-accent-500/10 text-accent-300">{profile.version}</Badge>
          <Badge className="border-sky-500/40 bg-sky-500/10 text-sky-300">{profile.loader}</Badge>
          <Badge className="border-white/15 bg-white/[.05] text-mist-200">Java 21+</Badge>
          <Badge className="border-sky-500/30 bg-sky-500/10 text-sky-300">{profile.memory}</Badge>
          {profile.performancePack && <Badge className="border-success-500/30 bg-success-500/10 text-success-400">Performance Pack</Badge>}
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1fr_repeat(3,56px)] border-t border-white/10 text-[13px] font-bold text-mist-500">
        <button onClick={onEdit} className="flex h-12 items-center justify-center gap-2 border-r border-white/10 hover:bg-white/[.04] hover:text-white"><Pencil className="size-4" />Edit</button>
        <button onClick={onContent} className="flex h-12 items-center justify-center gap-2 border-r border-white/10 hover:bg-white/[.04] hover:text-white"><Layers className="size-4" />Content</button>
        <button onClick={onFolder} title="Open profile folder" className="grid h-12 place-items-center border-r border-white/10 hover:bg-white/[.04] hover:text-white"><Folder className="size-4" /></button>
        <button onClick={onRepair} title="Repair profile" className="grid h-12 place-items-center border-r border-white/10 hover:bg-white/[.04] hover:text-white"><Wrench className="size-4" /></button>
        <button onClick={onDelete} title="Delete profile" className="grid h-12 place-items-center hover:bg-danger-500/10 hover:text-danger-400"><Trash2 className="size-4" /></button>
      </div>
    </article>
  );
}

function EditProfileDialog({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const { updateProfile, pushToast } = useApp();
  const [name, setName] = useState(profile.name);
  const [memory, setMemory] = useState(parseFloat(profile.memory));
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
      <form onSubmit={(e) => { e.preventDefault(); updateProfile(profile.id, { name: name.trim(), memory: `${memory.toFixed(1)}GB` }); pushToast({ kind: "success", title: "Profile updated", description: `${name.trim()} was saved.` }); onClose(); }} className="w-full max-w-[820px] overflow-hidden rounded-2xl border border-white/15 bg-black text-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-white/10 p-6">
          <div><h2 className="text-[22px] font-black">Edit Profile</h2><p className="mt-1 text-sm text-mist-500">Change the name or memory for this profile.</p></div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-mist-500 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
        </header>
        <div className="space-y-6 p-6">
          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/[.035] p-5">
            <span className="grid size-11 place-items-center rounded-xl bg-accent-500/15 text-accent-400"><Gamepad2 className="size-5" /></span>
            <span><b className="block text-[18px]">{profile.version}</b><small className="text-mist-500">{profile.loader} · Version and loader are fixed</small></span>
          </div>
          <label className="block">
            <span className="mb-2 block text-sm font-bold text-mist-500">Profile Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="h-[54px] w-full rounded-2xl border border-white/15 bg-white/[.04] px-5 text-[16px] font-semibold outline-none focus:border-accent-400" />
          </label>
          <div className="rounded-2xl border border-white/15 bg-white/[.025] p-5">
            <div className="mb-4 flex items-center justify-between"><b className="text-mist-500">Allocated Memory</b><b className="text-accent-300">{memory.toFixed(1)} GB</b></div>
            <input type="range" min={1} max={6} step={0.5} value={memory} onChange={(e) => setMemory(Number(e.target.value))} className="fc-range" style={{ ["--fill" as string]: `${((memory - 1) / 5) * 100}%` }} />
            <div className="mt-4 flex justify-between text-sm text-mist-500"><span>1 GB</span><span>6 GB max</span></div>
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-white/10 p-5">
          <button type="button" onClick={onClose} className="h-10 px-4 text-sm font-bold text-white">Cancel</button>
          <PrimaryButton type="submit" className="min-w-44"><Save className="size-4" />Save Changes</PrimaryButton>
        </footer>
      </form>
    </div>
  );
}

function ContentManager({ profile, initial, onClose }: { profile: Profile; initial: ContentSection; onClose: () => void }) {
  const { profileContent, setProfileContent, pushToast } = useApp();
  const [section, setSection] = useState<ContentSection>(initial);
  const [contentMode, setContentMode] = useState<"browse" | "installed">("installed");
  const [query, setQuery] = useState("");
  const [liveContent, setLiveContent] = useState<Partial<Record<ContentSection, ContentItem[]>>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [contentTasks, setContentTasks] = useState<Record<string, { installId: string; status: "installing" | "failed"; progress: number; message?: string; error?: string }>>({});
  const contentInstallKeys = useRef(new Map<string, string>());
  const meta = SECTION_META[section];
  const activeContentSection = section !== "overview" && section !== "servers" ? section as ProfileContentSection : null;
  const imported = activeContentSection ? profileContent[profile.id]?.[activeContentSection] : undefined;
  const importedList = imported ?? [];
  const browseList = activeContentSection ? liveContent[activeContentSection] ?? SAMPLE_CONTENT[activeContentSection] : [];
  const filteredImported = importedList.filter((item) => !query.trim() || item.name.toLowerCase().includes(query.toLowerCase()) || item.description.toLowerCase().includes(query.toLowerCase()));
  const list = activeContentSection ? contentMode === "installed" ? filteredImported : browseList : [];
  const counts = LIBRARY_SECTIONS.reduce((acc, id) => ({ ...acc, [id]: profileContent[profile.id]?.[id]?.length ?? 0 }), {} as Record<ContentSection, number>);
  const totalInstalled = LIBRARY_SECTIONS.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
  const keyFor = (item: ContentItem) => item.modrinthProjectId ?? item.slug ?? item.id ?? item.name;
  const selected = list.find((item) => keyFor(item) === selectedKey) ?? list[0];
  const isProfileInstalled = (item: ContentItem) => !!activeContentSection && (profileContent[profile.id]?.[activeContentSection] ?? []).some((entry) => keyFor(entry) === keyFor(item));
  useEffect(() => {
    if (!activeContentSection || !imported?.length) return;
    const needsIcons = imported.filter((item) => item.author === "Imported" && !item.iconUrl).slice(0, 32);
    if (needsIcons.length === 0) return;
    const controller = new AbortController();
    Promise.all(needsIcons.map((item) => fetch(`/api/modrinth/search?${new URLSearchParams({ type: activeContentSection, query: modrinthLookupName(item.name), index: "relevance", limit: "5" }).toString()}`, { signal: controller.signal }).then((res) => res.ok ? res.json() : null).catch(() => null)))
      .then((responses: Array<{ hits?: ModrinthProject[] } | null>) => {
        let changed = false;
        const enriched = imported.map((item) => {
          const idx = needsIcons.findIndex((target) => target.id === item.id);
          const lookup = modrinthLookupName(item.name).toLowerCase();
          const hits = idx >= 0 ? responses[idx]?.hits ?? [] : [];
          const hit = hits.find((candidate) => candidate.title.toLowerCase().includes(lookup) || lookup.includes(candidate.title.toLowerCase())) ?? hits[0];
          if (!hit) return item;
          changed = true;
          return {
            ...item,
            author: hit.author,
            description: hit.description,
            downloads: hit.downloads,
            iconUrl: hit.icon_url,
            remoteIconUrl: hit.icon_url,
            modrinthProjectId: hit.project_id,
            contentType: activeContentSection,
            fallbackType: activeContentSection,
            tags: hit.categories?.slice(0, 3) ?? item.tags,
            slug: hit.slug,
          };
        });
        if (changed) setProfileContent(profile.id, { ...profileContent[profile.id], [activeContentSection]: enriched });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [activeContentSection, imported, profile.id, profileContent, setProfileContent]);

  useEffect(() => {
    if (section === "overview" || section === "servers") return;
    if (contentMode === "installed") return;
    const controller = new AbortController();
    const loadingTimer = window.setTimeout(() => setLoading(true), 0);
    const params = new URLSearchParams({ type: section, query, index: "downloads", version: profile.version, fallback: "1" });
    fetch(`/api/modrinth/search?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.ok ? res.json() : Promise.reject(new Error("Modrinth request failed")))
      .then((data: { hits?: ModrinthProject[] }) => {
        const items = (data.hits ?? []).map((hit): ContentItem => ({
          name: hit.title,
          author: hit.author,
          description: hit.description,
          tags: hit.categories?.slice(0, 3) ?? [],
          iconText: hit.title.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
          iconBg: "#c71825",
          downloads: hit.downloads,
          iconUrl: hit.icon_url,
          remoteIconUrl: hit.icon_url,
          modrinthProjectId: hit.project_id,
          contentType: section,
          fallbackType: section,
          slug: hit.slug,
          installed: false,
        }));
        setLiveContent((prev) => ({ ...prev, [section]: items }));
        setSelectedKey((current) => {
          if (current && items.some((item) => keyFor(item) === current)) return current;
          return items[0] ? keyFor(items[0]) : null;
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLiveContent((prev) => ({ ...prev, [section]: SAMPLE_CONTENT[section] }));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      window.clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [contentMode, profile.version, query, section]);

  useEffect(() => {
    if (section === "overview" || section === "servers") return;
    const t = window.setTimeout(() => setSelectedKey(list[0] ? keyFor(list[0]) : null), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentMode, section]);

  useEffect(() => {
    const desktop = window.peraDesktop;
    if (!desktop?.onContentInstallProgress) return;
    return desktop.onContentInstallProgress((update) => {
      const itemKey = contentInstallKeys.current.get(update.installId);
      if (!itemKey) return;
      setContentTasks((prev) => ({
        ...prev,
        [itemKey]: {
          installId: update.installId,
          status: update.phase === "failed" ? "failed" : "installing",
          progress: Math.floor(update.progress ?? prev[itemKey]?.progress ?? 0),
          message: update.message ?? prev[itemKey]?.message,
          error: update.error,
        },
      }));
    });
  }, []);

  const rescanProfile = async () => {
    if (!window.peraDesktop?.scanProfileContent) throw new Error("Desktop launcher required");
    const result = await window.peraDesktop.scanProfileContent<{ content: Partial<Record<ProfileContentSection, ProfileContentItem[]>> }>({ profileId: profile.id, projectTitle: profile.name });
    setProfileContent(profile.id, result.content);
    return result.content;
  };

  const handleContentAction = async (item: ContentItem) => {
    if (!activeContentSection || !["mods", "resourcepacks", "shaders"].includes(activeContentSection)) {
      pushToast({ kind: "info", title: "Not available in this task", description: "Real installation is currently enabled for mods, resource packs and shaders." });
      return;
    }
    const desktop = window.peraDesktop;
    if (!desktop?.installModrinthContent || !desktop.uninstallModrinthContent) {
      pushToast({ kind: "error", title: "Desktop required", description: "Real content installation only works in the Electron launcher." });
      return;
    }
    const itemKey = keyFor(item);
    const installedItem = (profileContent[profile.id]?.[activeContentSection] ?? []).find((entry) => keyFor(entry) === itemKey);
    const installId = uid("content");
    contentInstallKeys.current.set(installId, itemKey);
    setContentTasks((prev) => ({ ...prev, [itemKey]: { installId, status: "installing", progress: 0, message: installedItem ? "Uninstalling" : "Resolving compatible version" } }));
    try {
      if (installedItem) {
        await desktop.uninstallModrinthContent({
          profileId: profile.id,
          profileName: profile.name,
          projectId: installedItem.modrinthProjectId,
          sourcePath: installedItem.sourcePath,
          section: activeContentSection,
        });
        await rescanProfile();
        pushToast({ kind: "success", title: "Content removed", description: `${installedItem.name} was uninstalled cleanly.` });
      } else {
        if (!item.modrinthProjectId) throw new Error("This project has no Modrinth project ID and cannot be installed from Browse.");
        const result = await desktop.installModrinthContent<{ versionNumber: string; dependenciesInstalled: number }>({
          profileId: profile.id,
          profile,
          projectId: item.modrinthProjectId,
          section: activeContentSection,
          installId,
        });
        await rescanProfile();
        pushToast({ kind: "success", title: `${item.name} installed`, description: `${result.versionNumber} installed${result.dependenciesInstalled ? ` with ${result.dependenciesInstalled} required dependencies` : ""}.` });
      }
      setContentMode("installed");
      setContentTasks((prev) => {
        const next = { ...prev };
        delete next[itemKey];
        return next;
      });
    } catch (error) {
      const cancelled = error instanceof Error && /cancel|abort/i.test(error.message);
      setContentTasks((prev) => ({ ...prev, [itemKey]: { installId, status: "failed", progress: prev[itemKey]?.progress ?? 0, message: cancelled ? "Install cancelled" : "Install failed", error: error instanceof Error ? error.message : "Unknown error" } }));
      pushToast({ kind: cancelled ? "warning" : "error", title: cancelled ? "Install cancelled" : "Content install failed", description: error instanceof Error ? error.message : "Could not install this project." });
    } finally {
      contentInstallKeys.current.delete(installId);
    }
  };

  const cancelContentInstall = async (item: ContentItem) => {
    const task = contentTasks[keyFor(item)];
    if (task?.status === "installing") await window.peraDesktop?.cancelContentInstall?.(task.installId);
  };

  const refreshFromDisk = async () => {
    if (!window.peraDesktop?.scanProfileContent) {
      pushToast({ kind: "info", title: "Desktop required", description: "Disk refresh works in the Electron app." });
      return;
    }
    try {
      await rescanProfile();
      pushToast({ kind: "success", title: "Profile refreshed", description: `${profile.name} content was read from disk.` });
    } catch (error) {
      pushToast({ kind: "error", title: "Refresh failed", description: error instanceof Error ? error.message : "Could not scan this profile." });
    }
  };

  const artwork = (item: ContentItem, size: "sm" | "lg" = "sm") => (
    <ContentArtwork
      item={item}
      type={activeContentSection ?? item.contentType ?? item.fallbackType}
      className={size === "lg" ? "size-16 rounded-xl" : "size-12"}
      iconClassName={size === "lg" ? "size-7" : "size-5"}
      onResolved={(resolution: ContentArtworkResolution) => {
        const patch = {
          cachedIconPath: resolution.cachedIconPath,
          remoteIconUrl: resolution.remoteIconUrl,
          iconUrl: resolution.remoteIconUrl,
          modrinthProjectId: resolution.modrinthProjectId,
          downloads: resolution.downloads,
          slug: resolution.slug,
          description: resolution.description,
          tags: resolution.tags,
        };
        const apply = (candidate: ContentItem) => {
          if (keyFor(candidate) !== keyFor(item)) return candidate;
          const next = { ...candidate };
          let changed = false;
          for (const [key, value] of Object.entries(patch)) {
            if (value !== undefined && next[key as keyof ContentItem] !== value) {
              Object.assign(next, { [key]: value });
              changed = true;
            }
          }
          return changed ? next : candidate;
        };
        if (activeContentSection) {
          const current = profileContent[profile.id]?.[activeContentSection] ?? [];
          const next = current.map(apply);
          if (next.some((candidate, index) => candidate !== current[index])) {
            setProfileContent(profile.id, { ...profileContent[profile.id], [activeContentSection]: next });
          }
          setLiveContent((prev) => {
            const live = prev[activeContentSection];
            if (!live) return prev;
            const updated = live.map(apply);
            return updated.some((candidate, index) => candidate !== live[index]) ? { ...prev, [activeContentSection]: updated } : prev;
          });
        }
      }}
    />
  );
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-2 backdrop-blur-sm">
      <div className="grid h-[min(680px,calc(100dvh-28px))] w-[min(1220px,calc(100vw-16px))] grid-cols-[258px_minmax(0,1fr)] overflow-hidden rounded-2xl border border-white/15 bg-black text-white shadow-2xl max-lg:grid-cols-1">
        <aside className="flex min-h-0 flex-col border-r border-white/15 p-4 max-lg:hidden">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent-500/20 text-accent-300"><Layers className="size-5" /></span>
            <span><b className="block">Content Manager</b><small className="text-mist-500">{profile.name}</small></span>
          </div>
          <button onClick={() => setSection("overview")} className={cn("mb-5 flex h-11 items-center gap-3 rounded-2xl px-3 text-left font-bold", section === "overview" ? "bg-accent-500/20 text-accent-300" : "text-mist-500 hover:text-white")}><SlidersHorizontal className="size-4" />Overview</button>
          <p className="mb-2 px-3 text-[10px] font-black uppercase tracking-[.18em] text-mist-600">Library</p>
          <div className="space-y-1">
            {LIBRARY_SECTIONS.map((id) => {
              const item = SECTION_META[id]; const Icon = item.icon;
              return <button key={id} onClick={() => setSection(id)} className={cn("flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-left font-bold", section === id ? "bg-accent-500/20 text-accent-300" : "text-mist-500 hover:text-white")}><Icon className="size-4" /><span className="flex-1">{item.label}</span><small className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{counts[id]}</small></button>;
            })}
          </div>
          <div className="mt-auto rounded-2xl border border-white/15 bg-white/[.02] p-3"><b className="block text-sm">Minecraft {profile.version}</b><small className="text-mist-500">{profile.loader} · Isolated Profile</small></div>
        </aside>
        <main className="min-h-0 min-w-0">
          <header className="flex h-[74px] items-center justify-between border-b border-white/15 px-7">
            <div><h2 className="text-[24px] font-black">{meta.label}</h2><p className="text-sm text-mist-500">{meta.desc}</p></div>
            <button onClick={onClose} className="grid size-9 place-items-center rounded-lg text-mist-500 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
          </header>
          {section === "overview" ? (
            <div className="p-7">
              <div className="mb-7 rounded-2xl border border-white/15 bg-white/[.02] p-6">
                <p className="text-[11px] font-black uppercase tracking-[.2em] text-accent-300">Profile library</p>
                <div className="mt-4 flex items-center justify-between"><div><h3 className="text-[26px] font-black">{totalInstalled} items installed</h3><p className="mt-1 max-w-2xl text-mist-500">Content is isolated to this profile, checked against its Minecraft version, and tracked for safe removal.</p></div><button onClick={() => void refreshFromDisk()} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-bold"><RefreshCw className="mr-2 inline size-4" />Refresh</button></div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {LIBRARY_SECTIONS.map((id) => { const item = SECTION_META[id]; const Icon = item.icon; return <button key={id} onClick={() => setSection(id)} className="rounded-2xl border border-white/15 bg-white/[.015] p-4 text-left hover:border-accent-500/50"><div className="flex items-start justify-between"><span className="grid size-11 place-items-center rounded-xl bg-accent-500/10 text-accent-300"><Icon className="size-5" /></span><b className="text-[26px]">{counts[id]}</b></div><h3 className="mt-5 text-lg font-black">{item.label}</h3><p className="mt-4 text-sm text-mist-500">Manage <ChevronRight className="inline size-4" /></p></button>; })}
              </div>
            </div>
          ) : (
            <div className="grid h-[calc(100%-74px)] min-h-0 grid-cols-[minmax(0,1fr)_340px] max-xl:grid-cols-[minmax(0,1fr)_300px] max-md:grid-cols-1">
              <section className="min-h-0 min-w-0 border-r border-white/15 max-md:border-r-0">
                <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3">
                  <div className="flex gap-2"><button onClick={() => { setContentMode("browse"); setQuery(""); }} className={cn("rounded-xl px-4 py-2 text-sm font-bold", contentMode === "browse" ? "bg-white/10 text-white" : "text-mist-500 hover:bg-white/[.05]")}>Browse</button><button onClick={() => { setContentMode("installed"); setQuery(""); }} className={cn("rounded-xl border px-4 py-2 text-sm font-bold", contentMode === "installed" ? "border-accent-500/40 bg-accent-500/15 text-accent-300" : "border-white/10 text-mist-500 hover:bg-white/[.05]")}>Installed <span className="ml-2 rounded-full bg-accent-500/20 px-2 text-[10px]">{activeContentSection ? counts[activeContentSection] : 0}</span></button></div>
                  <button className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold">Modrinth</button>
                </div>
                {section === "modpacks" && <div className="border-b border-white/10 bg-purple-500/[.06] px-6 py-4 text-sm text-mist-400">Installing a modpack here converts this profile to the selected pack. Existing mods, configuration, resource packs, shaders, and other pack-controlled content are replaced.</div>}
                <div className="p-4">
                  <div className="relative mb-3"><Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-mist-600" /><input value={query} onChange={(e) => { const nextQuery = e.target.value; setQuery(nextQuery); if (nextQuery.trim()) setContentMode("browse"); }} placeholder={`Search ${meta.label.toLowerCase()}...`} className="h-11 w-full rounded-2xl border border-white/15 bg-black pl-11 pr-4 outline-none focus:border-accent-400" /></div>
                  <div className="mb-3 flex justify-end gap-2"><button className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold">Downloads</button><button className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold">Descending</button></div>
                  <div className="max-h-[calc(min(680px,100dvh-28px)-260px)] space-y-2 overflow-y-auto pr-2 max-md:max-h-[260px]">
                    {loading && <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4 text-sm font-bold text-mist-500">Loading Modrinth projects...</div>}
                    {!loading && list.length === 0 && <div className="rounded-2xl border border-white/10 bg-white/[.03] p-5 text-sm text-mist-400">{contentMode === "browse" ? `No ${meta.label.toLowerCase()} found for Minecraft ${profile.version}.` : `No installed ${meta.label.toLowerCase()} match this search.`}</div>}
                    {!loading && list.map((item, index) => {
                      const itemKey = keyFor(item);
                      const active = itemKey === keyFor(selected ?? item);
                      const isInstalled = isProfileInstalled(item);
                      const task = contentTasks[itemKey];
                      return <button key={`${itemKey}-${index}`} onClick={() => setSelectedKey(itemKey)} className={cn("flex w-full items-center gap-4 rounded-2xl border p-3 text-left", active ? "border-accent-500/40 bg-accent-500/[.08]" : "border-white/15 bg-black hover:border-white/25")}>{artwork(item)}<span className="min-w-0 flex-1"><b className="block truncate">{item.name}</b><small className="text-mist-500">{item.author}</small>{typeof item.downloads === "number" && <small className="block text-mist-600">↧ {formatCount(item.downloads)}</small>}{task && <small className={cn("mt-1 block font-semibold", task.status === "failed" ? "text-danger-400" : "text-accent-300")}>{task.status === "failed" ? task.error || "Install failed" : `${task.message || "Installing"} · ${task.progress}%`}</small>}</span>{task?.status === "installing" ? <Badge className="border-accent-500/30 bg-accent-500/10 text-accent-300">{task.progress}%</Badge> : isInstalled ? <Badge className="border-success-500/30 bg-success-500/10 text-success-400">Installed</Badge> : null}</button>;
                    })}
                  </div>
                </div>
              </section>
              <aside className="flex min-h-0 min-w-0 flex-col max-md:min-h-[300px]">
                {selected && <><div className="flex items-center gap-4 border-b border-white/15 p-5">{artwork(selected, "lg")}<span className="min-w-0"><b className="block break-words text-lg leading-tight">{selected.name}</b><small className="block text-mist-500">{selected.author}</small>{typeof selected.downloads === "number" && <small className="mt-1 block text-mist-600">↧ {formatCount(selected.downloads)} downloads</small>}</span></div><div className="min-h-0 flex-1 overflow-y-auto border-b border-white/15 p-5"><p className="break-words leading-relaxed text-mist-400">{selected.description}</p><div className="mt-5 flex flex-wrap gap-2">{selected.tags.map((t) => <span key={t} className="rounded-full border border-white/15 px-2 py-1 text-xs text-mist-500">{t}</span>)}</div>{selected.modrinthProjectId || selected.remoteIconUrl || selected.iconUrl ? <p className="mt-6 text-sm font-bold text-accent-300">View on Modrinth</p> : <p className="mt-6 text-xs font-semibold text-mist-600">Local content · no online statistics available</p>}{contentTasks[keyFor(selected)] && <div className={cn("mt-5 rounded-xl border p-3 text-xs", contentTasks[keyFor(selected)].status === "failed" ? "border-danger-500/25 bg-danger-500/[.07] text-danger-400" : "border-accent-500/25 bg-accent-500/[.07] text-accent-300")}><b className="block">{contentTasks[keyFor(selected)].message}</b>{contentTasks[keyFor(selected)].status === "installing" && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-accent-500" style={{ width: `${contentTasks[keyFor(selected)].progress}%` }} /></div>}<p className="mt-1 text-mist-500">{contentTasks[keyFor(selected)].error}</p></div>}</div><div className="shrink-0 p-4">{contentTasks[keyFor(selected)]?.status === "installing" ? <button onClick={() => void cancelContentInstall(selected)} className="h-10 w-full rounded-lg border border-white/15 text-sm font-bold text-mist-300 hover:bg-white/[.06]">Cancel install</button> : <PrimaryButton onClick={() => void handleContentAction(selected)} className={cn("w-full", isProfileInstalled(selected) && "bg-danger-600")}>{isProfileInstalled(selected) ? <Trash2 className="size-4" /> : <Plus className="size-4" />}{contentTasks[keyFor(selected)]?.status === "failed" ? "Retry install" : isProfileInstalled(selected) ? "Uninstall" : "Install compatible version"}</PrimaryButton>}</div></>}
              </aside>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function VersionPicker({ onPick }: { onPick: (version: string) => void }) {
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [releaseVersions, setReleaseVersions] = useState(RELEASES);
  const [snapshotVersions, setSnapshotVersions] = useState(SNAPSHOTS);
  const [loadingVersions, setLoadingVersions] = useState(true);
  const versions = showSnapshots ? [...snapshotVersions, ...releaseVersions] : releaseVersions;

  useEffect(() => {
    const controller = new AbortController();
    const loadVersions = async () => {
      try {
        const response = await fetch(MINECRAFT_VERSION_MANIFEST, { signal: controller.signal });
        if (!response.ok) throw new Error(`Mojang manifest returned ${response.status}`);
        const manifest = await response.json() as { versions?: Array<{ id: string; type: "release" | "snapshot" | string }> };
        const officialReleases = manifest.versions?.filter((version) => version.type === "release").map((version) => version.id) ?? [];
        const officialSnapshots = manifest.versions?.filter((version) => version.type === "snapshot").map((version) => version.id) ?? [];
        if (officialReleases.length) {
          setReleaseVersions(officialReleases);
          onPick(officialReleases[0]);
        }
        if (officialSnapshots.length) setSnapshotVersions(officialSnapshots);
      } catch (error) {
        if (!controller.signal.aborted) console.warn("Could not load Mojang version manifest", error);
      } finally {
        if (!controller.signal.aborted) setLoadingVersions(false);
      }
    };
    void loadVersions();
    return () => controller.abort();
  }, [onPick]);

  return (
    <div className="rounded-2xl border border-white/15 bg-black/40 p-4">
      <div className="mb-3 flex items-center justify-between"><b>Version</b><label className="flex items-center gap-2 text-sm text-mist-500"><input type="checkbox" checked={showSnapshots} onChange={(e) => setShowSnapshots(e.target.checked)} className="accent-accent-500" />Show snapshots</label></div>
      <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
        {versions.map((v) => <button key={v} type="button" onClick={() => onPick(v)} className={cn("rounded-lg border px-3 py-2 text-left text-sm font-bold", v.includes("w") ? "border-purple-500/40 bg-purple-500/10 text-purple-200" : "border-white/10 bg-white/[.03] hover:border-accent-500/50")}>{v}</button>)}
      </div>
      {loadingVersions && <p className="mt-3 text-xs font-semibold text-mist-500">Loading official Minecraft versions...</p>}
    </div>
  );
}

function CustomSetupDialog({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { addProfile, setActiveProfile, pushToast } = useApp();
  const [name, setName] = useState("New Profile");
  const [version, setVersion] = useState("1.21.11");
  const [loader, setLoader] = useState<Loader>("Fabric");
  const createProfile = () => {
    const profileName = name.trim() || `${version} ${loader}`;
    const id = addProfile({
      name: profileName,
      version,
      loader,
      memory: "3.0GB",
      java: version.startsWith("1.20") || version.startsWith("1.19") ? "Java 17+" : "Java 21+",
      performancePack: loader === "Fabric",
      lastPlayed: "Never",
    });
    setActiveProfile(id);
    pushToast({ kind: "success", title: "Profile created", description: `${profileName} is now selected.` });
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
      <form onSubmit={(e) => { e.preventDefault(); createProfile(); }} className="w-full max-w-[760px] select-none rounded-2xl border border-white/15 bg-black p-6">
        <div className="mb-5 flex items-start justify-between"><div><h2 className="text-2xl font-black">Create instance</h2><p className="text-sm text-mist-500">Custom setup from scratch.</p></div><button type="button" onClick={onClose}><X className="size-5" /></button></div>
        <div className="space-y-4">
          <input aria-label="Profile name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 w-full select-text rounded-2xl border border-white/15 bg-white/[.04] px-4 font-bold outline-none focus:border-accent-400" />
          <VersionPicker onPick={setVersion} />
          <div className="grid grid-cols-5 gap-2">{LOADERS.map((l) => <button key={l} type="button" onClick={() => setLoader(l)} className={cn("rounded-lg border px-2 py-2 text-sm font-bold", loader === l ? "border-accent-400 bg-accent-500/20 text-accent-300" : "border-white/10 bg-white/[.03]")}>{l}</button>)}</div>
          <div className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-sm text-mist-400">Selected: <b className="text-white">{version}</b> · <b className="text-white">{loader}</b></div>
        </div>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onBack} className="rounded-xl border border-white/15 px-4 font-bold">← Back</button><PrimaryButton type="button" onClick={createProfile}><Plus className="size-4" />Create instance</PrimaryButton></div>
      </form>
    </div>
  );
}

function ImportInstanceDialog({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { addProfile, setProfileContent, pushToast } = useApp();
  const desktop = typeof window !== "undefined" ? window.peraDesktop : undefined;
  type ImportCandidate = { path?: string; profile: Omit<Profile, "id" | "active">; content: Partial<Record<ProfileContentSection, ProfileContentItem[]>> };
  const [folderName, setFolderName] = useState("");
  const [folderPath, setFolderPath] = useState("");
  const [imports, setImports] = useState<ImportCandidate[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const detected = imports.reduce((total, candidate) => total + Object.values(candidate.content).reduce((sum, list) => sum + (list?.length ?? 0), 0), 0);

  const pickFolder = async () => {
    if (!desktop?.pickFolder) return;
    const picked = await desktop.pickFolder({ title: "Select Minecraft or launcher instance folder" });
    if (!picked) return;
    setFolderName(picked.name);
    setFolderPath(picked.path);
    setScanning(true);
    setError(null);
    try {
      const result = await desktop.scanProfileContent<{
        profile?: Omit<Profile, "id" | "active">;
        content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>;
        imports?: ImportCandidate[];
      }>({ path: picked.path, projectTitle: picked.name });
      const candidates = result.imports?.length ? result.imports : result.profile ? [{ path: picked.path, profile: result.profile, content: result.content }] : [];
      setImports(candidates);
      if (candidates.length === 0) setError("No Minecraft instance or content folders were detected in this path.");
    } catch (scanError) {
      setImports([]);
      setError(scanError instanceof Error ? scanError.message : "Could not scan this launcher path.");
    } finally {
      setScanning(false);
    }
  };

  const importProfiles = () => {
    if (imports.length === 0) return;
    for (const candidate of imports) {
      const id = addProfile(candidate.profile);
      setProfileContent(id, candidate.content);
    }
    pushToast({ kind: "success", title: imports.length === 1 ? "Instance imported" : `${imports.length} instances imported`, description: `${detected} real content records were scanned from disk.` });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-white/15 bg-black">
        <header className="flex items-center justify-between border-b border-white/10 p-6"><div><h2 className="text-2xl font-black">Import instance</h2><p className="mt-1 text-sm text-mist-500">Read the real version, loader and installed content from another launcher.</p></div><button onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-white/[.06]"><X className="size-5" /></button></header>
        <div className="space-y-4 p-6">
          {desktop ? <button disabled={scanning} onClick={() => void pickFolder()} className="grid min-h-11 w-full place-items-center rounded-xl border border-white/15 bg-white/[.05] px-4 font-bold hover:border-accent-500/50 disabled:opacity-50">{scanning ? <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Scanning files and manifests…</span> : folderName || "Select Minecraft or launcher path"}</button> : <label className="grid min-h-11 w-full cursor-pointer place-items-center rounded-xl border border-white/15 bg-white/[.05] px-4 font-bold hover:border-accent-500/50"><input type="file" className="hidden" multiple {...{ webkitdirectory: "true", directory: "true" }} onChange={(event) => { const files = event.currentTarget.files; const name = files?.[0]?.webkitRelativePath?.split("/")?.[0] ?? "Imported instance"; setFolderName(name); if (files) { const content = contentFromFiles(files); setImports([{ profile: { name, version: "Unknown", loader: "Vanilla", java: "Java 21+", memory: "4.0GB", performancePack: false, lastPlayed: "Never" }, content }]); } }} />{folderName || "Select launcher instance folder"}</label>}
          {folderName && !scanning && imports.length > 0 && <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="break-words text-sm font-bold text-mist-200">{folderPath || folderName}</p><p className="mt-1 text-sm text-mist-500">Detected {imports.length} instance{imports.length === 1 ? "" : "s"} and {detected} content record{detected === 1 ? "" : "s"}.</p><div className="mt-3 space-y-2">{imports.slice(0, 4).map((candidate) => <div key={candidate.path || candidate.profile.name} className="flex items-center justify-between rounded-lg border border-white/[.08] px-3 py-2 text-xs"><b>{candidate.profile.name}</b><span className="text-mist-500">Minecraft {candidate.profile.version} · {candidate.profile.loader}</span></div>)}</div></div>}
          {error && <p className="rounded-xl border border-danger-500/25 bg-danger-500/[.07] p-3 text-sm text-danger-400">{error}</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-white/10 p-4"><button onClick={onBack} className="rounded-xl border border-white/15 px-4 font-bold">← Back</button><PrimaryButton disabled={scanning || imports.length === 0} onClick={importProfiles}>{scanning ? "Scanning…" : `Import ${imports.length || ""} instance${imports.length === 1 ? "" : "s"}`}</PrimaryButton></footer>
      </div>
    </div>
  );
}

function UploadModpackDialog({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { addProfile, setProfileContent, pushToast } = useApp();
  const desktop = typeof window !== "undefined" ? window.peraDesktop : undefined;
  const [fileName, setFileName] = useState("");
  const [filePath, setFilePath] = useState("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickNativeFile = async () => {
    const picked = await desktop?.pickFile?.({ title: "Select modpack", filters: [{ name: "Modpacks", extensions: ["mrpack", "zip"] }] });
    if (!picked) return;
    setFileName(picked.name);
    setFilePath(picked.path);
    setError(null);
  };

  const importModpack = async () => {
    if (!desktop?.importModpack || !filePath) {
      setError("Real .mrpack imports require the Electron desktop launcher.");
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const result = await desktop.importModpack<{
        profileId: string;
        profile: Omit<Profile, "id" | "active">;
        content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>;
      }>({ path: filePath });
      const id = addProfile(result.profile, result.profileId);
      setProfileContent(id, result.content);
      const detected = Object.values(result.content).reduce((sum, list) => sum + (list?.length ?? 0), 0);
      pushToast({ kind: "success", title: "Modpack imported", description: `${result.profile.name} imported with ${detected} real content records.` });
      onClose();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Could not import this modpack.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-white/15 bg-black">
        <header className="flex items-start justify-between border-b border-white/10 p-6"><div><h2 className="text-2xl font-black">Upload a modpack</h2><p className="mt-1 text-sm text-mist-500">The archive will be parsed, downloaded and scanned—no placeholder profile data.</p></div><button disabled={importing} onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-white/[.06] disabled:opacity-40"><X className="size-5" /></button></header>
        <div className="space-y-4 p-6">
          <button disabled={importing || !desktop} onClick={() => void pickNativeFile()} className="grid min-h-36 w-full place-items-center rounded-2xl border border-dashed border-white/20 bg-white/[.03] p-6 text-center text-mist-400 hover:border-accent-500/50 hover:bg-accent-500/[.05] disabled:cursor-not-allowed disabled:opacity-50"><span><b className="block text-mist-200">{fileName || "Choose a .mrpack or .zip file"}</b><small className="mt-2 block break-all text-mist-500">{filePath || "Modrinth index, overrides, version and loader will be detected automatically."}</small></span></button>
          {importing && <div className="flex items-center gap-3 rounded-xl border border-accent-500/20 bg-accent-500/[.06] p-4"><Loader2 className="size-5 animate-spin text-accent-400" /><span><b className="block text-sm">Importing real modpack files…</b><small className="text-mist-500">Downloading indexed files and scanning installed content.</small></span></div>}
          {error && <p className="rounded-xl border border-danger-500/25 bg-danger-500/[.07] p-3 text-sm text-danger-400">{error}</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-white/10 p-4"><button disabled={importing} onClick={onBack} className="rounded-xl border border-white/15 px-4 font-bold disabled:opacity-40">← Back</button><PrimaryButton disabled={!filePath || importing} onClick={() => void importModpack()}>{importing ? <><Loader2 className="size-4 animate-spin" />Importing…</> : "Import modpack"}</PrimaryButton></footer>
      </div>
    </div>
  );
}

function NewProfileDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<"menu" | "custom" | "import" | "upload">("menu");
  if (mode === "custom") return <CustomSetupDialog onClose={onClose} onBack={() => setMode("menu")} />;
  if (mode === "import") return <ImportInstanceDialog onClose={onClose} onBack={() => setMode("menu")} />;
  if (mode === "upload") return <UploadModpackDialog onClose={onClose} onBack={() => setMode("menu")} />;
  const rows = [
    { title: "Custom setup", desc: "Start from scratch by picking a loader and game version.", action: () => setMode("custom") },
    { title: "Start from a mod or modpack", desc: "Choose a project and we'll use its latest version.", action: () => { onClose(); router.push("/discover"); } },
    { title: "Upload a modpack", desc: "Install a modpack from a .mrpack or .zip file on your device.", action: () => setMode("upload") },
    { title: "Import instance", desc: "Import from another launcher instance.", action: () => setMode("import") },
  ];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-white/15 bg-[#090a0c] text-white shadow-[0_24px_80px_rgba(0,0,0,.7)]">
        <header className="flex items-center justify-between border-b border-white/10 bg-white/[.025] p-6">
          <h2 className="text-2xl font-black">Create instance</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-full border border-white/10 bg-white/[.04] text-mist-400 hover:bg-accent-500/15 hover:text-white">
            <X className="size-5" />
          </button>
        </header>
        <div className="max-h-[520px] overflow-y-auto p-6">
          <b>Already know what you want to play?</b>
          <div className="relative mt-3">
            <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-mist-500" />
            <input
              placeholder="Search mods, modpacks, and more..."
              className="h-11 w-full rounded-2xl border border-accent-500/55 bg-black pl-11 text-mist-100 outline-none transition-colors placeholder:text-mist-600 focus:border-accent-400 focus:ring-2 focus:ring-accent-500/20"
            />
          </div>
          <div className="my-5 flex items-center gap-3 text-mist-500">
            <span className="h-px flex-1 bg-white/15" />or<span className="h-px flex-1 bg-white/15" />
          </div>
          <b>Choose instance type</b>
          <div className="mt-3 space-y-3">
            {rows.map((row) => (
              <button key={row.title} onClick={row.action} className="group flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[.035] p-4 text-left transition-colors hover:border-accent-500/45 hover:bg-accent-500/[.08]">
                <span className="grid size-14 place-items-center rounded-2xl border border-white/10 bg-black text-accent-300 group-hover:border-accent-500/45">
                  <Plus className="size-5" />
                </span>
                <span>
                  <b className="block">{row.title}</b>
                  <small className="text-mist-400">{row.desc}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProfilesPage() {
  const { profiles, deleteProfile, setProfileContent, pushToast } = useApp();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [content, setContent] = useState<{ profile: Profile; section: ContentSection } | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [repairing, setRepairing] = useState<{ profile: Profile; installId: string; progress: number; message: string; error?: string } | null>(null);
  const active = profiles.find((p) => p.active);
  const others = useMemo(() => profiles.filter((p) => !p.active), [profiles]);

  useEffect(() => {
    if (!window.peraDesktop?.onMinecraftInstallProgress) return;
    return window.peraDesktop.onMinecraftInstallProgress((update) => {
      setRepairing((current) => current && current.installId === update.installId ? {
        ...current,
        progress: Math.max(current.progress, Math.floor(update.progress ?? current.progress)),
        message: update.message ?? current.message,
        error: update.error ?? current.error,
      } : current);
    });
  }, []);

  const openFolder = async (profile: Profile) => {
    if (!window.peraDesktop?.ensureProfileFolders) {
      pushToast({ kind: "info", title: "Profile directory", description: `%APPDATA%\\.peraclient\\profiles\\${profile.id}` });
      return;
    }
    const result = await window.peraDesktop.ensureProfileFolders(profile.id);
    await window.peraDesktop.openPath(result.path);
  };
  const repair = async (profile: Profile) => {
    if (!window.peraDesktop?.installMinecraftVersion) {
      pushToast({ kind: "error", title: "Desktop required", description: "Game-file repair requires the Electron launcher." });
      return;
    }
    const installId = uid("minecraft-repair");
    setRepairing({ profile, installId, progress: 1, message: "Fetching Mojang version manifest" });
    try {
      await window.peraDesktop.installMinecraftVersion({
        profileId: profile.id,
        profile,
        installId,
        repair: true,
      });
      const result = await window.peraDesktop.scanProfileContent<{ content: Partial<Record<ProfileContentSection, ProfileContentItem[]>> }>({ profileId: profile.id, projectTitle: profile.name });
      setProfileContent(profile.id, result.content);
      pushToast({ kind: "success", title: "Repair complete", description: `Minecraft ${profile.version} and ${profile.name}'s content were verified.` });
      setRepairing(null);
    } catch (error) {
      const cancelled = error instanceof Error && /cancel/i.test(error.message);
      if (cancelled) {
        setRepairing(null);
        pushToast({ kind: "warning", title: "Repair cancelled", description: `${profile.name} was left unchanged.` });
      } else {
        const message = error instanceof Error ? error.message : "Could not repair this profile.";
        setRepairing((current) => current ? { ...current, error: message, message: "Repair failed" } : null);
        pushToast({ kind: "error", title: "Repair failed", description: message });
      }
    }
  };
  const deleteProfileCompletely = async () => {
    if (!deleting) return;
    const target = deleting;
    try {
      if (window.peraDesktop?.deleteProfileFiles) await window.peraDesktop.deleteProfileFiles(target.id);
      deleteProfile(target.id);
      pushToast({ kind: "success", title: "Profile deleted", description: `${target.name} and its launcher-managed files were removed.` });
      setDeleting(null);
    } catch (error) {
      pushToast({ kind: "error", title: "Delete failed", description: error instanceof Error ? error.message : "Could not remove this profile folder." });
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-80px)] overflow-hidden rounded-xl border border-white/10 bg-black p-6">
      <div className="relative">
        <header className="mb-9 flex items-start justify-between">
          <div className="flex items-center gap-4"><span className="grid size-13 place-items-center rounded-2xl bg-accent-500/20 text-accent-300 shadow-[0_12px_30px_rgba(199,24,37,.18)]"><Folder className="size-7" /></span><span><h1 className="text-[28px] font-black">Profiles</h1><p className="text-mist-400">Manage your game configurations</p></span></div>
          <PrimaryButton onClick={() => setCreating(true)} className="mt-1 min-w-36"><Plus className="size-4" />New Profile</PrimaryButton>
        </header>
        <div className="grid gap-4 xl:grid-cols-3">
          {active && <ProfileTile profile={active} onEdit={() => setEditing(active)} onContent={() => setContent({ profile: active, section: "overview" })} onFolder={() => void openFolder(active)} onRepair={() => void repair(active)} onDelete={() => setDeleting(active)} />}
          {others.map((profile) => <ProfileTile key={profile.id} profile={profile} onEdit={() => setEditing(profile)} onContent={() => setContent({ profile, section: "overview" })} onFolder={() => void openFolder(profile)} onRepair={() => void repair(profile)} onDelete={() => setDeleting(profile)} />)}
        </div>
      </div>
      {creating && <NewProfileDialog onClose={() => setCreating(false)} />}
      {editing && <EditProfileDialog profile={editing} onClose={() => setEditing(null)} />}
      {content && <ContentManager profile={content.profile} initial={content.section} onClose={() => setContent(null)} />}
      {repairing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="repair-title" className="w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/15 bg-[#090a0c] shadow-2xl">
            <header className="border-b border-white/10 p-5">
              <h2 id="repair-title" className="text-xl font-black">{repairing.error ? "Repair failed" : `Repairing ${repairing.profile.name}`}</h2>
              <p className="mt-1 text-sm text-mist-500">Minecraft {repairing.profile.version} client, libraries, assets and natives</p>
            </header>
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                {repairing.error ? <X className="size-5 text-danger-400" /> : <Loader2 className="size-5 animate-spin text-accent-400" />}
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{repairing.message}</b><small className="text-mist-500">{repairing.progress}% complete</small></span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/[.08]"><div className="h-full rounded-full bg-accent-500 transition-[width] duration-150" style={{ width: `${repairing.progress}%` }} /></div>
              {repairing.error && <p className="rounded-xl border border-danger-500/25 bg-danger-500/[.07] p-3 text-sm text-danger-400">{repairing.error}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-white/10 p-4">
              {repairing.error ? (
                <>
                  <button onClick={() => setRepairing(null)} className="h-10 rounded-xl border border-white/15 px-4 text-sm font-bold">Close</button>
                  <PrimaryButton onClick={() => void repair(repairing.profile)}>Retry repair</PrimaryButton>
                </>
              ) : (
                <button onClick={() => void window.peraDesktop?.cancelMinecraftInstall?.(repairing.installId)} className="h-10 rounded-xl border border-white/15 px-4 text-sm font-bold text-mist-300 hover:text-white">Cancel</button>
              )}
            </footer>
          </div>
        </div>
      )}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name}?`} description="This removes the profile, its installed modpack files and saved launcher metadata. This action cannot be undone." confirmLabel="Delete Profile & Files" danger onConfirm={() => void deleteProfileCompletely()} />
    </div>
  );
}
