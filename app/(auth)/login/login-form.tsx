"use client";

import { useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import { sayWhoToldYou, sendLink } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string }
  // Not invited: their address is with Robin; they can say who sent them.
  | { kind: "asked"; email: string; message: string; told?: boolean };

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const t = useStrings();
  const [state, setState] = useState<State>(linkError ? { kind: "error", message: t.badLink } : { kind: "idle" });

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!email) return;
    setState({ kind: "sending" });

    const result = await sendLink(email, next);
    if (!result.ok) {
      setState(result.asked ? { kind: "asked", email, message: result.message } : { kind: "error", message: result.message });
      return;
    }
    setState({ kind: "sent", email });
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t.signIn}</CardTitle>
        <CardDescription>{t.signInLead}</CardDescription>
      </CardHeader>
      <CardContent>
        {state.kind === "sent" ? (
          <p className="text-sm">{t.checkEmail(state.email)}</p>
        ) : state.kind === "asked" ? (
          <AskedForm email={state.email} message={state.message} />
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">{t.email}</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            {state.kind === "error" && <p className="text-sm text-destructive">{state.message}</p>}
            <Button type="submit" disabled={state.kind === "sending"}>
              {state.kind === "sending" ? t.sending : t.sendLink}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function AskedForm({ email, message }: { email: string; message: string }) {
  const t = useStrings();
  const [told, setTold] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const who = String(new FormData(e.currentTarget).get("who") ?? "").trim();
    if (!who) return;
    setTold(true);
    await sayWhoToldYou(email, who);
  }

  return (
    <div className="grid gap-4 text-sm">
      <p>{message}</p>
      {told ? (
        <p>{t.noted}</p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-2">
          <Label htmlFor="who">{t.whoToldYou}</Label>
          <Input id="who" name="who" autoComplete="off" maxLength={200} />
          <Button type="submit" variant="outline">
            {t.send}
          </Button>
        </form>
      )}
    </div>
  );
}
