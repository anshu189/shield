import type { Metadata, Viewport } from "next";
import { Cal_Sans, Figtree } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";

const display = Cal_Sans({ variable: "--font-cal", subsets: ["latin"], weight: "400" });
const body = Figtree({ variable: "--font-fig", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Shield - Plan, Capture, Analyze",
  description: "Daily AM checklist, notes and overview.",
  applicationName: "Shield",
  appleWebApp: { capable: true, title: "Shield", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#070708",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${display.variable} ${body.variable}`} data-theme="dark" data-accent="neutral">
      <body>{children}</body>
    </html>
  );
}
