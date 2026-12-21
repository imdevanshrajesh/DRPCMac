import type { ActivityKind, Mode, PersistedState, TimerRuntime, TimerSettings } from "./types";
import { MODE_GIFS, PHASE_GIFS } from "./media";
import { durationForPhase } from "./timer/engine";

// Legacy hardcoded IDs from v0.1.0; never auto-apply them for new or unconfigured setups.
const LEGACY_DEFAULT_CLIENT_IDS = new Set([
  "1548995386084163596",
  "1548995485111427102",
  "1548995568791986177",
  "1548995651436544103",
]);

export const PROFILE_COLORS = [
  "#ba4949",
  "#3d5a80",
  "#38858a",
  "#6c4a9e",
  "#c47b30",
  "#2e7d5b",
  "#9b3b64",
  "#3b4252",
] as const;

export const SUGGESTED_PROFILE_TEMPLATES: Array<{
  label: string;
  color: string;
  activityType: ActivityKind;
  gifUrl: string;
}> = [
  { label: "Studying", color: "#ba4949", activityType: "playing", gifUrl: MODE_GIFS.studying },
  { label: "Coding", color: "#3d5a80", activityType: "playing", gifUrl: MODE_GIFS.coding },
  { label: "Reading", color: "#c47b30", activityType: "playing", gifUrl: MODE_GIFS.reading },
  { label: "Watching", color: "#6c4a9e", activityType: "watching", gifUrl: MODE_GIFS.watching },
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
    setupComplete: false,
    clientId: "",
    rpcEnabled: true,
    startAtLogin: false,
    alwaysOnTop: false,
    compactMode: false,
    currentModeId: "",
    equippedAnimeId: null,
    task: "",
    modes: [],
    anime: [],
    timer: { ...DEFAULT_TIMER },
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

function normalizeActivityType(value: unknown): ActivityKind {
  if (value === "watching" || value === "listening" || value === "competing") {
    return value;
  }
  return "playing";
}

export function mergePersisted(raw: unknown): PersistedState {
  const base = defaultPersisted();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<PersistedState> & { setupComplete?: unknown };

  const rawModes: unknown[] = Array.isArray(data.modes) ? data.modes : [];
  const hasExplicitSetup = typeof data.setupComplete === "boolean";

  const parsedModes: Mode[] = rawModes
    .filter((item): item is Partial<Mode> => Boolean(item && typeof item === "object"))
    .map((mode, index) => {
      const rawClientId = typeof mode.clientId === "string" ? mode.clientId.trim() : "";
      const clientId =
        !hasExplicitSetup && LEGACY_DEFAULT_CLIENT_IDS.has(rawClientId) ? "" : rawClientId;
      return {
        id: String(mode.id || `profile-${index + 1}`),
        label: String(mode.label || "Focus"),
        color: String(mode.color || PROFILE_COLORS[index % PROFILE_COLORS.length]),
        activityType: normalizeActivityType(mode.activityType),
        gifUrl: typeof mode.gifUrl === "string" ? mode.gifUrl : "",
        clientId,
        defaultTask: typeof mode.defaultTask === "string" ? mode.defaultTask : undefined,
      };
    });

  const legacyClientId =
    typeof data.clientId === "string" &&
    (!hasExplicitSetup && LEGACY_DEFAULT_CLIENT_IDS.has(data.clientId.trim())
      ? ""
      : data.clientId.trim());

  const hasCustomConfigured =
    parsedModes.some((m) => m.clientId.length > 0) || Boolean(legacyClientId);

  const setupComplete = hasExplicitSetup
    ? Boolean(data.setupComplete) && parsedModes.length > 0
    : hasCustomConfigured && parsedModes.length > 0;

  const modes = setupComplete ? parsedModes : hasExplicitSetup ? parsedModes : [];

  return {
    setupComplete,
    clientId: typeof data.clientId === "string" && setupComplete ? data.clientId.trim() : "",
    rpcEnabled: typeof data.rpcEnabled === "boolean" ? data.rpcEnabled : base.rpcEnabled,
    startAtLogin: typeof data.startAtLogin === "boolean" ? data.startAtLogin : base.startAtLogin,
    alwaysOnTop: typeof data.alwaysOnTop === "boolean" ? data.alwaysOnTop : base.alwaysOnTop,
    compactMode: typeof data.compactMode === "boolean" ? data.compactMode : base.compactMode,
    currentModeId:
      typeof data.currentModeId === "string" && modes.some((m) => m.id === data.currentModeId)
        ? data.currentModeId
        : (modes[0]?.id ?? ""),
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
      focus: typeof data.phaseGifs?.focus === "string" ? data.phaseGifs.focus : base.phaseGifs.focus,
      shortBreak:
        typeof data.phaseGifs?.shortBreak === "string"
          ? data.phaseGifs.shortBreak
          : base.phaseGifs.shortBreak,
      longBreak:
        typeof data.phaseGifs?.longBreak === "string"
          ? data.phaseGifs.longBreak
          : base.phaseGifs.longBreak,
    },
    statsDate: typeof data.statsDate === "string" ? data.statsDate : base.statsDate,
    completedFocusToday: num(data.completedFocusToday, 0),
    focusMinutesToday: num(data.focusMinutesToday, 0),
  };
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
