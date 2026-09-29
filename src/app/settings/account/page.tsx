"use client";

import { UserCog } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, SettingSection } from "@/components/ui";
import { useApp } from "@/lib/store";
import { supabaseClient } from "@/lib/supabase-client";

export default function AccountSettingsPage() {
  const { authSession, socialProfile, logout, pushToast } = useApp();
  const [displayName, setDisplayName] = useState(socialProfile?.display_name || "");
  const [status, setStatus] = useState(socialProfile?.status_message || "");
  const [email, setEmail] = useState(authSession?.user?.email || "");
  const [password, setPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveProfile = async () => {
    if (!authSession?.access_token || !authSession.user?.id) return;
    try {
      await supabaseClient.updateProfile(authSession.access_token, authSession.user.id, { display_name: displayName.slice(0, 32), status_message: status.slice(0, 100) });
      if (email && email !== authSession.user.email) await supabaseClient.updateAuthAccount(authSession.access_token, { email });
      if (password) await supabaseClient.updateAuthAccount(authSession.access_token, { password });
      setPassword("");
      pushToast({ kind: "success", title: "Account updated", description: "Email changes may require verification." });
    } catch (error) {
      pushToast({ kind: "error", title: "Account update failed", description: error instanceof Error ? error.message : "Try again" });
    }
  };
  const remove = async () => {
    if (!authSession?.access_token) return;
    try {
      await supabaseClient.deleteAccount(authSession.access_token);
      await logout();
    } catch (error) {
      pushToast({ kind: "error", title: "Account deletion failed", description: error instanceof Error ? error.message : "Deploy the delete-account Edge Function first." });
    }
  };
  const input = "h-11 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-white outline-none focus:border-accent-500";
  return <div className="space-y-4">
    <h2 className="text-xl font-black text-white">Account</h2>
    <SettingSection icon={<UserCog className="size-4" />} title="Profile and credentials" description="Manage your ZeroClient identity">
      <label className="block text-xs font-bold text-mist-400">Display name<input className={`${input} mt-1`} value={displayName} maxLength={32} onChange={(e) => setDisplayName(e.target.value)} /></label>
      <label className="block text-xs font-bold text-mist-400">Status<input className={`${input} mt-1`} value={status} maxLength={100} onChange={(e) => setStatus(e.target.value)} /></label>
      <label className="block text-xs font-bold text-mist-400">Email<input className={`${input} mt-1`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block text-xs font-bold text-mist-400">New password<input className={`${input} mt-1`} type="password" value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} /></label>
      <div className="flex gap-2"><button onClick={() => void saveProfile()} className="rounded-lg bg-accent-500 px-4 py-2 text-sm font-black text-white">Save</button><button onClick={() => setConfirmDelete(true)} className="rounded-lg border border-danger-500/40 px-4 py-2 text-sm font-black text-danger-300">Delete account</button></div>
    </SettingSection>
    <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => void remove()} title="Delete account permanently?" description="This deletes authentication, profile, friendships, messages, and launcher social data." confirmLabel="Delete account" danger requireText="DELETE" />
  </div>;
}