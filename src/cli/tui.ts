import { defaultRuntime, todayStamp } from "../defaults";
import { mapPresence } from "../presence/mapPresence";
import {
  durationForPhase,
  formatTime,
  nextAfterComplete,
  phaseLabel,
} from "../timer/engine";
import type { Mode, PersistedState, TimerPhase, TimerRuntime } from "../types";
import { DiscordRpcClient } from "./discordIpc";
import {
  runAnimePrompt,
  runProfileManager,
  runSetupWizard,
  runTaskPrompt,
  runTimerSettingsPrompt,
} from "./prompts";
import { loadCliPersisted, saveCliPersisted } from "./store";
import { runCliUninstall } from "./uninstall";

const EMPTY_MODE: Mode = {
  id: "",
  label: "Focus",
  color: "#ba4949",
  activityType: "playing",
  gifUrl: "",
  clientId: "",
};

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
};

function c(code: string, text: string): string {
  if (process.env.NO_COLOR) return text;
  return `${code}${text}${ANSI.reset}`;
}

function progressBar(fraction: number, width = 28): string {
  const clamped = Math.min(1, Math.max(0, fraction));
  const filled = Math.round(clamped * width);
  const empty = Math.max(0, width - filled);
  return `[${"█".repeat(filled)}${"░".repeat(empty)}] ${Math.round(clamped * 100)}%`;
}

export async function runTerminalApp(storePath: string): Promise<void> {
  let state: PersistedState = loadCliPersisted(storePath);
  if (!state.setupComplete || state.modes.length === 0) {
    state = await runSetupWizard(state, storePath);
    saveCliPersisted(storePath, state);
  }

  let runtime: TimerRuntime = defaultRuntime(state.timer);
  let rpcConnected = false;
  let promptActive = false;
  let exiting = false;
  let lastNotice = "";

  const rpc = new DiscordRpcClient((connected) => {
    rpcConnected = connected;
    if (!promptActive && !exiting) render();
  });

  function activeProfile(): Mode {
    return state.modes.find((m) => m.id === state.currentModeId) ?? state.modes[0] ?? EMPTY_MODE;
  }

  function activeClientId(): string {
    return (activeProfile().clientId || state.clientId).trim();
  }

  function equippedAnime() {
    if (!state.equippedAnimeId) return null;
    return state.anime.find((a) => a.id === state.equippedAnimeId) ?? null;
  }

  function syncRpcConnection() {
    const clientId = activeClientId();
    if (!state.rpcEnabled || !clientId) {
      rpc.disconnect();
      return;
    }
    rpc.connect(clientId);
  }

  function syncPresence() {
    const clientId = activeClientId();
    if (!state.rpcEnabled || !clientId) {
      rpc.clearActivity();
      return;
    }
    const preview = mapPresence({
      mode: activeProfile(),
      anime: equippedAnime(),
      task: state.task,
      timer: runtime,
      phaseGifs: state.phaseGifs,
    });
    rpc.setActivity(preview);
  }

  function persist() {
    const today = todayStamp();
    if (state.statsDate !== today) {
      state = {
        ...state,
        statsDate: today,
        completedFocusToday: 0,
        focusMinutesToday: 0,
      };
    }
    saveCliPersisted(storePath, state);
  }

  function completePhase(skipped = false) {
    const next = nextAfterComplete(
      runtime.phase,
      runtime.completedInCycle,
      state.timer.sessionsUntilLongBreak,
    );
    const remainingMs = durationForPhase(next.phase, state.timer);
    if (runtime.phase === "focus") {
      state = {
        ...state,
        completedFocusToday: state.completedFocusToday + 1,
        focusMinutesToday: state.focusMinutesToday + state.timer.focusMinutes,
      };
    }
    runtime = {
      phase: next.phase,
      completedInCycle: next.completedInCycle,
      remainingMs,
      running: state.timer.autoStartNext,
      endsAt: state.timer.autoStartNext ? Date.now() + remainingMs : null,
    };
    lastNotice = `${skipped ? "Skipped" : "Finished"} ${phaseLabel(runtime.phase)} -> Next: ${phaseLabel(next.phase)}`;
    if (state.timer.soundEnabled) {
      process.stdout.write("\x07");
    }
    persist();
    syncPresence();
  }

  function switchPhase(phase: TimerPhase) {
    runtime = {
      ...runtime,
      phase,
      remainingMs: durationForPhase(phase, state.timer),
      running: false,
      endsAt: null,
    };
    syncPresence();
  }

  function toggleTimer() {
    if (runtime.running) {
      const remainingMs = runtime.endsAt
        ? Math.max(0, runtime.endsAt - Date.now())
        : runtime.remainingMs;
      runtime = { ...runtime, remainingMs, running: false, endsAt: Date.now() };
    } else {
      const remainingMs =
        runtime.remainingMs > 0
          ? runtime.remainingMs
          : durationForPhase(runtime.phase, state.timer);
      runtime = {
        ...runtime,
        remainingMs,
        running: true,
        endsAt: Date.now() + remainingMs,
      };
    }
    syncPresence();
  }

  function resetTimer() {
    runtime = {
      ...runtime,
      remainingMs: durationForPhase(runtime.phase, state.timer),
      running: false,
      endsAt: null,
    };
    syncPresence();
  }

  function render() {
    if (promptActive || exiting) return;
    const mode = activeProfile();
    const anime = equippedAnime();
    const clientId = activeClientId();
    const preview = mapPresence({
      mode,
      anime,
      task: state.task,
      timer: runtime,
      phaseGifs: state.phaseGifs,
    });
    const total = durationForPhase(runtime.phase, state.timer);
    const pct = 1 - runtime.remainingMs / total;

    const rpcBadge = !state.rpcEnabled
      ? c(ANSI.dim, "○ RPC OFF")
      : !clientId
        ? c(ANSI.yellow, "○ NO DISCORD ID")
        : rpcConnected
          ? c(ANSI.green, "● DISCORD LIVE")
          : c(ANSI.yellow, "○ WAITING FOR DISCORD");

    const statusBadge = runtime.running
      ? c(ANSI.green, "RUNNING")
      : runtime.endsAt
        ? c(ANSI.yellow, "PAUSED")
        : c(ANSI.cyan, "READY");

    const lines: string[] = [
      c(ANSI.bold + ANSI.cyan, "FOCUS · TERMINAL EDITION") + "   " + rpcBadge,
      c(ANSI.dim, `Config: ${storePath}`),
      "",
      `${c(ANSI.bold, "Profile:")} ${c(ANSI.magenta, mode.label)} (${mode.activityType})  ` +
        c(ANSI.dim, clientId ? `ID ${clientId}` : "No ID"),
      `${c(ANSI.bold, "Phase:")}   ` +
        (["focus", "shortBreak", "longBreak"] as TimerPhase[])
          .map((p, i) => {
            const lbl = `[${i + 1}] ${phaseLabel(p)}`;
            return p === runtime.phase ? c(ANSI.bold + ANSI.cyan, lbl) : c(ANSI.dim, lbl);
          })
          .join("   "),
      "",
      `  ${c(ANSI.bold, formatTime(runtime.remainingMs))}   ${statusBadge}`,
      `  ${progressBar(pct)}`,
      "",
      `${c(ANSI.bold, "Task:")}    ${state.task || c(ANSI.dim, "(none)")}`,
      `${c(ANSI.bold, "Anime:")}   ${anime ? `${anime.name}${anime.note ? ` · ${anime.note}` : ""}` : c(ANSI.dim, "(none)")}`,
      `${c(ANSI.bold, "Today:")}   ${state.completedFocusToday} sessions · ${state.focusMinutesToday} min`,
      "",
      c(ANSI.dim, "─── Discord Preview ────────────────────────────────"),
      `  ${c(ANSI.bold, preview.header)}`,
      `  ${preview.details}`,
      `  ${c(ANSI.dim, preview.state)}`,
      c(ANSI.dim, "────────────────────────────────────────────────────"),
    ];

    if (lastNotice) {
      lines.push(c(ANSI.yellow, `Notice: ${lastNotice}`));
    }

    lines.push(
      "",
      c(
        ANSI.dim,
        "[Space/s] Start/Pause  [r] Reset  [n] Skip  [1/2/3] Phase",
      ),
      c(
        ANSI.dim,
        "[p] Profiles  [t] Task  [a] Anime  [d] Toggle RPC  [c] Timer  [w] Setup  [u] Uninstall  [q] Quit",
      ),
    );

    process.stdout.write(`\x1b[2J\x1b[H${lines.join("\n")}\n`);
  }

  function enableRawMode() {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }
    process.stdout.write(ANSI.hideCursor);
  }

  function disableRawMode() {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdout.write(ANSI.showCursor);
  }

  function cleanupAndExit(code = 0) {
    if (exiting) return;
    exiting = true;
    clearInterval(tickHandle);
    persist();
    rpc.shutdown();
    disableRawMode();
    process.stdout.write("\nGoodbye.\n");
    process.exit(code);
  }

  async function withPrompt(fn: () => Promise<void>) {
    promptActive = true;
    disableRawMode();
    process.stdin.pause();
    try {
      await fn();
    } finally {
      persist();
      syncRpcConnection();
      syncPresence();
      promptActive = false;
      enableRawMode();
      render();
    }
  }

  syncRpcConnection();
  syncPresence();
  enableRawMode();
  render();

  let lastRenderedSec = Math.ceil(runtime.remainingMs / 1000);
  const tickHandle = setInterval(() => {
    if (!runtime.running || !runtime.endsAt) return;
    const remainingMs = runtime.endsAt - Date.now();
    if (remainingMs <= 0) {
      completePhase();
      lastRenderedSec = Math.ceil(runtime.remainingMs / 1000);
      render();
      return;
    }
    runtime = { ...runtime, remainingMs };
    const nextSec = Math.ceil(remainingMs / 1000);
    if (nextSec !== lastRenderedSec) {
      lastRenderedSec = nextSec;
      render();
    }
  }, 200);

  process.on("SIGINT", () => cleanupAndExit(0));
  process.on("SIGTERM", () => cleanupAndExit(0));

  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk: string) => {
    if (promptActive || exiting) return;
    const key = chunk;
    if (key === "\u0003" || key === "q" || key === "Q") {
      cleanupAndExit(0);
      return;
    }
    if (key === " " || key === "s" || key === "S") {
      toggleTimer();
      render();
      return;
    }
    if (key === "r" || key === "R") {
      resetTimer();
      render();
      return;
    }
    if (key === "n" || key === "N") {
      completePhase(true);
      render();
      return;
    }
    if (key === "1") {
      switchPhase("focus");
      render();
      return;
    }
    if (key === "2") {
      switchPhase("shortBreak");
      render();
      return;
    }
    if (key === "3") {
      switchPhase("longBreak");
      render();
      return;
    }
    if (key === "d" || key === "D") {
      state = { ...state, rpcEnabled: !state.rpcEnabled };
      persist();
      syncRpcConnection();
      syncPresence();
      render();
      return;
    }
    if (key === "p" || key === "P") {
      void withPrompt(async () => {
        state = await runProfileManager(state);
        if (!state.setupComplete || state.modes.length === 0) {
          state = await runSetupWizard(state, storePath);
        }
      });
      return;
    }
    if (key === "t" || key === "T") {
      void withPrompt(async () => {
        const task = await runTaskPrompt(state.task);
        state = { ...state, task };
      });
      return;
    }
    if (key === "a" || key === "A") {
      void withPrompt(async () => {
        state = await runAnimePrompt(state);
      });
      return;
    }
    if (key === "c" || key === "C") {
      void withPrompt(async () => {
        state = await runTimerSettingsPrompt(state);
        if (!runtime.running) {
          runtime = {
            ...runtime,
            remainingMs: durationForPhase(runtime.phase, state.timer),
          };
        }
      });
      return;
    }
    if (key === "w" || key === "W") {
      void withPrompt(async () => {
        state = await runSetupWizard(state, storePath);
        runtime = defaultRuntime(state.timer);
      });
      return;
    }
    if (key === "u" || key === "U") {
      promptActive = true;
      disableRawMode();
      process.stdin.pause();
      void runCliUninstall([], storePath)
        .then(({ executed }) => {
          if (executed) {
            exiting = true;
            clearInterval(tickHandle);
            rpc.shutdown();
            process.exit(0);
          }
          promptActive = false;
          enableRawMode();
          render();
        })
        .catch(() => {
          promptActive = false;
          enableRawMode();
          render();
        });
    }
  });
}
