"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { supabaseClient } from "@/lib/supabase-client";
import { cn } from "@/lib/utils";

function getRecoveryToken() {
  if (typeof window === "undefined") return "";
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(window.location.search);
  return hash.get("access_token") || query.get("access_token") || "";
}

export default function ResetPasswordPage() {
  const token = useMemo(() => getRecoveryToken(), []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async () => {
    setError("");
    if (!token) {
      setError("This reset link is invalid or expired. Request a new password reset email.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await supabaseClient.updateRecoveryPassword(token, password);
      setDone(true);
      if (typeof window !== "undefined") window.history.replaceState(null, "", "/reset-password");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password. The reset link may have expired.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fc-backdrop grid min-h-dvh place-items-center px-4 py-8">
      <div className="w-full max-w-[430px] rounded-2xl border border-white/[0.08] bg-[#080a0d]/95 p-6 shadow-[0_30px_90px_rgba(0,0,0,.55)]">
        <div className="mb-7 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-accent-500/25 bg-accent-500/10 text-accent-400">
            <LockKeyhole className="size-6" />
          </span>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-white">Reset Password</h1>
          <p className="mt-1 text-sm text-mist-500">Create a new password for your PeraClient account.</p>
        </div>

        {done ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-success-500/25 bg-success-500/[.08] p-3 text-sm font-semibold text-success-400">Your password has been updated successfully.</p>
            <Link href="/" className="flex h-11 w-full items-center justify-center rounded-xl bg-accent-500 px-4 text-sm font-black text-white hover:bg-accent-400">Back to Login</Link>
          </div>
        ) : (
          <div className="space-y-3.5">
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-bold text-mist-300">New Password</span>
              <span className="relative block">
                <input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? "text" : "password"} autoComplete="new-password" className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 pr-11 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="••••••••" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-mist-500 hover:bg-white/[.06] hover:text-white" aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-bold text-mist-300">Confirm New Password</span>
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} type={showPassword ? "text" : "password"} autoComplete="new-password" className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="••••••••" onKeyDown={(event) => { if (event.key === "Enter") void submit(); }} />
            </label>
            {error && <p className="rounded-lg border border-danger-500/25 bg-danger-500/[.08] p-2.5 text-sm font-semibold text-danger-400">{error}</p>}
            <button onClick={() => void submit()} disabled={busy} className={cn("mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-black text-white shadow-[0_10px_28px_rgba(199,24,37,.28)] transition-colors hover:bg-accent-400 disabled:cursor-not-allowed disabled:opacity-55")}>
              {busy ? "Updating..." : "UPDATE PASSWORD"}
            </button>
            <Link href="/" className="block text-center text-sm font-bold text-mist-400 transition-colors hover:text-accent-400">Back to Login</Link>
          </div>
        )}
      </div>
    </div>
  );
}
