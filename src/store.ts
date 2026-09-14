import { useSyncExternalStore } from "react";
import { defaultPersisted, defaultRuntime, mergePersisted, todayStamp } from "./defaults";
import {
  durationForPhase,
  formatTime,
  nextAfterComplete,
  phaseLabel,
} from "./timer/engine";
import { chime, notify } from "./lib/notify";
import type { AnimePreset, AppState, Mode, PersistedState, Screen, TimerPhase } from "./types";

type Listener = () => void;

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

function persistedFrom(current: AppState): PersistedState {
  return {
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

export function setPersistHandler(handler: (data: PersistedState) => void) {
  persistImpl = handler;
}

export function hydrate(raw: unknown) {
  const persisted = mergePersisted(raw);
  setState({
    ...persisted,
    timerRuntime: defaultRuntime(persisted.timer),
    rpcStatus: { connected: false },
    screen: "timer",
    hydrated: true,
  });
}

export function setScreen(screen: Screen) {
  patch({ screen });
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

export function setRpcStatus(connected: boolean) {
  setState({ ...state, rpcStatus: { connected } }, false);
}

export function updateTimerSettings(partial: Partial<AppState["timer"]>) {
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
  return state.modes.find((mode) => mode.id === state.currentModeId) ?? state.modes[0];
}

export function activeClientId(): string {
  return (currentMode().clientId || state.clientId).trim();
}

export function equippedAnime(): AnimePreset | null {
  if (!state.equippedAnimeId) return null;
  return state.anime.find((item) => item.id === state.equippedAnimeId) ?? null;
}

export function setMode(modeId: string) {
  if (!state.modes.some((mode) => mode.id === modeId)) return;
  patch({ currentModeId: modeId });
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
