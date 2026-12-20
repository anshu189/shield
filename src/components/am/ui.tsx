"use client";

import type { ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-head-side">{children}</div>}
    </header>
  );
}

export function Chip({ tone, children }: { tone?: "bull" | "bear" | "warn" | "unset"; children: ReactNode }) {
  return <span className="chip" data-tone={tone}>{children}</span>;
}

/* beUI segment tabs used as a single-choice picker */
export function Choice({ label, options, value, onChange, bare }: { label: string; options: { value: string; label: string }[]; value: string | null; onChange: (v: string) => void; bare?: boolean }) {
  return (
    <div className="choice" data-bare={bare || undefined}>
      {!bare && <span className="field-label">{label}</span>}
      <div className="choice-track">
        <Tabs variant="segment" value={value ?? ""} onValueChange={onChange} aria-label={label}>
          <TabsList>
            {options.map((o) => (
              <TabsTrigger key={o.value} value={o.value}>
                {o.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
    </div>
  );
}
