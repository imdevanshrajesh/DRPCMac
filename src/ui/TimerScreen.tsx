import { DiscordPreview } from "./DiscordPreview";
import { ModeAnimeBar } from "./ModeAnimeBar";
import { isMacOS } from "../lib/platform";
import {
  activeClientId,
  currentMode,
  resetTimer,
  setAlwaysOnTop,
  setCompactMode,
  setScreen,
  setTask,
  skipPhase,
  switchPhase,
  toggleTimer,
  useAppState,
} from "../store";
import { durationForPhase, formatTime, PHASE_COLORS } from "../timer/engine";
import type { PresencePreview, TimerPhase } from "../types";

const PHASES: { id: TimerPhase; label: string }[] = [
  { id: "focus", label: "Pomodoro" },
  { id: "shortBreak", label: "Short" },
  { id: "longBreak", label: "Long" },
];

export function TimerScreen({ preview }: { preview: PresencePreview }) {
  const state = useAppState();
  const mode = currentMode();
  const clientId = activeClientId();
  const isMac = isMacOS();
  const bg = PHASE_COLORS[state.timerRuntime.phase] ?? mode.color;
  const dots = Array.from({ length: state.timer.sessionsUntilLongBreak }, (_, i) => i);
  const filled =
    state.timerRuntime.phase === "longBreak"
      ? state.timer.sessionsUntilLongBreak
      : state.timerRuntime.completedInCycle;
  const total = durationForPhase(state.timerRuntime.phase, state.timer);
  const progress = Math.min(1, Math.max(0, 1 - state.timerRuntime.remainingMs / total));

  const statusText = !state.rpcEnabled
    ? "Off"
    : !clientId
      ? "No ID"
      : state.rpcStatus.connected
        ? "Live"
        : "Waiting";

  return (
    <div
      className={`flex min-h-full flex-col ${state.compactMode ? "compact" : ""}`}
      style={{ ["--focus-bg" as string]: bg }}
    >
      <header
        data-tauri-drag-region
        className={`flex items-center justify-between py-2.5 pr-5 ${isMac ? "pl-20" : "pl-5"}`}
      >
        <h1
          data-tauri-drag-region
          className="min-w-0 truncate text-lg font-extrabold tracking-wide"
        >
          {preview.appName}
        </h1>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/80">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              state.rpcStatus.connected && state.rpcEnabled && clientId
                ? "bg-emerald-300"
                : !clientId && state.rpcEnabled
                  ? "bg-amber-300"
                  : "bg-white/40"
            }`}
          />
          <button
            type="button"
            className="hover:underline"
            title={!clientId ? "Add a Discord Application ID in Settings" : "Discord RPC status"}
            onClick={() => {
              if (!clientId) setScreen("settings");
            }}
          >
            {statusText}
          </button>
          <IconToggle
            label={state.alwaysOnTop ? "Unpin" : "Pin"}
            active={state.alwaysOnTop}
            onClick={() => setAlwaysOnTop(!state.alwaysOnTop)}
          />
          <IconToggle
            label={state.compactMode ? "Full" : "Mini"}
            active={state.compactMode}
            onClick={() => setCompactMode(!state.compactMode)}
          />
        </div>
      </header>

      <ModeAnimeBar />

      <div className="relative mx-5 mt-4 overflow-hidden rounded-3xl bg-black/15 px-4 pt-5 pb-6 text-center">
        {preview.largeImage ? (
          <img
            src={preview.largeImage}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 to-black/35" />
        <div className="relative">
          <div className="mb-4 flex justify-center gap-1">
            {PHASES.map((phase) => {
              const active = state.timerRuntime.phase === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  className={`rounded-full px-3 py-1.5 text-sm font-bold ${
                    active ? "bg-white/25" : "text-white/80 hover:bg-white/10"
                  }`}
                  onClick={() => switchPhase(phase.id)}
                >
                  {phase.label}
                </button>
              );
            })}
          </div>

          <div className="relative mx-auto mb-1 grid h-[210px] w-[210px] place-items-center">
            <svg viewBox="0 0 240 240" className="pointer-events-none absolute inset-0 -rotate-90">
              <circle
                cx="120"
                cy="120"
                r="104"
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="10"
              />
              <circle
                cx="120"
                cy="120"
                r="104"
                fill="none"
                stroke="white"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 104}
                strokeDashoffset={2 * Math.PI * 104 * (1 - progress)}
              />
            </svg>
            <div className="timer-digits pointer-events-none">
              {formatTime(state.timerRuntime.remainingMs)}
            </div>
          </div>

          <button type="button" className="primary-btn mt-4" onClick={toggleTimer}>
            {state.timerRuntime.running ? "PAUSE" : "START"}
          </button>

          <div className="mt-4 flex justify-center gap-5 text-sm font-bold text-white/85">
            <button type="button" onClick={resetTimer}>
              Reset
            </button>
            <button type="button" onClick={skipPhase}>
              Skip
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 pt-4">
        <input
          className="ghost-field text-center"
          value={state.task}
          onChange={(event) => setTask(event.target.value)}
          placeholder="What are you working on?"
        />
        <div className="mt-3 flex items-center justify-between text-sm text-white/85">
          <div className="flex gap-1.5">
            {dots.map((dot) => (
              <span
                key={dot}
                className={`h-2.5 w-2.5 rounded-full ${
                  dot < filled ? "bg-white" : "bg-white/30"
                }`}
              />
            ))}
          </div>
          <span>
            {state.completedFocusToday} today · {state.focusMinutesToday} min
          </span>
        </div>
      </div>

      {!state.compactMode ? (
        <div className="mt-4 px-5">
          <DiscordPreview preview={preview} />
        </div>
      ) : null}

      <nav className="mt-auto flex justify-between px-8 py-5 text-sm font-extrabold tracking-wide text-white/90">
        <button type="button" onClick={() => setScreen("library")}>
          Library
        </button>
        <button type="button" onClick={() => setScreen("settings")}>
          Settings
        </button>
      </nav>
    </div>
  );
}

function IconToggle({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`rounded-full px-2 py-1 ${active ? "bg-white/25" : "bg-white/10"}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
