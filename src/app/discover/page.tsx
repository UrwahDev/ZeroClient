"use client";

import { AlertTriangle, Check, CheckCircle2, Compass, Download, ExternalLink, Heart, Loader2, PackageSearch, Plus, RefreshCw, Search, Star, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState, GhostButton, PageHeader, Pagination, PrimaryButton, Select, Skeleton } from "@/components/ui";
import { useApp } from "@/lib/store";
import type { DiscoverTab, ModrinthInstallRecord, ProfileContentItem, ProfileContentSection } from "@/lib/types";
import { cn, formatCount, timeAgo, uid } from "@/lib/utils";

type SortKey = "relevance" | "downloads" | "updated";
type ModrinthProject = {
  project_id: string;
  slug: string;
  title: string;
  author: string;
  description: string;
  downloads: number;
  follows: number;
  icon_url: string | null;
  categories: string[];
  project_type: string;
  date_modified: string;
  latest_version?: string;
};
type ModrinthVersionFile = { filename: string; url: string; size?: number; primary?: boolean };
type ModrinthVersion = {
  id: string;
  name: string;
  version_number: string;
  version_type: "release" | "beta" | "alpha";
  game_versions: string[];
  loaders: string[];
  files: ModrinthVersionFile[];
  date_published: string;
};
type VersionTypeFilter = "all" | "release" | "beta" | "alpha";
type VersionSortKey = "newest" | "oldest" | "minecraft";
type InstalledModpack = {
  profile: Parameters<ReturnType<typeof useApp>["addProfile"]>[0];
  profileId: string;
  content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>;
  path: string;
  updated?: boolean;
  installStatus?: ModrinthInstallRecord;
};

type InstallProgressEvent = {
  installId: string;
  phase?: string;
  message?: string;
  currentFile?: string;
  fileProgress?: number;
  progress?: number;
  completedFiles?: number;
  totalFiles?: number;
  logs?: string[];
  result?: InstalledModpack;
  error?: string;
};

const TABS: Array<{ id: DiscoverTab; label: string; placeholder: string }> = [
  { id: "modpacks", label: "Modpacks", placeholder: "Search modpacks..." },
  { id: "mods", label: "Mods", placeholder: "Search mods..." },
  { id: "resourcepacks", label: "Resource Packs", placeholder: "Search resource packs..." },
  { id: "datapacks", label: "Data Packs", placeholder: "Search data packs..." },
  { id: "shaders", label: "Shaders", placeholder: "Search shaders..." },
  { id: "servers", label: "Servers", placeholder: "Search servers..." },
];

const FEATURED_QUERIES = ["Light Craft - FPS Boost Max", "Spunky Optimized", "Fabulously Optimized"];

function VersionFilterControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-[11px] font-bold text-mist-500">{label}</span>
      <div className="[&>div]:w-full [&>div]:min-w-0">
        <Select
          srLabel={label}
        value={value}
          onChange={onChange}
          options={options}
        />
      </div>
    </div>
  );
}

function ProjectIcon({ item, size = 56 }: { item: ModrinthProject; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/[.05] font-black text-accent-300" style={{ width: size, height: size }}>
      {item.icon_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.icon_url} alt="" className="size-full object-cover" />
      ) : item.title.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()}
    </span>
  );
}

export default function DiscoverPage() {
  const { profiles, activeProfile, addProfile, profileContent, setProfileContent, pushToast, discoverFavorites, toggleDiscoverFavorite, modrinthInstalls, setModrinthInstall, clearModrinthProjectInstalls } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<DiscoverTab>("modpacks");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("relevance");
  const [perPage, setPerPage] = useState("20");
  const [page, setPage] = useState(1);
  const [favOnly, setFavOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<ModrinthProject[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [featured, setFeatured] = useState<ModrinthProject[]>([]);
  const [versionProject, setVersionProject] = useState<ModrinthProject | null>(null);
  const [versions, setVersions] = useState<ModrinthVersion[]>([]);
  const [versionFilter, setVersionFilter] = useState("");
  const [versionTypeFilter, setVersionTypeFilter] = useState<VersionTypeFilter>("all");
  const [versionLoaderFilter, setVersionLoaderFilter] = useState("");
  const [versionSort, setVersionSort] = useState<VersionSortKey>("newest");
  const [versionSearch, setVersionSearch] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [versionLoading, setVersionLoading] = useState(false);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);
  const [installingContentProjectId, setInstallingContentProjectId] = useState<string | null>(null);
  const [activeInstallId, setActiveInstallId] = useState<string | null>(null);
  const tabMeta = TABS.find((t) => t.id === tab)!;

  useEffect(() => {
    if (!window.peraDesktop?.onInstallProgress) return;
    return window.peraDesktop.onInstallProgress((payload) => {
      const update = payload as InstallProgressEvent;
      setModrinthInstall(update.installId, (prev) => {
        const nextLogs = [...(prev?.logs ?? []), ...(update.logs ?? [])].slice(-80);
        const status =
          update.phase === "complete" ? "installed" :
          update.phase === "failed" ? "failed" :
          update.phase === "cancelled" ? "cancelled" :
          prev?.status ?? "installing";
        return {
          installId: update.installId,
          status,
          projectId: prev?.projectId ?? update.result?.installStatus?.projectId ?? "",
          projectTitle: prev?.projectTitle ?? "",
          versionId: prev?.versionId ?? update.result?.installStatus?.versionId ?? "",
          versionNumber: prev?.versionNumber ?? "",
          profileId: update.result?.profileId ?? prev?.profileId,
          path: update.result?.path ?? prev?.path,
          progress: Math.max(prev?.progress ?? 0, Math.floor(update.progress ?? prev?.progress ?? 0)),
          completedFiles: update.completedFiles ?? prev?.completedFiles,
          totalFiles: update.totalFiles ?? prev?.totalFiles,
          currentFile: update.currentFile ?? prev?.currentFile,
          fileProgress: update.fileProgress ?? prev?.fileProgress,
          message: update.message ?? prev?.message,
          logs: nextLogs,
          startedAt: prev?.startedAt ?? new Date().toISOString(),
          completedAt: status === "installed" || status === "failed" || status === "cancelled" ? new Date().toISOString() : prev?.completedAt,
          error: update.error ?? prev?.error,
        };
      });
    });
  }, [setModrinthInstall]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => setLoading(true), 0);
    const index = sort === "updated" ? "updated" : sort === "downloads" ? "downloads" : "relevance";
    const limit = Number(perPage);
    const offset = (page - 1) * limit;
    fetch(`/api/modrinth/search?${new URLSearchParams({ type: tab, query, index, limit: perPage, offset: String(offset) }).toString()}`, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error("failed")))
      .then((data: { hits?: ModrinthProject[]; total_hits?: number }) => {
        setProjects(data.hits ?? []);
        setTotalResults(data.total_hits ?? data.hits?.length ?? 0);
      })
      .catch(() => { if (!controller.signal.aborted) { setProjects([]); setTotalResults(0); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, perPage, query, sort, tab]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(FEATURED_QUERIES.map((q) => fetch(`/api/modrinth/search?${new URLSearchParams({ type: "modpacks", query: q, index: "relevance" }).toString()}`, { signal: controller.signal }).then((r) => r.json())))
      .then((responses: Array<{ hits?: ModrinthProject[] }>) => setFeatured(responses.map((r) => r.hits?.[0]).filter(Boolean) as ModrinthProject[]))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const list = favOnly ? projects.filter((p) => discoverFavorites.has(p.project_id)) : projects;
    return list;
  }, [discoverFavorites, favOnly, projects]);
  const per = Number(perPage);
  const effectiveTotal = favOnly ? filtered.length : totalResults;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / per));
  const safePage = Math.min(page, totalPages);
  const visible = filtered;

  const loadProjectVersions = (item: ModrinthProject) => {
    setVersionLoading(true);
    setVersionError(null);
    fetch(`https://api.modrinth.com/v2/project/${item.project_id}/version`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`Modrinth returned ${response.status}`)))
      .then((data: ModrinthVersion[]) => {
        setVersions(data);
        const firstInstallable = data.find((version) => version.files.some((file) => file.filename.toLowerCase().endsWith(".mrpack")));
        setSelectedVersionId(firstInstallable?.id ?? data[0]?.id ?? null);
      })
      .catch((error) => {
        setVersions([]);
        setVersionError(error instanceof Error ? error.message : "Could not connect to Modrinth.");
      })
      .finally(() => setVersionLoading(false));
  };

  const installProject = async (item: ModrinthProject) => {
    if (tab !== "modpacks" && profiles.length === 0) {
      pushToast({ kind: "error", title: "Create a profile first", description: "First make any profile or download a modpack before installing content." });
      return;
    }
    if (tab === "modpacks") {
      setVersionProject(item);
      setVersionFilter("");
      setVersionTypeFilter("all");
      setVersionLoaderFilter("");
      setVersionSort("newest");
      setVersionSearch("");
      setSelectedVersionId(null);
      setActiveInstallId(null);
      loadProjectVersions(item);
      return;
    }
    if (tab === "datapacks") {
      pushToast({ kind: "warning", title: "Data pack install is not available yet", description: "Task 4 covers mods, resource packs, and shaders." });
      return;
    }
    if (tab === "servers") return;
    if (!activeProfile) {
      pushToast({ kind: "error", title: "Choose a profile first", description: "Select the profile where this content should be installed." });
      return;
    }
    if (!window.peraDesktop?.installModrinthContent) {
      pushToast({ kind: "error", title: "Desktop required", description: "Real content installs only work in Electron." });
      return;
    }

    const section = tab as Extract<ProfileContentSection, "mods" | "resourcepacks" | "shaders">;
    const installId = uid("content");
    setInstallingContentProjectId(item.project_id);
    try {
      const result = await window.peraDesktop.installModrinthContent<{
        versionNumber: string;
        dependenciesInstalled: number;
        content: Partial<Record<ProfileContentSection, ProfileContentItem[]>>;
      }>({
        installId,
        profileId: activeProfile.id,
        profile: activeProfile,
        projectId: item.project_id,
        section,
      });
      setProfileContent(activeProfile.id, result.content);
      pushToast({
        kind: "success",
        title: "Installed",
        description: `${item.title} ${result.versionNumber} is ready${result.dependenciesInstalled ? ` with ${result.dependenciesInstalled} required ${result.dependenciesInstalled === 1 ? "dependency" : "dependencies"}` : ""}.`,
      });
    } catch (error) {
      pushToast({ kind: "error", title: "Install failed", description: error instanceof Error ? error.message : `Could not install ${item.title}.` });
    } finally {
      setInstallingContentProjectId(null);
    }
  };

  const installVersion = async (version: ModrinthVersion) => {
    if (!versionProject) return;
    if (!window.peraDesktop) {
      pushToast({ kind: "error", title: "Desktop required", description: "Real modpack installs only work in Electron." });
      return;
    }
    const installId = uid("install");
    setInstallingVersionId(version.id);
    setActiveInstallId(installId);
    setModrinthInstall(installId, {
      installId,
      status: "installing",
      projectId: versionProject.project_id,
      projectTitle: versionProject.title,
      versionId: version.id,
      versionNumber: version.version_number,
      progress: 0,
      completedFiles: 0,
      totalFiles: 0,
      fileProgress: 0,
      message: "Starting install",
      logs: [`Starting ${versionProject.title} ${version.version_number}`],
      startedAt: new Date().toISOString(),
    });
    try {
      const existingInstall = Object.values(modrinthInstalls).find((record) => record.status === "installed" && record.projectId === versionProject.project_id);
      const result = await window.peraDesktop.installModrinthModpack<InstalledModpack>({ project: versionProject, version, installId, existingProfileId: existingInstall?.profileId });
      const profileId = addProfile(result.profile, result.profileId);
      setProfileContent(profileId, result.content);
      clearModrinthProjectInstalls(versionProject.project_id, installId);
      setModrinthInstall(installId, (prev) => ({
        ...prev!,
        ...(result.installStatus ?? {}),
        profileId,
        path: result.path,
        status: "installed",
        progress: 100,
        message: "Install complete",
        completedAt: new Date().toISOString(),
        logs: [...(prev?.logs ?? []), "Profile content refreshed from disk"].slice(-80),
      }));
      pushToast({ kind: "success", title: result.updated ? "Modpack updated" : "Modpack installed", description: `${versionProject.title} ${version.version_number} is ready.` });
    } catch (error) {
      const cancelled = error instanceof Error && (error.name === "AbortError" || error.message === "Install cancelled");
      setModrinthInstall(installId, (prev) => ({
        ...prev!,
        status: cancelled ? "cancelled" : "failed",
        progress: prev?.progress ?? 0,
        message: cancelled ? "Install cancelled" : "Install failed",
        completedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : "Could not install this modpack.",
        logs: [...(prev?.logs ?? []), cancelled ? "Install cancelled" : `Install failed: ${error instanceof Error ? error.message : "Unknown error"}`].slice(-80),
      }));
      pushToast({ kind: cancelled ? "warning" : "error", title: cancelled ? "Install cancelled" : "Install failed", description: cancelled ? `${versionProject.title} install was cancelled.` : error instanceof Error ? error.message : "Could not install this modpack." });
    } finally {
      setInstallingVersionId(null);
    }
  };

  const cancelInstall = async () => {
    if (!activeInstallId) return;
    await window.peraDesktop?.cancelModrinthInstall?.(activeInstallId);
  };

  const installedVersionRecords = useMemo(() => new Map(Object.values(modrinthInstalls).filter((record) => record.status === "installed").map((record) => [record.versionId, record])), [modrinthInstalls]);
  const installedProjectIds = useMemo(() => new Set(Object.values(modrinthInstalls).filter((record) => record.status === "installed").map((record) => record.projectId)), [modrinthInstalls]);
  const installedContentProjectIds = useMemo(() => {
    if (!activeProfile || !["mods", "resourcepacks", "shaders"].includes(tab)) return new Set<string>();
    const section = tab as Extract<ProfileContentSection, "mods" | "resourcepacks" | "shaders">;
    return new Set((profileContent[activeProfile.id]?.[section] ?? []).map((item) => item.modrinthProjectId).filter((id): id is string => !!id));
  }, [activeProfile, profileContent, tab]);
  const filteredVersions = useMemo(() => versions.filter((version) => {
      const matchesGame = !versionFilter || version.game_versions.includes(versionFilter);
      const matchesType = versionTypeFilter === "all" || version.version_type === versionTypeFilter;
      const matchesLoader = !versionLoaderFilter || version.loaders.some((loader) => loader.toLowerCase() === versionLoaderFilter);
      const text = `${version.name} ${version.version_number} ${version.game_versions.join(" ")} ${version.loaders.join(" ")}`.toLowerCase();
      const matchesSearch = !versionSearch.trim() || text.includes(versionSearch.trim().toLowerCase());
      return matchesGame && matchesType && matchesLoader && matchesSearch;
    }).sort((a, b) => {
      if (versionSort === "oldest") return new Date(a.date_published).getTime() - new Date(b.date_published).getTime();
      if (versionSort === "minecraft") {
        const aGame = a.game_versions[0] ?? "";
        const bGame = b.game_versions[0] ?? "";
        return bGame.localeCompare(aGame, undefined, { numeric: true }) || new Date(b.date_published).getTime() - new Date(a.date_published).getTime();
      }
      return new Date(b.date_published).getTime() - new Date(a.date_published).getTime();
    }), [versionFilter, versionLoaderFilter, versionSearch, versionSort, versionTypeFilter, versions]);
  const gameVersions = Array.from(new Set(versions.flatMap((version) => version.game_versions))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const versionLoaders = Array.from(new Set(versions.flatMap((version) => version.loaders.map((loader) => loader.toLowerCase())))).sort();
  const installedProjectRecord = versionProject ? Object.values(modrinthInstalls).find((record) => record.status === "installed" && record.projectId === versionProject.project_id) : undefined;
  const activeInstall = activeInstallId ? modrinthInstalls[activeInstallId] : null;
  const installFinished = activeInstall?.status === "installed" || activeInstall?.status === "failed" || activeInstall?.status === "cancelled";
  const installationRunning = activeInstall?.status === "installing";
  const installationFailed = activeInstall?.status === "failed";
  const selectedVersion = versions.find((version) => version.id === selectedVersionId) ?? null;
  const selectedInstallRecord = selectedVersion ? installedVersionRecords.get(selectedVersion.id) : undefined;
  const selectedVersionActive = !!selectedInstallRecord?.profileId && selectedInstallRecord.profileId === activeProfile?.id;
  const selectedFile = selectedVersion?.files.find((file) => file.primary && file.filename.toLowerCase().endsWith(".mrpack"))
    ?? selectedVersion?.files.find((file) => file.filename.toLowerCase().endsWith(".mrpack"));
  const selectedVersionUnsupported = !!selectedVersion && !selectedFile;

  useEffect(() => {
    if (versionLoading) return;
    if (!selectedVersionId || !filteredVersions.some((version) => version.id === selectedVersionId)) {
      setSelectedVersionId(filteredVersions[0]?.id ?? null);
    }
  }, [filteredVersions, selectedVersionId, versionLoading]);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Compass className="size-5" />}
        title="Discover Content"
        description="Modpacks, mods, resource packs, shaders and servers"
        action={<button onClick={() => { setFavOnly((f) => !f); setPage(1); }} className={cn("inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3.5 text-[13px] font-bold", favOnly ? "border-danger-500/40 bg-danger-500/10 text-danger-400" : "border-white/10 bg-white/[0.03] text-mist-300 hover:text-white")}><Heart className={cn("size-4", favOnly && "fill-danger-400")} />Favorites <span>{discoverFavorites.size}</span></button>}
      />

      <section className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-ink-900 p-4">
          <div className="relative mb-3 flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.16em] text-accent-400">Featured content</p><h2 className="mt-1 text-[18px] font-black text-white">Install-ready picks</h2></div><Star className="size-5 text-accent-400" /></div>
          <div className="grid gap-3 md:grid-cols-3">
            {featured.map((item) => <button key={item.project_id} onClick={() => { setTab("modpacks"); setQuery(item.title); setPage(1); }} className="rounded-lg border border-white/[0.08] bg-black/25 p-3 text-left hover:border-accent-500/40"><div className="flex items-center gap-2.5"><ProjectIcon item={item} size={40} /><span className="min-w-0"><b className="block truncate text-[13px] text-mist-100">{item.title}</b><span className="text-[11px] text-mist-500">Modpack • {formatCount(item.downloads)}</span></span></div><p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-mist-500">{item.description}</p></button>)}
          </div>
        </div>
        <div className="grid gap-2 rounded-xl border border-white/[0.09] bg-black/25 p-3">
          <div className="flex items-center gap-3 rounded-lg bg-white/[0.035] p-3"><Download className="size-4 text-accent-400" /><span><b className="block text-[13px] text-mist-100">{formatCount(totalResults)}</b><small className="text-mist-500">projects indexed</small></span></div>
          <div className="flex items-center gap-3 rounded-lg bg-white/[0.035] p-3"><Star className="size-4 text-accent-400" /><span><b className="block text-[13px] text-mist-100">{discoverFavorites.size}</b><small className="text-mist-500">saved favorites</small></span></div>
        </div>
      </section>

      <div role="tablist" className="flex gap-2 overflow-x-auto rounded-xl border border-white/[0.07] bg-black/40 p-1">
        {TABS.map((t) => <button key={t.id} onClick={() => { setTab(t.id); setQuery(""); setPage(1); }} className={cn("whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-bold", t.id === tab ? "bg-accent-500 text-white" : "text-mist-500 hover:bg-white/[.05] hover:text-white")}>{t.label}</button>)}
      </div>

      <div className="relative"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-mist-600" /><input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={tabMeta.placeholder} className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-ink-800/80 pl-10 pr-4 text-[13.5px] text-mist-100 outline-none focus:border-accent-500/50" /></div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Select label="Sort by:" value={sort} onChange={(v) => { setSort(v as SortKey); setPage(1); }} options={[{ value: "relevance", label: "Relevance" }, { value: "downloads", label: "Most downloaded" }, { value: "updated", label: "Recently updated" }]} />
        <Select label="View:" value={perPage} onChange={(v) => { setPerPage(v); setPage(1); }} options={[{ value: "20", label: "20" }, { value: "40", label: "40" }, { value: "60", label: "60" }]} />
        <div className="ml-auto"><Pagination page={safePage} total={totalPages} onChange={setPage} /></div>
      </div>

      {loading ? <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="fc-panel flex gap-3.5 rounded-xl p-4"><Skeleton className="size-14 shrink-0 rounded-xl" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-4/5" /></div></div>)}</div> : visible.length === 0 ? <EmptyState icon={<PackageSearch className="size-5" />} title={`No ${tabMeta.label.toLowerCase()} found`} description="Try a different search, or browse another category." action={<GhostButton onClick={() => { setQuery(""); setFavOnly(false); }}>Clear search & filters</GhostButton>} /> : <>
        <p className="mb-3 text-[12.5px] font-medium text-mist-600">Showing <span className="font-bold text-mist-300">{visible.length}</span> of <span className="font-bold text-mist-300">{formatCount(effectiveTotal)}</span> results</p>
        <div className="space-y-3">{visible.map((item) => {
          const projectInstalled = tab === "modpacks" ? installedProjectIds.has(item.project_id) : installedContentProjectIds.has(item.project_id);
          const projectInstalling = installingContentProjectId === item.project_id;
          return <article key={item.project_id} className="fc-panel fc-card-hover flex gap-3.5 rounded-xl p-4"><ProjectIcon item={item} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-[14.5px] font-extrabold text-mist-100">{item.title}</h3><span className="text-[12.5px] text-mist-600">by {item.author}</span><ExternalLink className="size-3.5 text-mist-600" /></div><p className="mt-1 line-clamp-2 text-[12.5px] text-mist-500">{item.description}</p><div className="mt-2 flex flex-wrap gap-1.5">{item.categories.slice(0, 4).map((t) => <span key={t} className="rounded-md border border-white/[0.09] bg-white/[0.03] px-1.5 py-0.5 text-[11px] text-mist-500">{t}</span>)}</div></div><div className="flex w-[140px] shrink-0 flex-col items-end gap-2"><button disabled={projectInstalling || tab === "servers"} onClick={() => void installProject(item)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-3.5 text-[12.5px] font-bold disabled:cursor-not-allowed disabled:opacity-55", projectInstalled ? "border-success-500/40 bg-success-500/10 text-success-400 hover:bg-success-500/20" : "border-accent-500/50 bg-accent-500/[0.08] text-accent-400 hover:bg-accent-500/20")}>{projectInstalling ? <><Loader2 className="size-3.5 animate-spin" />Installing</> : projectInstalled ? <><Check className="size-3.5" />{tab === "modpacks" ? "Manage versions" : "Update"}</> : <><Plus className="size-3.5" />Install</>}</button><div className="text-right text-[12px] font-semibold text-mist-300">↧ {formatCount(item.downloads)}<button onClick={() => toggleDiscoverFavorite(item.project_id)} className="ml-2 text-danger-400">♥ {formatCount(item.follows)}</button></div><span className="text-[11.5px] text-mist-600">{timeAgo(item.date_modified)}</span></div></article>;
        })}</div>
      </>}
      {versionProject && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="modpack-install-title" className="flex h-[min(760px,calc(100dvh-24px))] w-full max-w-[800px] flex-col overflow-hidden rounded-xl border border-white/[.13] bg-[#090a0c] text-white shadow-[0_24px_80px_rgba(0,0,0,.62)]">
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/[.09] px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3.5">
                <ProjectIcon item={versionProject} size={52} />
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[.16em] text-accent-400">Install modpack</p>
                  <h2 id="modpack-install-title" className="mt-0.5 truncate text-[19px] font-black leading-tight tracking-[-.015em] text-mist-100">{versionProject.title}</h2>
                  <p className="mt-1 truncate text-[12.5px] text-mist-500">Choose a compatible version for a new isolated profile.</p>
                </div>
              </div>
              <button aria-label="Close version picker" disabled={installationRunning} onClick={() => setVersionProject(null)} className="grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-mist-500 transition-colors duration-150 hover:border-white/10 hover:bg-white/[.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"><X className="size-[18px]" /></button>
            </header>

            <div className="shrink-0 space-y-3 border-b border-white/[.08] bg-[#0c0d0f] px-5 py-4 sm:px-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <VersionFilterControl label="Minecraft version" value={versionFilter} onChange={setVersionFilter} options={[{ value: "", label: "All versions" }, ...gameVersions.map((value) => ({ value, label: value }))]} />
                <VersionFilterControl label="Release channel" value={versionTypeFilter} onChange={(value) => setVersionTypeFilter(value as VersionTypeFilter)} options={[{ value: "all", label: "All channels" }, { value: "release", label: "Release" }, { value: "beta", label: "Beta" }, { value: "alpha", label: "Alpha" }]} />
                <VersionFilterControl label="Loader" value={versionLoaderFilter} onChange={setVersionLoaderFilter} options={[{ value: "", label: "All loaders" }, ...versionLoaders.map((loader) => ({ value: loader, label: loader === "neoforge" ? "NeoForge" : loader.charAt(0).toUpperCase() + loader.slice(1) }))]} />
                <VersionFilterControl label="Sort" value={versionSort} onChange={(value) => setVersionSort(value as VersionSortKey)} options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "minecraft", label: "Minecraft version" }]} />
              </div>
              <label className="relative block">
                <span className="sr-only">Search versions</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-mist-600" />
                <input value={versionSearch} onChange={(event) => setVersionSearch(event.target.value)} placeholder="Search by version, Minecraft release or loader…" className="h-11 w-full rounded-lg border border-white/[.11] bg-[#070809] pl-10 pr-3 text-[13px] font-semibold text-mist-100 outline-none transition-colors duration-150 placeholder:text-mist-600 hover:border-white/20 focus:border-accent-400 focus:ring-2 focus:ring-accent-500/15" />
              </label>
            </div>

            {activeInstall && (
              <section className={cn("shrink-0 border-b px-5 py-3.5 sm:px-6", activeInstall.status === "failed" ? "border-danger-500/25 bg-danger-500/[.07]" : activeInstall.status === "installed" ? "border-success-500/20 bg-success-500/[.06]" : "border-white/[.08] bg-white/[.025]") }>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border", activeInstall.status === "failed" ? "border-danger-500/30 bg-danger-500/10 text-danger-400" : activeInstall.status === "installed" ? "border-success-500/30 bg-success-500/10 text-success-400" : "border-accent-500/30 bg-accent-500/10 text-accent-300")}>
                      {activeInstall.status === "installing" ? <Loader2 className="size-4 animate-spin" /> : activeInstall.status === "installed" ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-black text-mist-100">{activeInstall.message ?? "Installing modpack"}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-mist-500">{activeInstall.error ?? activeInstall.currentFile ?? `${activeInstall.projectTitle} ${activeInstall.versionNumber}`}</p>
                    </div>
                  </div>
                  {installationRunning && <button onClick={() => void cancelInstall()} className="h-8 shrink-0 rounded-lg border border-white/10 px-3 text-[11.5px] font-bold text-mist-300 transition-colors hover:bg-white/[.06] hover:text-white">Stop</button>}
                </div>
                {installationRunning && <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[.08]"><div className="h-full rounded-full bg-accent-500 transition-[width] duration-200" style={{ width: `${Math.max(0, Math.min(100, activeInstall.progress))}%` }} /></div><div className="mt-1.5 flex justify-between text-[10.5px] font-semibold text-mist-600"><span>{activeInstall.progress}% complete</span><span>{activeInstall.completedFiles ?? 0}/{activeInstall.totalFiles ?? 0} files</span></div></>}
              </section>
            )}

            <div className="fc-modal-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6" role="radiogroup" aria-label="Available modpack versions">
              {versionLoading ? (
                <div className="space-y-2.5" aria-label="Loading versions">{[0, 1, 2, 3, 4].map((index) => <div key={index} className="flex h-[70px] items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.018] px-4"><Skeleton className="size-5 rounded-full" /><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-3.5 w-2/5" /><Skeleton className="h-3 w-3/5" /></div></div>)}</div>
              ) : versionError ? (
                <div className="grid min-h-52 place-items-center rounded-xl border border-danger-500/20 bg-danger-500/[.045] p-6 text-center"><div><span className="mx-auto grid size-10 place-items-center rounded-lg border border-danger-500/25 bg-danger-500/10 text-danger-400"><AlertTriangle className="size-5" /></span><h3 className="mt-3 text-sm font-black text-mist-100">Couldn’t load versions</h3><p className="mt-1 max-w-sm text-xs leading-relaxed text-mist-500">{versionError}. Check your connection and try again.</p><button onClick={() => loadProjectVersions(versionProject)} className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-white/12 bg-white/[.04] px-3 text-xs font-bold text-mist-200 hover:bg-white/[.08]"><RefreshCw className="size-3.5" />Try again</button></div></div>
              ) : filteredVersions.length === 0 ? (
                <div className="grid min-h-52 place-items-center rounded-xl border border-white/[.08] bg-white/[.018] p-6 text-center"><div><PackageSearch className="mx-auto size-6 text-mist-600" /><h3 className="mt-3 text-sm font-black text-mist-100">No versions found</h3><p className="mt-1 text-xs text-mist-500">Adjust the filters or clear the version search.</p><button onClick={() => { setVersionFilter(""); setVersionTypeFilter("all"); setVersionLoaderFilter(""); setVersionSearch(""); }} className="mt-4 h-9 rounded-lg border border-white/12 px-3 text-xs font-bold text-mist-300 hover:bg-white/[.06] hover:text-white">Clear filters</button></div></div>
              ) : (
                <div className="space-y-2.5">
                  {filteredVersions.map((version) => {
                    const installRecord = installedVersionRecords.get(version.id);
                    const versionInstalled = !!installRecord;
                    const versionActive = !!installRecord?.profileId && installRecord.profileId === activeProfile?.id;
                    const versionInstalling = installingVersionId === version.id;
                    const versionSelected = selectedVersionId === version.id;
                    const installable = version.files.some((file) => file.filename.toLowerCase().endsWith(".mrpack"));
                    return (
                      <button type="button" role="radio" aria-checked={versionSelected} key={version.id} disabled={installationRunning} onClick={() => setSelectedVersionId(version.id)} className={cn("group flex min-h-[70px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[border-color,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-55", versionSelected ? "border-accent-500/70 bg-accent-500/[.075]" : versionInstalled ? "border-success-500/20 bg-success-500/[.035] hover:border-success-500/35" : "border-white/[.09] bg-white/[.018] hover:border-white/[.18] hover:bg-white/[.035]") }>
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-150", versionSelected ? "border-accent-400 bg-accent-500" : "border-white/20 bg-black/20 group-hover:border-white/35")}>{versionSelected && <Check className="size-3 text-white" strokeWidth={3.5} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2"><b className="truncate text-[13.5px] font-extrabold text-mist-100">{version.name || version.version_number}</b><span className={cn("rounded-md border px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide", version.version_type === "release" ? "border-success-500/25 bg-success-500/[.07] text-success-400" : version.version_type === "beta" ? "border-yellow-500/25 bg-yellow-500/[.06] text-yellow-300" : "border-purple-500/25 bg-purple-500/[.07] text-purple-300")}>{version.version_type}</span>{versionInstalled && <span className="rounded-md border border-success-500/25 bg-success-500/[.08] px-1.5 py-0.5 text-[9.5px] font-black uppercase text-success-400">{versionActive ? "Active" : "Installed"}</span>}{!installable && <span className="rounded-md border border-danger-500/25 bg-danger-500/[.07] px-1.5 py-0.5 text-[9.5px] font-black uppercase text-danger-400">Unsupported</span>}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-mist-500"><span>{version.version_number}</span><span aria-hidden="true">•</span><span>Minecraft {version.game_versions.slice(0, 3).join(", ") || "Unknown"}</span><span aria-hidden="true">•</span><span>{version.loaders.join(", ") || "Unknown loader"}</span><span aria-hidden="true">•</span><span>{timeAgo(version.date_published)}</span></span>
                        </span>
                        <span className={cn("shrink-0 text-[11px] font-bold", versionSelected ? "text-accent-300" : "text-mist-600")}>{versionInstalling ? "Installing…" : versionSelected ? "Selected" : "Select"}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="flex shrink-0 flex-col gap-3 border-t border-white/[.1] bg-[#0c0d0f] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                {selectedVersion ? <><p className="truncate text-[12px] font-bold text-mist-200">{versionProject.title} · {selectedVersion.version_number}</p><p className="mt-0.5 truncate text-[11px] text-mist-600">{selectedFile ? `${selectedFile.filename}${selectedFile.size ? ` · ${(selectedFile.size / 1024 / 1024).toFixed(1)} MB` : ""}` : "No compatible .mrpack file in this version"}</p></> : <p className="text-xs text-mist-500">Select a version to continue</p>}
              </div>
              <div className="flex shrink-0 justify-end gap-2">
                <button disabled={installationRunning} onClick={() => setVersionProject(null)} className="h-10 rounded-lg border border-white/[.12] px-4 text-[12.5px] font-bold text-mist-300 transition-colors duration-150 hover:bg-white/[.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40">{installFinished && !installationFailed ? "Done" : "Cancel"}</button>
                {selectedInstallRecord ? <PrimaryButton onClick={() => { setVersionProject(null); router.push("/profiles"); }} className="h-10 min-w-40 px-4 text-[12.5px]"><Check className="size-4" />{selectedVersionActive ? "Open active profile" : "Open installed profile"}</PrimaryButton> : <PrimaryButton disabled={!selectedVersion || selectedVersionUnsupported || installationRunning || versionLoading || !!versionError} onClick={() => selectedVersion && void installVersion(selectedVersion)} className="h-10 min-w-44 px-4 text-[12.5px]">{installationRunning ? <><Loader2 className="size-4 animate-spin" />{installedProjectRecord ? "Updating…" : "Installing…"}</> : installationFailed ? <><RefreshCw className="size-4" />Retry installation</> : selectedVersionUnsupported ? "Unsupported version" : installedProjectRecord ? "Update to selected version" : "Install selected version"}</PrimaryButton>}
              </div>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
