import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Anonymous Supabase client — NO user session, NO cookies.
 * Used by the PUBLIC certificate verification page (`/verify/...`), which must work
 * for visitors who are not logged in. It can only reach data exposed to the `anon`
 * role: in practice, the `verify_certificate` RPC (the sole anonymous gate). RLS
 * blocks every table for anon, so this client cannot read certificates directly.
 */
export function createPublicClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
