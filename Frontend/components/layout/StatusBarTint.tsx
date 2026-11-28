"use client";

import { usePathname } from "next/navigation";

/**
 * Native status-bar tint for the landing page.
 *
 * Inside the Capacitor shell the app is drawn edge-to-edge, so the strip
 * behind the phone's clock / battery / signal icons is the page's top
 * `env(safe-area-inset-top)` region. The navbar is a flat #F4F4F2, so the
 * strip matches it. It renders only on "/" and only has a height where a
 * safe-area inset exists (i.e. the native app), so it is inert in a normal
 * browser.
 */
export default function StatusBarTint() {
  const pathname = usePathname();
  const isHome = pathname === "/";

  if (!isHome) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[60] pointer-events-none"
      style={{
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: "#F4F4F2",
      }}
    />
  );
}
