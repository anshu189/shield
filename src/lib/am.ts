/* AM daily checklist: steps, day entries, verdict and overview stats.
   Mirrors `01 Strategy/AM Pre-Trade Checklist.md` in the vault. */

export type Group = "ind" | "met";
export type Dir = "bull" | "bear";
export type Profile = "asia" | "london" | "ny";
export type Adr = "lt80" | "gt80";

export interface DayEntry {
  date: string; // YYYY-MM-DD, New York trading day
  group: Group;
  ticks: boolean[]; // 7
  weekly: Dir | null;
  prev: Dir | null;
  profile: Profile | null;
  adr: Adr | null;
  notes: string;
}

export interface Step {
  id: string;
  title: string;
  short: string;
  tf?: string;
  notes: (string | { ind: string; met: string })[];
}

export const STEPS: Step[] = [
  { id: "s1", title: "Weekly bias", short: "Weekly", tf: "Weekly", notes: ["Context only. Never cancels a valid setup.", "HTF FVG / iFVG / BPR in the way?"] },
  { id: "s2", title: "Prev day close type", short: "Prev day", notes: ["Manipulation → trade away from the RS.", "Breakout → trade through the RS.", "No closure → wait for an RS reaction + profile."] },
  { id: "s3", title: "Mark daily relevant / failure swings", short: "Swings", tf: "Daily", notes: ["Never trade away from a failure swing.", "True FS = on every pair.", "All pairs deep through 0.5 (prev day) = day over."] },
  { id: "s4", title: "Confirm intraday profile", short: "Profile", tf: "30m / 1H", notes: ["London confirmed by a 1h / 30m CISD.", "No profile = no trade."] },
  { id: "s5", title: "SMT / sweep at or by the swing point", short: "SMT", tf: "High / low", notes: ["Short the weaker, long the stronger.", { ind: "No difference → MNQ.", met: "Gold only." }] },
  { id: "s6", title: "ADR left", short: "ADR", notes: ["Full ADR used overnight → no trade."] },
  { id: "s7", title: "CISD — entry", short: "CISD", tf: "15m / 5m", notes: ["Close through the first opposing candle's open.", "15m CISD after 08:00.", "5m CISD after 09:30 (preferred, small stop).", "NY Reversal: next CISD, not the confirming one."] },
];

export const KEEP_IN_MIND = [
  "Wicky or unclear day → skip.",
  "Driver (08:30, 09:30, 10:00) against the bias → don't fight it.",
  "Two-sided day → wait for one side to fail (often 09:30).",
  "No entries into open space.",
  "Stop untouched until 1.5R.",
];

export const DIR_OPTS: { value: Dir; label: string }[] = [
  { value: "bull", label: "Bullish" },
  { value: "bear", label: "Bearish" },
];
export const PROFILE_OPTS: { value: Profile; label: string }[] = [
  { value: "asia", label: "Asia (18)" },
  { value: "london", label: "London (01)" },
  { value: "ny", label: "NY (18 & 01)" },
];
export const PROFILE_NAME: Record<Profile, string> = { asia: "Asia Reversal", london: "London Reversal", ny: "NY Reversal" };
export const adrOpts = (g: Group): { value: Adr; label: string }[] => [
  { value: "lt80", label: g === "met" ? "< 80 % (≥ 20 pts)" : "< 80 % (≥ 100 pts)" },
  { value: "gt80", label: "> 80 %" },
];

export const stepNote = (n: Step["notes"][number], g: Group) => (typeof n === "string" ? n : n[g]);

/* ── trading day: New York date, rolls to the next day at 18:00 NY, skips weekends ── */
export function tradingDay(now = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day));
  if (+parts.hour >= 18) d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso + "T00:00:00Z"));

export const emptyDay = (date: string, group: Group = "ind"): DayEntry => ({
  date, group, ticks: Array(7).fill(false), weekly: null, prev: null, profile: null, adr: null, notes: "",
});

/* ── today's call ── */
export interface Verdict {
  word: string;
  tone: "none" | "bull" | "bear" | "ready";
  why: string;
  missing: number[]; // 1-based step numbers
  done: number;
  warnings: string[];
}

export function verdict(e: DayEntry): Verdict {
  const missing = e.ticks.map((t, i) => (t ? 0 : i + 1)).filter(Boolean);
  const done = 7 - missing.length;
  const warnings: string[] = [];
  if (e.weekly && e.prev && e.weekly !== e.prev) warnings.push("Weekly is against the prev day close. Context only.");
  if (e.adr === "gt80") warnings.push("ADR over 80 %. Little room left.");
  const gold = e.group === "met" ? " Gold" : "";
  if (missing.length === 0) {
    if (!e.prev) return { word: "Trade", tone: "ready", why: "All 7 checks ticked. Set the prev day direction.", missing, done, warnings };
    const long = e.prev === "bull";
    return { word: (long ? "Long" : "Short") + gold, tone: e.prev, why: "All 7 checks ticked. Take the trade.", missing, done, warnings };
  }
  const side = e.prev ? (e.prev === "bull" ? "Bias long. " : "Bias short. ") : "";
  return { word: "No trade", tone: "none", why: `${side}Waiting for ${missing.join(", ")}.`, missing, done, warnings };
}

/* ── sample history (deterministic), so the overview has something to show ── */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleHistory(before: string, days = 255): DayEntry[] {
  const r = rng(20261220);
  const odds = [0.97, 0.94, 0.9, 0.72, 0.66, 0.84, 0.58];
  const out: DayEntry[] = [];
  const d = new Date(before + "T00:00:00Z");
  while (out.length < days) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const date = d.toISOString().slice(0, 10);
    if (r() < 0.08) { out.push({ ...emptyDay(date), notes: "__skip" }); continue; }
    let streak = true;
    const ticks = odds.map((p) => {
      const ok = r() < (streak ? p : p * 0.5);
      if (!ok) streak = false;
      return ok;
    });
    const prev: Dir = r() < 0.52 ? "bull" : "bear";
    const pr = r();
    out.push({
      date, group: r() < 0.82 ? "ind" : "met", ticks,
      weekly: r() < 0.7 ? prev : prev === "bull" ? "bear" : "bull",
      prev,
      profile: ticks[3] ? (pr < 0.38 ? "asia" : pr < 0.7 ? "london" : "ny") : null,
      adr: r() < 0.8 ? "lt80" : "gt80",
      notes: "",
    });
  }
  return out.filter((e) => e.notes !== "__skip").reverse();
}

/* ── overview stats ── */
export interface Overview {
  logged: number;
  full: number;
  long: number;
  short: number;
  calendar: { date: string; count: number }[];
  trend: { date: string; label: string; checks: number }[];
  missed: { id: string; label: string; value: number }[];
  profiles: { id: Profile; label: string; value: number }[];
}

export function overview(entries: DayEntry[]): Overview {
  const full = entries.filter((e) => e.ticks.every(Boolean));
  const missed = STEPS.map((s, i) => ({ id: s.id, label: `${i + 1} ${s.short}`, value: entries.filter((e) => !e.ticks[i]).length }));
  const profiles = (["asia", "london", "ny"] as Profile[]).map((p) => ({ id: p, label: PROFILE_NAME[p], value: entries.filter((e) => e.profile === p).length }));
  const short = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
  return {
    logged: entries.length,
    full: full.length,
    long: full.filter((e) => e.prev === "bull").length,
    short: full.filter((e) => e.prev === "bear").length,
    calendar: entries.map((e) => ({ date: e.date, count: e.ticks.filter(Boolean).length })),
    trend: entries.slice(-30).map((e) => ({ date: e.date, label: short.format(new Date(e.date + "T00:00:00Z")), checks: e.ticks.filter(Boolean).length })),
    missed,
    profiles,
  };
}
