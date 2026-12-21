import type { MetadataRoute } from "next";

/* Installable from the browser (Chrome, Edge, Brave: install icon in the address bar;
   Safari: File > Add to Dock; iPhone: Share > Add to Home Screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Shield - Plan, Capture, Analyze",
    short_name: "Shield",
    description: "Daily pre-trade checklist: plan the day, log the read, review the pattern.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#070708",
    theme_color: "#070708",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
