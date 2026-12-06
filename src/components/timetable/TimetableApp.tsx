"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import ThemeToggle from "@/components/ThemeToggle";
import AccountPanel from "./AccountPanel";
import SessionEditor from "./SessionEditor";
import SharePanel from "./SharePanel";
import { useAuth } from "@/lib/supabase/useAuth";
import {
  disableShare,
  enableShare,
  loadMyTimetable,
  saveMyTimetable,
} from "@/lib/supabase/timetables";
import {
  DAYS,
  DAY_LABELS,
  MAX_DURATION,
  ROW_HEIGHT,
  SEED,
  SLOT_COUNT,
  autoArrange,
  clashReasons,
  colorBase,
  findConflicts,
  makeId,
  nextColor,
  normalizeSession,
  slotLabel,
  slotRange,
  wouldClash,
  type Session,
} from "./model";

const STORAGE_KEY = "timetable:planner:v1";
const DAY_WIDTH = 100 / DAYS.length;

type Target = { day: number; start: number; duration: number };

type DragState = {
  id: string;
  mode: "move" | "resize";
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  grabX: number;
  grabY: number;
  ghostW: number;
  ghostH: number;
  active: boolean;
  target: Target | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pieceStyle(color: Session["color"]): CSSProperties {
  const base = colorBase(color);
  return {
    background: `color-mix(in oklab, ${base} 13%, var(--background))`,
    borderColor: `color-mix(in oklab, ${base} 42%, transparent)`,
  };
}

function Button({
  children,
  onClick,
  disabled,
  variant = "ghost",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "ghost" | "danger";
  title?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";
  const variants = {
    primary: "bg-accent text-background hover:opacity-90",
    ghost: "border border-foreground/15 hover:bg-foreground/5",
    danger: "border border-foreground/15 text-red-600 hover:bg-red-600/10 dark:text-red-400",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${base} ${variants[variant]}`}
    >
      {children}
    </button>
  );
}

export default function TimetableApp() {
  const [sessions, setSessions] = useState<Session[]>(SEED);
  const [past, setPast] = useState<Session[][]>([]);
  const [future, setFuture] = useState<Session[][]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const auth = useAuth();
  const [cloudLoadedFor, setCloudLoadedFor] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { sessions?: unknown };
        if (Array.isArray(parsed.sessions)) {
          // One-time hydration from localStorage after mount. Rendering the seed
          // on the server and adopting saved data here keeps hydration in sync.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSessions(parsed.sessions.map(normalizeSession));
        }
      }
    } catch {
      // Corrupt storage should not stop the planner from loading.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, sessions }));
    } catch {
      // A full or blocked storage quota just disables autosave.
    }
  }, [sessions, hydrated]);

  // Pull the signed-in user's timetable once per account, preferring the cloud
  // copy over whatever was in localStorage. A brand-new account has no row yet,
  // so the local arrangement is kept and will be written on the next edit.
  useEffect(() => {
    const userId = auth.user?.id;
    const client = auth.supabase;
    if (!userId || !client || cloudLoadedFor === userId) return;

    let active = true;
    (async () => {
      try {
        const record = await loadMyTimetable(client, userId);
        if (!active) return;
        if (record && record.sessions.length > 0) {
          setSessions(record.sessions.map(normalizeSession));
          setPast([]);
          setFuture([]);
        }
        setShareToken(record?.shareToken ?? null);
        setCloudLoadedFor(userId);
      } catch {
        if (active) setSyncState("error");
      }
    })();

    return () => {
      active = false;
    };
  }, [auth.user?.id, auth.supabase, cloudLoadedFor]);

  // Debounced cloud save. Waits out a burst of drags before writing, and does
  // nothing until the account's cloud copy has been loaded (so a load never
  // overwrites the server with the local seed). The "saving" state is derived
  // from a pending flag set here and cleared once the write resolves.
  useEffect(() => {
    const userId = auth.user?.id;
    const client = auth.supabase;
    if (!userId || !client || cloudLoadedFor !== userId) return;

    const timer = setTimeout(() => {
      saveMyTimetable(client, userId, sessions)
        .then(() => setSyncState("saved"))
        .catch(() => setSyncState("error"));
    }, 900);

    return () => clearTimeout(timer);
  }, [sessions, auth.user?.id, auth.supabase, cloudLoadedFor]);

  const toggleShare = async () => {
    const userId = auth.user?.id;
    const client = auth.supabase;
    if (!userId || !client) return;

    setShareBusy(true);
    try {
      if (shareToken) {
        await disableShare(client, userId);
        setShareToken(null);
      } else {
        const token = await enableShare(client, userId, null);
        setShareToken(token);
      }
    } catch {
      setSyncState("error");
    } finally {
      setShareBusy(false);
    }
  };

  const commit = (next: Session[]) => {
    if (JSON.stringify(next) === JSON.stringify(sessions)) return;
    setPast((stack) => [...stack.slice(-59), sessions]);
    setFuture([]);
    setSessions(next);
    setSyncState("saving");
  };

  const undo = () => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setFuture((stack) => [sessions, ...stack]);
    setPast((stack) => stack.slice(0, -1));
    setSessions(previous);
    setSyncState("saving");
  };

  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((stack) => [...stack, sessions]);
    setFuture((stack) => stack.slice(1));
    setSessions(next);
    setSyncState("saving");
  };

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setDrag(null);
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (typing) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const conflicts = useMemo(() => findConflicts(sessions), [sessions]);

  const conflictPairs = useMemo(() => {
    const placed = sessions.filter((s) => s.day !== null && s.start !== null);
    const pairs: { a: Session; b: Session; reasons: string[] }[] = [];
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const reasons = clashReasons(placed[i], placed[j]);
        if (reasons.length > 0) pairs.push({ a: placed[i], b: placed[j], reasons });
      }
    }
    return pairs;
  }, [sessions]);

  const placed = sessions.filter((s) => s.day !== null && s.start !== null);
  const unplaced = sessions.filter((s) => s.day === null || s.start === null);

  const emptySlots = useMemo(() => {
    let count = 0;
    for (let day = 0; day < DAYS.length; day += 1) count += SLOT_COUNT;
    const used = placed.reduce((sum, s) => sum + s.duration, 0);
    return Math.max(0, count - used);
  }, [placed]);

  const update = (id: string, fn: (session: Session) => Session) => {
    commit(sessions.map((s) => (s.id === id ? fn(s) : s)));
  };

  const beginDrag = (event: ReactPointerEvent<HTMLElement>, session: Session) => {
    if (event.button !== 0) return;
    const grid = gridRef.current?.getBoundingClientRect();
    if (!grid) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ghostW = grid.width / DAYS.length - 6;
    const ghostH = session.duration * ROW_HEIGHT - 6;

    setDrag({
      id: session.id,
      mode: "move",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      grabX: Math.min(Math.max(event.clientX - rect.left, 0), ghostW - 12),
      grabY: Math.min(Math.max(event.clientY - rect.top, 0), ghostH - 12),
      ghostW,
      ghostH,
      active: false,
      target: null,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const beginResize = (event: ReactPointerEvent<HTMLElement>, session: Session) => {
    if (event.button !== 0 || session.day === null || session.start === null) return;
    event.stopPropagation();
    const grid = gridRef.current?.getBoundingClientRect();
    if (!grid) return;

    setDrag({
      id: session.id,
      mode: "resize",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      grabX: 0,
      grabY: 0,
      ghostW: 0,
      ghostH: 0,
      active: true,
      target: { day: session.day, start: session.start, duration: session.duration },
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag;
    if (!current || event.pointerId !== current.pointerId) return;
    const grid = gridRef.current?.getBoundingClientRect();
    if (!grid) return;

    const session = sessions.find((s) => s.id === current.id);
    if (!session) return;

    if (current.mode === "resize") {
      if (session.start === null) return;
      const raw = (event.clientY - grid.top) / ROW_HEIGHT - session.start;
      const maxDuration = Math.min(MAX_DURATION, SLOT_COUNT - session.start);
      const duration = clamp(Math.round(raw), 1, maxDuration);
      setDrag({
        ...current,
        x: event.clientX,
        y: event.clientY,
        active: true,
        target: { day: session.day as number, start: session.start, duration },
      });
      return;
    }

    const moved =
      Math.abs(event.clientX - current.startX) > 4 ||
      Math.abs(event.clientY - current.startY) > 4;
    const inside =
      event.clientX >= grid.left &&
      event.clientX <= grid.right &&
      event.clientY >= grid.top &&
      event.clientY <= grid.bottom;

    let target: Target | null = null;
    if (inside) {
      const ghostLeft = event.clientX - current.grabX;
      const ghostTop = event.clientY - current.grabY;
      const day = clamp(
        Math.floor((ghostLeft + current.ghostW / 2 - grid.left) / (grid.width / DAYS.length)),
        0,
        DAYS.length - 1,
      );
      const start = clamp(
        Math.round((ghostTop - grid.top) / ROW_HEIGHT),
        0,
        SLOT_COUNT - session.duration,
      );
      target = { day, start, duration: session.duration };
    }

    setDrag({
      ...current,
      x: event.clientX,
      y: event.clientY,
      active: current.active || moved,
      target,
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag;
    if (!current || event.pointerId !== current.pointerId) return;
    setDrag(null);

    if (current.mode === "resize") {
      if (current.target) {
        const duration = current.target.duration;
        update(current.id, (s) => ({ ...s, duration }));
      }
      return;
    }

    if (!current.active) {
      setEditingId(current.id);
      return;
    }

    if (current.target) {
      const { day, start } = current.target;
      update(current.id, (s) => ({ ...s, day, start }));
    } else if (current.target === null) {
      update(current.id, (s) =>
        s.day === null && s.start === null ? s : { ...s, day: null, start: null },
      );
    }
  };

  const cancelDrag = () => setDrag(null);

  const onPieceKeyDown = (event: KeyboardEvent<HTMLElement>, session: Session) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setEditingId(session.id);
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      update(session.id, (s) => ({ ...s, day: null, start: null }));
      return;
    }
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight"
    ) {
      return;
    }
    event.preventDefault();

    if (session.day === null || session.start === null) {
      for (let day = 0; day < DAYS.length; day += 1) {
        for (let start = 0; start <= SLOT_COUNT - session.duration; start += 1) {
          if (!wouldClash(session, day, start, sessions)) {
            update(session.id, (s) => ({ ...s, day, start }));
            return;
          }
        }
      }
      return;
    }

    let day = session.day;
    let start = session.start;
    if (event.key === "ArrowUp") start -= 1;
    if (event.key === "ArrowDown") start += 1;
    if (event.key === "ArrowLeft") day -= 1;
    if (event.key === "ArrowRight") day += 1;
    day = clamp(day, 0, DAYS.length - 1);
    start = clamp(start, 0, SLOT_COUNT - session.duration);
    if (day !== session.day || start !== session.start) {
      update(session.id, (s) => ({ ...s, day, start }));
    }
  };

  const saveSession = (next: Session) => {
    const exists = sessions.some((s) => s.id === next.id);
    commit(exists ? sessions.map((s) => (s.id === next.id ? next : s)) : [...sessions, next]);
    setEditingId(null);
  };

  const deleteSession = (id: string) => {
    commit(sessions.filter((s) => s.id !== id));
    setEditingId(null);
  };

  const resetDemo = () => {
    if (!window.confirm("Reset to the demo timetable? This replaces your current arrangement.")) {
      return;
    }
    commit(SEED.map((s) => ({ ...s, id: makeId() })));
  };

  const autoPlace = () => {
    commit(autoArrange(sessions));
  };

  const editingSession =
    editingId === null
      ? null
      : editingId === "new"
        ? {
            id: makeId(),
            code: "",
            title: "",
            lecturer: "",
            room: "",
            color: nextColor(sessions.length),
            duration: 1,
            day: null,
            start: null,
          }
        : sessions.find((s) => s.id === editingId) ?? null;

  const dragSession = drag ? sessions.find((s) => s.id === drag.id) : null;
  const previewClashes =
    drag && drag.target && dragSession
      ? wouldClash(dragSession, drag.target.day, drag.target.start, sessions)
      : false;

  const selectedEditing =
    editingId !== null && editingId !== "new" && editingSession
      ? editingSession
      : null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5 print:hidden">
        <Link
          href="/"
          className="text-sm font-medium tracking-tight text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          &larr; grammarhero
        </Link>
        <ThemeToggle />
      </header>

      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Timetable planner
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
            Drag each class onto the week like a puzzle piece. It snaps to the hour,
            and any room, lecturer, or course clash is flagged instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <span className="font-mono tabular-nums">
            {placed.length} placed · {unplaced.length} to go
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${conflicts.size > 0 ? "bg-red-500" : "bg-emerald-500"}`}
            />
            {conflicts.size > 0 ? `${conflictPairs.length} clash${conflictPairs.length === 1 ? "" : "es"}` : "No clashes"}
          </span>
          <span className="text-muted/70">
            {!hydrated
              ? "Loading…"
              : !auth.configured
                ? "Saved on this device"
                : !auth.user
                  ? "Saved on this device"
                  : syncState === "saving"
                    ? "Saving…"
                    : syncState === "error"
                      ? "Sync failed"
                      : "Saved to your account"}
          </span>
        </div>
      </div>

      <div className="mt-3 hidden print:block">
        <h2 className="text-lg font-semibold">Weekly timetable</h2>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="primary" onClick={() => setEditingId("new")}>
          <span aria-hidden="true">+</span> Add class
        </Button>
        <Button onClick={autoPlace} disabled={unplaced.length === 0} title="Place every unplaced class in the first free slot">
          Auto-arrange
        </Button>
        <div className="mx-1 h-6 w-px bg-foreground/10" aria-hidden="true" />
        <Button onClick={undo} disabled={past.length === 0} title="Undo (Ctrl+Z)">
          <span aria-hidden="true">↶</span> Undo
        </Button>
        <Button onClick={redo} disabled={future.length === 0} title="Redo (Ctrl+Shift+Z)">
          <span aria-hidden="true">↷</span> Redo
        </Button>
        <div className="mx-1 h-6 w-px bg-foreground/10" aria-hidden="true" />
        <Button onClick={() => window.print()} title="Print this timetable">
          Print
        </Button>
        <Button variant="danger" onClick={resetDemo}>
          Reset
        </Button>
      </div>

      {conflictPairs.length > 0 && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm print:hidden"
        >
          <p className="font-medium text-red-700 dark:text-red-400">
            {conflictPairs.length} clash{conflictPairs.length === 1 ? "" : "es"} to resolve
          </p>
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {conflictPairs.map(({ a, b, reasons }) => (
              <li key={`${a.id}-${b.id}`}>
                <span className="font-medium text-foreground">{a.code || a.title || "Class"}</span>
                {" ↔ "}
                <span className="font-medium text-foreground">{b.code || b.title || "Class"}</span>
                {" — "}
                {DAYS[a.day as number]} {slotLabel(a.start as number)}, {reasons.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="timetable-print overflow-x-auto rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-2 sm:p-3">
            <div className="min-w-[680px]">
              <div className="flex">
                <div className="w-14 shrink-0" />
                <div className="grid flex-1 grid-cols-5">
                  {DAYS.map((day, index) => (
                    <div
                      key={day}
                      className="pb-2 text-center text-xs font-medium uppercase tracking-wider text-muted"
                    >
                      <span className="sm:hidden">{DAY_LABELS[index]}</span>
                      <span className="hidden sm:inline">{day}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex">
                <div className="sticky left-0 z-20 w-14 shrink-0 bg-background">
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

                <div
                  ref={gridRef}
                  className="relative flex-1"
                  style={{ height: SLOT_COUNT * ROW_HEIGHT }}
                >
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

                  {drag?.target && drag.active && (
                    <div
                      className="pointer-events-none absolute rounded-lg border-2 border-dashed print:hidden"
                      style={{
                        left: `calc(${drag.target.day * DAY_WIDTH}% + 3px)`,
                        width: `calc(${DAY_WIDTH}% - 6px)`,
                        top: drag.target.start * ROW_HEIGHT + 3,
                        height: drag.target.duration * ROW_HEIGHT - 6,
                        borderColor: previewClashes
                          ? "rgb(239 68 68 / 0.8)"
                          : `color-mix(in oklab, ${colorBase(dragSession?.color ?? "blue")} 70%, transparent)`,
                        background: previewClashes
                          ? "rgb(239 68 68 / 0.1)"
                          : `color-mix(in oklab, ${colorBase(dragSession?.color ?? "blue")} 8%, transparent)`,
                      }}
                    />
                  )}

                  {placed.map((session) => {
                    const conflict = conflicts.has(session.id);
                    const base = colorBase(session.color);
                    const isDragging = drag?.id === session.id;

                    return (
                      <button
                        key={session.id}
                        type="button"
                        onPointerDown={(event) => beginDrag(event, session)}
                        onPointerMove={onPointerMove}
                        onPointerUp={endDrag}
                        onPointerCancel={cancelDrag}
                        onKeyDown={(event) => onPieceKeyDown(event, session)}
                        aria-label={`${session.code || "Class"} ${session.title}. ${DAYS[session.day as number]} ${slotRange(session.start as number, session.duration)}. Press arrow keys to move, Delete to return to tray.`}
                        className={`group absolute touch-none overflow-hidden rounded-lg border text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isDragging ? "opacity-30" : ""
                        } ${conflict ? "ring-2 ring-red-500/70" : ""}`}
                        style={{
                          ...pieceStyle(session.color),
                          left: `calc(${(session.day as number) * DAY_WIDTH}% + 3px)`,
                          width: `calc(${DAY_WIDTH}% - 6px)`,
                          top: (session.start as number) * ROW_HEIGHT + 3,
                          height: session.duration * ROW_HEIGHT - 6,
                          borderColor: conflict ? "rgb(239 68 68 / 0.7)" : undefined,
                        }}
                      >
                        <span
                          onPointerDown={(event) => beginResize(event, session)}
                          onPointerMove={onPointerMove}
                          onPointerUp={endDrag}
                          onPointerCancel={cancelDrag}
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 z-10 h-2.5 cursor-ns-resize touch-none"
                        >
                          <span className="absolute bottom-1 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-foreground/25 opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>

                        {session.duration === 1 ? (
                          <div className="flex h-full flex-col justify-center gap-0.5 px-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="shrink-0 text-[10px] font-semibold uppercase tracking-wider"
                                style={{ color: base }}
                              >
                                {session.code || "CLASS"}
                              </span>
                              <span className="truncate text-xs font-medium leading-tight">
                                {session.title}
                              </span>
                            </div>
                            <span className="truncate text-[10px] text-muted">
                              {session.room || slotRange(session.start as number, session.duration)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex h-full flex-col justify-between gap-1 px-2 py-1.5">
                            <span
                              className="truncate text-[10px] font-semibold uppercase tracking-wider"
                              style={{ color: base }}
                            >
                              {session.code || "CLASS"}
                            </span>
                            <div className="min-h-0">
                              <p className="line-clamp-2 text-xs font-medium leading-tight">
                                {session.title}
                              </p>
                              <p className="mt-0.5 truncate text-[10px] text-muted">
                                {session.room ? `${session.room} · ` : ""}
                                {slotRange(session.start as number, session.duration)}
                              </p>
                              {session.duration >= 3 && session.lecturer && (
                                <p className="truncate text-[10px] text-muted">
                                  {session.lecturer}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-muted print:hidden">
            Drag a class to move it · drag its bottom edge to resize · arrow keys nudge
            the focused class · Delete sends it back to the tray · Ctrl+Z undoes.
          </p>
        </div>

        <aside className="w-full shrink-0 lg:w-72 print:hidden">
          <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-medium">Unplaced classes</h2>
              <span className="rounded-full bg-foreground/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-muted">
                {unplaced.length}
              </span>
            </div>

            {unplaced.length === 0 ? (
              <p className="mt-3 px-1 pb-2 text-xs leading-5 text-muted">
                Everything is on the board. Drag a class off the grid to move it back
                here.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {unplaced.map((session) => {
                  const base = colorBase(session.color);
                  const isDragging = drag?.id === session.id;
                  return (
                    <li key={session.id}>
                      <button
                        type="button"
                        onPointerDown={(event) => beginDrag(event, session)}
                        onPointerMove={onPointerMove}
                        onPointerUp={endDrag}
                        onPointerCancel={cancelDrag}
                        onKeyDown={(event) => onPieceKeyDown(event, session)}
                        className={`w-full touch-none rounded-xl border p-3 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          isDragging ? "opacity-30" : ""
                        }`}
                        style={pieceStyle(session.color)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: base }}
                          >
                            {session.code || "CLASS"}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-muted">
                            {session.duration}h
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium leading-tight">
                          {session.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {[session.lecturer, session.room].filter(Boolean).join(" · ") || "No lecturer or room"}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="mt-4 border-t border-foreground/10 px-1 pt-3 text-[11px] leading-5 text-muted">
              {emptySlots} free hour{emptySlots === 1 ? "" : "s"} this week ·{" "}
              {DAY_LABELS[0]}–{DAY_LABELS[DAY_LABELS.length - 1]},{" "}
              {slotLabel(0)}–{slotLabel(SLOT_COUNT)}
            </p>
          </div>

          <div className="mt-3">
            <AccountPanel auth={auth} />
            {auth.user && (
              <SharePanel
                shareToken={shareToken}
                busy={shareBusy}
                canShare={Boolean(auth.user)}
                onEnable={() => void toggleShare()}
                onDisable={() => void toggleShare()}
              />
            )}
          </div>
        </aside>
      </div>

      {drag && drag.active && drag.mode === "move" && dragSession && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 rotate-1 rounded-lg border text-left shadow-xl shadow-black/20 print:hidden"
          style={{
            ...pieceStyle(dragSession.color),
            left: drag.x - drag.grabX,
            top: drag.y - drag.grabY,
            width: drag.ghostW,
            height: drag.ghostH,
            borderColor: previewClashes ? "rgb(239 68 68 / 0.8)" : undefined,
          }}
        >
          <div className="flex h-full flex-col justify-center gap-0.5 px-2">
            <span
              className="truncate text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: colorBase(dragSession.color) }}
            >
              {dragSession.code || "CLASS"}
            </span>
            <span className="truncate text-xs font-medium leading-tight">
              {dragSession.title}
            </span>
          </div>
        </div>
      )}

      {selectedEditing && (
        <SessionEditor
          key={selectedEditing.id}
          session={selectedEditing}
          isNew={false}
          sessions={sessions}
          onSave={saveSession}
          onDelete={() => deleteSession(selectedEditing.id)}
          onClose={() => setEditingId(null)}
        />
      )}

      {editingId === "new" && editingSession && (
        <SessionEditor
          key="new"
          session={editingSession}
          isNew
          sessions={sessions}
          onSave={saveSession}
          onDelete={() => setEditingId(null)}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
