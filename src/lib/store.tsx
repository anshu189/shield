"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/motion/animated-toast-stack";
import { emptyDay, tradingDay, type DayEntry, type Group } from "./am";
import { supabase } from "./supabase";
import { deleteCharts, type ChartImage } from "./images";

/* One store for the whole app, shared by Today and Overview.
   Signed in: Supabase table `days` is the source, this browser keeps a cache.
   Local mode (no Supabase keys): this browser only.
   Every day is kept by its date; it counts as logged once `loggedAt` is set. */

export type StoredDay = DayEntry & { loggedAt?: string };

interface Saved {
  days: Record<string, StoredDay>;
  group: Group; // last used, for new days
}

const LOCAL_KEY = "shield:v2";
const OLD_KEY = "am-daily:v1";
const cacheKey = (uid: string | null) => (uid ? `${LOCAL_KEY}:${uid}` : LOCAL_KEY);
const EMPTY: Saved = { days: {}, group: "ind" };

function readCache(key: string): Saved {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const s = { ...EMPTY, ...(JSON.parse(raw) as Partial<Saved>) };
      const days: Saved["days"] = {};
      for (const [k, d] of Object.entries(s.days)) days[k] = { ...emptyDay(k, d.group), ...d };
      return { ...s, days };
    }
    if (key !== LOCAL_KEY) return EMPTY;
    /* carry over the first build's data: { today, logged[] } */
    const old = localStorage.getItem(OLD_KEY);
    if (!old) return EMPTY;
    const o = JSON.parse(old) as { today?: DayEntry; logged?: DayEntry[] };
    const days: Saved["days"] = {};
    for (const e of o.logged ?? []) days[e.date] = { ...e, loggedAt: new Date().toISOString() };
    if (o.today && !days[o.today.date]) days[o.today.date] = o.today;
    return { days, group: o.today?.group ?? "ind" };
  } catch {
    return EMPTY;
  }
}

/* ── rows in Supabase ── */
type Row = { date: string; data: Omit<DayEntry, "date">; logged_at: string | null };

function toRow(uid: string, d: StoredDay) {
  const { date, loggedAt, ...data } = d;
  return { user_id: uid, date, data, logged_at: loggedAt ?? null, updated_at: new Date().toISOString() };
}

function fromRow(r: Row): StoredDay {
  return { ...emptyDay(r.date, r.data.group ?? "ind"), ...r.data, date: r.date, loggedAt: r.logged_at ?? undefined };
}

const hasContent = (d: StoredDay) =>
  Boolean(d.loggedAt || d.notes || d.weekly || d.prev || d.profile || d.adr || d.traded || d.ticks.some(Boolean) || d.actual || d.actualProfile || d.review || d.images?.length);

/* ── store ── */
function useStore(userId: string | null, pair: Group) {
  /* a new day starts on the pair chosen in Settings */
  const pairRef = useRef(pair);
  useEffect(() => {
    pairRef.current = pair;
  }, [pair]);
  const [state, setState] = useState<Saved | null>(null);
  const [today, setToday] = useState("");
  const ref = useRef<Saved | null>(null);
  const dirty = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((next: Saved) => {
    ref.current = next;
    setState(next);
  }, []);

  /* load: cache first in local mode, Supabase when signed in */
  useEffect(() => {
    let live = true;
    setToday(tradingDay());
    const sb = supabase();
    if (!sb || !userId) {
      commit(readCache(LOCAL_KEY));
      return;
    }
    const cache = readCache(cacheKey(userId));
    (async () => {
      const { data, error } = await sb.from("days").select("date, data, logged_at").order("date");
      if (!live) return;
      if (error) {
        commit(cache);
        toast.error("Offline", { description: "Showing the copy saved on this device." });
        return;
      }
      const days: Saved["days"] = {};
      for (const r of data as Row[]) days[r.date] = fromRow(r);
      /* first sign-in: move days kept in this browser up to the account */
      if (!data.length) {
        const local = Object.values(readCache(LOCAL_KEY).days).filter(hasContent);
        if (local.length) {
          const { error: upErr } = await sb.from("days").upsert(local.map((d) => toRow(userId, d)), { onConflict: "user_id,date" });
          if (!upErr) for (const d of local) days[d.date] = d;
        }
      }
      if (live) commit({ days, group: cache.group });
    })();
    return () => {
      live = false;
    };
  }, [userId, commit]);

  /* keep a copy on this device */
  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(cacheKey(userId), JSON.stringify(state));
    } catch {
      /* local mode keeps images inline: the browser's ~5 MB limit can fill up */
      if (!userId) toast.error("Browser storage is full", { description: "Remove some chart images, or connect Supabase." });
    }
  }, [state, userId]);

  const flush = useCallback(async (): Promise<boolean> => {
    const sb = supabase();
    if (!sb || !userId) return true;
    const dates = [...dirty.current];
    if (!dates.length) return true;
    dirty.current.clear();
    const rows = dates.flatMap((d) => (ref.current?.days[d] ? [toRow(userId, ref.current.days[d])] : []));
    const { error } = await sb.from("days").upsert(rows, { onConflict: "user_id,date" });
    if (error) {
      dates.forEach((d) => dirty.current.add(d));
      return false;
    }
    return true;
  }, [userId]);

  /* changes sync shortly after the last edit (notes are typed letter by letter) */
  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (!(await flush())) toast.error("Not synced", { description: "Check your connection. Changes stay on this device." });
    }, 800);
  }, [flush]);

  useEffect(() => {
    const away = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      void flush();
    };
  }, [flush]);

  const change = useCallback(
    (date: string, fn: (cur: StoredDay, s: Saved) => StoredDay, group?: Group) => {
      const s = ref.current;
      if (!s) return;
      const cur = s.days[date] ?? emptyDay(date, pairRef.current);
      commit({ ...s, group: group ?? s.group, days: { ...s.days, [date]: fn(cur, s) } });
      dirty.current.add(date);
      schedule();
    },
    [commit, schedule],
  );

  const dayOf = useCallback((date: string): StoredDay => state?.days[date] ?? emptyDay(date, pair), [state, pair]);

  const patch = useCallback((date: string, p: Partial<DayEntry>) => change(date, (cur) => ({ ...cur, ...p }), p.group), [change]);

  const toggle = useCallback((date: string, i: number) => change(date, (cur) => ({ ...cur, ticks: cur.ticks.map((t, k) => (k === i ? !t : t)) })), [change]);

  const clear = useCallback(
    (date: string) =>
      change(date, (cur, s) => ({
        ...emptyDay(date, cur.group ?? s.group),
        loggedAt: cur.loggedAt,
        actual: cur.actual,
        actualProfile: cur.actualProfile,
        review: cur.review,
        images: cur.images,
      })),
    [change],
  );

  /* "Save log": sync now; rejects when the save did not reach Supabase */
  const log = useCallback(
    async (date: string): Promise<"saved" | "updated"> => {
      const first = !ref.current?.days[date]?.loggedAt;
      change(date, (cur) => ({ ...cur, loggedAt: new Date().toISOString() }));
      if (timer.current) clearTimeout(timer.current);
      if (!(await flush())) throw new Error("not synced");
      return first ? "saved" : "updated";
    },
    [change, flush],
  );

  const logged = useMemo(
    () => (state ? Object.values(state.days).filter((d) => d.loggedAt).sort((a, b) => a.date.localeCompare(b.date)) : []),
    [state],
  );

  /* "Delete log": remove the day here and in Supabase; rejects (and restores it) when the delete fails */
  const remove = useCallback(
    async (date: string) => {
      const s = ref.current;
      if (!s?.days[date]) return;
      const { [date]: gone, ...rest } = s.days;
      commit({ ...s, days: rest });
      dirty.current.delete(date);
      const sb = supabase();
      if (!sb || !userId) return;
      const { error } = await sb.from("days").delete().eq("user_id", userId).eq("date", date);
      if (error) {
        const now = ref.current;
        if (now) commit({ ...now, days: { ...now.days, [date]: gone } });
        throw new Error("not deleted");
      }
      void deleteCharts(gone.images ?? []); // the day's chart files go with it
    },
    [commit, userId],
  );

  /* chart images: functional updates, so parallel uploads don't overwrite each other */
  const addImage = useCallback((date: string, img: ChartImage) => change(date, (cur) => ({ ...cur, images: [...(cur.images ?? []), img] })), [change]);
  const removeImage = useCallback(
    (date: string, id: string) => {
      const img = ref.current?.days[date]?.images?.find((i) => i.id === id);
      change(date, (cur) => ({ ...cur, images: (cur.images ?? []).filter((i) => i.id !== id) }));
      if (img) void deleteCharts([img]);
    },
    [change],
  );

  /* every stored day, for the data export in Settings */
  const all = useMemo(() => (state ? Object.values(state.days).sort((a, b) => a.date.localeCompare(b.date)) : []), [state]);

  return { ready: !!state && !!today, today, dayOf, patch, toggle, log, clear, remove, addImage, removeImage, userId, logged, all };
}

type Store = ReturnType<typeof useStore>;
const StoreCtx = createContext<Store | null>(null);

export function ShieldProvider({ userId, pair = "ind", children }: { userId: string | null; pair?: Group; children: ReactNode }) {
  const store = useStore(userId, pair);
  return <StoreCtx.Provider value={store}>{children}</StoreCtx.Provider>;
}

export function useShieldStore(): Store {
  const s = useContext(StoreCtx);
  if (!s) throw new Error("useShieldStore needs <ShieldProvider>");
  return s;
}
