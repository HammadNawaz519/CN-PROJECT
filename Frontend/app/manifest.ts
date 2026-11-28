import { MetadataRoute } from "next";

// Single source of truth for the PWA web app manifest.
// Icon files referenced below all exist in /public. Colors come from the
// existing SHOPY design (page background #F4F4F2, ink #495464).
//
// The `?v=11` cache-buster on the icon URLs forces browsers, CDNs and the
// service worker to treat the icon as a NEW resource (fresh cache key), so
// the updated logo actually reaches visitors instead of a cached stale copy.
// Bump the number whenever the icon artwork changes again.
const V = "?v=11";
const ICON_192 = `/icon-192x192.png${V}`;
const ICON_512 = `/icon-512x512.png${V}`;
const ICON_512_MASKABLE = `/icon-512x512-maskable.png${V}`;
const APPLE_ICON = `/apple-touch-icon.png${V}`;
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SHOPY Atelier",
    short_name: "SHOPY",
    description: "SHOPY Atelier — Architectural Elegance & High-Fashion Ready-To-Wear",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F4F4F2",
    theme_color: "#F4F4F2",
    categories: ["shopping", "lifestyle", "fashion"],
    prefer_related_applications: false,
    icons: [
      {
        src: ICON_192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: ICON_512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: ICON_512_MASKABLE,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: APPLE_ICON,
        sizes: "180x180",
        type: "image/png",
      },
    ],
    shortcuts: [
      {
        name: "View Cart",
        url: "/cart",
        icons: [{ src: ICON_192, sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Account",
        url: "/account",
        icons: [{ src: ICON_192, sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
