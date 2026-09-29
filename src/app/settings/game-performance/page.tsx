"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Coffee, Cpu, Download, Gauge, MemoryStick, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Accordion, SettingSection, SliderRow } from "@/components/ui";
import { useApp } from "@/lib/store";
import { JAVA_RUNTIMES } from "@/lib/launcher-config";
import { cn } from "@/lib/utils";

function JavaSelector() {
  const { settings, updateSettings, pushToast } = useApp();
  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = JAVA_RUNTIMES.find((r) => r.id === settings.javaRuntimeId) ?? JAVA_RUNTIMES[0];

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open ]);

  const refresh = () => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      pushToast({ kind: "success", title: "Java scan complete", description: "4 runtimes detected. Bundled Java 25 is recommended." });
    }, 1200);
  };

  return (
    <div>
      <span id="java-path-label" className="mb-2 block text-[13.5px] font-bold text-mist-100">Default Java Path</span>
      <div ref={ref} className="flex gap-2">
        <div className="relative flex-1">
          <button
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby="java-path-label"
            className={cn(
              "flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border bg-black/30 px-3.5 text-left transition-colors",
              open ? "border-accent-500/50" : "border-white/10 hover:border-white/20"
            )}
          >
            <Sparkles className="size-4 shrink-0 text-accent-400" />
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-mist-100">
              {current.label}
              {current.recommended && <span className="ml-1.5 font-bold text-accent-400">(Recommended)</span>}
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-mist-500 transition-transform duration-200", open && "rotate-180")} />
          </button>
          <AnimatePresence>
            {open && (
              <motion.ul
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16 }}
                role="listbox"
                aria-label="Java runtimes"
                className="fc-panel absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl p-1.5"
              >
                {JAVA_RUNTIMES.map((r) => {
                  const active = r.id === current.id;
                  return (
                    <li key={r.id}>
                      <button
                        role="option"
                        aria-selected={active}
                        onClick={() => { updateSettings({ javaRuntimeId: r.id }); setOpen(false); }}
                        className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors", active ? "bg-accent-500/10" : "hover:bg-white/[0.05]")}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-mist-100">
                            {r.label}
                            {r.recommended && <span className="ml-1.5 font-bold text-accent-400">(Recommended)</span>}
                          </span>
                          <span className="block font-mono text-[11.5px] text-mist-600">{r.version}{r.managed ? " · Managed by ZeroClient" : " · System runtime"}</span>
                        </span>
                        {active && <Check className="size-4 shrink-0 text-accent-400" />}
                      </button>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <button
          onClick={refresh}
          disabled={scanning}
          aria-label="Detect installed Java runtimes"
          title="Detect installed Java"
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-black/30 text-mist-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-60"
        >
          <RefreshCw className={cn("size-4", scanning && "animate-spin")} />
        </button>
      </div>

      <div className={cn("mt-2.5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3", current.managed ? "border-success-500/25 bg-success-500/[0.07]" : "border-accent-500/25 bg-accent-500/[0.07]")}>
        {current.managed ? <Check className="mt-0.5 size-4 shrink-0 text-success-400" /> : <Coffee className="mt-0.5 size-4 shrink-0 text-accent-400" />}
        <div>
          <p className={cn("font-mono text-[12.5px] font-bold", current.managed ? "text-success-400" : "text-accent-400")}>
            {current.managed ? `Bundled Java ${current.version}` : `System Java ${current.version}`}
          </p>
          <p className="mt-0.5 text-[12px] text-mist-500">{current.managed ? "Automatically managed by ZeroClient" : "External runtime — updates are managed by your system"}</p>
        </div>
      </div>
    </div>
  );
}

export default function GamePerformancePage() {
  const { settings, updateSettings } = useApp();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-white/[0.07] pb-3.5">
        <span className="grid size-9 place-items-center rounded-lg bg-white/[0.05] text-mist-300"><Gauge className="size-[18px]" /></span>
        <div>
          <h2 className="text-[16px] font-bold text-mist-100">Game & Performance</h2>
          <p className="text-[12.5px] text-mist-500">Java, memory, and downloads</p>
        </div>
      </div>

      <SettingSection icon={<Coffee className="size-4" />} title="Java Settings" description="Runtime selection and memory defaults">
        <JavaSelector />
        <Accordion title="Advanced Java Options">
          <label htmlFor="jvm-args" className="mb-1.5 block text-[12.5px] font-semibold text-mist-300">Custom JVM arguments</label>
          <textarea
            id="jvm-args"
            rows={3}
            value={settings.jvmArgs}
            onChange={(e) => updateSettings({ jvmArgs: e.target.value })}
            spellCheck={false}
            className="w-full resize-none rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-mist-100 focus:border-accent-500/60 focus:outline-none"
          />
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-600">
            Applied to every profile unless overridden. Incorrect flags can prevent the game from starting.
          </p>
        </Accordion>
        <SliderRow
          label="Default Memory Allocation"
          icon={<MemoryStick className="size-4" />}
          value={settings.memoryGB}
          display={`${settings.memoryGB.toFixed(1)} GB`}
          min={1}
          max={16}
          step={0.5}
          ticks={[1, 4, 8, 16]}
          onChange={(v) => updateSettings({ memoryGB: v })}
          hint="ZeroClient recommends 3–6 GB for modded profiles. Never allocate more than 75% of your system RAM."
        />
      </SettingSection>

      <SettingSection icon={<Download className="size-4" />} title="Download Settings" description="Network transfer behavior">
        <SliderRow
          label="Simultaneous Downloads"
          icon={<Cpu className="size-4" />}
          value={settings.downloads}
          display={`${settings.downloads}`}
          min={1}
          max={64}
          ticks={[1, 10, 30, 64]}
          onChange={(v) => updateSettings({ downloads: v })}
          hint="Lower values (1–6) are more reliable on slow or unstable connections. Higher values (10–64) download faster on fast networks."
        />
      </SettingSection>
    </div>
  );
}
