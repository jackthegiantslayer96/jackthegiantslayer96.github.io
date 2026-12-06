"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

let clientPromise: Promise<SupabaseClient | null> | null = null;

// A single browser client for the whole session. Returns null when the project
// is not configured yet, so the app can fall back to local-only behaviour
// instead of crashing on a missing key.
export function getSupabaseClient(): Promise<SupabaseClient | null> {
  clientPromise ??= (async () => {
    const config = await getSupabaseConfig();
    if (!config) return null;
    return createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  })();
  return clientPromise;
}
