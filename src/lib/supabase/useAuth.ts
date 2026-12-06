"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabaseClient } from "./client";

export type AuthState = {
  ready: boolean;
  configured: boolean;
  user: User | null;
  supabase: SupabaseClient | null;
  signInWithGoogle: () => Promise<void>;
  sendEmailLink: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  error: string | null;
};

// Owns the Supabase session. Everything else in the planner reads `user` and
// the client from here, so there is one source of truth for auth.
export function useAuth(): AuthState {
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    (async () => {
      const client = await getSupabaseClient();
      if (!active) return;
      if (!client) {
        setReady(true);
        return;
      }

      setConfigured(true);
      setSupabase(client);

      const { data } = await client.auth.getSession();
      if (!active) return;
      setUser(data.session?.user ?? null);
      setReady(true);

      const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
      });

      return () => listener.subscription.unsubscribe();
    })();

    return () => {
      active = false;
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (signInError) setError(signInError.message);
  }, [supabase]);

  const sendEmailLink = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      if (!supabase) return { ok: false, message: "Sign-in is not configured." };
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
          shouldCreateUser: true,
        },
      });
      if (otpError) {
        // Surface Supabase's own wording (rate limits, invalid email, etc.).
        return { ok: false, message: otpError.message };
      }
      return { ok: true, message: "Check your email for the sign-in link." };
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  }, [supabase]);

  return {
    ready,
    configured,
    user,
    supabase,
    signInWithGoogle,
    sendEmailLink,
    signOut,
    error,
  };
}
