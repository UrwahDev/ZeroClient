"use client";

import { Eye, EyeOff, LockKeyhole, LogIn, UserPlus } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export function AuthScreen() {
  const { login, register, requestPasswordReset, authError, authBusy, supabaseConfigured } = useApp();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [localError, setLocalError] = useState("");

  const submit = async () => {
    setLocalError("");
    const cleanEmail = email.trim();
    if (!cleanEmail || (mode !== "forgot" && !password)) {
      setLocalError(mode === "forgot" ? "Email is required." : "Email and password are required.");
      return;
    }
    if (mode === "forgot") {
      await requestPasswordReset(cleanEmail);
      return;
    }
    if (mode === "register") {
      const cleanUsername = username.trim();
      if (!USERNAME_RE.test(cleanUsername)) {
        setLocalError("Username must be 3-20 letters, numbers, or underscores.");
        return;
      }
      if (password.length < 8) {
        setLocalError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setLocalError("Passwords do not match.");
        return;
      }
      await register(cleanUsername, cleanEmail, password);
      return;
    }
    await login(cleanEmail, password);
  };

  return (
    <div className="fc-backdrop grid min-h-dvh place-items-center px-4 py-8">
      <div className="w-full max-w-[430px] rounded-2xl border border-white/[0.08] bg-[#080a0d]/95 p-6 shadow-[0_30px_90px_rgba(0,0,0,.55)]">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="grid size-16 place-items-center">
            <Image src="/pera/zero-logo.png" alt="" width={58} height={58} className="h-14 w-auto object-contain" />
          </span>
          <h1 className="mt-3 text-2xl font-black tracking-tight text-white">ZEROCLIENT</h1>
          <p className="mt-1 text-sm text-mist-500">{mode === "login" ? "Welcome back to your launcher." : mode === "forgot" ? "Reset your PeraClient password." : "Create your PeraClient account."}</p>
        </div>

        {!supabaseConfigured && (
          <div className="mb-4 rounded-xl border border-danger-500/30 bg-danger-500/10 p-3 text-sm text-danger-400">
            Supabase is not configured. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
          </div>
        )}

        <div className="space-y-3.5">
          {mode === "register" && (
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-bold text-mist-300">Username</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="Urwah" />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-bold text-mist-300">Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="you@example.com" />
          </label>
          {mode !== "forgot" && (
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-bold text-mist-300">Password</span>
              <span className="relative block">
                <input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 pr-11 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="••••••••" onKeyDown={(event) => { if (event.key === "Enter") void submit(); }} />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-mist-500 hover:bg-white/[.06] hover:text-white" aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </label>
          )}
          {mode === "register" && (
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-bold text-mist-300">Confirm Password</span>
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} type={showPassword ? "text" : "password"} autoComplete="new-password" className="h-11 w-full rounded-xl border border-white/10 bg-black/35 px-3.5 text-sm font-semibold text-white outline-none focus:border-accent-500/60" placeholder="••••••••" onKeyDown={(event) => { if (event.key === "Enter") void submit(); }} />
            </label>
          )}
        </div>

        {(localError || authError) && <p className="mt-3 rounded-lg border border-danger-500/25 bg-danger-500/[.08] p-2.5 text-sm font-semibold text-danger-400">{localError || authError}</p>}

        <button
          onClick={() => void submit()}
          disabled={authBusy || !supabaseConfigured}
          className={cn("mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-black text-white shadow-[0_10px_28px_rgba(199,24,37,.28)] transition-colors hover:bg-accent-400 disabled:cursor-not-allowed disabled:opacity-55")}
        >
          {mode === "login" ? <LogIn className="size-4" /> : mode === "forgot" ? <LockKeyhole className="size-4" /> : <UserPlus className="size-4" />}
          {authBusy ? "Please wait..." : mode === "login" ? "LOGIN" : mode === "forgot" ? "SEND RESET EMAIL" : "CREATE ACCOUNT"}
        </button>

        <div className="mt-5 border-t border-white/[.08] pt-4 text-center">
          <button
            onClick={() => { setMode(mode === "login" ? "register" : "login"); setLocalError(""); }}
            className="text-sm font-bold text-mist-400 transition-colors hover:text-accent-400"
          >
            {mode === "login" ? "Don't have an account? Create Account" : "Already have an account? Login"}
          </button>
          {mode === "login" && (
            <button onClick={() => { setMode("forgot"); setLocalError(""); }} className="mt-2 block w-full text-xs font-bold text-mist-500 transition-colors hover:text-accent-400">
              <LockKeyhole className="mr-1 inline size-3" />Forgot Password?
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
