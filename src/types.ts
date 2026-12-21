export type TimerPhase = "focus" | "shortBreak" | "longBreak";
export type ActivityKind = "playing" | "watching" | "listening" | "competing";
export type Screen = "timer" | "library" | "settings";

export interface Mode {
  id: string;
  label: string;
  color: string;
  activityType: ActivityKind;
  gifUrl: string;
  clientId: string;
  defaultTask?: string;
}

export type Profile = Mode;

export interface AnimePreset {
  id: string;
  name: string;
  coverUrl: string;
  gifUrl: string;
  wikiUrl: string;
  trailerUrl: string;
  note: string;
  anilistId?: number;
}

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsUntilLongBreak: number;
  autoStartNext: boolean;
  soundEnabled: boolean;
}

export interface PersistedState {
  setupComplete: boolean;
  clientId: string;
  rpcEnabled: boolean;
  startAtLogin: boolean;
  alwaysOnTop: boolean;
  compactMode: boolean;
  currentModeId: string;
  equippedAnimeId: string | null;
  task: string;
  modes: Mode[];
  anime: AnimePreset[];
  timer: TimerSettings;
  phaseGifs: Record<TimerPhase, string>;
  statsDate: string;
  completedFocusToday: number;
  focusMinutesToday: number;
}

export interface TimerRuntime {
  phase: TimerPhase;
  remainingMs: number;
  running: boolean;
  endsAt: number | null;
  completedInCycle: number;
}

export interface RpcStatus {
  connected: boolean;
}

export interface AppState extends PersistedState {
  timerRuntime: TimerRuntime;
  rpcStatus: RpcStatus;
  screen: Screen;
  hydrated: boolean;
}

export interface PresenceButton {
  label: string;
  url: string;
}

export interface PresencePayload {
  details: string;
  state: string;
  activityType: ActivityKind;
  largeImage?: string;
  largeText?: string;
  smallImage?: string;
  smallText?: string;
  start?: number;
  end?: number;
  buttons: PresenceButton[];
}

export interface PresencePreview extends PresencePayload {
  header: string;
  headerKind: string;
  appName: string;
  timeLabel: string;
}
