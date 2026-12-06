"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DAYS,
  MAX_DURATION,
  PALETTE,
  SLOT_COUNT,
  clashReasons,
  colorBase,
  slotLabel,
  slotRange,
  type ColorKey,
  type Session,
} from "./model";

type Props = {
  session: Session;
  isNew: boolean;
  sessions: Session[];
  onSave: (session: Session) => void;
  onDelete: () => void;
  onClose: () => void;
};

const inputClass =
  "w-full rounded-lg border border-foreground/15 bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

export default function SessionEditor({
  session,
  isNew,
  sessions,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [draft, setDraft] = useState<Session>(session);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstFieldRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const set = <K extends keyof Session>(key: K, value: Session[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const clashes = useMemo(() => {
    if (draft.day === null || draft.start === null) return [];
    return sessions
      .filter((other) => other.id !== draft.id && other.day !== null && other.start !== null)
      .map((other) => ({ other, reasons: clashReasons(draft, other) }))
      .filter((entry) => entry.reasons.length > 0);
  }, [draft, sessions]);

  const submit = () => {
    if (!draft.code.trim() && !draft.title.trim()) return;
    onSave(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? "Add class" : "Edit class"}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
          if (event.key === "Enter" && !(event.target instanceof HTMLTextAreaElement)) {
            event.preventDefault();
            submit();
          }
        }}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-foreground/10 bg-background p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">
            {isNew ? "Add class" : "Edit class"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Code</span>
              <input
                ref={firstFieldRef}
                value={draft.code}
                onChange={(event) => set("code", event.target.value)}
                placeholder="CS101"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Title</span>
              <input
                value={draft.title}
                onChange={(event) => set("title", event.target.value)}
                placeholder="Introduction to Programming"
                className={inputClass}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Lecturer</span>
            <input
              value={draft.lecturer}
              onChange={(event) => set("lecturer", event.target.value)}
              placeholder="Dr. Lim"
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Room</span>
              <input
                value={draft.room}
                onChange={(event) => set("room", event.target.value)}
                placeholder="Lab 2"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">
                Hours (1–{MAX_DURATION})
              </span>
              <select
                value={draft.duration}
                onChange={(event) => set("duration", Number(event.target.value))}
                className={inputClass}
              >
                {Array.from({ length: MAX_DURATION }).map((_, index) => (
                  <option key={index} value={index + 1}>
                    {index + 1} hour{index === 0 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">Colour</span>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((entry) => {
                const active = draft.color === entry.key;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => set("color", entry.key as ColorKey)}
                    aria-label={entry.key}
                    aria-pressed={active}
                    className={`h-7 w-7 rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active ? "scale-110 border-foreground/60" : "border-transparent"
                    }`}
                    style={{ background: entry.base }}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Day</span>
              <select
                value={draft.day === null ? "" : draft.day}
                onChange={(event) =>
                  set("day", event.target.value === "" ? null : Number(event.target.value))
                }
                className={inputClass}
              >
                <option value="">Unplaced</option>
                {DAYS.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">Start</span>
              <select
                value={draft.start === null ? "" : draft.start}
                onChange={(event) =>
                  set("start", event.target.value === "" ? null : Number(event.target.value))
                }
                disabled={draft.day === null}
                className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <option value="">—</option>
                {Array.from({ length: SLOT_COUNT - draft.duration + 1 }).map((_, index) => (
                  <option key={index} value={index}>
                    {slotRange(index, draft.duration)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {clashes.length > 0 && (
          <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs text-red-700 dark:text-red-400">
            <p className="font-medium">Clashes with {clashes.length} other class{clashes.length === 1 ? "" : "es"}:</p>
            <ul className="mt-1 space-y-0.5 text-muted">
              {clashes.map(({ other, reasons }) => (
                <li key={other.id}>
                  {other.code || other.title || "Class"} {slotLabel(other.start as number)} — {reasons.join(", ")}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          {!isNew ? (
            <button
              type="button"
              onClick={onDelete}
              className="text-xs text-red-600 underline underline-offset-4 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:text-red-400"
            >
              Delete class
            </button>
          ) : (
            <span
              aria-hidden="true"
              className="h-4 w-4 rounded-full"
              style={{ background: colorBase(draft.color) }}
            />
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-foreground/15 px-3 py-2 text-sm font-medium transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!draft.code.trim() && !draft.title.trim()}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
