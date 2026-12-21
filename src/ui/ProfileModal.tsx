import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { PROFILE_COLORS, SUGGESTED_PROFILE_TEMPLATES } from "../defaults";
import { droppedHttpUrl } from "../media";
import type { ActivityKind, Mode } from "../types";

const ACTIVITY_KINDS: { id: ActivityKind; label: string }[] = [
  { id: "playing", label: "Playing" },
  { id: "watching", label: "Watching" },
  { id: "listening", label: "Listening" },
  { id: "competing", label: "Competing" },
];

export interface ProfileDraft {
  id?: string;
  label: string;
  clientId: string;
  activityType: ActivityKind;
  color: string;
  gifUrl: string;
  defaultTask: string;
}

export function ProfileModal({
  initial,
  title,
  onSave,
  onDelete,
  onClose,
}: {
  initial?: Mode | null;
  title: string;
  onSave: (draft: ProfileDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [activityType, setActivityType] = useState<ActivityKind>(
    initial?.activityType ?? "playing",
  );
  const [color, setColor] = useState(initial?.color ?? PROFILE_COLORS[0]);
  const [gifUrl, setGifUrl] = useState(initial?.gifUrl ?? "");
  const [defaultTask, setDefaultTask] = useState(initial?.defaultTask ?? "");

  const canSave = label.trim().length > 0;

  return (
    <div
      data-no-drag
      className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-black/55 p-3 sm:items-center"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="panel w-full max-w-md space-y-3 bg-[#1d1f24] p-4 text-left shadow-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSave) return;
          onSave({
            id: initial?.id,
            label: label.trim(),
            clientId: clientId.trim(),
            activityType,
            color,
            gifUrl: gifUrl.trim(),
            defaultTask: defaultTask.trim(),
          });
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">{title}</h2>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs font-bold text-white/70 hover:bg-white/10"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <label className="block text-xs font-bold text-white/75">
          Profile name
          <input
            className="ghost-field mt-1"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="e.g. Studying, Coding, Anime"
            autoFocus
          />
        </label>

        <div>
          <div className="flex items-center justify-between text-xs font-bold text-white/75">
            <span>Discord Application ID</span>
            <button
              type="button"
              className="underline hover:text-white"
              onClick={() => {
                void openUrl("https://discord.com/developers/applications");
              }}
            >
              Developer Portal
            </button>
          </div>
          <input
            className="ghost-field mt-1 font-mono text-[13px]"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="Paste your Discord Application ID (optional)"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-white/75">Activity type</p>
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
          <p className="mb-1.5 text-xs font-bold text-white/75">Theme color</p>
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
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              title="Custom color"
            />
          </div>
        </div>

        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const dropped = droppedHttpUrl(event);
            if (dropped) setGifUrl(dropped);
          }}
        >
          <p className="mb-1 text-xs font-bold text-white/75">Activity GIF / Image URL (optional)</p>
          <div className="flex items-center gap-2">
            {gifUrl ? (
              <img src={gifUrl} alt="" className="gif-thumb h-10 w-10 shrink-0 rounded-lg" />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[10px] text-white/50">
                GIF
              </div>
            )}
            <input
              className="ghost-field text-xs"
              value={gifUrl}
              onChange={(event) => setGifUrl(event.target.value)}
              placeholder="https://…gif or image URL"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {SUGGESTED_PROFILE_TEMPLATES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white/80 hover:bg-white/20"
                onClick={() => setGifUrl(preset.gifUrl)}
              >
                {preset.label} GIF
              </button>
            ))}
            {gifUrl ? (
              <button
                type="button"
                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white/60 hover:bg-white/20"
                onClick={() => setGifUrl("")}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <label className="block text-xs font-bold text-white/75">
          Default task (optional)
          <input
            className="ghost-field mt-1"
            value={defaultTask}
            onChange={(event) => setDefaultTask(event.target.value)}
            placeholder="e.g. Calculus notes, TypeScript"
          />
        </label>

        <div className="flex items-center justify-between pt-2">
          {onDelete ? (
            <button
              type="button"
              className="rounded-lg bg-red-500/20 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-500/30"
              onClick={onDelete}
            >
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="rounded-lg bg-white px-4 py-2 text-xs font-extrabold text-black disabled:opacity-40"
            >
              Save Profile
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
