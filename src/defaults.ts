import type { Mode, PersistedState, TimerRuntime, TimerSettings } from "./types";
import { MODE_GIFS, PHASE_GIFS } from "./media";
import { durationForPhase } from "./timer/engine";

export const DEFAULT_CLIENT_IDS = {
  studying: "1548995386084163596",
  coding: "1548995485111427102",
  reading: "1548995568791986177",
  watching: "1548995651436544103",
} as const;

export const DEFAULT_MODES: Mode[] = [
  {
    id: "studying",
    label: "Studying",
    color: "#ba4949",
    activityType: "playing",
    gifUrl: MODE_GIFS.studying,
    clientId: DEFAULT_CLIENT_IDS.studying,
  },
  {
    id: "coding",
    label: "Coding",
    color: "#3d5a80",
    activityType: "playing",
    gifUrl: MODE_GIFS.coding,
    clientId: DEFAULT_CLIENT_IDS.coding,
  },
  {
    id: "reading",
    label: "Reading",
    color: "#c47b30",
    activityType: "playing",
    gifUrl: MODE_GIFS.reading,
    clientId: DEFAULT_CLIENT_IDS.reading,
  },
  {
    id: "watching",
    label: "Watching",
    color: "#6c4a9e",
    activityType: "watching",
    gifUrl: MODE_GIFS.watching,
    clientId: DEFAULT_CLIENT_IDS.watching,
  },
];

export const DEFAULT_TIMER: TimerSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsUntilLongBreak: 4,
  autoStartNext: false,
  soundEnabled: true,
};

export function todayStamp(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function defaultPersisted(): PersistedState {
  return {
    clientId: "",
    rpcEnabled: true,
    startAtLogin: false,
    alwaysOnTop: false,
    compactMode: false,
    currentModeId: "studying",
    equippedAnimeId: null,
    task: "",
    modes: DEFAULT_MODES,
    anime: [],
    timer: DEFAULT_TIMER,
    phaseGifs: { ...PHASE_GIFS },
    statsDate: todayStamp(),
    completedFocusToday: 0,
    focusMinutesToday: 0,
  };
}

export function defaultRuntime(settings: TimerSettings = DEFAULT_TIMER): TimerRuntime {
  return {
    phase: "focus",
    remainingMs: durationForPhase("focus", settings),
    running: false,
    endsAt: null,
    completedInCycle: 0,
  };
}

export function mergePersisted(raw: unknown): PersistedState {
  const base = defaultPersisted();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<PersistedState>;
  const modes: Mode[] =
    Array.isArray(data.modes) && data.modes.length > 0
      ? data.modes.map((mode) => {
          const fallback = base.modes.find((item) => item.id === mode.id);
          return {
            id: String(mode.id),
            label: String(mode.label || fallback?.label || "Mode"),
            color: String(mode.color || fallback?.color || "#ba4949"),
            activityType: mode.activityType === "watching" ? "watching" : "playing",
            gifUrl: String(mode.gifUrl || fallback?.gifUrl || MODE_GIFS.studying),
            clientId: String(mode.clientId || fallback?.clientId || ""),
          };
        })
      : base.modes;

  return {
    clientId: typeof data.clientId === "string" ? data.clientId : base.clientId,
    rpcEnabled: typeof data.rpcEnabled === "boolean" ? data.rpcEnabled : base.rpcEnabled,
    startAtLogin: typeof data.startAtLogin === "boolean" ? data.startAtLogin : base.startAtLogin,
    alwaysOnTop: typeof data.alwaysOnTop === "boolean" ? data.alwaysOnTop : base.alwaysOnTop,
    compactMode: typeof data.compactMode === "boolean" ? data.compactMode : base.compactMode,
    currentModeId:
      typeof data.currentModeId === "string" && modes.some((m) => m.id === data.currentModeId)
        ? data.currentModeId
        : modes[0].id,
    equippedAnimeId: typeof data.equippedAnimeId === "string" ? data.equippedAnimeId : null,
    task: typeof data.task === "string" ? data.task : "",
    modes,
    anime: Array.isArray(data.anime)
      ? data.anime.map((item) => ({
          id: String(item.id),
          name: String(item.name || "Untitled"),
          coverUrl: String(item.coverUrl || ""),
          gifUrl: String(item.gifUrl || ""),
          wikiUrl: String(item.wikiUrl || ""),
          trailerUrl: String(item.trailerUrl || ""),
          note: String(item.note || ""),
          anilistId: typeof item.anilistId === "number" ? item.anilistId : undefined,
        }))
      : [],
    timer: {
      focusMinutes: num(data.timer?.focusMinutes, base.timer.focusMinutes),
      shortBreakMinutes: num(data.timer?.shortBreakMinutes, base.timer.shortBreakMinutes),
      longBreakMinutes: num(data.timer?.longBreakMinutes, base.timer.longBreakMinutes),
      sessionsUntilLongBreak: num(
        data.timer?.sessionsUntilLongBreak,
        base.timer.sessionsUntilLongBreak,
      ),
      autoStartNext: bool(data.timer?.autoStartNext, base.timer.autoStartNext),
      soundEnabled: bool(data.timer?.soundEnabled, base.timer.soundEnabled),
    },
    phaseGifs: {
      focus: String(data.phaseGifs?.focus || base.phaseGifs.focus),
      shortBreak: String(data.phaseGifs?.shortBreak || base.phaseGifs.shortBreak),
      longBreak: String(data.phaseGifs?.longBreak || base.phaseGifs.longBreak),
    },
    statsDate: typeof data.statsDate === "string" ? data.statsDate : base.statsDate,
    completedFocusToday: num(data.completedFocusToday, 0),
    focusMinutesToday: num(data.focusMinutesToday, 0),
  };
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
