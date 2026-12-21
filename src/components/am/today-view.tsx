"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/motion/button/base";
import { toast } from "@/components/motion/animated-toast-stack";
import { Chip, Choice, PageHead } from "@/components/am/ui";
import { DayPicker } from "@/components/am/day-picker";
import { ChartsCard } from "@/components/am/charts-card";
import {
  DIR_OPTS, INSTRUMENT_NAME, instrumentOpts, KEEP_IN_MIND, PROFILE_NAME, PROFILE_OPTS, STEPS,
  ACTUAL_NAME, ACTUAL_OPTS, ACTUAL_PROFILE_OPTS, adrOpts, formatDay, readMatch, stepNote, verdict,
  type Actual, type ActualProfile, type Adr, type Dir, type Group, type Instrument, type Profile,
} from "@/lib/am";
import { useShieldStore } from "@/lib/store";

const dirName = (d: Dir) => (d === "bull" ? "Bullish" : "Bearish");
const savedAt = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default function TodayView() {
  const { ready, today, dayOf, patch, toggle, log, clear, remove, logged } = useShieldStore();
  const [date, setDate] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null); // date whose delete is waiting for a yes
  /* what each day looked like when opened or last saved; a difference shows the floating Save / Update */
  const base = useRef<Record<string, string>>({});
  const [, redraw] = useState(0);
  /* /?date=YYYY-MM-DD opens that day (links from Overview) */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("date");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) {
      setDate(q);
      window.history.replaceState(null, "", "/"); // a reload goes back to today
    }
  }, []);
  if (!ready) return <div aria-busy="true" />;

  const d = date ?? today;
  const t = dayOf(d);
  const v = verdict(t);
  const isToday = d === today;
  const m = readMatch(t);
  const sig = JSON.stringify({ ...t, loggedAt: undefined });
  if (base.current[d] === undefined) base.current[d] = sig;
  const dirty = sig !== base.current[d];

  const dates = logged.map((e) => e.date);
  const prev = [...dates].reverse().find((x) => x < d) ?? null;
  const next = dates.find((x) => x > d && x <= today) ?? (d < today ? today : null);

  const save = () =>
    log(d).then(
      (how) => {
        base.current[d] = sig;
        redraw((n) => n + 1);
        toast.success(how === "saved" ? "Log saved" : "Log updated", { description: formatDay(d) });
      },
      () => toast.error("Log not saved", { description: "Check your connection and press Save again." }),
    );

  const del = () => {
    setAsking(null);
    remove(d).then(
      () => toast.success("Log deleted", { description: formatDay(d) }),
      () => toast.error("Log not deleted", { description: "Check your connection and try again." }),
    );
  };

  return (
    <>
      <PageHead title="Dashboard">
        <div className="day-nav">
          <button type="button" className="icon-btn" aria-label="Previous log" onClick={() => prev && setDate(prev)} disabled={!prev}>
            <ChevronLeft size={16} />
          </button>
          <p className="day-nav-date" aria-live="polite">{formatDay(d)}</p>
          <button type="button" className="icon-btn" aria-label="Next log" onClick={() => next && setDate(next)} disabled={!next}>
            <ChevronRight size={16} />
          </button>
          <DayPicker value={d} today={today} logged={new Set(dates)} onPick={setDate} />
          {!isToday && (
            <button type="button" className="pill-btn" onClick={() => setDate(today)}>Back to today</button>
          )}
        </div>
      </PageHead>

      <div className="grid">
        <section className="card call span-8" data-tone={v.tone} aria-labelledby="h-call">
          <div className="call-top">
            <div>
              <h2 id="h-call" className="card-title">{isToday ? "Today's call" : "Call"}</h2>
              <p className="verdict" aria-live="polite">{v.word}</p>
              <p className="read-sub" data-none={t.profile ? undefined : ""}>
                {t.profile ? `${PROFILE_NAME[t.profile]} expected` : "No profile set"}
              </p>
            </div>
            <div className="actual" data-tone={t.actual ?? undefined}>
              <span className="actual-label">What happened</span>
              {t.actual ? (
                <span className="actual-word">{ACTUAL_NAME[t.actual]}</span>
              ) : (
                <span className="actual-none">Not reviewed yet</span>
              )}
              {t.actualProfile && (
                <span className="actual-sub">{t.actualProfile === "none" ? "No profile formed" : `${PROFILE_NAME[t.actualProfile]} formed`}</span>
              )}
              {m === "match" && (
                <span className="match" data-m="match"><CircleCheck size={14} aria-hidden /> Matched your read</span>
              )}
              {m === "miss" && (
                <span className="match" data-m="miss"><CircleX size={14} aria-hidden /> Against your read</span>
              )}
              {m === "noread" && <span className="match" data-m="none">No prev day close set</span>}
            </div>
          </div>
          <div className="strip" aria-label={`${v.done} of 7 checks ticked`}>
            {STEPS.map((s, i) => (
              <button key={s.id} type="button" className="seg" data-on={t.ticks[i] || undefined} onClick={() => toggle(d, i)} aria-pressed={t.ticks[i]} title={`${i + 1}. ${s.title}`}>
                <span className="seg-bar" />
                <span className="seg-label">{i + 1} {s.short}</span>
              </button>
            ))}
          </div>
          <p className="why">{v.why}</p>
          {v.warnings.map((w) => (
            <p key={w} className="warn">{w}</p>
          ))}
        </section>

        <section className="card span-4" aria-labelledby="h-sum">
          <h2 id="h-sum" className="card-title">Selected</h2>
          <table className="summary">
            <tbody>
              <tr><th scope="row">Pair</th><td><Chip>{t.group === "met" ? "Gold, Silver" : "NQ, ES, YM"}</Chip></td></tr>
              <tr><th scope="row">Traded pair</th><td>{t.traded ? <Chip>{INSTRUMENT_NAME[t.traded]}</Chip> : <Chip tone="unset">Not set</Chip>}</td></tr>
              <tr><th scope="row">Weekly bias</th><td>{t.weekly ? <Chip tone={t.weekly}>{dirName(t.weekly)}</Chip> : <Chip tone="unset">Not set</Chip>}</td></tr>
              <tr><th scope="row">Prev day close</th><td>{t.prev ? <Chip tone={t.prev}>{dirName(t.prev)}</Chip> : <Chip tone="unset">Not set</Chip>}</td></tr>
              <tr><th scope="row">Profile</th><td>{t.profile ? <Chip>{PROFILE_NAME[t.profile]}</Chip> : <Chip tone="unset">Not set</Chip>}</td></tr>
              <tr><th scope="row">ADR</th><td>{t.adr ? <Chip tone={t.adr === "gt80" ? "warn" : undefined}>{t.adr === "gt80" ? "Over 80 %" : "Under 80 %"}</Chip> : <Chip tone="unset">Not set</Chip>}</td></tr>
              <tr><th scope="row">Checks</th><td><Chip tone={v.done === 7 ? undefined : "unset"}>{v.done} / 7</Chip></td></tr>
            </tbody>
          </table>
          <Button variant="primary" size="md" className="w-full h-9" onClick={save}>
            {t.loggedAt ? "Update log" : "Save log"}
          </Button>
          <p className="hint">{t.loggedAt ? `Saved at ${savedAt(t.loggedAt)}. Counts in Overview.` : "Not saved yet."}</p>
          {t.loggedAt &&
            (asking === d ? (
              <div className="del-ask" role="group" aria-label="Delete this log">
                <span>Delete this log? It can't be undone.</span>
                <span className="del-ask-btns">
                  <button type="button" className="text-btn" onClick={() => setAsking(null)}>
                    Cancel
                  </button>
                  <button type="button" className="del-yes" onClick={del}>
                    Delete
                  </button>
                </span>
              </div>
            ) : (
              <button type="button" className="text-btn del-log" onClick={() => setAsking(d)}>
                <Trash2 size={13} aria-hidden /> Delete log
              </button>
            ))}
        </section>

        <section className="card span-7" aria-labelledby="h-check">
          <div className="card-head">
            <h2 id="h-check" className="card-title">Checklist</h2>
            <button type="button" className="text-btn" onClick={() => clear(d)}>Clear day</button>
          </div>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.id} className="step" data-on={t.ticks[i] || undefined} onClick={() => toggle(d, i)}>
                {/* the checkbox toggles itself; stop the row from toggling it back */}
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox label={`${i + 1}. ${s.title}`} description={s.tf} checked={t.ticks[i]} onCheckedChange={() => toggle(d, i)} />
                </div>
                <ul className="step-notes">
                  {s.notes.map((n, k) => (
                    <li key={k}>{stepNote(n, t.group)}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <div className="span-5 stack">
          <section className="card" aria-labelledby="h-read">
            <div className="card-head">
              <h2 id="h-read" className="card-title">{isToday ? "Today's read" : "Read"}</h2>
              <button
                type="button"
                className="text-btn"
                onClick={() => patch(d, { weekly: null, prev: null, profile: null, adr: null, notes: "", traded: null })}
              >
                Clear
              </button>
            </div>
            <Choice
              label="Pair"
              options={[{ value: "ind", label: "NQ, ES, YM" }, { value: "met", label: "Gold, Silver" }]}
              value={t.group}
              onChange={(x) => {
                const g = x as Group;
                if (g === t.group) return;
                const mem = { ...t.tradedMem, ...(t.traded ? { [t.group]: t.traded } : {}) };
                patch(d, { group: g, traded: mem[g] ?? null, tradedMem: mem });
              }}
            />
            <Choice label="Traded pair" options={instrumentOpts(t.group)} value={t.traded} onChange={(x) => patch(d, { traded: x as Instrument })} />
            <Choice label="Weekly bias" options={DIR_OPTS} value={t.weekly} onChange={(x) => patch(d, { weekly: x as Dir })} />
            <Choice label="Prev day close" options={DIR_OPTS} value={t.prev} onChange={(x) => patch(d, { prev: x as Dir })} />
            <Choice label="Profile" options={PROFILE_OPTS} value={t.profile} onChange={(x) => patch(d, { profile: x as Profile })} />
            <Choice label="ADR used" options={adrOpts(t.group)} value={t.adr} onChange={(x) => patch(d, { adr: x as Adr })} />
            <label className="notes">
              <span className="field-label">Setup notes</span>
              <textarea placeholder="Levels, pair, what to watch" value={t.notes} onChange={(e) => patch(d, { notes: e.target.value })} rows={5} />
            </label>
          </section>

          <section className="card" aria-labelledby="h-review">
            <div className="card-head">
              <h2 id="h-review" className="card-title">What happened</h2>
              <button type="button" className="text-btn" onClick={() => patch(d, { actual: null, actualProfile: null, review: "" })}>
                Clear
              </button>
            </div>
            <p className="card-lead">Fill in after the session, against your read.</p>
            <Choice label="Day moved" options={ACTUAL_OPTS} value={t.actual} onChange={(x) => patch(d, { actual: x as Actual })} />
            <Choice
              label="Profile that formed"
              options={ACTUAL_PROFILE_OPTS}
              value={t.actualProfile}
              onChange={(x) => patch(d, { actualProfile: x as ActualProfile })}
            />
            <label className="notes">
              <span className="field-label">Review notes</span>
              <textarea
                placeholder="What really happened, what you missed"
                value={t.review}
                onChange={(e) => patch(d, { review: e.target.value })}
                rows={4}
              />
            </label>
          </section>

          <section className="card" aria-labelledby="h-keep">
            <h2 id="h-keep" className="card-title">Keep in mind</h2>
            <ul className="keep">
              {KEEP_IN_MIND.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </section>
        </div>

        <ChartsCard date={d} />
      </div>
      {dirty && (
        <div className="float-save">
          <div className="float-save-inner" role="status">
            <span>Unsaved changes</span>
            <Button variant="primary" size="md" onClick={save}>
              {t.loggedAt ? "Update log" : "Save log"}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
