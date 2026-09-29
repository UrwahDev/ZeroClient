"use client";

import { Gamepad2, MonitorSmartphone, ScanEye } from "lucide-react";
import { SettingSection, Toggle } from "@/components/ui";
import { useApp } from "@/lib/store";

export default function GeneralSettingsPage() {
  const { settings, updateSettings, pushToast } = useApp();

  const toggle = (patch: Parameters<typeof updateSettings>[0], label: string, on: boolean) => {
    updateSettings(patch);
    pushToast({ kind: "info", title: `${label} ${on ? "enabled" : "disabled"}`, description: "Preference saved automatically." });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-white/[0.07] pb-3.5">
        <span className="grid size-9 place-items-center rounded-lg bg-white/[0.05] text-mist-300"><Gamepad2 className="size-[18px]" /></span>
        <div>
          <h2 className="text-[16px] font-bold text-mist-100">General</h2>
          <p className="text-[12.5px] text-mist-500">Launcher and presence</p>
        </div>
      </div>

      <SettingSection icon={<Gamepad2 className="size-4" />} title="Launcher" description="Home screen preferences">
        <Toggle
          icon={<ScanEye className="size-5" />}
          label="Hide 3D Character"
          description="Disable the 3D skin preview on the home screen and show the background image instead"
          checked={settings.hideCharacter}
          onChange={(v) => toggle({ hideCharacter: v }, "3D character preview", !v)}
        />
        <Toggle
          icon={<MonitorSmartphone className="size-5" />}
          label="Close launcher after game starts"
          description="Minimize ZeroClient to the system tray once Minecraft is running"
          checked={settings.closeAfterLaunch}
          onChange={(v) => toggle({ closeAfterLaunch: v }, "Close after launch", v)}
        />
      </SettingSection>

      <SettingSection icon={<img src="/pera/discord-logo.svg" alt="" className="size-4 invert" />} title="Integrations" description="Connected services and presence">
        <Toggle
          icon={<img src="/pera/discord-logo.svg" alt="" className="size-5 invert" />}
          label="Discord Rich Presence"
          description="Show your ZeroClient activity on your Discord profile"
          checked={settings.discordPresence}
          onChange={(v) => toggle({ discordPresence: v }, "Discord Rich Presence", v)}
        />
      </SettingSection>
    </div>
  );
}
