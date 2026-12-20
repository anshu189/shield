import type { ReactNode } from "react";
import { AuthGate } from "@/components/am/auth";
import { AppShell } from "@/components/am/sidebar";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <AppShell>{children}</AppShell>
    </AuthGate>
  );
}
