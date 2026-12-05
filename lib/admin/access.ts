import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Who may open /admin: Robin. ADMIN_EMAILS (comma-separated) adds others.
const ADMINS = (process.env.ADMIN_EMAILS ?? "niborsilliw@gmail.com")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export async function isAdmin() {
  const { data } = await (await createClient()).auth.getClaims();
  return ADMINS.includes(String(data?.claims?.email ?? "").toLowerCase());
}

/** The page and every admin action call this first; anyone else gets a 404. */
export async function requireAdmin() {
  if (!(await isAdmin())) notFound();
}
