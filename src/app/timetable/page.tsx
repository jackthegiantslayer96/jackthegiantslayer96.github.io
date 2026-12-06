import type { Metadata } from "next";
import TimetableApp from "@/components/timetable/TimetableApp";

export const metadata: Metadata = {
  title: "Timetable planner",
  description:
    "A drag-and-drop weekly timetable for arranging lectures like puzzle pieces, with instant clash detection.",
};

export default function TimetablePage() {
  return <TimetableApp />;
}
