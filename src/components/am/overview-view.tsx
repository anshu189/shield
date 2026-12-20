"use client";

import { useMemo } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { BarChart as BeBarChart, BarChartPlot, BarChartTooltip } from "@/components/charts/bar-chart";
import { ActivityHeatmap } from "@/components/arc/activity-heatmap/activity-heatmap";
import { BarChart as ArcBarChart } from "@/components/arc/bar-chart/bar-chart";
import { DonutChart as ArcDonut } from "@/components/arc/donut-chart/donut-chart";
import { PageHead } from "@/components/am/ui";
import { overview, sampleHistory } from "@/lib/am";
import { useShieldStore } from "@/lib/store";
import { useAuth } from "@/components/am/auth";

/* Neutral data stays grey: colour in this app means direction. */
const PROFILE_INK = { asia: "#f3f4f6", london: "#8b8e97", ny: "#4a4c53" } as const;

export default function OverviewView() {
  const { ready, today, logged } = useShieldStore();
  const { prefs } = useAuth();
  const history = useMemo(() => (today && prefs.sample ? sampleHistory(today) : []), [today, prefs.sample]);
  const stats = useMemo(() => {
    if (!ready) return null;
    const own = new Set(logged.map((e) => e.date));
    const merged = [...history.filter((e) => !own.has(e.date)), ...logged].sort((a, b) => a.date.localeCompare(b.date));
    return overview(merged);
  }, [history, logged, ready]);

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
        <p className="head-note">{prefs.sample ? "Sample history plus the days you log." : "Only the days you log."}</p>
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

        <section className="card span-8" aria-labelledby="h-cal">
          <h2 id="h-cal" className="card-title">Checks ticked per day</h2>
          <ActivityHeatmap
            days={stats.calendar}
            label="Checks ticked"
            period={prefs.sample ? "Sample history" : "Your logs"}
            unit={{ one: "check", other: "checks" }}
            thresholds={[2, 4, 6]}
            weekStartsOn={prefs.weekStart}
          />
        </section>

        <section className="card span-4" aria-labelledby="h-prof">
          <h2 id="h-prof" className="card-title">Profiles</h2>
          <ArcDonut
            label="Profiles"
            unit="days"
            totalLabel="Days"
            data={stats.profiles.map((p) => ({ key: p.id, label: p.label, value: p.value, color: PROFILE_INK[p.id] }))}
          />
        </section>

        <section className="card span-6" aria-labelledby="h-trend">
          <h2 id="h-trend" className="card-title">Last 30 logged days</h2>
          <ArcBarChart
            label="Checks per day"
            period="Last 30 logged days"
            data={stats.trend.map((x) => ({ key: x.date, label: x.label, value: x.checks }))}
            unit="checks"
            showAverage
            averageLabel="Average"
            height={200}
          />
        </section>

        <section className="card span-6" aria-labelledby="h-miss">
          <h2 id="h-miss" className="card-title">Which step was missing</h2>
          <BeBarChart
            label="Days each step was missing"
            series={[{ id: "missed", name: "Days missed", color: "#c9cbd1", values: stats.missed.map((m) => m.value) }]}
            categories={stats.missed.map((m) => m.label)}
            orientation="horizontal"
          >
            <BarChartPlot />
            <BarChartTooltip />
          </BeBarChart>
        </section>
      </div>
    </>
  );
}
