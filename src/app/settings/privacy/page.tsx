"use client";

import { LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Select, SettingSection } from "@/components/ui";
import { useApp } from "@/lib/store";
import { supabaseClient } from "@/lib/supabase-client";

export default function PrivacySettingsPage() {
  const { authSession, socialProfile, pushToast } = useApp();
  const [friends, setFriends] = useState(socialProfile?.friend_request_policy || "everyone");
  const [calls, setCalls] = useState(socialProfile?.call_policy || "friends");
  const save = async () => {
    if (!authSession?.access_token) return;
    try {
      await supabaseClient.updatePrivacySettings(authSession.access_token, friends, calls);
      pushToast({ kind: "success", title: "Privacy settings saved" });
    } catch (error) {
      pushToast({ kind: "error", title: "Could not save privacy", description: error instanceof Error ? error.message : "Try again" });
    }
  };
  return <div className="space-y-4">
    <h2 className="text-xl font-black text-white">Privacy</h2>
    <SettingSection icon={<LockKeyhole className="size-4" />} title="Who can contact you?" description="Enforced by Supabase RPCs">
      <Select label="Friend requests" value={friends} onChange={(value) => setFriends(value as typeof friends)} options={[{ value: "everyone", label: "Everyone" }, { value: "friends_of_friends", label: "Friends of friends" }, { value: "nobody", label: "Nobody" }]} />
      <Select label="Voice calls" value={calls} onChange={(value) => setCalls(value as typeof calls)} options={[{ value: "friends", label: "Friends" }, { value: "nobody", label: "Nobody" }]} />
      <button onClick={() => void save()} className="rounded-lg bg-accent-500 px-4 py-2 text-sm font-black text-white hover:bg-accent-400">Save privacy</button>
    </SettingSection>
  </div>;
}