import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { PROFILE_COLORS, SUGGESTED_PROFILE_TEMPLATES } from "../defaults";
import { isMacOS } from "../lib/platform";
import { completeSetup, useAppState } from "../store";
import type { ActivityKind } from "../types";

const ACTIVITY_KINDS: { id: ActivityKind; label: string }[] = [
  { id: "playing", label: "Playing" },
  { id: "watching", label: "Watching" },
  { id: "listening", label: "Listening" },
  { id: "competing", label: "Competing" },
];

export function SetupScreen({ onDone }: { onDone: () => void }) {
  const state = useAppState();
  const isMac = isMacOS();
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState(state.clientId || "");
  const [activityType, setActivityType] = useState<ActivityKind>("playing");
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [gifUrl, setGifUrl] = useState("");
  const [defaultTask, setDefaultTask] = useState("");
  const [focusMinutes, setFocusMinutes] = useState(state.timer.focusMinutes);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(state.timer.shortBreakMinutes);
  const [longBreakMinutes, setLongBreakMinutes] = useState(state.timer.longBreakMinutes);

  const trimmedName = name.trim();
  const trimmedId = clientId.trim();
  const canSaveWithId = trimmedName.length > 0 && trimmedId.length >= 8;
  const canSaveOffline = trimmedName.length > 0;

  function submit(requireId: boolean) {
    if (!canSaveOffline) return;
    if (requireId && !canSaveWithId) return;
    completeSetup(
      {
        label: trimmedName,
        clientId: requireId ? trimmedId : "",
        activityType,
        color,
        gifUrl: gifUrl.trim(),
        defaultTask: defaultTask.trim() || undefined,
      },
      {
        focusMinutes: Math.max(1, focusMinutes),
        shortBreakMinutes: Math.max(1, shortBreakMinutes),
        longBreakMinutes: Math.max(1, longBreakMinutes),
      },
    );
    onDone();
  }

  return (
    <div
      className="flex min-h-full flex-col px-6 pb-8"
      style={{ ["--focus-bg" as string]: color }}
    >
      <header
        data-tauri-drag-region
        className={`flex items-center justify-between pt-3 pb-2 ${isMac ? "pl-16" : ""}`}
      >
        <span data-tauri-drag-region className="text-xs font-extrabold uppercase tracking-widest text-white/70">
          First-Time Setup
        </span>
      </header>

      <h1 className="text-2xl font-extrabold">Welcome to Focus</h1>
      <p className="mt-1.5 text-xs leading-5 text-white/85">
        Set up your own local profile and Discord Application ID. Nothing uses a hardcoded default
        — your profiles are saved locally on this device.
      </p>

      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/70">
          Quick fill (style only — ID is always yours)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_PROFILE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold hover:bg-white/25"
              onClick={() => {
                setName(tpl.label);
                setColor(tpl.color);
                setActivityType(tpl.activityType);
                setGifUrl(tpl.gifUrl);
              }}
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      <form
        className="panel mt-3 space-y-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit(true);
        }}
      >
        <label className="block text-xs font-bold text-white/80">
          Profile name *
          <input
            className="ghost-field mt-1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Studying, Coding, Deep Work"
            autoFocus
          />
        </label>

        <div>
          <div className="flex items-center justify-between text-xs font-bold text-white/80">
            <span>Discord Application ID *</span>
            <button
              type="button"
              className="underline hover:text-white"
              onClick={() => {
                void openUrl("https://discord.com/developers/applications");
              }}
            >
              Open Developer Portal
            </button>
          </div>
          <input
            className="ghost-field mt-1 font-mono text-[13px]"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="Paste Application ID from Discord"
          />
          <p className="mt-1 text-[11px] text-white/65">
            In Discord Developer Portal, create an app — its name is what shows as your status.
          </p>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-white/80">Activity type</p>
          <div className="grid grid-cols-4 gap-1.5">
            {ACTIVITY_KINDS.map((kind) => (
              <button
                key={kind.id}
                type="button"
                className={`rounded-lg px-2 py-1.5 text-xs font-bold ${
                  activityType === kind.id
                    ? "bg-white text-black"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
                onClick={() => setActivityType(kind.id)}
              >
                {kind.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-xs font-bold text-white/80">Theme color</p>
          <div className="flex flex-wrap items-center gap-2">
            {PROFILE_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Color ${swatch}`}
                className={`h-6 w-6 rounded-full border-2 ${
                  color.toLowerCase() === swatch.toLowerCase()
                    ? "border-white scale-110"
                    : "border-transparent"
                }`}
                style={{ backgroundColor: swatch }}
                onClick={() => setColor(swatch)}
              />
            ))}
          </div>
        </div>

        <label className="block text-xs font-bold text-white/80">
          Activity GIF / Image URL (optional)
          <input
            className="ghost-field mt-1 text-xs"
            value={gifUrl}
            onChange={(event) => setGifUrl(event.target.value)}
            placeholder="https://…gif"
          />
        </label>

        <label className="block text-xs font-bold text-white/80">
          Default task (optional)
          <input
            className="ghost-field mt-1"
            value={defaultTask}
            onChange={(event) => setDefaultTask(event.target.value)}
            placeholder="What are you focusing on?"
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="block text-[11px] font-bold text-white/75">
            Focus (min)
            <input
              type="number"
              min={1}
              className="ghost-field mt-1 text-center"
              value={focusMinutes}
              onChange={(event) => setFocusMinutes(Number(event.target.value) || 1)}
            />
          </label>
          <label className="block text-[11px] font-bold text-white/75">
            Short (min)
            <input
              type="number"
              min={1}
              className="ghost-field mt-1 text-center"
              value={shortBreakMinutes}
              onChange={(event) => setShortBreakMinutes(Number(event.target.value) || 1)}
            />
          </label>
          <label className="block text-[11px] font-bold text-white/75">
            Long (min)
            <input
              type="number"
              min={1}
              className="ghost-field mt-1 text-center"
              value={longBreakMinutes}
              onChange={(event) => setLongBreakMinutes(Number(event.target.value) || 1)}
            />
          </label>
        </div>

        <button type="submit" className="primary-btn mt-2 w-full" disabled={!canSaveWithId}>
          SAVE & START
        </button>

        <button
          type="button"
          disabled={!canSaveOffline}
          className="w-full pt-1 text-center text-xs font-bold text-white/75 underline hover:text-white disabled:opacity-40"
          onClick={() => submit(false)}
        >
          Continue without Discord ID for now
        </button>
      </form>
    </div>
  );
}
