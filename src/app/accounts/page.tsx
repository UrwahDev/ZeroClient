"use client";

import { BadgeCheck, MonitorSmartphone, Plus, UserRound, Users } from "lucide-react";
import { useState } from "react";
import { AccountRow } from "@/components/cards";
import { ConfirmDialog, EmptyState, GhostButton, Modal, PageHeader, PrimaryButton } from "@/components/ui";
import { useApp } from "@/lib/store";
import type { Account } from "@/lib/types";
import { cn } from "@/lib/utils";

type MinecraftProfileLookup = {
  found: boolean;
  username: string;
  uuid?: string;
  skinUrl?: string | null;
  model?: "default" | "slim";
};

function AddAccountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addAccount } = useApp();
  const [type, setType] = useState<Account["type"]>("microsoft");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const submit = async () => {
    const name = username.trim();
    if (!name) { setError("Username is required."); return; }
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { setError("Use 3–16 characters: letters, numbers, underscores."); return; }
    setChecking(true);
    try {
      const response = await fetch(`/api/minecraft/profile?${new URLSearchParams({ username: name }).toString()}`);
      const profile = response.ok ? await response.json() as MinecraftProfileLookup : null;
      addAccount(profile?.username ?? name, type, profile?.found ? { uuid: profile.uuid, skinUrl: profile.skinUrl ?? undefined, skinModel: profile.model } : undefined, true);
      setUsername("");
      setError("");
      onClose();
    } catch {
      addAccount(name, type, undefined, false);
      setUsername("");
      setError("");
      onClose();
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add an account" description="Connect a Microsoft account or create an offline profile.">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
        <button
          role="radio"
          aria-checked={type === "microsoft"}
          onClick={() => setType("microsoft")}
          className={cn(
            "rounded-xl border p-3.5 text-left transition-colors",
            type === "microsoft" ? "border-accent-500/50 bg-accent-500/[0.08]" : "border-white/10 hover:border-white/20"
          )}
        >
          <BadgeCheck className={cn("size-5", type === "microsoft" ? "text-accent-400" : "text-mist-500")} />
          <span className="mt-2 block text-[13.5px] font-bold text-mist-100">Microsoft</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-mist-500">Full access to servers, Realms & skins</span>
        </button>
        <button
          role="radio"
          aria-checked={type === "offline"}
          onClick={() => setType("offline")}
          className={cn(
            "rounded-xl border p-3.5 text-left transition-colors",
            type === "offline" ? "border-accent-500/50 bg-accent-500/[0.08]" : "border-white/10 hover:border-white/20"
          )}
        >
          <MonitorSmartphone className={cn("size-5", type === "offline" ? "text-accent-400" : "text-mist-500")} />
          <span className="mt-2 block text-[13.5px] font-bold text-mist-100">Local / Offline</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-mist-500">Singleplayer & offline servers only</span>
        </button>
      </div>
      <div className="mt-3.5">
        <label htmlFor="acc-name" className="mb-1.5 block text-[12.5px] font-semibold text-mist-300">Username</label>
        <input
          id="acc-name"
          value={username}
          onChange={(e) => { setUsername(e.target.value); setError(""); }}
          placeholder={type === "microsoft" ? "e.g. Steve2024" : "e.g. LocalHero_"}
          maxLength={16}
          autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          className="min-h-[40px] w-full rounded-lg border border-white/10 bg-black/40 px-3 font-mono text-[13.5px] text-mist-100 placeholder:font-sans placeholder:text-mist-600 focus:border-accent-500/60 focus:outline-none"
        />
        {error ? (
          <p role="alert" className="mt-1.5 text-[12px] font-medium text-danger-400">{error}</p>
        ) : (
          <p className="mt-1.5 text-[11.5px] text-mist-600">
            {type === "microsoft" ? "Browser sign-in is simulated in this web preview — no real credentials are used." : "If this name belongs to a premium Minecraft player, their skin will be used."}
          </p>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <GhostButton onClick={onClose}>Cancel</GhostButton>
        <PrimaryButton onClick={() => void submit()} disabled={checking}>{checking ? "Checking skin..." : "Add Account"}</PrimaryButton>
      </div>
    </Modal>
  );
}

export default function AccountsPage() {
  const { accounts, removeAccount, pushToast } = useApp();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [clearing, setClearing] = useState<string | null>(null);

  const clearCache = (id: string, username: string) => {
    setClearing(id);
    setTimeout(() => {
      setClearing(null);
      pushToast({ kind: "success", title: "Cache cleared", description: `Temporary files for ${username} were removed.` });
    }, 1100);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Users className="size-5" />}
        title="Accounts"
        description="Manage your Minecraft accounts"
      />

      <button
        onClick={() => setAdding(true)}
        className="group flex w-full items-center gap-3.5 border-y border-white/[.09] bg-black/20 px-3 py-4 text-left hover:bg-white/[.025]"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-md border border-accent-500/30 bg-accent-500/10 text-accent-400">
          <Plus className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold text-mist-100">Add an account</span>
          <span className="block text-[12.5px] text-mist-500">Microsoft account or local account</span>
        </span>
        <span aria-hidden className="text-xl text-mist-600 transition-transform duration-200 group-hover:translate-x-0.5">›</span>
      </button>

      <section aria-label="Your accounts">
        <h2 className="mb-3 text-[16px] font-bold text-mist-100">Your Accounts</h2>
        {accounts.length === 0 ? (
          <EmptyState
            icon={<UserRound className="size-5" />}
            title="No accounts added"
            description="Add a Microsoft or local account to start playing."
            action={<PrimaryButton onClick={() => setAdding(true)}><Plus className="size-4" /> Add an account</PrimaryButton>}
          />
        ) : (
          <div className="space-y-3">
            {accounts.map((a) => (
              <div key={a.id} className="relative">
                {clearing === a.id && (
                  <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-ink-900/70 backdrop-blur-[1px]" role="status">
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-mist-300">
                      <span className="size-4 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
                      Clearing cache…
                    </span>
                  </div>
                )}
                <AccountRow account={a} onDelete={() => setDeleting(a)} onClearCache={() => clearCache(a.id, a.username)} />
              </div>
            ))}
          </div>
        )}
      </section>

      <AddAccountModal open={adding} onClose={() => setAdding(false)} />

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.username}?`}
        description="This account will be signed out of ZeroClient on this device. Saved skins and singleplayer worlds are kept."
        confirmLabel="Remove Account"
        danger
        onConfirm={() => {
          if (deleting) {
            removeAccount(deleting.id);
            pushToast({ kind: "success", title: "Account removed", description: `${deleting.username} was signed out.` });
          }
        }}
      />
    </div>
  );
}
