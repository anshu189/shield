"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/motion/button/base";
import { toast } from "@/components/motion/animated-toast-stack";
import type { Group } from "@/lib/am";
import { cloudOn, supabase } from "@/lib/supabase";

/* Login in front of the app when Supabase is set up, plus the signed-in
   user's profile (username) and preferences.
   Local mode (no keys): no login, preferences stay in this browser. */

export interface Prefs {
  pair: Group; // default pair for a new day
  weekStart: 0 | 1; // heatmap rows start on Sunday (0) or Monday (1)
}
export const DEFAULT_PREFS: Prefs = { pair: "ind", weekStart: 1 };
/* keep only known keys (older saves may carry settings that no longer exist) */
const cleanPrefs = (p: Partial<Prefs> | null | undefined): Prefs => ({
  pair: p?.pair === "met" ? "met" : DEFAULT_PREFS.pair,
  weekStart: p?.weekStart === 0 ? 0 : DEFAULT_PREFS.weekStart,
});

export interface Profile {
  username: string;
  username_changed_at: string | null;
  created_at: string;
}

interface Auth {
  user: User | null;
  profile: Profile | null;
  prefs: Prefs;
  savePrefs: (p: Partial<Prefs>) => Promise<boolean>;
  reloadProfile: () => Promise<void>;
  signOut: (everywhere?: boolean) => Promise<void>;
}

const AuthCtx = createContext<Auth>({
  user: null,
  profile: null,
  prefs: DEFAULT_PREFS,
  savePrefs: async () => true,
  reloadProfile: async () => {},
  signOut: async () => {},
});
export const useAuth = () => useContext(AuthCtx);

const PREFS_KEY = "shield:prefs"; // local mode only

export function Brand() {
  return (
    <span className="brand">
      <Image src="/logo.png" alt="" width={34} height={34} className="logo" priority />
      <span className="brand-text">
        <span className="brand-name">Shield</span>
        <span className="brand-tag">Plan, Capture, Analyze</span>
      </span>
    </span>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(!cloudOn);
  const [recovery, setRecovery] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    const sb = supabase();
    if (!sb) {
      try {
        setPrefs(cleanPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")));
      } catch {}
      return;
    }
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setChecked(true);
    });
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY") setRecovery(true); // came back from a reset link
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const reloadProfile = useCallback(async () => {
    const sb = supabase();
    if (!sb || !user) return;
    let { data, error } = await sb.from("profiles").select("username, username_changed_at, created_at, prefs").eq("user_id", user.id).maybeSingle();
    if (error) ({ data } = await sb.from("profiles").select("username, created_at").eq("user_id", user.id).maybeSingle()); // settings SQL not run yet
    if (!data) {
      setProfile(null);
      return;
    }
    const { prefs: p, ...rest } = data as Partial<Profile> & { prefs?: Partial<Prefs> | null };
    setProfile({ username: rest.username ?? "", created_at: rest.created_at ?? user.created_at, username_changed_at: rest.username_changed_at ?? null });
    setPrefs(cleanPrefs(p));
  }, [user]);

  useEffect(() => {
    if (user) void reloadProfile();
    else {
      setProfile(null);
      if (cloudOn) setPrefs(DEFAULT_PREFS);
    }
  }, [user, reloadProfile]);

  const savePrefs = useCallback(
    async (p: Partial<Prefs>) => {
      const next = cleanPrefs({ ...prefs, ...p });
      setPrefs(next);
      const sb = supabase();
      if (!sb || !user) {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
        return true;
      }
      const { error } = await sb.from("profiles").update({ prefs: next }).eq("user_id", user.id);
      if (error) setPrefs(prefs);
      return !error;
    },
    [prefs, user],
  );

  const signOut = async (everywhere = false) => {
    await supabase()?.auth.signOut({ scope: everywhere ? "global" : "local" });
  };

  if (!checked) return <div className="gate-wait" aria-busy="true" />;
  if (recovery && user) return <NewPassword onDone={() => setRecovery(false)} />;
  if (cloudOn && !user) return <SignIn />;
  return <AuthCtx.Provider value={{ user, profile, prefs, savePrefs, reloadProfile, signOut }}>{children}</AuthCtx.Provider>;
}

export const say = (m: string) => {
  if (/fetch|network/i.test(m)) return "Can't reach the server. Check your connection.";
  if (/invalid login credentials/i.test(m)) return "Wrong email, username or password.";
  if (/database error saving new user/i.test(m)) return "That username is taken.";
  if (/rate limit/i.test(m)) return "Too many emails sent. Try again in an hour.";
  return m;
};

const USERNAME = /^[a-z0-9_.]{3,20}$/;
type Mode = "in" | "up" | "forgot";

function SignIn() {
  const [mode, setMode] = useState<Mode>("in");
  const [login, setLogin] = useState(""); // email or username (sign in, forgot)
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "err" | "ok"; text: string } | null>(null);

  type Sb = NonNullable<ReturnType<typeof supabase>>;

  /* username → its email; an address is used as typed */
  const toEmail = async (sb: Sb, value: string): Promise<string | { error: string }> => {
    const v = value.trim();
    if (v.includes("@")) return v;
    const { data, error } = await sb.rpc("email_for_username", { p_username: v });
    if (error) return { error: say(error.message) };
    if (!data) return { error: "No account with that username." };
    return data as string;
  };

  const signIn = async (sb: Sb) => {
    const address = await toEmail(sb, login);
    if (typeof address !== "string") return address.error;
    const { error } = await sb.auth.signInWithPassword({ email: address, password });
    return error ? say(error.message) : null;
  };

  const signUp = async (sb: Sb) => {
    const name = username.trim().toLowerCase();
    if (!USERNAME.test(name)) return "Username: 3 to 20 characters, lowercase letters, numbers, _ or .";
    const { data: free, error: checkErr } = await sb.rpc("username_available", { p_username: name });
    if (checkErr) return say(checkErr.message);
    if (!free) return "That username is taken.";
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: name }, emailRedirectTo: window.location.origin },
    });
    if (error) return say(error.message);
    if (!data.session) setMsg({ tone: "ok", text: "Account created. Open the link in your email, then sign in." });
    return null;
  };

  const forgot = async (sb: Sb) => {
    const address = await toEmail(sb, login);
    if (typeof address !== "string") return address.error;
    const { error } = await sb.auth.resetPasswordForEmail(address, { redirectTo: window.location.origin });
    if (error) return say(error.message);
    setMsg({ tone: "ok", text: "If that account exists, a reset link is on its way. Open it on this device." });
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    const err = mode === "in" ? await signIn(sb) : mode === "up" ? await signUp(sb) : await forgot(sb);
    if (err) setMsg({ tone: "err", text: err });
    setBusy(false);
  };

  const go = (m: Mode) => {
    setMode(m);
    setMsg(null);
  };

  const title = { in: "Sign in", up: "Create account", forgot: "Reset password" }[mode];
  const action = { in: "Sign in", up: "Create account", forgot: "Send reset link" }[mode];

  return (
    <main className="signin">
      <form className="signin-card" onSubmit={submit}>
        <Brand />
        <h1 className="signin-title">{title}</h1>
        {mode === "forgot" && <p className="signin-lead">Enter your email or username. We'll email you a link to set a new password.</p>}
        {mode !== "up" ? (
          <label className="field">
            <span className="field-label">Email or username</span>
            <input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={login} onChange={(e) => setLogin(e.target.value)} />
          </label>
        ) : (
          <>
            <label className="field">
              <span className="field-label">Username</span>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={3}
                maxLength={20}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
              />
              <span className="field-hint">Lowercase letters, numbers, _ or .</span>
            </label>
            <label className="field">
              <span className="field-label">Email</span>
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
          </>
        )}
        {mode !== "forgot" && (
          <div className="field">
            <div className="field-label-row">
              <label className="field-label" htmlFor="signin-password">Password</label>
              {mode === "in" && (
                <button type="button" className="text-btn" onClick={() => go("forgot")}>
                  Forgot password?
                </button>
              )}
            </div>
            <input
              id="signin-password"
              type="password"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        {msg && (
          <p className={`signin-msg ${msg.tone}`} role={msg.tone === "err" ? "alert" : "status"}>
            {msg.text}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="signin-submit w-full" disabled={busy}>
          {busy ? "Please wait" : action}
        </Button>
        <button type="button" className="text-btn signin-switch" onClick={() => go(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "First time? Create an account" : "Back to sign in"}
        </button>
      </form>
    </main>
  );
}

/* after a reset link: choose the new password */
function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) return setErr("The two passwords don't match.");
    setBusy(true);
    setErr(null);
    const { error } = await supabase()!.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(say(error.message));
    toast.success("Password updated");
    window.history.replaceState(null, "", window.location.pathname);
    onDone();
  };

  return (
    <main className="signin">
      <form className="signin-card" onSubmit={submit}>
        <Brand />
        <h1 className="signin-title">Set a new password</h1>
        <label className="field">
          <span className="field-label">New password</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Repeat new password</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
        {err && <p className="signin-msg err" role="alert">{err}</p>}
        <Button type="submit" variant="primary" size="lg" className="signin-submit w-full" disabled={busy}>
          {busy ? "Please wait" : "Save password"}
        </Button>
      </form>
    </main>
  );
}
