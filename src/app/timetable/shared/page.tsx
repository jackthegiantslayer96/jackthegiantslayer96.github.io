import type { Metadata } from "next";
import { Suspense } from "react";
import SharedTimetableView from "@/components/timetable/SharedTimetableView";

export const metadata: Metadata = {
  title: "Shared timetable",
  description: "A read-only weekly timetable, shared via link.",
  robots: { index: false, follow: false },
};

export default function SharedTimetablePage() {
  return (
    <Suspense
      fallback={<p className="py-16 text-center text-sm text-muted">Loading timetable…</p>}
    >
      <SharedTimetableView />
    </Suspense>
  );
}
