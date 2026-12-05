"use server";

import { revalidatePath } from "next/cache";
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

/** Lets in someone who asked. Robin sends them the note, as for any invite. */
export async function letIn(email: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: req } = await admin.from("invite_requests").select("came_through, lang").eq("email", email).maybeSingle();
  const { error } = await admin
    .from("invites")
    .upsert({ email, invited_by: req?.came_through ?? null, lang: req?.lang ?? null, note: "asked to join" }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

/** Not now. The request stays, so asking again doesn't bring it back. */
export async function decline(email: string) {
  await requireAdmin();
  await createAdminClient().from("invite_requests").update({ declined_at: new Date().toISOString() }).eq("email", email);
  revalidatePath("/admin");
}
