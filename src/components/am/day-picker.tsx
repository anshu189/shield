"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

/* Month calendar in a popover: weekends and future days are off,
   logged days carry a dot, the trading day today has a ring. */

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(s + "T00:00:00Z");
const MONTH = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

export function DayPicker({ value, today, logged, onPick }: { value: string; today: string; logged: Set<string>; onPick: (d: string) => void }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => value.slice(0, 7));
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setMonth(value.slice(0, 7));
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, value]);

  const first = utc(month + "-01");
  const lead = (first.getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysIn) / 7) * 7 }, (_, i) => {
    const n = i - lead + 1;
    if (n < 1 || n > daysIn) return null;
    return iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), n)));
  });
  const shift = (k: number) => setMonth(iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + k, 1))).slice(0, 7));
  const nextOff = month >= today.slice(0, 7);

  return (
    <div className="picker" ref={root}>
      <button type="button" className="icon-btn" aria-label="Pick a date" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <CalendarDays size={16} />
      </button>
      {open && (
        <div className="picker-pop" role="dialog" aria-label="Pick a date">
          <div className="picker-head">
            <button type="button" className="icon-btn sm" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
            <span>{MONTH.format(first)}</span>
            <button type="button" className="icon-btn sm" aria-label="Next month" onClick={() => shift(1)} disabled={nextOff}><ChevronRight size={16} /></button>
          </div>
          <div className="picker-grid">
            {WEEK.map((w, i) => (
              <span key={i} className="picker-dow">{w}</span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={i} />;
              const dow = utc(d).getUTCDay();
              const off = dow === 0 || dow === 6 || d > today;
              return (
                <button
                  key={d}
                  type="button"
                  className="picker-day"
                  disabled={off}
                  aria-current={d === value ? "date" : undefined}
                  data-today={d === today || undefined}
                  data-logged={logged.has(d) || undefined}
                  aria-label={`${d}${logged.has(d) ? ", logged" : ""}`}
                  onClick={() => {
                    onPick(d);
                    setOpen(false);
                  }}
                >
                  {Number(d.slice(8))}
                </button>
              );
            })}
          </div>
          <p className="picker-foot">Dot = logged day</p>
        </div>
      )}
    </div>
  );
}
