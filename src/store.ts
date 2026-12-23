import { useSyncExternalStore } from "react";
import { defaultPersisted, defaultRuntime, mergePersisted, todayStamp } from "./defaults";
import {
  durationForPhase,
  formatTime,
  nextAfterComplete,
  phaseLabel,
} from "./timer/engine";
import { chime, notify } from "./lib/notify";
import type {
  AnimePreset,
  AppState,
  Mode,
  PersistedState,
  Screen,
  TimerPhase,
  TimerSettings,
} from "./types";

type Listener = () => void;

const EMPTY_MODE: Mode = {
  id: "",
  label: "Focus",
  color: "#ba4949",
  activityType: "playing",
  gifUrl: "",
  clientId: "",
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let persistImpl: ((data: PersistedState) => void) | null = null;

let state: AppState = {
  ...defaultPersisted(),
  timerRuntime: defaultRuntime(),
  rpcStatus: { connected: false },
  screen: "timer",
  hydrated: false,
};

const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

export function persistedFrom(current: AppState): PersistedState {
  return {
    setupComplete: current.setupComplete,
    clientId: current.clientId,
    rpcEnabled: current.rpcEnabled,
    startAtLogin: current.startAtLogin,
    alwaysOnTop: current.alwaysOnTop,
    compactMode: current.compactMode,
    currentModeId: current.currentModeId,
    equippedAnimeId: current.equippedAnimeId,
    task: current.task,
    modes: current.modes,
    anime: current.anime,
    timer: current.timer,
    phaseGifs: current.phaseGifs,
    statsDate: current.statsDate,
    completedFocusToday: current.completedFocusToday,
    focusMinutesToday: current.focusMinutesToday,
  };
}

function schedulePersist() {
  if (!state.hydrated || !persistImpl) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistImpl?.(persistedFrom(state));
  }, 250);
}

export function flushPersist() {
  if (!state.hydrated || !persistImpl) return;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  persistImpl(persistedFrom(state));
}

function setState(next: AppState, persist = true) {
  state = rolloverStats(next);
  if (persist) schedulePersist();
  emit();
}

function patch(partial: Partial<AppState>, persist = true) {
  setState({ ...state, ...partial }, persist);
}

function rolloverStats(current: AppState): AppState {
  const today = todayStamp();
  if (current.statsDate === today) return current;
  return {
    ...current,
    statsDate: today,
    completedFocusToday: 0,
    focusMinutesToday: 0,
  };
}

export function getState(): AppState {
  return state;
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export function setPersistHandler(handler: ((data: PersistedState) => void) | null) {
  persistImpl = handler;
  if (!handler && persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
}

export function hydrate(raw: unknown) {
  const persisted = mergePersisted(raw);
  setState(
    {
      ...persisted,
      timerRuntime: defaultRuntime(persisted.timer),
      rpcStatus: { connected: false },
      screen: "timer",
      hydrated: true,
    },
    false,
  );
}

export function setScreen(screen: Screen) {
  patch({ screen }, false);
}

export function setTask(task: string) {
  patch({ task });
}

export function setClientId(clientId: string) {
  patch({ clientId });
}

export function setRpcEnabled(rpcEnabled: boolean) {
  patch({ rpcEnabled });
}

export function setStartAtLogin(startAtLogin: boolean) {
  patch({ startAtLogin });
}

export function setAlwaysOnTop(alwaysOnTop: boolean) {
  patch({ alwaysOnTop });
}

export function setCompactMode(compactMode: boolean) {
  patch({ compactMode });
}

export function setSetupComplete(setupComplete: boolean) {
  patch({ setupComplete });
}

export function setRpcStatus(connected: boolean) {
  setState({ ...state, rpcStatus: { connected } }, false);
}

export function updateTimerSettings(partial: Partial<TimerSettings>) {
  const timer = { ...state.timer, ...partial };
  const remainingMs = state.timerRuntime.running
    ? state.timerRuntime.remainingMs
    : durationForPhase(state.timerRuntime.phase, timer);
  setState({
    ...state,
    timer,
    timerRuntime: {
      ...state.timerRuntime,
      remainingMs,
      endsAt: state.timerRuntime.running ? Date.now() + remainingMs : null,
    },
  });
}

export function currentMode(): Mode {
  return state.modes.find((mode) => mode.id === state.currentModeId) ?? state.modes[0] ?? EMPTY_MODE;
}

export function activeClientId(): string {
  return (currentMode().clientId || state.clientId).trim();
}

export function equippedAnime(): AnimePreset | null {
  if (!state.equippedAnimeId) return null;
  return state.anime.find((item) => item.id === state.equippedAnimeId) ?? null;
}

export function setMode(modeId: string) {
  const next = state.modes.find((mode) => mode.id === modeId);
  if (!next) return;
  const prev = currentMode();
  const shouldApplyDefaultTask =
    !state.task.trim() || (prev.defaultTask && state.task === prev.defaultTask);
  patch({
    currentModeId: modeId,
    task: shouldApplyDefaultTask ? next.defaultTask ?? "" : state.task,
  });
}

export function createProfileId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function addProfile(
  input: Omit<Mode, "id"> & { id?: string },
  activate = true,
): Mode {
  const prev = currentMode();
  const profile: Mode = {
    id: input.id || createProfileId(),
    label: input.label.trim() || "Focus",
    color: input.color || "#ba4949",
    activityType: input.activityType || "playing",
    gifUrl: input.gifUrl.trim(),
    clientId: input.clientId.trim(),
    defaultTask: input.defaultTask?.trim() || undefined,
  };
  const modes = [...state.modes, profile];
  const shouldApplyDefaultTask =
    activate &&
    profile.defaultTask &&
    (!state.task.trim() || (prev.defaultTask && state.task === prev.defaultTask));
  const nextTask = shouldApplyDefaultTask ? (profile.defaultTask ?? "") : state.task;
  setState({
    ...state,
    setupComplete: true,
    modes,
    currentModeId: activate ? profile.id : state.currentModeId || profile.id,
    task: nextTask,
  });
  return profile;
}

export function completeSetup(
  input: Omit<Mode, "id"> & { id?: string },
  timerOverrides?: Partial<TimerSettings>,
): Mode {
  const timer = timerOverrides ? { ...state.timer, ...timerOverrides } : state.timer;
  const profile: Mode = {
    id: input.id || createProfileId(),
    label: input.label.trim() || "Focus",
    color: input.color || "#ba4949",
    activityType: input.activityType || "playing",
    gifUrl: input.gifUrl.trim(),
    clientId: input.clientId.trim(),
    defaultTask: input.defaultTask?.trim() || undefined,
  };
  const existingIdx = state.modes.findIndex((m) => m.id === profile.id);
  const modes =
    existingIdx >= 0
      ? state.modes.map((m, idx) => (idx === existingIdx ? profile : m))
      : [...state.modes, profile];
  const remainingMs = state.timerRuntime.running
    ? state.timerRuntime.remainingMs
    : durationForPhase(state.timerRuntime.phase, timer);

  setState({
    ...state,
    setupComplete: true,
    modes,
    currentModeId: profile.id,
    task: profile.defaultTask ?? state.task,
    timer,
    timerRuntime: {
      ...state.timerRuntime,
      remainingMs,
    },
  });
  return profile;
}

export function deleteProfile(modeId: string) {
  const modes = state.modes.filter((mode) => mode.id !== modeId);
  const nextCurrent =
    state.currentModeId === modeId ? (modes[0]?.id ?? "") : state.currentModeId;
  setState({
    ...state,
    modes,
    currentModeId: nextCurrent,
    setupComplete: modes.length > 0 ? state.setupComplete : false,
  });
}

export function renameMode(modeId: string, label: string) {
  updateMode(modeId, { label });
}

export function updateMode(modeId: string, partial: Partial<Mode>) {
  patch({
    modes: state.modes.map((mode) => (mode.id === modeId ? { ...mode, ...partial } : mode)),
  });
}

export function setPhaseGif(phase: TimerPhase, gifUrl: string) {
  patch({
    phaseGifs: { ...state.phaseGifs, [phase]: gifUrl },
  });
}

export function equipAnime(id: string | null) {
  patch({ equippedAnimeId: id });
}

export function upsertAnime(preset: AnimePreset, equip = false) {
  const exists = state.anime.some((item) => item.id === preset.id);
  const anime = exists
    ? state.anime.map((item) => (item.id === preset.id ? preset : item))
    : [preset, ...state.anime];
  setState({
    ...state,
    anime,
    equippedAnimeId: equip ? preset.id : state.equippedAnimeId,
  });
}

export function removeAnime(id: string) {
  setState({
    ...state,
    anime: state.anime.filter((item) => item.id !== id),
    equippedAnimeId: state.equippedAnimeId === id ? null : state.equippedAnimeId,
  });
}

export function switchPhase(phase: TimerPhase) {
  const remainingMs = durationForPhase(phase, state.timer);
  setState({
    ...state,
    timerRuntime: {
      ...state.timerRuntime,
      phase,
      remainingMs,
      running: false,
      endsAt: null,
    },
  });
}

export function startTimer() {
  const remainingMs =
    state.timerRuntime.remainingMs > 0
      ? state.timerRuntime.remainingMs
      : durationForPhase(state.timerRuntime.phase, state.timer);
  setState({
    ...state,
    timerRuntime: {
      ...state.timerRuntime,
      remainingMs,
      running: true,
      endsAt: Date.now() + remainingMs,
    },
  });
}

export function pauseTimer() {
  if (!state.timerRuntime.running) return;
  const remainingMs = state.timerRuntime.endsAt
    ? Math.max(0, state.timerRuntime.endsAt - Date.now())
    : state.timerRuntime.remainingMs;
  setState({
    ...state,
    timerRuntime: {
      ...state.timerRuntime,
      remainingMs,
      running: false,
      endsAt: Date.now(),
    },
  });
}

export function toggleTimer() {
  if (state.timerRuntime.running) pauseTimer();
  else startTimer();
}

export function resetTimer() {
  const remainingMs = durationForPhase(state.timerRuntime.phase, state.timer);
  setState({
    ...state,
    timerRuntime: {
      ...state.timerRuntime,
      remainingMs,
      running: false,
      endsAt: null,
    },
  });
}

export function tickTimer(now = Date.now()) {
  if (!state.timerRuntime.running || !state.timerRuntime.endsAt) return;
  const remainingMs = state.timerRuntime.endsAt - now;
  if (remainingMs <= 0) {
    completePhase();
    return;
  }
  setState(
    {
      ...state,
      timerRuntime: { ...state.timerRuntime, remainingMs },
    },
    false,
  );
}

export function skipPhase() {
  completePhase(true);
}

function completePhase(skipped = false) {
  const { phase, completedInCycle } = state.timerRuntime;
  const next = nextAfterComplete(phase, completedInCycle, state.timer.sessionsUntilLongBreak);
  const remainingMs = durationForPhase(next.phase, state.timer);
  const focusCompleted = phase === "focus";
  const completedFocusToday = focusCompleted
    ? state.completedFocusToday + 1
    : state.completedFocusToday;
  const focusMinutesToday = focusCompleted
    ? state.focusMinutesToday + state.timer.focusMinutes
    : state.focusMinutesToday;

  setState({
    ...state,
    completedFocusToday,
    focusMinutesToday,
    timerRuntime: {
      phase: next.phase,
      completedInCycle: next.completedInCycle,
      remainingMs,
      running: state.timer.autoStartNext,
      endsAt: state.timer.autoStartNext ? Date.now() + remainingMs : null,
    },
  });

  const title = skipped ? "Session skipped" : "Session complete";
  const body = `${phaseLabel(phase)} finished. Next: ${phaseLabel(next.phase)}.`;
  void notify(title, body);
  if (state.timer.soundEnabled) chime();
}

export function trayTooltip(): string {
  const label = phaseLabel(state.timerRuntime.phase);
  const time = formatTime(state.timerRuntime.remainingMs);
  if (state.timerRuntime.running) return `${label} • ${time}`;
  if (state.timerRuntime.endsAt) return `Paused • ${time}`;
  return `Focus • ${label}`;
}
