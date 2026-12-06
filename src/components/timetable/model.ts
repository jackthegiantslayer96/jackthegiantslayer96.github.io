export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export const START_HOUR = 8;
export const SLOT_COUNT = 9;
export const ROW_HEIGHT = 56;
export const MAX_DURATION = 4;

export type ColorKey =
  | "blue"
  | "teal"
  | "violet"
  | "amber"
  | "rose"
  | "lime"
  | "sky"
  | "emerald";

export const PALETTE: { key: ColorKey; base: string }[] = [
  { key: "blue", base: "oklch(0.55 0.19 258)" },
  { key: "teal", base: "oklch(0.6 0.13 195)" },
  { key: "violet", base: "oklch(0.55 0.21 295)" },
  { key: "amber", base: "oklch(0.62 0.15 60)" },
  { key: "rose", base: "oklch(0.58 0.2 15)" },
  { key: "lime", base: "oklch(0.58 0.15 130)" },
  { key: "sky", base: "oklch(0.58 0.14 240)" },
  { key: "emerald", base: "oklch(0.58 0.14 160)" },
];

export function colorBase(key: ColorKey): string {
  return (PALETTE.find((entry) => entry.key === key) ?? PALETTE[0]).base;
}

export type Session = {
  id: string;
  code: string;
  title: string;
  lecturer: string;
  room: string;
  color: ColorKey;
  duration: number;
  day: number | null;
  start: number | null;
};

export function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function slotLabel(slot: number): string {
  return `${String(START_HOUR + slot).padStart(2, "0")}:00`;
}

export function slotRange(start: number, duration: number): string {
  return `${slotLabel(start)}–${slotLabel(start + duration)}`;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

const COLOR_KEYS = PALETTE.map((entry) => entry.key);

export function normalizeSession(raw: unknown): Session {
  const value = (raw ?? {}) as Record<string, unknown>;
  const duration = clampInt(Number(value.duration) || 1, 1, MAX_DURATION);
  const day = typeof value.day === "number" && value.day >= 0 && value.day < DAYS.length
    ? value.day
    : null;
  const rawStart = typeof value.start === "number" ? value.start : null;
  const start = day !== null && rawStart !== null
    ? clampInt(rawStart, 0, SLOT_COUNT - duration)
    : null;

  return {
    id: typeof value.id === "string" && value.id ? value.id : makeId(),
    code: typeof value.code === "string" ? value.code : "",
    title: typeof value.title === "string" ? value.title : "",
    lecturer: typeof value.lecturer === "string" ? value.lecturer : "",
    room: typeof value.room === "string" ? value.room : "",
    color: COLOR_KEYS.includes(value.color as ColorKey) ? (value.color as ColorKey) : "blue",
    duration,
    day,
    start,
  };
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function rangesOverlap(aStart: number, aDuration: number, bStart: number, bDuration: number): boolean {
  return aStart < bStart + bDuration && bStart < aStart + aDuration;
}

export function clashReasons(a: Session, b: Session): string[] {
  if (a.day === null || b.day === null || a.start === null || b.start === null) return [];
  if (a.day !== b.day) return [];
  if (!rangesOverlap(a.start, a.duration, b.start, b.duration)) return [];

  const reasons: string[] = [];
  if (Boolean(normalize(a.room)) && normalize(a.room) === normalize(b.room)) {
    reasons.push(`same room ${a.room.trim()}`);
  }
  if (Boolean(normalize(a.lecturer)) && normalize(a.lecturer) === normalize(b.lecturer)) {
    reasons.push(`same lecturer ${a.lecturer.trim()}`);
  }
  if (Boolean(normalize(a.code)) && normalize(a.code) === normalize(b.code)) {
    reasons.push(`same course ${a.code.trim()}`);
  }
  return reasons;
}

export function sessionsClash(a: Session, b: Session): boolean {
  return clashReasons(a, b).length > 0;
}

export function findConflicts(sessions: Session[]): Set<string> {
  const placed = sessions.filter((s) => s.day !== null && s.start !== null);
  const flagged = new Set<string>();

  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (sessionsClash(placed[i], placed[j])) {
        flagged.add(placed[i].id);
        flagged.add(placed[j].id);
      }
    }
  }

  return flagged;
}

export function wouldClash(
  candidate: Session,
  day: number,
  start: number,
  others: Session[],
): boolean {
  const trial: Session = { ...candidate, day, start };
  return others.some((other) => other.id !== candidate.id && sessionsClash(trial, other));
}

export function autoArrange(sessions: Session[]): Session[] {
  const placed = sessions.filter((s) => s.day !== null && s.start !== null);

  return sessions.map((session) => {
    if (session.day !== null && session.start !== null) return session;

    for (let day = 0; day < DAYS.length; day += 1) {
      for (let start = 0; start <= SLOT_COUNT - session.duration; start += 1) {
        if (!wouldClash(session, day, start, placed)) {
          const next = { ...session, day, start };
          placed.push(next);
          return next;
        }
      }
    }

    return session;
  });
}

export function nextColor(count: number): ColorKey {
  return PALETTE[count % PALETTE.length].key;
}

export const SEED: Session[] = [
  { id: "seed-1", code: "CS101", title: "Introduction to Programming", lecturer: "Dr. Lim", room: "Lab 2", color: "blue", duration: 2, day: 0, start: 1 },
  { id: "seed-2", code: "MA201", title: "Discrete Mathematics", lecturer: "Dr. Rahman", room: "B-104", color: "violet", duration: 2, day: 0, start: 4 },
  { id: "seed-3", code: "CS205", title: "Data Structures", lecturer: "Dr. Lim", room: "Lab 1", color: "teal", duration: 2, day: 1, start: 2 },
  { id: "seed-4", code: "EN110", title: "Academic Writing", lecturer: "Ms. Aina", room: "A-201", color: "amber", duration: 1, day: 2, start: 3 },
  { id: "seed-5", code: "CS310", title: "Operating Systems", lecturer: "Prof. Tan", room: "B-210", color: "rose", duration: 2, day: 3, start: 1 },
  { id: "seed-6", code: "CS101", title: "Tutorial Group A", lecturer: "Dr. Lim", room: "Tut-3", color: "blue", duration: 1, day: 4, start: 5 },
  { id: "seed-7", code: "CS205", title: "Lab Session", lecturer: "Dr. Lim", room: "Lab 1", color: "teal", duration: 2, day: null, start: null },
  { id: "seed-8", code: "EN110", title: "Writing Workshop", lecturer: "Ms. Aina", room: "A-201", color: "amber", duration: 1, day: null, start: null },
  { id: "seed-9", code: "CS310", title: "Tutorial", lecturer: "Prof. Tan", room: "B-210", color: "rose", duration: 1, day: null, start: null },
  { id: "seed-10", code: "MA201", title: "Problem Class", lecturer: "Dr. Rahman", room: "B-104", color: "violet", duration: 1, day: null, start: null },
];
