// Renders an inline script that must run during HTML parsing (before paint),
// e.g. the theme bootstrap in layout.tsx.
//
// "use client" is required: the type must differ between the server-rendered
// HTML and the client render. On the server (pre-render) it is
// "text/javascript" so the browser executes it before first paint; in the
// client bundle it is evaluated with window present and becomes a non-executable
// data block, which is what stops React warning about a rendered <script>.
// Server and client therefore disagree on the type attribute only, which
// suppressHydrationWarning covers.
"use client";

export default function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
