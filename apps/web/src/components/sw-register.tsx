"use client";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Registers the service worker that keeps pages readable offline. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production" && !localStorage.getItem("px.sw.dev")) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((e) => console.warn("Service worker registration failed", e));
  }, []);
  return null;
}

/** Deletes the offline copies of pages (they belong to one user, pharmacy and branch). */
export function clearSavedPages() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear-pages" });
  } catch {
    // No service worker: nothing saved.
  }
}

/** Shown across the app while the browser is offline: the page is the last saved copy. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-warning-600/30 bg-warning-50 px-4 py-2 text-sm text-warning-700">
      <WifiOff className="size-4 shrink-0" />
      <span>Offline — showing the last saved copy of this page. Figures may be out of date and changes need a connection. The Point of Sale keeps selling and syncs later.</span>
    </div>
  );
}
