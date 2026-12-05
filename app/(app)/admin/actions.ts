"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin/access";
import { parsePeople } from "@/lib/admin/people";

const LANGS = ["en", "es", "ca"];

/** Puts a pasted list on the invite list. Robin sends each the note himself. */
export async function invitePeople(form: FormData) {
  await requireAdmin();
  const people = parsePeople(String(form.get("people") ?? ""));
  if (!people.length) return;
  const cameThrough = String(form.get("came_through") ?? "").trim() || "Robin";
  const lang = LANGS.includes(String(form.get("lang"))) ? String(form.get("lang")) : null;
  const { error } = await createAdminClient()
    .from("invites")
    .upsert(
      people.map((p) => ({ ...p, invited_by: cameThrough, lang })),
      { onConflict: "email", ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

/**
 * Lets in someone who asked, and sends them a sign-in link straight away:
 * they were told one would come. The link is sent from the server, so it
 * carries the session in its fragment (see /auth/welcome), not a PKCE code.
 */
export async function letIn(email: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: req } = await admin.from("invite_requests").select("came_through, lang").eq("email", email).maybeSingle();
  const { error } = await admin
    .from("invites")
    .upsert({ email, invited_by: req?.came_through ?? null, lang: req?.lang ?? null, note: "asked to join" }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw new Error(error.message);

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const anon = createClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
  });
  const sent = await anon.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  if (sent.error) throw new Error(`${email} is let in, but the sign-in link failed: ${sent.error.message}`);
  revalidatePath("/admin");
}

/** Not now. The request stays, so asking again doesn't bring it back. */
export async function decline(email: string) {
  await requireAdmin();
  await createAdminClient().from("invite_requests").update({ declined_at: new Date().toISOString() }).eq("email", email);
  revalidatePath("/admin");
}
