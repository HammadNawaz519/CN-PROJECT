"use client";

import { useEffect, useRef } from "react";

export default function ServiceWorkerRegister() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const registerServiceWorker = async () => {
      try {
        // Check if we're in a development environment
        const isLocalhost = window.location.hostname === "localhost" ||
                           window.location.hostname === "127.0.0.1";

        // Skip service worker registration in development if needed
        if (process.env.NODE_ENV === "development" && isLocalhost) {
          console.log("[PWA] Skipping service worker registration in development");

          // Unregister any existing service workers
          const registrations = await navigator.serviceWorker.getRegistrations();
          for (const registration of registrations) {
            await registration.unregister();
          }
          return;
        }

        // Register the enhanced service worker
        const registration = await navigator.serviceWorker.register("/sw-enhanced.js", {
          scope: "/",
          updateViaCache: "all" as ServiceWorkerUpdateViaCache,
        });

        registrationRef.current = registration;

        // Handle updates
        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.onstatechange = () => {
            if (installingWorker.state === "installed") {
              if (navigator.serviceWorker.controller) {
                // New content is available
                window.dispatchEvent(
                  new CustomEvent("shopy:service-worker-update", {
                    detail: { registration },
                  })
                );
              } else {
                // Content is cached for offline use
              }
            }
          };
        };

        // Check for updates on page load
        if (registration.waiting) {
          // A waiting worker means an update is ready
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
        }

        // Periodically check for updates (every hour)
        setInterval(() => {
          registration.update().catch(err => {
          });
        }, 60 * 60 * 1000); // 1 hour

      } catch (error) {

        // Fall back to basic service worker if enhanced one fails
        try {
          await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        } catch (fallbackError) {
        }
      }
    };

    // Wait for window load or register immediately if already loaded
    if (document.readyState === "complete") {
      registerServiceWorker();
    } else {
      window.addEventListener("load", registerServiceWorker);
    }

    // Listen for messages from service worker
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "CACHE_UPDATED") {
        console.log("[PWA] Cache updated:", event.data.details);
      }
    };

    navigator.serviceWorker.addEventListener("message", handleMessage);

    // Cleanup
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleMessage);
      if (registrationRef.current) {
        registrationRef.current.update().catch(() => {});
      }
    };
  }, []);

  return null;
}
