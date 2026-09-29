"use client";

import {
  BadgeCheck, Check, Cpu, Download, ExternalLink, FolderOpen, Heart, History, Image as ImageIcon,
  Loader2, Pencil, Plus, Settings2, Star, Trash2, Users, Wrench,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { resolveSkinForAccount } from "@/lib/skin-resolver";
import type { Account, DiscoverItem, Friend, NewsItem, PartnerServer, Profile, SavedSkin } from "@/lib/types";
import { cn, formatCount, timeAgo } from "@/lib/utils";
import { Badge } from "./ui";
import { HeadAvatar, PixelAvatar, FlatSkinPreview, ServerIcon } from "./minecraft";
import { MinecraftSkinHead } from "./skin-viewer";

const SERVER_MEDIA: Record<string, string> = {
  Hypixel: "hypixel",
  Mineplex: "mineplex",
  "MCC Island": "mccisland",
  DonutSMP: "donutsmp",
  Hoplite: "hoplite",
  Wynncraft: "wynncraft",
  "2b2t": "2b2t",
  "Origin Realms": "originrealms",
  ManaCube: "manacube",
};

type PlayerHeadLookup = {
  found?: boolean;
  skinUrl?: string | null;
};

const playerHeadCache = new Map<string, string | null>();

function PremiumPlayerHead({ name, size = 34 }: { name: string; size?: number }) {
  const [skinUrl, setSkinUrl] = useState<string | null | undefined>(() => playerHeadCache.get(name.toLowerCase()));

  useEffect(() => {
    const key = name.toLowerCase();
    if (playerHeadCache.has(key)) {
      queueMicrotask(() => setSkinUrl(playerHeadCache.get(key)));
      return;
    }
    const controller = new AbortController();
    fetch(`/api/minecraft/profile?${new URLSearchParams({ username: name }).toString()}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((profile: PlayerHeadLookup | null) => {
        const next = profile?.found ? profile.skinUrl ?? null : null;
        playerHeadCache.set(key, next);
        setSkinUrl(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          playerHeadCache.set(key, null);
          setSkinUrl(null);
        }
      });
    return () => controller.abort();
  }, [name]);

  if (skinUrl) return <MinecraftSkinHead skinUrl={skinUrl} size={size} />;
  return <PixelAvatar palette="steve" size={size} />;
}

function serverMedia(server: PartnerServer) {
  if (server.logoUrl || server.backgroundUrl) {
    return {
      icon: server.logoUrl,
      background: server.backgroundUrl,
    };
  }
  const slug = SERVER_MEDIA[server.name];
  return slug ? {
    icon: `/server-media/${slug}/icon@2x.png`,
    background: `/server-media/${slug}/background@2x.png`,
  } : null;
}

/* ================= ProfileCard ================= */

export function ProfileCard({ profile, onEdit, onContent, onAdvanced, onDelete }: {
  profile: Profile;
  onEdit: () => void;
  onContent: () => void;
  onAdvanced: () => void;
  onDelete: () => void;
}) {
  const { setActiveProfile, pushToast } = useApp();
  return (
    <article
      className={cn(
        "fc-panel fc-card-hover group relative overflow-hidden rounded-xl",
        profile.active && "border-accent-500/40"
      )}
    >
      <div className={cn("h-[3px] w-full", profile.active ? "bg-gradient-to-r from-accent-600 via-accent-400 to-accent-600" : "bg-white/[0.06]")} />
      <div className="p-4">
        <div className="flex items-center gap-3">
          <HeadAvatar name={profile.name} size={46} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={cn("truncate text-[15px] font-extrabold tracking-tight", profile.active ? "text-accent-400" : "text-mist-100")}>
                {profile.name}
              </h3>
              {profile.active && (
                <Badge className="border-accent-500/50 bg-accent-500/15 text-accent-400">ACTIVE</Badge>
              )}
            </div>
            <p className="mt-0.5 text-[12px] text-mist-600">Last played {profile.lastPlayed}</p>
          </div>
          <button
            onClick={() => {
              setActiveProfile(profile.id);
              pushToast({ kind: "success", title: "Profile activated", description: `${profile.name} will be used on launch.` });
            }}
            aria-label={profile.active ? `${profile.name} is active` : `Set ${profile.name} as active`}
            title={profile.active ? "Active profile" : "Set as active"}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full border transition-all duration-200",
              profile.active
                ? "border-accent-400 bg-gradient-to-b from-accent-400 to-accent-600 text-[#1a1206] shadow-[0_6px_18px_rgba(245,165,36,0.4)]"
                : "border-white/10 bg-white/[0.04] text-mist-600 hover:border-accent-500/50 hover:text-accent-400"
            )}
          >
            <Check className="size-4" strokeWidth={3} />
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          <Badge className="border-accent-500/40 bg-accent-500/10 text-accent-400">{profile.version}</Badge>
          <Badge className="border-sky-500/30 bg-sky-500/10 text-sky-300">{profile.loader}</Badge>
          <Badge className="border-white/10 bg-white/[0.04] text-mist-300">
            <Cpu className="size-3" /> {profile.java}
          </Badge>
          <Badge className="border-white/10 bg-white/[0.04] text-mist-300">{profile.memory}</Badge>
          {profile.performancePack && (
            <Badge className="border-success-500/30 bg-success-500/10 text-success-400">
              <BadgeCheck className="size-3" /> Performance Pack
            </Badge>
          )}
        </div>
      </div>
      <div className="flex divide-x divide-white/[0.07] border-t border-white/[0.07]">
        <button onClick={onEdit} className="flex h-11 flex-1 items-center justify-center gap-1.5 text-[12.5px] font-semibold text-mist-300 transition-colors hover:bg-white/[0.04] hover:text-white">
          <Pencil className="size-3.5" /> Edit
        </button>
        <button onClick={onContent} className="flex h-11 flex-1 items-center justify-center gap-1.5 text-[12.5px] font-semibold text-mist-300 transition-colors hover:bg-white/[0.04] hover:text-white">
          <ImageIcon className="size-3.5" /> Content
        </button>
        <button
          onClick={() => pushToast({ kind: "info", title: "Folder preview", description: "Native file browsing is unavailable in the web preview." })}
          aria-label={`Open ${profile.name} folder`}
          title="Open folder"
          className="grid h-11 w-12 place-items-center text-mist-500 transition-colors hover:bg-white/[0.04] hover:text-white"
        >
          <FolderOpen className="size-4" />
        </button>
        <button onClick={onAdvanced} aria-label={`Advanced configuration for ${profile.name}`} title="Advanced configuration" className="grid h-11 w-12 place-items-center text-mist-500 transition-colors hover:bg-white/[0.04] hover:text-white">
          <Wrench className="size-4" />
        </button>
        <button onClick={onDelete} aria-label={`Delete ${profile.name}`} title="Delete" className="grid h-11 w-12 place-items-center text-mist-500 transition-colors hover:bg-danger-500/10 hover:text-danger-400">
          <Trash2 className="size-4" />
        </button>
      </div>
    </article>
  );
}

/* ================= ServerCard ================= */

export function ServerCard({ server, layout = "card" }: { server: PartnerServer; layout?: "card" | "row" }) {
  const { favoriteServers, toggleServerFavorite, pushToast } = useApp();
  const fav = favoriteServers.has(server.id);
  const media = serverMedia(server);

  if (layout === "row") {
    return (
      <article className="fc-panel fc-card-hover relative flex items-center gap-3 overflow-hidden rounded-xl px-3.5 py-3">
        {media?.background && <div className="absolute inset-0 opacity-45" style={{ background: `linear-gradient(90deg,rgba(5,7,10,.92),rgba(5,7,10,.7)),url("${media.background}") center/cover` }} />}
        {media?.icon ? <img src={media.icon} alt="" className="relative z-[1] size-10 rounded-lg object-cover" /> : <ServerIcon name={server.name} accent={server.accent} size={40} />}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13.5px] font-bold text-mist-100">{server.name}</h3>
          <p className="truncate font-mono text-[11.5px] text-mist-600">{server.address}</p>
        </div>
        <span className="relative z-[1] hidden items-center gap-1.5 text-[12px] font-semibold tabular-nums text-mist-300 sm:inline-flex">
          <span className={cn("size-1.5 rounded-full", server.online ? "bg-success-400" : "bg-mist-600")} />
          {server.players.toLocaleString()}
        </span>
        <button
          onClick={() => toggleServerFavorite(server.id)}
          aria-label={fav ? `Remove ${server.name} from favorites` : `Add ${server.name} to favorites`}
          aria-pressed={fav}
          className={cn("relative z-[1] grid size-8 place-items-center rounded-lg transition-colors", fav ? "text-accent-400" : "text-mist-600 hover:bg-white/[0.06] hover:text-mist-300")}
        >
          <Star className={cn("size-4", fav && "fill-accent-400")} />
        </button>
      </article>
    );
  }

  return (
    <article className="fc-panel fc-card-hover relative flex min-h-[216px] flex-col overflow-hidden rounded-xl p-4">
      {media?.background && <div className="absolute inset-0 opacity-50" style={{ background: `linear-gradient(180deg,rgba(6,8,12,.78),rgba(6,8,12,.94)),url("${media.background}") center/cover` }} />}
      <div className="relative z-[1] flex items-start gap-3">
        {media?.icon ? <img src={media.icon} alt="" className="size-[46px] rounded-lg object-cover" /> : <ServerIcon name={server.name} accent={server.accent} size={46} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-extrabold tracking-tight text-mist-100">{server.name}</h3>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold", server.online ? "bg-success-500/12 text-success-400" : "bg-white/[0.06] text-mist-500")}>
              <span className={cn("size-1.5 rounded-full", server.online ? "bg-success-400" : "bg-mist-600")} />
              {server.online ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[12px] text-mist-500">{server.address}</p>
        </div>
        <button
          onClick={() => toggleServerFavorite(server.id)}
          aria-label={fav ? `Remove ${server.name} from favorites` : `Add ${server.name} to favorites`}
          aria-pressed={fav}
          className={cn("grid size-8 shrink-0 place-items-center rounded-lg border transition-colors", fav ? "border-accent-500/40 bg-accent-500/10 text-accent-400" : "border-white/10 text-mist-600 hover:border-white/20 hover:text-mist-300")}
        >
          <Star className={cn("size-4", fav && "fill-accent-400")} />
        </button>
      </div>
      <p className="relative z-[1] mt-3 line-clamp-2 min-h-[36px] text-[12.5px] leading-relaxed text-mist-300">{server.description}</p>
      <div className="relative z-[1] mt-3 flex items-center gap-2 text-[12px] font-semibold text-mist-300">
        <Users className="size-3.5 text-mist-600" />
        <span className="tabular-nums">{server.players.toLocaleString()}</span>
        <span className="text-mist-600">/ {server.maxPlayers.toLocaleString()} players</span>
        <span className="ml-auto rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[11px] font-semibold text-mist-500">{server.category}</span>
      </div>
      <div className="relative z-[1] mt-auto flex gap-2 pt-3.5">
        <button
          onClick={() => pushToast({ kind: "info", title: `Joining ${server.name}`, description: "Server join is simulated in the web preview." })}
          className="fc-btn-primary h-9 flex-1 rounded-lg text-[12.5px] font-bold"
        >
          Join Server
        </button>
        <Link
          href={`/partners?server=${server.id}`}
          className="grid h-9 place-items-center rounded-lg border border-white/10 bg-white/[0.03] px-3.5 text-[12.5px] font-semibold text-mist-300 transition-colors hover:border-white/20 hover:text-white"
        >
          View Server
        </Link>
      </div>
    </article>
  );
}

/* ================= ContentResultCard ================= */

export function ContentResultCard({ item }: { item: DiscoverItem }) {
  const { installStatus, installProgress, installItem, uninstallItem, discoverFavorites, toggleDiscoverFavorite } = useApp();
  const status = installStatus[item.id] ?? "idle";
  const progress = installProgress[item.id] ?? 0;
  const fav = discoverFavorites.has(item.id);

  return (
    <article className="fc-panel fc-card-hover rounded-xl p-4">
      <div className="flex gap-3.5">
        <div
          className="grid size-14 shrink-0 place-items-center rounded-xl border border-white/10 text-[17px] font-black tracking-tight"
          style={{ background: `linear-gradient(135deg, ${item.iconBg}44, ${item.iconBg}18)`, color: item.iconBg }}
          aria-hidden
        >
          {item.iconText}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[14.5px] font-extrabold tracking-tight text-mist-100">{item.name}</h3>
            <span className="text-[12.5px] text-mist-600">by <span className="font-semibold text-mist-500">{item.author}</span></span>
            <ExternalLink className="size-3.5 text-mist-600" />
          </div>
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-mist-500">{item.description}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {item.tags.slice(0, 4).map((t) => (
              <span key={t} className="rounded-md border border-white/[0.09] bg-white/[0.03] px-1.5 py-0.5 text-[11px] font-medium text-mist-500">{t}</span>
            ))}
            <span className="rounded-md border border-accent-500/30 bg-accent-500/[0.08] px-1.5 py-0.5 text-[11px] font-semibold text-accent-400">{item.loader}</span>
            {item.tags.length > 4 && (
              <span className="rounded-md border border-white/[0.09] bg-white/[0.03] px-1.5 py-0.5 text-[11px] font-medium text-mist-500">+{item.tags.length - 4}</span>
            )}
          </div>
        </div>
        <div className="flex w-[118px] shrink-0 flex-col items-end gap-2">
          {status === "installed" ? (
            <button
              onClick={() => uninstallItem(item.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-success-500/40 bg-success-500/10 px-3 text-[12.5px] font-bold text-success-400 transition-colors hover:bg-success-500/20"
            >
              <Check className="size-3.5" strokeWidth={3} /> Installed
            </button>
          ) : status === "installing" ? (
            <div className="flex h-8 w-full items-center gap-2 rounded-lg border border-accent-500/40 bg-accent-500/10 px-2.5">
              <Loader2 className="size-3.5 animate-spin text-accent-400" />
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-accent-400 transition-[width] duration-200" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-[11px] font-bold tabular-nums text-accent-400">{progress}%</span>
            </div>
          ) : (
            <button
              onClick={() => installItem(item.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent-500/50 bg-accent-500/[0.08] px-3.5 text-[12.5px] font-bold text-accent-400 transition-colors hover:bg-accent-500/20"
            >
              <Plus className="size-3.5" strokeWidth={2.5} /> Install
            </button>
          )}
          <div className="flex items-center gap-3 text-[12px] font-semibold tabular-nums text-mist-300">
            <span className="inline-flex items-center gap-1"><Download className="size-3.5 text-mist-600" />{formatCount(item.downloads)}</span>
            <button
              onClick={() => toggleDiscoverFavorite(item.id)}
              aria-pressed={fav}
              aria-label={fav ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
              className={cn("inline-flex items-center gap-1 transition-colors", fav ? "text-danger-400" : "hover:text-white")}
            >
              <Heart className={cn("size-3.5", fav && "fill-danger-400")} />{formatCount(item.favorites + (fav ? 1 : 0))}
            </button>
          </div>
          <span className="inline-flex items-center gap-1 text-[11.5px] text-mist-600">
            <History className="size-3.5" />{timeAgo(item.updatedAt)}
          </span>
        </div>
      </div>
    </article>
  );
}

/* ================= SkinCard ================= */

export function SkinCard({ skin, onSelect, onRename, onRemove }: {
  skin: SavedSkin;
  onSelect: () => void;
  onRename: () => void;
  onRemove: () => void;
}) {
  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-ink-850 transition-all duration-200",
        skin.selected ? "border-accent-500/50 shadow-[0_0_0_1px_rgba(245,165,36,0.25),0_10px_28px_rgba(245,165,36,0.12)]" : "border-white/[0.09] hover:border-white/20"
      )}
    >
      <button onClick={onSelect} className="block w-full px-3 pb-2 pt-4" aria-label={`Select skin ${skin.name}`} aria-pressed={skin.selected}>
        <FlatSkinPreview palette={skin.palette} className="mx-auto scale-[0.82]" />
        <p className="mt-1 truncate text-center text-[12.5px] font-bold text-mist-100">{skin.name}</p>
      </button>
      {skin.selected && (
        <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-accent-500 text-[#1a1206]">
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      )}
      <div className="flex justify-center gap-1 border-t border-white/[0.07] px-2 py-1.5 opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover:opacity-100">
        <button onClick={onRename} className="grid size-7 place-items-center rounded-md text-mist-500 hover:bg-white/10 hover:text-white" aria-label={`Rename ${skin.name}`}>
          <Pencil className="size-3.5" />
        </button>
        {!skin.selected && (
          <button onClick={onRemove} className="grid size-7 place-items-center rounded-md text-mist-500 hover:bg-danger-500/15 hover:text-danger-400" aria-label={`Remove ${skin.name}`}>
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}

/* ================= AccountRow ================= */

export function AccountRow({ account, onDelete, onClearCache }: {
  account: Account;
  onDelete: () => void;
  onClearCache: () => void;
}) {
  const { selectedSkin, skins, setActiveAccount } = useApp();
  const accountSkin = resolveSkinForAccount(account, skins, selectedSkin);
  return (
    <article className={cn("fc-panel flex flex-wrap items-center gap-4 rounded-xl p-4", account.active && "border-accent-500/30")}>
      <div className="relative shrink-0">
        {accountSkin.textureUrl ? <MinecraftSkinHead skinUrl={accountSkin.textureUrl} size={52} className="rounded-lg" /> : <HeadAvatar name={account.username} size={52} palette={accountSkin.fallbackPalette} />}
        {account.active && (
          <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full border-2 border-ink-900 bg-success-500 text-white" title="Active account">
            <Check className="size-3" strokeWidth={3.5} />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex items-center gap-1.5">
          <h3 className="truncate text-[15px] font-extrabold tracking-tight text-mist-100">{account.username}</h3>
          {account.type === "microsoft" ? (
            <BadgeCheck className="size-4 shrink-0 text-sky-400" aria-label="Microsoft account" />
          ) : (
            <span className="text-[11px] font-semibold text-mist-600" title="Offline account">OFFLINE</span>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-mist-600">
          <span className={cn(
            "rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold",
            account.online ? "border-success-500/40 bg-success-500/10 text-success-400" : "border-accent-500/40 bg-accent-500/10 text-accent-400"
          )}>
            {account.online ? "ONLINE" : "OFFLINE"}
          </span>
          Added {account.added}
          <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-mist-500">
            {account.type === "microsoft" ? "Microsoft" : "Local"}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!account.active && (
          <button onClick={() => setActiveAccount(account.id)} className="fc-btn-primary h-9 rounded-lg px-4 text-[12.5px] font-bold">
            Set Active
          </button>
        )}
        <Link href="/skins" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[12.5px] font-semibold text-mist-300 transition-colors hover:border-white/20 hover:text-white">
          <ImageIcon className="size-3.5" /> Skins & Capes
        </Link>
        <button onClick={onClearCache} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold text-mist-500 transition-colors hover:bg-white/[0.05] hover:text-white">
          <Settings2 className="size-3.5" /> Clear cache
        </button>
        <button onClick={onDelete} aria-label={`Delete ${account.username}`} className="grid size-9 place-items-center rounded-lg text-mist-600 transition-colors hover:bg-danger-500/10 hover:text-danger-400">
          <Trash2 className="size-4" />
        </button>
      </div>
    </article>
  );
}

/* ================= News + Friends ================= */

export function NewsCard({ item }: { item: NewsItem }) {
  return (
    <Link href="/discover" aria-label={item.title || "ZeroClient news"} className="group relative block overflow-hidden rounded-xl border border-white/[0.09] bg-black transition-colors duration-200 hover:border-white/20">
      <div className="relative w-full">
        {/* Admin-configured Supabase hosts can change, so use the browser image
            element instead of hard-coding a Next Image remote allowlist. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.image} alt={item.title || "ZeroClient news"} className="block h-auto w-full transition-transform duration-300 group-hover:scale-[1.015]" />
      </div>
    </Link>
  );
}

export function FriendRow({ friend }: { friend: Friend }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-black/30 px-3.5 py-2.5 transition-colors hover:border-white/[0.14]">
      <PremiumPlayerHead name={friend.name} size={34} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-mist-100">{friend.name}</p>
        <p className="flex items-center gap-1.5 text-[11.5px] text-mist-500">
          <span className={cn("size-1.5 rounded-full", friend.playing ? "bg-success-400" : "bg-accent-400")} />
          {friend.status}
        </p>
      </div>
    </div>
  );
}
