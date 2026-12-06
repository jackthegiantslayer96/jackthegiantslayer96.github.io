"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import {
  DAYS,
  DAY_LABELS,
  ROW_HEIGHT,
  SLOT_COUNT,
  colorBase,
  findConflicts,
  normalizeSession,
  slotLabel,
  slotRange,
  type Session,
} from "@/components/timetable/model";
import { getSupabaseClient } from "@/lib/supabase/client";
import { loadSharedTimetable } from "@/lib/supabase/timetables";

const DAY_WIDTH = 100 / DAYS.length;

type State =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "unconfigured" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      sessions: Session[];
      ownerName: string | null;
      updatedAt: string | null;
    };

export default function SharedTimetableView() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let active = true;

    (async () => {
      if (!token) {
        setState({ status: "not-found" });
        return;
      }
      const client = await getSupabaseClient();
      if (!active) return;
      if (!client) {
        setState({ status: "unconfigured" });
        return;
      }

      try {
        const shared = await loadSharedTimetable(client, token);
        if (!active) return;
        if (!shared) {
          setState({ status: "not-found" });
          return;
        }
        setState({
          status: "ready",
          sessions: shared.sessions.map(normalizeSession),
          ownerName: shared.ownerName,
          updatedAt: shared.updatedAt,
        });
      } catch (error) {
        if (active) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "Could not load this timetable.",
          });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  const placed = useMemo(
    () => (state.status === "ready" ? state.sessions.filter((s) => s.day !== null && s.start !== null) : []),
    [state],
  );
  const conflicts = useMemo(
    () => (state.status === "ready" ? findConflicts(state.sessions) : new Set<string>()),
    [state],
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5 print:hidden">
        <Link
          href="/timetable/"
          className="text-sm font-medium tracking-tight text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          &larr; Timetable planner
        </Link>
        <ThemeToggle />
      </header>

      {state.status === "loading" && (
        <p className="py-16 text-center text-sm text-muted">Loading timetable…</p>
      )}

      {state.status === "unconfigured" && (
        <p className="py-16 text-center text-sm text-muted">
          Shared timetables are not configured on this site.
        </p>
      )}

      {state.status === "not-found" && (
        <div className="py-16 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Link not found</h1>
          <p className="mt-2 text-sm text-muted">
            This share link is invalid or has been turned off by its owner.
          </p>
        </div>
      )}

      {state.status === "error" && (
        <div className="py-16 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Couldn&apos;t load this timetable</h1>
          <p className="mt-2 text-sm text-muted">{state.message}</p>
        </div>
      )}

      {state.status === "ready" && (
        <>
          <div className="print:hidden">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {state.ownerName ? `${state.ownerName}'s timetable` : "Shared timetable"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              View only
              {state.updatedAt
                ? ` · updated ${new Date(state.updatedAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : ""}
            </p>
          </div>

          <div className="timetable-print mt-6 overflow-x-auto rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-2 sm:p-3">
            <div className="min-w-[680px]">
              <div className="flex">
                <div className="w-14 shrink-0" />
                <div className="grid flex-1 grid-cols-5">
                  {DAYS.map((day, index) => (
                    <div key={day} className="pb-2 text-center text-xs font-medium uppercase tracking-wider text-muted">
                      <span className="sm:hidden">{DAY_LABELS[index]}</span>
                      <span className="hidden sm:inline">{day}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex">
                <div className="w-14 shrink-0">
                  <div className="relative" style={{ height: SLOT_COUNT * ROW_HEIGHT }}>
                    {Array.from({ length: SLOT_COUNT + 1 }).map((_, index) => (
                      <div
                        key={index}
                        className="absolute right-2 -translate-y-1/2 font-mono text-[10px] tabular-nums text-muted"
                        style={{ top: index * ROW_HEIGHT }}
                      >
                        {slotLabel(index)}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="relative flex-1" style={{ height: SLOT_COUNT * ROW_HEIGHT }}>
                  {Array.from({ length: SLOT_COUNT }).map((_, index) => (
                    <div
                      key={index}
                      className="absolute inset-x-0 border-t border-foreground/10"
                      style={{ top: index * ROW_HEIGHT, height: ROW_HEIGHT }}
                    />
                  ))}
                  <div className="absolute inset-x-0 bottom-0 border-t border-foreground/10" />
                  {[1, 2, 3, 4].map((index) => (
                    <div
                      key={index}
                      className="absolute inset-y-0 border-l border-foreground/10"
                      style={{ left: `${index * DAY_WIDTH}%` }}
                    />
                  ))}

                  {placed.map((session) => {
                    const base = colorBase(session.color);
                    const conflict = conflicts.has(session.id);
                    return (
                      <div
                        key={session.id}
                        className={`absolute overflow-hidden rounded-lg border p-1.5 shadow-sm ${conflict ? "ring-2 ring-red-500/70" : ""}`}
                        style={{
                          left: `calc(${(session.day as number) * DAY_WIDTH}% + 3px)`,
                          width: `calc(${DAY_WIDTH}% - 6px)`,
                          top: (session.start as number) * ROW_HEIGHT + 3,
                          height: session.duration * ROW_HEIGHT - 6,
                          background: `color-mix(in oklab, ${base} 13%, var(--background))`,
                          borderColor: conflict
                            ? "rgb(239 68 68 / 0.7)"
                            : `color-mix(in oklab, ${base} 42%, transparent)`,
                        }}
                      >
                        <span
                          className="block truncate text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: base }}
                        >
                          {session.code || "CLASS"}
                        </span>
                        <p className="mt-0.5 line-clamp-2 text-xs font-medium leading-tight">
                          {session.title}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-muted">
                          {session.room ? `${session.room} · ` : ""}
                          {slotRange(session.start as number, session.duration)}
                        </p>
                        {session.duration >= 2 && session.lecturer && (
                          <p className="truncate text-[10px] text-muted">{session.lecturer}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-muted print:hidden">
            This is a read-only view. Only the person who shared it can make changes.
          </p>
        </>
      )}
    </div>
  );
}
