"use client";

import { useEffect } from "react";
import { useStrings } from "@/lib/i18n/client";
import { adoptSession } from "./actions";

// Landing for the sign-in link Nancy sends when Robin lets someone in from
// /admin. That link is sent from the server, so it can't use the browser's
// PKCE cookie; the session arrives in the URL fragment instead.
export default function WelcomePage() {
  const t = useStrings();
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const access = p.get("access_token");
    const refresh = p.get("refresh_token");
    history.replaceState(null, "", window.location.pathname); // tokens out of the address bar
    if (!access || !refresh) return void window.location.replace("/login?error=link");
    void adoptSession(access, refresh).then((ok) => window.location.replace(ok ? "/library" : "/login?error=link"));
  }, []);
  return <main className="flex min-h-dvh items-center justify-center p-4 text-sm text-muted-foreground">{t.signingIn}</main>;
}
