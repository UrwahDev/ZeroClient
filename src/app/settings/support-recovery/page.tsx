"use client";

import { CheckCircle2, Coffee, LifeBuoy, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, SettingSection, WarningBanner } from "@/components/ui";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function SupportRecoveryPage() {
  const { pushToast } = useApp();
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  const sendReport = () => {
    setSending(true);
    setReportId(null);
    setTimeout(() => {
      setSending(false);
      const id = `FC-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      setReportId(id);
      pushToast({ kind: "success", title: "Diagnostic report sent", description: `Reference ${id}. Support will review it shortly.` });
    }, 1600);
  };

  const testJava = () => {
    setTesting(true);
    setTestResult(null);
    setTimeout(() => {
      setTesting(false);
      setTestResult("Bundled Java 25.0.4.1 started successfully in 412 ms. No issues detected.");
      pushToast({ kind: "success", title: "Java launch test passed" });
    }, 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-white/[0.07] pb-3.5">
        <span className="grid size-9 place-items-center rounded-lg bg-white/[0.05] text-mist-300"><LifeBuoy className="size-[18px]" /></span>
        <div>
          <h2 className="text-[16px] font-bold text-mist-100">Support & Recovery</h2>
          <p className="text-[12.5px] text-mist-500">Diagnostics and reset tools</p>
        </div>
      </div>

      <SettingSection icon={<Terminal className="size-4" />} title="Client Diagnostics" description="Troubleshooting and support tools">
        <div className="rounded-xl border border-white/[0.07] bg-black/30 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-500/10 text-accent-500"><Terminal className="size-5" /></span>
            <div>
              <p className="text-[13.5px] font-bold text-mist-100">Send Diagnostic Report</p>
              <p className="mt-0.5 text-[12.5px] text-mist-500">Share hardware, network, and system details with the ZeroClient support team.</p>
            </div>
          </div>
          <button
            onClick={sendReport}
            disabled={sending}
            className="fc-btn-primary mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg text-[13.5px] font-bold disabled:cursor-wait disabled:opacity-70"
          >
            {sending ? (
              <><span className="size-4 animate-spin rounded-full border-2 border-[#1a1206] border-t-transparent" /> Collecting diagnostics…</>
            ) : (
              <><Terminal className="size-4" /> Send Diagnostic Report</>
            )}
          </button>
          {reportId && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-success-400" role="status">
              <CheckCircle2 className="size-4" /> Report {reportId} uploaded successfully.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-black/30 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-500/10 text-accent-500"><Coffee className="size-5" /></span>
            <div>
              <p className="text-[13.5px] font-bold text-mist-100">Test Java Launch</p>
              <p className="mt-0.5 text-[12.5px] text-mist-500">Check that the configured Java runtime can start correctly.</p>
            </div>
          </div>
          <button
            onClick={testJava}
            disabled={testing}
            className="mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-black/50 text-[13.5px] font-bold text-mist-100 transition-colors hover:border-white/25 hover:bg-black/70 disabled:cursor-wait disabled:opacity-70"
          >
            {testing ? (
              <><span className="size-4 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" /> Testing runtime…</>
            ) : (
              <><Coffee className="size-4" /> Test Java Launch</>
            )}
          </button>
          {testResult && (
            <p className="mt-2.5 flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-success-400" role="status">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {testResult}
            </p>
          )}
        </div>
      </SettingSection>

      <section className="overflow-hidden rounded-xl border border-danger-500/25 bg-gradient-to-b from-danger-500/[0.06] to-transparent">
        <header className="flex items-center gap-3 border-b border-danger-500/15 px-4 py-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger-500/15 text-danger-400"><Trash2 className="size-4" /></span>
          <div>
            <h2 className="text-[14px] font-bold text-danger-400">Clear Data</h2>
            <p className="text-[12px] text-mist-500">Restore the launcher to a fresh state</p>
          </div>
        </header>
        <div className="space-y-3.5 p-4">
          <p className="text-[12.5px] leading-relaxed text-mist-300">
            Reset the launcher to its default state. This will remove all locally stored data including downloaded game files, cache,
            profiles, accounts and settings. Singleplayer worlds inside the Game Data folder will also be deleted.
          </p>
          <WarningBanner>
            <strong className="font-bold text-white">This action is permanent and cannot be undone.</strong> Back up any worlds or
            configurations you want to keep before continuing.
          </WarningBanner>
          <button
            onClick={() => setConfirmingClear(true)}
            className={cn("inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-danger-500/50 bg-danger-500/15 px-5 text-[13.5px] font-bold text-[#ff9d8a] transition-colors hover:bg-danger-500/25")}
          >
            <Trash2 className="size-4" /> Clear All Data
          </button>
        </div>
      </section>

      <p className="px-1 font-mono text-[11px] text-mist-600">ZeroClient v1.0.0 · stable channel · build 2026.09.26 · Developed By Urwah.</p>

      <ConfirmDialog
        open={confirmingClear}
        onClose={() => setConfirmingClear(false)}
        title="Clear all launcher data?"
        description="Every profile, account, downloaded file and setting will be permanently erased from this device."
        confirmLabel="Erase Everything"
        danger
        requireText="DELETE"
        onConfirm={() => pushToast({ kind: "warning", title: "Preview safeguard", description: "Data wipe is disabled in the web preview. Nothing was deleted." })}
      />
    </div>
  );
}
