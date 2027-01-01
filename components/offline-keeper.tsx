"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { UNSAVED_NOTES_PREFIX } from "@/lib/notes/page";

// Installs public/sw.js, which keeps the library, opened books and the app on
// this device so reading works offline. It also asks the worker to keep each
// page the reader visits (links arrive as React data, which the worker can't
// keep), and to forget everything on the sign-in page: whoever is there has
// signed out, and the next reader on this device shouldn't find the books.
export function OfflineKeeper() {
  const pathname = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((err) => console.warn("offline reading unavailable", err));
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.ready.then((reg) => {
      const sw = reg.active;
      if (!sw) return;
      if (pathname === "/login") sw.postMessage({ type: "forget-all" });
      else if (pathname === "/library" || pathname.startsWith("/read/")) {
        if (navigator.onLine) sw.postMessage({ type: "keep-page", url: pathname });
      }
    });
    if (pathname === "/login") {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("nancy:pos:") || key.startsWith(UNSAVED_NOTES_PREFIX)) localStorage.removeItem(key);
      }
    }
  }, [pathname]);

  // "Explore further" (31 Dec 2026 to 1 Jan 2027) kept passages on the device
  // under these keys; it is gone, so they go too. Safe to delete from March 2027.
  useEffect(() => {
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith("nancy:explore")) localStorage.removeItem(key);
    } catch {
      // storage blocked: nothing was kept
    }
  }, []);

  return null;
}
