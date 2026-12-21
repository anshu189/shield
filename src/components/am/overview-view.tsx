"use client";

import { useMemo, useState } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import {
  BarChart as BeBarChart,
  BarChartPlot,
  BarChartTooltip,
} from "@/components/charts/bar-chart";
import { ActivityHeatmap } from "@/components/arc/activity-heatmap/activity-heatmap";
import { DonutChart as ArcDonut } from "@/components/arc/donut-chart/donut-chart";
import { Choice, PageHead } from "@/components/am/ui";
import Link from "next/link";
import { filterDays, INSTRUMENT_NAME, INSTRUMENTS, overview, type Instrument, type PairFilter, type PairRow, type Review, type ReviewDay, type SideFilter } from "@/lib/am";
import { useShieldStore } from "@/lib/store";
import { useAuth } from "@/components/am/auth";

const SIDE_OPTS = [
  { value: "all", label: "All" },
  { value: "long", label: "Long" },
  { value: "short", label: "Short" },
];
const PAIR_OPTS = [{ value: "all", label: "All pairs" }, ...INSTRUMENTS.map((i) => ({ value: i, label: INSTRUMENT_NAME[i] }))];

/* Neutral data stays grey: colour in this app means direction. */
const PROFILE_INK = {
  asia: "#f3f4f6",
  london: "#8b8e97",
  ny: "#4a4c53",
  none: "#26282d",
} as const;

export default function OverviewView() {
  const { ready, today, logged } = useShieldStore();
  const { prefs } = useAuth();
  const [side, setSide] = useState<SideFilter>("all");
  const [pair, setPair] = useState<PairFilter>("all");
  const filtered = side !== "all" || pair !== "all";
  const stats = useMemo(
    () => (ready ? overview(filterDays(logged, side, pair)) : null),
    [logged, ready, side, pair],
  );
  /* heatmap: always the last 52 weeks of weekdays, empty days at zero (fills the full-width card) */
  const calendar = useMemo(() => {
    if (!stats || !today) return [];
    const counts = new Map(stats.calendar.map((d) => [d.date, d.count]));
    const out: { date: string; count: number }[] = [];
    const d = new Date(today + "T00:00:00Z");
    for (let i = 0; i < 364; i++) {
      const wd = d.getUTCDay();
      const key = d.toISOString().slice(0, 10);
      if (wd !== 0 && wd !== 6) out.push({ date: key, count: counts.get(key) ?? 0 });
      d.setUTCDate(d.getUTCDate() - 1);
    }
    const seen = new Set(out.map((o) => o.date));
    for (const x of stats.calendar) if (!seen.has(x.date)) out.push(x); // logs older than 52 weeks
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [stats, today]);

  if (!stats) return <div aria-busy="true" />;

  const tiles = [
    { label: "Days logged", value: stats.logged },
    { label: "All 7 ticked", value: stats.full },
    { label: "Long days", value: stats.long, tone: "bull" },
    { label: "Short days", value: stats.short, tone: "bear" },
  ];

  return (
    <>
      <PageHead title="Overview">
        {logged.length > 0 ? (
          <div className="filters">
            <Choice bare label="Direction" options={SIDE_OPTS} value={side} onChange={(x) => setSide(x as SideFilter)} />
            <Choice bare label="Traded pair" options={PAIR_OPTS} value={pair} onChange={(x) => setPair(x as PairFilter)} />
          </div>
        ) : (
          <p className="head-note">Built from the days you log.</p>
        )}
      </PageHead>

      <div className="grid">
        {tiles.map((s) => (
          <section key={s.label} className="card tile span-3">
            <h2 className="tile-label">{s.label}</h2>
            <p className="tile-value" data-tone={s.tone}>
              <AnimatedNumber value={s.value} />
            </p>
          </section>
        ))}

        {stats.logged > 0 && <ReadCheckCard r={stats.review} />}
        {stats.logged > 0 && (
          <div className="span-4 stack">
            <PairCard rows={stats.pairs} />
            <section className="card" aria-labelledby="h-prof">
              <h2 id="h-prof" className="card-title">
                Profiles that formed
              </h2>
              <ArcDonut
                label="Profiles that formed"
                unit="days"
                totalLabel="Days"
                data={stats.profiles.map((p) => ({
                  key: p.id,
                  label: p.label,
                  value: p.value,
                  color: PROFILE_INK[p.id],
                }))}
              />
            </section>
          </div>
        )}

        {stats.logged === 0 && filtered ? (
          <section className="card span-12 empty">
            <h2 className="card-title">No logs match these filters</h2>
            <p className="set-desc">Set the traded pair on Dashboard so days show up under a pair.</p>
            <button type="button" className="pill-btn empty-cta" onClick={() => { setSide("all"); setPair("all"); }}>
              Show all days
            </button>
          </section>
        ) : stats.logged === 0 ? (
          <section className="card span-12 empty">
            <h2 className="card-title">No logs yet</h2>
            <p className="set-desc">
              Charts fill in from the days you save. Work through the checklist
              on Dashboard and press Save log.
            </p>
            <Link href="/" className="pill-btn empty-cta">
              Go to Dashboard
            </Link>
          </section>
        ) : (
          <>
            <section className="card span-12" aria-labelledby="h-cal">
              <h2 id="h-cal" className="card-title">
                Checks ticked per day
              </h2>
              <ActivityHeatmap
                days={calendar}
                label="Checks ticked"
                period="Your logs"
                unit={{ one: "check", other: "checks" }}
                thresholds={[2, 4, 6]}
                weekStartsOn={prefs.weekStart}
              />
            </section>


            <section className="card span-12" aria-labelledby="h-miss">
              <h2 id="h-miss" className="card-title">
                Which step was missing
              </h2>
              <BeBarChart
                label="Days each step was missing"
                series={[
                  {
                    id: "missed",
                    name: "Days missed",
                    color: "#c9cbd1",
                    values: stats.missed.map((m) => m.value),
                  },
                ]}
                categories={stats.missed.map((m) => m.label)}
                orientation="horizontal"
              >
                <BarChartPlot />
                <BarChartTooltip />
              </BeBarChart>
            </section>
          </>
        )}
      </div>
    </>
  );
}

const INK = { right: "#f3f4f6", wrong: "#f2c46d", range: "#4a4c53", long: "#93abff", short: "#ff939e" } as const;

/* Read vs Real: totals as donuts, then every reviewed day so the wrong ones stand out */
const DAY_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const dayLabel = (iso: string) => DAY_FMT.format(new Date(iso + "T00:00:00Z"));
const DIR_WORD = { bull: "Bullish", bear: "Bearish", range: "Ranged" } as const;
const PROF_WORD = { asia: "Asia", london: "London", ny: "NY", none: "No profile" } as const;
const STRIP_DAYS = 20;

function tip(x: ReviewDay) {
  const dir = x.dir === "none" ? "No read set" : `Read ${DIR_WORD[x.read!]}, real ${DIR_WORD[x.actual!]}`;
  const prof = x.prof === "none" ? "Profile not compared" : `Expected ${PROF_WORD[x.profile!]}, formed ${PROF_WORD[x.actualProfile!]}`;
  return { dir, prof };
}

function ReadCheckCard({ r }: { r: Review }) {
  const strip = r.days.slice(-STRIP_DAYS);
  const wrong = [...r.days].reverse().filter((x) => x.dir === "wrong" || x.prof === "wrong");
  return (
    <section className="card span-8" aria-labelledby="h-check">
      <h2 id="h-check" className="card-title">Read vs Real</h2>
      <div className="check-grid">
        <div className="check-col">
          <h3 className="check-title">Direction</h3>
          <p className="check-sub">Prev day close against how the day moved</p>
          <ArcDonut
            label="Direction read"
            unit="days"
            totalLabel="Reviewed"
            size={170}
            data={[
              { key: "right", label: "Right", value: r.match, color: INK.right },
              { key: "wrong", label: "Wrong", value: r.miss, color: INK.wrong },
              { key: "range", label: "Ranged day", value: r.range, color: INK.range },
            ]}
          />
        </div>
        <div className="check-col">
          <h3 className="check-title">Profile</h3>
          <p className="check-sub">Profile you expected against the one that formed</p>
          <ArcDonut
            label="Profile read"
            unit="days"
            totalLabel="Reviewed"
            size={170}
            data={[
              { key: "right", label: "Right", value: r.profileRight, color: INK.right },
              { key: "wrong", label: "Wrong", value: r.profileCompared - r.profileRight, color: INK.wrong },
            ]}
          />
        </div>
      </div>

      {strip.length > 0 && (
        <div className="days-chart">
          <h3 className="check-title">Day by day</h3>
          <p className="check-sub">
            {r.days.length > STRIP_DAYS ? `Last ${STRIP_DAYS} reviewed days.` : "Every reviewed day."} Hover a day for the read, click it to open the log.
          </p>
          <div className="dstrip" style={{ "--n": strip.length } as React.CSSProperties}>
            <span className="dstrip-row">Direction</span>
            <span className="dstrip-row">Profile</span>
            {strip.map((x, i) => {
              const t = tip(x);
              return (
                <Link
                  key={x.date}
                  href={`/?date=${x.date}`}
                  className="dstrip-day"
                  style={{ gridColumn: i + 2 } as React.CSSProperties}
                  aria-label={`${dayLabel(x.date)}. ${t.dir}. ${t.prof}.`}
                >
                  <span className="dstrip-cell" data-k={x.dir} />
                  <span className="dstrip-cell" data-k={x.prof} />
                  <span className="dstrip-date">{x.date.slice(8).replace(/^0/, "")}</span>
                  <span className="dstrip-tip" role="presentation">
                    <b>{dayLabel(x.date)}</b>
                    <span>{t.dir}</span>
                    <span>{t.prof}</span>
                  </span>
                </Link>
              );
            })}
          </div>
          <ul className="dstrip-legend" aria-hidden>
            <li data-k="right">Right</li>
            <li data-k="wrong">Wrong</li>
            <li data-k="range">Ranged day</li>
            <li data-k="none">Not set</li>
          </ul>
        </div>
      )}

      {wrong.length > 0 && (
        <div className="wrong">
          <h3 className="check-title">Wrong reads</h3>
          <ul className="wrong-list">
            {wrong.map((x) => {
              const t = tip(x);
              return (
                <li key={x.date}>
                  <Link href={`/?date=${x.date}`} className="wrong-row">
                    <span className="wrong-date">{dayLabel(x.date)}</span>
                    <span className="wrong-what">
                      {x.dir === "wrong" && <span>{t.dir}</span>}
                      {x.prof === "wrong" && <span>{t.prof}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/* Long and short days per traded pair, one pair at a time */
function PairCard({ rows }: { rows: PairRow[] }) {
  const [pick, setPick] = useState<Instrument | null>(null);
  const first = rows.find((x) => x.id !== "none")?.id as Instrument | undefined;
  const shown: Instrument = pick ?? first ?? "nq";
  const row = rows.find((x) => x.id === shown);
  const line = (side: string, right: number, of: number) => (of ? `${side} reads right: ${right} of ${of}` : null);
  return (
    <section className="card" aria-labelledby="h-pairs">
      <h2 id="h-pairs" className="card-title">Long and short by pair</h2>
      <Choice bare label="Pair" options={PAIR_OPTS.slice(1)} value={shown} onChange={(x) => setPick(x as Instrument)} />
      <div className="pair-donut">
        <ArcDonut
          label={`${INSTRUMENT_NAME[shown]} long and short days`}
          unit="days"
          totalLabel={INSTRUMENT_NAME[shown]}
          size={200}
          data={[
            { key: "long", label: "Long", value: row?.long ?? 0, color: INK.long },
            { key: "short", label: "Short", value: row?.short ?? 0, color: INK.short },
          ]}
        />
      </div>
      {row && (row.longCompared > 0 || row.shortCompared > 0) && (
        <ul className="pair-notes">
          {[line("Long", row.longRight, row.longCompared), line("Short", row.shortRight, row.shortCompared)]
            .filter(Boolean)
            .map((t) => (
              <li key={t}>{t}</li>
            ))}
        </ul>
      )}
    </section>
  );
}
