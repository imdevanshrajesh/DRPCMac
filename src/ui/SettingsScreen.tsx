import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { isMacOS } from "../lib/platform";
import { getStorePath } from "../lib/rpc";
import {
  addProfile,
  currentMode,
  deleteProfile,
  setAlwaysOnTop,
  setCompactMode,
  setMode,
  setPhaseGif,
  setRpcEnabled,
  setScreen,
  setSetupComplete,
  setStartAtLogin,
  updateMode,
  updateTimerSettings,
  useAppState,
} from "../store";
import { droppedHttpUrl } from "../media";
import type { Mode, TimerPhase } from "../types";
import { ProfileModal, type ProfileDraft } from "./ProfileModal";
import { UninstallModal } from "./UninstallModal";

export function SettingsScreen() {
  const state = useAppState();
  const mode = currentMode();
  const isMac = isMacOS();
  const [storePath, setStorePath] = useState("");
  const [editingProfile, setEditingProfile] = useState<"create" | Mode | null>(null);
  const [showUninstall, setShowUninstall] = useState(false);

  useEffect(() => {
    void getStorePath()
      .then((path) => setStorePath(path))
      .catch(() => setStorePath(""));
  }, []);

  async function toggleAutostart(next: boolean) {
    try {
      if (next) await enable();
      else await disable();
      setStartAtLogin(await isEnabled());
    } catch {
      setStartAtLogin(next);
    }
  }

  function handleSaveProfile(draft: ProfileDraft) {
    if (draft.id) {
      updateMode(draft.id, {
        label: draft.label,
        clientId: draft.clientId,
        activityType: draft.activityType,
        color: draft.color,
        gifUrl: draft.gifUrl,
        defaultTask: draft.defaultTask || undefined,
      });
    } else {
      addProfile(
        {
          label: draft.label,
          clientId: draft.clientId,
          activityType: draft.activityType,
          color: draft.color,
          gifUrl: draft.gifUrl,
          defaultTask: draft.defaultTask || undefined,
        },
        true,
      );
    }
    setEditingProfile(null);
  }

  return (
    <div className="flex min-h-full flex-col px-5 pb-6">
      <header
        data-tauri-drag-region
        className={`mb-4 flex items-center justify-between pt-2.5 pr-1 ${isMac ? "pl-16" : ""}`}
      >
        <button type="button" className="font-bold" onClick={() => setScreen("timer")}>
          ← Timer
        </button>
        <h1 data-tauri-drag-region className="text-lg font-extrabold">
          Settings
        </h1>
        <span />
      </header>

      <section className="panel space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
            Local Profiles
          </h2>
          <button
            type="button"
            className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-black"
            onClick={() => setEditingProfile("create")}
          >
            + Add Profile
          </button>
        </div>
        <p className="text-xs leading-5 text-white/75">
          Profiles are saved locally on your computer and shared with the Terminal version. Each
          profile can use its own Discord Application ID, activity type, color, and GIF.
        </p>

        <div className="space-y-2">
          {state.modes.map((item) => {
            const active = item.id === mode.id;
            return (
              <div
                key={item.id}
                className={`flex items-center gap-3 rounded-xl p-2.5 ${
                  active ? "bg-white/15 ring-1 ring-white/40" : "bg-white/5"
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                  style={{ backgroundColor: item.color }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {item.label}
                    {active ? " · active" : ""}
                  </p>
                  <p className="truncate font-mono text-[11px] text-white/65">
                    {item.activityType} · {item.clientId ? `ID ${item.clientId}` : "No Discord ID"}
                  </p>
                </div>
                {!active ? (
                  <button
                    type="button"
                    className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20"
                    onClick={() => setMode(item.id)}
                  >
                    Use
                  </button>
                ) : null}
                <button
                  type="button"
                  className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20"
                  onClick={() => setEditingProfile(item)}
                >
                  Edit
                </button>
              </div>
            );
          })}
        </div>

        {storePath ? (
          <p className="break-all rounded-lg bg-black/20 p-2 font-mono text-[11px] text-white/65">
            Saved locally at: {storePath}
          </p>
        ) : null}
      </section>

      <section className="panel mt-3 space-y-3 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">Discord</h2>
        <Toggle label="Rich Presence on" checked={state.rpcEnabled} onChange={setRpcEnabled} />
        <p className="text-xs leading-5 text-white/75">
          The Discord desktop app must be running on Windows, macOS, or Linux. Switch profiles to
          update your status name and artwork.
        </p>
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
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">Window</h2>
        <Toggle label="Always on top" checked={state.alwaysOnTop} onChange={setAlwaysOnTop} />
        <Toggle label="Compact timer" checked={state.compactMode} onChange={setCompactMode} />
        <Toggle label="Start at login" checked={state.startAtLogin} onChange={toggleAutostart} />
        <p className="text-xs text-white/70">
          Drag from the top bar or any empty background space to move the window. Buttons and
          fields stay clickable.
        </p>
      </section>

      <section className="panel mt-3 space-y-3 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">Timer</h2>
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
          Break GIFs
        </h2>
        <p className="text-xs text-white/70">
          Break phases can show custom animated GIFs on Discord. Paste an HTTPS GIF URL or drop one
          onto the preview.
        </p>
        {(["shortBreak", "longBreak"] as TimerPhase[]).map((phase) => (
          <GifField
            key={phase}
            label={phase === "shortBreak" ? "Short break GIF" : "Long break GIF"}
            url={state.phaseGifs[phase]}
            onUrl={(gifUrl) => setPhaseGif(phase, gifUrl)}
          />
        ))}
      </section>

      <section className="panel mt-3 p-4">
        <button
          type="button"
          className="text-xs font-bold text-white/75 underline hover:text-white"
          onClick={() => setSetupComplete(false)}
        >
          Open first-time setup wizard
        </button>
      </section>

      <section className="panel mt-3 space-y-2 border border-red-400/25 p-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-red-200/90">
          Uninstall
        </h2>
        <p className="text-xs leading-5 text-white/75">
          Remove Focus from this computer, turn off Start at login, and optionally delete your local
          profiles and Terminal CLI.
        </p>
        <button
          type="button"
          className="rounded-lg bg-red-500/25 px-3 py-2 text-xs font-extrabold text-red-100 hover:bg-red-500/35"
          onClick={() => setShowUninstall(true)}
        >
          Uninstall Focus…
        </button>
      </section>

      {showUninstall ? <UninstallModal onClose={() => setShowUninstall(false)} /> : null}

      {editingProfile ? (
        <ProfileModal
          initial={editingProfile === "create" ? null : editingProfile}
          title={
            editingProfile === "create" ? "Create Local Profile" : `Edit ${editingProfile.label}`
          }
          onSave={handleSaveProfile}
          onDelete={
            editingProfile !== "create"
              ? () => {
                  deleteProfile(editingProfile.id);
                  setEditingProfile(null);
                }
              : undefined
          }
          onClose={() => setEditingProfile(null)}
        />
      ) : null}
    </div>
  );
}

function GifField({
  label,
  url,
  onUrl,
}: {
  label: string;
  url: string;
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
      <p className="mb-2 text-xs font-bold text-white/70">{label}</p>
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
