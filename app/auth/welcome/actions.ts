"use server";

import { createClient } from "@/lib/supabase/server";

/** Turns the tokens from a link Robin's page sent into the session cookie. */
export async function adoptSession(access_token: string, refresh_token: string) {
  const { error } = await (await createClient()).auth.setSession({ access_token, refresh_token });
  return !error;
}
