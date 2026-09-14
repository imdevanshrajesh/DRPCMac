import type { TimerPhase, TimerSettings } from "../types";

export function durationForPhase(phase: TimerPhase, settings: TimerSettings): number {
  switch (phase) {
    case "focus":
      return Math.max(1, settings.focusMinutes) * 60_000;
    case "shortBreak":
      return Math.max(1, settings.shortBreakMinutes) * 60_000;
    case "longBreak":
      return Math.max(1, settings.longBreakMinutes) * 60_000;
  }
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function phaseLabel(phase: TimerPhase): string {
  switch (phase) {
    case "focus":
      return "Focus";
    case "shortBreak":
      return "Short break";
    case "longBreak":
      return "Long break";
  }
}

export function nextAfterComplete(
  phase: TimerPhase,
  completedInCycle: number,
  sessionsUntilLongBreak: number,
): { phase: TimerPhase; completedInCycle: number } {
  if (phase === "focus") {
    const completed = completedInCycle + 1;
    if (completed >= sessionsUntilLongBreak) {
      return { phase: "longBreak", completedInCycle: completed };
    }
    return { phase: "shortBreak", completedInCycle: completed };
  }
  if (phase === "longBreak") {
    return { phase: "focus", completedInCycle: 0 };
  }
  return { phase: "focus", completedInCycle };
}

export const PHASE_COLORS: Record<TimerPhase, string | null> = {
  focus: null,
  shortBreak: "#38858a",
  longBreak: "#397097",
};
