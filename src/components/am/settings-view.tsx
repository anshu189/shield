"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/motion/button/base";
import { toast } from "@/components/motion/animated-toast-stack";
import { say, useAuth, type Prefs } from "@/components/am/auth";
import { Choice, PageHead } from "@/components/am/ui";
import { useShieldStore } from "@/lib/store";
import { cloudOn, supabase } from "@/lib/supabase";

const RENAME_DAYS = 15;
const USERNAME = /^[a-z0-9_.]{3,20}$/;
const DAY_MS = 86_400_000;

const fmt = (iso: string | Date) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Row({ name, desc, children }: { name: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div>
        <p className="set-name">{name}</p>
        {desc && <p className="set-desc">{desc}</p>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

export default function SettingsView() {
  const { user } = useAuth();
  const signedIn = cloudOn && !!user;

  return (
    <>
      <PageHead title="Settings" />
      <div className="settings">
        {signedIn ? <AccountCard /> : <LocalCard />}
        {signedIn && <PasswordCard />}
        <PrefsCard />
        <DataCard />
        {signedIn && <SessionsCard />}
        {signedIn && <DeleteCard />}
      </div>
    </>
  );
}

function LocalCard() {
  return (
    <section className="card">
      <h2 className="card-title">Account</h2>
      <p className="set-desc">Local mode: there is no account. Your logs are kept in this browser only.</p>
    </section>
  );
}

/* ── username + email ── */
function AccountCard() {
  const { user, profile, reloadProfile } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"name" | "email" | null>(null);

  const changed = profile?.username_changed_at;
  const nextChange = changed ? new Date(new Date(changed).getTime() + RENAME_DAYS * DAY_MS) : null;
  const locked = !!nextChange && nextChange.getTime() > Date.now();

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    const u = name.trim().toLowerCase();
    if (!USERNAME.test(u)) return toast.error("Username not changed", { description: "Use 3 to 20 lowercase letters, numbers, _ or ." });
    setBusy("name");
    const { error } = await supabase()!.rpc("change_username", { p_username: u });
    setBusy(null);
    if (error) return toast.error("Username not changed", { description: say(error.message) });
    setName("");
    await reloadProfile();
    toast.success("Username changed", { description: `You are now @${u}.` });
  };

  const changeEmail = async (e: FormEvent) => {
    e.preventDefault();
    const next = email.trim();
    if (!next || next === user?.email) return;
    setBusy("email");
    const { data, error } = await supabase()!.auth.updateUser({ email: next }, { emailRedirectTo: window.location.origin });
    setBusy(null);
    if (error) return toast.error("Email not changed", { description: say(error.message) });
    setEmail("");
    if (data.user?.email === next) toast.success("Email changed", { description: next });
    else toast.success("Check your inbox", { description: "Open the link we sent to confirm the new email." });
  };

  return (
    <section className="card">
      <h2 className="card-title">Account</h2>

      <Row
        name="Username"
        desc={
          locked && nextChange
            ? `You can change it again on ${fmt(nextChange)}.`
            : `You can change your username once every ${RENAME_DAYS} days.`
        }
      >
        <p className="set-value">{profile ? `@${profile.username}` : "Not set"}</p>
        <form className="set-form" onSubmit={rename}>
          <input
            className="input"
            aria-label="New username"
            placeholder="New username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            disabled={locked}
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase())}
          />
          <Button type="submit" variant="secondary" size="md" className="h-9" disabled={locked || !name || busy === "name"}>
            {busy === "name" ? "Saving" : "Change"}
          </Button>
        </form>
      </Row>

      <Row name="Email" desc="Used to sign in and to reset your password.">
        <p className="set-value">{user?.email}</p>
        <form className="set-form" onSubmit={changeEmail}>
          <input className="input" type="email" aria-label="New email" placeholder="New email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" variant="secondary" size="md" className="h-9" disabled={!email || busy === "email"}>
            {busy === "email" ? "Saving" : "Change"}
          </Button>
        </form>
      </Row>

      <Row name="Member since">
        <p className="set-value">{fmt(profile?.created_at ?? user!.created_at)}</p>
      </Row>
    </section>
  );
}

/* ── password change + reset link ── */
function PasswordCard() {
  const { user } = useAuth();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return toast.error("Password not changed", { description: "Use at least 8 characters." });
    if (next !== again) return toast.error("Password not changed", { description: "The two new passwords don't match." });
    const sb = supabase()!;
    setBusy(true);
    const check = await sb.auth.signInWithPassword({ email: user!.email!, password: cur });
    if (check.error) {
      setBusy(false);
      return toast.error("Password not changed", { description: "Your current password is wrong." });
    }
    const { error } = await sb.auth.updateUser({ password: next });
    setBusy(false);
    if (error) return toast.error("Password not changed", { description: say(error.message) });
    setCur("");
    setNext("");
    setAgain("");
    toast.success("Password changed");
  };

  const sendReset = async () => {
    const { error } = await supabase()!.auth.resetPasswordForEmail(user!.email!, { redirectTo: window.location.origin });
    if (error) return toast.error("Reset link not sent", { description: say(error.message) });
    toast.success("Reset link sent", { description: user!.email });
  };

  return (
    <section className="card">
      <h2 className="card-title">Password</h2>
      <Row name="Change password" desc="At least 8 characters.">
        <form className="set-stack" onSubmit={change}>
          <input className="input" type="password" aria-label="Current password" placeholder="Current password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />
          <input className="input" type="password" aria-label="New password" placeholder="New password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          <input className="input" type="password" aria-label="Repeat new password" placeholder="Repeat new password" autoComplete="new-password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} />
          <Button type="submit" variant="primary" size="md" className="h-9 justify-self-start" disabled={busy}>
            {busy ? "Saving" : "Update password"}
          </Button>
        </form>
      </Row>
      <Row name="Forgot your password?" desc="We'll email you a link to set a new one.">
        <Button type="button" variant="secondary" size="md" className="h-9" onClick={sendReset}>
          Email me a reset link
        </Button>
      </Row>
    </section>
  );
}

/* ── preferences (saved on change) ── */
function PrefsCard() {
  const { prefs, savePrefs } = useAuth();
  const set = async (p: Partial<Prefs>) => {
    if (await savePrefs(p)) toast.success("Preferences saved");
    else toast.error("Preferences not saved", { description: "Check your connection and try again." });
  };

  return (
    <section className="card">
      <h2 className="card-title">Preferences</h2>
      <Row name="Default pair" desc="The pair a new day starts on.">
        <Choice
          bare
          label="Default pair"
          value={prefs.pair}
          onChange={(v) => set({ pair: v as Prefs["pair"] })}
          options={[
            { value: "ind", label: "NQ, ES, YM" },
            { value: "met", label: "Gold, Silver" },
          ]}
        />
      </Row>
      <Row name="Week starts on" desc="First row of the Overview heatmap.">
        <Choice
          bare
          label="Week starts on"
          value={String(prefs.weekStart)}
          onChange={(v) => set({ weekStart: Number(v) as Prefs["weekStart"] })}
          options={[
            { value: "1", label: "Monday" },
            { value: "0", label: "Sunday" },
          ]}
        />
      </Row>
      <Row name="Sample history" desc="Example days mixed into Overview until you have your own.">
        <Choice
          bare
          label="Sample history"
          value={prefs.sample ? "on" : "off"}
          onChange={(v) => set({ sample: v === "on" })}
          options={[
            { value: "on", label: "Show" },
            { value: "off", label: "Hide" },
          ]}
        />
      </Row>
    </section>
  );
}

/* ── export ── */
function DataCard() {
  const { all, ready } = useShieldStore();
  const download = () => {
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `shield-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="card">
      <h2 className="card-title">Your data</h2>
      <Row name="Export logs" desc={`Every saved day as a JSON file. ${all.length} ${all.length === 1 ? "day" : "days"} stored.`}>
        <Button type="button" variant="secondary" size="md" className="h-9" disabled={!ready || all.length === 0} onClick={download}>
          Download
        </Button>
      </Row>
    </section>
  );
}

/* ── sessions ── */
function SessionsCard() {
  const { signOut } = useAuth();
  return (
    <section className="card">
      <h2 className="card-title">Sessions</h2>
      <Row name="This device">
        <Button type="button" variant="secondary" size="md" className="h-9" onClick={() => signOut()}>
          Sign out
        </Button>
      </Row>
      <Row name="All devices" desc="Signs you out everywhere, this device included.">
        <Button type="button" variant="secondary" size="md" className="h-9" onClick={() => signOut(true)}>
          Sign out everywhere
        </Button>
      </Row>
    </section>
  );
}

/* ── delete account ── */
function DeleteCard() {
  const { user, profile, signOut } = useAuth();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const word = profile?.username ?? "delete";
  const ok = typed.trim().toLowerCase() === word;

  const remove = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase()!.rpc("delete_my_account");
    if (error) {
      setBusy(false);
      return toast.error("Account not deleted", { description: say(error.message) });
    }
    localStorage.removeItem(`shield:v2:${user!.id}`);
    toast.success("Account deleted");
    await signOut();
  };

  return (
    <section className="card danger">
      <h2 className="card-title">Delete account</h2>
      <p className="set-desc">Deletes your account, your username and every logged day. This can't be undone. Download your logs first if you want to keep them.</p>
      <form className="set-form set-delete" onSubmit={remove}>
        <input
          className="input"
          aria-label={`Type ${word} to confirm`}
          placeholder={`Type ${word} to confirm`}
          autoCapitalize="none"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button type="submit" className="danger-btn" disabled={!ok || busy}>
          {busy ? "Deleting" : "Delete account"}
        </button>
      </form>
    </section>
  );
}
