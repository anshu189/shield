"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ChartColumn, ListChecks, LogOut, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { Toaster } from "@/components/motion/animated-toast-stack";
import { Brand, useAuth } from "@/components/am/auth";
import { ShieldProvider } from "@/lib/store";

const NAV = [
  { href: "/", label: "Dashboard", icon: ListChecks },
  { href: "/overview", label: "Overview", icon: ChartColumn },
  { href: "/settings", label: "Settings", icon: Settings },
];

const KEY = "shield:sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { user, prefs, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(KEY) === "collapsed");
  }, []);

  /* after unpinning, the cursor is still on the panel: keep it shut until the cursor leaves */
  const [hold, setHold] = useState(false);

  const flip = (e: MouseEvent<HTMLButtonElement>) => {
    const collapsing = !collapsed;
    localStorage.setItem(KEY, collapsing ? "collapsed" : "open");
    setCollapsed(collapsing);
    if (collapsing) {
      setHold(true);
      e.currentTarget.blur();
    }
  };

  return (
    <div className="app" data-collapsed={collapsed || undefined}>
      <aside className="sidebar" aria-label="Main" data-hold={hold || undefined} onMouseLeave={() => setHold(false)}>
        <div className="side-top">
          <Link href="/" className="brand-link" aria-label="Shield, Dashboard">
            <Brand />
          </Link>
          <button type="button" className="side-toggle" onClick={flip} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
          </button>
        </div>

        <nav className="side-nav">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} className="side-link" aria-current={active ? "page" : undefined} title={collapsed ? label : undefined}>
                <span className="side-icon"><Icon size={16} strokeWidth={1.75} /></span>
                <span className="side-label">{label}</span>
              </Link>
            );
          })}
        </nav>

        {user && (
          <div className="side-foot">
            <button type="button" className="side-link side-out" onClick={() => signOut()} title={collapsed ? "Sign out" : undefined}>
              <span className="side-icon"><LogOut size={16} strokeWidth={1.75} /></span>
              <span className="side-label">Sign out</span>
            </button>
          </div>
        )}
      </aside>

      {/* keyed by user so signing in as someone else starts from a clean store */}
      <ShieldProvider key={user?.id ?? "local"} userId={user?.id ?? null} pair={prefs.pair}>
        <div className="main">{children}</div>
      </ShieldProvider>
      <Toaster position="top-center" />
    </div>
  );
}
