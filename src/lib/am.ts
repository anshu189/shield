/* AM daily checklist: steps, day entries, verdict and overview stats.
   Mirrors `01 Strategy/AM Pre-Trade Checklist.md` in the vault. */

import type { ChartImage } from "./images";

export type Group = "ind" | "met";
export type Dir = "bull" | "bear";
export type Instrument = "nq" | "es" | "ym" | "gold"; // the pair traded (metals: Gold only, Silver is analysed, never traded)
export type Profile = "asia" | "london" | "ny";
export type Adr = "lt80" | "gt80";
export type Actual = Dir | "range"; // how the day really moved
export type ActualProfile = Profile | "none"; // which profile really formed

export interface DayEntry {
  date: string; // YYYY-MM-DD, New York trading day
  group: Group;
  ticks: boolean[]; // 7
  weekly: Dir | null;
  prev: Dir | null;
  profile: Profile | null;
  adr: Adr | null;
  notes: string;
  traded: Instrument | null; // the specific pair traded or planned
  tradedMem?: Partial<Record<Group, Instrument>>; // last pick per Pair group, restored when switching back
  /* after the session: what really happened */
  actual: Actual | null;
  actualProfile: ActualProfile | null;
  review: string;
  images: ChartImage[]; // chart screenshots for the day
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
  date, group, ticks: Array(7).fill(false), weekly: null, prev: null, profile: null, adr: null, notes: "", traded: null,
  actual: null, actualProfile: null, review: "", images: [],
});

export const INSTRUMENT_NAME: Record<Instrument, string> = { nq: "NQ", es: "ES", ym: "YM", gold: "Gold" };
export const INSTRUMENTS: Instrument[] = ["nq", "es", "ym", "gold"];
export const instrumentOpts = (g: Group): { value: Instrument; label: string }[] =>
  (g === "met" ? (["gold"] as Instrument[]) : (["nq", "es", "ym"] as Instrument[])).map((v) => ({ value: v, label: INSTRUMENT_NAME[v] }));

export const ACTUAL_OPTS: { value: Actual; label: string }[] = [
  { value: "bull", label: "Bullish" },
  { value: "bear", label: "Bearish" },
  { value: "range", label: "Ranged" },
];
export const ACTUAL_NAME: Record<Actual, string> = { bull: "Bullish", bear: "Bearish", range: "Ranged" };
export const ACTUAL_PROFILE_OPTS: { value: ActualProfile; label: string }[] = [
  { value: "asia", label: "Asia" },
  { value: "london", label: "London" },
  { value: "ny", label: "NY" },
  { value: "none", label: "None" },
];

/* read vs reality: the call's direction comes from the prev day close */
export type Match = "match" | "miss" | "range" | "noread";
export function readMatch(e: DayEntry): Match | null {
  if (!e.actual) return null;
  if (e.actual === "range") return "range";
  if (!e.prev) return "noread";
  return e.actual === e.prev ? "match" : "miss";
}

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
  const gold = e.traded ? ` ${INSTRUMENT_NAME[e.traded]}` : e.group === "met" ? " Gold" : "";
  if (missing.length === 0) {
    if (!e.prev) return { word: "Trade", tone: "ready", why: "All 7 checks ticked. Set the prev day direction.", missing, done, warnings };
    const long = e.prev === "bull";
    return { word: (long ? "Long" : "Short") + gold, tone: e.prev, why: "All 7 checks ticked. Take the trade.", missing, done, warnings };
  }
  const side = e.prev ? (e.prev === "bull" ? "Bias long. " : "Bias short. ") : "";
  return { word: "No trade", tone: "none", why: `${side}Waiting for ${missing.join(", ")}.`, missing, done, warnings };
}

/* ── overview stats ── */
export interface Overview {
  logged: number;
  full: number;
  long: number;
  short: number;
  calendar: { date: string; count: number }[];
  missed: { id: string; label: string; value: number }[];
  profiles: { id: ActualProfile; label: string; value: number }[]; // what really formed
  review: Review;
  pairs: PairRow[];
}

/* per traded pair, split by the read's side (prev day close) */
export interface PairRow {
  id: Instrument | "none";
  label: string;
  days: number;
  long: number;
  short: number;
  longRight: number; longCompared: number; // long reads that matched what happened
  shortRight: number; shortCompared: number;
}

/* Overview filters: side = the read's direction (prev day close) */
export type SideFilter = "all" | "long" | "short";
export type PairFilter = "all" | Instrument;
export function filterDays(entries: DayEntry[], side: SideFilter, pair: PairFilter) {
  return entries.filter(
    (e) => (side === "all" || e.prev === (side === "long" ? "bull" : "bear")) && (pair === "all" || e.traded === pair),
  );
}

/* read vs what happened, over reviewed days */
export interface Review {
  reviewed: number; // days with "Day moved" filled in
  match: number; // moved the way of the prev day close
  miss: number; // moved against it
  range: number; // ranged day
  noread: number; // reviewed, but no prev day close set
  dirPct: number | null; // match / (match + miss)
  profileRight: number; // read profile == profile that formed
  profileCompared: number; // days with both set
  profilePct: number | null;
  days: ReviewDay[]; // reviewed days, oldest first
}

/* one reviewed day: the read against what really happened */
export interface ReviewDay {
  date: string;
  dir: "right" | "wrong" | "range" | "none"; // none = no prev day close set
  prof: "right" | "wrong" | "none"; // none = a profile is missing on one side
  read: Dir | null;
  actual: Actual | null;
  profile: Profile | null;
  actualProfile: ActualProfile | null;
}

export function overview(entries: DayEntry[]): Overview {
  const full = entries.filter((e) => e.ticks.every(Boolean));
  const missed = STEPS.map((s, i) => ({ id: s.id, label: `${i + 1} ${s.short}`, value: entries.filter((e) => !e.ticks[i]).length }));
  const profiles = (["asia", "london", "ny", "none"] as ActualProfile[]).map((p) => ({
    id: p,
    label: p === "none" ? "No profile" : PROFILE_NAME[p],
    value: entries.filter((e) => e.actualProfile === p).length,
  }));
  const m = entries.map(readMatch);
  const count = (k: Match) => m.filter((x) => x === k).length;
  const [match, miss] = [count("match"), count("miss")];
  const both = entries.filter((e) => e.profile && e.actualProfile);
  const profileRight = both.filter((e) => e.profile === e.actualProfile).length;
  const review: Review = {
    reviewed: m.filter(Boolean).length,
    match,
    miss,
    range: count("range"),
    noread: count("noread"),
    dirPct: match + miss ? Math.round((match / (match + miss)) * 100) : null,
    profileRight,
    profileCompared: both.length,
    profilePct: both.length ? Math.round((profileRight / both.length) * 100) : null,
    days: entries
      .filter((e) => e.actual || e.actualProfile)
      .map((e) => {
        const rm = readMatch(e);
        return {
          date: e.date,
          dir: rm === "match" ? "right" : rm === "miss" ? "wrong" : rm === "range" ? "range" : "none",
          prof: e.profile && e.actualProfile ? (e.profile === e.actualProfile ? "right" : "wrong") : "none",
          read: e.prev,
          actual: e.actual,
          profile: e.profile,
          actualProfile: e.actualProfile,
        } satisfies ReviewDay;
      })
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
  return {
    logged: entries.length,
    full: full.length,
    long: full.filter((e) => e.prev === "bull").length,
    short: full.filter((e) => e.prev === "bear").length,
    calendar: entries.map((e) => ({ date: e.date, count: e.ticks.filter(Boolean).length })),
    missed,
    profiles,
    review,
    pairs: pairRows(entries),
  };
}

function pairRows(entries: DayEntry[]): PairRow[] {
  const ids: (Instrument | "none")[] = [...INSTRUMENTS, "none"];
  return ids
    .map((id) => {
      const days = entries.filter((e) => (e.traded ?? "none") === id);
      const side = (dir: Dir) => {
        const m = days.filter((e) => e.prev === dir).map(readMatch);
        const right = m.filter((x) => x === "match").length;
        return { n: days.filter((e) => e.prev === dir).length, right, compared: right + m.filter((x) => x === "miss").length };
      };
      const [l, s] = [side("bull"), side("bear")];
      return {
        id,
        label: id === "none" ? "Not set" : INSTRUMENT_NAME[id],
        days: days.length,
        long: l.n,
        short: s.n,
        longRight: l.right, longCompared: l.compared,
        shortRight: s.right, shortCompared: s.compared,
      };
    })
    .filter((r) => r.days > 0);
}
