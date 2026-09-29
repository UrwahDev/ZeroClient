"use client";

import { ChevronRight, FileText, Folder, FolderOpen, Gamepad2, HardDrive } from "lucide-react";
import { useState } from "react";
import { GhostButton, SettingSection } from "@/components/ui";
import { useApp } from "@/lib/store";
import { STORAGE_DIRECTORIES } from "@/lib/launcher-config";

const ICONS: Record<string, typeof Folder> = {
  hdd: HardDrive,
  gamepad: Gamepad2,
  file: FileText,
};

export default function StoragePage() {
  const { pushToast } = useApp();
  const [paths, setPaths] = useState<Record<string, string>>({});

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-white/[0.07] pb-3.5">
        <span className="grid size-9 place-items-center rounded-lg bg-white/[0.05] text-mist-300"><HardDrive className="size-[18px]" /></span>
        <div>
          <h2 className="text-[16px] font-bold text-mist-100">Storage</h2>
          <p className="text-[12.5px] text-mist-500">Game files and folders</p>
        </div>
      </div>

      <SettingSection icon={<Folder className="size-4" />} title="Directories" description="ZeroClient file locations">
        {STORAGE_DIRECTORIES.map((d) => {
          const Icon = ICONS[d.icon] ?? Folder;
          return (
            <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-black/30 px-4 py-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-500/10 text-accent-500"><Icon className="size-5" /></span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-[13.5px] font-bold text-mist-100">{d.name}</p>
                <p className="mt-0.5 truncate font-mono text-[12px] text-mist-500" title={paths[d.id]}>{paths[d.id] || "Managed by ZeroClient"}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {d.canChange && (
                  <GhostButton onClick={async () => {
                    const picked = await window.peraDesktop?.pickFolder({ title: `Choose ${d.name}` });
                    if (picked) setPaths((prev) => ({ ...prev, [d.id]: picked.path }));
                  }} className="min-h-[34px] text-[12.5px]">
                    <Folder className="size-3.5" /> Change
                  </GhostButton>
                )}
                <GhostButton
                  onClick={() => paths[d.id] ? void window.peraDesktop?.openPath(paths[d.id]) : pushToast({ kind: "info", title: `${d.name} is managed automatically` })}
                  className="min-h-[34px] text-[12.5px]"
                >
                  <FolderOpen className="size-3.5" /> Open
                </GhostButton>
              </div>
            </div>
          );
        })}
        <p className="flex items-center gap-1 text-[11.5px] text-mist-600">
          <ChevronRight className="size-3.5" /> Only the Game Data Directory can be relocated. Other paths are managed by the launcher.
        </p>
      </SettingSection>
    </div>
  );
}
