"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Info, Loader2, Search, X, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ---------- Panel ---------- */
export function Panel({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("fc-panel rounded-xl", className)} {...rest}>
      {children}
    </div>
  );
}

/* ---------- PageHeader ---------- */
export function PageHeader({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-accent-400 to-accent-600 text-[#1a1206] shadow-[0_8px_20px_rgba(245,165,36,0.3)]">
          {icon}
        </div>
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight text-mist-100">{title}</h1>
          <p className="mt-0.5 text-[13px] leading-snug text-mist-500">{description}</p>
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/* ---------- Badge ---------- */
export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none", className)}>
      {children}
    </span>
  );
}

/* ---------- Buttons ---------- */
export function PrimaryButton({ className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "fc-btn-primary inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function GhostButton({ className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex min-h-[36px] items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 text-[13px] font-semibold text-mist-300 transition-colors duration-200 hover:border-white/20 hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function DangerButton({ className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg border border-danger-500/40 bg-danger-500/15 px-4 text-[13px] font-bold text-[#ff9d8a] transition-colors duration-200 hover:bg-danger-500/25 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ---------- Toggle ---------- */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  icon,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  icon?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.07] bg-black/30 px-4 py-3.5">
      {icon && <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-500/10 text-accent-500">{icon}</div>}
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block cursor-pointer text-[13.5px] font-bold text-mist-100">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[12.5px] leading-snug text-mist-500">{description}</p>}
      </div>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "fc-toggle-track relative h-6 w-11 shrink-0 rounded-full border",
          checked ? "border-accent-500/60 bg-accent-500" : "border-white/15 bg-ink-600"
        )}
      >
        <span
          className={cn(
            "fc-toggle-knob absolute top-1/2 size-[18px] -translate-y-1/2 rounded-full bg-white shadow",
            checked ? "left-[22px]" : "left-[3px]"
          )}
        />
      </button>
    </div>
  );
}

/* ---------- Slider ---------- */
export function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
  hint,
  icon,
  ticks,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  hint?: string;
  icon?: ReactNode;
  ticks?: number[];
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/30 px-4 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13.5px] font-bold text-mist-100">{label}</p>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-mist-500">
          {icon}
          {label === "Default Memory Allocation" ? "RAM" : "Connections"}
        </span>
        <span className="text-[17px] font-extrabold tabular-nums text-accent-500">{display}</span>
      </div>
      <input
        type="range"
        className="fc-range mt-3"
        style={{ ["--fill" as string]: `${fill}%` }}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        aria-valuetext={display}
      />
      {ticks && (
        <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-mist-600">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}
      {hint && <p className="mt-2.5 text-[12px] leading-relaxed text-mist-500">{hint}</p>}
    </div>
  );
}

/* ---------- Select ---------- */
export function Select({
  label,
  value,
  onChange,
  options,
  icon,
  srLabel,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  icon?: ReactNode;
  srLabel?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="inline-flex items-center gap-2">
      {label && (
        <span id={`${id}-label`} className="whitespace-nowrap text-[13px] font-medium text-mist-500">
          {label}
        </span>
      )}
      <div ref={ref} className="relative min-w-[150px]">
        <button
          id={id}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={label ? `${id}-label ${id}` : undefined}
          aria-label={srLabel ?? label ?? "Select option"}
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111316] py-1.5 pl-3 pr-2.5 text-left text-[13px] font-semibold text-mist-100 transition-colors hover:border-white/20 focus:border-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-500/15"
        >
          <span className="truncate">{selected?.label ?? "Select"}</span>
          <span className="shrink-0 text-mist-500">{icon ?? <ChevronDown className="size-4" />}</span>
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.14 }}
              role="listbox"
              aria-label={srLabel ?? label ?? "Select option"}
              className="fc-panel absolute left-0 top-full z-50 mt-1 max-h-72 w-full min-w-[220px] overflow-y-auto rounded-xl border-white/10 bg-[#101114] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,.55)]"
            >
              {options.map((option) => {
                const active = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    className={cn("flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] font-bold transition-colors", active ? "bg-accent-500/12 text-mist-100" : "text-mist-300 hover:bg-white/[0.055] hover:text-white")}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {active && <Check className="size-4 shrink-0 text-accent-400" strokeWidth={3} />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label="Content categories" className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-black/40 p-1">
      {tabs.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(t.id)}
            className={cn(
              "relative whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-bold transition-colors duration-200",
              isActive ? "text-[#1a1206]" : "text-mist-500 hover:bg-white/[0.05] hover:text-mist-100"
            )}
          >
            {isActive && (
              <motion.span
                layoutId="discover-tab-pill"
                className="absolute inset-0 rounded-lg bg-gradient-to-b from-accent-400 to-accent-600"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Search input ---------- */
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-mist-600" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-ink-800/80 pl-10 pr-9 text-[13.5px] text-mist-100 placeholder:text-mist-600 transition-colors hover:border-white/15 focus:border-accent-500/50 focus:outline-none"
      />
      {value && (
        <button
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-mist-500 hover:bg-white/10 hover:text-white"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) {
  if (total <= 1) return null;
  const pages: Array<number | "…"> = [];
  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("…");
    for (let i = Math.max(2, page - 1); i <= Math.min(total - 1, page + 1); i++) pages.push(i);
    if (page < total - 2) pages.push("…");
    pages.push(total);
  }
  return (
    <nav aria-label="Pagination" className="flex items-center gap-1">
      <button
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page === 1}
        aria-label="Previous page"
        className="grid size-8 place-items-center rounded-lg text-mist-500 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
      >
        <ChevronLeft className="size-4" />
      </button>
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-[13px] text-mist-600">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              "min-w-8 rounded-lg px-2 py-1.5 text-[13px] font-bold tabular-nums transition-colors",
              p === page ? "bg-accent-500 text-[#1a1206]" : "text-mist-500 hover:bg-white/[0.06] hover:text-white"
            )}
          >
            {p}
          </button>
        )
      )}
      <button
        onClick={() => onChange(Math.min(total, page + 1))}
        disabled={page === total}
        aria-label="Next page"
        className="grid size-8 place-items-center rounded-lg text-mist-500 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
      >
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}

/* ---------- Setting section + row ---------- */
export function SettingSection({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="fc-panel overflow-hidden rounded-xl">
      <header className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3.5">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-500/10 text-accent-500">{icon}</div>
        <div>
          <h2 className="text-[14px] font-bold text-mist-100">{title}</h2>
          <p className="text-[12px] text-mist-500">{description}</p>
        </div>
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

/* ---------- Accordion ---------- */
export function Accordion({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-black/30">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13.5px] font-bold text-mist-100 transition-colors hover:bg-white/[0.03]"
      >
        <ChevronDown className={cn("size-4 text-mist-500 transition-transform duration-200", open && "rotate-180")} />
        {title}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="border-t border-white/[0.07] p-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    const prev = document.activeElement as HTMLElement | null;
    el?.querySelector<HTMLElement>("button, input, select, [tabindex]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && el) {
        const focusables = Array.from(el.querySelectorAll<HTMLElement>("button, input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter(
          (n) => !n.hasAttribute("disabled")
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cn("fc-panel w-full rounded-2xl p-5", wide ? "max-w-lg" : "max-w-md")}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-mist-100">{title}</h2>
                {description && <p className="mt-1 text-[13px] leading-snug text-mist-500">{description}</p>}
              </div>
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-mist-500 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Confirm dialog ---------- */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  requireText,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requireText?: string;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setTyped(""), 0);
    return () => window.clearTimeout(t);
  }, [open]);
  const canConfirm = requireText ? typed.trim().toUpperCase() === requireText.toUpperCase() : true;
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      {requireText && (
        <div className="mb-4">
          <label htmlFor="confirm-text" className="mb-1.5 block text-[12.5px] font-semibold text-mist-300">
            Type <span className="font-mono font-bold text-danger-400">{requireText}</span> to confirm
          </label>
          <input
            id="confirm-text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={requireText}
            autoComplete="off"
            className="min-h-[40px] w-full rounded-lg border border-white/10 bg-black/40 px-3 font-mono text-[13px] text-mist-100 placeholder:text-mist-600 focus:border-danger-500/60 focus:outline-none"
          />
        </div>
      )}
      <div className="flex justify-end gap-2">
        <GhostButton onClick={onClose}>Cancel</GhostButton>
        {danger ? (
          <DangerButton
            onClick={() => {
              onConfirm();
              onClose();
            }}
            disabled={!canConfirm}
          >
            <AlertTriangle className="size-4" />
            {confirmLabel}
          </DangerButton>
        ) : (
          <PrimaryButton
            onClick={() => {
              onConfirm();
              onClose();
            }}
            disabled={!canConfirm}
          >
            {confirmLabel}
          </PrimaryButton>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Toasts ---------- */
export function ToastViewport() {
  const { toasts, dismissToast } = useApp();
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fc-panel pointer-events-auto flex items-start gap-3 rounded-xl p-3.5"
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                t.kind === "success" && "bg-success-500/15 text-success-400",
                t.kind === "info" && "bg-accent-500/15 text-accent-400",
                t.kind === "warning" && "bg-accent-500/15 text-accent-400",
                t.kind === "error" && "bg-danger-500/15 text-danger-400"
              )}
            >
              {t.kind === "success" ? <CheckCircle2 className="size-4" /> : t.kind === "error" ? <XCircle className="size-4" /> : <Info className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-mist-100">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[12.5px] leading-snug text-mist-500">{t.description}</p>}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="grid size-6 shrink-0 place-items-center rounded-md text-mist-600 hover:bg-white/10 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Empty + Skeleton ---------- */
export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-white/10 bg-black/20 px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-xl bg-white/[0.05] text-mist-500">{icon}</div>
      <h3 className="mt-4 text-[15px] font-bold text-mist-100">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-mist-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("fc-skeleton rounded-lg", className)} />;
}

export function LoadingRow() {
  return (
    <div className="flex items-center gap-2.5 text-[13px] font-medium text-mist-500" role="status">
      <Loader2 className="size-4 animate-spin text-accent-500" />
      Loading…
    </div>
  );
}

/* ---------- Misc ---------- */
export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-accent-400 to-accent-600 transition-[width] duration-300" style={{ width: `${value}%` }} />
    </div>
  );
}

export function CheckIcon({ className }: { className?: string }) {
  return <Check className={className} />;
}

export function WarningBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-danger-500/30 bg-danger-500/[0.08] px-4 py-3.5">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-400" />
      <div className="text-[12.5px] leading-relaxed text-mist-300">{children}</div>
    </div>
  );
}
