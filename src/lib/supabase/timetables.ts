"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Session } from "@/components/timetable/model";

export type TimetableRecord = {
  sessions: Session[];
  shareToken: string | null;
  updatedAt: string | null;
};

export type SharedTimetable = {
  sessions: Session[];
  ownerName: string | null;
  updatedAt: string | null;
};

function randomToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Loads the signed-in user's timetable. There is at most one row per user
// (primary key on user_id), so `maybeSingle` never throws on a new account.
export async function loadMyTimetable(
  supabase: SupabaseClient,
  userId: string,
): Promise<TimetableRecord | null> {
  const { data, error } = await supabase
    .from("timetables")
    .select("sessions, share_token, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    sessions: Array.isArray(data.sessions) ? (data.sessions as Session[]) : [],
    shareToken: (data.share_token as string | null) ?? null,
    updatedAt: (data.updated_at as string | null) ?? null,
  };
}

// Upserts the row for the current user. RLS checks `auth.uid() = user_id`, so a
// client cannot write another user's row even by guessing their id.
export async function saveMyTimetable(
  supabase: SupabaseClient,
  userId: string,
  sessions: Session[],
): Promise<string | null> {
  const { data, error } = await supabase
    .from("timetables")
    .upsert(
      {
        user_id: userId,
        sessions,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select("updated_at")
    .single();

  if (error) throw error;
  return (data?.updated_at as string | null) ?? null;
}

// Enables sharing. A token is generated once and reused, so the public link
// stays stable until the user turns sharing off.
export async function enableShare(
  supabase: SupabaseClient,
  userId: string,
  existingToken: string | null,
): Promise<string> {
  const token = existingToken ?? randomToken();
  const { error } = await supabase
    .from("timetables")
    .upsert(
      {
        user_id: userId,
        share_token: token,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

  if (error) throw error;
  return token;
}

export async function disableShare(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  const { error } = await supabase
    .from("timetables")
    .update({ share_token: null })
    .eq("user_id", userId);

  if (error) throw error;
}

// Reads a shared timetable through a SECURITY DEFINER function. The function
// looks the row up by token and returns only the sessions and a display name,
// so a visitor with a link cannot enumerate rows or read anyone's user_id.
export async function loadSharedTimetable(
  supabase: SupabaseClient,
  token: string,
): Promise<SharedTimetable | null> {
  const { data, error } = await supabase.rpc("get_shared_timetable", {
    p_token: token,
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    sessions: Array.isArray(row.sessions) ? (row.sessions as Session[]) : [],
    ownerName: (row.owner_name as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}
