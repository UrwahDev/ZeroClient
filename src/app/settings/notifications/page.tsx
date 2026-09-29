"use client";

import { Bell, MessageCircle, Phone, UserPlus, Volume2 } from "lucide-react";
import { SettingSection, Toggle } from "@/components/ui";
import { useApp } from "@/lib/store";

export default function NotificationSettingsPage() {
  const { settings, updateSettings } = useApp();
  return <div className="space-y-4">
    <h2 className="text-xl font-black text-white">Notifications</h2>
    <SettingSection icon={<Bell className="size-4" />} title="Social alerts" description="Choose which events notify you">
      <Toggle icon={<UserPlus className="size-5" />} label="Friend requests" checked={settings.notifyFriendRequests} onChange={(v) => updateSettings({ notifyFriendRequests: v })} />
      <Toggle icon={<MessageCircle className="size-5" />} label="Messages" checked={settings.notifyMessages} onChange={(v) => updateSettings({ notifyMessages: v })} />
      <Toggle icon={<Phone className="size-5" />} label="Voice calls" checked={settings.notifyCalls} onChange={(v) => updateSettings({ notifyCalls: v })} />
      <Toggle icon={<Volume2 className="size-5" />} label="Notification sounds" checked={settings.notificationSounds} onChange={(v) => updateSettings({ notificationSounds: v })} />
      <Toggle icon={<Bell className="size-5" />} label="Desktop notifications" description="Show native Windows notifications while minimized" checked={settings.desktopNotifications} onChange={(v) => updateSettings({ desktopNotifications: v })} />
    </SettingSection>
  </div>;
}