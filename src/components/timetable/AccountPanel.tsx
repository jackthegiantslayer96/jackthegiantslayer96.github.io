"use client";

import { useState } from "react";
import type { AuthState } from "@/lib/supabase/useAuth";

export default function AccountPanel({ auth }: { auth: AuthState }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  if (!auth.configured) {
    return (
      <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] px-4 py-3 text-xs leading-5 text-muted">
        <p className="font-medium text-foreground">Saved timetables are off</p>
        <p className="mt-1">
          Add your Supabase URL and key to <code>public/config.json</code> to turn on
          sign-in and cloud saving. Everything still works locally.
        </p>
      </div>
    );
  }

  if (!auth.ready) {
    return (
      <div className="rounded-xl border border-foreground/10 px-4 py-3 text-xs text-muted">
        Checking session…
      </div>
    );
  }

  if (!auth.user) {
    const submitEmail = async () => {
      if (!email.trim() || sending) return;
      setSending(true);
      const result = await auth.sendEmailLink(email.trim());
      setSending(false);
      setNotice(result);
    };

    return (
      <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] px-4 py-3">
        <p className="text-sm font-medium">Save your timetable</p>
        <p className="mt-1 text-xs leading-5 text-muted">
          Sign in to keep this arrangement on every device.
        </p>

        <button
          type="button"
          onClick={() => void auth.signInWithGoogle()}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-foreground/15 bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <GoogleMark />
          Sign in with Google
        </button>

        <div className="my-3 flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted">
          <span className="h-px flex-1 bg-foreground/10" />
          or by email
          <span className="h-px flex-1 bg-foreground/10" />
        </div>

        <div className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submitEmail();
            }}
            placeholder="you@school.edu"
            aria-label="Email address"
            className="min-w-0 flex-1 rounded-lg border border-foreground/15 bg-background px-2 py-1.5 text-xs outline-none transition-colors focus:border-accent"
          />
          <button
            type="button"
            onClick={() => void submitEmail()}
            disabled={sending || !email.trim()}
            className="shrink-0 rounded-lg border border-foreground/15 px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? "Sending…" : "Email link"}
          </button>
        </div>

        {notice && (
          <p
            className={`mt-2 text-xs ${notice.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
          >
            {notice.message}
          </p>
        )}
        {auth.error && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400">{auth.error}</p>
        )}
      </div>
    );
  }

  const name =
    (auth.user.user_metadata?.full_name as string | undefined) ??
    auth.user.email ??
    "Signed in";
  const avatar = auth.user.user_metadata?.avatar_url as string | undefined;

  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] px-4 py-3">
      <div className="flex items-center gap-3">
        {avatar ? (
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-xs font-medium text-accent">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-[11px] text-muted">{auth.user.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void auth.signOut()}
        className="mt-3 text-xs text-muted underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Sign out
      </button>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
