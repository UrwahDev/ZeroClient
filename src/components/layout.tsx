"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Check, ChevronDown, Compass, Gamepad2, Gauge, Handshake, HardDrive, LayoutGrid,
  Bell, LifeBuoy, LockKeyhole, Menu, MessageCircle, Mic, Minus, Settings, Shirt, Square, Store, UserCog, Users, X,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { resolveSkinForAccount } from "@/lib/skin-resolver";
import { useApp } from "@/lib/store";
import { supabaseClient, type ChatConversation } from "@/lib/supabase-client";
import { cn } from "@/lib/utils";
import { AuthScreen } from "./auth-screen";
import { HeadAvatar } from "./minecraft";
import { MinecraftSkinHead } from "./skin-viewer";
import { ToastViewport } from "./ui";

export function Logo({ compact = false }: { compact?: boolean }) {
  return <Link href="/" prefetch className="flex items-center gap-0.5" aria-label="ZeroClient home">
    <span className="grid size-7 place-items-center"><Image src="/pera/zero-logo.png" alt="" width={24} height={24} className="h-6 w-auto object-contain" /></span>
    {!compact && <span className="-ml-0.5 text-[13px] font-black tracking-[.015em] text-white">EROCLIENT</span>}
  </Link>;
}

const NAV = [
  { id: "play", label: "Play", href: "/", icon: Gamepad2, match: ["/", "/play"] },
  { id: "profiles", label: "Profiles", href: "/profiles", icon: LayoutGrid, match: ["/profiles"] },
  { id: "partners", label: "Servers", href: "/partners", icon: Store, match: ["/partners"] },
  { id: "discover", label: "Discover", href: "/discover", icon: Compass, match: ["/discover"] },
  { id: "skins", label: "Skins", href: "/skins", icon: Shirt, match: ["/skins"] },
  { id: "social", label: "Social", href: "/social", icon: Handshake, match: ["/social"] },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings, match: ["/settings"] },
  { id: "accounts", label: "Accounts", href: "/accounts", icon: Users, match: ["/accounts"] },
];

function isActive(path: string, match: string[]) {
  return match.some((m) => m === "/" ? path === "/" || path === "/play" : path === m || path.startsWith(`${m}/`));
}

function LauncherNav({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const item of NAV) router.prefetch(item.href);
    }, 50);
    return () => window.clearTimeout(timer);
  }, [router]);
  return <nav aria-label="Main navigation" className={cn("flex", mobile ? "flex-col gap-1.5 p-3" : "flex-1 flex-col items-center gap-2 py-4")}>
    {NAV.map((item) => {
      const active = isActive(pathname, item.match); const Icon = item.icon;
      return <Link key={item.id} href={item.href} prefetch onClick={onNavigate} aria-current={active ? "page" : undefined}
        className={cn("group relative flex items-center text-mist-500 transition-colors hover:bg-white/[.055] hover:text-white", mobile ? "h-11 gap-3 rounded-md px-3" : "h-[54px] w-[58px] flex-col justify-center gap-1.5 rounded-lg", active && "bg-white/[.07] text-white")}>
        {active && mobile && <motion.span layoutId="nav-active" className="absolute left-0 top-2 bottom-2 w-0.5 bg-accent-500" initial={false} />}
        <span className={cn("grid size-7 place-items-center rounded-md transition-colors", active ? "bg-accent-500/12 text-accent-400" : "group-hover:bg-white/[.04]")}>
          <Icon className={cn(mobile ? "size-[18px]" : "size-[17px]")} />
        </span>
        <span className={cn("font-semibold", mobile ? "text-[12px]" : "text-[9px]")}>{item.label}</span>
      </Link>;
    })}
  </nav>;
}

function AccountMenu() {
  const { accounts, activeAccount, selectedSkin, skins, setActiveAccount, logout, socialProfile } = useApp();
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null); const router = useRouter();
  useEffect(() => { if (!open) return; const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close); }, [open]);
  const avatar = (account: typeof activeAccount, size: number) => {
    const resolved = resolveSkinForAccount(account, skins, selectedSkin);
    return resolved.textureUrl ? <MinecraftSkinHead skinUrl={resolved.textureUrl} size={size} /> : <HeadAvatar name={account.username} size={size} palette={resolved.fallbackPalette} />;
  };
  return <div ref={ref} className="relative">
    <button onClick={() => setOpen(!open)} className="flex h-8 items-center gap-2 rounded-md border border-white/[.09] bg-[#15171a] pl-1 pr-2 text-[11.5px] font-semibold text-white hover:border-white/20">
      {avatar(activeAccount, 23)}<span className="hidden max-w-24 truncate sm:block">{activeAccount.username}</span><ChevronDown className="size-3 text-mist-500" />
    </button>
    <AnimatePresence initial={false}>{open && <motion.div initial={{ y: 4, opacity: .7 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 4, opacity: 0 }} className="fc-panel absolute right-0 top-10 z-50 w-56 overflow-hidden rounded-lg p-1.5">
      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-mist-600">Accounts</p>
      {socialProfile && <p className="px-2 pb-1 text-[11px] font-semibold text-accent-400">Signed in as {socialProfile.username}</p>}
      {accounts.map(a => <button key={a.id} onClick={() => { setActiveAccount(a.id); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-white/[.05]">{avatar(a, 25)}<span className="flex-1 truncate text-[12px] font-semibold">{a.username}</span>{a.active && <Check className="size-3.5 text-accent-500"/>}</button>)}
      <button onClick={() => { setOpen(false); router.push("/accounts"); }} className="mt-1 w-full border-t border-white/[.08] px-2 pt-2 text-left text-[11px] font-semibold text-mist-500 hover:text-white">Manage accounts</button>
      <button onClick={() => { setOpen(false); void logout(); }} className="mt-1 w-full rounded-md px-2 py-2 text-left text-[11px] font-bold text-danger-400 hover:bg-danger-500/10 hover:text-white">Logout PeraClient</button>
    </motion.div>}</AnimatePresence>
  </div>;
}

function TitleBar({ onMenu }: { onMenu: () => void }) {
  const { pushToast } = useApp();
  const windowAction = (action: "minimize" | "maximize" | "close") => {
    const desktop = window.peraDesktop;
    if (desktop) {
      void desktop[action]();
      return;
    }
    pushToast({ kind: "info", title: "Desktop preview", description: "Window controls are simulated in this browser build." });
  };
  return <header className="flex h-10 shrink-0 items-center border-b border-white/[.075] bg-[#0b0d0f] px-2.5">
    <button onClick={onMenu} className="mr-2 grid size-8 place-items-center lg:hidden" aria-label="Open navigation"><Menu className="size-4"/></button><Logo/>
    <div className="ml-auto flex items-center gap-2"><AccountMenu/><div className="hidden items-center sm:flex"><button onClick={() => windowAction("minimize")} className="window-btn" aria-label="Minimize window"><Minus/></button><button onClick={() => windowAction("maximize")} className="window-btn" aria-label="Maximize window"><Square/></button><button onClick={() => windowAction("close")} className="window-btn hover:!bg-red-600/80" aria-label="Close window"><X/></button></div></div>
  </header>;
}

function ChatMessageAlerts() {
  const { authSession, settings } = useApp();
  const [alerts, setAlerts] = useState<ChatConversation[]>([]);
  const router = useRouter();
  const token = authSession?.access_token;
  const userId = authSession?.user?.id;

  useEffect(() => {
    if (!token || !userId) return;
    let cancelled = false;
    const storageKey = `zc-chat-alert-dismissed:${userId}`;
    const readDismissed = () => {
      try {
        return JSON.parse(window.localStorage.getItem(storageKey) || "{}") as Record<string, string>;
      } catch {
        return {};
      }
    };
    const load = async () => {
      try {
        const dismissed = readDismissed();
        const rows = await supabaseClient.getConversations(token);
        if (cancelled) return;
        setAlerts(rows.filter((row) => row.unread_count > 0 && row.last_message && dismissed[row.conversation_id] !== row.last_message_at).slice(0, 3));
      } catch {
        if (!cancelled) setAlerts([]);
      }
    };
    void load();
    const channel = supabaseClient.createSocialRealtimeChannel(token, userId, (event) => {
      if (event.table === "messages" && event.eventType === "INSERT" && event.new.sender_id !== userId && settings.notifyMessages && settings.desktopNotifications) {
        void window.peraDesktop?.showDesktopNotification?.({ title: "New ZeroClient message", body: String(event.new.body || "").slice(0, 160), silent: !settings.notificationSounds });
      }
      if (event.table === "messages" || event.table === "conversation_reads" || event.table === "friendships" || event.table === "blocks") {
        void load();
      }
    });
    const safetySync = window.setInterval(() => void load(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(safetySync);
      void channel?.cleanup();
    };
  }, [settings.desktopNotifications, settings.notificationSounds, settings.notifyMessages, token, userId]);

  const dismiss = (conversation: ChatConversation) => {
    if (!userId) return;
    const storageKey = `zc-chat-alert-dismissed:${userId}`;
    try {
      const dismissed = JSON.parse(window.localStorage.getItem(storageKey) || "{}") as Record<string, string | null>;
      dismissed[conversation.conversation_id] = conversation.last_message_at;
      window.localStorage.setItem(storageKey, JSON.stringify(dismissed));
    } catch {
      /* ignore local dismissal persistence */
    }
    setAlerts((current) => current.filter((item) => item.conversation_id !== conversation.conversation_id));
  };

  if (alerts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-14 z-[55] flex w-[min(390px,calc(100vw-2rem))] flex-col gap-2">
      {alerts.map((conversation) => (
        <div key={conversation.conversation_id} className="fc-panel pointer-events-auto flex items-start gap-3 rounded-xl border-accent-500/25 p-3.5 shadow-[0_18px_50px_rgba(0,0,0,.55)]">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-500/15 text-accent-400">
            <MessageCircle className="size-4" />
          </span>
          <button
            onClick={() => {
              dismiss(conversation);
              router.push(`/social?tab=chat&conversation=${encodeURIComponent(conversation.conversation_id)}`);
            }}
            className="min-w-0 flex-1 text-left"
          >
            <p className="truncate text-[13px] font-bold text-mist-100">{conversation.display_name || conversation.username} sent you a message</p>
            <p className="mt-0.5 line-clamp-2 text-[12.5px] font-semibold leading-snug text-mist-500">{conversation.last_message}</p>
          </button>
          <button
            onClick={() => dismiss(conversation)}
            aria-label="Dismiss message alert"
            className="grid size-6 shrink-0 place-items-center rounded-md text-mist-600 hover:bg-white/10 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

const SETTINGS_NAV = [
  { label: "General", desc: "Launcher and presence", href: "/settings", icon: Gamepad2 },
  { label: "Account", desc: "Profile and credentials", href: "/settings/account", icon: UserCog },
  { label: "Privacy", desc: "Requests, calls, and blocks", href: "/settings/privacy", icon: LockKeyhole },
  { label: "Voice", desc: "Microphone and output", href: "/settings/voice", icon: Mic },
  { label: "Notifications", desc: "Alerts, sounds, and desktop", href: "/settings/notifications", icon: Bell },
  { label: "Game & Performance", desc: "Java, memory, and downloads", href: "/settings/game-performance", icon: Gauge },
  { label: "Storage", desc: "Game files and folders", href: "/settings/storage", icon: HardDrive },
  { label: "Support & Recovery", desc: "Diagnostics and reset tools", href: "/settings/support-recovery", icon: LifeBuoy },
];
export function SettingsSidebar() {
  const pathname = usePathname();
  return <aside className="settings-nav">{SETTINGS_NAV.map(item => { const active = pathname === item.href; const Icon = item.icon; return <Link key={item.href} href={item.href} prefetch className={cn("settings-nav-row", active && "active")}><Icon/><span><b>{item.label}</b><small>{item.desc}</small></span></Link>; })}<div className="mt-auto hidden border-t border-white/[.08] px-3 pt-3 text-[10.5px] text-mist-500 lg:block"><i className="mr-2 inline-block size-1.5 rounded-full bg-success-400"/>Changes save automatically</div></aside>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { authLoading, authSession } = useApp();
  const [drawer, setDrawer] = useState(false); const pathname = usePathname();
  useEffect(() => {
    const t = window.setTimeout(() => setDrawer(false), 0);
    return () => window.clearTimeout(t);
  }, [pathname]);
  if (pathname === "/reset-password") return <>{children}</>;
  if (authLoading) return <div className="fc-backdrop grid h-dvh place-items-center text-sm font-bold text-mist-400">Loading secure session...</div>;
  if (!authSession) return <AuthScreen />;
  return <div className="fc-backdrop flex h-dvh flex-col overflow-hidden"><TitleBar onMenu={() => setDrawer(true)}/><div className="flex min-h-0 flex-1">
    <aside className="hidden w-[76px] shrink-0 flex-col border-r border-white/[.075] bg-[#0b0d0f]/95 lg:flex"><LauncherNav/></aside>
    <main id="main-content" className="min-w-0 flex-1 overflow-y-auto overscroll-contain"><div className="route-canvas">{children}</div></main>
  </div>
  <AnimatePresence initial={false}>{drawer && <><motion.button aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/70 lg:hidden" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={() => setDrawer(false)}/><motion.aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-white/10 bg-[#0b0d0f] lg:hidden" initial={{x:-264}} animate={{x:0}} exit={{x:-264}}><div className="flex h-12 items-center justify-between border-b border-white/[.08] px-4"><Logo/><button onClick={() => setDrawer(false)}><X className="size-4"/></button></div><LauncherNav mobile onNavigate={() => setDrawer(false)}/></motion.aside></>}</AnimatePresence>
  <ChatMessageAlerts/><ToastViewport/></div>;
}
