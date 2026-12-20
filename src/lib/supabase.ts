import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/* Hosted storage + login. Both values are public by design (the publishable key
   only allows what the row-level rules in supabase/schema.sql allow).
   Without them the app runs in local mode: this browser only, no login. */

/* accept the project URL with or without the /rest/v1 ending the dashboard shows */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const cloudOn = Boolean(url && key);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!cloudOn) return null;
  client ??= createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}
