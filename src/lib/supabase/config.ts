// Supabase project credentials.
//
// These are read at runtime from /config.json (generated from public/config.json
// by the deploy, or edited by hand locally). Keeping them out of the build means
// the same static bundle works against any project without a rebuild.
//
// The anon key is safe to ship: it is a public identifier, and Row Level
// Security is what actually protects the data. Never put the service_role key
// here — that one bypasses RLS.
export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

let cached: Promise<SupabaseConfig | null> | null = null;

async function loadConfig(): Promise<SupabaseConfig | null> {
  try {
    const response = await fetch("/config.json", { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<SupabaseConfig>;
    const url = typeof data.url === "string" ? data.url.trim() : "";
    const anonKey = typeof data.anonKey === "string" ? data.anonKey.trim() : "";
    if (!url || !anonKey) return null;
    return { url, anonKey };
  } catch {
    return null;
  }
}

export function getSupabaseConfig(): Promise<SupabaseConfig | null> {
  cached ??= loadConfig();
  return cached;
}
