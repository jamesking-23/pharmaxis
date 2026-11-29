"use client";
import { useEffect } from "react";

/** Registers the service worker that keeps the POS available offline. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production" && !localStorage.getItem("px.sw.dev")) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((e) => console.warn("Service worker registration failed", e));
  }, []);
  return null;
}
