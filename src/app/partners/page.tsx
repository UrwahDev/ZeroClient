"use client";

import { ArrowUpRight, Check, Copy, Handshake, SearchX, Star, Users } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ServerCard } from "@/components/cards";
import { ServerIcon } from "@/components/minecraft";
import { EmptyState, GhostButton, Modal, PageHeader, SearchInput, Select } from "@/components/ui";
import { useApp } from "@/lib/store";
import type { ServerCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: Array<"All" | "Favorites" | ServerCategory> = ["All", "Favorites", "Minigames", "SMP", "Skyblock", "Creative", "Anarchy", "Modded"];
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

function getServerMedia(name: string) {
  const slug = SERVER_MEDIA[name];
  return slug ? {
    icon: `/server-media/${slug}/icon@2x.png`,
    background: `/server-media/${slug}/background@2x.png`,
  } : null;
}

function ServerDetailModal() {
  const params = useSearchParams();
  const router = useRouter();
  const { servers, favoriteServers, toggleServerFavorite, pushToast } = useApp();
  const [copied, setCopied] = useState(false);
  const id = params.get("server");
  const server = servers.find((s) => s.id === id) ?? null;
  const fav = server ? favoriteServers.has(server.id) : false;
  const media = server ? getServerMedia(server.name) : null;

  return (
    <Modal
      open={!!server}
      onClose={() => router.push("/partners", { scroll: false })}
      title={server?.name ?? ""}
      description={server ? server.address : undefined}
      wide
    >
      {server && (
        <div className="space-y-4">
          <div className="relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-white/[0.08] bg-black/30 p-4">
            {media && <div className="absolute inset-0 opacity-45" style={{ background: `linear-gradient(90deg,rgba(0,0,0,.9),rgba(0,0,0,.65)),url("${media.background}") center/cover` }} />}
            {media ? <Image src={media.icon} alt="" width={56} height={56} className="relative z-[1] size-14 rounded-xl object-cover" /> : <ServerIcon name={server.name} accent={server.accent} size={56} />}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] italic leading-snug text-mist-500">“{server.motd}”</p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-bold text-mist-100">
                <Users className="size-3.5 text-mist-500" />
                <span className="tabular-nums">{server.players.toLocaleString()} / {server.maxPlayers.toLocaleString()}</span>
                <span className={cn("ml-1 inline-flex items-center gap-1 text-[11px]", server.online ? "text-success-400" : "text-mist-500")}>
                  <span className={cn("size-1.5 rounded-full", server.online ? "bg-success-400" : "bg-mist-600")} />
                  {server.online ? "Online" : "Offline"}
                </span>
              </p>
            </div>
          </div>
          <p className="text-[13px] leading-relaxed text-mist-300">{server.description}</p>
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2.5">
            <code className="flex-1 truncate font-mono text-[12.5px] text-mist-100">{server.address}</code>
            <button
              onClick={async () => {
                try { await navigator.clipboard.writeText(server.address); } catch { /* clipboard unavailable */ }
                setCopied(true);
                pushToast({ kind: "success", title: "Address copied", description: server.address });
                setTimeout(() => setCopied(false), 1600);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-[12px] font-bold text-mist-300 hover:border-white/20 hover:text-white"
            >
              {copied ? <Check className="size-3.5 text-success-400" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy IP"}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => pushToast({ kind: "info", title: `Joining ${server.name}`, description: "Server join is simulated in the web preview." })}
              className="fc-btn-primary h-10 flex-1 rounded-lg text-[13px] font-bold"
            >
              Join Server
            </button>
            <GhostButton onClick={() => toggleServerFavorite(server.id)} aria-pressed={fav}>
              <Star className={cn("size-4", fav && "fill-accent-400 text-accent-400")} />
              {fav ? "Favorited" : "Favorite"}
            </GhostButton>
          </div>
        </div>
      )}
    </Modal>
  );
}

function PartnersContent() {
  const { servers, favoriteServers, pushToast } = useApp();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [sort, setSort] = useState("players");

  const featured = servers.find((s) => s.featured) ?? servers[0];

  const filtered = useMemo(() => {
    let list = servers.filter((s) =>
      (s.name.toLowerCase().includes(query.toLowerCase()) || s.address.toLowerCase().includes(query.toLowerCase())) &&
      (category === "All" ? true : category === "Favorites" ? favoriteServers.has(s.id) : s.category === category)
    );
    list = [...list].sort((a, b) => (sort === "players" ? b.players - a.players : a.name.localeCompare(b.name)));
    return list;
  }, [servers, query, category, favoriteServers, sort]);

  const fav = favoriteServers.has(featured.id);
  const featuredMedia = getServerMedia(featured.name);

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Handshake className="size-5" />}
        title="Partners"
        description="Official partnered servers, ready to join in one click"
      />

      {/* Featured */}
      <section aria-label="Featured partner" className="fc-panel relative overflow-hidden rounded-xl p-5 sm:p-6">
        {featuredMedia ? (
          <div className="pointer-events-none absolute inset-0 opacity-65" style={{ background: `linear-gradient(90deg,rgba(7,9,13,.96),rgba(7,9,13,.82),rgba(7,9,13,.72)),url("${featuredMedia.background}") center/cover` }} />
        ) : (
          <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(560px 200px at 85% 0%, ${featured.accent}22, transparent 70%)` }} />
        )}
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
          {featuredMedia ? <Image src={featuredMedia.icon} alt="" width={72} height={72} className="size-[72px] rounded-xl object-cover" /> : <ServerIcon name={featured.name} accent={featured.accent} size={72} />}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.12em] text-accent-400">
              FEATURED PARTNER
              <span className="inline-flex items-center gap-1 rounded-full bg-success-500/12 px-2 py-0.5 text-[10.5px] text-success-400">
                <span className="size-1.5 rounded-full bg-success-400" /> ONLINE
              </span>
            </p>
            <h2 className="mt-1 text-[22px] font-black tracking-tight text-white">{featured.name}</h2>
            <p className="font-mono text-[12.5px] text-mist-500">{featured.address}</p>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-mist-300">{featured.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={() => pushToast({ kind: "info", title: `Joining ${featured.name}`, description: "Server join is simulated in the web preview." })}
                className="fc-btn-primary h-10 rounded-lg px-6 text-[13px] font-bold"
              >
                Join Server
              </button>
              <GhostButton onClick={() => pushToast({ kind: "info", title: "Opening server page", description: "External pages are simulated in the web preview." })}>
                View Server <ArrowUpRight className="size-4" />
              </GhostButton>
              <span className="ml-1 inline-flex items-center gap-1.5 text-[12.5px] font-bold tabular-nums text-mist-300">
                <Users className="size-4 text-mist-500" /> {featured.players.toLocaleString()} playing now
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Controls */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1"><SearchInput value={query} onChange={setQuery} placeholder="Search servers by name or address..." /></div>
          <div className="flex items-center gap-3">
            <Select label="Sort by:" value={sort} onChange={setSort} options={[{ value: "players", label: "Most players" }, { value: "name", label: "Name A–Z" }]} />
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Server categories">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={cn(
                "whitespace-nowrap rounded-lg border px-3 py-1.5 text-[12.5px] font-bold transition-colors",
                category === c
                  ? "border-accent-500/50 bg-accent-500/15 text-accent-400"
                  : "border-white/[0.08] bg-black/25 text-mist-500 hover:border-white/20 hover:text-mist-100"
              )}
            >
              {c}
              {c === "Favorites" && <span className="ml-1.5 tabular-nums opacity-70">{favoriteServers.size}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-5" />}
          title="No servers found"
          description={category === "Favorites" && !query ? "You haven't favorited any servers yet. Tap the star on any server to pin it here." : "Try a different search term or category."}
          action={query || category !== "All" ? <GhostButton onClick={() => { setQuery(""); setCategory("All"); }}>Clear filters</GhostButton> : undefined}
        />
      ) : (
        <>
          <p className="text-[12.5px] font-medium text-mist-600" role="status">
            Showing <span className="font-bold text-mist-300">{filtered.length}</span> of {servers.length} partnered servers
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((s) => (
              <ServerCard key={s.id} server={s} />
            ))}
          </div>
        </>
      )}

      <ServerDetailModal />
    </div>
  );
}

export default function PartnersPage() {
  return (
    <Suspense>
      <PartnersContent />
    </Suspense>
  );
}
