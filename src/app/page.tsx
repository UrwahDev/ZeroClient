"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, ChevronDown, Globe2, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NewsCard } from "@/components/cards";
import { NameTag, VoxelCharacter } from "@/components/minecraft";
import { MinecraftSkinViewer } from "@/components/skin-viewer";
import { SocialAvatar } from "@/components/social-avatar";
import { useApp } from "@/lib/store";
import { debugSkinResolution, resolveSkinForAccount } from "@/lib/skin-resolver";
import { cn } from "@/lib/utils";

const SERVER_ASSETS: Record<string, { bg: string; logo: string }> = {
  Hypixel: { bg: "/pera/hypixel-bg.png", logo: "/pera/hypixel-logo.png" },
  Mineplex: { bg: "/pera/mineplex-bg.png", logo: "/pera/mineplex-logo.png" },
  "MCC Island": { bg: "/pera/mccisland-bg.png", logo: "/pera/mccisland-logo.png" },
  DonutSMP: { bg: "/pera/donut-bg.png", logo: "/pera/donut-logo.png" },
  Hoplite: { bg: "/pera/hoptile-bg.png", logo: "/pera/hoptile-logo.png" },
};

function serverHomeAsset(server: { name: string; logoUrl?: string; backgroundUrl?: string }) {
  const local = SERVER_ASSETS[server.name];
  return {
    bg: server.backgroundUrl || local?.bg,
    logo: server.logoUrl || local?.logo,
  };
}

function friendStatus(friend: { presence_status?: string | null; status_message?: string | null; last_seen?: string | null }) {
  const stale = friend.last_seen ? Date.now() - Date.parse(friend.last_seen) > 90_000 : true;
  const status = stale && friend.presence_status !== "playing" ? "offline" : friend.presence_status || "offline";
  if (status === "playing") return { label: friend.status_message || "Playing Minecraft", dot: "bg-success-400" };
  if (status === "launcher") return { label: "In Launcher", dot: "bg-accent-400" };
  if (status === "online") return { label: "Online", dot: "bg-sky-400" };
  return { label: "Offline", dot: "bg-mist-600" };
}

function LaunchButton() {
  const { activeProfile, profiles, setActiveProfile, launch, startLaunch, cancelLaunch } = useApp();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const installing = ["preparing", "downloading", "verifying"].includes(launch.status);
  const launching = launch.status === "launching";
  const running = launch.status === "running";
  const busy = installing || launching;
  const ready = launch.status === "ready";
  const failed = launch.status === "error";

  useEffect(() => {
    if (!menu) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menu]);

  if (running) {
    return (
      <div className="flex min-w-[250px] flex-col items-stretch gap-2">
        <div className="fc-btn-primary flex flex-col items-center justify-center rounded-[10px] px-7 py-2.5 text-center">
          <span className="text-[15px] font-black tracking-wide">MINECRAFT LAUNCHED</span>
          <span className="text-[11px] font-bold opacity-70">{activeProfile.name} is running</span>
        </div>
        <button
          onClick={cancelLaunch}
          className="min-h-8 rounded-lg border border-danger-500/40 bg-danger-500/15 px-4 text-[12px] font-black text-danger-400 transition-colors hover:bg-danger-500/25 hover:text-white"
          aria-label="Close Minecraft"
        >
          CLOSE GAME
        </button>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <div className="fc-btn-primary flex items-stretch overflow-hidden rounded-[10px]">
        <button
          onClick={installing ? undefined : startLaunch}
          disabled={installing || launching}
          className="flex min-w-[210px] flex-col items-center px-7 py-2 sm:min-w-[250px] disabled:cursor-default"
          aria-label={busy ? "Minecraft is preparing" : `Play Minecraft with ${activeProfile.name}`}
        >
          {busy ? (
            <span className="flex w-full flex-col items-center gap-0.5 py-1">
              <span className="text-[14px] font-black tracking-wide">{launching ? "LAUNCHING" : "INSTALLING FILES"}</span>
              <span className="text-[10.5px] font-bold opacity-70">{launching ? "Starting Minecraft" : "Logs Page is handling downloads"}</span>
            </span>
          ) : ready ? (
            <>
              <span className="flex items-center gap-1.5 text-[15px] font-black tracking-wide"><Play className="size-4 fill-current" /> LAUNCH GAME</span>
              <span className="text-[11px] font-bold opacity-70">Minecraft {activeProfile.version} is ready</span>
            </>
          ) : (
            <>
              <span className="text-[15px] font-black tracking-wide">{failed ? "RETRY" : "LAUNCH GAME"}</span>
              <span className="text-[11px] font-bold opacity-70">{failed ? launch.error || "Installation failed" : `${activeProfile.name} • ${activeProfile.loader} ${activeProfile.version}`}</span>
            </>
          )}
        </button>
        <button
          onClick={() => setMenu((m) => !m)}
          aria-label="Choose launch profile"
          aria-haspopup="menu"
          aria-expanded={menu}
          className="grid w-10 place-items-center border-l border-black/15 transition-colors hover:bg-black/10"
        >
          <ChevronDown className={cn("size-4 transition-transform duration-200", menu && "rotate-180")} strokeWidth={2.75} />
        </button>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            role="menu"
            aria-label="Launch profiles"
            className="fc-panel absolute bottom-full left-1/2 z-30 mb-2 w-64 -translate-x-1/2 overflow-hidden rounded-xl p-1.5"
          >
            {profiles.map((p) => (
              <button
                key={p.id}
                role="menuitem"
                onClick={() => { setActiveProfile(p.id); setMenu(false); }}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors", p.active ? "bg-accent-500/10" : "hover:bg-white/[0.05]")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold text-mist-100">{p.name}</span>
                  <span className="block text-[11.5px] text-mist-500">{p.loader} • {p.version} • {p.memory}</span>
                </span>
                {p.active && <Check className="size-4 shrink-0 text-accent-400" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PromoPanel({ kind }: { kind: "discord" | "webstore" }) {
  const { pushToast } = useApp();
  const isDiscord = kind === "discord";
  return (
    <div
      className={cn(
        "relative flex min-h-[70px] items-center gap-3 overflow-hidden rounded-lg border p-3.5 shadow-[0_14px_34px_rgba(0,0,0,.24)]",
        isDiscord ? "border-[#5865f2]/30 bg-gradient-to-br from-[#263074] via-[#202756] to-[#161b3a]" : "border-[#36b448]/30 bg-gradient-to-br from-[#125d22] via-[#10481d] to-[#0b3315]"
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_50%,rgba(255,255,255,.12),transparent_30%)]" />
      <img
        src={isDiscord ? "/pera/discord-logo.svg" : "/pera/dollar-sign.png"}
        alt=""
        className={cn(
          "pointer-events-none absolute right-[-10px] top-1/2 -translate-y-1/2 object-contain opacity-20",
          isDiscord ? "size-24 invert" : "size-28"
        )}
      />
      <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-lg", isDiscord ? "bg-[#5865F2]" : "bg-[#42c83b]")}>
        <img src={isDiscord ? "/pera/discord-logo.svg" : "/pera/dollar-sign.png"} alt="" className={cn("object-contain", isDiscord ? "size-5 invert" : "size-5")} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[13.5px] font-extrabold text-white">{isDiscord ? "Discord" : "Webstore"}</span>
        <span className="block truncate font-mono text-[11px] text-white/62">{isDiscord ? "discord.gg/peraclient" : "peraclient.net/store"}</span>
      </span>
      <button
        onClick={() => pushToast({ kind: "info", title: isDiscord ? "Opening Discord invite" : "Opening webstore", description: "External links are simulated in the web preview." })}
        className="relative shrink-0 rounded-lg bg-black/80 px-4 py-1.5 text-[11.5px] font-black tracking-wide text-white transition-colors hover:bg-black"
      >
        {isDiscord ? "JOIN" : "VISIT"}
      </button>
    </div>
  );
}

function DeveloperCredit() {
  return (
    <section aria-label="Developer credit" className="rounded-lg border border-white/[0.07] bg-[#080a0d] px-4 py-4">
      <p className="text-[10.5px] font-black uppercase tracking-[0.16em] text-mist-600">Developed By</p>
      <p className="mt-1 text-[15px] font-black text-mist-100 [font-family:'Boldonse',var(--font-sans)]">U R W A H.</p>
      <div className="mt-3 flex items-center gap-2">
        <a
          href="https://github.com/UrwahDev"
          target="_blank"
          rel="noreferrer"
          aria-label="Urwah GitHub"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-mist-300 transition-colors hover:border-accent-500/50 hover:text-white"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.52 2.87 8.35 6.84 9.71.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.99c.85 0 1.7.12 2.5.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.95.68 1.92 0 1.39-.01 2.51-.01 2.85 0 .27.18.59.69.49A10.12 10.12 0 0 0 22 12.25C22 6.59 17.52 2 12 2Z" />
          </svg>
        </a>
        <a
          href="https://urwahwajid.netlify.app/"
          target="_blank"
          rel="noreferrer"
          aria-label="Urwah portfolio"
          className="grid size-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-mist-300 transition-colors hover:border-accent-500/50 hover:text-white"
        >
          <Globe2 className="size-4" />
        </a>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { activeAccount, activeProfile, selectedSkin, skins, servers, news, settings, socialFriends, onlineUserCount } = useApp();
  const topServers = servers.slice(0, 5);
  const resolvedSkin = resolveSkinForAccount(activeAccount, skins, selectedSkin);
  debugSkinResolution(activeAccount, resolvedSkin);
  const versionParts = activeProfile.version.match(/^1\.(\d+)(?:\.(\d+))?/);
  const versionMinor = Number(versionParts?.[1] || 21);
  const versionPatch = Number(versionParts?.[2] || 0);
  const javaMajor = versionMinor > 20 || (versionMinor === 20 && versionPatch >= 5)
    ? 21
    : versionMinor >= 18
      ? 17
      : versionMinor === 17
        ? 16
        : 8;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_268px]">
        {/* Left column: hero + news/friends */}
        <div className="min-w-0 space-y-3">
          {/* Hero */}
          <section aria-label="Game preview" className="relative overflow-hidden rounded-lg border border-white/[0.07] bg-[#0b1016] shadow-[0_20px_60px_rgba(0,0,0,.42)]">
            <div className="absolute inset-0">
              <Image src="/pera/hero-bg.png" alt="" fill priority sizes="(max-width: 1280px) 100vw, 900px" className="scale-[1.04] object-cover object-center brightness-[.38] saturate-[.82]" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_64%,rgba(199,24,37,.12),transparent_25%),linear-gradient(to_bottom,rgba(2,4,7,.06),rgba(3,5,8,.18)_50%,rgba(3,5,8,.45))]" />
              <div className="absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,.55),inset_0_-50px_70px_rgba(0,0,0,.28)]" />
              <div className="absolute bottom-[86px] left-1/2 h-10 w-52 -translate-x-1/2 rounded-full bg-accent-500/20 blur-2xl" />
            </div>

            <div className="relative flex min-h-[395px] flex-col items-center px-4 pb-14 pt-12 sm:min-h-[430px]">
              {!settings.hideCharacter && (
                <div className="pointer-events-auto flex flex-1 flex-col items-center justify-end">
                  <NameTag name={activeAccount.username} className="mb-3" />
                  <div className="relative flex h-[290px] w-[260px] justify-center sm:h-[330px]">
                    <div className="absolute inset-x-5 bottom-0 h-8 rounded-full bg-black/60 blur-xl" />
                    {resolvedSkin.textureUrl ? (
                      <MinecraftSkinViewer skinUrl={resolvedSkin.textureUrl} width={268} height={344} interactive zoom={0.88} model={resolvedSkin.model === "slim" ? "slim" : "auto-detect"} className="relative drop-shadow-[0_22px_28px_rgba(0,0,0,.55)]" />
                    ) : (
                      <VoxelCharacter palette={resolvedSkin.fallbackPalette} unit={9.2} rotY={-18} rotX={-5} />
                    )}
                  </div>
                </div>
              )}
              {settings.hideCharacter
                ? <p className="mb-3 rounded-md bg-black/75 px-3 py-2 text-[12px] text-white/60">Character preview hidden in Settings</p>
                : null}
              <div className="rounded-[11px] border border-black/50 bg-[#0b0c0e]/90 p-1 shadow-[0_12px_32px_rgba(0,0,0,.42)] backdrop-blur-sm"><LaunchButton /></div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between p-3.5 sm:flex">
                <span className="rounded-md border border-white/10 bg-black/55 px-2 py-1 font-mono text-[10.5px] font-semibold text-white/70 backdrop-blur-sm">
                  Minecraft {activeProfile.version} • Java {javaMajor} • {settings.memoryGB.toFixed(1)} GB
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/55 px-2 py-1 text-[10.5px] font-semibold text-white/70 backdrop-blur-sm">
                  <Play className="size-3" /> {onlineUserCount === null ? "Checking…" : `${onlineUserCount.toLocaleString()} online`}
                </span>
              </div>
            </div>
          </section>

          {/* News + Friends */}
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(220px,0.85fr)]">
            <section aria-label="News" className="min-w-0">
              <h2 className="mb-2 px-0.5 text-[11px] font-black tracking-[0.12em] text-mist-500">NEWS</h2>
              <div className="grid grid-cols-2 gap-3">
                {news.slice(0, 2).map((n) => (
                  <NewsCard key={n.id} item={n} />
                ))}
              </div>
            </section>
            <section aria-label="Friends" className="min-w-0">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2 className="text-[11px] font-black tracking-[0.12em] text-mist-500">FRIENDS</h2>
                <Link href="/social" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-mist-500 transition-colors hover:text-accent-400">
                  View More <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {socialFriends.slice(0, 3).map((friend) => (
                  <Link
                    key={friend.user_id}
                    href="/social"
                    className="flex min-h-[58px] items-center gap-3 rounded-lg border border-white/[0.07] bg-black/25 px-3 py-2 transition-colors hover:border-accent-500/45 hover:bg-white/[0.035]"
                  >
                    <SocialAvatar user={friend} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-black text-mist-100">{friend.display_name || friend.username}</span>
                      {(() => {
                        const status = friendStatus(friend);
                        return <span className="block truncate text-[11.5px] font-semibold text-mist-500"><span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", status.dot)} />{status.label}</span>;
                      })()}
                    </span>
                  </Link>
                ))}
                {socialFriends.length === 0 && (
                  <Link
                    href="/social"
                    className="flex min-h-[90px] items-center justify-center rounded-lg border border-dashed border-white/[0.1] bg-black/20 px-4 text-center text-[12px] font-semibold text-mist-500 transition-colors hover:border-accent-500/45 hover:text-mist-200"
                  >
                    Add friends from Social
                  </Link>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-3">
          <PromoPanel kind="discord" />
          <PromoPanel kind="webstore" />
          <section aria-label="Partnered servers">
            <div className="mb-2 flex items-center justify-between px-0.5">
              <h2 className="text-[11px] font-black tracking-[0.12em] text-mist-500">PARTNERED SERVERS</h2>
              <Link href="/partners" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-mist-500 transition-colors hover:text-accent-400">
                View all <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
              {topServers.map((s) => (
                (() => {
                  const asset = serverHomeAsset(s);
                  return (
                <Link
                  key={s.id}
                  href={`/partners?server=${s.id}`}
                  className={cn("group relative flex min-h-[58px] items-center gap-3 overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors", s.name === "Mineplex" || s.name === "MCC Island" || s.name === "DonutSMP" || s.name === "Hoplite" ? "border-accent-500/55" : "border-white/[0.07]", "hover:border-accent-500/70")}
                >
                  {asset.bg && (
                    <span className="absolute inset-0 bg-cover bg-center opacity-75" style={{ backgroundImage: `linear-gradient(90deg,rgba(5,8,11,.9),rgba(5,8,11,.5)),url(${asset.bg})` }} />
                  )}
                  <span className="absolute inset-0 bg-[#10151b] -z-10" />
                  {asset.logo ? (
                    <img src={asset.logo} alt="" className="relative z-[1] size-10 shrink-0 object-contain drop-shadow-[0_4px_7px_rgba(0,0,0,.45)]" />
                  ) : (
                    <span className="relative z-[1] grid size-10 shrink-0 place-items-center rounded-lg border border-white/10 font-black" style={{ color: s.accent }}>{s.name.slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className="relative z-[1] min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-mist-100">{s.name}</span>
                    <span className="block truncate font-mono text-[11px] text-mist-600">{s.address}</span>
                  </span>
                  <span className="relative z-[1] inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-bold tabular-nums text-mist-300">
                    <span className={cn("size-1.5 rounded-full", s.online ? "bg-success-400" : "bg-mist-600")} />
                    {s.players.toLocaleString()}
                  </span>
                </Link>
                  );
                })()
              ))}
            </div>
          </section>
          <DeveloperCredit />
        </div>
      </div>
    </div>
  );
}
