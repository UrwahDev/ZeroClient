import type { ReactNode } from "react";
import { SettingsSidebar } from "@/components/layout";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-4">
      <div className="border-b border-white/[.08] pb-3">
        <h1 className="text-[21px] font-bold leading-tight tracking-tight text-mist-100">Settings</h1>
        <p className="mt-0.5 text-[12px] text-mist-500">Configure launcher preferences, runtime, storage, and recovery</p>
      </div>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[224px_minmax(0,1fr)]">
        <div className="min-w-0 lg:sticky lg:top-0">
          <SettingsSidebar />
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
