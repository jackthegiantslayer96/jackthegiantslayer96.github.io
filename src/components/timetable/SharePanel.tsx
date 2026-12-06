"use client";

import { useState } from "react";

type Props = {
  shareToken: string | null;
  busy: boolean;
  canShare: boolean;
  onEnable: () => void;
  onDisable: () => void;
};

export default function SharePanel({
  shareToken,
  busy,
  canShare,
  onEnable,
  onDisable,
}: Props) {
  const [copied, setCopied] = useState(false);

  if (!canShare) return null;

  const link =
    shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/timetable/shared/?token=${shareToken}`
      : "";

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the link is visible to copy by hand.
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-foreground/10 bg-foreground/[0.03] px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Share (view-only)</p>
        {shareToken && (
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            On
          </span>
        )}
      </div>

      {shareToken ? (
        <>
          <p className="mt-1 text-xs leading-5 text-muted">
            Anyone with this link can view this timetable but not edit it. Turn it
            off to revoke access.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 flex-1 rounded-lg border border-foreground/15 bg-background px-2 py-1.5 font-mono text-[11px] text-muted outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => void copy()}
              className="shrink-0 rounded-lg border border-foreground/15 px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <button
            type="button"
            onClick={onDisable}
            disabled={busy}
            className="mt-2 text-xs text-red-600 underline underline-offset-4 transition-opacity hover:opacity-80 disabled:opacity-40 dark:text-red-400"
          >
            Stop sharing
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-xs leading-5 text-muted">
            Create a link that lets other lecturers view your week.
          </p>
          <button
            type="button"
            onClick={onEnable}
            disabled={busy}
            className="mt-2 rounded-lg border border-foreground/15 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-foreground/5 disabled:opacity-40"
          >
            {busy ? "Creating…" : "Create share link"}
          </button>
        </>
      )}
    </div>
  );
}
