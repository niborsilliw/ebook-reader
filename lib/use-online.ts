"use client";

import { useSyncExternalStore } from "react";

// Whether the browser thinks it has a connection. It can say yes on a
// network that goes nowhere (plane Wi-Fi before paying), so a failed request
// is the other sign of being offline; see isNetworkError.
function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

/** A request that never reached the server (no connection), as browsers word it. */
export function isNetworkError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch|network ?error|load failed|networkerror|internet connection appears to be offline/i.test(message);
}
