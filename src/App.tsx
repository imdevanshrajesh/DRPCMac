import { useEffect, useMemo } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isEnabled } from "@tauri-apps/plugin-autostart";
import { LibraryScreen } from "./ui/LibraryScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { SetupScreen } from "./ui/SetupScreen";
import { TimerScreen } from "./ui/TimerScreen";
import {
  activeClientId,
  currentMode,
  equippedAnime,
  getState,
  hydrate,
  setPersistHandler,
  setRpcEnabled,
  setRpcStatus,
  setScreen,
  setStartAtLogin,
  skipPhase,
  tickTimer,
  toggleTimer,
  trayTooltip,
  useAppState,
} from "./store";
import {
  clearActivity,
  connectRpc,
  disconnectRpc,
  loadStore,
  saveStore,
  setActivity,
  updateTray,
} from "./lib/rpc";
import { mapPresence } from "./presence/mapPresence";
import { PHASE_COLORS } from "./timer/engine";

const INTERACTIVE_SELECTOR =
  "button, input, textarea, select, a, label, [role='button'], [data-no-drag]";

export default function App() {
  const state = useAppState();
  const mode = currentMode();
  const anime = equippedAnime();
  const preview = useMemo(
    () =>
      mapPresence({
        mode,
        anime,
        task: state.task,
        timer: state.timerRuntime,
        phaseGifs: state.phaseGifs,
      }),
    [mode, anime, state.task, state.timerRuntime, state.phaseGifs],
  );
  const bg = PHASE_COLORS[state.timerRuntime.phase] ?? mode.color;
  const clientId = activeClientId();
  const needsSetup = state.hydrated && (!state.setupComplete || state.modes.length === 0);

  useEffect(() => {
    setPersistHandler((data) => {
      void saveStore(data);
    });
    void (async () => {
      try {
        hydrate(await loadStore());
      } catch {
        hydrate({});
      }
      try {
        setStartAtLogin(await isEnabled());
      } catch {
        // Autostart plugin is unavailable in the browser preview.
      }
    })();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => tickTimer(), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (needsSetup) return;
      event.preventDefault();
      toggleTimer();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [needsSetup]);

  useEffect(() => {
    let unlistenStatus: (() => void) | undefined;
    let unlistenTray: (() => void) | undefined;
    void listen<{ connected: boolean }>("rpc-status", (event) => {
      setRpcStatus(event.payload.connected);
    }).then((fn) => {
      unlistenStatus = fn;
    });
    void listen<{ action: string }>("tray-action", (event) => {
      if (event.payload.action === "start-pause") toggleTimer();
      if (event.payload.action === "skip") skipPhase();
      if (event.payload.action === "toggle-rpc") setRpcEnabled(!getState().rpcEnabled);
    }).then((fn) => {
      unlistenTray = fn;
    });
    return () => {
      unlistenStatus?.();
      unlistenTray?.();
    };
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    if (!clientId || !state.rpcEnabled || needsSetup) {
      void disconnectRpc();
      return;
    }
    void connectRpc(clientId);
  }, [state.hydrated, clientId, state.rpcEnabled, needsSetup]);

  const rpcSignature = [
    preview.details,
    preview.state,
    preview.activityType,
    preview.largeImage ?? "",
    preview.largeText ?? "",
    preview.smallImage ?? "",
    preview.smallText ?? "",
    String(preview.start ?? ""),
    String(preview.end ?? ""),
    preview.buttons.map((button) => `${button.label}|${button.url}`).join(","),
    String(state.rpcEnabled),
    clientId,
    String(state.hydrated),
    String(needsSetup),
  ].join("\0");

  useEffect(() => {
    if (!state.hydrated) return;
    const handle = window.setTimeout(() => {
      if (!state.rpcEnabled || !clientId || needsSetup) {
        void clearActivity();
        return;
      }
      void setActivity(preview);
    }, 400);
    return () => window.clearTimeout(handle);
  }, [rpcSignature]);

  useEffect(() => {
    if (!state.hydrated) return;
    void updateTray(state.timerRuntime.running, state.rpcEnabled, trayTooltip());
  }, [
    state.hydrated,
    state.timerRuntime.running,
    state.timerRuntime.remainingMs,
    state.rpcEnabled,
  ]);

  useEffect(() => {
    if (!state.hydrated) return;
    void getCurrentWindow()
      .setAlwaysOnTop(state.alwaysOnTop)
      .catch(() => undefined);
  }, [state.hydrated, state.alwaysOnTop]);

  useEffect(() => {
    if (!state.hydrated) return;
    const size = state.compactMode
      ? new LogicalSize(380, 560)
      : new LogicalSize(400, 720);
    void getCurrentWindow()
      .setSize(size)
      .catch(() => undefined);
  }, [state.hydrated, state.compactMode]);

  function handleMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.detail !== 1) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.closest(INTERACTIVE_SELECTOR)) return;
    void getCurrentWindow()
      .startDragging()
      .catch(() => undefined);
  }

  let screen = <TimerScreen preview={preview} />;
  if (needsSetup) screen = <SetupScreen onDone={() => setScreen("timer")} />;
  else if (state.screen === "library") screen = <LibraryScreen />;
  else if (state.screen === "settings") screen = <SettingsScreen />;

  return (
    <div
      className="app-shell"
      style={{ ["--focus-bg" as string]: bg }}
      onMouseDown={handleMouseDown}
    >
      {state.hydrated ? screen : <div className="px-6 pt-10 text-sm text-white/80">Loading…</div>}
    </div>
  );
}
