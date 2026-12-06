export type Mode = "focus" | "short" | "long";

export interface Task {
  id: string;
  title: string;
  done: boolean;
  pomodoros: number;
  createdAt: number;
}

export interface SessionRecord {
  id: string;
  date: string; // YYYY-MM-DD local
  mode: Mode;
  minutes: number;
  taskId: string | null;
  finishedAt: number;
}

export interface Settings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  longBreakAfter: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longBreakAfter: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  sound: true,
};

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function minutesForMode(mode: Mode, s: Settings): number {
  if (mode === "focus") return s.focusMin;
  if (mode === "short") return s.shortMin;
  return s.longMin;
}

export function modeLabel(mode: Mode): string {
  if (mode === "focus") return "Focus";
  if (mode === "short") return "Short break";
  return "Long break";
}

/** Last 7 days (oldest → today) with focus minutes per day. */
export function last7Days(sessions: SessionRecord[]): { key: string; label: string; minutes: number }[] {
  const days: { key: string; label: string; minutes: number }[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push({
      key: dayKey(d),
      label: i === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday: "short" }),
      minutes: 0,
    });
  }
  const byDay = new Map<string, number>();
  for (const s of sessions) {
    if (s.mode !== "focus") continue;
    byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.minutes);
  }
  for (const d of days) d.minutes = byDay.get(d.key) ?? 0;
  return days;
}

/** Current streak: consecutive days (ending today or yesterday) with ≥1 focus session. */
export function currentStreak(sessions: SessionRecord[]): number {
  const days = new Set(sessions.filter((s) => s.mode === "focus").map((s) => s.date));
  let streak = 0;
  const d = new Date();
  // Allow today to be missing (streak still alive if yesterday has a session).
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
