import { openUrl } from "@tauri-apps/plugin-opener";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import {
  currentMode,
  renameMode,
  setAlwaysOnTop,
  setCompactMode,
  setPhaseGif,
  setRpcEnabled,
  setScreen,
  setStartAtLogin,
  updateMode,
  updateTimerSettings,
  useAppState,
} from "../store";
import { droppedHttpUrl } from "../media";
import type { TimerPhase } from "../types";

export function SettingsScreen() {
  const state = useAppState();
  const mode = currentMode();

  async function toggleAutostart(next: boolean) {
    try {
      if (next) await enable();
      else await disable();
      setStartAtLogin(await isEnabled());
    } catch {
      setStartAtLogin(next);
    }
  }

  return (
    <div className="no-drag flex min-h-full flex-col px-5 pb-6">
      <header className="mb-4 flex items-center justify-between pt-1 pr-1 pl-16">
        <button type="button" className="font-bold" onClick={() => setScreen("timer")}>
          ← Timer
        </button>
        <h1 className="text-lg font-extrabold">Settings</h1>
        <span />
      </header>

      <section className="panel space-y-3 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
          Discord
        </h2>
        <Toggle
          label="Rich Presence on"
          checked={state.rpcEnabled}
          onChange={setRpcEnabled}
        />
        <p className="text-xs leading-5 text-white/75">
          Each mode uses its own Discord application. Discord shows that app’s name as
          Playing / Watching. Switch modes to change the name. The Discord Mac app must be running.
        </p>
        {state.modes.map((item) => (
          <label key={item.id} className="block text-xs font-bold text-white/70">
            {item.label} application ID
            {item.id === mode.id ? " · active" : ""}
            <input
              className="ghost-field mt-1 font-mono text-[13px]"
              value={item.clientId}
              onChange={(event) => updateMode(item.id, { clientId: event.target.value.trim() })}
              placeholder="Application ID"
            />
          </label>
        ))}
        <button
          type="button"
          className="text-sm font-bold underline"
          onClick={() => {
            void openUrl("https://discord.com/developers/applications");
          }}
        >
          Open Developer Portal
        </button>
      </section>

      <section className="panel mt-3 space-y-3 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
          Window
        </h2>
        <Toggle
          label="Always on top"
          checked={state.alwaysOnTop}
          onChange={setAlwaysOnTop}
        />
        <Toggle
          label="Compact timer"
          checked={state.compactMode}
          onChange={setCompactMode}
        />
        <Toggle label="Start at login" checked={state.startAtLogin} onChange={toggleAutostart} />
        <p className="text-xs text-white/70">
          Drag anywhere on empty space to move the window. Buttons and fields stay clickable.
        </p>
      </section>

      <section className="panel mt-3 space-y-3 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
          Timer
        </h2>
        <NumberField
          label="Focus minutes"
          value={state.timer.focusMinutes}
          onChange={(focusMinutes) => updateTimerSettings({ focusMinutes })}
        />
        <NumberField
          label="Short break"
          value={state.timer.shortBreakMinutes}
          onChange={(shortBreakMinutes) => updateTimerSettings({ shortBreakMinutes })}
        />
        <NumberField
          label="Long break"
          value={state.timer.longBreakMinutes}
          onChange={(longBreakMinutes) => updateTimerSettings({ longBreakMinutes })}
        />
        <NumberField
          label="Sessions until long break"
          value={state.timer.sessionsUntilLongBreak}
          onChange={(sessionsUntilLongBreak) =>
            updateTimerSettings({ sessionsUntilLongBreak: Math.max(1, sessionsUntilLongBreak) })
          }
        />
        <Toggle
          label="Auto-start next session"
          checked={state.timer.autoStartNext}
          onChange={(autoStartNext) => updateTimerSettings({ autoStartNext })}
        />
        <Toggle
          label="Sound"
          checked={state.timer.soundEnabled}
          onChange={(soundEnabled) => updateTimerSettings({ soundEnabled })}
        />
      </section>

      <section className="panel mt-3 space-y-4 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
          Activity GIFs
        </h2>
        <p className="text-xs text-white/70">
          Each mode and break has an animated image on Discord. Paste an HTTPS GIF URL or drop one
          onto the preview.
        </p>
        {state.modes.map((item) => (
          <GifField
            key={item.id}
            label={item.id === mode.id ? `${item.label} (active)` : item.label}
            name={item.label}
            url={item.gifUrl}
            onName={(label) => renameMode(item.id, label)}
            onUrl={(gifUrl) => updateMode(item.id, { gifUrl })}
          />
        ))}
        {(["shortBreak", "longBreak"] as TimerPhase[]).map((phase) => (
          <GifField
            key={phase}
            label={phase === "shortBreak" ? "Short break GIF" : "Long break GIF"}
            url={state.phaseGifs[phase]}
            onUrl={(gifUrl) => setPhaseGif(phase, gifUrl)}
          />
        ))}
      </section>
    </div>
  );
}

function GifField({
  label,
  name,
  url,
  onName,
  onUrl,
}: {
  label: string;
  name?: string;
  url: string;
  onName?: (value: string) => void;
  onUrl: (value: string) => void;
}) {
  return (
    <div
      className="rounded-xl bg-white/5 p-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const dropped = droppedHttpUrl(event);
        if (dropped) onUrl(dropped);
      }}
    >
      {onName ? (
        <input
          className="ghost-field mb-2"
          value={name}
          onChange={(event) => onName(event.target.value)}
        />
      ) : (
        <p className="mb-2 text-xs font-bold text-white/70">{label}</p>
      )}
      <div className="flex items-center gap-3">
        {url ? (
          <img src={url} alt="" className="gif-thumb h-12 w-12 rounded-lg" />
        ) : (
          <div className="h-12 w-12 rounded-lg bg-black/20" />
        )}
        <input
          className="ghost-field text-xs"
          value={url}
          onChange={(event) => onUrl(event.target.value.trim())}
          placeholder="https://…gif"
        />
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-bold">
      {label}
      <input
        type="number"
        min={1}
        className="ghost-field w-20 text-center"
        value={value}
        onChange={(event) => onChange(Number(event.target.value) || 1)}
      />
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-bold">
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
